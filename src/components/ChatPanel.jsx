import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AGENTS,
  AGENT_BY_ID,
  MAX_ORDER_CHARS,
  STATUS_COLORS,
  STATUS_LABELS,
  TEAM,
} from '../../shared/office-config.js';
import RichText from './RichText.jsx';
import {
  AlertIcon,
  BranchIcon,
  ChevronDownIcon,
  CloseIcon,
  SendIcon,
  SparkIcon,
  StopIcon,
  UsersIcon,
} from './Icons.jsx';

const timeFormatter = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });

function formatTime(ts) {
  try {
    return timeFormatter.format(new Date(ts));
  } catch {
    return '';
  }
}

function shortenModel(model) {
  if (!model) return 'Automático';
  const slash = model.indexOf('/');
  return slash >= 0 ? model.slice(slash + 1) : model;
}

function StatusBadge({ status, phase, waitingFor, alert }) {
  if (alert) {
    return (
      <span
        className="status-badge status-alert"
        title={`Tester avisa: el mismo error de compilación ocurrió ${alert.count || 3} veces. La oficina espera una nueva orden del jefe.`}
      >
        <AlertIcon size={12} />
        <span className="status-text">Alerta</span>
      </span>
    );
  }
  const title =
    status === 'trabajando' && phase === 'queued'
      ? waitingFor === 'programador'
        ? 'En espera de que Programador termine'
        : waitingFor === 'jefe'
          ? 'En pausa hasta que el jefe responda'
          : 'En cola'
      : STATUS_LABELS[status];
  return (
    <span className={`status-badge status-${status}`} title={title}>
      <span className="status-dot" aria-hidden="true" />
      <span className="status-text">{STATUS_LABELS[status] || status}</span>
      {status === 'trabajando' && phase === 'queued' ? (
        <span className="status-sub">
          · {waitingFor === 'jefe' ? 'espera tu orden' : waitingFor === 'programador' ? 'espera a Programador' : 'en cola'}
        </span>
      ) : null}
    </span>
  );
}

