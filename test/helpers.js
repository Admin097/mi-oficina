import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

import { loadConfig } from '../server/config.js';
import { createHttpServer } from '../server/http.js';
import { Office } from '../server/office.js';

const FAKE_FIXTURE = fileURLToPath(new URL('./fixtures/fake-opencode.cjs', import.meta.url));
export const SILENT_LOGGER = { info() {}, warn() {}, error() {} };

const shellQuote = (value) => `'${String(value).replace(/'/g, `'"'"'`)}'`;

export function makeFakeBin(tmpDir, fakeEnv = {}) {
  const fakeDir = path.join(tmpDir, 'fake');
  fs.mkdirSync(fakeDir, { recursive: true });
  const env = { FAKE_OPENCODE_DIR: fakeDir, ...fakeEnv };
  const lines = ['#!/bin/sh', ...Object.entries(env).map(([key, value]) => `export ${key}=${shellQuote(value)}`)];
  lines.push(`exec ${shellQuote(process.execPath)} ${shellQuote(FAKE_FIXTURE)} "$@"`);
  const wrapper = path.join(tmpDir, 'fake-opencode');
  fs.writeFileSync(wrapper, `${lines.join('\n')}\n`);
  fs.chmodSync(wrapper, 0o755);
  return { wrapper, fakeDir };
}

export function rawHttp({ port, method = 'GET', path: requestPath = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined || body === null ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const requestHeaders = {
      ...(payload !== null ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      ...headers,
    };
    const req = http.request(
      { host: '127.0.0.1', port, method, path: requestPath, headers: requestHeaders, agent: false },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      },
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitFor(check, { timeout = 10_000, interval = 25, label = 'condición' } = {}) {
  const deadline = Date.now() + timeout;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (err) {
      lastError = err;
    }
    await sleep(interval);
  }
  throw new Error(`Tiempo de espera agotado esperando: ${label}${lastError ? ` (${lastError.message})` : ''}`);
}

export function readJsonLines(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

export function maxConcurrency(runs, agent = null) {
  let current = 0;
  let max = 0;
  for (const run of runs) {
    if (agent && run.agent !== agent) continue;
    if (run.event === 'start') current += 1;
    if (run.event === 'end') current -= 1;
    max = Math.max(max, current);
  }
  return max;
}

export async function createHarness({ tmp, fakeEnv = {}, env = {} } = {}) {
  const isNew = !tmp;
  const tmpDir = tmp || fs.mkdtempSync(path.join(os.tmpdir(), 'mi-oficina-test-'));
  const { wrapper, fakeDir } = makeFakeBin(tmpDir, fakeEnv);

  const distDir = path.join(tmpDir, 'dist');
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
  fs.writeFileSync(
    path.join(distDir, 'index.html'),
    '<!doctype html><html lang="es"><head><title>Mi Oficina</title><script type="module" src="/assets/app.js"></script></head><body><div id="root"></div></body></html>',
  );
  fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("app de prueba");\n');

  const config = loadConfig({
    PORT: '0',
    MI_OFICINA_OPENCODE: wrapper,
    MI_OFICINA_DATA_DIR: path.join(tmpDir, 'data'),
    MI_OFICINA_WORKSPACE: path.join(tmpDir, 'workspace'),
    MI_OFICINA_TASK_TIMEOUT_MS: '30000',
    ...env,
  });
  config.distDir = distDir;

  const office = new Office({ config, logger: SILENT_LOGGER }).init();
  const server = createHttpServer({ office, config, logger: SILENT_LOGGER });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const session = await rawHttp({ port, path: '/api/session' });
  const token = session.json.token;

  async function api(method, route, body, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    const origin = opts.origin === undefined ? base : opts.origin;
    const tokenValue = opts.token === undefined ? token : opts.token;
    if (origin !== null) headers.Origin = origin;
    if (tokenValue !== null) headers['X-Oficina-Token'] = tokenValue;
    if (opts.secFetchSite) headers['Sec-Fetch-Site'] = opts.secFetchSite;
    if (body !== undefined && opts.contentType !== null) {
      headers['Content-Type'] = opts.contentType || 'application/json';
    }
    const payload = typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body);
    return rawHttp({ port, method, path: route, headers, body: payload });
  }

  async function getState() {
    const response = await rawHttp({ port, path: '/api/state' });
    if (response.status !== 200) throw new Error(`GET /api/state devolvió ${response.status}`);
    return response.json;
  }

  async function close({ keep = false } = {}) {
    let closedResolve;
    const closed = new Promise((resolve) => {
      closedResolve = resolve;
    });
    server.closeSse?.();
    server.close(() => closedResolve());
    await office.shutdown();
    server.closeAllConnections?.();
    await closed;
    if (!keep && isNew) fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const runsPath = path.join(fakeDir, 'runs.jsonl');
  return {
    tmp: tmpDir,
    fakeEnv,
    env,
    fakeDir,
    wrapper,
    config,
    office,
    server,
    port,
    base,
    token,
    api,
    getState,
    close,
    runs: () => readJsonLines(runsPath),
    violations: () => readJsonLines(path.join(fakeDir, 'violations.jsonl')),
  };
}
