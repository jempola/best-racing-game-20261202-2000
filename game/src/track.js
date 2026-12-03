// The circuit: a closed Catmull-Rom spline through the control points,
// chopped into TRACK_SAMPLES samples. The road, the racing line, the lap
// sectors and the off-track test are all questions about the nearest sample.

import {
  ROAD_HALF,
  TRACK_POINTS,
  TRACK_SAMPLES,
  WORLD,
} from './config.js';

/** One Catmull-Rom point between p1 and p2, with p0 before and p3 after. */
function splinePoint(p0, p1, p2, p3, t) {
  const squared = t * t;
  const cubed = squared * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * squared + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * cubed),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * squared + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * cubed),
  ];
}

/** Fold an index back into the control-point ring. */
function wrapIndex(i) {
  const count = TRACK_POINTS.length;
  return ((i % count) + count) % count;
}

/**
 * Sample the centreline. Gives back the points (each with x, y, heading and
 * curvature) plus the total length. Curvature is the signed turn rate per
 * unit of distance.
 */
export function buildTrack() {
  const samples = [];
  const perSpan = TRACK_SAMPLES / TRACK_POINTS.length;
  for (let i = 0; i < TRACK_POINTS.length; i += 1) {
    const before = TRACK_POINTS[wrapIndex(i - 1)];
    const start = TRACK_POINTS[i];
    const end = TRACK_POINTS[wrapIndex(i + 1)];
    const after = TRACK_POINTS[wrapIndex(i + 2)];
    for (let k = 0; k < perSpan; k += 1) {
      const [x, y] = splinePoint(before, start, end, after, k / perSpan);
      samples.push({ x, y, angle: 0, curvature: 0 });
    }
  }
  let totalLength = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const here = samples[i];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - here.x;
    const dy = next.y - here.y;
    here.angle = Math.atan2(dy, dx);
    totalLength += Math.hypot(dx, dy);
  }
  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    let turn = next.angle - prev.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const step = totalLength / samples.length;
    samples[i].curvature = turn / (2 * step);
  }
  return { points: samples, length: totalLength, samples: samples.length };
}

/**
 * The centreline sample closest to (x, y). The scan starts from a hint
 * index, so a car travelling along the track costs almost nothing; it falls
 * back to a wide scan when the hint is stale. Returns { index, distance,
 * lateral }, where lateral is signed: positive means left of the direction
 * of travel.
 */
export function nearestSample(track, x, y, hint) {
  const { points } = track;
  const n = points.length;
  let bestIndex = hint >= 0 && hint < n ? hint : 0;
  let bestDist2 = Infinity;
  const consider = (i) => {
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestIndex = i;
    }
  };
  if (hint >= 0 && hint < n) {
    for (let k = -24; k <= 24; k += 1) consider((hint + k + n) % n);
    // The car may have jumped further than the window (a reset, a big slide).
    if (bestDist2 > (ROAD_HALF * 3) ** 2) {
      for (let i = 0; i < n; i += 4) consider(i);
    }
  } else {
    for (let i = 0; i < n; i += 1) consider(i);
  }
  const p = points[bestIndex];
  const dx = x - p.x;
  const dy = y - p.y;
  const lateral = -Math.sin(p.angle) * dx + Math.cos(p.angle) * dy;
  return { index: bestIndex, distance: Math.sqrt(bestDist2), lateral };
}

/** True when (x, y) is on the asphalt (with a small kerb margin). */
export function onRoad(track, x, y, hint) {
  return nearestSample(track, x, y, hint).distance <= ROAD_HALF + 6;
}

/** The sample `ahead` steps past index, wrapping around the loop. */
export function sampleAhead(track, index, ahead) {
  return track.points[(index + ahead + track.samples) % track.samples];
}

/** Sample index of a sector boundary (quarter, half, three-quarter). */
export function sectorIndex(track, fraction) {
  return Math.floor(track.samples * fraction);
}

/**
 * Scenery seeded around the track: trees, bushes, rocks and grandstand
 * blocks, all placed off the road. Painted once into the ground layer.
 */
export function buildDecorations(rng) {
  const items = [];
  const kinds = ['pine', 'palm', 'bush', 'rock', 'stand'];
  for (let i = 0; i < 260; i += 1) {
    const x = WORLD.minX + rng() * WORLD.width;
    const y = WORLD.minY + rng() * WORLD.height;
    // Keep the start/finish area clear for the grandstands.
    if (x > -200 && x < 560 && y > -280 && y < 120) continue;
    items.push({
      kind: kinds[Math.floor(rng() * kinds.length)],
      x,
      y,
      size: 14 + rng() * 26,
      shade: 0.75 + rng() * 0.45,
    });
  }
  // Grandstands along the start straight, on the infield side.
  for (let i = 0; i < 5; i += 1) {
    items.push({ kind: 'stand', x: 60 + i * 86, y: -215, size: 64, shade: 1 });
  }
  return items;
}
