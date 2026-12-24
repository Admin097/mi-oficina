import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import { AGENT_BY_ID } from '../shared/office-config.js';
import { cleanErrorMessage, listModels } from './opencode.js';
import { OfficeError } from './office.js';
import { checkMutationRequest, isAllowedHost, SECURITY_HEADERS } from './security.js';

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > maxBytes) {
      reject(new HttpError(413, 'BODY_TOO_LARGE', 'El cuerpo de la petición es demasiado grande.'));
      req.resume();
      return;
    }
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) {
        fail(new HttpError(413, 'BODY_TOO_LARGE', 'El cuerpo de la petición es demasiado grande.'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'BAD_JSON', 'El cuerpo debe ser un objeto JSON.'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'BAD_JSON', 'El cuerpo no es un JSON válido.'));
      }
    });
    req.on('error', (err) => fail(err));
  });
}

function resolveStaticFile(distDir, pathname) {
  if (pathname === '/') return path.join(distDir, 'index.html');
  const relative = pathname.replace(/^\/+/, '');
  const candidate = path.resolve(distDir, relative);
  const root = path.resolve(distDir);
  if (candidate !== root && !candidate.startsWith(root + path.sep)) return null;
  return candidate;
}

/**
 * Crea el servidor HTTP de Mi Oficina. No usa CORS: solo atiende al mismo
 * origen y protege todas las mutaciones con Host + Origin + token.
 */
