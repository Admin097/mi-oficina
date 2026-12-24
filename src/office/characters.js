import * as THREE from 'three';
import { PALETTE, addBox, addCyl, addPlane, addSphere, addTorus, mat } from './palette.js';
import { LabelPainter, ScreenPainter, UI_FONT } from './textures.js';
import { makeDeskPlant } from './plants.js';
import { makeShadow } from './props.js';
import { STATUS_COLORS } from '../../shared/office-config.js';

function limb(parent, start, end, rStart, rEnd, material, radial = 8) {
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length();
  const geometry = new THREE.CylinderGeometry(rEnd, rStart, length, radial, 1);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(start).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(mesh);
  return mesh;
}

/**
 * Cabello low-poly por personaje. Se construye dentro del grupo de la cabeza
 * (origen en el centro de la cabeza).
 */
function buildHair(agentId) {
  const group = new THREE.Group();
  const specs = {
    programador: { color: PALETTE.hairBrown, style: 'short' },
    revisor: { color: PALETTE.hairBlack, style: 'curly' },
    tester: { color: PALETTE.hairAuburn, style: 'bob' },
  };
  const { color, style } = specs[agentId] || specs.programador;
  const hair = mat(color, { roughness: 0.94, flatShading: true });
  const hairLight = mat(
    style === 'short' ? '#6a4630' : style === 'curly' ? '#332c31' : '#b8653b',
    { roughness: 0.94, flatShading: true },
  );

  if (style === 'short') {
    // Nuca y laterales.
    addSphere(group, 0.3, hair, 0, 0.02, -0.06, { segW: 14, segH: 10, sx: 0.99, sy: 0.98, sz: 0.9 });
    // Parte superior con flequillo hacia delante.
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.318, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
    cap.position.set(0, 0.04, 0.0);
    cap.rotation.x = 0.16;
    group.add(cap);
    // Flequillo peinado hacia un lado.
    addSphere(group, 0.13, hairLight, -0.1, 0.14, 0.2, { segW: 10, segH: 7, sx: 1.25, sy: 0.72, sz: 0.7, rz: 0.25 });
    addSphere(group, 0.11, hair, 0.12, 0.16, 0.19, { segW: 10, segH: 7, sx: 1.15, sy: 0.7, sz: 0.7, rz: -0.2 });
    addSphere(group, 0.09, hair, 0.25, 0.04, 0.08, { segW: 9, segH: 6, sx: 0.6, sy: 1.15, sz: 0.95 });
    addSphere(group, 0.09, hair, -0.25, 0.04, 0.08, { segW: 9, segH: 6, sx: 0.6, sy: 1.15, sz: 0.95 });
  } else if (style === 'curly') {
    addSphere(group, 0.305, hair, 0, 0.03, -0.05, { segW: 14, segH: 10, sx: 1.02, sy: 1.0, sz: 0.94 });
    // Rizos alrededor de la parte superior y laterales.
    const curls = [
      [0, 0.2, 0.11, 0.16],
      [-0.18, 0.17, 0.12, 0.14],
      [0.18, 0.17, 0.12, 0.14],
      [-0.27, 0.02, 0.02, 0.13],
      [0.27, 0.02, 0.02, 0.13],
      [-0.14, 0.13, -0.18, 0.15],
      [0.14, 0.13, -0.18, 0.15],
      [0, 0.14, -0.22, 0.16],
      [-0.11, 0.215, -0.02, 0.115],
      [0.1, 0.225, -0.03, 0.12],
    ];
    curls.forEach(([x, y, z, r], index) => {
      addSphere(group, r, index % 3 === 0 ? hairLight : hair, x, y, z, { segW: 10, segH: 7 });
    });
    // Moño alto.
    addSphere(group, 0.15, hair, 0.02, 0.36, -0.14, { segW: 12, segH: 8 });
    addTorus(group, 0.085, 0.035, mat(PALETTE.mustard, { roughness: 0.85, flatShading: true }), 0.015, 0.29, -0.11, {
      rx: 0.5,
    });
  } else {
    // Melena a la altura de la mandíbula.
    addSphere(group, 0.31, hair, 0, 0.02, -0.06, { segW: 14, segH: 10, sx: 1.04, sy: 1.02, sz: 0.95 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.325, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    cap.position.set(0, 0.045, 0.0);
    cap.rotation.x = 0.13;
    group.add(cap);
    // Laterales tipo bob.
    for (const side of [-1, 1]) {
      addSphere(group, 0.17, hair, side * 0.255, -0.1, 0.0, { segW: 11, segH: 8, sx: 0.62, sy: 1.55, sz: 0.95 });
      addSphere(group, 0.135, hairLight, side * 0.27, -0.26, 0.05, { segW: 10, segH: 7, sx: 0.62, sy: 1.1, sz: 0.85 });
      addSphere(group, 0.14, hair, side * 0.2, -0.2, -0.15, { segW: 10, segH: 7, sx: 0.8, sy: 1.25, sz: 0.8 });
    }
    // Flequillo ladeado.
    addSphere(group, 0.14, hairLight, -0.1, 0.14, 0.19, { segW: 10, segH: 7, sx: 1.3, sy: 0.75, sz: 0.7, rz: 0.28 });
    addSphere(group, 0.12, hair, 0.13, 0.15, 0.18, { segW: 10, segH: 7, sx: 1.1, sy: 0.78, sz: 0.7, rz: -0.25 });
    // Pinza dorada.
    addBox(group, 0.05, 0.14, 0.03, mat(PALETTE.mustard, { roughness: 0.7, flatShading: true }), 0.25, 0.1, 0.14, {
      rz: 0.45,
      ry: 0.4,
    });
  }
  return group;
}

function buildHead(meta) {
  const head = new THREE.Group();
  const skin = mat(meta.skin, { roughness: 0.88, flatShading: true });
  const face = new THREE.Group();
  head.add(face);

  // Cráneo.
  addSphere(face, 0.29, skin, 0, 0, 0, { segW: 16, segH: 12, sx: 0.96, sy: 1.0, sz: 0.94 });
  // Orejas.
  for (const side of [-1, 1]) {
    addSphere(face, 0.065, skin, side * 0.275, -0.01, 0.01, { segW: 8, segH: 6, sx: 0.55, sy: 1.05, sz: 0.8 });
  }
  // Ojos.
  const eyeMat = mat('#2b221d', { roughness: 0.5 });
  const glintMat = mat('#ffffff', { roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.25 });
  for (const side of [-1, 1]) {
    addSphere(face, 0.036, eyeMat, side * 0.1, 0.028, 0.252, { segW: 10, segH: 8, sx: 1, sy: 1.18, sz: 0.5 });
    addSphere(face, 0.012, glintMat, side * 0.112, 0.048, 0.271, { segW: 6, segH: 5 });
  }
  // Cejas.
  const browMat = mat(meta.hairColor, { roughness: 0.95 });
  for (const side of [-1, 1]) {
    addBox(face, 0.075, 0.02, 0.03, browMat, side * 0.1, 0.1, 0.255, { rz: side * -0.08 });
  }
  // Nariz.
  addSphere(face, 0.036, mat(meta.skinShade, { roughness: 0.88, flatShading: true }), 0, -0.02, 0.285, {
    segW: 8,
    segH: 6,
    sx: 0.95,
    sy: 0.95,
    sz: 1,
  });
  // Boca sonriente.
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.014, 6, 10, Math.PI * 0.82),
    mat('#7a3b32', { roughness: 0.8 }),
  );
  mouth.position.set(0, -0.082, 0.263);
  mouth.rotation.z = Math.PI * 1.09;
  face.add(mouth);
  // Mejillas suaves.
  const cheekMat = mat(meta.cheek, { roughness: 0.95, transparent: true, opacity: 0.55 });
  for (const side of [-1, 1]) {
    addSphere(face, 0.05, cheekMat, side * 0.17, -0.045, 0.225, { segW: 8, segH: 6, sx: 1, sy: 0.7, sz: 0.35 });
  }
  // Gafas para el Revisor.
  if (meta.glasses) {
    const frame = mat('#2a2522', { metalness: 0.35, roughness: 0.4, flatShading: true });
    for (const side of [-1, 1]) {
      addTorus(face, 0.082, 0.015, frame, side * 0.1, 0.028, 0.272, { radialSeg: 6, tubularSeg: 16 });
      addBox(face, 0.02, 0.02, 0.2, frame, side * 0.19, 0.035, 0.17);
    }
    addBox(face, 0.06, 0.016, 0.02, frame, 0, 0.032, 0.275);
  }

  head.add(buildHair(meta.id));
  return head;
}

