// The race itself: the starting grid, the laps, the live positions, the
// timing and the countdown. It owns every car and the clock; rendering and
// input only ever read it.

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

/** A fresh race. `picked` is the player's chosen car (0..2). */
export function createWorld(rng, picked = 0) {
  const circuit = buildTrack();
  const scenery = buildDecorations(rng);
  const race = {
    track: circuit,
    decorations: scenery,
    random: rng,
    cars: [],
    player: null,
    phase: PHASE_COUNTDOWN,
    countdown: 3.6, // three red lights, then green
    time: 0,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    events: 0,
  };
  resetWorld(race, picked);
  return race;
}

/** Park the cars on the grid behind the start line, two abreast, staggered. */
export function resetWorld(race, picked = 0) {
  const { track } = race;
  const line = track.points[0];
  const heading = line.angle;
  // Grid slots: two columns, staggered, behind the line.
  const slots = [];
  for (let row = 0; row < 3; row += 1) {
    slots.push({ back: 46 + row * 62, side: -30 });
    slots.push({ back: 46 + row * 62, side: 30 });
  }
  const bodies = [
    CARS[picked],
    ...RIVALS.map((r) => CARS[r.car]),
  ];
  const names = [PLAYER_NAME, ...RIVALS.map((r) => r.name)];
  const flags = [true, false, false, false, false, false];
  race.cars = bodies.map((body, i) => {
    const slot = slots[i];
    const fx = Math.cos(heading);
    const fy = Math.sin(heading);
    const px = -Math.sin(heading);
    const py = Math.cos(heading);
    const car = createCar(
      line.x - fx * slot.back + px * slot.side,
      line.y - fy * slot.back + py * slot.side,
      heading,
      body,
    );
    car.name = names[i];
    car.isPlayer = flags[i];
    car.number = i + 1;
    car.color = body.color;
    car.dark = body.dark;
    const near = nearestSample(track, car.x, car.y, -1);
    car.sample = near.index;
    car.lastSample = near.index;
    // Progress is monotonic in sample units: behind the line it is negative,
    // the line itself is 0, and one lap is a whole loop of samples.
    car.progress = near.index - track.samples;
    return car;
  });
  race.player = race.cars[0];
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 3.6;
  race.time = 0;
  race.lapStart = 0;
  race.lastLapMs = 0;
  race.bestLapMs = 0;
  race.events = 0;
  return race;
}

/** Live order, best progress first. */
export function standings(race) {
  return [...race.cars].sort((a, b) => b.progress - a.progress);
}

/** Where the player sits right now, 1-based. */
export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

/** Milliseconds as M:SS.mmm. */
export function formatTime(ms) {
  if (!ms && ms !== 0) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Move the race one step. `drive` is the player's input; the AI drives the
 * rest. During the countdown the cars hold still. Returns an event mask.
 */
export function stepWorld(race, drive, dt = STEP) {
  let events = 0;
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.time = 0;
      race.lapStart = 0;
    }
    return 0;
  }
  if (race.phase === PHASE_DONE) return 0;
  race.time += dt;

  const playerProgress = race.player.progress;
  for (const car of race.cars) {
    const input = car.isPlayer
      ? drive
      : driveAI(car, race.track, RIVALS[car.number - 2] ?? null, playerProgress);
    stepCar(car, input, race.track, dt);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }

  // Lap and sector tracking, from centreline progress.
  const n = race.track.samples;
  const sectors = [
    0,
    sectorIndex(race.track, 0.25),
    sectorIndex(race.track, 0.5),
    sectorIndex(race.track, 0.75),
  ];
  for (const car of race.cars) {
    // Progress grows by the sample delta, wrapped across the line.
    let delta = car.sample - (car.lastSample ?? car.sample);
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    car.lastSample = car.sample;
    car.progress += delta;
    const sector = sectors.filter((s) => car.sample >= s).length - 1;
    if (sector > car.sector) car.sector = sector;
    // A lap counts when progress passes the next whole loop, having visited
    // every sector (so sitting on the line cannot farm laps).
    if (Math.floor(car.progress / n) > car.lap && car.sector >= 3) {
      car.lap += 1;
      car.sector = 0;
      if (car.isPlayer) {
        const lapMs = (race.time - race.lapStart) * 1000;
        race.lastLapMs = lapMs;
        if (!race.bestLapMs || lapMs < race.bestLapMs) race.bestLapMs = lapMs;
        race.lapStart = race.time;
        events |= EVENT_LAP;
      }
    }
    if (car.scrape && car.isPlayer) events |= EVENT_SCRAPE;
  }

  const player = race.player;
  if (player.lap >= LAPS && !player.finished) {
    player.finished = true;
    player.finishTime = race.time * 1000;
    race.phase = PHASE_DONE;
    events |= EVENT_FINISH;
  }
  // Rivals bank their finish times once they cross, for the results board.
  for (const car of race.cars) {
    if (!car.isPlayer && car.lap >= LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = race.time * 1000;
    }
  }
  race.events = events;
  return events;
}
