import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boxObstacle,
  circleObstacle,
  findNearestAgent,
  resolvePlayerPosition,
} from '../src/office/firstPerson.js';

const ROOM = { minX: -5.6, maxX: 5.6, minZ: -4.4, maxZ: 4.3 };

test('primera persona: límites de la habitación respetan el radio del jugador', () => {
  const pos = resolvePlayerPosition(999, -999, 0.3, [], ROOM);
  assert.ok(Math.abs(pos.x - 5.3) < 1e-9);
  assert.ok(Math.abs(pos.z - -4.1) < 1e-9);
  const other = resolvePlayerPosition(-999, 999, 0.3, [], ROOM);
  assert.ok(Math.abs(other.x - -5.3) < 1e-9);
  assert.ok(Math.abs(other.z - 4.0) < 1e-9);
});

test('primera persona: un círculo y una caja orientada impiden atravesar muebles', () => {
  const circle = circleObstacle(0, 0, 0.6);
  const pushed = resolvePlayerPosition(0.4, 0, 0.3, [circle], ROOM);
  assert.ok(Math.hypot(pushed.x, pushed.z) >= 0.9 - 1e-6);
  assert.ok(pushed.x > 0.85);

  // Caja de 2x1 girada 90°: su lado largo queda sobre el eje Z.
  const box = boxObstacle(0, 0, 2, 1, Math.PI / 2);
  const side = resolvePlayerPosition(0.95, 0, 0.3, [box], ROOM);
  assert.ok(side.x >= 1.3 - 1e-6);
  const center = resolvePlayerPosition(0, 0, 0.3, [box], ROOM);
  assert.ok(Math.abs(center.x) >= 1.3 - 1e-6 || Math.abs(center.z) >= 2.3 - 1e-6);
  const clear = resolvePlayerPosition(2, 2, 0.3, [box], ROOM);
  assert.deepEqual(clear, { x: 2, z: 2 });
});

test('primera persona: el empleado más cercano dentro del radio es el interactivo', () => {
  const points = [
    { id: 'programador', x: -3, z: -3.8 },
    { id: 'revisor', x: 0.1, z: -4.1 },
    { id: 'tester', x: 3.3, z: -3.8 },
  ];
  assert.equal(findNearestAgent(0.05, -2.5, points, 2.2), 'revisor');
  assert.equal(findNearestAgent(-3.1, -2.5, points, 2.2), 'programador');
  assert.equal(findNearestAgent(0.1, 3, points, 2.2), null);
  assert.equal(findNearestAgent(0.1, -2.0, points, 2.2), 'revisor');
  // Justo en el límite del radio se considera dentro.
  assert.equal(findNearestAgent(0.1, -1.9, points, 2.2), 'revisor');
});