function buildPerson(meta) {
  const person = new THREE.Group();
  const shirt = mat(meta.color, { roughness: 0.9, flatShading: true });
  const shirtDark = mat(meta.dark, { roughness: 0.9, flatShading: true });
  const pants = mat('#3b4255', { roughness: 0.92, flatShading: true });
  const skin = mat(meta.skin, { roughness: 0.88, flatShading: true });
  const shoe = mat('#3a2b24', { roughness: 0.9, flatShading: true });

  // Torso.
  const torso = addSphere(person, 0.31, shirt, 0, 0.86, 0, { segW: 14, segH: 10, sx: 0.94, sy: 1.06, sz: 0.72 });
  // Cuello.
  addCyl(person, 0.075, 0.085, 0.14, 10, skin, 0, 1.16, 0.02);
  // Camiseta: espalda y hombros con sombra de costura.
  addBox(person, 0.1, 0.05, 0.02, mat(PALETTE.cream, { roughness: 0.9 }), 0, 1.1, 0.205);
  // Botones.
  for (const y of [0.96, 0.86]) {
    addSphere(person, 0.017, mat(PALETTE.cream, { roughness: 0.8 }), 0, y, 0.225, { segW: 7, segH: 5 });
  }
  // Tarjeta de empleado en el pecho.
  const badge = new THREE.Group();
  addBox(badge, 0.095, 0.12, 0.018, mat(PALETTE.cream, { roughness: 0.85 }), 0, 0, 0);
  addBox(badge, 0.095, 0.035, 0.02, mat(meta.color, { roughness: 0.85 }), 0, 0.042, 0.002);
  addBox(badge, 0.06, 0.012, 0.02, mat('#8b7c6b', { roughness: 0.9 }), -0.008, -0.02, 0.002);
  addBox(badge, 0.045, 0.012, 0.02, mat('#b9aa96', { roughness: 0.9 }), -0.015, -0.042, 0.002);
  badge.position.set(0.155, 0.975, 0.2);
  badge.rotation.y = 0.42;
  badge.rotation.x = -0.12;
  person.add(badge);

  // Piernas sentadas (muslos).
  for (const side of [-1, 1]) {
    limb(person, new THREE.Vector3(side * 0.15, 0.6, 0.02), new THREE.Vector3(side * 0.17, 0.55, 0.4), 0.125, 0.105, pants);
    limb(person, new THREE.Vector3(side * 0.17, 0.55, 0.4), new THREE.Vector3(side * 0.17, 0.1, 0.46), 0.1, 0.08, pants);
    addBox(person, 0.17, 0.1, 0.28, shoe, side * 0.17, 0.055, 0.5);
  }

  // Brazos: hombro -> codo (estático) y antebrazo + mano (pivot para teclear).
  const elbows = [];
  const handPositions = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * 0.29, 1.03, 0.02);
    const elbowPos = new THREE.Vector3(side * 0.36, 0.87, 0.17);
    const handPos = new THREE.Vector3(side * 0.2, 0.885, 0.43);
    addSphere(person, 0.125, shirt, shoulder.x, shoulder.y, shoulder.z, { segW: 10, segH: 8 });
    limb(person, shoulder, elbowPos, 0.1, 0.085, shirt);
    addSphere(person, 0.088, shirtDark, elbowPos.x, elbowPos.y, elbowPos.z, { segW: 9, segH: 7 });
    const pivot = new THREE.Group();
    pivot.position.copy(elbowPos);
    person.add(pivot);
    const localHand = new THREE.Vector3().subVectors(handPos, elbowPos);
    limb(pivot, new THREE.Vector3(0, 0, 0), localHand.clone().multiplyScalar(0.86), 0.085, 0.068, shirt);
    // Puño de la manga.
    addSphere(pivot, 0.072, shirtDark, localHand.x * 0.86, localHand.y * 0.86, localHand.z * 0.86, {
      segW: 8,
      segH: 6,
      sx: 1,
      sy: 1,
      sz: 0.75,
    });
    // Mano.
    addSphere(pivot, 0.08, skin, localHand.x, localHand.y, localHand.z, { segW: 10, segH: 8, sx: 1, sy: 0.82, sz: 1.05 });
    elbows.push(pivot);
    handPositions.push(handPos);
  }

  // Cabeza.
  const head = buildHead(meta);
  head.position.set(0, 1.44, 0.04);
  person.add(head);

  person.userData = { torso, head, elbows, handPositions };
  return person;
}

