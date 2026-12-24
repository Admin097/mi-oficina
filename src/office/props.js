import * as THREE from 'three';
import { PALETTE, addBox, addCyl, addPlane, addSphere, addTorus, basicMat, mat } from './palette.js';
import { makeDeskPlant } from './plants.js';

function seeded(seed = 3) {
  let value = seed % 2147483646;
  if (value <= 0) value += 2147483645;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/** Sombra falsa y barata: un plano con degradado radial. */
export function makeShadow(texture, width, depth, opacity = 0.55) {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.013;
  mesh.renderOrder = 1;
  return mesh;
}

/** Cuadro enmarcado; origen en el centro y mirando hacia +Z. */
export function makeFramedArt(texture, width, height, { frame = PALETTE.walnut, matColor = PALETTE.trim, border = 0.055, depth = 0.06 } = {}) {
  const group = new THREE.Group();
  const frameMat = mat(frame, { roughness: 0.75, flatShading: true });
  const artW = width - border * 2;
  const artH = height - border * 2;
  addBox(group, width, border, depth, frameMat, 0, height / 2 - border / 2, 0);
  addBox(group, width, border, depth, frameMat, 0, -height / 2 + border / 2, 0);
  addBox(group, border, height - border * 2, depth, frameMat, -width / 2 + border / 2, 0, 0);
  addBox(group, border, height - border * 2, depth, frameMat, width / 2 - border / 2, 0, 0);
  addBox(group, artW + 0.02, artH + 0.02, 0.02, mat(matColor, { roughness: 0.95 }), 0, 0, depth / 2 - 0.035);
  const art = addPlane(
    group,
    artW,
    artH,
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92 }),
    0,
    0,
    depth / 2 - 0.02,
  );
  art.renderOrder = 2;
  return group;
}

/** Reloj de pared; origen en el centro y mirando hacia +Z. */
export function makeClock(texture) {
  const group = new THREE.Group();
  addCyl(group, 0.36, 0.36, 0.05, 28, mat(PALETTE.walnut, { flatShading: true }), 0, 0, 0, { rx: Math.PI / 2 });
  addTorus(group, 0.335, 0.035, mat(PALETTE.brass, { metalness: 0.45, roughness: 0.4 }), 0, 0, 0.03);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 32),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 }),
  );
  face.position.z = 0.031;
  group.add(face);
  return group;
}

/** Corcho con notas; origen en el centro y mirando hacia +Z. */
export function makeCorkBoard(texture, width = 1.5, height = 1.04) {
  const group = new THREE.Group();
  const frame = mat(PALETTE.woodMid, { roughness: 0.85, flatShading: true });
  addBox(group, width + 0.1, 0.07, 0.06, frame, 0, height / 2 + 0.035, 0);
  addBox(group, width + 0.1, 0.07, 0.06, frame, 0, -height / 2 - 0.035, 0);
  addBox(group, 0.07, height, 0.06, frame, -width / 2 - 0.035, 0, 0);
  addBox(group, 0.07, height, 0.06, frame, width / 2 + 0.035, 0, 0);
  addPlane(group, width, height, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }), 0, 0, 0.015);
  return group;
}

