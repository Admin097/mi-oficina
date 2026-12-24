import { useCallback, useEffect, useRef, useState } from 'react';
import { AGENT_BY_ID, ORDER_CHANNELS, TEAM } from '../shared/office-config.js';
import {
  getModels,
  getState,
  getToken,
  markAgentFree,
  sendOrder,
  stopAgent,
  updateModel,
} from './api.js';
import ChatPanel from './components/ChatPanel.jsx';
import { LogoMark } from './components/Icons.jsx';
import ModelPicker from './components/ModelPicker.jsx';
import OfficeStage from './components/OfficeStage.jsx';

const STORAGE_KEYS = {
  target: 'mi-oficina:target',
  drafts: 'mi-oficina:drafts',
  hint: 'mi-oficina:hint-seen',
};

const INITIAL_MODELS = {
  models: [],
  error: null,
  loading: true,
  refreshing: false,
  loaded: false,
};

function readStoredTarget() {
  try {
    const value = localStorage.getItem(STORAGE_KEYS.target);
    return ORDER_CHANNELS.includes(value) ? value : TEAM;
  } catch {
    return TEAM;
  }
}

function readStoredDrafts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.drafts);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean = {};
    for (const channel of ORDER_CHANNELS) {
      if (typeof parsed[channel] === 'string') clean[channel] = parsed[channel].slice(0, 4000);
    }
    return clean;
  } catch {
    return {};
  }
}

function BootScreen({ error }) {
  return (
    <div className="boot-screen">
      <div className="boot-glow" aria-hidden="true" />
      <LogoMark size={78} className="boot-logo" />
      <h1>Mi Oficina</h1>
      {error ? (
        <div className="boot-error" role="alert">
          <p>No se pudo conectar con el servidor.</p>
          <p className="boot-detail">{error}</p>
          <p>
            Comprueba que <code>npm start</code> siga abierto en Termux y vuelve a intentarlo.
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <p className="boot-tagline">Abriendo tu oficina 3D…</p>
          <span className="boot-spinner" aria-hidden="true" />
        </>
      )}
    </div>
  );
}

