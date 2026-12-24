import { spawn } from 'node:child_process';

export class AgentRunError extends Error {
  constructor(message, { code = 'AGENT_ERROR', exitCode = null, sessionId = null } = {}) {
    super(message);
    this.name = 'AgentRunError';
    this.code = code;
    this.exitCode = exitCode;
    this.sessionId = sessionId;
  }
}

const MODEL_LINE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._:@+/-]*(?:#[A-Za-z0-9._-]+)?$/;
const SESSION_RE = /^[A-Za-z0-9_-]{6,160}$/;

// Campos de un evento JSONL que son metadatos y no deben buscarse como
// posibles errores de compilación (ids, rutas, tipos, prompts...).
const EVENT_SKIP_KEYS = new Set([
  'id',
  'ids',
  'sessionID',
  'messageID',
  'callID',
  'partID',
  'type',
  'name',
  'tool',
  'role',
  'model',
  'modelID',
  'providerID',
  'input',
  'arguments',
  'command',
  'url',
  'href',
  'path',
  'filePath',
  'filename',
  'title',
  'status',
  'reason',
  'mode',
  'agent',
  'hash',
  'time',
  'timestamp',
  'cost',
  'tokens',
  'reasoning',
  'prompt',
  'description',
]);

function collectEventText(value, out, depth = 0) {
  if (depth > 8 || out.length > 4000) return;
  if (typeof value === 'string') {
    if (value.trim()) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectEventText(item, out, depth + 1);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      if (EVENT_SKIP_KEYS.has(key)) continue;
      collectEventText(nested, out, depth + 1);
    }
  }
}

/**
 * Extrae de un evento JSONL de OpenCode los textos que pueden contener la
 * salida de herramientas (por ejemplo, errores de un build o de los tests).
 */
export function extractEventText(event) {
  const out = [];
  collectEventText(event, out);
  return out.join('\n').slice(0, 120_000);
}

/**
 * Nunca dejamos que un mensaje de error reenvíe algo con forma de credencial.
 * Las claves reales viven solo en la configuración de OpenCode, no aquí.
 */
export function redactSecrets(value) {
  return String(value ?? '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\b(sk|pk|rk|ghp|gho|ghu|ghs|ghr|github_pat|xoxb|xoxp|glpat)[-_][A-Za-z0-9_-]{10,}\b/gi, '[oculto]')
    .replace(/\b(Bearer)\s+[A-Za-z0-9._~+/-]{10,}=*/gi, '$1 [oculto]')
    .replace(/((?:api[_-]?key|token|secret|authorization|password)\s*[:=]\s*)[^\s,;]+/gi, '$1[oculto]');
}

export function cleanErrorMessage(value, fallback = 'Error desconocido del agente.') {
  const text = redactSecrets(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return fallback;
  return text.length > 600 ? `${text.slice(0, 597)}…` : text;
}

function terminateChild(child) {
  if (!child || !child.pid) return;
  const pid = child.pid;
  const send = (signal) => {
    try {
      if (process.platform !== 'win32') process.kill(-pid, signal);
      else child.kill(signal);
    } catch {
      try {
        child.kill(signal);
      } catch {
        // El proceso ya terminó.
      }
    }
  };
  send('SIGTERM');
  const force = setTimeout(() => send('SIGKILL'), 2500);
  force.unref?.();
}

function baseSpawnOptions(cwd, env) {
  return {
    cwd,
    env,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  };
}

const spawnFailure = (bin, err) => {
  if (err?.code === 'ENOENT') {
    return new AgentRunError(
      `No se encontró el comando «${bin}». Instala OpenCode o ajusta MI_OFICINA_OPENCODE.`,
      { code: 'OPENCODE_NOT_FOUND' },
    );
  }
  return new AgentRunError(cleanErrorMessage(err?.message, 'No se pudo iniciar OpenCode.'), {
    code: 'SPAWN_FAILED',
  });
};

/**
 * Lista los modelos que OpenCode tiene disponibles con las credenciales
 * que el usuario conectó en OpenCode (`opencode auth login`).
 */
export function listModels({
  bin = 'opencode',
  cwd = process.cwd(),
  env = process.env,
  timeoutMs = 20_000,
} = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(bin, ['models'], baseSpawnOptions(cwd, env));
    } catch (err) {
      reject(spawnFailure(bin, err));
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      terminateChild(child);
      finish(reject, new AgentRunError('OpenCode tardó demasiado en listar los modelos.', { code: 'TIMEOUT' }));
    }, timeoutMs);
    timer.unref?.();

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      if (stdout.length < 400_000) stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 20_000) stderr += chunk;
    });
    child.on('error', (err) => finish(reject, spawnFailure(bin, err)));
    child.on('close', (code) => {
      if (code !== 0) {
        const detail = cleanErrorMessage(stderr || stdout, `OpenCode terminó con código ${code}.`);
        finish(reject, new AgentRunError(detail, { code: 'MODELS_FAILED', exitCode: code }));
        return;
      }
      const models = [
        ...new Set(
          stdout
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => MODEL_LINE_RE.test(line)),
        ),
      ];
      finish(resolve, models);
    });
  });
}

/**
 * Ejecuta una orden con OpenCode en modo no interactivo y JSON.
 * Devuelve el texto de la respuesta y el id de sesión para poder continuar
 * la conversación con el mismo empleado.
 */
