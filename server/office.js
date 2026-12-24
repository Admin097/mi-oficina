import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import {
  AGENT_BY_ID,
  AGENT_IDS,
  MAX_MESSAGE_CHARS,
  MAX_MESSAGES,
  MAX_ORDER_CHARS,
  MAX_PENDING_TASKS,
  ORDER_CHANNELS,
  ROLE_INSTRUCTIONS,
  TEAM,
  TEAM_ORDER,
} from '../shared/office-config.js';
import { cleanErrorMessage, runAgent } from './opencode.js';
import { CompileErrorTracker } from './compile-errors.js';
import { AgentWorktrees } from './worktrees.js';

export class OfficeError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'OfficeError';
    this.status = status;
    this.code = code;
  }
}

const STATE_FORMAT = 2;
const STATUSES = new Set(['libre', 'trabajando', 'terminado', 'error']);
const SESSION_RE = /^[A-Za-z0-9_-]{6,160}$/;
const MESSAGES_PER_CHANNEL = Math.floor(MAX_MESSAGES / ORDER_CHANNELS.length);
const AUTHOR_SET = new Set(['boss', 'system', ...AGENT_IDS]);
const COMPILE_REPEAT_LIMIT = 3;
const FIRST_AGENT = 'programador';

function buildTaskPrompt(task) {
  const role = ROLE_INSTRUCTIONS[task.agentId];
  const context = task.team
    ? [
        'El jefe envió esta orden a todo el equipo. Cada empleado trabaja en su propia copia del proyecto (un git worktree distinto); la oficina junta los cambios de cada uno de forma ordenada en la rama principal.',
        'Si eres Programador, trabajas primero: cuando termines, tus cambios se integrarán para que Revisor y Tester los vean en sus copias. Si eres Revisor o Tester, esperas a que Programador termine y trabajas en tu propia copia ya actualizada con sus cambios; después la oficina integrará lo tuyo de uno en uno.',
        'No intentes juntar ramas ni tocar la copia de otro empleado.',
      ].join(' ')
    : [
        'El jefe te envía esta orden directamente. Trabajas en tu propia copia del proyecto (un git worktree distinto) y la oficina integra tus cambios en la rama principal al terminar.',
        'Si eres Revisor o Tester y Programador tenía trabajo, esperas a que termine y tu copia ya incluye sus cambios integrados. No intentes juntar ramas ni tocar la copia de otro empleado.',
      ].join(' ');
  return [
    role,
    '',
    context,
    '',
    'Trabaja en el directorio de trabajo actual con las herramientas disponibles. Responde en español, de forma clara y concreta. No inventes resultados: basa tu respuesta en lo que realmente hiciste o comprobaste. Nunca escribas ni muestres claves de API, tokens ni variables de entorno en tu respuesta.',
    '',
    'Si la compilación falla, lee el error antes de reintentar; no repitas una y otra vez el mismo intento en bucle. Deja tus cambios guardados en tu copia: la oficina los confirmará e integrará cuando termines.',
    '',
    'Orden del jefe:',
    task.text,
  ].join('\n');
}

function normalizeMessage(raw, makeId, nowMs) {
  if (!raw || typeof raw !== 'object') return null;
  if (!ORDER_CHANNELS.includes(raw.channel)) return null;
  if (!AUTHOR_SET.has(raw.author)) return null;
  if (typeof raw.text !== 'string' || !raw.text.trim()) return null;
  const message = {
    id: typeof raw.id === 'string' && raw.id.length <= 80 ? raw.id : makeId('msg'),
    channel: raw.channel,
    author: raw.author,
    text: raw.text.replace(/\r\n/g, '\n').slice(0, MAX_MESSAGE_CHARS),
    ts: Number.isFinite(raw.ts) ? raw.ts : nowMs,
  };
  if (typeof raw.kind === 'string' && raw.kind.length <= 30) message.kind = raw.kind;
  if (typeof raw.taskId === 'string' && raw.taskId.length <= 80) message.taskId = raw.taskId;
  if (typeof raw.orderId === 'string' && raw.orderId.length <= 80) message.orderId = raw.orderId;
  return message;
}

