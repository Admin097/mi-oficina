#!/usr/bin/env node
/**
 * OpenCode falso para las pruebas de integración.
 * Imita la salida JSONL de `opencode run --format json` y registra cada
 * invocación para comprobar modelo, sesión, directorio y que un mismo agente
 * no ejecute dos tareas a la vez (los distintos agentes sí pueden solaparse).
 */
const fs = require('node:fs');
const path = require('node:path');

const dir = process.env.FAKE_OPENCODE_DIR;
if (!dir) {
  process.stderr.write('Falta FAKE_OPENCODE_DIR\n');
  process.exit(2);
}
fs.mkdirSync(dir, { recursive: true });

const log = (file, entry) => {
  try {
    fs.appendFileSync(path.join(dir, file), `${JSON.stringify(entry)}\n`);
  } catch {
    // Las pruebas fallarán por falta de registros.
  }
};
const emit = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flag = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
};

async function main() {
  const command = process.argv[2];

  if (command === 'models') {
    const delay = Number(process.env.FAKE_MODELS_DELAY_MS || 0);
    if (delay > 0) await sleep(delay);
    if (process.env.FAKE_MODELS_FAIL === '1') {
      process.stderr.write('fake: no hay proveedor conectado\n');
      process.exitCode = 1;
      return;
    }
    const models = (process.env.FAKE_MODELS || 'proveedor/modelo-uno\nproveedor/modelo-dos')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    process.stdout.write(`${models.join('\n')}\n`);
    return;
  }

  if (command !== 'run') {
    process.stderr.write(`fake: comando no soportado: ${String(command)}\n`);
    process.exitCode = 2;
    return;
  }

  const model = flag('--model');
  const incomingSession = flag('--session');
  const prompt = process.argv[process.argv.length - 1] || '';
  const format = flag('--format');

  // El prompt indica el rol del empleado. Los distintos roles pueden correr a
  // la vez; el mismo rol nunca debería tener dos procesos activos.
  const roleMatch = /Eres el (Programador|Revisor|Tester) del equipo/.exec(prompt);
  const agent = roleMatch ? roleMatch[1].toLowerCase() : 'desconocido';

  // Candado real de proceso por agente: si un mismo agente se solapa consigo
  // mismo, queda registrado como violación.
  const lockPath = path.join(dir, `active-${agent}.lock`);
  let holdsLock = false;
  try {
    const fd = fs.openSync(lockPath, 'wx');
    fs.closeSync(fd);
    holdsLock = true;
  } catch {
    log('violations.jsonl', { type: 'agent-concurrency', agent, pid: process.pid, at: Date.now() });
  }

  let ended = false;
  const finish = (code, { force = false } = {}) => {
    if (ended) return;
    ended = true;
    if (holdsLock) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // Otra ejecución pudo limpiarlo.
      }
      holdsLock = false;
    }
    log('runs.jsonl', { event: 'end', pid: process.pid, at: Date.now(), code, agent });
    if (force) process.exit(code);
    process.exitCode = code;
  };
  process.on('SIGTERM', () => finish(143, { force: true }));
  process.on('SIGINT', () => finish(130, { force: true }));

  log('runs.jsonl', {
    event: 'start',
    pid: process.pid,
    at: Date.now(),
    cwd: process.cwd(),
    agent,
    model,
    session: incomingSession,
    format,
    auto: process.argv.includes('--auto'),
    prompt,
  });

  const delay = prompt.includes('[LENTO]') ? 2500 : Number(process.env.FAKE_DELAY_MS || 80);
  if (delay > 0) await sleep(delay);

  const sessionID = incomingSession || `ses_fake_${process.pid}_${Date.now()}`;
  const baseEvent = { timestamp: Date.now(), sessionID };

  if (prompt.includes('FALLA_CLAVE')) {
    emit({
      type: 'error',
      ...baseEvent,
      error: {
        type: 'provider.auth',
        message: 'Error del proveedor: la API key sk-supersecreto1234567890abc no es válida.',
      },
    });
    finish(1);
    return;
  }
  if (prompt.includes('FALLA_AQUI') || process.env.FAKE_FAIL === '1') {
    // Deja un archivo a medias para comprobar que una tarea fallida no
    // integra nada en la rama principal.
    try {
      fs.writeFileSync(path.join(process.cwd(), 'fallo.txt'), 'cambio de una tarea fallida\n');
    } catch {
      // Si no se puede escribir, la prueba de descarte no aplica.
    }
    emit({
      type: 'error',
      ...baseEvent,
      error: { type: 'fake.failure', message: 'Fallo simulado del agente.' },
    });
    finish(1);
    return;
  }
  if (prompt.includes('SIN_JSON')) {
    process.stderr.write('fake: fallo sin evento JSON\n');
    finish(2);
    return;
  }

  const cwd = process.cwd();
  const tokens = (pattern) => [...prompt.matchAll(pattern)].map((match) => match[1]);
  const safeRelative = (file) => {
    const normalized = path.normalize(file);
    if (normalized.startsWith('..') || path.isAbsolute(normalized)) return null;
    return normalized;
  };

  if (prompt.includes('ESCRIBE_ARCHIVO')) {
    fs.writeFileSync(path.join(cwd, 'fake-output.txt'), 'escrito por el agente falso\n');
    log('runs.jsonl', { event: 'write', pid: process.pid, at: Date.now(), file: 'fake-output.txt', agent, cwd });
  }

  if (prompt.includes('[ESCRIBE_POR_AGENTE]')) {
    const file = `hecho-por-${agent}.txt`;
    fs.writeFileSync(path.join(cwd, file), `Hecho por ${agent} en ${path.basename(cwd)}\n`);
    log('runs.jsonl', { event: 'write', pid: process.pid, at: Date.now(), file, agent, cwd });
  }

  for (const rawFile of tokens(/\[ESCRIBE:([^\]\s]+)\]/g)) {
    const file = safeRelative(rawFile);
    if (!file) continue;
    const target = path.join(cwd, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const content = prompt.includes('CONFLICTO')
      ? `versión de ${agent} (pid ${process.pid})\n`
      : `Escrito por ${agent}.\n`;
    fs.writeFileSync(target, content);
    log('runs.jsonl', { event: 'write', pid: process.pid, at: Date.now(), file, agent, cwd });
  }

  // Falla de compilación simulada: tres intentos con el mismo error TS
  // (solo cambian línea y columna) y luego se queda vivo para comprobar que
  // la oficina lo detiene al tercero y no deja la copia sucia.
  if (prompt.includes('COMPILA_FALLA')) {
    fs.writeFileSync(path.join(cwd, 'roto.txt'), 'cambio a medias que no debe llegar a la rama principal\n');
    log('runs.jsonl', { event: 'write', pid: process.pid, at: Date.now(), file: 'roto.txt', agent, cwd });
    emit({ type: 'step_start', ...baseEvent, part: { id: `prt_start_${process.pid}`, type: 'step-start' } });
    const gap = Number(process.env.FAKE_COMPILE_GAP_MS || 90);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      if (attempt > 1) await sleep(gap);
      emit({
        type: 'tool',
        ...baseEvent,
        part: {
          id: `prt_tool_${process.pid}_${attempt}`,
          type: 'tool',
          tool: 'bash',
          state: {
            status: 'completed',
            input: { command: 'npm run build' },
            output: `src/App.tsx(${10 + attempt},${3 + attempt}): error TS2322: Type 'string' is not assignable to type 'number'.\n`,
          },
        },
      });
      log('runs.jsonl', { event: 'compile-error', pid: process.pid, at: Date.now(), agent, attempt });
    }
    await sleep(60000);
    finish(0);
    return;
  }

  const readResults = [];
  for (const rawFile of tokens(/\[LEE:([^\]\s]+)\]/g)) {
    const file = safeRelative(rawFile);
    if (!file) continue;
    let content = 'NO EXISTE';
    try {
      content = fs.readFileSync(path.join(cwd, file), 'utf8').trim();
    } catch {
      content = 'NO EXISTE';
    }
    log('runs.jsonl', { event: 'read', pid: process.pid, at: Date.now(), file, content, agent, cwd });
    readResults.push(`${file}: ${content}`);
  }

  const orderText = prompt.includes('Orden del jefe:')
    ? prompt.slice(prompt.indexOf('Orden del jefe:') + 'Orden del jefe:'.length).trim().slice(0, 160)
    : prompt.slice(-160);

  emit({ type: 'step_start', ...baseEvent, part: { id: `prt_start_${process.pid}`, type: 'step-start' } });
  emit({
    type: 'text',
    ...baseEvent,
    part: {
      id: `prt_text_${process.pid}`,
      type: 'text',
      text: [
        `Respuesta simulada. Modelo: ${model || 'automático'}. Sesión: ${incomingSession || 'nueva'}. Orden: ${orderText}`,
        readResults.length ? `Leído → ${readResults.join(' | ')}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
    },
  });
  emit({
    type: 'step_finish',
    ...baseEvent,
    part: { id: `prt_finish_${process.pid}`, type: 'step-finish', reason: 'stop', cost: 0 },
  });
  finish(0);
}

main().catch((err) => {
  process.stderr.write(`fake: error interno: ${err?.stack || err}\n`);
  process.exitCode = 1;
});
