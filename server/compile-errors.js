import { cleanErrorMessage } from './opencode.js';

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const LOCATION_SUFFIX_RE =
  /(?:\b[\w./\\-]+\.(?:[cm]?[jt]sx?|css|scss|sass|less|json|vue|svelte|astro|html?|rs|go|py|rb|java|kts?|c|cc|cpp|cxx|h|hpp|swift|php|cs|sh):\d+(?::\d+)?(?:\(\d+,\d+\))?)/gi;

function clip(value, max = 300) {
  const text = String(value ?? '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Reconoce una línea con un error de compilación (TypeScript, esbuild/Vite,
 * Rust, C/C++, Node, etc.) y devuelve su mensaje normalizable. Las líneas que
 * no parecen errores de compilación devuelven null.
 */
export function parseCompileErrorLine(rawLine) {
  const line = String(rawLine ?? '').replace(ANSI_RE, '').replace(/\r/g, '').trim();
  if (!line || line.length > 700) return null;

  let code = '';
  let message = '';

  // TypeScript: "src/App.tsx(12,5): error TS2322: Type ..." o "error TS2322: ..."
  let match = /\berror\s+(TS\d+)\s*:\s*(.+)$/i.exec(line);
  if (match) {
    code = match[1].toUpperCase();
    message = match[2];
  }

  // Rust: "error[E0308]: mismatched types"
  if (!message) {
    match = /\berror\[(E\d+)\]\s*:\s*(.+)$/i.exec(line);
    if (match) {
      code = match[1].toUpperCase();
      message = match[2];
    }
  }

  // esbuild / Vite: "✘ [ERROR] Expected ..." o "src/App.jsx:3:10: ERROR: Expected ..."
  if (!message) {
    match = /(?:^|\s)(?:✘\s*)?\[?ERROR\]?\s*[:]\s*(.+)$/.exec(line);
    if (match) message = match[1];
  }

  // C/C++/otros compiladores: "archivo:línea:columna: error: ..." o "error: ..."
  if (!message) {
    match = /(?:^|\s)(?:fatal\s+)?error\s*:\s*(.+)$/i.exec(line);
    if (match) message = match[1];
  }

  // Errores de sintaxis de Node/JavaScript.
  if (!message) {
    match = /^\s*(?:(?:Uncaught\s+)?(SyntaxError|CompileError|BuildError|RollupError|ViteError))\s*:\s*(.+)$/i.exec(
      line,
    );
    if (match) {
      code = match[1];
      message = match[2];
    }
  }

  // Mensajes de compilación sin ":": "Build failed", "Transform failed with 2 errors", etc.
  if (!message) {
    match =
      /^(?:\[vite[^\]]*\]\s*)?(Build failed|Compilation failed|Compile failed|Failed to compile|Transform failed(?: with \d+ errors?)?|error during build|Build error)\b.*$/i.exec(
        line,
      );
    if (match) message = line;
  }

  // Go: "./main.go:10:2: undefined: x" (los errores de Go no llevan "error:")
  if (!message) {
    match = /^(?:\.{0,2}\/)?[\w./-]+\.go:\d+(?::\d+)?:\s*(.+)$/.exec(line);
    if (match) {
      code = 'GO';
      message = match[1];
    }
  }

  if (!message) return null;
  const cleanMessage = clip(cleanErrorMessage(message, 'Error de compilación.'), 500);
  const cleanLine = clip(cleanErrorMessage(line, cleanMessage), 360);
  return {
    code,
    message: cleanMessage,
    raw: cleanLine,
    signature: normalizeCompileSignature(cleanMessage, code),
  };
}

/**
 * Firma estable para decidir si dos errores son "el mismo": ignora rutas,
 * números de línea/columna, mayúsculas, espacios y números concretos.
 */
export function normalizeCompileSignature(message, code = '') {
  const normalized = cleanErrorMessage(message, '')
    .toLowerCase()
    .replace(ANSI_RE, '')
    .replace(LOCATION_SUFFIX_RE, '<archivo>:<linea>')
    .replace(/\b(?:line|ln|l[ií]nea)\s*:?\s*\d+/g, 'linea #')
    .replace(/:\d+:\d+/g, ':#:#')
    .replace(/\b\d+\b/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  return clip(`${code ? `${code.toLowerCase()} ` : ''}${normalized}`, 320);
}

/**
 * Cuenta errores de compilación por firma dentro de una tarea. Cuando la misma
 * firma aparece `threshold` veces (3 por defecto), devuelve el aviso con el
 * error y los intentos que ya se hicieron.
 */
export class CompileErrorTracker {
  constructor({ threshold = 3, maxAttempts = 12 } = {}) {
    this.threshold = threshold;
    this.maxAttempts = maxAttempts;
    this.counts = new Map();
    this.attemptsBySignature = new Map();
    this.tripped = null;
  }

  inspect(value) {
    if (this.tripped) return this.tripped;
    const text = String(value ?? '');
    if (!text.trim()) return null;
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const parsed = parseCompileErrorLine(line);
      if (!parsed) continue;
      const previous = this.counts.get(parsed.signature) || 0;
      const count = previous + 1;
      this.counts.set(parsed.signature, count);
      let attempts = this.attemptsBySignature.get(parsed.signature);
      if (!attempts) {
        attempts = [];
        this.attemptsBySignature.set(parsed.signature, attempts);
      }
      attempts.push({ attempt: count, excerpt: clip(parsed.raw, 300) });
      if (attempts.length > this.maxAttempts) attempts.splice(0, attempts.length - this.maxAttempts);

      if (count >= this.threshold) {
        this.tripped = {
          kind: 'compile-repeat',
          code: parsed.code,
          error: parsed.message,
          signature: parsed.signature,
          count,
          attempts: attempts.slice(-this.threshold).map((item) => ({ ...item })),
        };
        return this.tripped;
      }
    }
    return null;
  }
}
