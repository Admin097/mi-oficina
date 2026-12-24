import * as THREE from 'three';
import { PALETTE, addCyl, addLeaf, addSphere, mat } from './palette.js';

function makePot(parent, { radius = 0.26, height = 0.42, color = PALETTE.potTerracotta, rim = true, saucer = true } = {}) {
  const potMat = mat(color, { roughness: 0.9, flatShading: true });
  const rimMat = mat(color, { roughness: 0.86, flatShading: true });
  const topY = height;
  if (saucer) {
    addCyl(parent, radius * 0.92, radius * 0.98, 0.045, 12, mat(PALETTE.woodDark), 0, 0.022, 0);
  }
  addCyl(parent, radius, radius * 0.72, height, 12, potMat, 0, 0.04 + height / 2, 0);
  if (rim) {
    addCyl(parent, radius * 1.08, radius * 1.04, 0.085, 12, rimMat, 0, 0.04 + topY - 0.03, 0);
  }
  addCyl(parent, radius * 0.93, radius * 0.93, 0.03, 12, mat(PALETTE.soil, { roughness: 1, flatShading: true }), 0, 0.04 + topY - 0.01, 0);
  return 0.04 + topY;
}

/** Planta grande de interior con tronco y hojas anchas (tipo ficus). */
export function makeTallPlant({ potColor = PALETTE.potCream, scale = 1, variant = 0 } = {}) {
  const group = new THREE.Group();
  const potTop = makePot(group, { radius: 0.3, height: 0.46, color: potColor });
  const trunkMat = mat('#7a5a3d', { roughness: 0.95, flatShading: true });
  const trunkH = 1.25;
  addCyl(group, 0.03, 0.05, trunkH, 7, trunkMat, 0.0, potTop + trunkH / 2 - 0.04, 0, { rz: 0.04 * (variant ? -1 : 1) });
  // Ramita secundaria.
  addCyl(group, 0.02, 0.032, 0.55, 6, trunkMat, 0.14 * (variant ? -1 : 1), potTop + 0.62, 0.04, { rz: 0.42 * (variant ? -1 : 1) });

  const leafColors = [PALETTE.leafDark, PALETTE.leafMid, PALETTE.leafLight, PALETTE.leafMid, PALETTE.leafDark];
  const count = 12;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const y = potTop + 0.42 + t * 1.02;
    const azimuth = i * 2.399 + variant * 0.8;
    const pivot = new THREE.Group();
    pivot.position.set(0, y, 0);
    pivot.rotation.y = azimuth;
    group.add(pivot);
    const length = 0.74 - t * 0.24 + (i % 3) * 0.05;
    addLeaf(pivot, {
      length,
      width: 0.52 - t * 0.1,
      color: leafColors[i % leafColors.length],
      x: 0,
      y: 0.02,
      z: 0.04,
      rx: 0.92 + (i % 3) * 0.14,
      rz: (i % 2 === 0 ? 1 : -1) * 0.12,
    });
  }
  // Hojas superiores hacia arriba.
  for (let i = 0; i < 3; i += 1) {
    const pivot = new THREE.Group();
    pivot.position.set(0, potTop + 1.2, 0);
    pivot.rotation.y = i * 2.1 + 0.4;
    group.add(pivot);
    addLeaf(pivot, { length: 0.48, width: 0.34, color: PALETTE.leafLight, rx: 0.38, z: 0.02 });
  }
  group.scale.setScalar(scale);
  return group;
}

/** Planta mediana frondosa. */
export function makeBushPlant({ potColor = PALETTE.potTerracotta, scale = 1, leafColor = PALETTE.leafMid } = {}) {
  const group = new THREE.Group();
  const potTop = makePot(group, { radius: 0.22, height: 0.32, color: potColor });
  const colors = [leafColor, PALETTE.leafDark, PALETTE.leafLight, leafColor, PALETTE.leafOlive];
  const count = 11;
  for (let i = 0; i < count; i += 1) {
    const pivot = new THREE.Group();
    pivot.position.set(0, potTop - 0.02, 0);
    pivot.rotation.y = i * 2.2 + 0.3;
    group.add(pivot);
    const tilt = 0.42 + (i % 3) * 0.2;
    addLeaf(pivot, {
      length: 0.62 + (i % 4) * 0.06,
      width: 0.46,
      color: colors[i % colors.length],
      y: 0.02,
      z: 0.02,
      rx: Math.PI / 2 - tilt,
    });
  }
  const stemMat = mat('#4d7a4a', { roughness: 0.9, flatShading: true });
  addCyl(group, 0.025, 0.035, 0.3, 6, stemMat, 0, potTop + 0.12, 0);
  group.scale.setScalar(scale);
  return group;
}

/** Sansevieria: hojas altas y puntiagudas. */
export function makeSnakePlant({ potColor = PALETTE.potTeal, scale = 1 } = {}) {
  const group = new THREE.Group();
  const potTop = makePot(group, { radius: 0.19, height: 0.3, color: potColor });
  const colors = [PALETTE.leafDark, PALETTE.leafMid, PALETTE.leafOlive, PALETTE.leafLight];
  const specs = [
    [0, 0, 0, 0.82, 1.3],
    [0.07, 0.03, 0.06, 0.66, -0.18],
    [-0.08, 0.02, -0.02, 0.7, -0.28],
    [0.02, -0.07, 0.2, 0.9, 0.16],
    [-0.03, 0.08, -0.15, 0.6, 0.34],
    [0.09, -0.06, -0.08, 0.56, -0.4],
    [-0.1, -0.04, 0.1, 0.5, 0.46],
  ];
  specs.forEach(([x, z, rz, length, rx], index) => {
    addLeaf(group, {
      length,
      width: 0.17,
      color: colors[index % colors.length],
      x,
      y: potTop - 0.02,
      z,
      rx: rx * 0.6,
      ry: index * 1.1,
      rz,
    });
  });
  group.scale.setScalar(scale);
  return group;
}

