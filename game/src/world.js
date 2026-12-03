// The race itself: the grid, laps, positions, timing and the countdown.
// Owns every car and the clock; render and input only read it.

import { CARS, LAPS, PLAYER_NAME, RIVALS, STEP } from './config.js';
import { buildDecorations, buildTrack, nearestSample, sectorIndex } from './track.js';
import { collideCars, createCar, stepCar } from './physics.js';
import { driveAI } from './ai.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_SCRAPE = 4;

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_DONE = 'done';

/** Build a fresh race. `carIndex` is the player's picked car (0..2). */
export function createWorld(random, carIndex = 0) {
  const track = buildTrack();
  const decorations = buildDecorations(random);
  const world = {
    track, decorations, random,
    cars: [], player: null,
    phase: PHASE_COUNTDOWN,
    countdown: 3.6, // three red lights, then green
    time: 0, lapStart: 0,
    lastLapMs: 0, bestLapMs: 0,
    events: 0,
  };
  resetWorld(world, carIndex);
  return world;
}

/** Line the cars up on the grid behind the start line, fastest first row back. */
export function resetWorld(world, carIndex = 0) {
  const { track } = world;
  const start = track.points[0];
  const angle = start.angle;
  // Grid slots: two columns, staggered, behind the line.
  const slots = [];
  for (let row = 0; row < 3; row += 1) {
    slots.push({ back: 46 + row * 62, side: -30 });
    slots.push({ back: 46 + row * 62, side: 30 });
  }
  const specs = [
    CARS[carIndex],
    ...RIVALS.map((r) => CARS[r.car]),
  ];
  const names = [PLAYER_NAME, ...RIVALS.map((r) => r.name)];
  const isPlayer = [true, false, false, false, false, false];
  world.cars = specs.map((spec, i) => {
    const slot = slots[i];
    const bx = Math.cos(angle);
    const by = Math.sin(angle);
    const px = -Math.sin(angle);
    const py = Math.cos(angle);
    const car = createCar(
      start.x - bx * slot.back + px * slot.side,
      start.y - by * slot.back + py * slot.side,
      angle, spec,
    );
    car.name = names[i];
    car.isPlayer = isPlayer[i];
    car.number = i + 1;
    car.color = spec.color;
    car.dark = spec.dark;
    const near = nearestSample(track, car.x, car.y, -1);
    car.sample = near.index;
    car.lastSample = near.index;
    // Progress is monotonic in sample units: behind the line it is negative,
    // the line is 0, and a lap is one full loop of samples.
    car.progress = near.index - track.samples;
    return car;
  });
  world.player = world.cars[0];
  world.phase = PHASE_COUNTDOWN;
  world.countdown = 3.6;
  world.time = 0;
  world.lapStart = 0;
  world.lastLapMs = 0;
  world.bestLapMs = 0;
  world.events = 0;
  return world;
}

/** Live standings, best progress first. */
export function standings(world) {
  return [...world.cars].sort((a, b) => b.progress - a.progress);
}

/** The player's current position, 1-based. */
export function playerPosition(world) {
  return standings(world).indexOf(world.player) + 1;
}

/** Format milliseconds as M:SS.mmm. */
export function formatTime(ms) {
  if (!ms && ms !== 0) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Advance the race one step. `drive` is the player's input; the AI drives
 * the rest. During the countdown the cars hold still. Returns an event mask.
 */
export function stepWorld(world, drive, dt = STEP) {
  let events = 0;
  if (world.phase === PHASE_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.phase = PHASE_RACING;
      world.time = 0;
      world.lapStart = 0;
    }
    return 0;
  }
  if (world.phase === PHASE_DONE) return 0;
  world.time += dt;

  const playerProgress = world.player.progress;
  for (const car of world.cars) {
    const input = car.isPlayer ? drive : driveAI(car, world.track, RIVALS[car.number - 2] ?? null, playerProgress);
    stepCar(car, input, world.track, dt);
  }
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      collideCars(world.cars[i], world.cars[j]);
    }
  }

  // Lap and sector tracking, from centreline progress.
  const n = world.track.samples;
  const sectors = [0, sectorIndex(world.track, 0.25), sectorIndex(world.track, 0.5), sectorIndex(world.track, 0.75)];
  for (const car of world.cars) {
    // progress advances by the sample delta, wrapped across the line.
    let delta = car.sample - (car.lastSample ?? car.sample);
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    car.lastSample = car.sample;
    car.progress += delta;
    const sector = sectors.filter((s) => car.sample >= s).length - 1;
    if (sector > car.sector) car.sector = sector;
    // A lap completes when progress passes the next whole loop, having
    // visited every sector (so sitting on the line cannot farm laps).
    if (Math.floor(car.progress / n) > car.lap && car.sector >= 3) {
      car.lap += 1;
      car.sector = 0;
      if (car.isPlayer) {
        const lapMs = (world.time - world.lapStart) * 1000;
        world.lastLapMs = lapMs;
        if (!world.bestLapMs || lapMs < world.bestLapMs) world.bestLapMs = lapMs;
        world.lapStart = world.time;
        events |= EVENT_LAP;
      }
    }
    if (car.scrape && car.isPlayer) events |= EVENT_SCRAPE;
  }

  const player = world.player;
  if (player.lap >= LAPS && !player.finished) {
    player.finished = true;
    player.finishTime = world.time * 1000;
    world.phase = PHASE_DONE;
    events |= EVENT_FINISH;
  }
  // Rivals keep their finish times once they cross, for the results board.
  for (const car of world.cars) {
    if (!car.isPlayer && car.lap >= LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = world.time * 1000;
    }
  }
  world.events = events;
  return events;
}
