// Top-down arcade car physics. A car is a position, a heading and a
// velocity vector: the engine pushes along the heading, the tyres scrub most
// sideways slide (less while drifting or off the road), and the road edge and
// other cars push back. No hidden state: step(car, drive, track, dt).

import { ROAD_HALF } from './config.js';
import { nearestSample } from './track.js';

/** A fresh car sitting in a grid slot. */
export function createCar(x, y, angle, spec) {
  return {
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    speed: 0, // forward speed along the heading, world units / s
    offRoad: false,
    drifting: false,
    scrape: false,
    sample: 0,
    progress: 0,
    lap: 0,
    sector: 0,
    finished: false,
    finishTime: 0,
    spec,
  };
}

/** How fast a car is travelling along its own heading, signed. */
export function forwardSpeed(car) {
  return Math.cos(car.angle) * car.vx + Math.sin(car.angle) * car.vy;
}

/**
 * Move one car one step. `drive` is { throttle: 0..1, brake: 0..1,
 * steer: -1..1, drift: boolean }. The car is mutated in place.
 */
export function stepCar(car, drive, track, dt) {
  const body = car.spec;
  const forward = forwardSpeed(car);

  // Steering bites harder at low speed, and needs motion to do anything.
  const authority = Math.min(1, Math.abs(forward) / 90);
  const turnRate = 2.5 * authority * (forward >= 0 ? 1 : -1);
  car.angle += drive.steer * turnRate * dt * (1 - Math.min(0.35, Math.abs(forward) / body.topSpeed * 0.35));

  // Engine and brakes act along the heading.
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  if (drive.throttle > 0 && forward < body.topSpeed) {
    const pull = body.accel * drive.throttle * (1 - Math.max(0, forward) / body.topSpeed * 0.55);
    car.vx += hx * pull * dt;
    car.vy += hy * pull * dt;
  }
  if (drive.brake > 0) {
    const stopping = forward > 12 ? body.brake : body.accel * 0.55;
    const cut = Math.min(Math.abs(forward), stopping * drive.brake * dt);
    car.vx -= hx * Math.sign(forward) * cut;
    car.vy -= hy * Math.sign(forward) * cut;
  }

  // Drag and rolling resistance; the grass drags far harder than asphalt.
  const drag = car.offRoad ? 0.9 : 0.22;
  car.vx -= car.vx * drag * dt;
  car.vy -= car.vy * drag * dt;

  // Tyres: scrub sideways velocity. Drifting (or grass) keeps more of it,
  // so the tail steps out and the car slides — leaving smoke and skid marks.
  const grip = car.offRoad ? 1.6 : drive.drift ? body.grip * 0.45 : body.grip;
  const fwd = Math.cos(car.angle) * car.vx + Math.sin(car.angle) * car.vy;
  const side = -Math.sin(car.angle) * car.vx + Math.cos(car.angle) * car.vy;
  const kept = Math.exp(-grip * dt);
  const keptSide = side * kept;
  car.vx = Math.cos(car.angle) * fwd - Math.sin(car.angle) * keptSide;
  car.vy = Math.sin(car.angle) * fwd + Math.cos(car.angle) * keptSide;
  car.speed = fwd;
  car.drifting = drive.drift && Math.abs(side) > 55 && Math.abs(fwd) > 120;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Road edge: the wall is soft — it shoves the car back, scrubs speed and
  // records a scrape, instead of stopping it dead.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const wall = ROAD_HALF + 10;
  car.offRoad = near.distance > ROAD_HALF;
  car.scrape = false;
  if (near.distance > wall) {
    const push = near.distance - wall;
    const nx = (car.x - track.points[near.index].x) / near.distance;
    const ny = (car.y - track.points[near.index].y) / near.distance;
    car.x -= nx * push;
    car.y -= ny * push;
    const intoWall = car.vx * nx + car.vy * ny;
    if (intoWall > 0) {
      car.vx -= nx * intoWall * 1.4;
      car.vy -= ny * intoWall * 1.4;
      car.speed = forwardSpeed(car);
      car.scrape = intoWall > 60;
    }
  }
}

/** Shove two overlapping cars apart and swap a little speed between them. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const minGap = 34;
  if (d >= minGap || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (minGap - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (closing < 0) {
    const kick = -closing * 0.45;
    a.vx -= nx * kick;
    a.vy -= ny * kick;
    b.vx += nx * kick;
    b.vy += ny * kick;
  }
}
