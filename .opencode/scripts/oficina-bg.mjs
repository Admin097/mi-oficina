#!/usr/bin/env node
/**
 * Arranca, detiene y consulta Mi Oficina en segundo plano.
 * Lo usan los comandos de OpenCode /oficina y /oficina-parar.
 * No tiene dependencias externas: solo Node.js 20+.
 *
 * Uso: node .opencode/scripts/oficina-bg.mjs <start|stop|status>
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'oficina-bg.json');
const LOG_FILE = path.join(DATA_DIR, 'oficina.log');
const DEFAULT_PORT = 4317;
const MAX_PORT_TRIES = 20;
const START_TIMEOUT_MS = 15000;
const STOP_TIMEOUT_MS = 8000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Escritura síncrona para que la salida no se corte al hacer process.exit().
const out = (text) => fs.writeSync(1, `${text}\n`);
const fail = (text) => fs.writeSync(2, `${text}\n`);

function validPort(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
}

/** ¿Responde en ese puerto el servidor de Mi Oficina? */
function health(port, timeoutMs = 700) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let req;
    try {
      req = http.get(
        {
          host: '127.0.0.1',
          port,
          path: '/api/health',
          agent: false,
          headers: { Connection: 'close' },
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            if (body.length < 2000) body += chunk;
          });
          res.on('end', () => {
            try {
              const json = JSON.parse(body);
              done(res.statusCode === 200 && json?.ok === true && json?.name === 'mi-oficina');
            } catch {
              done(false);
            }
          });
          res.on('error', () => done(false));
        },
      );
    } catch {
      done(false);
      return;
    }
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      done(false);
    });
    req.on('error', () => done(false));
  });
}

/** ¿Está libre el puerto en 127.0.0.1? */
function portFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    try {
      server.listen(port, '127.0.0.1');
    } catch {
      resolve(false);
    }
  });
}

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err?.code === 'ESRCH') return false;
  }
  // Un proceso zombi ya terminó aunque kill(0) siga respondiendo.
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const end = stat.lastIndexOf(')');
    const state = end >= 0 ? stat.slice(end + 2, end + 3) : '';
    if (state === 'Z' || state === 'X') return false;
  } catch {
    // /proc no disponible (por ejemplo, fuera de Linux).
  }
  return true;
}

/**
 * En proot una misma carpeta puede aparecer con varias rutas (por ejemplo
 * /sdcard/... y /mnt/sdcard/... son dos montajes del mismo directorio), y
 * /proc/<pid>/cwd muestra la ruta del montaje anfitrión. Comparar textos
 * haría creer que el proceso es de otra carpeta y se perdería su PID.
 * Comparamos dispositivo e inodo, que sí identifican la misma carpeta.
 */
function sameDirectory(a, b) {
  try {
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    return sa.isDirectory() && sb.isDirectory() && sa.dev === sb.dev && sa.ino === sb.ino;
  } catch {
    return false;
  }
}

/**
 * Comprueba que el PID corresponde a un `node server/index.js` de esta
 * carpeta y no a un proceso distinto que reutilizó el número.
 */
function isOurServer(pid) {
  if (!isAlive(pid)) return false;
  try {
    const cmdline = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    if (cmdline) {
      const parts = cmdline.split('\0').filter(Boolean);
      if (!parts.some((part) => part.endsWith('server/index.js'))) return false;
      // Se comprueba el directorio real del proceso; si no se puede leer
      // /proc/<pid>/cwd (permisos), no nos fiamos solo de la línea de comandos.
      return sameDirectory(`/proc/${pid}/cwd`, ROOT);
    }
  } catch {
    // /proc no disponible (por ejemplo, fuera de Linux): sin más datos,
    // aceptamos el PID vivo que guardó el propio arranque.
    if (!fs.existsSync('/proc')) return true;
  }
  return false;
}

function readState() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const pid = Number(raw.pid);
    const port = validPort(raw.port);
    if (!Number.isInteger(pid) || pid <= 0 || !port) return null;
    return { pid, port, startedAt: raw.startedAt || null };
  } catch {
    return null;
  }
}

