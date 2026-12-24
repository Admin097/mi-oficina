import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function readInteger(value, fallback, { min, max, name }) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} debe ser un entero entre ${min} y ${max}.`);
  }
  return parsed;
}

/**
 * El servidor siempre escucha en 127.0.0.1. No existe opción para cambiarlo.
 */
export function loadConfig(env = process.env) {
  const port = readInteger(env.PORT, 4317, { min: 0, max: 65535, name: 'PORT' });
  const taskTimeoutMs = readInteger(env.MI_OFICINA_TASK_TIMEOUT_MS, 10 * 60 * 1000, {
    min: 5_000,
    max: 60 * 60 * 1000,
    name: 'MI_OFICINA_TASK_TIMEOUT_MS',
  });

  return {
    host: '127.0.0.1',
    port,
    distDir: path.join(ROOT_DIR, 'dist'),
    dataDir: env.MI_OFICINA_DATA_DIR
      ? path.resolve(env.MI_OFICINA_DATA_DIR)
      : path.join(ROOT_DIR, 'data'),
    workspaceDir: env.MI_OFICINA_WORKSPACE
      ? path.resolve(env.MI_OFICINA_WORKSPACE)
      : path.join(ROOT_DIR, 'workspace'),
    opencodeBin: (env.MI_OFICINA_OPENCODE || 'opencode').trim() || 'opencode',
    taskTimeoutMs,
    modelsCacheMs: 60_000,
    maxBodyBytes: 32 * 1024,
  };
}
