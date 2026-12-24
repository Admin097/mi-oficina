import crypto from 'node:crypto';

/**
 * El servidor solo responde a peticiones dirigidas a 127.0.0.1 o localhost en
 * su puerto real. Así se bloquean ataques de DNS rebinding contra localhost.
 */
export function isAllowedHost(req) {
  const host = String(req.headers.host || '').trim().toLowerCase();
  const port = req.socket.localPort;
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

export function safeTokenEqual(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Protección de mutaciones contra peticiones nacidas en otras páginas web:
 *  - Host permitido (ya comprobado antes).
 *  - Origin debe ser exactamente el mismo origen http://<Host>.
 *  - Sec-Fetch-Site, si existe, debe ser same-origin o none.
 *  - Token aleatorio por arranque en X-Oficina-Token (no legible entre orígenes).
 */
export function checkMutationRequest(req, expectedToken) {
  const host = String(req.headers.host || '').trim().toLowerCase();
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || origin.toLowerCase() !== `http://${host}`) {
    return { code: 'BAD_ORIGIN', error: 'Origen no permitido.' };
  }
  const fetchSite = req.headers['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return { code: 'BAD_ORIGIN', error: 'Origen no permitido.' };
  }
  if (!safeTokenEqual(req.headers['x-oficina-token'], expectedToken)) {
    return { code: 'BAD_TOKEN', error: 'Token de sesión ausente o no válido.' };
  }
  return null;
}

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
};