/** Estantería baja de pared con libros y detalles. */
export function makeWallShelf() {
  const group = new THREE.Group();
  const wood = mat(PALETTE.woodLight, { roughness: 0.82, flatShading: true });
  addBox(group, 1.9, 0.055, 0.25, wood, 0, 0, 0.125);
  addBox(group, 0.05, 0.2, 0.2, wood, -0.72, -0.12, 0.1);
  addBox(group, 0.05, 0.2, 0.2, wood, 0.72, -0.12, 0.1);
  // Libros.
  const rand = seeded(41);
  const colors = [PALETTE.teal, PALETTE.terracotta, PALETTE.mustard, '#28485b', '#e7d5ba', '#8758c8', '#3f7fd9'];
  let x = -0.86;
  for (let i = 0; i < 9; i += 1) {
    const t = 0.05 + rand() * 0.035;
    const h = 0.22 + rand() * 0.1;
    addBox(group, t, h, 0.17, mat(colors[Math.floor(rand() * colors.length)], { roughness: 0.9 }), x, 0.0275 + h / 2, 0.125);
    x += t + 0.005;
  }
  // Libro inclinado.
  addBox(group, 0.055, 0.27, 0.17, mat(colors[1], { roughness: 0.9 }), 0.36, 0.158, 0.125, { rz: -0.24 });
  // Marco pequeño.
  const photo = new THREE.Group();
  addBox(photo, 0.2, 0.26, 0.025, mat(PALETTE.walnut, { flatShading: true }), 0, 0, 0);
  addBox(photo, 0.155, 0.2, 0.01, mat(PALETTE.cream), 0, 0.0, 0.017);
  addSphere(photo, 0.035, mat(PALETTE.mustard), 0.02, 0.03, 0.024, { segW: 10, segH: 8 });
  addBox(photo, 0.12, 0.05, 0.005, mat(PALETTE.teal), -0.01, -0.05, 0.024);
  photo.position.set(0.42, 0.162, 0.11);
  photo.rotation.x = -0.1;
  group.add(photo);
  // Plantita.
  const plant = makeDeskPlant({ style: 'succulent', potColor: PALETTE.potOchre, scale: 0.85 });
  plant.position.set(0.7, 0.03, 0.13);
  group.add(plant);
  return group;
}