function buildChair(metalColor = '#3f4350') {
  const chair = new THREE.Group();
  const fabric = mat(metalColor, { roughness: 0.94, flatShading: true });
  const fabricLight = mat('#4d5362', { roughness: 0.94, flatShading: true });
  const wood = mat(PALETTE.woodDark, { roughness: 0.85, flatShading: true });
  for (const x of [-0.24, 0.24]) {
    for (const z of [-0.24, 0.24]) {
      addCyl(chair, 0.03, 0.038, 0.46, 7, wood, x, 0.23, z + 0.05);
    }
  }
  addBox(chair, 0.62, 0.1, 0.58, fabric, 0, 0.5, 0.05);
  addBox(chair, 0.56, 0.045, 0.52, fabricLight, 0, 0.565, 0.05);
  addBox(chair, 0.07, 0.56, 0.07, wood, -0.22, 0.8, -0.27, { rx: -0.1 });
  addBox(chair, 0.07, 0.56, 0.07, wood, 0.22, 0.8, -0.27, { rx: -0.1 });
  addBox(chair, 0.6, 0.5, 0.1, fabric, 0, 0.92, -0.3, { rx: -0.1 });
  addBox(chair, 0.5, 0.08, 0.11, fabricLight, 0, 1.14, -0.33, { rx: -0.1 });
  return chair;
}

