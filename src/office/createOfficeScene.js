import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { AGENTS } from '../../shared/office-config.js';
import { PALETTE, addBox, addCyl, addPlane, addSphere, basicMat, mat } from './palette.js';
import {
  makeAlertTexture,
  makeArtTextures,
  makeBossPlaqueTexture,
  makeClockTexture,
  makeCorkBoardTexture,
  makeFloorTexture,
  makeGlowTexture,
  makeLaptopScreenTexture,
  makeNameplateTexture,
  makeRadialShadowTexture,
  makeRugTexture,
  makeSkyTexture,
  makeWindowSignTexture,
} from './textures.js';
import { makeBushPlant, makeHangingPlant, makeDeskPlant, makeSnakePlant, makeTallPlant } from './plants.js';
import {
  makeBookshelf,
  makeClock,
  makeCorkBoard,
  makeDoor,
  makeFloorLamp,
  makeFramedArt,
  makeRug,
  makeShadow,
  makeSleepingCat,
  makeSofa,
  makeStringLights,
  makeWallShelf,
  makeWindow,
  makeCoffeeTable,
} from './props.js';
import { AGENT_LOOKS, createAgentStation, createBossDesk } from './characters.js';

export const ROOM = {
  halfW: 5.6,
  backZ: -4.4,
  frontZ: 4.3,
  height: 3.3,
  wallT: 0.2,
};

const WINDOW = { x: 0.35, y: 2.14, width: 2.8, height: 2.0 };

const STATION_LAYOUTS = {
  programador: {
    position: [-3.3, 0, -3.16],
    rotation: 0.14,
    monitorSide: -1,
    monitorX: -0.5,
    monitorAngle: 0.74,
    agentX: 0.13,
  },
  revisor: {
    position: [0, 0, -3.44],
    rotation: 0,
    monitorSide: -1,
    monitorX: -0.5,
    monitorAngle: 0.62,
    agentX: 0.13,
  },
  tester: {
    position: [3.3, 0, -3.16],
    rotation: -0.14,
    monitorSide: 1,
    monitorX: 0.5,
    monitorAngle: -0.74,
    agentX: -0.13,
  },
};

function buildShell(scene, floorTexture) {
  const room = new THREE.Group();
  scene.add(room);

  const { halfW, backZ, frontZ, height, wallT } = ROOM;
  const depth = frontZ - backZ;
  const width = halfW * 2;

  // Suelo.
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture, roughness: 0.72, metalness: 0.02 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (frontZ + backZ) / 2);
  room.add(floor);

  // Canto frontal del suelo (remate del diorama).
  addBox(room, width, 0.1, 0.09, mat(PALETTE.woodDark, { roughness: 0.8 }), 0, -0.045, frontZ + 0.04);

  const wallMat = mat(PALETTE.wall, { roughness: 0.96 });
  const wallSideMat = mat(PALETTE.wallSide, { roughness: 0.96 });
  const wainscotMat = mat(PALETTE.wainscot, { roughness: 0.95 });
  const wainscotSideMat = mat(PALETTE.wainscotSide, { roughness: 0.95 });
  const trimMat = mat(PALETTE.trim, { roughness: 0.85 });

  // Pared del fondo con hueco para la ventana.
  const wallCz = backZ - wallT / 2;
  const holeLeft = WINDOW.x - WINDOW.width / 2;
  const holeRight = WINDOW.x + WINDOW.width / 2;
  const holeBottom = WINDOW.y - WINDOW.height / 2;
  const holeTop = WINDOW.y + WINDOW.height / 2;

  addBox(room, holeLeft - -halfW, height, wallT, wallMat, (-halfW + holeLeft) / 2, height / 2, wallCz);
  addBox(room, halfW - holeRight, height, wallT, wallMat, (holeRight + halfW) / 2, height / 2, wallCz);
  addBox(room, WINDOW.width, holeBottom, wallT, wallMat, WINDOW.x, holeBottom / 2, wallCz);
  addBox(room, WINDOW.width, height - holeTop, wallT, wallMat, WINDOW.x, (holeTop + height) / 2, wallCz);

  // Paredes laterales.
  const sideLen = depth + wallT;
  addBox(room, wallT, height, sideLen, wallSideMat, -halfW - wallT / 2, height / 2, (frontZ + backZ) / 2 - wallT / 2);
  addBox(room, wallT, height, sideLen, wallSideMat, halfW + wallT / 2, height / 2, (frontZ + backZ) / 2 - wallT / 2);

  // Zócalo y friso inferior (wainscot) en el fondo.
  const faceZ = backZ + 0.012;
  addBox(room, width, 1.0, 0.024, wainscotMat, 0, 0.5, faceZ);
  addBox(room, width, 0.075, 0.055, trimMat, 0, 1.02, backZ + 0.03);
  addBox(room, width, 0.17, 0.055, trimMat, 0, 0.085, backZ + 0.03);

  // Zócalo y friso en las paredes laterales.
  for (const side of [-1, 1]) {
    const x = side * (halfW - 0.012);
    addBox(room, 0.024, 1.0, depth, wainscotSideMat, x, 0.5, (frontZ + backZ) / 2);
    addBox(room, 0.055, 0.075, depth, trimMat, side * (halfW - 0.03), 1.02, (frontZ + backZ) / 2);
    addBox(room, 0.055, 0.17, depth, trimMat, side * (halfW - 0.03), 0.085, (frontZ + backZ) / 2);
  }

  // Remate superior de las paredes (cornisa fina).
  addBox(room, width + 0.08, 0.07, 0.1, trimMat, 0, height - 0.035, backZ + 0.04);
  for (const side of [-1, 1]) {
    addBox(room, 0.1, 0.07, depth + 0.04, trimMat, side * (halfW - 0.04), height - 0.035, (frontZ + backZ) / 2);
  }

  return room;
}