/** Estantería alta con libros, cajas y detalles. Origen abajo en el centro, frente +Z. */
export function makeBookshelf() {
  const group = new THREE.Group();
  const W = 1.75;
  const H = 2.38;
  const D = 0.36;
  const wood = mat(PALETTE.woodLight, { roughness: 0.84, flatShading: true });
  const woodDark = mat(PALETTE.woodMid, { roughness: 0.86, flatShading: true });

  // Laterales, techo, zócalo y trasera.
  addBox(group, 0.06, H, D, wood, -W / 2 + 0.03, H / 2, 0);
  addBox(group, 0.06, H, D, wood, W / 2 - 0.03, H / 2, 0);
  addBox(group, W, 0.07, D, wood, 0, H - 0.035, 0);
  addBox(group, W, 0.1, D, woodDark, 0, 0.05, 0);
  addBox(group, W - 0.1, H - 0.08, 0.03, mat(PALETTE.woodMid, { roughness: 0.95 }), 0, H / 2, -D / 2 + 0.02);

  const shelfYs = [0.1, 0.64, 1.18, 1.72];
  for (const y of shelfYs) addBox(group, W - 0.12, 0.05, D - 0.03, wood, 0, y, 0);

  const rand = seeded(57);
  const colors = [
    PALETTE.teal,
    PALETTE.tealDark,
    PALETTE.terracotta,
    PALETTE.mustard,
    '#28485b',
    '#e7d5ba',
    '#8758c8',
    '#3f7fd9',
    '#f0e6d6',
    '#5d968d',
    '#b35a16',
    '#d8aa55',
  ];

  // Libros por balda (dejando huecos para adornos).
  const shelfLayouts = [
    { base: 0.125, gaps: [[-0.1, 0.12]] },
    { base: 0.665, gaps: [[0.14, 0.36]] },
    { base: 1.205, gaps: [[-0.42, -0.18]] },
    { base: 1.745, gaps: [[-0.08, 0.2]] },
  ];
  for (const { base, gaps } of shelfLayouts) {
    let x = -W / 2 + 0.11;
    const end = W / 2 - 0.11;
    while (x < end - 0.05) {
      const inGap = gaps.some(([a, b]) => x + 0.04 > a && x < b);
      if (inGap) {
        x += 0.05;
        continue;
      }
      const t = 0.048 + rand() * 0.04;
      if (x + t > end) break;
      const h = 0.27 + rand() * 0.17;
      const color = colors[Math.floor(rand() * colors.length)];
      const z = 0.02 + rand() * 0.04;
      addBox(group, t, h, 0.22, mat(color, { roughness: 0.9 }), x + t / 2, base + h / 2, z);
      if (rand() > 0.55) {
        addBox(group, t * 0.62, 0.035, 0.012, mat(PALETTE.cream, { roughness: 0.9 }), x + t / 2, base + h - 0.07, z + 0.116);
      }
      x += t + 0.006;
      if (rand() > 0.86) x += 0.04;
    }
  }

  // Adornos en los huecos.
  const plant1 = makeDeskPlant({ style: 'cactus', potColor: PALETTE.potCream, scale: 1.15 });
  plant1.position.set(0.25, 0.667, 0.06);
  group.add(plant1);

  // Caja de almacenaje.
  addBox(group, 0.32, 0.25, 0.26, mat('#d9b78a', { roughness: 0.95, flatShading: true }), -0.3, 1.208 + 0.125, 0.02);
  addBox(group, 0.33, 0.05, 0.27, mat(PALETTE.terracotta, { roughness: 0.9 }), -0.3, 1.208 + 0.235, 0.02);

  // Globo terráqueo.
  const globe = new THREE.Group();
  addCyl(globe, 0.09, 0.11, 0.03, 12, mat(PALETTE.walnutDark, { flatShading: true }), 0, 0.015, 0);
  addCyl(globe, 0.018, 0.018, 0.1, 8, mat(PALETTE.brass, { metalness: 0.4, roughness: 0.45 }), 0, 0.08, 0);
  addSphere(globe, 0.14, mat('#4f93a8', { roughness: 0.7, flatShading: true }), 0, 0.26, 0, { segW: 12, segH: 9 });
  addSphere(globe, 0.142, mat('#6fae7c', { roughness: 0.8, flatShading: true }), 0.035, 0.28, 0.05, {
    segW: 8,
    segH: 6,
    sx: 0.75,
    sy: 0.6,
    sz: 0.7,
  });
  addSphere(globe, 0.142, mat('#6fae7c', { roughness: 0.8, flatShading: true }), -0.05, 0.22, 0.02, {
    segW: 8,
    segH: 6,
    sx: 0.55,
    sy: 0.7,
    sz: 0.6,
  });
  addTorus(globe, 0.18, 0.012, mat(PALETTE.brass, { metalness: 0.45, roughness: 0.4 }), 0, 0.26, 0, { rz: 0.35 });
  globe.position.set(0.06, 1.745, 0.02);
  globe.rotation.y = -0.4;
  group.add(globe);

  // Libros horizontales apilados.
  addBox(group, 0.3, 0.055, 0.2, mat(PALETTE.terracotta, { roughness: 0.9 }), 0.28, 0.667, 0.03);
  addBox(group, 0.26, 0.05, 0.18, mat(PALETTE.mustard, { roughness: 0.9 }), 0.3, 0.72, 0.03, { ry: 0.15 });
  addBox(group, 0.24, 0.045, 0.17, mat(PALETTE.teal, { roughness: 0.9 }), 0.27, 0.767, 0.03, { ry: -0.1 });

  // Caja con planta en la balda superior (hueco central).
  addCyl(group, 0.11, 0.09, 0.14, 10, mat(PALETTE.potOchre, { flatShading: true }), 0.05, 1.745 + 0.07, 0.04);
  const leafColors = [PALETTE.leafMid, PALETTE.leafLight, PALETTE.leafDark];
  for (let i = 0; i < 5; i += 1) {
    const p = new THREE.Group();
    p.position.set(0.05, 1.745 + 0.13, 0.04);
    p.rotation.y = i * 1.3;
    group.add(p);
    addCyl(p, 0.012, 0.012, 0.14, 5, mat(PALETTE.leafDark), 0, 0.05, 0.03, { rx: 0.3 });
    addSphere(p, 0.06, mat(leafColors[i % 3], { flatShading: true }), 0, 0.14, 0.08, { segW: 7, segH: 5 });
  }

  // Caja de revistas en el suelo.
  addBox(group, 0.34, 0.3, 0.28, mat('#c9a274', { roughness: 0.95, flatShading: true }), -W / 2 - 0.22, 0.15, 0.32, { ry: 0.2 });
  addBox(group, 0.05, 0.3, 0.2, mat(PALETTE.teal, { roughness: 0.9 }), -W / 2 - 0.24, 0.34, 0.29, { ry: 0.2, rz: 0.1 });
  addBox(group, 0.05, 0.26, 0.19, mat(PALETTE.terracotta, { roughness: 0.9 }), -W / 2 - 0.18, 0.33, 0.34, { ry: 0.2, rz: 0.06 });
  return group;
}