function buildDesk(meta, layout) {
  const desk = new THREE.Group();
  const topMat = mat(PALETTE.woodTop, { roughness: 0.78, flatShading: true });
  const woodMid = mat(PALETTE.woodMid, { roughness: 0.84, flatShading: true });
  const drawerMat = mat(PALETTE.drawer, { roughness: 0.84, flatShading: true });
  const brass = mat(PALETTE.brass, { metalness: 0.45, roughness: 0.4 });

  // Tablero.
  addBox(desk, 1.8, 0.07, 0.74, topMat, 0, 0.76, 0);
  // Canto frontal más claro.
  addBox(desk, 1.8, 0.03, 0.02, mat(PALETTE.woodLight, { roughness: 0.8 }), 0, 0.755, 0.372);
  // Pata izquierda en panel.
  addBox(desk, 0.065, 0.73, 0.62, woodMid, -0.84, 0.36, 0);
  addBox(desk, 0.85, 0.035, 0.56, woodMid, -0.43, 0.045, 0);
  // Panel frontal (modesty) con franja del color del agente.
  addBox(desk, 1.28, 0.4, 0.035, drawerMat, -0.18, 0.46, 0.3);
  addBox(desk, 1.28, 0.045, 0.045, mat(meta.color, { roughness: 0.85, flatShading: true }), -0.18, 0.645, 0.305);
  // Cajonera derecha.
  addBox(desk, 0.46, 0.66, 0.6, drawerMat, 0.64, 0.39, 0.0);
  for (let i = 0; i < 3; i += 1) {
    const y = 0.58 - i * 0.2;
    addBox(desk, 0.4, 0.17, 0.025, mat(PALETTE.woodLight, { roughness: 0.8 }), 0.64, y, 0.305);
    addSphere(desk, 0.025, brass, 0.64, y, 0.328, { segW: 9, segH: 7 });
  }

  // Tapete de escritorio.
  const deskMat = addPlane(
    desk,
    0.86,
    0.4,
    mat(meta.soft, { roughness: 0.96 }),
    layout.agentX - 0.02,
    0.7975,
    0.12,
    { rx: -Math.PI / 2 },
  );
  deskMat.renderOrder = 2;

  // Teclado y ratón.
  addBox(desk, 0.48, 0.026, 0.16, mat(PALETTE.darkSoft, { roughness: 0.7, flatShading: true }), layout.agentX, 0.812, 0.14, {
    ry: 0.03,
  });
  addBox(desk, 0.42, 0.01, 0.022, mat('#5b6070', { roughness: 0.7 }), layout.agentX, 0.828, 0.11, { ry: 0.03 });
  addBox(desk, 0.42, 0.01, 0.022, mat('#5b6070', { roughness: 0.7 }), layout.agentX, 0.828, 0.16, { ry: 0.03 });
  addSphere(desk, 0.058, mat(PALETTE.darkSoft, { roughness: 0.7, flatShading: true }), layout.agentX + 0.36, 0.828, 0.14, {
    segW: 10,
    segH: 7,
    sx: 0.8,
    sy: 0.42,
    sz: 1.25,
  });

  // Cuaderno y lápiz (lado contrario al monitor).
  const noteSide = -layout.monitorSide;
  const notebook = new THREE.Group();
  addBox(notebook, 0.25, 0.022, 0.33, mat(PALETTE.cream, { roughness: 0.9 }), 0, 0, 0);
  addBox(notebook, 0.25, 0.008, 0.33, mat(meta.color, { roughness: 0.86 }), 0, 0.014, 0);
  addBox(notebook, 0.1, 0.006, 0.14, mat(PALETTE.trim, { roughness: 0.9 }), -0.04, 0.02, 0.02);
  addCyl(notebook, 0.011, 0.011, 0.24, 6, mat(PALETTE.mustard, { roughness: 0.7 }), 0.06, 0.028, -0.02, {
    rz: Math.PI / 2,
    ry: 0.35,
  });
  notebook.position.set(layout.agentX + noteSide * 0.42, 0.812, 0.05);
  notebook.rotation.y = noteSide * -0.25;
  desk.add(notebook);

  // Taza.
  const mug = new THREE.Group();
  const mugColor = meta.id === 'tester' ? '#efe3d0' : meta.color;
  addCyl(mug, 0.052, 0.044, 0.095, 12, mat(mugColor, { roughness: 0.6, flatShading: true }), 0, 0.048, 0);
  addCyl(mug, 0.04, 0.04, 0.006, 12, mat('#5c3a26', { roughness: 0.8 }), 0, 0.097, 0);
  addTorus(mug, 0.032, 0.011, mat(mugColor, { roughness: 0.6, flatShading: true }), 0.058, 0.05, 0);
  mug.position.set(layout.agentX + noteSide * 0.62, 0.7975, 0.24);
  mug.rotation.y = noteSide * 0.5;
  desk.add(mug);

  // Planta pequeña.
  const plantStyles = { programador: 'cactus', revisor: 'leafy', tester: 'succulent' };
  const deskPlant = makeDeskPlant({
    style: plantStyles[meta.id] || 'leafy',
    potColor: meta.id === 'revisor' ? PALETTE.potCream : meta.id === 'tester' ? PALETTE.potTeal : PALETTE.potOchre,
    scale: 0.78,
  });
  deskPlant.position.set(layout.monitorSide * 0.2, 0.7975, 0.22);
  desk.add(deskPlant);

  // Nameplate (tarjeta en tienda) mirando al jefe.
  const plate = new THREE.Group();
  addBox(plate, 0.54, 0.14, 0.022, mat(PALETTE.cream, { roughness: 0.85, flatShading: true }), 0, 0, -0.006);
  addBox(plate, 0.54, 0.018, 0.02, mat(meta.color, { roughness: 0.85 }), 0, -0.075, -0.006);
  const plateFace = addPlane(plate, 0.52, 0.13, new THREE.MeshStandardMaterial({ map: meta.nameplateTexture, roughness: 0.88 }), 0, 0, 0.007);
  plateFace.renderOrder = 2;
  plate.position.set(layout.agentX + 0.0, 0.845, 0.3);
  plate.rotation.x = -0.34;
  desk.add(plate);

  // Monitor con pantalla animada.
  const monitor = new THREE.Group();
  const bezel = mat(PALETTE.screenBezel, { roughness: 0.6, flatShading: true });
  addBox(monitor, 0.3, 0.028, 0.2, bezel, 0, 0.014, 0);
  addBox(monitor, 0.06, 0.17, 0.05, bezel, 0, 0.1, -0.025);
  addBox(monitor, 0.74, 0.47, 0.045, bezel, 0, 0.41, 0);
  addBox(monitor, 0.3, 0.26, 0.035, mat('#1c1e25', { roughness: 0.7 }), 0, 0.42, -0.036);
  const screen = addPlane(
    monitor,
    0.69,
    0.42,
    new THREE.MeshBasicMaterial({ map: meta.screenTexture, toneMapped: false }),
    0,
    0.41,
    0.0245,
  );
  screen.renderOrder = 3;
  // Notita adhesiva en el marco.
  addBox(monitor, 0.075, 0.075, 0.008, mat(PALETTE.mustard, { roughness: 0.9 }), -0.3, 0.2, 0.028, { rz: 0.12 });
  addBox(monitor, 0.038, 0.038, 0.009, mat('#ffe08a', { roughness: 0.9 }), 0.31, 0.24, 0.028, { rz: -0.1 });
  monitor.position.set(layout.monitorX, 0.7975, -0.08);
  monitor.rotation.y = layout.monitorAngle;
  desk.add(monitor);

  // Lucecita de estado en el borde del escritorio.
  const statusLightMat = new THREE.MeshStandardMaterial({
    color: STATUS_COLORS.libre,
    emissive: STATUS_COLORS.libre,
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });
  const statusLight = addBox(desk, 0.085, 0.085, 0.085, statusLightMat, layout.monitorSide * 0.62, 0.837, 0.31, {
    ry: Math.PI / 4,
  });
  addBox(desk, 0.13, 0.03, 0.13, mat(PALETTE.darkSoft, { roughness: 0.6 }), layout.monitorSide * 0.62, 0.81, 0.31, {
    ry: Math.PI / 4,
  });

  return { desk, screen, statusLight, statusLightMat };
}