function writeState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmp = `${STATE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, STATE_FILE);
}

function clearState() {
  try {
    fs.unlinkSync(STATE_FILE);
  } catch {
    // Ya no existía.
  }
}

function readTail(file, maxBytes = 1400) {
  try {
    const fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - maxBytes);
    const buffer = Buffer.alloc(size - start);
    fs.readSync(fd, buffer, 0, buffer.length, start);
    fs.closeSync(fd);
    return buffer.toString('utf8').trim();
  } catch {
    return '';
  }
}

async function waitUntilDead(pid, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return true;
    await sleep(120);
  }
  return !isAlive(pid);
}

async function terminate(pid) {
  if (!isAlive(pid)) return true;
  try {
    process.kill(pid, 'SIGTERM');
  } catch (err) {
    if (err?.code === 'ESRCH') return true;
  }
  if (await waitUntilDead(pid, STOP_TIMEOUT_MS)) return true;
  try {
    process.kill(pid, 'SIGKILL');
  } catch (err) {
    if (err?.code === 'ESRCH') return true;
  }
  return waitUntilDead(pid, 2500);
}

function printRunning(addressLine, extra = null) {
  out('Mi Oficina está arrancada en segundo plano.');
  if (extra) out(extra);
  out(`Abre esta dirección en el navegador del celular: ${addressLine}`);
  out('Para detenerla cuando quieras, escribe /oficina-parar.');
}

async function startCommand() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });

  const previous = readState();
  if (previous) {
    if (isOurServer(previous.pid) && (await health(previous.port))) {
      printRunning(`http://127.0.0.1:${previous.port}`, `(Ya estaba en marcha; PID ${previous.pid}.)`);
      return 0;
    }
    if (isOurServer(previous.pid)) {
      // Puede estar terminando de arrancar: le damos un margen corto.
      let ready = false;
      const deadline = Date.now() + 1500;
      while (Date.now() < deadline) {
        if (await health(previous.port)) {
          ready = true;
          break;
        }
        await sleep(150);
      }
      if (ready) {
        printRunning(`http://127.0.0.1:${previous.port}`, `(Ya estaba en marcha; PID ${previous.pid}.)`);
        return 0;
      }
      // Proceso nuestro que quedó colgado sin responder: lo cerramos antes de seguir.
      await terminate(previous.pid);
    }
    clearState();
  }

  const requested = process.env.PORT !== undefined && process.env.PORT !== '' ? process.env.PORT : null;
  let port = null;
  if (requested !== null) {
    const parsed = validPort(requested);
    if (!parsed) {
      fail(`La variable PORT no es válida («${requested}»). Usa un número entre 1 y 65535.`);
      return 1;
    }
    if (!(await portFree(parsed))) {
      fail(`El puerto ${parsed} (variable PORT) está ocupado por otro programa.`);
      fail('Quita la variable PORT para que /oficina elija un puerto libre, o usa otro valor.');
      return 1;
    }
    port = parsed;
  } else {
    for (let candidate = DEFAULT_PORT; candidate < DEFAULT_PORT + MAX_PORT_TRIES; candidate += 1) {
      if (await portFree(candidate)) {
        port = candidate;
        break;
      }
    }
    if (!port) {
      fail(`No encontré un puerto libre entre ${DEFAULT_PORT} y ${DEFAULT_PORT + MAX_PORT_TRIES - 1}.`);
      return 1;
    }
  }

  let logFd;
  try {
    logFd = fs.openSync(LOG_FILE, 'a', 0o600);
  } catch (err) {
    fail(`No se pudo abrir el registro ${LOG_FILE}: ${err?.message || err}`);
    return 1;
  }
  fs.writeSync(
    logFd,
    `\n=== Mi Oficina en segundo plano · ${new Date().toISOString()} · puerto ${port} ===\n`,
  );

  let child;
  try {
    child = spawn(process.execPath, ['server/index.js'], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port) },
      detached: true,
      stdio: ['ignore', logFd, logFd],
    });
  } catch (err) {
    fs.closeSync(logFd);
    fail(`No se pudo lanzar el servidor: ${err?.message || err}`);
    return 1;
  }
  fs.closeSync(logFd);

  let spawnError = null;
  child.once('error', (err) => {
    spawnError = err;
  });
  child.unref();
  const pid = child.pid;

  let ready = false;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (spawnError) break;
    if (!pid || !isAlive(pid)) break;
    if (await health(port)) {
      ready = true;
      break;
    }
    await sleep(180);
  }

  if (!ready) {
    if (pid && isAlive(pid)) await terminate(pid);
    fail('No se pudo arrancar Mi Oficina en segundo plano.');
    if (spawnError) fail(`Detalle: ${spawnError.message}`);
    const tail = readTail(LOG_FILE);
    if (tail) {
      fail(`Últimas líneas del registro (${LOG_FILE}):`);
      fail(tail);
    }
    return 1;
  }

  writeState({ pid, port, startedAt: new Date().toISOString() });
  out('Mi Oficina arrancada en segundo plano.');
  out(`Abre esta dirección en el navegador del celular: http://127.0.0.1:${port}`);
  out('Para detenerla cuando quieras, escribe /oficina-parar.');
  return 0;
}

