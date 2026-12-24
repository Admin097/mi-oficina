import * as THREE from 'three';
import { AGENT_BY_ID, STATUS_COLORS, STATUS_LABELS } from '../../shared/office-config.js';

export const UI_FONT = '"Nunito Variable", "Nunito", system-ui, sans-serif';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toTexture(canvas, { repeat = false, clamp = false } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  if (clamp) {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  texture.needsUpdate = true;
  return texture;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function seeded(seed = 11) {
  let value = seed % 2147483646;
  if (value <= 0) value += 2147483645;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/* ------------------------------------------------------------------ */
/* Suelo de madera                                                     */
/* ------------------------------------------------------------------ */

function drawPlank(ctx, x, y, w, h, base, rand) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);

  // Degradado suave por tabla.
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, 'rgba(255,255,255,0.07)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(60,30,10,0.07)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Vetas.
  const lines = 7 + Math.floor(rand() * 5);
  for (let i = 0; i < lines; i += 1) {
    const gx = x + rand() * w;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(90,52,26,0.10)' : 'rgba(255,240,215,0.12)';
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    let gy = y + rand() * h;
    ctx.moveTo(gx, gy);
    for (let s = 0; s < 4; s += 1) {
      gy += 10 + rand() * 26;
      ctx.quadraticCurveTo(gx + (rand() - 0.5) * 9, gy - 6, gx + (rand() - 0.5) * 5, Math.min(gy, y + h));
    }
    ctx.stroke();
  }
  if (rand() > 0.72) {
    ctx.fillStyle = 'rgba(74,40,18,0.22)';
    ctx.beginPath();
    ctx.ellipse(x + w * (0.25 + rand() * 0.5), y + h * (0.2 + rand() * 0.6), 4 + rand() * 3, 2.5 + rand() * 2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Juntas.
  ctx.strokeStyle = 'rgba(72,40,20,0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = 'rgba(255,243,224,0.16)';
  ctx.fillRect(x + 2, y + 1, w - 4, 2);
}

export function makeFloorTexture() {
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  const rand = seeded(23);
  const tones = ['#d7a16a', '#d1995f', '#dca873', '#cc935b', '#d6a06b', '#e0ae7a'];
  const columns = 6;
  const colW = canvas.width / columns;
  for (let c = 0; c < columns; c += 1) {
    const offset = c % 2 === 0 ? 0 : 128;
    let y = -offset;
    while (y < canvas.height) {
      const h = 150 + Math.floor(rand() * 80);
      const tone = tones[Math.floor(rand() * tones.length)];
      // Se dibuja con margen para que el patrón sea continuo al repetir.
      drawPlank(ctx, c * colW, y, colW, h, tone, rand);
      if (y + h > canvas.height) drawPlank(ctx, c * colW, y - canvas.height, colW, h, tone, rand);
      if (y < 0) drawPlank(ctx, c * colW, y + canvas.height, colW, h, tone, rand);
      y += h;
    }
  }
  const texture = toTexture(canvas, { repeat: true });
  texture.repeat.set(3.4, 2.7);
  return texture;
}

/* ------------------------------------------------------------------ */
/* Alfombra                                                            */
/* ------------------------------------------------------------------ */

export function makeRugTexture() {
  const size = 512;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  roundRect(ctx, 4, 4, size - 8, size - 8, 34);
  ctx.clip();

  ctx.fillStyle = '#efe0c8';
  ctx.fillRect(0, 0, size, size);

  // Borde exterior.
  ctx.fillStyle = '#c9683f';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#efe0c8';
  ctx.fillRect(26, 26, size - 52, size - 52);
  ctx.fillStyle = '#2f7f76';
  ctx.fillRect(44, 44, size - 88, size - 88);
  ctx.fillStyle = '#efe0c8';
  ctx.fillRect(58, 58, size - 116, size - 116);

  // Zigzag crema sobre el borde terracota.
  ctx.strokeStyle = 'rgba(255,244,226,0.92)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'miter';
  for (let side = 0; side < 4; side += 1) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate((Math.PI / 2) * side);
    ctx.translate(-size / 2, -size / 2);
    ctx.beginPath();
    const steps = 16;
    const span = size - 12;
    for (let i = 0; i <= steps; i += 1) {
      const x = 6 + (span * i) / steps;
      const y = i % 2 === 0 ? 8 : 20;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Campo central con rombos.
  const field = 70;
  const sizeField = size - field * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(field, field, sizeField, sizeField);
  ctx.clip();

  const rand = seeded(5);
  const diamond = 46;
  for (let row = -1; row < size / diamond + 2; row += 1) {
    for (let col = -1; col < size / diamond + 2; col += 1) {
      const cx = col * diamond + (row % 2 === 0 ? 0 : diamond / 2);
      const cy = row * diamond * 0.86;
      const pick = rand();
      ctx.fillStyle = pick > 0.72 ? '#e2b45a' : pick > 0.42 ? '#ddc9aa' : '#eadbc3';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 15);
      ctx.lineTo(cx + 15, cy);
      ctx.lineTo(cx, cy + 15);
      ctx.lineTo(cx - 15, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Medallón central.
  const cx = size / 2;
  const cy = size / 2;
  const rings = [
    [150, '#2f7f76'],
    [136, '#efe0c8'],
    [112, '#c9683f'],
    [94, '#efe0c8'],
    [70, '#e2b45a'],
    [54, '#2f7f76'],
    [34, '#efe0c8'],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (Math.PI / 4) * i;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#c9683f';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();

  // Esquinas decorativas.
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    ctx.save();
    ctx.translate(sx ? size - 64 : 64, sy ? size - 64 : 64);
    ctx.fillStyle = 'rgba(47,127,118,0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(239,224,200,0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
  const texture = toTexture(canvas, { clamp: true });
  return texture;
}

/* ------------------------------------------------------------------ */
/* Ventana: cielo, nubes, sol y colinas                                */
/* ------------------------------------------------------------------ */

export function makeSkyTexture() {
  const w = 512;
  const h = 384;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7fc3e8');
  sky.addColorStop(0.45, '#bfe2f2');
  sky.addColorStop(0.78, '#ffe8c6');
  sky.addColorStop(1, '#ffd7a3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sol.
  const glow = ctx.createRadialGradient(372, 118, 8, 372, 118, 130);
  glow.addColorStop(0, 'rgba(255,248,214,1)');
  glow.addColorStop(0.28, 'rgba(255,231,160,0.95)');
  glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(240, 0, 272, 260);
  ctx.fillStyle = '#fff6d6';
  ctx.beginPath();
  ctx.arc(372, 118, 34, 0, Math.PI * 2);
  ctx.fill();

  // Nubes.
  const clouds = [
    [92, 94, 1.05, 0.95],
    [250, 62, 0.72, 0.8],
    [430, 186, 0.85, 0.82],
    [150, 176, 0.62, 0.7],
  ];
  for (const [x, y, s, a] of clouds) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffffff';
    const puffs = [
      [-42, 8, 26],
      [-16, -6, 32],
      [18, -12, 30],
      [44, 4, 24],
      [6, 10, 30],
    ];
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Colinas lejanas.
  const hills = [
    { base: 300, color: '#9fc4c9', points: [[0, 40], [80, 10], [170, 34], [260, 6], [350, 30], [440, 12], [512, 34]] },
    { base: 326, color: '#7fae9f', points: [[0, 30], [70, 14], [150, 32], [230, 16], [320, 34], [410, 18], [512, 30]] },
    { base: 352, color: '#5f927c', points: [[0, 20], [90, 8], [180, 22], [280, 6], [380, 22], [470, 10], [512, 18]] },
  ];
  for (const hill of hills) {
    ctx.fillStyle = hill.color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, hill.base);
    for (const [px, dy] of hill.points) ctx.lineTo(px, hill.base - dy + 24);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  // Arbolitos y tejados.
  ctx.fillStyle = '#3f6f5c';
  const rand = seeded(9);
  for (let i = 0; i < 18; i += 1) {
    const x = 14 + rand() * (w - 28);
    const y = 344 + rand() * 14;
    const r = 9 + rand() * 8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e9d3b4';
  for (const [hx, hw, hh] of [[58, 30, 24], [104, 24, 18], [410, 34, 26], [452, 22, 18]]) {
    ctx.fillRect(hx, 356 - hh, hw, hh);
    ctx.fillStyle = '#c96a4a';
    ctx.beginPath();
    ctx.moveTo(hx - 4, 356 - hh);
    ctx.lineTo(hx + hw / 2, 356 - hh - 14);
    ctx.lineTo(hx + hw + 4, 356 - hh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e9d3b4';
  }
  ctx.fillStyle = '#6b9a70';
  ctx.fillRect(0, 366, w, h - 366);

  // Marco interior de la ventana (cálido).
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(40,60,80,0.18)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  return toTexture(canvas, { clamp: true });
}

/* ------------------------------------------------------------------ */
/* Arte de pared                                                       */
/* ------------------------------------------------------------------ */

function makeArt(draw) {
  const canvas = makeCanvas(256, 320);
  const ctx = canvas.getContext('2d');
  draw(ctx, 256, 320);
  return toTexture(canvas, { clamp: true });
}

export function makeArtTextures() {
  const arches = makeArt((ctx, w, h) => {
    ctx.fillStyle = '#f3e6d2';
    ctx.fillRect(0, 0, w, h);
    const colors = ['#d86f45', '#e3b04f', '#2f7f76', '#f7efe2'];
    colors.forEach((color, index) => {
      const r = 104 - index * 22;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(w / 2, 232, r, Math.PI, 0);
      ctx.lineTo(w / 2 + r, 232);
      ctx.lineTo(w / 2 - r, 232);
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = '#28485b';
    ctx.fillRect(0, 232, w, 88);
    ctx.fillStyle = '#e3b04f';
    ctx.beginPath();
    ctx.arc(196, 66, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(28, 258 + i * 16);
      ctx.bezierCurveTo(90, 250 + i * 16, 170, 268 + i * 16, 228, 256 + i * 16);
      ctx.stroke();
    }
  });

  const hills = makeArt((ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f2c58a');
    grad.addColorStop(0.55, '#f7e1bd');
    grad.addColorStop(1, '#e8cba5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f6e6c8';
    ctx.beginPath();
    ctx.arc(172, 92, 38, 0, Math.PI * 2);
    ctx.fill();
    const layers = [
      ['#caa27a', 190, [[0, 30], [60, 0], [130, 26], [200, 2], [256, 22]]],
      ['#9d8f7a', 226, [[0, 18], [70, 4], [140, 26], [210, 8], [256, 20]]],
      ['#5e7f74', 262, [[0, 14], [80, 2], [150, 20], [220, 8], [256, 16]]],
    ];
    for (const [color, base, pts] of layers) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, base);
      for (const [x, dy] of pts) ctx.lineTo(x, base - dy + 16);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#375f5a';
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.lineTo(0, 282);
    ctx.quadraticCurveTo(60, 262, 128, 286);
    ctx.quadraticCurveTo(200, 306, 256, 282);
    ctx.lineTo(256, 320);
    ctx.closePath();
    ctx.fill();
  });

  const tiles = makeArt((ctx, w, h) => {
    const cols = ['#2f7f76', '#e3b04f', '#d86f45', '#f1e4d0', '#28485b', '#b98a63'];
    ctx.fillStyle = '#f1e4d0';
    ctx.fillRect(0, 0, w, h);
    const cell = 64;
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const x = col * cell;
        const y = row * cell;
        const color = cols[(row * 2 + col * 3 + (row % 2)) % cols.length];
        ctx.fillStyle = color;
        const kind = (row + col) % 4;
        ctx.beginPath();
        if (kind === 0) {
          ctx.arc(x, y + cell, cell, -Math.PI / 2, 0);
        } else if (kind === 1) {
          ctx.arc(x + cell, y, cell, Math.PI / 2, Math.PI);
        } else if (kind === 2) {
          ctx.arc(x + cell, y + cell, cell, Math.PI, Math.PI * 1.5);
        } else {
          ctx.arc(x, y, cell, 0, Math.PI / 2);
        }
        ctx.lineTo(x + (kind === 0 || kind === 3 ? 0 : cell), y + (kind === 0 || kind === 1 ? cell : 0));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(40,72,91,0.9)';
    ctx.fillRect(0, 300, w, 20);
  });

  const quote = makeArt((ctx, w, h) => {
    ctx.fillStyle = '#28485b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(227,176,79,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.fillStyle = '#e3b04f';
    ctx.font = `800 96px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('“', w / 2, 108);
    ctx.fillStyle = '#f7efe2';
    ctx.font = `800 42px ${UI_FONT}`;
    ctx.fillText('Paso a', w / 2, 158);
    ctx.fillText('paso.', w / 2, 206);
    ctx.fillStyle = '#7fb3a9';
    ctx.font = `700 19px ${UI_FONT}`;
    ctx.fillText('MI OFICINA', w / 2, 266);
    ctx.fillStyle = '#d86f45';
    ctx.fillRect(w / 2 - 26, 282, 52, 6);
  });

  return { arches, hills, tiles, quote };
}

/* ------------------------------------------------------------------ */
/* Pequeños detalles procedurales                                      */
/* ------------------------------------------------------------------ */

export function makeCorkBoardTexture() {
  const w = 420;
  const h = 290;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const rand = seeded(31);

  ctx.fillStyle = '#c99f6c';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(120,78,40,0.16)' : 'rgba(245,220,180,0.16)';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
  }
  ctx.strokeStyle = '#8a5f3b';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  const notes = [
    { x: 34, y: 34, w: 92, h: 86, color: '#ffe08a', rot: -0.06, lines: 3, title: 'Ideas' },
    { x: 158, y: 28, w: 96, h: 70, color: '#ffb9a3', rot: 0.05, lines: 2, title: 'Hacer' },
    { x: 286, y: 42, w: 92, h: 92, color: '#bfe3d8', rot: -0.04, lines: 4, title: 'Equipo' },
    { x: 56, y: 152, w: 104, h: 92, color: '#fff3e0', rot: 0.04, lines: 4, title: 'Notas' },
    { x: 196, y: 136, w: 86, h: 84, color: '#ffe08a', rot: -0.07, lines: 3, title: 'Bug' },
    { x: 306, y: 158, w: 74, h: 74, color: '#ffd0d8', rot: 0.08, lines: 2, title: '✓' },
  ];
  for (const note of notes) {
    ctx.save();
    ctx.translate(note.x + note.w / 2, note.y + note.h / 2);
    ctx.rotate(note.rot);
    ctx.fillStyle = 'rgba(40,25,10,0.18)';
    ctx.fillRect(-note.w / 2 + 4, -note.h / 2 + 6, note.w, note.h);
    ctx.fillStyle = note.color;
    ctx.fillRect(-note.w / 2, -note.h / 2, note.w, note.h);
    ctx.fillStyle = '#3a3028';
    ctx.font = `800 20px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(note.title, -note.w / 2 + 10, -note.h / 2 + 28);
    ctx.fillStyle = 'rgba(58,48,40,0.5)';
    for (let i = 0; i < note.lines; i += 1) {
      const lw = note.w * (0.45 + rand() * 0.34);
      ctx.fillRect(-note.w / 2 + 10, -note.h / 2 + 44 + i * 13, lw, 4);
    }
    ctx.fillStyle = '#d86f45';
    ctx.beginPath();
    ctx.arc(0, -note.h / 2 + 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return toTexture(canvas, { clamp: true });
}

export function makeNameplateTexture(agentMeta, role) {
  const w = 512;
  const h = 128;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#efe3d0';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = agentMeta.color;
  ctx.fillRect(0, 0, 24, h);
  ctx.fillStyle = '#2c2620';
  ctx.font = `800 50px ${UI_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(agentMeta.name.toUpperCase(), 48, 62);
  ctx.fillStyle = '#8b7c6b';
  ctx.font = `700 26px ${UI_FONT}`;
  ctx.fillText(role, 50, 102);
  ctx.strokeStyle = '#d8c7ae';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  return toTexture(canvas, { clamp: true });
}

export function makeBossPlaqueTexture() {
  const w = 512;
  const h = 128;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#4a3121');
  grad.addColorStop(1, '#33200f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d9ab5e';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#f3d48e';
  ctx.font = `900 72px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JEFE', w / 2, h / 2 + 2);
  ctx.fillStyle = '#d9ab5e';
  for (const x of [60, w - 60]) {
    ctx.beginPath();
    ctx.arc(x, h / 2, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(canvas, { clamp: true });
}

export function makeClockTexture() {
  const size = 256;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  ctx.fillStyle = '#fbf4e6';
  ctx.beginPath();
  ctx.arc(c, c, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cfc0a8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, 106, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i += 1) {
    const a = (Math.PI / 6) * i;
    const major = i % 3 === 0;
    ctx.strokeStyle = major ? '#3a3129' : '#9c8d7a';
    ctx.lineWidth = major ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * (major ? 84 : 92), c + Math.sin(a) * (major ? 84 : 92));
    ctx.lineTo(c + Math.cos(a) * 100, c + Math.sin(a) * 100);
    ctx.stroke();
  }
  const now = new Date();
  const minutes = now.getMinutes();
  const hours = (now.getHours() % 12) + minutes / 60;
  const drawHand = (angle, length, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.sin(angle) * length, c - Math.cos(angle) * length);
    ctx.stroke();
  };
  drawHand((Math.PI * 2 * hours) / 12, 56, 9, '#3a3129');
  drawHand((Math.PI * 2 * minutes) / 60, 82, 6, '#3a3129');
  drawHand((Math.PI * 2 * minutes) / 60, 92, 2.5, '#d86f45');
  ctx.fillStyle = '#d86f45';
  ctx.beginPath();
  ctx.arc(c, c, 8, 0, Math.PI * 2);
  ctx.fill();
  return toTexture(canvas, { clamp: true });
}

/* ------------------------------------------------------------------ */
/* Texturas dinámicas: pantallas y etiquetas                           */
/* ------------------------------------------------------------------ */

const SCREEN_LINES = [
  ['#7dd3fc', 0.42, 0.0],
  ['#c4b5fd', 0.2, 0.35],
  ['#fca5a5', 0.56, 0.35],
  ['#86efac', 0.3, 0.7],
  ['#fde68a', 0.48, 0.7],
  ['#7dd3fc', 0.26, 0.04],
  ['#f0abfc', 0.52, 0.3],
  ['#86efac', 0.38, 0.55],
  ['#c4b5fd', 0.22, 0.83],
  ['#fca5a5', 0.44, 0.12],
  ['#fde68a', 0.34, 0.5],
  ['#7dd3fc', 0.48, 0.78],
];

/**
 * Pantalla de escritorio dibujada en canvas. Se redibuja cuando cambia el
 * estado del agente y, mientras trabaja, avanza el cursor para dar sensación
 * de que está escribiendo código.
 */
export class ScreenPainter {
  constructor(accent = '#3f7fd9') {
    this.canvas = makeCanvas(320, 200);
    this.ctx = this.canvas.getContext('2d');
    this.texture = toTexture(this.canvas, { clamp: true });
    this.accent = accent;
    this.key = '';
  }

  draw(meta, agent, tick = 0) {
    const status = agent?.status || 'libre';
    const phase = agent?.phase || 'idle';
    const alert = Boolean(agent?.alert);
    const waitingFor = agent?.waitingFor || null;
    const key = `${status}:${phase}:${alert ? 1 : 0}:${waitingFor || ''}:${agent?.detail || ''}`;
    const animated = status === 'trabajando' && phase === 'running' && !alert;
    if (key === this.key && !animated) return false;
    this.key = key;

    const ctx = this.ctx;
    const w = 320;
    const h = 200;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#131c2f');
    bg.addColorStop(1, '#1d2a44');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Barra superior tipo editor.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = meta.color;
    ctx.fillRect(0, 0, 6, 26);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = ['#f87171', '#fbbf24', '#34d399'][i];
      ctx.beginPath();
      ctx.arc(20 + i * 15, 13, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `700 12px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${meta.name.toLowerCase()}.proyecto`, 76, 14);

    if (alert) {
      // Alerta visible: mismo error de compilación repetido 3 veces.
      ctx.fillStyle = 'rgba(248,113,113,0.18)';
      ctx.fillRect(0, 26, w, h - 26);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(w / 2, 54);
      ctx.lineTo(w / 2 + 38, 122);
      ctx.lineTo(w / 2 - 38, 122);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3b0d0d';
      roundRect(ctx, w / 2 - 5, 74, 10, 28, 5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w / 2, 112, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fecaca';
      ctx.font = `800 17px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Error repetido 3 veces', w / 2, 150);
      ctx.fillStyle = 'rgba(254,202,202,0.82)';
      ctx.font = `700 13px ${UI_FONT}`;
      ctx.fillText('Esperando orden del jefe', w / 2, 172);
    } else if (status === 'libre') {
      // Fondo tranquilo con el logotipo de la oficina.
      const glow = ctx.createRadialGradient(w / 2, 100, 10, w / 2, 100, 130);
      glow.addColorStop(0, 'rgba(255,214,150,0.28)');
      glow.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 26, w, h - 26);
      ctx.fillStyle = meta.color;
      roundRect(ctx, w / 2 - 34, 62, 68, 68, 20);
      ctx.fill();
      ctx.fillStyle = '#fff7ea';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 20, 98);
      ctx.lineTo(w / 2, 80);
      ctx.lineTo(w / 2 + 20, 98);
      ctx.lineTo(w / 2 + 20, 114);
      ctx.quadraticCurveTo(w / 2 + 20, 118, w / 2 + 16, 118);
      ctx.lineTo(w / 2 - 16, 118);
      ctx.quadraticCurveTo(w / 2 - 20, 118, w / 2 - 20, 114);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe9c9';
      ctx.font = `800 17px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('En espera de órdenes', w / 2, 158);
    } else if (status === 'terminado') {
      ctx.fillStyle = 'rgba(52,211,153,0.14)';
      ctx.fillRect(0, 26, w, h - 26);
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(w / 2, 96, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f2a22';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 16, 97);
      ctx.lineTo(w / 2 - 4, 110);
      ctx.lineTo(w / 2 + 18, 84);
      ctx.stroke();
      ctx.fillStyle = '#d1fae5';
      ctx.font = `800 18px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Trabajo terminado', w / 2, 160);
    } else if (status === 'error') {
      ctx.fillStyle = 'rgba(248,113,113,0.16)';
      ctx.fillRect(0, 26, w, h - 26);
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(w / 2, 96, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b0d0d';
      ctx.font = `900 54px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', w / 2, 100);
      ctx.fillStyle = '#fecaca';
      ctx.font = `800 18px ${UI_FONT}`;
      ctx.fillText('Algo salió mal', w / 2, 160);
    } else if (phase === 'queued') {
      const waitingBoss = waitingFor === 'jefe';
      const waitingFirst = waitingFor === 'programador' && meta.id !== 'programador';
      ctx.fillStyle = waitingBoss ? 'rgba(248,113,113,0.12)' : 'rgba(251,191,36,0.12)';
      ctx.fillRect(0, 26, w, h - 26);
      ctx.fillStyle = waitingBoss ? '#fca5a5' : '#fbbf24';
      ctx.font = `800 20px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(waitingBoss ? 'En pausa…' : waitingFirst ? 'En espera…' : 'En cola…', w / 2, 88);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = `600 14px ${UI_FONT}`;
      ctx.fillText(
        waitingBoss ? 'Esperando orden del jefe' : waitingFirst ? 'Primero termina Programador' : 'Esperando a que termine su tarea',
        w / 2,
        114,
      );
      for (let i = 0; i < 3; i += 1) {
        const phaseAnim = ((tick / 6 + i * 1.4) % 6) / 6;
        ctx.fillStyle = `${waitingBoss ? 'rgba(248,113,113,' : 'rgba(251,191,36,'}${0.25 + phaseAnim * 0.75})`;
        ctx.beginPath();
        ctx.arc(w / 2 - 24 + i * 24, 146, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Escribiendo código: líneas que aparecen poco a poco.
      const progress = (tick % 60) / 60;
      const total = SCREEN_LINES.length;
      const visible = Math.max(4, Math.min(total, 4 + Math.floor(progress * (total - 3))));
      ctx.font = `700 11px ${UI_FONT}`;
      for (let i = 0; i < visible; i += 1) {
        const [color, widthFactor, indent] = SCREEN_LINES[i];
        const y = 44 + i * 12.5;
        ctx.fillStyle = 'rgba(148,163,184,0.4)';
        ctx.fillText(String(i + 1).padStart(2, ' '), 10, y);
        let x = 38 + indent * 150;
        const chunks = 2;
        for (let c = 0; c < chunks; c += 1) {
          const cw = (w - 70) * widthFactor * (c === 0 ? 1 : 0.45) * (1 - indent * 0.7);
          ctx.fillStyle = c === 0 ? color : 'rgba(226,232,240,0.45)';
          roundRect(ctx, x, y - 4, Math.max(8, cw / chunks + (c === 0 ? 8 : 0)), 8, 4);
          ctx.fill();
          x += cw / chunks + 18;
        }
        if (i === visible - 1) {
          const typingLen = 10 + ((tick * 7) % 46);
          ctx.fillStyle = color;
          roundRect(ctx, 38 + indent * 150, y + 7, typingLen, 4, 2);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(38 + indent * 150 + typingLen + 3, y + 3, 2, 10);
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = `700 11px ${UI_FONT}`;
      ctx.fillText('escribiendo…', w - 88, 14);
    }

    // Brillo de pantalla.
    const shine = ctx.createLinearGradient(0, 0, w, h);
    shine.addColorStop(0, 'rgba(255,255,255,0.10)');
    shine.addColorStop(0.4, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, w, h);

    this.texture.needsUpdate = true;
    return true;
  }
}

export class LabelPainter {
  constructor() {
    this.canvas = makeCanvas(512, 128);
    this.ctx = this.canvas.getContext('2d');
    this.texture = toTexture(this.canvas, { clamp: true });
    this.key = '';
  }

  draw(agentId, agent, selected = false) {
    const meta = AGENT_BY_ID[agentId];
    const status = agent?.status || 'libre';
    const phase = agent?.phase || null;
    const alert = Boolean(agent?.alert);
    const waitingFor = agent?.waitingFor || null;
    const key = `${status}:${phase}:${waitingFor || ''}:${alert ? 1 : 0}:${selected}`;
    if (key === this.key) return false;
    this.key = key;

    const ctx = this.ctx;
    const w = 512;
    const h = 128;
    ctx.clearRect(0, 0, w, h);

    // Sombra suave.
    ctx.save();
    ctx.shadowColor = alert ? 'rgba(180,40,28,0.4)' : 'rgba(40,24,10,0.35)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = alert ? '#fff1ee' : selected ? '#fffaf2' : 'rgba(255,250,242,0.96)';
    roundRect(ctx, 10, 12, w - 20, h - 30, 44);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = alert ? '#cc4b3f' : selected ? meta.color : 'rgba(120,92,64,0.22)';
    ctx.lineWidth = alert ? 8 : selected ? 9 : 5;
    roundRect(ctx, 10, 12, w - 20, h - 30, 44);
    ctx.stroke();

    // Avatar con la inicial.
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(70, 62, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 40px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.initial, 70, 65);

    // Nombre.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2c2620';
    ctx.font = `800 40px ${UI_FONT}`;
    ctx.fillText(meta.name, 124, 52);

    // Estado.
    let statusColor = STATUS_COLORS[status] || '#3d9970';
    let label = STATUS_LABELS[status] || status;
    if (alert) {
      statusColor = '#cc4b3f';
      label = 'Alerta: error x3';
    } else if (status === 'trabajando' && phase === 'queued') {
      if (waitingFor === 'programador' && agentId !== 'programador') label = 'Espera a Programador';
      else if (waitingFor === 'jefe') label = 'En espera del jefe';
      else label = 'En cola';
    } else if (status === 'trabajando' && phase === 'running') {
      label = 'Trabajando…';
    }
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.arc(134, 86, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = statusColor === '#e39a1c' ? '#a5660a' : statusColor;
    ctx.font = `800 ${label.length > 16 ? 24 : 28}px ${UI_FONT}`;
    ctx.fillText(label.toUpperCase(), 152, 88);

    if (alert) {
      // Signo de exclamación a la derecha para que la alerta se vea de lejos.
      ctx.fillStyle = '#cc4b3f';
      ctx.beginPath();
      ctx.arc(w - 60, 62, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7ea';
      ctx.font = `900 30px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', w - 60, 64);
    } else if (selected) {
      // Pequeña marca de selección a la derecha.
      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.arc(w - 60, 62, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w - 68, 62);
      ctx.lineTo(w - 62, 69);
      ctx.lineTo(w - 52, 56);
      ctx.stroke();
    }

    this.texture.needsUpdate = true;
    return true;
  }
}

export function makeRadialShadowTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(30,18,8,0.5)');
  grad.addColorStop(0.55, 'rgba(30,18,8,0.22)');
  grad.addColorStop(1, 'rgba(30,18,8,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return toTexture(canvas, { clamp: true });
}

export function makeAlertTexture() {
  const size = 256;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Halo rojo cálido.
  const halo = ctx.createRadialGradient(128, 122, 20, 128, 122, 124);
  halo.addColorStop(0, 'rgba(255,120,88,0.72)');
  halo.addColorStop(0.55, 'rgba(239,70,50,0.32)');
  halo.addColorStop(1, 'rgba(239,70,50,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Insignia circular.
  ctx.fillStyle = '#d63a2b';
  ctx.beginPath();
  ctx.arc(128, 108, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff7ea';
  ctx.lineWidth = 9;
  ctx.stroke();

  // Triángulo de advertencia.
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.moveTo(128, 58);
  ctx.lineTo(178, 138);
  ctx.lineTo(78, 138);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7a1d14';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#7a1d14';
  roundRect(ctx, 121, 84, 14, 32, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();

  // Etiqueta inferior.
  ctx.fillStyle = '#7a1d14';
  roundRect(ctx, 42, 190, 172, 46, 23);
  ctx.fill();
  ctx.strokeStyle = '#ffd7c9';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#fff7ea';
  ctx.font = `900 25px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('¡ALERTA!', 128, 214);
  return toTexture(canvas, { clamp: true });
}

export function makeGlowTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,236,190,0.95)');
  grad.addColorStop(0.35, 'rgba(255,214,140,0.5)');
  grad.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return toTexture(canvas, { clamp: true });
}

export function makeLaptopScreenTexture() {
  const w = 256;
  const h = 160;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#1b2a3f');
  bg.addColorStop(1, '#2d4458');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f3d48e';
  ctx.font = `800 20px ${UI_FONT}`;
  ctx.fillText('Mi Oficina', 18, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 11px ${UI_FONT}`;
  ctx.fillText('Panel del jefe', 18, 52);
  const bars = [
    ['#3f7fd9', 92],
    ['#8758c8', 64],
    ['#e07c2e', 76],
  ];
  bars.forEach(([color, width], index) => {
    const y = 70 + index * 24;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, 18, y, 180, 12, 6);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, 18, y, width, 12, 6);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(222, 76 + i * 24, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(canvas, { clamp: true });
}

export function makeWindowSignTexture() {
  const canvas = makeCanvas(256, 96);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2f7f76';
  roundRect(ctx, 4, 4, 248, 88, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,234,0.75)';
  ctx.lineWidth = 4;
  roundRect(ctx, 12, 12, 232, 72, 12);
  ctx.stroke();
  ctx.fillStyle = '#fff7ea';
  ctx.font = `800 38px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EN SESIÓN', 128, 51);
  return toTexture(canvas, { clamp: true });
}