export function runAgent({
  bin = 'opencode',
  cwd = process.cwd(),
  env = process.env,
  model = null,
  sessionId = null,
  prompt,
  timeoutMs = 10 * 60 * 1000,
  signal,
  onSpawn,
  onActivity,
} = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AgentRunError('Orden cancelada por el jefe.', { code: 'ABORTED' }));
      return;
    }

    const args = ['run', '--format', 'json', '--auto', '--standalone'];
    if (model) args.push('--model', model);
    if (sessionId) args.push('--session', sessionId);
    args.push(prompt ?? '');

    let child;
    try {
      child = spawn(bin, args, baseSpawnOptions(cwd, env));
    } catch (err) {
      reject(spawnFailure(bin, err));
      return;
    }
    onSpawn?.(child);

    let settled = false;
    let timedOut = false;
    let aborted = false;
    let stdoutBuffer = '';
    let stderr = '';
    let stderrBuffer = '';
    let rawStdout = '';
    let eventCount = 0;
    let session = SESSION_RE.test(sessionId || '') ? sessionId : null;
    let jsonError = null;
    const textParts = [];
    const textByPart = new Map();
    const notifyActivity = (text) => {
      if (typeof onActivity !== 'function' || !text) return;
      try {
        onActivity(String(text));
      } catch {
        // Un fallo del observador nunca debe romper la lectura de OpenCode.
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };
    const fail = (message, code = 'AGENT_ERROR', exitCode = null) => {
      finish(reject, new AgentRunError(cleanErrorMessage(message), { code, exitCode, sessionId: session }));
    };

    const timer = setTimeout(() => {
      timedOut = true;
      terminateChild(child);
    }, timeoutMs);
    timer.unref?.();

    const onAbort = () => {
      aborted = true;
      terminateChild(child);
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (rawStdout.length < 20_000) rawStdout += `${trimmed}\n`;
      let event;
      try {
        event = JSON.parse(trimmed);
      } catch {
        notifyActivity(trimmed); // Línea no JSON (salida informativa o de error).
        return;
      }
      eventCount += 1;
      const eventText = extractEventText(event);
      if (typeof event.sessionID === 'string' && SESSION_RE.test(event.sessionID)) {
        session = event.sessionID;
      }
      if (event.type === 'text' && typeof event.part?.text === 'string') {
        // El texto final del asistente se guarda para la respuesta; la
        // detección de errores de compilación mira la salida de herramientas.
        const key = event.part.id || `event-${eventCount}`;
        if (!textByPart.has(key)) textParts.push(key);
        textByPart.set(key, event.part.text);
      } else if (event.type === 'error') {
        const detail =
          event.error?.message ||
          event.error?.data?.message ||
          (typeof event.error === 'string' ? event.error : null) ||
          'OpenCode devolvió un error.';
        jsonError = detail;
        notifyActivity(detail);
      } else {
        notifyActivity(eventText);
      }
    };

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdoutBuffer += chunk;
      let index;
      while ((index = stdoutBuffer.indexOf('\n')) >= 0) {
        const line = stdoutBuffer.slice(0, index);
        stdoutBuffer = stdoutBuffer.slice(index + 1);
        handleLine(line);
      }
      if (stdoutBuffer.length > 2_000_000) stdoutBuffer = stdoutBuffer.slice(-1_000_000);
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 20_000) stderr += chunk;
      stderrBuffer += chunk;
      let index;
      while ((index = stderrBuffer.indexOf('\n')) >= 0) {
        const line = stderrBuffer.slice(0, index);
        stderrBuffer = stderrBuffer.slice(index + 1);
        if (line.trim()) notifyActivity(line);
      }
      if (stderrBuffer.length > 100_000) stderrBuffer = stderrBuffer.slice(-50_000);
    });
    child.on('error', (err) => {
      finish(reject, spawnFailure(bin, err));
    });
    child.on('close', (code, exitSignal) => {
      if (stdoutBuffer.trim()) handleLine(stdoutBuffer);
      if (stderrBuffer.trim()) notifyActivity(stderrBuffer);
      if (aborted) {
        finish(reject, new AgentRunError('Orden cancelada por el jefe.', { code: 'ABORTED', sessionId: session }));
        return;
      }
      if (timedOut) {
        const minutes = Math.max(1, Math.round(timeoutMs / 60_000));
        finish(reject, new AgentRunError(`La tarea superó el tiempo límite (${minutes} min).`, { code: 'TIMEOUT', sessionId: session }));
        return;
      }
      if (jsonError) {
        finish(reject, new AgentRunError(cleanErrorMessage(jsonError), { code: 'OPENCODE_ERROR', exitCode: code, sessionId: session }));
        return;
      }
      if (code !== 0) {
        const reason = code === null ? `señal ${exitSignal}` : `código ${code}`;
        const detail = cleanErrorMessage(stderr || rawStdout, `OpenCode terminó con ${reason}.`);
        finish(reject, new AgentRunError(detail, { code: 'EXIT_ERROR', exitCode: code, sessionId: session }));
        return;
      }
      const text = textParts.map((key) => textByPart.get(key)).filter((part) => typeof part === 'string' && part.trim()).join('\n\n');
      finish(resolve, {
        text: text.trim() || '(El agente terminó sin una respuesta de texto.)',
        sessionId: session,
      });
    });
  });
}