async function stopCommand() {
  const state = readState();
  if (!state) {
    if (await health(DEFAULT_PORT)) {
      out('No hay ningún servidor arrancado con /oficina.');
      out(
        `Hay una oficina respondiendo en http://127.0.0.1:${DEFAULT_PORT}, pero la arrancaste por tu cuenta (por ejemplo con npm start); detenla con Ctrl+C donde la ejecutaste.`,
      );
    } else {
      out('No hay ningún servidor de Mi Oficina arrancado con /oficina.');
    }
    return 0;
  }

  const { pid, port } = state;
  if (!isAlive(pid)) {
    clearState();
    out(`El servidor de Mi Oficina ya no estaba en marcha (PID ${pid}); limpié el registro.`);
    if (await portFree(port)) {
      out(`El puerto ${port} está libre: no queda nada abierto.`);
      return 0;
    }
    fail(`Aviso: el puerto ${port} está ocupado por otro programa, no por el servidor de /oficina.`);
    return 1;
  }

  if (!isOurServer(pid)) {
    clearState();
    out(`El PID ${pid} del registro ya no corresponde a Mi Oficina; lo descarté sin tocar ese proceso.`);
    if (await portFree(port)) {
      out(`El puerto ${port} está libre.`);
      return 0;
    }
    fail(`Aviso: el puerto ${port} está ocupado por otro programa.`);
    return 1;
  }

  const stopped = await terminate(pid);
  if (!stopped) {
    fail(`No se pudo detener Mi Oficina: el proceso ${pid} sigue vivo. Vuelve a intentarlo con /oficina-parar.`);
    return 1;
  }

  let closed = false;
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const free = await portFree(port);
    const answering = free ? false : await health(port);
    if (free && !answering) {
      closed = true;
      break;
    }
    await sleep(120);
  }

  if (!closed) {
    const answering = await health(port);
    fail(`El proceso ${pid} terminó, pero el puerto ${port} sigue ocupado${answering ? ' por otra oficina' : ' por otro programa'}.`);
    return 1;
  }

  clearState();
  out(`Mi Oficina se detuvo y el servidor quedó cerrado (PID ${pid} terminado, puerto ${port} libre).`);
  out('Puedes volver a arrancarla cuando quieras con /oficina.');
  return 0;
}

async function statusCommand() {
  const state = readState();
  if (state && isOurServer(state.pid) && (await health(state.port))) {
    out(`Mi Oficina está arrancada en segundo plano (PID ${state.pid}).`);
    out(`Dirección: http://127.0.0.1:${state.port}`);
    return 0;
  }
  out('Mi Oficina no está arrancada con /oficina.');
  return 1;
}

const command = process.argv[2] || 'start';
let code = 2;
if (command === 'start') code = await startCommand();
else if (command === 'stop') code = await stopCommand();
else if (command === 'status') code = await statusCommand();
else {
  fail('Uso: oficina-bg.mjs <start|stop|status>');
  code = 2;
}
process.exit(code);
