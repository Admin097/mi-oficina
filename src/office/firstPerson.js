/**
 * Geometría y lógica pura de la vista en primera persona: colisiones en el
 * plano XZ (habitación y muebles) y detección de empleados cercanos.
 * Sin dependencias de Three.js para poder probarla con `node --test`.
 */

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function circleObstacle(x, z, radius) {
  return { kind: 'circle', x, z, radius };
}

export function boxObstacle(x, z, halfW, halfD, rotation = 0) {
  return { kind: 'box', x, z, halfW, halfD, rotation };
}

/**
 * Empuja un círculo (el jugador) fuera de los obstáculos y dentro de los
 * límites de la habitación. Itera unas pocas veces para resolver esquinas y
 * obstáculos que se solapan.
 */
export function resolvePlayerPosition(x, z, radius, obstacles, bounds, iterations = 4) {
  const minX = bounds.minX + radius;
  const maxX = bounds.maxX - radius;
  const minZ = bounds.minZ + radius;
  const maxZ = bounds.maxZ - radius;

  let px = clamp(x, minX, maxX);
  let pz = clamp(z, minZ, maxZ);

  for (let pass = 0; pass < iterations; pass += 1) {
    let moved = false;

    for (const obstacle of obstacles) {
      if (obstacle.kind === 'circle') {
        const dx = px - obstacle.x;
        const dz = pz - obstacle.z;
        const minDist = radius + obstacle.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;
        if (distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const push = (minDist - dist) / dist;
          px += dx * push;
          pz += dz * push;
        } else {
          px += minDist;
        }
        moved = true;
        continue;
      }

      // Caja orientada (rotación alrededor del eje Y de la escena).
      const c = Math.cos(obstacle.rotation);
      const s = Math.sin(obstacle.rotation);
      const dx = px - obstacle.x;
      const dz = pz - obstacle.z;
      let lx = dx * c - dz * s;
      let lz = dx * s + dz * c;

      const qx = clamp(lx, -obstacle.halfW, obstacle.halfW);
      const qz = clamp(lz, -obstacle.halfD, obstacle.halfD);
      const ox = lx - qx;
      const oz = lz - qz;
      const distSq = ox * ox + oz * oz;
      if (distSq >= radius * radius) continue;

      if (distSq > 1e-10) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        lx += (ox / dist) * push;
        lz += (oz / dist) * push;
      } else {
        // El centro quedó dentro de la caja: sale por la cara más cercana.
        const toLeft = lx + obstacle.halfW;
        const toRight = obstacle.halfW - lx;
        const toBack = lz + obstacle.halfD;
        const toFront = obstacle.halfD - lz;
        const nearest = Math.min(toLeft, toRight, toBack, toFront);
        if (nearest === toLeft) lx -= toLeft + radius;
        else if (nearest === toRight) lx += toRight + radius;
        else if (nearest === toBack) lz -= toBack + radius;
        else lz += toFront + radius;
      }

      px = obstacle.x + lx * c + lz * s;
      pz = obstacle.z - lx * s + lz * c;
      moved = true;
    }

    px = clamp(px, minX, maxX);
    pz = clamp(pz, minZ, maxZ);
    if (!moved) break;
  }

  return { x: px, z: pz };
}

/** Devuelve el id del empleado más cercano dentro del radio o null. */
export function findNearestAgent(x, z, points, maxDistance) {
  let bestId = null;
  let bestDist = Infinity;
  for (const point of points) {
    const dist = Math.hypot(x - point.x, z - point.z);
    if (dist <= maxDistance && dist < bestDist) {
      bestDist = dist;
      bestId = point.id;
    }
  }
  return bestId;
}