function cloneMessage(message) {
  return { ...message };
}

function normalizeAgent(raw) {
  const saved = raw && typeof raw === 'object' ? raw : {};
  const model = typeof saved.model === 'string' && saved.model.length > 0 && saved.model.length <= 200 ? saved.model : null;
  const sessionId = typeof saved.sessionId === 'string' && SESSION_RE.test(saved.sessionId) ? saved.sessionId : null;
  const status = STATUSES.has(saved.status) ? saved.status : 'libre';
  const detail = typeof saved.detail === 'string' ? saved.detail.slice(0, 600) : null;
  return { model, sessionId, status, detail };
}

function normalizeAttempts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(-COMPILE_REPEAT_LIMIT * 2)
    .map((item, index) => ({
      attempt: Number.isInteger(item.attempt) && item.attempt > 0 ? item.attempt : index + 1,
      excerpt: cleanErrorMessage(item.excerpt, 'Error de compilación.'),
    }));
}

function normalizePause(raw) {
  if (!raw || typeof raw !== 'object' || raw.active !== true) return null;
  if (raw.kind !== 'compile-repeat') return null;
  if (!AGENT_BY_ID[raw.agentId]) return null;
  if (!ORDER_CHANNELS.includes(raw.channel)) return null;
  const attempts = normalizeAttempts(raw.attempts);
  return {
    active: true,
    kind: 'compile-repeat',
    agentId: raw.agentId,
    agentName: AGENT_BY_ID[raw.agentId].name,
    error: cleanErrorMessage(raw.error, 'Error de compilación.'),
    attempts,
    count: Number.isInteger(raw.count) && raw.count >= COMPILE_REPEAT_LIMIT ? raw.count : COMPILE_REPEAT_LIMIT,
    taskId: typeof raw.taskId === 'string' && raw.taskId.length <= 80 ? raw.taskId : null,
    orderId: typeof raw.orderId === 'string' && raw.orderId.length <= 80 ? raw.orderId : null,
    channel: raw.channel,
    at: Number.isFinite(raw.at) ? raw.at : Date.now(),
  };
}

function summarizeTaskText(text) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 64 ? `${clean.slice(0, 61)}…` : clean || 'orden del jefe';
}

/**
 * Núcleo de Mi Oficina: estado persistente, cola FIFO por agente, copias de
 * trabajo con git worktree y ejecución de OpenCode.
 *
 * - Cada empleado tiene su propia copia (data/worktrees/<agente>).
 * - Como máximo hay una tarea activa por agente.
 * - Revisor y Tester no empiezan mientras Programador tenga trabajo activo o
 *   pendiente: primero terminan los cambios de Programador y se integran.
 * - Al terminar una tarea bien, sus cambios se confirman en su worktree y se
 *   integran en la rama principal de uno en uno.
 * - Si el mismo error de compilación ocurre 3 veces en una tarea, se detiene
 *   esa tarea, Tester avisa en el chat y la oficina queda en espera hasta que
 *   el jefe responda con una nueva orden.
 */
export class Office {
  constructor({ config, logger = console, runner = runAgent, idFactory, worktrees } = {}) {
    if (!config) throw new Error('Office necesita una configuración.');
    this.config = config;
    this.logger = logger;
    this.runner = runner;
    this.idFactory = idFactory || ((prefix) => `${prefix}_${crypto.randomUUID()}`);
    this.now = () => Date.now();
    this.bootId = crypto.randomUUID();
    this.version = 0;
    this.agents = Object.fromEntries(AGENT_IDS.map((id) => [id, normalizeAgent(null)]));
    this.messages = [];
    this.queue = [];
    // Una tarea activa como máximo por agente (Map: agentId -> task).
    this.activeTasks = new Map();
    // Pausa de la oficina tras repetirse 3 veces el mismo error de compilación.
    this.pause = null;
    this.stopping = false;
    this.listeners = new Set();
    this.statePath = path.join(config.dataDir, 'state.json');
    this.worktrees =
      worktrees ||
      new AgentWorktrees({
        workspaceDir: config.workspaceDir,
        dataDir: config.dataDir,
        logger,
      });
  }

