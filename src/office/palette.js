import * as THREE from 'three';

export const PALETTE = {
  wall: '#f6eddd',
  wallSide: '#f1e5d2',
  wainscot: '#ead9bf',
  wainscotSide: '#e5d2b6',
  trim: '#fffaf2',
  baseboard: '#fbf5eb',
  woodLight: '#d9a672',
  woodTop: '#d3a06b',
  woodMid: '#bd8757',
  woodDark: '#8a5f42',
  walnut: '#7c5137',
  walnutDark: '#5c3a26',
  drawer: '#c8935f',
  dark: '#2b2b33',
  darkSoft: '#3c3d48',
  screenBezel: '#23252d',
  metal: '#9aa0aa',
  metalDark: '#6e7480',
  brass: '#d8aa55',
  teal: '#2f7f76',
  tealDark: '#1f5a55',
  tealLight: '#5d968d',
  terracotta: '#cf6a44',
  terracottaDark: '#a94d2e',
  mustard: '#dfa945',
  cream: '#f8efdf',
  soil: '#5c4030',
  leafDark: '#2f6f4f',
  leafMid: '#3f8b5c',
  leafLight: '#62a36b',
  leafOlive: '#7fa55a',
  potCream: '#eadbc6',
  potTerracotta: '#c96d4b',
  potTeal: '#3c7f78',
  potOchre: '#d9a458',
  skinLight: '#f0c19b',
  skinTan: '#dba278',
  skinBrown: '#b27a52',
  hairDark: '#2e211b',
  hairBrown: '#5b3a25',
  hairAuburn: '#a4532c',
  hairBlack: '#1d1a1c',
  white: '#ffffff',
};

const materialCache = new Map();

export function mat(color, options = {}) {
  const {
    roughness = 0.86,
    metalness = 0,
    emissive = null,
    emissiveIntensity = 1,
    flatShading = false,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
    map = null,
    depthWrite = true,
    name = '',
  } = options;
  const cacheable = !map && !name;
  const key = `${color}|${roughness}|${metalness}|${emissive}|${emissiveIntensity}|${flatShading}|${transparent}|${opacity}|${side}|${depthWrite}`;
  if (cacheable && materialCache.has(key)) return materialCache.get(key);
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading,
    transparent,
    opacity,
    side,
    depthWrite,
  });
  if (emissive) {
    material.emissive = new THREE.Color(emissive);
    material.emissiveIntensity = emissiveIntensity;
  }
  if (map) material.map = map;
  if (cacheable) materialCache.set(key, material);
  return material;
}

export function basicMat(color, options = {}) {
  return new THREE.MeshBasicMaterial({ color, ...options });
}

export function addBox(parent, w, h, d, material, x = 0, y = 0, z = 0, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  if (options.rx) mesh.rotation.x = options.rx;
  if (options.ry) mesh.rotation.y = options.ry;
  if (options.rz) mesh.rotation.z = options.rz;
  if (options.name) mesh.name = options.name;
  parent.add(mesh);
  return mesh;
}

export function addCyl(parent, rTop, rBottom, height, radialSegments, material, x = 0, y = 0, z = 0, options = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, height, radialSegments, 1, Boolean(options.open)), material);
  mesh.position.set(x, y, z);
  if (options.rx) mesh.rotation.x = options.rx;
  if (options.ry) mesh.rotation.y = options.ry;
  if (options.rz) mesh.rotation.z = options.rz;
  parent.add(mesh);
  return mesh;
}

export function addSphere(parent, radius, material, x = 0, y = 0, z = 0, options = {}) {
  const segW = options.segW ?? 14;
  const segH = options.segH ?? 10;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, segW, segH), material);
  mesh.position.set(x, y, z);
  if (options.sx || options.sy || options.sz) {
    mesh.scale.set(options.sx ?? 1, options.sy ?? 1, options.sz ?? 1);
  }
  if (options.rx) mesh.rotation.x = options.rx;
  if (options.ry) mesh.rotation.y = options.ry;
  if (options.rz) mesh.rotation.z = options.rz;
  parent.add(mesh);
  return mesh;
}

export function addTorus(parent, radius, tube, material, x = 0, y = 0, z = 0, options = {}) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, options.radialSeg ?? 8, options.tubularSeg ?? 20, options.arc ?? Math.PI * 2), material);
  mesh.position.set(x, y, z);
  if (options.rx) mesh.rotation.x = options.rx;
  if (options.ry) mesh.rotation.y = options.ry;
  if (options.rz) mesh.rotation.z = options.rz;
  parent.add(mesh);
  return mesh;
}

export function addPlane(parent, w, h, material, x = 0, y = 0, z = 0, options = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, options.segW ?? 1, options.segH ?? 1), material);
  mesh.position.set(x, y, z);
  if (options.rx) mesh.rotation.x = options.rx;
  if (options.ry) mesh.rotation.y = options.ry;
  if (options.rz) mesh.rotation.z = options.rz;
  parent.add(mesh);
  return mesh;
}

let leafGeometryCache = null;

/** Hoja low-poly con punta y nervio central, orientada hacia +Y. */
export function leafGeometry() {
  if (leafGeometryCache) return leafGeometryCache;
  const w = 0.5;
  const l = 1;
  const positions = new Float32Array([
    0, 0, 0, -w, l * 0.42, 0.02, 0, l * 0.5, 0.09, -w, l * 0.42, 0.02, 0, l, 0, 0, l * 0.5, 0.09,
    0, 0, 0, 0, l * 0.5, 0.09, w, l * 0.42, 0.02, w, l * 0.42, 0.02, 0, l * 0.5, 0.09, 0, l, 0,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  leafGeometryCache = geometry;
  return geometry;
}

export function addLeaf(parent, { length = 0.8, width = 0.5, color = PALETTE.leafMid, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, materialOptions = {} } = {}) {
  const mesh = new THREE.Mesh(leafGeometry(), mat(color, { roughness: 0.8, flatShading: true, side: THREE.DoubleSide, ...materialOptions }));
  mesh.scale.set(width, length, width);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

export function disposeObject(root) {
  root.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const material of materials) {
      if (material.map && material.map._officeOwned) material.map.dispose();
    }
  });
}
