import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, CloseIcon, RefreshIcon, SearchIcon } from './Icons.jsx';

function splitModel(model) {
  const slash = model.indexOf('/');
  if (slash < 0) return { provider: 'open code', name: model };
  return { provider: model.slice(0, slash), name: model.slice(slash + 1) };
}

export default function ModelPicker({
  agent,
  currentModel,
  modelsInfo,
  onClose,
  onSelect,
  onRefresh,
  saving,
}) {
  const [query, setQuery] = useState('');
  const sheetRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const models = modelsInfo.models || [];
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return models;
    return models.filter((model) => model.toLowerCase().includes(term));
  }, [models, query]);
  const showSearch = models.length > 6;

  const handleBackdrop = (event) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div className="sheet-backdrop" onMouseDown={handleBackdrop} onTouchStart={handleBackdrop}>
      <section
        className="model-sheet"
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-sheet-title"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-avatar" style={{ background: agent.color }} aria-hidden="true">
              {agent.initial}
            </span>
            <div>
              <h2 id="model-sheet-title">Modelo de {agent.name}</h2>
              <p>Elige qué modelo de OpenCode usará este empleado.</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar selector de modelo">
            <CloseIcon size={22} />
          </button>
        </header>

        <div className="sheet-toolbar">
          {showSearch ? (
            <label className="model-search">
              <SearchIcon size={17} />
              <input
                type="search"
                placeholder="Buscar modelo…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Buscar modelo"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck="false"
              />
            </label>
          ) : (
            <span className="models-count">
              {models.length > 0 ? `${models.length} modelo${models.length === 1 ? '' : 's'} disponible${models.length === 1 ? '' : 's'}` : 'Modelos de OpenCode'}
            </span>
          )}
          <button
            type="button"
            className="refresh-btn"
            onClick={onRefresh}
            disabled={modelsInfo.refreshing || modelsInfo.loading || saving}
          >
            <RefreshIcon size={16} className={modelsInfo.refreshing ? 'spin' : ''} />
            {modelsInfo.refreshing ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>

        {modelsInfo.error ? (
          <div className="models-error" role="alert">
            <strong>No se pudieron consultar los modelos.</strong>
            <span>{modelsInfo.error}</span>
            <span>
              Conecta tu proveedor con <code>opencode auth login</code> en Termux y pulsa <b>Actualizar</b>.
            </span>
          </div>
        ) : null}

        <div className="model-list" role="listbox" aria-label="Modelos disponibles">
          <button
            type="button"
            className={`model-option automatic ${currentModel === null ? 'selected' : ''}`}
            onClick={() => onSelect(null)}
            disabled={saving}
            role="option"
            aria-selected={currentModel === null}
          >
            <span className="model-radio">{currentModel === null ? <CheckIcon size={14} /> : null}</span>
            <span className="model-copy">
              <strong>Automático</strong>
              <small>Usa el modelo por defecto de OpenCode.</small>
            </span>
          </button>

          {modelsInfo.loading && models.length === 0 ? (
            <div className="model-loading" role="status">
              <span className="btn-spinner dark" aria-hidden="true" />
              Consultando <code>opencode models</code>…
            </div>
          ) : null}

          {filtered.map((model) => {
            const parts = splitModel(model);
            const selected = currentModel === model;
            return (
              <button
                type="button"
                key={model}
                className={`model-option ${selected ? 'selected' : ''}`}
                onClick={() => onSelect(model)}
                disabled={saving}
                role="option"
                aria-selected={selected}
                title={model}
              >
                <span className="model-radio">{selected ? <CheckIcon size={14} /> : null}</span>
                <span className="model-copy">
                  <strong>{parts.name}</strong>
                  <small>
                    <span className="provider-pill">{parts.provider}</span>
                    Proveedor conectado en OpenCode
                  </small>
                </span>
              </button>
            );
          })}

          {!modelsInfo.loading && models.length > 0 && filtered.length === 0 ? (
            <div className="model-empty">Ningún modelo coincide con «{query.trim()}».</div>
          ) : null}
        </div>

        <p className="sheet-note">
          Al cambiar de modelo se abre una sesión nueva de OpenCode para {agent.name}. El chat de la oficina se
          conserva. Las claves de API las gestiona OpenCode; Mi Oficina nunca las lee ni las guarda.
        </p>
      </section>
    </div>
  );
}