/** Sofá de dos plazas mirando hacia +Z. Origen en el suelo, centro. */
export function makeSofa() {
  const group = new THREE.Group();
  const body = mat(PALETTE.teal, { roughness: 0.92, flatShading: true });
  const bodyDark = mat(PALETTE.tealDark, { roughness: 0.92, flatShading: true });
  const cushion = mat('#5a948c', { roughness: 0.94, flatShading: true });
  const cushionLight = mat('#69a199', { roughness: 0.94, flatShading: true });
  const leg = mat(PALETTE.woodDark, { roughness: 0.85, flatShading: true });

  for (const x of [-0.95, 0.95]) {
    for (const z of [-0.33, 0.33]) addCyl(group, 0.035, 0.045, 0.15, 8, leg, x, 0.075, z);
  }
  addBox(group, 2.24, 0.3, 0.94, bodyDark, 0, 0.31, 0);
  addBox(group, 2.24, 0.82, 0.22, body, 0, 0.72, -0.36);
  addBox(group, 0.24, 0.52, 0.94, body, -1.0, 0.52, 0);
  addBox(group, 0.24, 0.52, 0.94, body, 1.0, 0.52, 0);
  // Topes redondeados de los brazos.
  addSphere(group, 0.12, body, -1.0, 0.79, 0.36, { segW: 10, segH: 7, sy: 0.55, sz: 1.55, sx: 1 });
  addSphere(group, 0.12, body, 1.0, 0.79, 0.36, { segW: 10, segH: 7, sy: 0.55, sz: 1.55, sx: 1 });
  // Cojines del asiento.
  addBox(group, 0.88, 0.18, 0.7, cushion, -0.44, 0.56, 0.07);
  addBox(group, 0.88, 0.18, 0.7, cushion, 0.44, 0.56, 0.07);
  // Cojines del respaldo.
  addBox(group, 0.86, 0.5, 0.16, cushionLight, -0.44, 0.86, -0.17, { rx: -0.12 });
  addBox(group, 0.86, 0.5, 0.16, cushionLight, 0.44, 0.86, -0.17, { rx: -0.12 });
  // Cojines decorativos.
  addBox(group, 0.38, 0.38, 0.13, mat(PALETTE.mustard, { roughness: 0.95, flatShading: true }), -0.64, 0.79, 0.02, {
    rx: -0.24,
    ry: 0.18,
    rz: 0.12,
  });
  addBox(group, 0.38, 0.38, 0.13, mat(PALETTE.cream, { roughness: 0.95, flatShading: true }), 0.64, 0.79, 0.02, {
    rx: -0.24,
    ry: -0.2,
    rz: -0.14,
  });
  addSphere(group, 0.17, mat(PALETTE.terracotta, { roughness: 0.95, flatShading: true }), 0.08, 0.74, 0.06, {
    segW: 12,
    segH: 8,
    sx: 1.15,
    sy: 0.95,
    sz: 0.55,
  });
  // Manta doblada.
  addBox(group, 0.42, 0.07, 0.52, mat('#e9dcc6', { roughness: 0.95, flatShading: true }), -0.45, 0.685, 0.2);
  addBox(group, 0.42, 0.02, 0.08, mat(PALETTE.terracotta, { roughness: 0.95 }), -0.45, 0.725, 0.02);
  addBox(group, 0.42, 0.02, 0.08, mat(PALETTE.terracotta, { roughness: 0.95 }), -0.45, 0.725, 0.36);
  return group;
}