  init() {
    fs.mkdirSync(this.config.dataDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(this.config.workspaceDir, { recursive: true });
    this._load();
    // Un estado recién cargado siempre queda guardado y con versión nueva.
    this.version = Math.max(0, Number(this.version) || 0) + 1;
    this._save();
    return this;
  }

  _load() {
    let loaded = null;
    try {
      loaded = JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        const backup = `${this.statePath}.corrupt-${Date.now()}`;
        try {
          fs.renameSync(this.statePath, backup);
        } catch {
          // Si no se puede apartar, se empieza con estado limpio.
        }
        this.logger?.warn?.(`[oficina] state.json no se pudo leer; se guardó una copia en ${backup}.`);
      }
    }

    if (!loaded || typeof loaded !== 'object') return;
    this.version = Number.isFinite(loaded.version) ? loaded.version : 0;

    const savedAgents = loaded.agents && typeof loaded.agents === 'object' ? loaded.agents : {};
    const messages = Array.isArray(loaded.messages)
      ? loaded.messages.map((raw) => normalizeMessage(raw, this.idFactory, this.now())).filter(Boolean)
      : [];
    this.messages = messages;

    for (const id of AGENT_IDS) {
      const agent = normalizeAgent(savedAgents[id]);
      if (agent.status === 'trabajando') {
        const detail = 'La tarea se interrumpió cuando se reinició el servidor.';
        agent.status = 'error';
        agent.detail = detail;
        this.messages.push({
          id: this.idFactory('msg'),
          channel: id,
          author: 'system',
          kind: 'error',
          text: `${AGENT_BY_ID[id].name}: ${detail}`,
          ts: this.now(),
        });
      }
      this.agents[id] = agent;
    }
    this.pause = normalizePause(loaded.pause);
    this._enforceMessageLimits();
  }

  _snapshotForDisk() {
    const agents = {};
    for (const id of AGENT_IDS) {
      const agent = this.agents[id];
      agents[id] = {
        model: agent.model,
        sessionId: agent.sessionId,
        status: agent.status,
        detail: agent.detail,
      };
    }
    return {
      format: STATE_FORMAT,
      version: this.version,
      savedAt: new Date(this.now()).toISOString(),
      agents,
      messages: this.messages,
      pause: this.pause ? this._publicPause() : null,
    };
  }