export function createHttpServer({ office, config, logger = console }) {
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  const modelsState = { models: null, error: null, fetchedAt: 0, promise: null };
  const sseClients = new Set();

  /**
   * Flujo SSE con el estado completo en cada cambio. Al conectar se envía
   * siempre una instantánea actual; así, si el móvil se desconectó o volvió
   * de segundo plano, recupera todo lo ocurrido sin duplicar mensajes (el
   * cliente reemplaza por versión, no acumula trozos).
   */
  function handleStateEvents(req, res, method) {
    if (method !== 'GET') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
    const host = String(req.headers.host || '').trim().toLowerCase();
    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin && origin.toLowerCase() !== `http://${host}`) {
      throw new HttpError(403, 'BAD_ORIGIN', 'Origen no permitido.');
    }
    const fetchSite = req.headers['sec-fetch-site'];
    if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      throw new HttpError(403, 'BAD_ORIGIN', 'Origen no permitido.');
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    let lastSentKey = '';
    let draining = false;
    let pending = null;
    let unsubscribe = null;

    const rawWrite = (chunk) => {
      if (closed || res.writableEnded || res.destroyed) return false;
      try {
        return res.write(chunk);
      } catch {
        cleanup();
        return false;
      }
    };

    const onDrain = () => {
      draining = false;
      if (closed || !pending) return;
      const next = pending;
      pending = null;
      lastSentKey = next.key;
      if (!rawWrite(next.chunk)) {
        draining = true;
        res.once('drain', onDrain);
      }
    };

    const sendState = (force = false) => {
      if (closed) return;
      const state = office.getPublicState();
      const key = `${state.bootId}:${state.version}`;
      if (!force && key === lastSentKey) return;
      const chunk = `id: ${key}\nevent: state\ndata: ${JSON.stringify(state)}\n\n`;
      if (draining) {
        // Si el cliente va lento, nos quedamos solo con la última foto.
        pending = { key, chunk };
        return;
      }
      lastSentKey = key;
      if (!rawWrite(chunk)) {
        draining = true;
        res.once('drain', onDrain);
      }
    };

    const heartbeat = setInterval(
      () => {
        if (!closed && !draining) rawWrite(': ping\n\n');
      },
      config.sseHeartbeatMs || 15_000,
    );
    heartbeat.unref?.();

    function cleanup() {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      res.off('drain', onDrain);
      try {
        unsubscribe?.();
      } catch {
        // Sin suscripción activa.
      }
      sseClients.delete(res);
    }

    sseClients.add(res);
    res.on('close', cleanup);
    res.on('error', cleanup);

    rawWrite('retry: 1200\n\n');
    unsubscribe = office.subscribe(() => sendState(false));
    sendState(true);
  }

  const modelsSnapshot = () => ({
    models: modelsState.models || [],
    error: modelsState.error,
    fetchedAt: modelsState.fetchedAt || null,
  });

  async function getModels(force = false) {
    const now = Date.now();
    if (!force && modelsState.fetchedAt) {
      const ttl = modelsState.error ? 8_000 : config.modelsCacheMs;
      if (now - modelsState.fetchedAt < ttl) return modelsSnapshot();
    }
    if (modelsState.promise) return modelsState.promise;
    modelsState.promise = (async () => {
      try {
        const models = await listModels({
          bin: config.opencodeBin,
          cwd: config.workspaceDir,
          timeoutMs: 20_000,
        });
        modelsState.models = models;
        modelsState.error = null;
        modelsState.fetchedAt = Date.now();
      } catch (err) {
        modelsState.models = [];
        modelsState.error = cleanErrorMessage(err?.message, 'No se pudieron consultar los modelos de OpenCode.');
        modelsState.fetchedAt = Date.now();
      } finally {
        modelsState.promise = null;
      }
      return modelsSnapshot();
    })();
    return modelsState.promise;
  }

  async function handleApi(req, res, url, method) {
    const { pathname } = url;

    if (method === 'OPTIONS') {
      throw new HttpError(403, 'BAD_ORIGIN', 'Origen no permitido.');
    }

    if (pathname === '/api/health' && method === 'GET') {
      sendJson(res, 200, { ok: true, name: 'mi-oficina' });
      return;
    }

    if (pathname === '/api/session' && method === 'GET') {
      sendJson(res, 200, { token: csrfToken });
      return;
    }

    if (pathname === '/api/events') {
      handleStateEvents(req, res, method);
      return;
    }

    if (pathname === '/api/state' && method === 'GET') {
      sendJson(res, 200, office.getPublicState());
      return;
    }

    if (pathname === '/api/models' && method === 'GET') {
      const force = url.searchParams.get('refresh') === '1';
      sendJson(res, 200, await getModels(force));
      return;
    }

    if (pathname === '/api/orders') {
      if (method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
      const securityError = checkMutationRequest(req, csrfToken);
      if (securityError) throw new HttpError(403, securityError.code, securityError.error);
      if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envía la orden como JSON.');
      }
      const body = await readJsonBody(req, config.maxBodyBytes);
      office.submitOrder(body.target, body.text);
      sendJson(res, 200, office.getPublicState());
      return;
    }

    const agentRoute = pathname.match(/^\/api\/agents\/([a-z]+)\/(model|free|stop)$/);
    if (agentRoute) {
      const [, agentId, action] = agentRoute;
      if (!AGENT_BY_ID[agentId]) throw new HttpError(404, 'UNKNOWN_AGENT', 'Ese empleado no existe.');

      const requireMutation = async () => {
        const securityError = checkMutationRequest(req, csrfToken);
        if (securityError) throw new HttpError(403, securityError.code, securityError.error);
        if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
          throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envía la petición como JSON.');
        }
        return readJsonBody(req, config.maxBodyBytes);
      };

      if (action === 'model') {
        if (method !== 'PATCH') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
        const body = await requireMutation();
        if (!Object.prototype.hasOwnProperty.call(body, 'model')) {
          throw new HttpError(400, 'BAD_MODEL', 'Falta el campo «model».');
        }
        if (body.model !== null && (typeof body.model !== 'string' || body.model.length === 0 || body.model.length > 200)) {
          throw new HttpError(400, 'BAD_MODEL', 'Modelo no válido.');
        }
        if (typeof body.model === 'string') {
          const current = office.getPublicState().agents[agentId]?.model;
          if (body.model !== current) {
            const result = await getModels(false);
            if (result.error) {
              throw new HttpError(503, 'MODELS_UNAVAILABLE', `No se pudieron consultar los modelos de OpenCode: ${result.error}`);
            }
            if (!result.models.includes(body.model)) {
              throw new HttpError(400, 'UNKNOWN_MODEL', 'Ese modelo no está disponible en OpenCode. Actualiza la lista e inténtalo de nuevo.');
            }
          }
        }
        office.updateModel(agentId, body.model);
        sendJson(res, 200, office.getPublicState());
        return;
      }

      if (action === 'free') {
        if (method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
        await requireMutation();
        office.markFree(agentId);
        sendJson(res, 200, office.getPublicState());
        return;
      }

      if (action === 'stop') {
        if (method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
        await requireMutation();
        const result = office.stopAgent(agentId);
        sendJson(res, 200, { ...office.getPublicState(), stopped: result });
        return;
      }
    }

    throw new HttpError(404, 'NOT_FOUND', 'Ruta de API no encontrada.');
  }

  function serveStatic(req, res, url, method) {
    if (method !== 'GET' && method !== 'HEAD') {
      throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.');
    }
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      throw new HttpError(400, 'BAD_PATH', 'Ruta no válida.');
    }
    if (pathname.includes('\0')) throw new HttpError(400, 'BAD_PATH', 'Ruta no válida.');

    let filePath = resolveStaticFile(config.distDir, pathname);
    if (!filePath) throw new HttpError(404, 'NOT_FOUND', 'Archivo no encontrado.');

    let stat = null;
    try {
      stat = fs.statSync(filePath);
    } catch {
      stat = null;
    }
    if (!stat || !stat.isFile()) {
      // Una ruta sin extensión (por ejemplo /oficina) devuelve la app.
      if (!path.extname(pathname)) {
        filePath = path.join(config.distDir, 'index.html');
        try {
          stat = fs.statSync(filePath);
        } catch {
          stat = null;
        }
      }
    }
    if (!stat || !stat.isFile()) {
      if (pathname === '/' || !path.extname(pathname)) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mi Oficina</title><body style="font-family:system-ui;padding:2rem;background:#f7efe2;color:#2b241e"><h1>Mi Oficina</h1><p>La interfaz todavía no está compilada.</p><p>Ejecuta <code>npm run build</code> y vuelve a cargar esta página.</p></body></html>',
        );
        return;
      }
      throw new HttpError(404, 'NOT_FOUND', 'Archivo no encontrado.');
    }

    const ext = path.extname(filePath).toLowerCase();
    const content = fs.readFileSync(filePath);
    const base = path.basename(filePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    if (base === 'index.html') {
      res.setHeader('Cache-Control', 'no-store');
    } else if (filePath.startsWith(path.join(config.distDir, 'assets') + path.sep)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
    res.setHeader('Content-Length', content.length);
    if (method === 'HEAD') res.end();
    else res.end(content);
  }

  async function handle(req, res) {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    res.setHeader('Cache-Control', 'no-store');

    if (!isAllowedHost(req)) {
      throw new HttpError(403, 'FORBIDDEN_HOST', 'Host no permitido. Abre Mi Oficina en http://127.0.0.1 o http://localhost.');
    }

    let url;
    try {
      url = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      throw new HttpError(400, 'BAD_REQUEST', 'Petición no válida.');
    }
    const method = (req.method || 'GET').toUpperCase();

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url, method);
      return;
    }
    serveStatic(req, res, url, method);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (err instanceof HttpError || err instanceof OfficeError) {
        sendJson(res, err.status || 400, { error: err.message, code: err.code || 'ERROR' });
        return;
      }
      logger?.error?.(`[http] ${req.method} ${req.url}: ${err?.stack || err}`);
      sendJson(res, 500, { error: 'Error interno del servidor.', code: 'INTERNAL' });
    });
  });

  server.warmModels = () => getModels(false);
  server.getModels = getModels;
  server.closeSse = () => {
    for (const res of [...sseClients]) {
      try {
        res.end();
      } catch {
        // La conexión ya estaba cerrada.
      }
    }
  };
  server.sseClientCount = () => sseClients.size;
  return server;
}