export default function App() {
  const [office, setOffice] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [connection, setConnection] = useState('connecting');
  const [modelsInfo, setModelsInfo] = useState(INITIAL_MODELS);
  const [target, setTarget] = useState(readStoredTarget);
  const [drafts, setDrafts] = useState(readStoredDrafts);
  const [sending, setSending] = useState(false);
  const [pickerAgent, setPickerAgent] = useState(null);
  const [savingModel, setSavingModel] = useState(false);
  const [actionBusy, setActionBusy] = useState(null);
  const [stoppingAgents, setStoppingAgents] = useState({});
  const [toast, setToast] = useState(null);
  const [firstPerson, setFirstPerson] = useState(false);
  const [fpChatOpen, setFpChatOpen] = useState(false);

  const stateRef = useRef(null);
  const loadedRef = useRef(false);

  const showToast = useCallback((message, tone = 'info') => {
    setToast({ id: Date.now() + Math.random(), message, tone });
  }, []);

  const loadModels = useCallback(async (refresh = false) => {
    setModelsInfo((prev) => ({
      ...prev,
      loading: !prev.loaded && !refresh,
      refreshing: refresh,
    }));
    try {
      const data = await getModels(refresh);
      setModelsInfo({
        models: Array.isArray(data.models) ? data.models : [],
        error: data.error || null,
        loading: false,
        refreshing: false,
        loaded: true,
      });
      return data;
    } catch (err) {
      setModelsInfo((prev) => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: err?.message || 'No se pudieron cargar los modelos.',
      }));
      return null;
    }
  }, []);

  const applyState = useCallback(
    (incoming) => {
      if (!incoming || typeof incoming !== 'object' || typeof incoming.version !== 'number') return false;
      const previous = stateRef.current;
      // Misma versión o anterior: ya la tenemos. Así una respuesta HTTP y un
      // evento SSE (o una reconexión) nunca duplican mensajes ni retroceden.
      if (previous && previous.bootId === incoming.bootId && incoming.version <= previous.version) {
        setConnection('ok');
        return false;
      }
      const messages = [];
      const seen = new Set();
      for (const message of Array.isArray(incoming.messages) ? incoming.messages : []) {
        if (!message || typeof message.id !== 'string' || seen.has(message.id)) continue;
        seen.add(message.id);
        messages.push(message);
      }
      const next = { ...incoming, messages };
      const bootChanged = !previous || previous.bootId !== next.bootId;
      stateRef.current = next;
      setOffice(next);
      if (!loadedRef.current) {
        loadedRef.current = true;
        setLoaded(true);
      }
      setLoadError(null);
      setConnection('ok');
      if (bootChanged) {
        loadModels(false);
        getToken(true).catch(() => {});
      }
      return true;
    },
    [loadModels],
  );

  // Altura real visible (barra del navegador, teclado, rotación) sin recargar.
  useEffect(() => {
    let extraTimer = null;
    const update = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      document.documentElement.style.setProperty('--app-h', `${Math.round(height)}px`);
    };
    const onOrientation = () => {
      update();
      if (extraTimer) clearTimeout(extraTimer);
      extraTimer = setTimeout(update, 160);
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', onOrientation);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      if (extraTimer) clearTimeout(extraTimer);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  // Sincronización en tiempo real: carga inicial + SSE. Solo se reconecta si
  // el flujo se corta o cuando la app vuelve a primer plano; al reconectar
  // recibe una instantánea completa (versión nueva) y recupera lo ocurrido
  // sin duplicar mensajes.
  useEffect(() => {
    let disposed = false;
    let source = null;
    let retryTimer = null;
    let attempt = 0;

    const clearRetry = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const closeSource = () => {
      if (!source) return;
      const current = source;
      source = null;
      try {
        current.close();
      } catch {
        // Ya estaba cerrado.
      }
    };

    const scheduleReconnect = () => {
      if (disposed || retryTimer || document.hidden) return;
      const delay = Math.min(5000, Math.round(650 * 1.7 ** Math.min(attempt, 5)));
      attempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        openStream();
      }, delay);
    };

    function openStream() {
      if (disposed || document.hidden) return;
      clearRetry();
      closeSource();
      let es;
      try {
        es = new EventSource('/api/events');
      } catch {
        scheduleReconnect();
        return;
      }
      source = es;
      es.addEventListener('state', (event) => {
        if (disposed || source !== es) return;
        attempt = 0;
        let state;
        try {
          state = JSON.parse(event.data);
        } catch {
          return;
        }
        applyState(state);
      });
      es.onopen = () => {
        if (disposed || source !== es) return;
        attempt = 0;
        if (loadedRef.current) setConnection('ok');
      };
      es.onerror = () => {
        if (disposed || source !== es) return;
        source = null;
        try {
          es.close();
        } catch {
          // Sin conexión abierta.
        }
        if (loadedRef.current) setConnection('lost');
        scheduleReconnect();
      };
    }

    async function refreshState() {
      try {
        const state = await getState();
        if (disposed) return;
        applyState(state);
      } catch (err) {
        if (disposed) return;
        if (!loadedRef.current) setLoadError(err?.message || 'No se pudo conectar con el servidor.');
        else setConnection('lost');
      }
    }

    const onVisibility = () => {
      if (disposed) return;
      if (document.hidden) {
        // En segundo plano no gastamos reconexiones; al volver recuperamos.
        clearRetry();
        closeSource();
        return;
      }
      attempt = 0;
      refreshState();
      openStream();
    };

    openStream();
    refreshState();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      clearRetry();
      closeSource();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [applyState]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.target, target);
    } catch {
      // Almacenamiento no disponible: seguimos en memoria.
    }
  }, [target]);

  useEffect(() => {
    if (!office) return;
    setStoppingAgents((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      const next = { ...prev };
      let changed = false;
      for (const id of keys) {
        if (office.agents?.[id]?.status !== 'trabajando') {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [office]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  const updateDraft = useCallback((channel, text) => {
    setDrafts((prev) => {
      const next = { ...prev, [channel]: text };
      try {
        localStorage.setItem(STORAGE_KEYS.drafts, JSON.stringify(next));
      } catch {
        // Sin almacenamiento persistente el borrador sigue vivo en memoria.
      }
      return next;
    });
  }, []);

  const selectTarget = useCallback((next, options = {}) => {
    if (!ORDER_CHANNELS.includes(next)) return;
    setTarget(next);
    if (options.haptic) {
      try {
        navigator.vibrate?.(8);
      } catch {
        // Vibración no disponible.
      }
    }
    if (options.fromScene) {
      try {
        localStorage.setItem(STORAGE_KEYS.hint, '1');
      } catch {
        // Sin almacenamiento: solo afecta al consejo inicial.
      }
    }
  }, []);

  const handleSceneSelect = useCallback(
    (agentId) => {
      if (AGENT_BY_ID[agentId]) selectTarget(agentId, { haptic: true, fromScene: true });
    },
    [selectTarget],
  );

  const handleToggleView = useCallback(() => {
    setFirstPerson((prev) => !prev);
    setFpChatOpen(false);
  }, []);

  const handleOpenFpChat = useCallback(
    (agentId) => {
      if (!AGENT_BY_ID[agentId]) return;
      selectTarget(agentId, { haptic: true, fromScene: true });
      setFpChatOpen(true);
    },
    [selectTarget],
  );

  const handleCloseFpChat = useCallback(() => {
    setFpChatOpen(false);
  }, []);

  const handleDraftChange = useCallback(
    (text) => {
      updateDraft(target, text);
    },
    [target, updateDraft],
  );

  const handleSend = useCallback(
    async (text) => {
      if (sending) return false;
      setSending(true);
      try {
        const state = await sendOrder(target, text);
        applyState(state);
        updateDraft(target, '');
        return true;
      } catch (err) {
        showToast(err?.message || 'No se pudo enviar la orden.', 'error');
        if (err?.code === 'NETWORK') setConnection('lost');
        return false;
      } finally {
        setSending(false);
      }
    },
    [applyState, sending, showToast, target, updateDraft],
  );

  const handleOpenModel = useCallback(
    (agentId) => {
      if (!AGENT_BY_ID[agentId]) return;
      setPickerAgent(agentId);
      if (!modelsInfo.loaded) loadModels(false);
      else if (modelsInfo.error) loadModels(true);
    },
    [loadModels, modelsInfo.error, modelsInfo.loaded],
  );

  const handleSelectModel = useCallback(
    async (model) => {
      if (!pickerAgent || !office) return;
      const agentId = pickerAgent;
      const meta = AGENT_BY_ID[agentId];
      if (office.agents[agentId]?.model === model) {
        setPickerAgent(null);
        return;
      }
      setSavingModel(true);
      try {
        const state = await updateModel(agentId, model);
        applyState(state);
        setPickerAgent(null);
        showToast(model ? `Modelo de ${meta.name} actualizado.` : `${meta.name} usará el modelo automático.`);
      } catch (err) {
        showToast(err?.message || 'No se pudo cambiar el modelo.', 'error');
        if (err?.code === 'MODELS_UNAVAILABLE' || err?.code === 'UNKNOWN_MODEL') loadModels(true);
      } finally {
        setSavingModel(false);
      }
    },
    [applyState, loadModels, office, pickerAgent, showToast],
  );

  const handleMarkFree = useCallback(async () => {
    if (target === TEAM) return;
    const agentId = target;
    const meta = AGENT_BY_ID[agentId];
    setActionBusy({ type: 'free', agentId });
    try {
      const state = await markAgentFree(agentId);
      applyState(state);
      showToast(`${meta.name} está libre.`);
    } catch (err) {
      showToast(err?.message || 'No se pudo actualizar el estado.', 'error');
    } finally {
      setActionBusy(null);
    }
  }, [applyState, showToast, target]);

  const handleStop = useCallback(async () => {
    if (target === TEAM) return;
    const agentId = target;
    const meta = AGENT_BY_ID[agentId];
    setActionBusy({ type: 'stop', agentId });
    setStoppingAgents((prev) => ({ ...prev, [agentId]: true }));
    try {
      const state = await stopAgent(agentId);
      applyState(state);
      showToast(`Deteniendo las órdenes de ${meta.name}…`);
    } catch (err) {
      setStoppingAgents((prev) => {
        const next = { ...prev };
        delete next[agentId];
        return next;
      });
      showToast(err?.message || 'No se pudo detener al empleado.', 'error');
    } finally {
      setActionBusy(null);
    }
  }, [applyState, showToast, target]);

  if (!loaded) return <BootScreen error={loadError} />;
  if (!office) return null;

  const pickerMeta = pickerAgent ? AGENT_BY_ID[pickerAgent] : null;
  const pickerCurrent = pickerAgent ? office.agents[pickerAgent]?.model ?? null : null;
  const draft = drafts[target] || '';
  const freeBusy = actionBusy?.type === 'free' && actionBusy.agentId === target;
  const stopping =
    Boolean(stoppingAgents[target]) || (actionBusy?.type === 'stop' && actionBusy.agentId === target);

  return (
    <main
      className={`app${firstPerson ? ' view-fp' : ''}${firstPerson && fpChatOpen ? ' fp-chat-open' : ''}`}
    >
      <OfficeStage
        agents={office.agents}
        selectedAgent={target === TEAM ? null : target}
        onSelectAgent={handleSceneSelect}
        connection={connection}
        firstPerson={firstPerson}
        onToggleFirstPerson={handleToggleView}
        onTalk={handleOpenFpChat}
        controlsPaused={firstPerson && (fpChatOpen || Boolean(pickerAgent))}
      />
      <ChatPanel
        office={office}
        target={target}
        onSelectTarget={selectTarget}
        draft={draft}
        onDraftChange={handleDraftChange}
        onSend={handleSend}
        sending={sending}
        onOpenModel={() => handleOpenModel(target)}
        onMarkFree={handleMarkFree}
        onStop={handleStop}
        freeBusy={freeBusy}
        stopping={stopping}
        connection={connection}
        onClose={firstPerson && fpChatOpen ? handleCloseFpChat : undefined}
      />
      {pickerMeta ? (
        <ModelPicker
          agent={pickerMeta}
          currentModel={pickerCurrent}
          modelsInfo={modelsInfo}
          onClose={() => {
            if (!savingModel) setPickerAgent(null);
          }}
          onSelect={handleSelectModel}
          onRefresh={() => loadModels(true)}
          saving={savingModel}
        />
      ) : null}
      {toast ? (
        <div className={`toast ${toast.tone === 'error' ? 'toast-error' : ''}`} role="status">
          {toast.message}
        </div>
      ) : null}
    </main>
  );
}