  _save() {
    const tmp = `${this.statePath}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(this._snapshotForDisk()), { mode: 0o600 });
      fs.renameSync(tmp, this.statePath);
      try {
        fs.chmodSync(this.statePath, 0o600);
      } catch {
        // En algunos sistemas de archivos montados (p. ej. /sdcard) chmod no aplica.
      }
    } catch (err) {
      this.logger?.error?.(`[oficina] No se pudo guardar el estado: ${err?.message || err}`);
    }
  }

  /** Suscribe un oyente a cada cambio de estado (para SSE). Devuelve baja. */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _notify() {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        this.logger?.warn?.(`[oficina] Error avisando de un cambio: ${err?.message || err}`);
      }
    }
  }

  _commit() {
    this.version += 1;
    this._save();
    this._notify();
  }

  _enforceMessageLimits() {
    const perChannel = new Map();
    for (let index = this.messages.length - 1; index >= 0; index -= 1) {
      const message = this.messages[index];
      const count = (perChannel.get(message.channel) || 0) + 1;
      perChannel.set(message.channel, count);
      if (count > MESSAGES_PER_CHANNEL) this.messages[index] = null;
    }
    this.messages = this.messages.filter(Boolean);
    if (this.messages.length > MAX_MESSAGES) {
      this.messages = this.messages.slice(this.messages.length - MAX_MESSAGES);
    }
  }

  _appendMessage(raw) {
    const message = normalizeMessage(raw, this.idFactory, this.now());
    if (!message) return null;
    this.messages.push(message);
    this._enforceMessageLimits();
    return message;
  }

  _cleanAgentText(value) {
    const text = String(value ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .trim();
    if (!text) return '(El agente terminó sin una respuesta de texto.)';
    return text.length > MAX_MESSAGE_CHARS ? `${text.slice(0, MAX_MESSAGE_CHARS - 1)}…` : text;
  }

  _assertAgent(agentId) {
    if (!AGENT_BY_ID[agentId]) {
      throw new OfficeError(404, 'UNKNOWN_AGENT', 'Ese empleado no existe.');
    }
  }

  _publicPause() {
    if (!this.pause) return null;
    const pause = this.pause;
    return {
      active: true,
      kind: pause.kind,
      agentId: pause.agentId,
      agentName: pause.agentName,
      error: pause.error,
      attempts: pause.attempts.map((item) => ({ ...item })),
      count: pause.count,
      taskId: pause.taskId,
      orderId: pause.orderId,
      channel: pause.channel,
      at: pause.at,
    };
  }

  _publicAlert() {
    if (!this.pause) return null;
    const pause = this.pause;
    return {
      kind: 'compile-repeat',
      agentId: pause.agentId,
      agentName: pause.agentName,
      error: pause.error,
      count: pause.count,
      channel: pause.channel,
      at: pause.at,
    };
  }

  _programadorHasWork() {
    if (this.activeTasks.has(FIRST_AGENT)) return true;
    return this.queue.some((task) => task.agentId === FIRST_AGENT && !task.cancelRequested);
  }

  getPublicState() {
    const pauseActive = Boolean(this.pause);
    const firstBusy = this._programadorHasWork();
    const pending = this.queue.map((task) => {
      let waitingFor = null;
      if (pauseActive) waitingFor = 'jefe';
      else if (task.agentId !== FIRST_AGENT && firstBusy) waitingFor = FIRST_AGENT;
      return {
        id: task.id,
        orderId: task.orderId,
        agentId: task.agentId,
        channel: task.channel,
        team: task.team,
        enqueuedAt: task.enqueuedAt,
        waitingFor,
      };
    });
    const pendingCounts = {};
    for (const task of pending) pendingCounts[task.agentId] = (pendingCounts[task.agentId] || 0) + 1;

    const agents = {};
    for (const id of AGENT_IDS) {
      const agent = this.agents[id];
      const running = this.activeTasks.has(id);
      let waitingFor = null;
      if (!running && agent.status === 'trabajando') {
        if (pauseActive) waitingFor = 'jefe';
        else if (id !== FIRST_AGENT && firstBusy) waitingFor = FIRST_AGENT;
      }
      agents[id] = {
        model: agent.model,
        status: agent.status,
        detail: agent.detail,
        phase: running ? 'running' : agent.status === 'trabajando' ? 'queued' : null,
        queued: pendingCounts[id] || 0,
        waitingFor,
        alert: id === 'tester' ? this._publicAlert() : null,
      };
    }

    const active = [...this.activeTasks.values()].map((task) => ({
      id: task.id,
      orderId: task.orderId,
      agentId: task.agentId,
      channel: task.channel,
      team: task.team,
      startedAt: task.startedAt,
    }));
    return {
      bootId: this.bootId,
      version: this.version,
      serverTime: this.now(),
      agents,
      messages: this.messages.map(cloneMessage),
      queue: {
        active,
        pending,
      },
      pause: this._publicPause(),
      limits: {
        maxOrderChars: MAX_ORDER_CHARS,
        maxPendingTasks: MAX_PENDING_TASKS,
      },
    };
  }

  submitOrder(target, text) {
    if (this.stopping) throw new OfficeError(503, 'STOPPING', 'El servidor se está apagando.');
    if (!ORDER_CHANNELS.includes(target)) {
      throw new OfficeError(400, 'BAD_TARGET', 'Destinatario no válido.');
    }
    if (typeof text !== 'string') {
      throw new OfficeError(400, 'BAD_ORDER', 'La orden debe ser texto.');
    }
    const clean = text.replace(/\r\n/g, '\n').trim();
    if (!clean) throw new OfficeError(400, 'EMPTY_ORDER', 'Escribe una orden antes de enviar.');
    if (clean.length > MAX_ORDER_CHARS) {
      throw new OfficeError(400, 'ORDER_TOO_LONG', `La orden es demasiado larga (máximo ${MAX_ORDER_CHARS} caracteres).`);
    }

    const recipients = target === TEAM ? TEAM_ORDER : [target];
    const totalTasks = this.activeTasks.size + this.queue.length + recipients.length;
    if (totalTasks > MAX_PENDING_TASKS) {
      throw new OfficeError(
        429,
        'QUEUE_FULL',
        `Hay demasiadas órdenes en cola (máximo ${MAX_PENDING_TASKS}). Espera a que terminen algunas.`,
      );
    }

    // Cualquier orden nueva del jefe es su respuesta: levanta la pausa.
    const wasPaused = Boolean(this.pause);
    if (wasPaused) {
      this.logger?.info?.('[oficina] El jefe respondió; se reanuda el trabajo tras la alerta de compilación.');
      this.pause = null;
    }

    const channel = target === TEAM ? TEAM : target;
    const ts = this.now();
    const orderId = this.idFactory('ord');
    this._appendMessage({
      id: this.idFactory('msg'),
      channel,
      author: 'boss',
      text: clean,
      ts,
      orderId,
    });

    const tasks = [];
    for (const agentId of recipients) {
      const task = {
        id: this.idFactory('task'),
        orderId,
        agentId,
        channel,
        team: target === TEAM,
        text: clean,
        enqueuedAt: ts,
        cancelRequested: false,
      };
      this.queue.push(task);
      tasks.push(task);
      const agent = this.agents[agentId];
      agent.status = 'trabajando';
      agent.detail = null;
    }

    if (wasPaused) {
      // Al responder, quien no tenga trabajo nuevo ni pendiente vuelve a estar
      // libre; se limpia también el aviso rojo que dejó Tester.
      for (const id of AGENT_IDS) {
        const agent = this.agents[id];
        const hasWork =
          this.activeTasks.has(id) || this.queue.some((task) => task.agentId === id && !task.cancelRequested);
        if (hasWork) continue;
        const alertDetail = id === 'tester' && agent.status === 'error' && /^Alerta:/i.test(agent.detail || '');
        if (agent.status === 'trabajando' || alertDetail) {
          agent.status = 'libre';
          agent.detail = null;
        }
      }
    }

    this._commit();
    this._pump();
    return {
      orderId,
      tasks: tasks.map((task) => ({ id: task.id, agentId: task.agentId, channel: task.channel })),
    };
  }

  /**
   * Arranca todas las tareas en cola que puedan empezar ya:
   * - una tarea activa como máximo por agente;
   * - con la oficina en pausa no arranca nada;
   * - Revisor y Tester esperan a que Programador no tenga nada activo ni en cola.
   */
  _pump() {
    if (this.stopping || this.pause || this.queue.length === 0) return;
    const waiting = [];
    while (this.queue.length > 0) {
      const task = this.queue.shift();
      if (task.cancelRequested) continue;
      if (this.activeTasks.has(task.agentId)) {
        waiting.push(task);
        continue;
      }
      if (task.agentId !== FIRST_AGENT && this._programadorHasWork()) {
        waiting.push(task);
        continue;
      }
      this._startTask(task);
    }
    this.queue = waiting;
  }

  _startTask(task) {
    const agent = this.agents[task.agentId];
    task.startedAt = this.now();
    task.abortController = new AbortController();
    task.modelAtStart = agent.model;
    task.finished = new Promise((resolve) => {
      task.resolveFinished = resolve;
    });
    task.cancelRequested = false;
    task.compileAlert = null;

    this.activeTasks.set(task.agentId, task);
    agent.status = 'trabajando';
    agent.detail = null;
    this._commit();
    this.logger?.info?.(`[oficina] ${AGENT_BY_ID[task.agentId].name}: comienza una orden (${task.channel}).`);
    this._execute(task).catch((err) => {
      this.logger?.error?.(`[oficina] Fallo interno al ejecutar una tarea: ${err?.message || err}`);
    });
  }

  _raiseCompileAlert(task, alert) {
    const meta = AGENT_BY_ID[task.agentId];
    const agent = this.agents[task.agentId];
    const at = this.now();
    const error = cleanErrorMessage(alert.error, 'Error de compilación.');
    const attempts = normalizeAttempts(alert.attempts).map((item, index) => ({
      attempt: index + 1,
      excerpt: item.excerpt,
    }));
    const count = Number.isInteger(alert.count) ? alert.count : COMPILE_REPEAT_LIMIT;
    const detail = cleanErrorMessage(
      `El mismo error de compilación ocurrió ${count} veces: ${error}`,
      'Error de compilación repetido.',
    );

    agent.status = 'error';
    agent.detail = detail;

    const pause = {
      active: true,
      kind: 'compile-repeat',
      agentId: task.agentId,
      agentName: meta.name,
      error,
      attempts,
      count,
      taskId: task.id,
      orderId: task.orderId,
      channel: task.channel,
      at,
    };
    if (!this.pause) this.pause = pause;

    // Las tareas pendientes de la misma orden se descartan: sin la tarea
    // detenida no siguen adelante ni se reintentan solas.
    const affected = new Set();
    this.queue = this.queue.filter((pending) => {
      if (pending.orderId !== task.orderId) return true;
      pending.cancelRequested = true;
      affected.add(pending.agentId);
      return false;
    });
    const alertDetail = 'Alerta: mismo error de compilación 3 veces. Esperando orden del jefe.';
    for (const id of affected) {
      if (id === task.agentId || id === 'tester') continue;
      const otherWork =
        this.activeTasks.has(id) || this.queue.some((pending) => pending.agentId === id && !pending.cancelRequested);
      if (otherWork) continue;
      const other = this.agents[id];
      if (other.status === 'trabajando') {
        other.status = 'libre';
        other.detail = null;
      }
    }
    // Tester queda avisando en la oficina aunque su tarea no fuera esta orden.
    const testerBusy =
      this.activeTasks.has('tester') || this.queue.some((pending) => pending.agentId === 'tester' && !pending.cancelRequested);
    if (!testerBusy || task.agentId === 'tester') {
      this.agents.tester.status = 'error';
      this.agents.tester.detail = alertDetail;
    }

    const attemptLines = attempts.length
      ? attempts.map((item) => `${item.attempt}. ${item.excerpt}`).join('\n')
      : '(sin detalle de los intentos)';
    const text = [
      `Tester avisa: se detuvo la tarea de ${meta.name} porque el mismo error de compilación ocurrió ${count} veces.`,
      `Error: ${error}`,
      'Lo ya intentado:',
      attemptLines,
      'La oficina queda en espera: no se reintentará nada hasta que el jefe responda con una nueva orden.',
    ].join('\n');
    this._appendMessage({
      id: this.idFactory('msg'),
      channel: task.channel,
      author: 'tester',
      kind: 'alert',
      text,
      ts: at,
      taskId: task.id,
      orderId: task.orderId,
    });
    this.logger?.warn?.(`[oficina] ${meta.name}: mismo error de compilación ${count} veces; tarea detenida y oficina en espera.`);
  }

  async _execute(task) {
    const agent = this.agents[task.agentId];
    const meta = AGENT_BY_ID[task.agentId];
    const tracker = new CompileErrorTracker({ threshold: COMPILE_REPEAT_LIMIT });
    let cancelled = false;
    let failed = null;
    let compileAlert = null;
    let prepared = false;
    let mergedStarted = false;
    let shouldDiscard = false;

    const onActivity = (text) => {
      if (task.compileAlert || task.cancelRequested || task.cancelledByCompile) return;
      const tripped = tracker.inspect(text);
      if (!tripped) return;
      task.compileAlert = tripped;
      task.cancelledByCompile = true;
      try {
        task.abortController.abort();
      } catch {
        // El proceso pudo terminar justo antes.
      }
    };

    try {
      const worktree = await this.worktrees.prepare(task.agentId);
      prepared = true;

      if (task.cancelRequested) {
        cancelled = true;
        shouldDiscard = true;
      } else {
        const result = await this.runner({
          bin: this.config.opencodeBin,
          cwd: worktree.path,
          model: agent.model,
          sessionId: agent.sessionId,
          prompt: buildTaskPrompt(task),
          timeoutMs: this.config.taskTimeoutMs,
          signal: task.abortController.signal,
          onSpawn: (child) => {
            task.child = child;
          },
          onActivity,
        });

        if (task.compileAlert) {
          compileAlert = task.compileAlert;
          shouldDiscard = true;
        } else if (task.cancelRequested) {
          cancelled = true;
          shouldDiscard = true;
        } else {
          const late = tracker.inspect(result?.text);
          if (late) {
            compileAlert = late;
            shouldDiscard = true;
          } else {
            const commitMessage = `[oficina] ${meta.name}: ${summarizeTaskText(task.text)}`;
            const collected = await this.worktrees.collect(task.agentId, { message: commitMessage });
            if (collected.changed) {
              mergedStarted = true;
              await this.worktrees.integrate(task.agentId, {
                message: `Integrar cambios de ${meta.name}: ${summarizeTaskText(task.text)}`,
              });
            }

            if (typeof result?.sessionId === 'string' && SESSION_RE.test(result.sessionId) && agent.model === task.modelAtStart) {
              agent.sessionId = result.sessionId;
            }
            this._appendMessage({
              id: this.idFactory('msg'),
              channel: task.channel,
              author: task.agentId,
              text: this._cleanAgentText(result?.text),
              ts: this.now(),
              taskId: task.id,
              orderId: task.orderId,
            });
            agent.status = 'terminado';
            agent.detail = null;
            const seconds = Math.max(0, Math.round((this.now() - task.startedAt) / 100) / 10);
            this.logger?.info?.(`[oficina] ${meta.name}: terminado en ${seconds}s.`);
          }
        }
      }
    } catch (err) {
      if (task.compileAlert) {
        compileAlert = task.compileAlert;
        shouldDiscard = true;
      } else if (task.cancelRequested || err?.code === 'ABORTED') {
        cancelled = true;
        shouldDiscard = true;
      } else {
        failed = err;
        shouldDiscard = prepared && !mergedStarted;
      }
    }

    // Primero se limpia la copia (si hay que descartar cambios a medias) y
    // después se publica el estado final, para que nunca se vea "error" con
    // restos de la tarea fallida en el worktree.
    if (shouldDiscard) {
      try {
        await this.worktrees.discard(task.agentId);
      } catch (err) {
        this.logger?.warn?.(`[oficina] No se pudo limpiar la copia de ${meta.name}: ${err?.message || err}`);
      }
    }

    if (compileAlert) {
      this._raiseCompileAlert(task, compileAlert);
    } else if (failed) {
      const message = cleanErrorMessage(failed?.message, 'El agente no pudo completar la orden.');
      agent.status = 'error';
      agent.detail = message;
      this._appendMessage({
        id: this.idFactory('msg'),
        channel: task.channel,
        author: 'system',
        kind: 'error',
        text: `${meta.name}: ${message}`,
        ts: this.now(),
        taskId: task.id,
        orderId: task.orderId,
      });
      this.logger?.warn?.(`[oficina] ${meta.name}: error (${message}).`);
    } else if (cancelled) {
      agent.status = 'libre';
      agent.detail = null;
      this._appendMessage({
        id: this.idFactory('msg'),
        channel: task.channel,
        author: 'system',
        kind: 'cancel',
        text: `${meta.name}: orden detenida por el jefe.`,
        ts: this.now(),
        taskId: task.id,
        orderId: task.orderId,
      });
      this.logger?.info?.(`[oficina] ${meta.name}: orden detenida por el jefe.`);
    }

    if (this.activeTasks.get(task.agentId) === task) this.activeTasks.delete(task.agentId);
    task.child = null;
    task.resolveFinished?.();
    this._commit();
    this._pump();
  }

  updateModel(agentId, model) {
    this._assertAgent(agentId);
    if (model !== null && (typeof model !== 'string' || model.length === 0 || model.length > 200)) {
      throw new OfficeError(400, 'BAD_MODEL', 'Modelo no válido.');
    }
    const agent = this.agents[agentId];
    if (agent.model === model) return;
    agent.model = model;
    // Cambiar de modelo abre una sesión limpia de OpenCode para ese empleado.
    agent.sessionId = null;
    this._commit();
  }

  markFree(agentId) {
    this._assertAgent(agentId);
    const agent = this.agents[agentId];
    const busy =
      this.activeTasks.has(agentId) ||
      this.queue.some((task) => task.agentId === agentId) ||
      agent.status === 'trabajando';
    if (busy) {
      throw new OfficeError(409, 'AGENT_BUSY', `${AGENT_BY_ID[agentId].name} todavía tiene trabajo en curso o en cola.`);
    }
    if (agent.status !== 'libre' || agent.detail !== null) {
      agent.status = 'libre';
      agent.detail = null;
      this._commit();
    }
  }

  stopAgent(agentId) {
    this._assertAgent(agentId);
    const meta = AGENT_BY_ID[agentId];
    const now = this.now();
    let changed = false;
    let canceledPending = 0;
    let stoppedActive = false;

    const kept = [];
    for (const task of this.queue) {
      if (task.agentId !== agentId) {
        kept.push(task);
        continue;
      }
      task.cancelRequested = true;
      canceledPending += 1;
      changed = true;
      this._appendMessage({
        id: this.idFactory('msg'),
        channel: task.channel,
        author: 'system',
        kind: 'cancel',
        text: `${meta.name}: orden cancelada por el jefe.`,
        ts: now,
        taskId: task.id,
        orderId: task.orderId,
      });
    }
    this.queue = kept;

    const active = this.activeTasks.get(agentId);
    if (active) {
      stoppedActive = true;
      changed = true;
      if (!active.cancelRequested) {
        active.cancelRequested = true;
        active.abortController.abort();
      }
    } else if (canceledPending > 0) {
      const agent = this.agents[agentId];
      if (agent.status === 'trabajando' && !this.queue.some((task) => task.agentId === agentId)) {
        agent.status = 'libre';
        agent.detail = null;
      }
    }

    if (!changed) {
      throw new OfficeError(409, 'NOTHING_TO_STOP', `${meta.name} no tiene ninguna orden en curso ni en cola.`);
    }

    this._commit();
    this._pump();
    return { stoppedActive, canceledPending };
  }

  async shutdown() {
    this.stopping = true;
    this.queue = [];
    const active = [...this.activeTasks.values()];
    if (active.length === 0) return;
    for (const task of active) {
      if (!task.cancelRequested) {
        task.cancelRequested = true;
        task.abortController.abort();
      }
    }
    await Promise.race([
      Promise.all(active.map((task) => task.finished)),
      new Promise((resolve) => {
        const timer = setTimeout(resolve, 4000);
        timer.unref?.();
      }),
    ]);
  }
}
