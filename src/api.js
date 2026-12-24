export class ApiError extends Error {
  constructor(message, { status = 0, code = 'ERROR' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let token = null;
let tokenPromise = null;

async function fetchJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...options });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor.', { status: 0, code: 'NETWORK' });
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new ApiError(data?.error || `Error del servidor (${response.status}).`, {
      status: response.status,
      code: data?.code || 'HTTP_ERROR',
    });
  }
  return data;
}

export function getState() {
  return fetchJson('/api/state');
}

export function getModels(refresh = false) {
  return fetchJson(`/api/models${refresh ? '?refresh=1' : ''}`);
}

export function getToken(force = false) {
  if (!force && token) return Promise.resolve(token);
  if (!force && tokenPromise) return tokenPromise;
  tokenPromise = fetchJson('/api/session')
    .then((data) => {
      token = data.token;
      return token;
    })
    .finally(() => {
      tokenPromise = null;
    });
  return tokenPromise;
}

async function mutate(path, method, body) {
  const attempt = async () => {
    const currentToken = await getToken();
    return fetch(path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Oficina-Token': currentToken,
      },
      body: JSON.stringify(body ?? {}),
    });
  };

  let response;
  try {
    response = await attempt();
  } catch {
    throw new ApiError('No se pudo conectar con el servidor.', { status: 0, code: 'NETWORK' });
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  // Si el servidor se reinició, el token anterior ya no sirve: se renueva una vez.
  if (response.status === 403 && data?.code === 'BAD_TOKEN') {
    token = null;
    try {
      response = await attempt();
      data = await response.json().catch(() => null);
    } catch {
      throw new ApiError('No se pudo conectar con el servidor.', { status: 0, code: 'NETWORK' });
    }
  }

  if (!response.ok) {
    throw new ApiError(data?.error || `Error del servidor (${response.status}).`, {
      status: response.status,
      code: data?.code || 'HTTP_ERROR',
    });
  }
  return data;
}

export function sendOrder(target, text) {
  return mutate('/api/orders', 'POST', { target, text });
}

export function updateModel(agentId, model) {
  return mutate(`/api/agents/${agentId}/model`, 'PATCH', { model });
}

export function markAgentFree(agentId) {
  return mutate(`/api/agents/${agentId}/free`, 'POST', {});
}

export function stopAgent(agentId) {
  return mutate(`/api/agents/${agentId}/stop`, 'POST', {});
}