/** Mesita de centro redonda con revistas y una taza. */
export function makeCoffeeTable() {
  const group = new THREE.Group();
  const topMat = mat(PALETTE.walnut, { roughness: 0.72, flatShading: true });
  addCyl(group, 0.58, 0.58, 0.055, 22, topMat, 0, 0.44, 0);
  addCyl(group, 0.5, 0.55, 0.06, 22, mat(PALETTE.walnutDark, { roughness: 0.85, flatShading: true }), 0, 0.385, 0);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    addCyl(group, 0.026, 0.032, 0.44, 7, mat(PALETTE.woodDark, { flatShading: true }), Math.cos(a) * 0.34, 0.2, Math.sin(a) * 0.34, {
      rz: -Math.cos(a) * 0.22,
      rx: Math.sin(a) * 0.22,
    });
  }
  // Revistas.
  addBox(group, 0.34, 0.03, 0.25, mat(PALETTE.cream, { roughness: 0.92 }), 0.16, 0.483, 0.08, { ry: 0.3 });
  addBox(group, 0.31, 0.028, 0.23, mat(PALETTE.teal, { roughness: 0.92 }), 0.17, 0.512, 0.09, { ry: 0.1 });
  // Taza.
  const mug = new THREE.Group();
  addCyl(mug, 0.06, 0.05, 0.1, 12, mat(PALETTE.terracotta, { roughness: 0.6 }), 0, 0.05, 0);
  addCyl(mug, 0.047, 0.047, 0.006, 12, mat('#5c3a26', { roughness: 0.8 }), 0, 0.101, 0);
  addTorus(mug, 0.034, 0.012, mat(PALETTE.terracotta, { roughness: 0.6 }), 0.068, 0.052, 0, { ry: 0, rx: 0 });
  mug.position.set(-0.2, 0.467, 0.06);
  mug.rotation.y = -0.7;
  group.add(mug);
  // Plantita.
  const plant = makeDeskPlant({ style: 'leafy', potColor: PALETTE.potCream, scale: 0.95 });
  plant.position.set(-0.1, 0.467, -0.22);
  group.add(plant);
  return group;
}

/** Lámpara de pie con pantalla encendida. */
export function makeFloorLamp() {
  const group = new THREE.Group();
  const metal = mat(PALETTE.metalDark, { metalness: 0.4, roughness: 0.5, flatShading: true });
  addCyl(group, 0.19, 0.21, 0.04, 16, metal, 0, 0.02, 0);
  addCyl(group, 0.02, 0.02, 1.52, 8, metal, 0, 0.78, 0);
  addCyl(group, 0.12, 0.27, 0.34, 14, mat('#fff0d2', {
    roughness: 0.9,
    emissive: '#ffd590',
    emissiveIntensity: 0.85,
    side: THREE.DoubleSide,
    flatShading: true,
  }), 0, 1.68, 0, { open: true });
  addSphere(group, 0.065, mat('#fff3d6', { emissive: '#ffe0a0', emissiveIntensity: 2.2, roughness: 0.5 }), 0, 1.62, 0, { segW: 10, segH: 8 });
  addCyl(group, 0.12, 0.12, 0.02, 14, mat(PALETTE.brass, { metalness: 0.4, roughness: 0.45 }), 0, 1.855, 0);
  return group;
}

