// Arcade car physics, top-down. A car has a position, a heading and a
// velocity vector; the engine pushes along the heading, the tyres kill most
// sideways slide (less when drifting or off the road), and the road edge and
// other cars push back. No external state: step(car, drive, track, dt).

import { ROAD_HALF } from './config.js';
import { nearestSample } from './track.js';

/** Fresh car state at a grid slot. */
export function createCar(x, y, angle, spec) {
  return {
    x, y, angle, vx: 0, vy: 0,
    speed: 0, // forward speed along the heading, world units / s
    offRoad: false, drifting: false, scrape: false,
    sample: 0, progress: 0, lap: 0, sector: 0,
    finished: false, finishTime: 0,
    spec,
  };
}

/** Forward speed of a car, signed. */
export function forwardSpeed(car) {
  return Math.cos(car.angle) * car.vx + Math.sin(car.angle) * car.vy;
}

/**
 * Advance one car one step. `drive` is { throttle: 0..1, brake: 0..1,
 * steer: -1..1, drift: boolean }. Returns nothing; the car is mutated.
 */
export function stepCar(car, drive, track, dt) {
  const spec = car.spec;
  const forward = forwardSpeed(car);

  // Steering: sharper at low speed, and it needs motion to bite.
  const steerAuthority = Math.min(1, Math.abs(forward) / 90);
  const steerRate = 2.5 * steerAuthority * (forward >= 0 ? 1 : -1);
  car.angle += drive.steer * steerRate * dt * (1 - Math.min(0.35, Math.abs(forward) / spec.topSpeed * 0.35));

  // Engine and brakes along the heading.
  const fx2 = Math.cos(car.angle);
  const fy2 = Math.sin(car.angle);
  if (drive.throttle > 0 && forward < spec.topSpeed) {
    const pull = spec.accel * drive.throttle * (1 - Math.max(0, forward) / spec.topSpeed * 0.55);
    car.vx += fx2 * pull * dt;
    car.vy += fy2 * pull * dt;
  }
  if (drive.brake > 0) {
    const braking = forward > 12 ? spec.brake : spec.accel * 0.55;
    const cut = Math.min(Math.abs(forward), braking * drive.brake * dt);
    car.vx -= fx2 * Math.sign(forward) * cut;
    car.vy -= fy2 * Math.sign(forward) * cut;
  }

  // Drag and rolling resistance; grass drags much harder.
  const drag = car.offRoad ? 0.9 : 0.22;
  car.vx -= car.vx * drag * dt;
  car.vy -= car.vy * drag * dt;

  // Tyres: kill sideways velocity. Drifting (or grass) keeps more of it, so
  // the tail steps out and the car slides — with smoke and skid marks.
  const grip = car.offRoad ? 1.6 : drive.drift ? spec.grip * 0.45 : spec.grip;
  const newForward = Math.cos(car.angle) * car.vx + Math.sin(car.angle) * car.vy;
  const newLateral = -Math.sin(car.angle) * car.vx + Math.cos(car.angle) * car.vy;
  const kept = Math.exp(-grip * dt);
  const keptLateral = newLateral * kept;
  car.vx = Math.cos(car.angle) * newForward - Math.sin(car.angle) * keptLateral;
  car.vy = Math.sin(car.angle) * newForward + Math.cos(car.angle) * keptLateral;
  car.speed = newForward;
  car.drifting = drive.drift && Math.abs(newLateral) > 55 && Math.abs(newForward) > 120;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Road edge: the wall is soft — it shoves the car back, scrubs speed and
  // marks a scrape, instead of stopping it dead.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const edge = ROAD_HALF + 10;
  car.offRoad = near.distance > ROAD_HALF;
  car.scrape = false;
  if (near.distance > edge) {
    const push = near.distance - edge;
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

/** Push two overlapping cars apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d >= min || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const kick = -rel * 0.45;
    a.vx -= nx * kick;
    a.vy -= ny * kick;
    b.vx += nx * kick;
    b.vy += ny * kick;
  }
}