function AlertBanner({ pause }) {
  if (!pause?.active) return null;
  const attempts = Array.isArray(pause.attempts) ? pause.attempts : [];
  return (
    <div className="alert-banner" role="alert">
      <div className="alert-banner-head">
        <span className="alert-banner-icon" aria-hidden="true">
          <AlertIcon size={16} />
        </span>
        <strong>Tester avisa: el mismo error de compilación ocurrió {pause.count || 3} veces</strong>
      </div>
      <p className="alert-banner-error">
        <span>Error:</span> {pause.error}
      </p>
      {attempts.length > 0 ? (
        <div className="alert-banner-attempts">
          <span>Lo ya intentado:</span>
          <ol>
            {attempts.map((item) => (
              <li key={item.attempt}>
                <code>{item.excerpt}</code>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <p className="alert-banner-note">
        La tarea de {pause.agentName} se detuvo y la oficina está en espera. No se reintentará nada hasta que envíes una
        nueva orden.
      </p>
    </div>
  );
}

function AgentAvatar({ meta, extraClass = '' }) {
  return (
    <span className={`agent-avatar ${extraClass}`} style={{ '--avatar-color': meta.color }} aria-hidden="true">
      {meta.initial}
    </span>
  );
}

function MessageRow({ message }) {
  if (message.author === 'system') {
    const kind = message.kind === 'error' ? 'sys-error' : message.kind === 'cancel' ? 'sys-cancel' : 'sys-info';
    return (
      <div className={`sys-row ${kind}`}>
        <span>{message.text}</span>
      </div>
    );
  }
  if (message.author === 'boss') {
    return (
      <div className="msg-row boss-row">
        <div className="bubble boss-bubble">
          <RichText text={message.text} />
          <span className="msg-time boss-time">{formatTime(message.ts)}</span>
        </div>
      </div>
    );
  }
  const meta = AGENT_BY_ID[message.author];
  if (!meta) return null;
  const isAlert = message.kind === 'alert';
  return (
    <div className="msg-row agent-row">
      <AgentAvatar meta={meta} extraClass="msg-avatar" />
      <div
        className={`bubble agent-bubble ${isAlert ? 'alert-bubble' : ''}`}
        style={{ '--agent-color': meta.color, '--agent-soft': meta.soft }}
      >
        <div className="msg-meta">
          <strong>{meta.name}</strong>
          <span>{formatTime(message.ts)}</span>
        </div>
        {isAlert ? (
          <div className="alert-bubble-tag">
            <AlertIcon size={12} />
            Aviso del Tester
          </div>
        ) : null}
        <RichText text={message.text} />
      </div>
    </div>
  );
}

function TypingRow({ agentId, text, detail }) {
  const meta = AGENT_BY_ID[agentId];
  return (
    <div className="msg-row agent-row typing-row" role="status" aria-label={text}>
      <AgentAvatar meta={meta} extraClass="msg-avatar" />
      <div className="bubble agent-bubble typing-bubble" style={{ '--agent-color': meta.color, '--agent-soft': meta.soft }}>
        <div className="msg-meta">
          <strong>{meta.name}</strong>
          <span className="typing-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>
        <p className="typing-text">{text}</p>
        {detail ? <p className="typing-detail">{detail}</p> : null}
      </div>
    </div>
  );
}

function EmptyState({ isTeam, meta, onSuggestion }) {
  if (isTeam) {
    return (
      <div className="empty-state">
        <div className="empty-team-art" aria-hidden="true">
          <span className="empty-team-step">
            <span className="empty-team-avatar" style={{ background: AGENTS[0].color }}>
              {AGENTS[0].initial}
            </span>
            <span className="empty-team-arrow">→</span>
          </span>
          <span className="empty-team-pair">
            {AGENTS.slice(1).map((agent) => (
              <span key={agent.id} className="empty-team-avatar" style={{ background: agent.color }}>
                {agent.initial}
              </span>
            ))}
          </span>
        </div>
        <h3>Da una orden a todo el equipo</h3>
        <p>
          Programador trabaja primero en su propia copia. Cuando termina, Revisor y Tester reciben sus cambios, cada
          uno en su copia, y la oficina junta todo de uno en uno.
        </p>
        <div className="suggestions">
          {[
            'Crea una calculadora web sencilla con HTML, CSS y JavaScript y añade pruebas.',
            'Revisa el proyecto, corrige los errores que encuentres y añade un README claro.',
            'Añade pruebas para la funcionalidad principal y ejecútalas.',
          ].map((text) => (
            <button type="button" className="suggestion-chip" key={text} onClick={() => onSuggestion(text)}>
              <SparkIcon size={14} />
              <span>{text}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="empty-state">
      <AgentAvatar meta={meta} extraClass="empty-avatar" />
      <h3>Habla con {meta.name}</h3>
      <p className="empty-role">{meta.role}</p>
      <p>{meta.description} Toca una sugerencia o escribe tu propia orden.</p>
      <div className="suggestions">
        {meta.suggestions.map((text) => (
          <button type="button" className="suggestion-chip" key={text} onClick={() => onSuggestion(text)}>
            <SparkIcon size={14} />
            <span>{text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ChatPanel({
  office,
  target,
  onSelectTarget,
  draft,
  onDraftChange,
  onSend,
  sending,
  onOpenModel,
  onMarkFree,
  onStop,
  freeBusy,
  stopping,
  connection,
  onClose,
}) {
  const isTeam = target === TEAM;
  const meta = isTeam ? null : AGENT_BY_ID[target];
  const agent = isTeam ? null : office.agents[target];
  const queue = office.queue || { active: [], pending: [] };
  // Compatibilidad defensiva: `active` siempre es una lista, pero toleramos el formato antiguo.
  const activeTasks = Array.isArray(queue.active) ? queue.active : queue.active ? [queue.active] : [];
  const pendingTasks = Array.isArray(queue.pending) ? queue.pending : [];

  const messages = useMemo(
    () => office.messages.filter((message) => message.channel === target),
    [office.messages, target],
  );

  const teamActive = activeTasks.filter((task) => task.channel === TEAM);
  const teamPending = pendingTasks.filter((task) => task.channel === TEAM);
  const pause = office.pause?.active ? office.pause : null;
  const teamBusy = (teamActive.length > 0 || teamPending.length > 0) && !pause;

  const indicators = [];
  if (isTeam) {
    // Un indicador por empleado: Programador va primero; Revisor y Tester
    // esperan a que Programador termine y luego pueden trabajar a la vez.
    for (const agentMeta of AGENTS) {
      const running = teamActive.find((task) => task.agentId === agentMeta.id);
      if (running) {
        indicators.push({
          key: `active-${running.id}`,
          agentId: agentMeta.id,
          text: `${agentMeta.name} está trabajando en la orden del equipo…`,
          detail: null,
        });
        continue;
      }
      const waiting = teamPending.filter((task) => task.agentId === agentMeta.id);
      if (waiting.length > 0) {
        const waitingFor = waiting[0].waitingFor || null;
        const waitingFirst = waitingFor === 'programador' && agentMeta.id !== 'programador';
        indicators.push({
          key: `pending-${waiting[0].id}-${waitingFor || ''}`,
          agentId: agentMeta.id,
          text: waitingFirst
            ? `${agentMeta.name} espera a que Programador termine…`
            : waitingFor === 'jefe'
              ? `${agentMeta.name} está en pausa hasta que respondas…`
              : `${agentMeta.name} tiene una orden del equipo en cola…`,
          detail: waitingFirst
            ? 'Después trabajará en su propia copia con los cambios de Programador.'
            : waitingFor === 'jefe'
              ? 'Envía una nueva orden para reanudar el trabajo.'
              : waiting.length > 1
                ? `Órdenes del equipo en cola: ${waiting.length}.`
                : 'Esperando a que termine su tarea actual.',
        });
      }
    }
  } else if (agent?.status === 'trabajando') {
    const queued = agent.phase === 'queued';
    const waitingFirst = queued && agent.waitingFor === 'programador' && target !== 'programador';
    const waitingBoss = queued && agent.waitingFor === 'jefe';
    indicators.push({
      key: `${target}-${queued ? 'queued' : 'running'}-${agent.waitingFor || ''}`,
      agentId: target,
      text: waitingFirst
        ? 'Esperando a que Programador termine…'
        : waitingBoss
          ? 'En pausa hasta que respondas…'
          : queued
            ? 'En cola, esperando a que termine su tarea actual…'
            : 'Trabajando en tu orden…',
      detail: waitingFirst
        ? 'Cuando Programador acabe, tu copia se pondrá al día con sus cambios.'
        : waitingBoss
          ? 'Envía una nueva orden para reanudar el trabajo.'
          : queued
            ? agent.queued > 0
              ? `Órdenes en cola: ${agent.queued}.`
              : 'Cada empleado hace una tarea a la vez.'
            : 'Puedes seguir escribiendo; tu orden quedará en cola.',
    });
  }

  const indicatorKey = indicators
    .map((item) => `${item.key}:${item.text}:${item.detail || ''}`)
    .join('|');
  const listRef = useRef(null);
  const textareaRef = useRef(null);
  const nearBottomRef = useRef(true);
  const prevRef = useRef({ target, count: messages.length, indicatorKey: '' });
  const [nearBottom, setNearBottom] = useState(true);

  const scrollToBottom = (smooth = false) => {
    const el = listRef.current;
    if (!el) return;
    nearBottomRef.current = true;
    setNearBottom(true);
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const previous = prevRef.current;
    const targetChanged = previous.target !== target;
    const grew = messages.length > previous.count;
    const indicatorChanged = indicatorKey !== previous.indicatorKey;
    prevRef.current = { target, count: messages.length, indicatorKey };

    if (targetChanged) {
      nearBottomRef.current = true;
      setNearBottom(true);
      el.scrollTop = el.scrollHeight;
      return;
    }
    const lastIsBoss = messages.length > 0 && messages[messages.length - 1].author === 'boss';
    if ((grew || indicatorChanged) && (nearBottomRef.current || (grew && lastIsBoss))) {
      requestAnimationFrame(() => {
        const node = listRef.current;
        if (!node) return;
        node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
        nearBottomRef.current = true;
        setNearBottom(true);
      });
    }
  }, [target, messages, indicatorKey]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 112)}px`;
  }, [draft, target]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 56;
    if (atBottom !== nearBottomRef.current) {
      nearBottomRef.current = atBottom;
      setNearBottom(atBottom);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    scrollToBottom(false);
    await onSend(text);
  };

  const handleKeyDown = (event) => {
    // Enter envía; Mayús+Enter añade una nueva línea. En móvil el teclado
    // virtual también dispara Enter, así que se respeta la composición (IME).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
      event.preventDefault();
      handleSubmit(event);
    }
  };

  const handleSuggestion = (text) => {
    onDraftChange(text);
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      const end = ta.value.length;
      try {
        ta.setSelectionRange(end, end);
      } catch {
        // Algunos navegadores móviles no permiten seleccionar mientras se enfoca.
      }
    });
  };

  const placeholder = isTeam ? 'Orden para todo el equipo…' : `Orden para ${meta.name}…`;
  const modelText = agent ? shortenModel(agent.model) : '';
  const canMarkFree = agent && (agent.status === 'terminado' || agent.status === 'error');
  const canStop = agent && agent.status === 'trabajando';
  const teamSummary = pause
    ? 'En espera de tu orden'
    : teamActive.length > 0
      ? `${teamActive.length} trabajando${teamPending.length ? ` · ${teamPending.length} en cola` : ''}`
      : teamPending.length > 0
        ? `${teamPending.length} en cola`
        : 'Sin tareas activas';
  const teamSummaryTitle = pause
    ? 'La oficina está en pausa hasta que el jefe envíe una nueva orden.'
    : teamBusy
      ? [
          teamActive.length
            ? `Trabajando: ${teamActive.map((task) => AGENT_BY_ID[task.agentId]?.name).filter(Boolean).join(', ')}.`
            : null,
          teamPending.length ? `En cola: ${teamPending.length}.` : null,
        ]
          .filter(Boolean)
          .join(' ')
      : undefined;

  return (
    <section
      className={`panel ${isTeam ? 'panel-team' : 'panel-agent'}${onClose ? ' has-close' : ''}`}
      style={{ '--target-color': isTeam ? '#2f7f76' : meta.color, '--target-soft': isTeam ? '#e4f1ee' : meta.soft }}
      aria-label="Chat de Mi Oficina"
    >
      {onClose ? (
        <button
          type="button"
          className="panel-close"
          onClick={onClose}
          aria-label="Cerrar chat y volver a caminar"
          title="Cerrar chat"
        >
          <CloseIcon size={20} />
        </button>
      ) : null}
      <nav className="roster" aria-label="Elige con quién hablar">
        <button
          type="button"
          className={`roster-btn ${isTeam ? 'active' : ''}`}
          style={{ '--roster-color': '#2f7f76', '--roster-soft': '#e4f1ee' }}
          onClick={() => onSelectTarget(TEAM)}
          aria-pressed={isTeam}
          aria-label="Equipo"
        >
          <span className="roster-avatar roster-team">
            <UsersIcon size={14} />
            {teamBusy ? <span className="roster-status pulse" style={{ background: STATUS_COLORS.trabajando }} /> : null}
          </span>
          <span className="roster-name">Equipo</span>
        </button>
        {AGENTS.map((agentMeta) => {
          const state = office.agents[agentMeta.id];
          const active = target === agentMeta.id;
          const alert = Boolean(state.alert);
          return (
            <button
              type="button"
              key={agentMeta.id}
              className={`roster-btn ${active ? 'active' : ''} ${alert ? 'has-alert' : ''}`}
              style={{ '--roster-color': agentMeta.color, '--roster-soft': agentMeta.soft }}
              onClick={() => onSelectTarget(agentMeta.id)}
              aria-pressed={active}
              aria-label={`${agentMeta.name}: ${alert ? 'Alerta, esperando orden del jefe' : STATUS_LABELS[state.status]}`}
            >
              <span className="roster-avatar" style={{ background: agentMeta.color }}>
                {agentMeta.initial}
                <span
                  className={`roster-status ${state.status === 'trabajando' || alert ? 'pulse' : ''}`}
                  style={{ background: alert ? '#cc4b3f' : STATUS_COLORS[state.status] }}
                />
                {alert ? (
                  <span className="roster-alert" aria-hidden="true">
                    !
                  </span>
                ) : null}
              </span>
              <span className="roster-name">{agentMeta.name}</span>
            </button>
          );
        })}
      </nav>

      <div className="context-bar">
        {isTeam ? (
          <>
            <div className="context-left">
              <span className={`turn-dot ${teamBusy ? 'is-on' : ''}`} aria-hidden="true" />
              <span className="context-text" title={teamSummaryTitle}>
                {teamSummary}
              </span>
            </div>
            <span
              className="chain-chip"
              title="Cada empleado trabaja en su propia copia del proyecto y la oficina junta los cambios de uno en uno."
            >
              <BranchIcon size={14} />
              1 copia por empleado
            </span>
          </>
        ) : (
          <>
            <div className="context-left">
              <StatusBadge
                status={agent.status}
                phase={agent.phase}
                waitingFor={agent.waitingFor}
                alert={agent.alert}
              />
              {canMarkFree ? (
                <button
                  type="button"
                  className="mini-action"
                  onClick={onMarkFree}
                  disabled={freeBusy}
                  title={`Marcar a ${meta.name} como libre`}
                >
                  {freeBusy ? '…' : 'Listo'}
                </button>
              ) : null}
              {canStop ? (
                <button
                  type="button"
                  className="mini-action danger"
                  onClick={onStop}
                  disabled={stopping}
                  title={`Detener las órdenes de ${meta.name}`}
                >
                  {stopping ? (
                    'Deteniendo…'
                  ) : (
                    <>
                      <StopIcon size={12} />
                      Detener
                    </>
                  )}
                </button>
              ) : null}
            </div>
            <button
              type="button"
              className="model-chip"
              onClick={onOpenModel}
              title={`Modelo de ${meta.name}: ${agent.model || 'Automático'}`}
              aria-label={`Elegir modelo de ${meta.name}. Actual: ${agent.model || 'Automático'}`}
            >
              <SparkIcon size={14} />
              <strong>{modelText}</strong>
              <ChevronDownIcon size={14} />
            </button>
          </>
        )}
      </div>

      {connection === 'lost' ? (
        <div className="connection-banner" role="status">
          Sin conexión con el servidor. Reintentando…
        </div>
      ) : null}

      <AlertBanner pause={pause} />

      <div className="messages-wrap">
        <div
          className="messages"
          ref={listRef}
          onScroll={handleScroll}
          role="log"
          aria-label={isTeam ? 'Conversación con el equipo' : `Conversación con ${meta.name}`}
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <EmptyState isTeam={isTeam} meta={meta} onSuggestion={handleSuggestion} />
          ) : (
            messages.map((message) => <MessageRow key={message.id} message={message} />)
          )}
          {indicators.map((indicator) => (
            <TypingRow
              key={indicator.key}
              agentId={indicator.agentId}
              text={indicator.text}
              detail={indicator.detail}
            />
          ))}
        </div>
        {!nearBottom ? (
          <button type="button" className="jump-btn" onClick={() => scrollToBottom(true)} aria-label="Ir al final del chat">
            <ChevronDownIcon size={20} />
          </button>
        ) : null}
      </div>

      <form className="composer" onSubmit={handleSubmit}>
        <div className="composer-field">
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            maxLength={MAX_ORDER_CHARS}
            enterKeyHint="send"
            autoCapitalize="sentences"
            autoCorrect="on"
            spellCheck="true"
          />
          {draft.length > 3500 ? (
            <span className="char-counter">
              {draft.length}/{MAX_ORDER_CHARS}
            </span>
          ) : null}
        </div>
        <button
          type="submit"
          className="send-btn"
          disabled={!draft.trim() || sending}
          aria-label={isTeam ? 'Enviar orden al equipo' : `Enviar orden a ${meta.name}`}
        >
          {sending ? <span className="btn-spinner" aria-hidden="true" /> : <SendIcon size={22} />}
        </button>
      </form>
    </section>
  );
}
