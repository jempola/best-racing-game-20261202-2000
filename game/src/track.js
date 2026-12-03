// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into
// TRACK_SAMPLES points. Everything the race needs — the road, the racing line,
// lap sectors, the off-track test — is a question about the nearest sample.

import { ROAD_HALF, TRACK_POINTS, TRACK_SAMPLES, WORLD } from './config.js';

/** Catmull-Rom point between p1 and p2, with p0 before and p3 after. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Wrap an index into the control-point ring. */
function ring(i) {
  const n = TRACK_POINTS.length;
  return ((i % n) + n) % n;
}

/**
 * Build the sampled centreline. Returns points (x, y, angle, curvature) plus
 * the total length. Curvature is the turn rate per unit distance, signed.
 */
export function buildTrack() {
  const points = [];
  const perSegment = TRACK_SAMPLES / TRACK_POINTS.length;
  for (let i = 0; i < TRACK_POINTS.length; i += 1) {
    const p0 = TRACK_POINTS[ring(i - 1)];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[ring(i + 1)];
    const p3 = TRACK_POINTS[ring(i + 2)];
    for (let k = 0; k < perSegment; k += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / perSegment);
      points.push({ x, y, angle: 0, curvature: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    a.angle = Math.atan2(dy, dx);
    length += Math.hypot(dx, dy);
  }
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[(i - 1 + points.length) % points.length];
    const next = points[(i + 1) % points.length];
    let turn = next.angle - prev.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const step = length / points.length;
    points[i].curvature = turn / (2 * step);
  }
  return { points, length, samples: points.length };
}

/**
 * Nearest centreline sample to (x, y). Starts the scan from a hint index so a
 * car moving along the track costs almost nothing; falls back to a full scan.
 * Returns { index, distance, lateral } where lateral is signed: positive is
 * left of the direction of travel.
 */
export function nearestSample(track, x, y, hint) {
  const { points } = track;
  const n = points.length;
  let best = hint >= 0 && hint < n ? hint : 0;
  let bestD = Infinity;
  const scan = (i) => {
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hint >= 0 && hint < n) {
    for (let k = -24; k <= 24; k += 1) scan((hint + k + n) % n);
    // The car may have jumped further than the window (a reset, a big slide).
    if (bestD > (ROAD_HALF * 3) ** 2) {
      for (let i = 0; i < n; i += 4) scan(i);
    }
  } else {
    for (let i = 0; i < n; i += 1) scan(i);
  }
  const p = points[best];
  const dx = x - p.x;
  const dy = y - p.y;
  const lateral = -Math.sin(p.angle) * dx + Math.cos(p.angle) * dy;
  return { index: best, distance: Math.sqrt(bestD), lateral };
}

/** True when (x, y) is on the asphalt (with a small kerb margin). */
export function onRoad(track, x, y, hint) {
  return nearestSample(track, x, y, hint).distance <= ROAD_HALF + 6;
}

/** Sample `ahead` steps past index, wrapping the loop. */
export function sampleAhead(track, index, ahead) {
  return track.points[(index + ahead + track.samples) % track.samples];
}

/** The four sector boundaries (quarter, half, three-quarter) for lap checks. */
export function sectorIndex(track, fraction) {
  return Math.floor(track.samples * fraction);
}

/**
 * Decorations seeded around the track: trees, bushes, rocks and grandstand
 * blocks, all placed outside the road. Drawn once into the ground layer.
 */
export function buildDecorations(random) {
  const decorations = [];
  const kinds = ['pine', 'palm', 'bush', 'rock', 'stand'];
  for (let i = 0; i < 260; i += 1) {
    const x = WORLD.minX + random() * WORLD.width;
    const y = WORLD.minY + random() * WORLD.height;
    // Keep the start/finish area clear for the grandstands.
    if (x > -200 && x < 560 && y > -280 && y < 120) continue;
    decorations.push({
      kind: kinds[Math.floor(random() * kinds.length)],
      x, y,
      size: 14 + random() * 26,
      shade: 0.75 + random() * 0.45,
    });
  }
  // Grandstands along the start straight, on the infield side.
  for (let i = 0; i < 5; i += 1) {
    decorations.push({ kind: 'stand', x: 60 + i * 86, y: -215, size: 64, shade: 1 });
  }
  return decorations;
}
