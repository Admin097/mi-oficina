import { useEffect, useRef, useState } from 'react';
import { createOfficeScene } from '../office/createOfficeScene.js';
import { CameraResetIcon, LogoMark } from './Icons.jsx';

const HINT_KEY = 'mi-oficina:hint-seen';

export default function OfficeStage({ agents, selectedAgent, onSelectAgent, connection }) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const selectRef = useRef(onSelectAgent);
  selectRef.current = onSelectAgent;
  const [webglError, setWebglError] = useState(false);
  const [showHint, setShowHint] = useState(() => {
    try {
      return !localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  });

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
    if (!showHint) return undefined;
    const timer = setTimeout(() => setShowHint(false), 12_000);
    return () => clearTimeout(timer);
  }, [showHint]);

  const handleReset = () => {
    setShowHint(false);
    markHintSeen();
    sceneRef.current?.resetView();
  };

  return (
    <section className="stage" aria-label="Oficina 3D">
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
            <small>{connection === 'lost' ? 'Sin conexión' : 'Toca, ordena y mira trabajar'}</small>
          </span>
        </div>
        <button type="button" className="stage-btn" onClick={handleReset} aria-label="Centrar la vista de la oficina">
          <CameraResetIcon size={21} />
        </button>
      </header>

      {showHint && !webglError ? (
        <div className="stage-hint" aria-hidden="true">
          Toca a un empleado · Arrastra para mirar
        </div>
      ) : null}
    </section>
  );
}