/** Planta pequeña para escritorio o repisa. */
export function makeDeskPlant({ potColor = PALETTE.potCream, style = 'leafy', scale = 1 } = {}) {
  const group = new THREE.Group();
  if (style === 'cactus') {
    addCyl(group, 0.07, 0.058, 0.1, 10, mat(potColor, { flatShading: true }), 0, 0.06, 0);
    addCyl(group, 0.058, 0.058, 0.012, 10, mat(PALETTE.soil, { roughness: 1, flatShading: true }), 0, 0.106, 0);
    const cactus = mat('#4f8f5f', { roughness: 0.85, flatShading: true });
    addCyl(group, 0.05, 0.056, 0.17, 9, cactus, 0, 0.18, 0);
    addSphere(group, 0.05, cactus, 0, 0.265, 0, { segW: 9, segH: 7 });
    addCyl(group, 0.028, 0.032, 0.09, 8, cactus, 0.075, 0.2, 0, { rz: -0.5 });
    addSphere(group, 0.03, cactus, 0.105, 0.25, 0, { segW: 8, segH: 6 });
    addSphere(group, 0.022, mat('#ef7d9a', { flatShading: true }), 0, 0.322, 0, { segW: 8, segH: 6 });
    group.scale.setScalar(scale);
    return group;
  }
  if (style === 'succulent') {
    addCyl(group, 0.075, 0.06, 0.085, 10, mat(potColor, { flatShading: true }), 0, 0.05, 0);
    const colors = ['#7fb07d', '#5e9c78', '#96bd8c'];
    for (let ring = 0; ring < 2; ring += 1) {
      const n = ring === 0 ? 7 : 4;
      for (let i = 0; i < n; i += 1) {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.1, 0);
        pivot.rotation.y = (i / n) * Math.PI * 2 + ring * 0.4;
        group.add(pivot);
        addLeaf(pivot, {
          length: ring === 0 ? 0.11 : 0.055,
          width: 0.085,
          color: colors[(i + ring) % colors.length],
          rx: ring === 0 ? 1.1 : 0.55,
        });
      }
    }
    group.scale.setScalar(scale);
    return group;
  }
  addCyl(group, 0.075, 0.058, 0.1, 10, mat(potColor, { flatShading: true }), 0, 0.055, 0);
  addCyl(group, 0.062, 0.062, 0.012, 10, mat(PALETTE.soil, { roughness: 1, flatShading: true }), 0, 0.108, 0);
  const colors = [PALETTE.leafMid, PALETTE.leafLight, PALETTE.leafDark];
  for (let i = 0; i < 7; i += 1) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.1, 0);
    pivot.rotation.y = i * 0.95;
    group.add(pivot);
    addLeaf(pivot, {
      length: 0.2 + (i % 3) * 0.035,
      width: 0.15,
      color: colors[i % colors.length],
      rx: 0.8 + (i % 2) * 0.25,
      rz: (i % 2 === 0 ? 1 : -1) * 0.16,
    });
  }
  group.scale.setScalar(scale);
  return group;
}

/** Planta colgante con enredaderas; el origen está en la parte superior. */
export function makeHangingPlant({ potColor = PALETTE.potTerracotta } = {}) {
  const group = new THREE.Group();
  const potMat = mat(potColor, { flatShading: true });
  // Cuerda superior.
  addCyl(group, 0.012, 0.012, 0.32, 5, mat(PALETTE.woodDark), 0, -0.16, 0);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    addCyl(group, 0.008, 0.008, 0.4, 4, mat(PALETTE.woodDark), Math.cos(a) * 0.11, -0.16, Math.sin(a) * 0.11, {
      rz: Math.cos(a) * 0.45,
      rx: -Math.sin(a) * 0.45,
    });
  }
  addCyl(group, 0.2, 0.15, 0.24, 10, potMat, 0, -0.42, 0);
  addCyl(group, 0.2, 0.2, 0.05, 10, mat(potColor, { flatShading: true }), 0, -0.32, 0);
  const colors = [PALETTE.leafMid, PALETTE.leafLight, PALETTE.leafDark];
  for (let i = 0; i < 6; i += 1) {
    const az = (i / 6) * Math.PI * 2 + 0.2;
    let y = -0.34;
    let out = 0.16;
    const steps = 4 + (i % 2);
    for (let s = 0; s < steps; s += 1) {
      out += 0.055;
      y -= 0.085;
      const x = Math.cos(az) * out;
      const z = Math.sin(az) * out;
      addLeaf(group, {
        length: 0.16,
        width: 0.13,
        color: colors[(i + s) % colors.length],
        x,
        y,
        z,
        rx: 1.9,
        ry: -az + Math.PI / 2,
        rz: (s % 2 === 0 ? 1 : -1) * 0.4,
      });
      // Hojitas superiores.
      if (s % 2 === 0) {
        addLeaf(group, {
          length: 0.15,
          width: 0.12,
          color: colors[(i + s + 1) % colors.length],
          x: Math.cos(az + 0.8) * (out + 0.02),
          y: y + 0.02,
          z: Math.sin(az + 0.8) * (out + 0.02),
          rx: 1.3,
          ry: -az + 0.9,
          rz: 0.5,
        });
      }
    }
  }
  return group;
}

/** Maceta con tierra para colocar sobre una superficie (sin planta). */
export function makeEmptyPot(color = PALETTE.potCream, scale = 1) {
  const group = new THREE.Group();
  makePot(group, { radius: 0.2, height: 0.28, color });
  group.scale.setScalar(scale);
  return group;
}