function makeLightAnchors() {
  const points = [];
  const pins = [-5.3, -2.65, 0, 2.65, 5.3];
  const pinY = 3.2;
  const sag = 0.24;
  for (let span = 0; span < pins.length - 1; span += 1) {
    const x0 = pins[span];
    const x1 = pins[span + 1];
    const steps = 6;
    for (let i = span === 0 ? 0 : 1; i <= steps; i += 1) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = pinY - sag * 4 * t * (1 - t);
      points.push(new THREE.Vector3(x, y, -4.26));
    }
  }
  return points;
}

function addBracket(group, from, to) {
  // Barra metálica sencilla entre dos puntos (para colgar plantas de la pared).
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, len, 6),
    mat(PALETTE.dark, { roughness: 0.55, metalness: 0.3 }),
  );
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  group.add(mesh);
}

/**
 * Crea toda la escena 3D de la oficina. Devuelve un controlador con
 * setAgents / setSelected / resetView / dispose.
 */
export function createOfficeScene({ container, onSelectAgent }) {
  if (!container) throw new Error('Falta el contenedor de la escena.');

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const deviceDpr = Math.min(window.devicePixelRatio || 1, 2);
  let currentDpr = deviceDpr;
  renderer.setPixelRatio(currentDpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.domElement.className = 'stage-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ead9c3');

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.7;
  controls.minPolarAngle = 0.58;
  controls.maxPolarAngle = 1.31;
  controls.minAzimuthAngle = -0.8;
  controls.maxAzimuthAngle = 0.8;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.target.set(0.05, 0.85, -1.05);

  /* --------------------------- Texturas --------------------------- */
  const textures = {
    floor: makeFloorTexture(),
    rug: makeRugTexture(),
    sky: makeSkyTexture(),
    art: makeArtTextures(),
    cork: makeCorkBoardTexture(),
    clock: makeClockTexture(),
    bossPlaque: makeBossPlaqueTexture(),
    laptop: makeLaptopScreenTexture(),
    sign: makeWindowSignTexture(),
    shadow: makeRadialShadowTexture(),
    glow: makeGlowTexture(),
    alert: makeAlertTexture(),
  };

  /* ---------------------------- Luces ----------------------------- */
  const hemi = new THREE.HemisphereLight(0xfff4e2, 0xb4835a, 1.18);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffdfae, 1.75);
  sun.position.set(3.4, 6.4, -1.6);
  sun.target.position.set(-0.4, 0.2, 0.6);
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0xd2e2ff, 0.46);
  fill.position.set(-4.8, 5.6, 7.6);
  fill.target.position.set(0, 0.7, -1.2);
  scene.add(fill, fill.target);

  const lampFill = new THREE.PointLight(0xffd08a, 14, 7, 2);
  lampFill.position.set(4.75, 1.7, 0.95);
  scene.add(lampFill);

  /* --------------------------- Habitación -------------------------- */
  buildShell(scene, textures.floor);

  // Ventana en la pared del fondo.
  const windowGroup = makeWindow(textures.sky);
  windowGroup.position.set(WINDOW.x, WINDOW.y, ROOM.backZ + 0.01);
  scene.add(windowGroup);

  // Guirnalda de luces cálidas.
  const stringLights = makeStringLights(makeLightAnchors(), { bulbCount: 17, glowTexture: textures.glow, bulge: 0 });
  stringLights.group.position.z = 0;
  scene.add(stringLights.group);
  const bulbBases = stringLights.bulbs.map((bulb) => bulb.material.emissiveIntensity);

  // Cuadros y decoración de pared.
  const hillsArt = makeFramedArt(textures.art.hills, 0.8, 1.0);
  hillsArt.position.set(-4.78, 2.1, ROOM.backZ + 0.04);
  scene.add(hillsArt);

  const quoteArt = makeFramedArt(textures.art.quote, 0.68, 0.86);
  quoteArt.position.set(-ROOM.halfW + 0.045, 2.2, 1.55);
  quoteArt.rotation.y = Math.PI / 2;
  scene.add(quoteArt);

  const archesArt = makeFramedArt(textures.art.arches, 0.76, 0.96);
  archesArt.position.set(ROOM.halfW - 0.045, 2.02, -1.12);
  archesArt.rotation.y = -Math.PI / 2;
  scene.add(archesArt);

  const tilesArt = makeFramedArt(textures.art.tiles, 0.82, 1.02);
  tilesArt.position.set(ROOM.halfW - 0.045, 2.08, 2.32);
  tilesArt.rotation.y = -Math.PI / 2;
  scene.add(tilesArt);

  const shelf = makeWallShelf();
  shelf.position.set(-3.35, 2.7, ROOM.backZ + 0.005);
  scene.add(shelf);

  const cork = makeCorkBoard(textures.cork, 1.28, 0.9);
  cork.position.set(4.02, 2.06, ROOM.backZ + 0.04);
  scene.add(cork);

  const clock = makeClock(textures.clock);
  clock.position.set(-ROOM.halfW + 0.05, 2.52, -2.72);
  clock.rotation.y = Math.PI / 2;
  scene.add(clock);

  // Puerta en la pared izquierda.
  const door = makeDoor(textures.sign);
  door.position.set(-ROOM.halfW + 0.02, 0, -0.95);
  door.rotation.y = Math.PI / 2;
  scene.add(door);

  // Estantería en la pared derecha.
  const bookshelf = makeBookshelf();
  bookshelf.position.set(ROOM.halfW - 0.2, 0, -3.02);
  bookshelf.rotation.y = -Math.PI / 2;
  scene.add(bookshelf);
  const shelfShadow = makeShadow(textures.shadow, 1.1, 2.3, 0.45);
  shelfShadow.position.set(ROOM.halfW - 0.36, 0.012, -3.02);
  shelfShadow.rotation.z = Math.PI / 2;
  scene.add(shelfShadow);

  // Plantas colgantes con soporte de pared.
  const hangingBack = makeHangingPlant({ potColor: PALETTE.potTerracotta });
  hangingBack.position.set(5.08, 3.02, -3.98);
  scene.add(hangingBack);
  const backBracket = new THREE.Group();
  addBracket(backBracket, new THREE.Vector3(5.08, 3.12, ROOM.backZ), new THREE.Vector3(5.08, 3.12, -4.0));
  backBracket.position.set(0, 0, 0);
  scene.add(backBracket);

  const hangingSide = makeHangingPlant({ potColor: PALETTE.potCream });
  hangingSide.position.set(5.24, 3.02, 0.55);
  scene.add(hangingSide);
  const sideBracket = new THREE.Group();
  addBracket(sideBracket, new THREE.Vector3(ROOM.halfW, 3.12, 0.55), new THREE.Vector3(5.26, 3.12, 0.55));
  scene.add(sideBracket);

  // Plantas de suelo.
  const plantBackLeft = makeTallPlant({ potColor: PALETTE.potCream, variant: 0, scale: 1.0 });
  plantBackLeft.position.set(-5.02, 0, -3.9);
  plantBackLeft.rotation.y = 0.6;
  scene.add(plantBackLeft);

  const plantBackMid = makeBushPlant({ potColor: PALETTE.potTeal, scale: 0.92 });
  plantBackMid.position.set(1.7, 0, -3.94);
  scene.add(plantBackMid);

  const plantLeftMid = makeSnakePlant({ potColor: PALETTE.potTeal, scale: 1.05 });
  plantLeftMid.position.set(-5.08, 0, 0.2);
  scene.add(plantLeftMid);

  const plantLeftFront = makeTallPlant({ potColor: PALETTE.potOchre, variant: 1, scale: 0.92 });
  plantLeftFront.position.set(-5.0, 0, 3.82);
  plantLeftFront.rotation.y = -0.5;
  scene.add(plantLeftFront);

  const plantRightFront = makeTallPlant({ potColor: PALETTE.potTerracotta, variant: 1, scale: 0.82 });
  plantRightFront.position.set(4.98, 0, 3.93);
  plantRightFront.rotation.y = 2.2;
  scene.add(plantRightFront);

  for (const [x, z, w, d] of [
    [-5.02, -3.9, 1.1, 1.1],
    [1.7, -3.94, 0.8, 0.8],
    [-5.08, 0.2, 0.8, 0.8],
    [-5.0, 3.82, 1.15, 1.15],
    [4.98, 3.93, 1.1, 1.1],
  ]) {
    const sh = makeShadow(textures.shadow, w, d, 0.5);
    sh.position.set(x, 0.012, z);
    scene.add(sh);
  }

  // Zona de descanso: sofá, mesita, lámpara de pie.
  const sofa = makeSofa();
  sofa.position.set(4.84, 0, 2.32);
  sofa.rotation.y = -Math.PI / 2;
  scene.add(sofa);
  const sofaShadow = makeShadow(textures.shadow, 2.7, 1.5, 0.5);
  sofaShadow.position.set(4.8, 0.012, 2.32);
  sofaShadow.rotation.z = 0;
  scene.add(sofaShadow);

  const coffeeTable = makeCoffeeTable();
  coffeeTable.position.set(3.5, 0, 2.16);
  scene.add(coffeeTable);
  const tableShadow = makeShadow(textures.shadow, 1.6, 1.6, 0.48);
  tableShadow.position.set(3.5, 0.012, 2.16);
  scene.add(tableShadow);

  const floorLamp = makeFloorLamp();
  floorLamp.position.set(4.92, 0, 0.72);
  scene.add(floorLamp);
  const lampShadow = makeShadow(textures.shadow, 0.75, 0.75, 0.45);
  lampShadow.position.set(4.92, 0.012, 0.72);
  scene.add(lampShadow);

  // Alfombra, gato y alfombra de entrada.
  const rug = makeRug(textures.rug, 6.0, 4.05);
  rug.position.set(0.45, 0.018, 0.42);
  scene.add(rug);

  const cat = makeSleepingCat();
  cat.position.set(0.55, 0.05, 1.18);
  cat.rotation.y = -0.65;
  cat.scale.setScalar(1.08);
  scene.add(cat);
  const catShadow = makeShadow(textures.shadow, 1.05, 0.85, 0.42);
  catShadow.position.set(0.57, 0.03, 1.16);
  scene.add(catShadow);

  /* ----------------------- Puestos de agentes ---------------------- */
  const stations = [];
  const hitMeshes = [];
  AGENTS.forEach((agent, index) => {
    const layout = STATION_LAYOUTS[agent.id];
    const meta = {
      ...agent,
      ...AGENT_LOOKS[agent.id],
      index,
      nameplateTexture: makeNameplateTexture(agent, agent.role),
    };
    const station = createAgentStation({
      meta,
      layout,
      shadowTexture: textures.shadow,
      glowTexture: textures.glow,
      alertTexture: textures.alert,
    });
    station.group.position.set(layout.position[0], layout.position[1], layout.position[2]);
    station.group.rotation.y = layout.rotation;
    scene.add(station.group);
    stations.push({ id: agent.id, ...station });
    hitMeshes.push(station.hitMesh);
  });

  /* ------------------------- Escritorio jefe ----------------------- */
  const boss = createBossDesk({ textures, shadowTexture: textures.shadow, glowTexture: textures.glow });
  boss.group.position.set(-3.02, 0, 2.58);
  boss.group.rotation.y = 0.24;
  scene.add(boss.group);

  // Plantita extra junto al escritorio del jefe.
  const bossSidePlant = makeDeskPlant({ style: 'cactus', potColor: PALETTE.potCream, scale: 1.3 });
  bossSidePlant.position.set(-1.74, 0.0, 2.86);
  scene.add(bossSidePlant);
  const bossSideShadow = makeShadow(textures.shadow, 0.45, 0.45, 0.4);
  bossSideShadow.position.set(-1.74, 0.012, 2.86);
  scene.add(bossSideShadow);

  /* -------------------- Cámara: vista y ajuste --------------------- */
  const baseTarget = new THREE.Vector3(0.05, 0.85, -1.05);
  const baseAzimuth = 0.045;
  const basePolar = 1.02;
  const baseDir = new THREE.Vector3(
    Math.sin(basePolar) * Math.sin(baseAzimuth),
    Math.cos(basePolar),
    Math.sin(basePolar) * Math.cos(baseAzimuth),
  ).normalize();

  let fitDistance = 14;
  let userInteracted = false;
  let resetAnimation = null;

  function computeFit(width, height) {
    const aspect = Math.max(0.5, width / Math.max(1, height));
    const fov = THREE.MathUtils.clamp(41 + (1.35 - aspect) * 9, 41, 48);
    const vTan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const distH = 6.3 / (vTan * aspect);
    const distV = 4.35 / vTan;
    return { fov, aspect, distance: Math.max(distH, distV) };
  }

  function defaultPosition(distance, out = new THREE.Vector3()) {
    return out.copy(baseTarget).addScaledVector(baseDir, distance);
  }

  function applyLimits(distance) {
    controls.minDistance = distance * 0.62;
    controls.maxDistance = distance * 1.42;
  }

  function resetView(instant = false) {
    userInteracted = false;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const fit = computeFit(width, height);
    camera.fov = fit.fov;
    camera.aspect = fit.aspect;
    camera.updateProjectionMatrix();
    const targetPos = defaultPosition(fit.distance);
    if (instant) {
      camera.position.copy(targetPos);
      controls.target.copy(baseTarget);
      controls.update();
      resetAnimation = null;
      return;
    }
    resetAnimation = {
      startedAt: performance.now(),
      duration: 520,
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPos: targetPos,
      toTarget: baseTarget.clone(),
    };
  }

  function handleResize() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    const previousFit = fitDistance;
    const fit = computeFit(width, height);
    fitDistance = fit.distance;
    camera.fov = fit.fov;
    camera.aspect = fit.aspect;
    camera.updateProjectionMatrix();
    applyLimits(fitDistance);

    if (!userInteracted && !resetAnimation) {
      defaultPosition(fitDistance, camera.position);
      controls.target.copy(baseTarget);
    } else {
      // Conserva la orientación elegida por el usuario y reescala la distancia.
      const offset = camera.position.clone().sub(controls.target);
      const ratio = fitDistance / Math.max(0.001, previousFit);
      offset.multiplyScalar(ratio);
      camera.position.copy(controls.target).add(offset);
    }
    controls.update();
  }

  controls.addEventListener('start', () => {
    userInteracted = true;
    resetAnimation = null;
  });

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  handleResize();
  resetView(true);

  /* ----------------------- Interacción táctil ---------------------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downInfo = null;
  let hoverRaf = 0;

  function pickAgent(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    return hits.length > 0 ? hits[0].object.userData.agentId || null : null;
  }

  function onPointerDown(event) {
    if (!event.isPrimary) {
      downInfo = null;
      return;
    }
    downInfo = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now(), button: event.button };
  }

  function onPointerUp(event) {
    if (!downInfo || event.isPrimary === false || downInfo.id !== event.pointerId) return;
    const info = downInfo;
    downInfo = null;
    if (info.button !== undefined && info.button !== 0) return;
    const dx = event.clientX - info.x;
    const dy = event.clientY - info.y;
    const moved = Math.hypot(dx, dy);
    const elapsed = performance.now() - info.at;
    if (moved > 9 || elapsed > 650) return;
    const agentId = pickAgent(event.clientX, event.clientY);
    if (agentId) onSelectAgent?.(agentId);
  }

  function onPointerCancel() {
    downInfo = null;
  }

  function onPointerMove(event) {
    if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
    const { clientX, clientY } = event;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      const hit = pickAgent(clientX, clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    });
  }

  renderer.domElement.style.cursor = 'grab';
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerCancel);
  renderer.domElement.addEventListener('pointerleave', onPointerCancel);
  renderer.domElement.addEventListener('pointermove', onPointerMove);

  // Si el contexto WebGL se pierde, se evita que el navegador lo destruya.
  function onContextLost(event) {
    event.preventDefault();
  }
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  /* ------------------------- Bucle de render ----------------------- */
  let agentsState = {};
  let selectedId = null;
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let frameCount = 0;
  let slowFrames = 0;
  let qualityStage = 0;
  let visible = true;
  // Escalones de resolución descendentes: nunca se renderiza por encima del DPR real.
  const qualitySteps = [deviceDpr, Math.min(deviceDpr, 1.5), Math.min(deviceDpr, 1.15), Math.min(deviceDpr, 0.95), Math.min(deviceDpr, 0.8)]
    .filter((value, index, list) => index === 0 || value < list[index - 1]);

  function renderFrame(now) {
    rafId = requestAnimationFrame(renderFrame);
    if (!visible) {
      lastTime = now;
      return;
    }
    const dtRaw = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
    elapsed += dt;

    if (resetAnimation) {
      const t = Math.min(1, (now - resetAnimation.startedAt) / resetAnimation.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(resetAnimation.fromPos, resetAnimation.toPos, eased);
      controls.target.lerpVectors(resetAnimation.fromTarget, resetAnimation.toTarget, eased);
      if (t >= 1) resetAnimation = null;
    }
    controls.update();

    for (const station of stations) {
      const agent = agentsState?.[station.id];
      station.update(agent, selectedId === station.id, elapsed, dt);
    }

    // Parpadeo cálido de la guirnalda.
    for (let i = 0; i < stringLights.bulbs.length; i += 1) {
      const bulb = stringLights.bulbs[i];
      const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 1.7 + i * 1.1);
      bulb.material.emissiveIntensity = bulbBases[i] * (0.8 + twinkle * 0.45);
    }
    // Respiración del gato y brillo de la lámpara del jefe.
    cat.scale.set(1.08, 1.08 * (1 + Math.sin(elapsed * 1.7) * 0.028), 1.08);
    boss.lampGlow.material.opacity = 0.42 + Math.sin(elapsed * 2.3) * 0.06;
    lampFill.intensity = 13 + Math.sin(elapsed * 2.1) * 1.6;

    renderer.render(scene, camera);

    // Calidad adaptativa: si la GPU va justa, baja la resolución de render.
    frameCount += 1;
    if (frameCount > 40 && qualityStage < qualitySteps.length - 1) {
      if (dtRaw > 0.037) slowFrames += 1;
      if (frameCount % 60 === 0) {
        if (slowFrames > 38) {
          qualityStage += 1;
          currentDpr = qualitySteps[qualityStage];
          renderer.setPixelRatio(currentDpr);
          handleResize();
          slowFrames = 0;
        } else {
          slowFrames = 0;
        }
      }
    }
  }

  function onVisibility() {
    visible = !document.hidden;
    lastTime = performance.now();
  }
  document.addEventListener('visibilitychange', onVisibility);

  let fontsCancelled = false;
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (fontsCancelled) return;
      for (const station of stations) station.invalidate();
    });
  }

  rafId = requestAnimationFrame(renderFrame);

  /* ---------------------------- API ------------------------------- */
  return {
    setAgents(agents) {
      agentsState = agents || {};
    },
    setSelected(agentId) {
      selectedId = agentId || null;
    },
    resetView() {
      resetView(false);
    },
    getCameraInfo() {
      return { position: camera.position.toArray(), target: controls.target.toArray(), fitDistance, dpr: currentDpr };
    },
    // Posición en pantalla de la etiqueta de un agente (útil para pruebas táctiles).
    getAgentScreenPoint(agentId) {
      const station = stations.find((item) => item.id === agentId);
      if (!station) return null;
      const point = new THREE.Vector3();
      station.label.getWorldPosition(point);
      point.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    },
    // Posición en pantalla de la señal de alerta sobre un agente (si está visible).
    getAgentAlertPoint(agentId) {
      const station = stations.find((item) => item.id === agentId);
      if (!station?.alertSprite?.visible) return null;
      const point = new THREE.Vector3();
      station.alertSprite.getWorldPosition(point);
      point.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
      };
    },
    dispose() {
      fontsCancelled = true;
      cancelAnimationFrame(rafId);
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('pointerleave', onPointerCancel);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      scene.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
        for (const material of materials) material.dispose();
      });
      const disposeTexture = (texture) => {
        if (texture?.isTexture) texture.dispose();
      };
      for (const value of Object.values(textures)) {
        if (value?.isTexture) value.dispose();
        else if (value && typeof value === 'object') Object.values(value).forEach(disposeTexture);
      }
      for (const station of stations) {
        station.screenPainter.texture.dispose();
        station.labelPainter.texture.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    },
  };
}