/**
 * Ventana con vistas, marco, alféizar y cortinas. Origen en el centro del
 * hueco, sobre la cara interior de la pared (mira hacia +Z).
 */
export function makeWindow(skyTexture) {
  const group = new THREE.Group();
  const W = 2.8;
  const H = 2.0;
  const white = mat(PALETTE.trim, { roughness: 0.8 });
  const whiteWarm = mat('#f3e7d5', { roughness: 0.85 });

  // Vista al exterior, detrás del muro.
  const sky = addPlane(
    group,
    W + 0.6,
    H + 0.5,
    new THREE.MeshBasicMaterial({ map: skyTexture, toneMapped: false }),
    0,
    0,
    -0.19,
  );
  sky.renderOrder = 0;

  // Reveals del hueco (caras interiores).
  const depth = 0.22;
  addBox(group, W + 0.04, 0.06, depth, whiteWarm, 0, H / 2 - 0.03, -0.1);
  addBox(group, W + 0.04, 0.06, depth, whiteWarm, 0, -H / 2 + 0.03, -0.1);
  addBox(group, 0.06, H, depth, whiteWarm, -W / 2 + 0.03, 0, -0.1);
  addBox(group, 0.06, H, depth, whiteWarm, W / 2 - 0.03, 0, -0.1);

  // Marco exterior.
  const frameDepth = 0.12;
  addBox(group, W + 0.24, 0.12, frameDepth, white, 0, H / 2 + 0.06, 0.02);
  addBox(group, 0.12, H + 0.12, frameDepth, white, -W / 2 - 0.06, 0, 0.02);
  addBox(group, 0.12, H + 0.12, frameDepth, white, W / 2 + 0.06, 0, 0.02);
  // Alféizar.
  addBox(group, W + 0.4, 0.08, 0.36, white, 0, -H / 2 - 0.04, 0.1);

  // Montantes interiores.
  const sash = mat('#fbf6ee', { roughness: 0.75 });
  addBox(group, 0.07, H, 0.07, sash, 0, 0, -0.07);
  addBox(group, W, 0.07, 0.07, sash, 0, 0.12, -0.07);
  // Hoja inferior con un poco más de grosor.
  addBox(group, W, 0.1, 0.1, white, 0, -H / 2 + 0.05, -0.03);
  addBox(group, 0.1, H, 0.1, white, -W / 2 + 0.05, 0, -0.03);
  addBox(group, 0.1, H, 0.1, white, W / 2 - 0.05, 0, -0.03);

  // Barandilla de cortina.
  const rodY = H / 2 + 0.3;
  addCyl(group, 0.025, 0.025, W + 1.1, 10, mat(PALETTE.brass, { metalness: 0.45, roughness: 0.4 }), 0, rodY, 0.2, { rz: Math.PI / 2 });
  addSphere(group, 0.055, mat(PALETTE.brass, { metalness: 0.45, roughness: 0.4 }), -(W + 1.1) / 2, rodY, 0.2, { segW: 10, segH: 8 });
  addSphere(group, 0.055, mat(PALETTE.brass, { metalness: 0.45, roughness: 0.4 }), (W + 1.1) / 2, rodY, 0.2, { segW: 10, segH: 8 });
  addBox(group, 0.05, 0.05, 0.26, mat(PALETTE.brass, { metalness: 0.4, roughness: 0.45 }), -W / 2 - 0.5, rodY, 0.08);
  addBox(group, 0.05, 0.05, 0.26, mat(PALETTE.brass, { metalness: 0.4, roughness: 0.45 }), W / 2 + 0.5, rodY, 0.08);

  // Cortinas plisadas.
  const curtainColors = ['#4f8a82', '#5d968d', '#478077', '#5d968d', '#4f8a82'];
  for (const side of [-1, 1]) {
    const baseX = side * (W / 2 + 0.42);
    for (let i = 0; i < 5; i += 1) {
      addCyl(
        group,
        0.09,
        0.1,
        H + 0.42,
        9,
        mat(curtainColors[(i + (side > 0 ? 2 : 0)) % curtainColors.length], { roughness: 0.95, flatShading: true }),
        baseX + (i - 2) * 0.115,
        -0.02,
        0.17 + (i % 2) * 0.05,
      );
    }
    // Abrazadera.
    addBox(group, 0.64, 0.055, 0.2, mat(PALETTE.mustard, { roughness: 0.9, flatShading: true }), baseX, -0.2, 0.2);
  }

  // Plantitas en el alféizar.
  const sillPlant1 = makeDeskPlant({ style: 'cactus', potColor: PALETTE.potOchre, scale: 0.9 });
  sillPlant1.position.set(-W / 2 + 0.42, -H / 2 + 0.0, 0.12);
  group.add(sillPlant1);
  const sillPlant2 = makeDeskPlant({ style: 'leafy', potColor: PALETTE.potCream, scale: 0.9 });
  sillPlant2.position.set(W / 2 - 0.36, -H / 2 + 0.0, 0.12);
  group.add(sillPlant2);

  return group;
}

