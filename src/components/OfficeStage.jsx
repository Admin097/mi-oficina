import { useEffect, useRef, useState } from 'react';
import { AGENT_BY_ID } from '../../shared/office-config.js';
import { createOfficeScene } from '../office/createOfficeScene.js';
import {
  CameraResetIcon,
  ChatBubbleIcon,
  FirstPersonIcon,
  LogoMark,
  OrbitViewIcon,
} from './Icons.jsx';

const HINT_KEY = 'mi-oficina:hint-seen';

function LookZone({ onLook }) {
  const dragRef = useRef(null);
  const onLookRef = useRef(onLook);
  onLookRef.current = onLook;

  const handleDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // La captura no está disponible en algunos navegadores.
    }
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const handleMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (dx !== 0 || dy !== 0) onLookRef.current?.(dx, dy);
  };

  const handleEnd = (event) => {
    if (dragRef.current?.id === event.pointerId) dragRef.current = null;
  };

  return (
    <div
      className="fp-look-zone"
      aria-hidden="true"
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
      onLostPointerCapture={handleEnd}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
}

function Joystick({ onMove, onStart }) {
  const baseRef = useRef(null);
  const knobRef = useRef(null);
  const dragRef = useRef(null);
  const onMoveRef = useRef(onMove);
  const onStartRef = useRef(onStart);
  onMoveRef.current = onMove;
  onStartRef.current = onStart;

  const setKnob = (dx, dy) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  useEffect(
    () => () => {
      dragRef.current = null;
      onMoveRef.current?.(0, 0);
    },
    [],
  );

  const update = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    let dx = event.clientX - drag.cx;
    let dy = event.clientY - drag.cy;
    const distance = Math.hypot(dx, dy);
    if (distance > drag.max) {
      dx = (dx / distance) * drag.max;
      dy = (dy / distance) * drag.max;
    }
    setKnob(dx, dy);
    onMoveRef.current?.(dx / drag.max, dy / drag.max);
  };

  const handleDown = (event) => {
    if (dragRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const base = baseRef.current;
    if (!base) return;
    event.preventDefault();
    const rect = base.getBoundingClientRect();
    const max = Math.max(16, rect.width * 0.24);
    dragRef.current = {
      id: event.pointerId,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      max,
    };
    try {
      base.setPointerCapture(event.pointerId);
    } catch {
      // Sin captura, los eventos siguen llegando mientras el dedo siga dentro.
    }
    onStartRef.current?.();
    update(event);
  };

  const handleEnd = (event) => {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return;
    dragRef.current = null;
    setKnob(0, 0);
    onMoveRef.current?.(0, 0);
  };

  return (
    <div
      className="fp-joystick"
      ref={baseRef}
      role="group"
      aria-label="Joystick para caminar"
      onPointerDown={handleDown}
      onPointerMove={update}
      onPointerUp={handleEnd}
      onPointerCancel={handleEnd}
      onLostPointerCapture={handleEnd}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="fp-joystick-knob" ref={knobRef} aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export default function OfficeStage({
  agents,
  selectedAgent,
  onSelectAgent,
  connection,
  firstPerson = false,
  onToggleFirstPerson,
  onTalk,
  controlsPaused = false,
}) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const selectRef = useRef(onSelectAgent);
  selectRef.current = onSelectAgent;
  const [nearbyAgent, setNearbyAgent] = useState(null);
  const [webglError, setWebglError] = useState(false);
  const [showHint, setShowHint] = useState(() => {
    try {
      return !localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  });
  const [showFpHint, setShowFpHint] = useState(false);

  const markHintSeen = () => {
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // Sin almacenamiento: el consejo solo reaparece al recargar.
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let controller;
    try {
      controller = createOfficeScene({
        container,
        onSelectAgent: (agentId) => selectRef.current?.(agentId),
        onProximityChange: (agentId) => setNearbyAgent(agentId),
      });
      sceneRef.current = controller;
      container.__sceneController = controller;
    } catch (err) {
      console.warn('[oficina] No se pudo iniciar la escena 3D:', err);
      setWebglError(true);
      return undefined;
    }
    return () => {
      controller.dispose();
      sceneRef.current = null;
      if (container.__sceneController === controller) delete container.__sceneController;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setAgents(agents);
  }, [agents]);

  useEffect(() => {
    sceneRef.current?.setSelected(selectedAgent ?? null);
    if (selectedAgent) {
      setShowHint(false);
      markHintSeen();
    }
  }, [selectedAgent]);

  useEffect(() => {
    sceneRef.current?.setFirstPerson(Boolean(firstPerson));
    if (!firstPerson) setNearbyAgent(null);
  }, [firstPerson]);

  useEffect(() => {
    sceneRef.current?.setPaused(Boolean(controlsPaused));
  }, [controlsPaused]);

  useEffect(() => {
    if (!showHint) return undefined;
    const timer = setTimeout(() => setShowHint(false), 12_000);
    return () => clearTimeout(timer);
  }, [showHint]);

  useEffect(() => {
    if (!firstPerson) {
      setShowFpHint(false);
      return undefined;
    }
    setShowFpHint(true);
    const timer = setTimeout(() => setShowFpHint(false), 5600);
    return () => clearTimeout(timer);
  }, [firstPerson]);

  const handleReset = () => {
    setShowHint(false);
    markHintSeen();
    sceneRef.current?.resetView();
  };

  const handleToggleView = () => {
    setShowHint(false);
    markHintSeen();
    onToggleFirstPerson?.();
  };

  const handleTalk = () => {
    if (!nearbyAgent) return;
    if (onTalk) onTalk(nearbyAgent);
    else onSelectAgent?.(nearbyAgent);
  };

  const nearbyMeta = nearbyAgent ? AGENT_BY_ID[nearbyAgent] : null;
  const showFpControls = firstPerson && !controlsPaused && !webglError;

  return (
    <section
      className={`stage${firstPerson ? ' is-fp' : ''}${controlsPaused ? ' is-paused' : ''}`}
      aria-label="Oficina 3D"
    >
      <div className="stage-3d" ref={containerRef} />

      {webglError ? (
        <div className="webgl-error" role="alert">
          <strong>No se pudo iniciar el 3D</strong>
          <p>Tu navegador no pudo crear el contexto WebGL. Cierra otras pestañas o recarga la página.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Recargar
          </button>
        </div>
      ) : null}

      <header className="hud-top">
        <div className="brand-pill">
          <LogoMark size={28} />
          <span className="brand-copy">
            <strong>Mi Oficina</strong>
            <small>
              {connection === 'lost'
                ? 'Sin conexión'
                : firstPerson
                  ? 'Camina y habla con tu equipo'
                  : 'Toca, ordena y mira trabajar'}
            </small>
          </span>
        </div>
        <div className="hud-actions">
          <button
            type="button"
            className={`stage-btn fp-toggle${firstPerson ? ' active' : ''}`}
            onClick={handleToggleView}
            disabled={webglError}
            aria-label={firstPerson ? 'Volver a la vista normal de la oficina' : 'Activar la vista en primera persona'}
            aria-pressed={firstPerson}
            title={firstPerson ? 'Volver a la vista normal' : 'Vista en primera persona'}
          >
            {firstPerson ? <OrbitViewIcon size={21} /> : <FirstPersonIcon size={21} />}
          </button>
          <button
            type="button"
            className="stage-btn"
            onClick={handleReset}
            aria-label={firstPerson ? 'Volver al inicio en primera persona' : 'Centrar la vista de la oficina'}
            title={firstPerson ? 'Volver al inicio' : 'Centrar vista'}
          >
            <CameraResetIcon size={21} />
          </button>
        </div>
      </header>

      {showHint && !webglError && !firstPerson ? (
        <div className="stage-hint" aria-hidden="true">
          Toca a un empleado · Arrastra para mirar
        </div>
      ) : null}

      {showFpControls ? (
        <>
          <LookZone onLook={(dx, dy) => sceneRef.current?.lookBy(dx, dy)} />
          <Joystick
            onStart={() => setShowFpHint(false)}
            onMove={(x, y) => sceneRef.current?.setMoveInput(x, y)}
          />
          {showFpHint ? (
            <div className="fp-hint" aria-hidden="true">
              Joystick para caminar · Desliza a la derecha para mirar
            </div>
          ) : null}
          {nearbyMeta ? (
            <button
              type="button"
              className="fp-talk"
              onClick={handleTalk}
              aria-label={`Hablar con ${nearbyMeta.name}`}
              style={{ '--talk-color': nearbyMeta.color, '--talk-soft': nearbyMeta.soft }}
            >
              <span className="fp-talk-icon" aria-hidden="true">
                <ChatBubbleIcon size={19} />
              </span>
              <span className="fp-talk-copy">
                <strong>Hablar</strong>
                <small>{nearbyMeta.name}</small>
              </span>
            </button>
          ) : null}
        </>
      ) : null}

      {firstPerson && controlsPaused && !webglError ? (
        <div className="fp-paused" role="status">
          Controles pausados
        </div>
      ) : null}
    </section>
  );
}