/**
 * Puesto de trabajo completo de un agente: escritorio, monitor, silla,
 * personaje, etiqueta flotante, anillo de estado y sombra.
 */
export function createAgentStation({ meta, layout, shadowTexture, glowTexture, alertTexture }) {
  const group = new THREE.Group();
  const screenPainter = new ScreenPainter(meta.color);
  const labelPainter = new LabelPainter();

  const builtMeta = {
    ...meta,
    skin: meta.skinColor,
    skinShade: meta.skinShade,
    cheek: meta.cheek,
    hairColor: meta.hair,
    glasses: Boolean(meta.glasses),
    screenTexture: screenPainter.texture,
    nameplateTexture: meta.nameplateTexture,
  };

  const { desk, screen, statusLightMat } = buildDesk(builtMeta, layout);
  group.add(desk);

  // Silla y personaje.
  const chair = buildChair(meta.id === 'revisor' ? '#4a3f58' : meta.id === 'tester' ? '#55453d' : '#3f4658');
  chair.position.set(layout.agentX, 0, -0.62);
  group.add(chair);

  const person = buildPerson(builtMeta);
  person.position.set(layout.agentX, 0, -0.62);
  group.add(person);

  // Sombra bajo el escritorio.
  const shadow = makeShadow(shadowTexture, 2.6, 1.9, 0.5);
  shadow.position.set(0, 0.012, -0.25);
  group.add(shadow);

  // Anillo de estado en el suelo.
  const ringMat = new THREE.MeshBasicMaterial({
    color: STATUS_COLORS.libre,
    transparent: true,
    opacity: 0.8,
    toneMapped: false,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.028, 6, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(layout.agentX, 0.03, -0.62);
  ring.renderOrder = 4;
  group.add(ring);

  // Halo de selección.
  const haloMat = new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: meta.color,
    transparent: true,
    opacity: 0.6,
    toneMapped: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(layout.agentX, 0.035, -0.62);
  halo.renderOrder = 3;
  halo.visible = false;
  group.add(halo);

  // Etiqueta flotante.
  const labelMaterial = new THREE.SpriteMaterial({
    map: labelPainter.texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const label = new THREE.Sprite(labelMaterial);
  label.position.set(layout.agentX, 2.16, -0.62);
  label.scale.set(2.24, 0.56, 1);
  label.renderOrder = 30;
  group.add(label);

  // Señal visible sobre el personaje (alerta del Tester con ! y halo rojo).
  const alertMaterial = new THREE.SpriteMaterial({
    map: alertTexture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const alertSprite = new THREE.Sprite(alertMaterial);
  alertSprite.position.set(layout.agentX, 2.98, -0.62);
  alertSprite.scale.set(1.12, 1.12, 1);
  alertSprite.renderOrder = 36;
  alertSprite.visible = false;
  group.add(alertSprite);
  const alertLight = new THREE.PointLight(0xff6a4a, 0, 3.8, 2);
  alertLight.position.set(layout.agentX, 2.5, -0.5);
  group.add(alertLight);

  // Zona táctil invisible (cubre escritorio, silla, personaje y etiqueta).
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.08, 2.6, 2.0),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(layout.agentX * 0.5, 1.3, -0.32);
  hitMesh.userData.agentId = meta.id;
  group.add(hitMesh);

  const state = {
    status: null,
    phase: null,
    selected: null,
    detail: null,
    alert: null,
    waitingFor: null,
  };
  const phaseOffset = meta.index * 1.7 + 0.4;
  const base = {
    personY: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
    elbowL: 0,
    elbowR: 0,
  };

  function applyStatus(agent, selected) {
    const status = agent?.status || 'libre';
    const phase = agent?.phase || null;
    const alertActive = Boolean(agent?.alert);
    const statusColor = alertActive ? '#cc4b3f' : STATUS_COLORS[status] || STATUS_COLORS.libre;
    ringMat.color.set(statusColor);
    statusLightMat.color.set(statusColor);
    statusLightMat.emissive.set(statusColor);
    halo.visible = Boolean(selected);
    alertSprite.visible = alertActive;
    alertLight.intensity = alertActive ? 2.6 : 0;
    const labelChanged = labelPainter.draw(meta.id, agent, Boolean(selected));
    if (labelChanged) labelMaterial.needsUpdate = true;
    return { status, phase };
  }

  function update(agent, selected, time, dt) {
    const status = agent?.status || 'libre';
    const phase = agent?.phase || null;
    const detail = agent?.detail || null;
    const alertActive = Boolean(agent?.alert);
    const waitingFor = agent?.waitingFor || null;
    const changed =
      status !== state.status ||
      phase !== state.phase ||
      detail !== state.detail ||
      selected !== state.selected ||
      alertActive !== state.alert ||
      waitingFor !== state.waitingFor;
    if (changed) {
      state.status = status;
      state.phase = phase;
      state.detail = detail;
      state.selected = selected;
      state.alert = alertActive;
      state.waitingFor = waitingFor;
      applyStatus(agent, selected);
    }

    // Pantalla: animada mientras trabaja; en el resto de casos solo si cambia.
    const tick = time * 6;
    const screenChanged = screenPainter.draw(meta, agent, tick);
    if (screenChanged) screen.material.needsUpdate = true;

    const { torso, head, elbows } = person.userData;
    const t = time + phaseOffset;
    let targetY = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetHeadZ = 0;
    let targetElbowL = 0;
    let targetElbowR = 0;
    let ringScale = 1;
    let ringOpacity = 0.7;

    if (alertActive) {
      // Alerta: inquieto, mirando alrededor para llamar al jefe.
      targetHeadY = Math.sin(t * 2.4) * 0.2;
      targetHeadX = -0.05 + Math.sin(t * 3.1) * 0.03;
      targetHeadZ = Math.sin(t * 1.8) * 0.05;
      targetElbowL = -0.1 + Math.sin(t * 4.6) * 0.05;
      targetElbowR = -0.1 - Math.sin(t * 4.6) * 0.05;
      targetY = Math.abs(Math.sin(t * 4.4)) * 0.03;
      ringScale = 1 + Math.sin(t * 5.2) * 0.07;
      ringOpacity = 0.96;
    } else if (status === 'trabajando' && phase === 'running') {
      const typingSpeed = 13;
      targetElbowL = Math.sin(t * typingSpeed) * 0.11 - 0.05;
      targetElbowR = Math.sin(t * typingSpeed + Math.PI) * 0.11 - 0.05;
      targetHeadY = Math.sin(t * 1.3) * 0.1;
      targetHeadX = 0.04 + Math.sin(t * 2.6) * 0.035;
      targetY = Math.abs(Math.sin(t * 6.5)) * 0.008;
      ringScale = 1 + Math.sin(t * 4.2) * 0.035;
      ringOpacity = 0.85;
    } else if (status === 'trabajando') {
      // En cola: espera tranquilo mirando alrededor.
      targetHeadY = Math.sin(t * 0.8) * 0.26;
      targetHeadX = Math.sin(t * 1.6) * 0.025;
      targetHeadZ = Math.sin(t * 0.9) * 0.045;
      targetElbowL = 0.06;
      targetElbowR = 0.06;
      ringScale = 1 + Math.sin(t * 2.2) * 0.02;
      ringOpacity = 0.55;
    } else if (status === 'terminado') {
      targetY = Math.abs(Math.sin(t * 3.4)) * 0.045;
      targetHeadZ = Math.sin(t * 3.4) * 0.06;
      targetHeadX = -0.04;
      targetElbowL = -0.12;
      targetElbowR = -0.12;
      ringOpacity = 0.8;
    } else if (status === 'error') {
      targetHeadY = Math.sin(t * 6.5) * 0.14;
      targetHeadX = 0.08;
      targetHeadZ = Math.sin(t * 3.2) * 0.04;
      targetElbowL = -0.14;
      targetElbowR = -0.14;
      targetY = -0.01;
      ringOpacity = 0.9;
    } else {
      // Libre: respiración y mirada tranquila.
      targetHeadY = Math.sin(t * 0.55) * 0.22;
      targetHeadX = Math.sin(t * 1.1) * 0.02;
      targetHeadZ = Math.sin(t * 0.7) * 0.03;
      targetY = Math.sin(t * 1.9) * 0.006;
      ringOpacity = 0.55;
    }

    const smooth = 1 - Math.exp(-dt * (status === 'trabajando' && phase === 'running' ? 16 : 8));
    base.personY += (targetY - base.personY) * smooth;
    base.headX += (targetHeadX - base.headX) * smooth;
    base.headY += (targetHeadY - base.headY) * smooth;
    base.headZ += (targetHeadZ - base.headZ) * smooth;
    base.elbowL += (targetElbowL - base.elbowL) * smooth;
    base.elbowR += (targetElbowR - base.elbowR) * smooth;

    person.position.y = base.personY;
    head.rotation.set(base.headX, base.headY, base.headZ);
    if (elbows[0]) elbows[0].rotation.x = base.elbowL;
    if (elbows[1]) elbows[1].rotation.x = base.elbowR;
    // Respiración sutil del torso.
    torso.scale.y = 1.06 + Math.sin(t * 1.8) * 0.012;

    ring.scale.setScalar(ringScale);
    ringMat.opacity = ringOpacity + Math.sin(t * 5) * 0.07;
    haloMat.opacity = 0.45 + Math.sin(time * 3.1) * 0.12;

    // Etiqueta: flota suavemente y se agranda un poco al estar seleccionada.
    const labelScale = selected ? 1.08 : 1;
    label.scale.set(2.24 * labelScale, 0.56 * labelScale, 1);
    label.position.y = 2.16 + Math.sin(t * 1.5) * 0.035;

    // Señal de alerta sobre el personaje: late y flota para que se vea clara.
    if (alertActive) {
      alertSprite.visible = true;
      alertSprite.position.y = 2.98 + Math.sin(t * 2.7) * 0.08;
      const alertPulse = 1 + Math.sin(t * 6) * 0.09;
      alertSprite.scale.set(1.12 * alertPulse, 1.12 * alertPulse, 1);
      alertMaterial.rotation = Math.sin(t * 3.1) * 0.06;
      alertLight.intensity = 3 + Math.sin(t * 6.2) * 1.3;
    } else if (alertSprite.visible) {
      alertSprite.visible = false;
      alertLight.intensity = 0;
    }
  }

  function invalidate() {
    labelPainter.key = '';
    screenPainter.key = '';
    state.status = null;
    state.phase = null;
    state.selected = null;
    state.detail = null;
    state.alert = null;
    state.waitingFor = null;
  }

  // Color inicial.
  applyStatus({ status: 'libre', phase: null }, false);

  return { group, hitMesh, label, alertSprite, update, invalidate, screenPainter, labelPainter };
}

/** Silla y mesa del jefe (sin personaje: el jefe es quien usa la app). */
export function createBossDesk({ textures, shadowTexture, glowTexture }) {
  const group = new THREE.Group();
  const topMat = mat(PALETTE.walnut, { roughness: 0.68, flatShading: true });
  const darkMat = mat(PALETTE.walnutDark, { roughness: 0.8, flatShading: true });
  const brass = mat(PALETTE.brass, { metalness: 0.5, roughness: 0.35 });
  const topY = 0.8;

  // Tablero grande con canto redondeado visual (dos piezas).
  addBox(group, 2.3, 0.075, 0.98, topMat, 0, topY - 0.0375, 0);
  addBox(group, 2.34, 0.03, 1.02, mat(PALETTE.woodDark, { roughness: 0.75 }), 0, topY - 0.085, 0);
  // Patas laterales robustas.
  for (const side of [-1, 1]) {
    addBox(group, 0.1, 0.76, 0.86, darkMat, side * 1.02, 0.38, 0);
    addBox(group, 0.16, 0.06, 0.9, darkMat, side * 1.02, 0.03, 0);
  }
  // Panel central en arco.
  addBox(group, 1.85, 0.46, 0.07, darkMat, 0, 0.5, -0.38);
  addBox(group, 1.9, 0.06, 0.1, topMat, 0, 0.73, -0.38);
  // Cajones frontales (lado del jefe).
  for (const [x, w] of [[-0.72, 0.28], [0.72, 0.28]]) {
    addBox(group, w, 0.16, 0.04, mat(PALETTE.walnut, { roughness: 0.7 }), x, 0.56, 0.49);
    addSphere(group, 0.03, brass, x, 0.56, 0.52, { segW: 10, segH: 8 });
  }

  // Letrero "JEFE" mirando al frente (+Z).
  const plaque = new THREE.Group();
  addBox(plaque, 0.62, 0.16, 0.03, mat(PALETTE.walnutDark, { roughness: 0.6 }), 0, 0, -0.01);
  const plaqueFace = addPlane(
    plaque,
    0.6,
    0.15,
    new THREE.MeshStandardMaterial({ map: textures.bossPlaque, roughness: 0.55, metalness: 0.15 }),
    0,
    0,
    0.007,
  );
  plaqueFace.renderOrder = 2;
  plaque.position.set(0.05, topY + 0.09, 0.42);
  plaque.rotation.x = -0.3;
  group.add(plaque);

  // Lámpara de escritorio.
  const lamp = new THREE.Group();
  addCyl(lamp, 0.14, 0.16, 0.035, 16, brass, 0, 0.018, 0);
  addCyl(lamp, 0.022, 0.022, 0.42, 8, brass, 0, 0.23, 0);
  addCyl(lamp, 0.022, 0.022, 0.32, 8, brass, 0.1, 0.48, 0, { rz: -0.85 });
  const shadeMat = mat(PALETTE.teal, {
    roughness: 0.75,
    emissive: '#ffcf85',
    emissiveIntensity: 0.3,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  addCyl(lamp, 0.09, 0.2, 0.2, 14, shadeMat, 0.24, 0.54, 0, { rz: -0.5, open: true });
  addSphere(lamp, 0.055, mat('#fff2d2', { emissive: '#ffe0a0', emissiveIntensity: 2, roughness: 0.5 }), 0.24, 0.5, 0, {
    segW: 10,
    segH: 8,
  });
  lamp.position.set(-0.82, topY, -0.18);
  group.add(lamp);

  // Portátil abierto con pantalla del panel del jefe.
  const laptop = new THREE.Group();
  addBox(laptop, 0.62, 0.026, 0.42, mat('#c9ccd4', { metalness: 0.35, roughness: 0.45, flatShading: true }), 0, 0.013, 0);
  addBox(laptop, 0.3, 0.008, 0.16, mat('#8d929e', { roughness: 0.6 }), 0, 0.03, 0.02);
  const lid = new THREE.Group();
  addBox(lid, 0.62, 0.4, 0.024, mat('#c9ccd4', { metalness: 0.35, roughness: 0.45, flatShading: true }), 0, 0.2, 0);
  const lidScreen = addPlane(lid, 0.55, 0.34, new THREE.MeshBasicMaterial({ map: textures.laptop, toneMapped: false }), 0, 0.2, 0.014);
  lidScreen.renderOrder = 2;
  lid.position.set(0, 0.026, -0.2);
  lid.rotation.x = -0.22;
  laptop.add(lid);
  laptop.position.set(0.42, topY, 0.02);
  laptop.rotation.y = -0.28;
  group.add(laptop);

  // Taza del jefe.
  const mug = new THREE.Group();
  addCyl(mug, 0.07, 0.06, 0.12, 14, mat(PALETTE.cream, { roughness: 0.55, flatShading: true }), 0, 0.06, 0);
  addCyl(mug, 0.055, 0.055, 0.008, 14, mat('#5c3a26', { roughness: 0.8 }), 0, 0.122, 0);
  addTorus(mug, 0.042, 0.014, mat(PALETTE.cream, { roughness: 0.55 }), 0.078, 0.065, 0);
  addCyl(mug, 0.072, 0.072, 0.028, 14, mat(PALETTE.terracotta, { roughness: 0.6 }), 0, 0.09, 0);
  mug.position.set(0.94, topY, 0.22);
  mug.rotation.y = -0.8;
  group.add(mug);

  // Cuaderno y pluma.
  addBox(group, 0.34, 0.03, 0.44, mat(PALETTE.teal, { roughness: 0.85, flatShading: true }), -0.42, topY + 0.025, 0.2, {
    ry: 0.18,
  });
  addBox(group, 0.3, 0.012, 0.4, mat(PALETTE.cream, { roughness: 0.9 }), -0.415, topY + 0.045, 0.195, { ry: 0.18 });
  addCyl(group, 0.013, 0.013, 0.26, 6, mat(PALETTE.brass, { metalness: 0.5, roughness: 0.35 }), -0.15, topY + 0.032, 0.34, {
    rz: Math.PI / 2,
    ry: 0.5,
  });

  // Teléfono móvil.
  addBox(group, 0.13, 0.018, 0.25, mat('#22242b', { roughness: 0.5, flatShading: true }), 0.9, topY + 0.012, -0.24, {
    ry: -0.35,
  });
  addBox(group, 0.11, 0.006, 0.22, mat('#3a5a7a', { roughness: 0.4, emissive: '#243d57', emissiveIntensity: 0.6 }), 0.9, topY + 0.023, -0.24, {
    ry: -0.35,
  });

  // Portaplumas.
  addCyl(group, 0.06, 0.05, 0.11, 10, mat(PALETTE.terracotta, { roughness: 0.75, flatShading: true }), -0.64, topY + 0.055, -0.28);
  for (const [dx, dz, color, tilt] of [[-0.02, 0.01, PALETTE.teal, 0.15], [0.02, -0.01, PALETTE.mustard, -0.2], [0.01, 0.02, '#28485b', 0.05]]) {
    addCyl(group, 0.009, 0.009, 0.2, 6, mat(color, { roughness: 0.7 }), -0.64 + dx, topY + 0.14, -0.28 + dz, {
      rz: tilt,
      rx: dz * 3,
    });
  }

  // Planta pequeña.
  const bossPlant = makeDeskPlant({ style: 'succulent', potColor: PALETTE.potCream, scale: 1.1 });
  bossPlant.position.set(-0.3, topY, -0.26);
  group.add(bossPlant);

  // Silla del jefe (detrás del escritorio, mirando al frente).
  const chair = new THREE.Group();
  const leather = mat(PALETTE.terracottaDark, { roughness: 0.72, flatShading: true });
  const leatherLight = mat('#bf5f3d', { roughness: 0.72, flatShading: true });
  addCyl(chair, 0.07, 0.09, 0.32, 10, mat(PALETTE.dark, { roughness: 0.6 }), 0, 0.22, 0);
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    addBox(chair, 0.06, 0.045, 0.36, mat(PALETTE.dark, { roughness: 0.6 }), Math.cos(a) * 0.16, 0.08, Math.sin(a) * 0.16, {
      ry: -a + Math.PI / 2,
    });
    addSphere(chair, 0.045, mat(PALETTE.dark), Math.cos(a) * 0.31, 0.05, Math.sin(a) * 0.31, { segW: 8, segH: 6 });
  }
  addBox(chair, 0.72, 0.14, 0.68, leather, 0, 0.52, 0);
  addBox(chair, 0.64, 0.06, 0.6, leatherLight, 0, 0.6, 0);
  // Respaldo alto con botones.
  addBox(chair, 0.72, 0.86, 0.13, leather, 0, 1.03, -0.34, { rx: -0.08 });
  addBox(chair, 0.6, 0.72, 0.08, leatherLight, 0, 1.03, -0.265, { rx: -0.08 });
  for (const [bx, by] of [[-0.16, 1.2], [0.16, 1.2], [-0.16, 0.94], [0.16, 0.94]]) {
    addSphere(chair, 0.028, leather, bx, by, -0.225, { segW: 8, segH: 6 });
  }
  // Reposabrazos.
  for (const side of [-1, 1]) {
    addBox(chair, 0.09, 0.07, 0.52, leather, side * 0.43, 0.8, -0.02);
    addBox(chair, 0.07, 0.24, 0.07, mat(PALETTE.walnutDark, { roughness: 0.7 }), side * 0.43, 0.68, 0.16);
  }
  chair.position.set(0, 0, -0.98);
  group.add(chair);

  // Sombra.
  const shadow = makeShadow(shadowTexture, 3.1, 2.2, 0.55);
  shadow.position.set(0, 0.012, -0.15);
  group.add(shadow);

  // Halo cálido de la lámpara.
  const lampGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: '#ffd99a',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  lampGlow.position.set(-0.58, topY + 0.5, -0.16);
  lampGlow.scale.set(1.3, 1.3, 1);
  group.add(lampGlow);

  return { group, lampGlow };
}

/** Configuración visual de cada agente (colores de piel, pelo, etc.). */
export const AGENT_LOOKS = {
  programador: {
    skinColor: PALETTE.skinTan,
    skinShade: '#c98f66',
    cheek: '#d97a63',
    hair: PALETTE.hairBrown,
    glasses: false,
  },
  revisor: {
    skinColor: PALETTE.skinBrown,
    skinShade: '#996645',
    cheek: '#c4604d',
    hair: PALETTE.hairBlack,
    glasses: true,
  },
  tester: {
    skinColor: PALETTE.skinLight,
    skinShade: '#d8a47d',
    cheek: '#e98b7b',
    hair: PALETTE.hairAuburn,
    glasses: false,
  },
};

export { UI_FONT };