/** Puerta de madera con cartel; origen abajo, centro, mirando hacia +Z. */
export function makeDoor(signTexture) {
  const group = new THREE.Group();
  const W = 1.06;
  const H = 2.2;
  const wood = mat('#c58f5f', { roughness: 0.8, flatShading: true });
  const woodDark = mat('#9c6a45', { roughness: 0.85, flatShading: true });
  const trim = mat(PALETTE.trim, { roughness: 0.8 });

  addBox(group, 0.09, H + 0.1, 0.14, trim, -W / 2 - 0.045, (H + 0.1) / 2, 0.01);
  addBox(group, 0.09, H + 0.1, 0.14, trim, W / 2 + 0.045, (H + 0.1) / 2, 0.01);
  addBox(group, W + 0.18, 0.09, 0.14, trim, 0, H + 0.045, 0.01);

  addBox(group, W, H, 0.07, wood, 0, H / 2, 0);
  // Paneles.
  for (const [py, ph] of [[1.62, 0.82], [0.62, 0.86]]) {
    addBox(group, 0.72, ph, 0.03, woodDark, 0, py, 0.04);
    addBox(group, 0.62, ph - 0.1, 0.025, wood, 0, py, 0.052);
  }
  // Manilla.
  addCyl(group, 0.07, 0.07, 0.025, 14, mat(PALETTE.brass, { metalness: 0.5, roughness: 0.35 }), 0.4, 1.08, 0.045, { rx: Math.PI / 2 });
  addSphere(group, 0.05, mat(PALETTE.brass, { metalness: 0.5, roughness: 0.35 }), 0.4, 1.08, 0.1, { segW: 12, segH: 8 });
  addCyl(group, 0.018, 0.018, 0.1, 8, mat(PALETTE.brass, { metalness: 0.5, roughness: 0.35 }), 0.4, 1.08, 0.065, { rx: Math.PI / 2 });
  // Cartel.
  const sign = addPlane(group, 0.56, 0.21, new THREE.MeshStandardMaterial({ map: signTexture, roughness: 0.85 }), -0.18, 1.78, 0.062);
  sign.renderOrder = 2;
  return group;
}

/** Letrero de guirnalda de luces cálidas a lo largo de una curva. */
export function makeStringLights(anchors, { bulge = 0.34, bulbCount = 15, glowTexture } = {}) {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(anchors);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 48, 0.012, 5, false),
    mat('#3b2c20', { roughness: 0.9 }),
  );
  group.add(wire);

  const bulbs = [];
  const socketMat = mat('#3b2c20', { roughness: 0.8 });
  const bulbMat = mat('#ffe2a6', { emissive: '#ffcf7a', emissiveIntensity: 1.8, roughness: 0.4 });
  for (let i = 0; i < bulbCount; i += 1) {
    const t = (i + 0.5) / bulbCount;
    const point = curve.getPoint(t);
    const sag = Math.sin(Math.PI * t) * bulge;
    const x = point.x;
    const y = point.y - sag * 0.35;
    const z = point.z + 0.06;
    addCyl(group, 0.014, 0.018, 0.05, 6, socketMat, x, y - 0.025, z);
    const bulb = addSphere(group, 0.058, bulbMat.clone(), x, y - 0.09, z, { segW: 10, segH: 8 });
    bulb.material.emissiveIntensity = 1.5 + (i % 3) * 0.2;
    bulbs.push(bulb);
    if (glowTexture) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      sprite.position.set(x, y - 0.09, z + 0.02);
      sprite.scale.set(0.62, 0.62, 0.62);
      group.add(sprite);
    }
  }
  return { group, bulbs };
}

/** Gato dormido sobre la alfombra (detalle original de la oficina). */
export function makeSleepingCat() {
  const group = new THREE.Group();
  const fur = mat('#d98a4a', { roughness: 0.95, flatShading: true });
  const furLight = mat('#f3d9b8', { roughness: 0.95, flatShading: true });
  const dark = mat('#3b2a22', { roughness: 0.9 });

  // Cuerpo enroscado.
  addSphere(group, 0.24, fur, 0, 0.17, 0, { segW: 12, segH: 8, sx: 1.25, sy: 0.72, sz: 0.9 });
  // Manchas.
  addSphere(group, 0.16, furLight, 0.11, 0.2, 0.1, { segW: 10, segH: 7, sx: 0.9, sy: 0.6, sz: 0.7 });
  // Cabeza.
  const head = new THREE.Group();
  head.position.set(0.22, 0.21, 0.13);
  group.add(head);
  addSphere(head, 0.145, fur, 0, 0, 0, { segW: 12, segH: 8, sx: 1.05, sy: 0.9, sz: 0.98 });
  addSphere(head, 0.085, furLight, 0.03, -0.035, 0.09, { segW: 9, segH: 7, sx: 1.1, sy: 0.75, sz: 0.7 });
  // Orejas.
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 4), fur);
    ear.position.set(-0.04, 0.13, side * 0.075);
    ear.rotation.y = Math.PI / 4;
    ear.rotation.x = side * 0.25;
    head.add(ear);
    // Ojos cerrados.
    addBox(head, 0.012, 0.012, 0.055, dark, 0.125, 0.025, side * 0.058, { ry: side * 0.25 });
  }
  addSphere(head, 0.018, mat('#e58b8b', { roughness: 0.8 }), 0.138, -0.012, 0, { segW: 8, segH: 6 });
  // Patitas.
  addSphere(group, 0.075, furLight, 0.17, 0.07, -0.13, { segW: 9, segH: 6, sx: 1.15, sy: 0.6, sz: 1.3 });
  addSphere(group, 0.07, furLight, 0.27, 0.065, -0.02, { segW: 9, segH: 6, sx: 1.2, sy: 0.6, sz: 0.9 });
  // Cola enroscada.
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 0.1, -0.06),
    new THREE.Vector3(-0.32, 0.08, 0.08),
    new THREE.Vector3(-0.2, 0.07, 0.24),
    new THREE.Vector3(-0.02, 0.075, 0.28),
    new THREE.Vector3(0.1, 0.08, 0.25),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.038, 6, false), fur);
  group.add(tail);
  addSphere(group, 0.045, furLight, 0.11, 0.085, 0.25, { segW: 8, segH: 6 });
  return group;
}

/** Alfombra con textura; ligeramente elevada sobre el suelo. */
export function makeRug(texture, width, depth) {
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.4,
    roughness: 0.98,
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.018;
  rug.renderOrder = 2;
  return rug;
}
