// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title
// (with car pick), play, paused and results.
//
// ?seed=N fixes the track decorations and the grid. ?shot=start|play|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_SCRAPE, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_LEFT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_RIGHT, createInput } from './input.js';
import { carCardRects, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);
let carIndex = 0;
let world = createWorld(createRandom(seed), carIndex);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint() {
    renderer.draw(world, { screen: scene.screen, carIndex, bestMs: best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastLit = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world = resetWorld(world, carIndex);
    accumulator = 0;
    lastLit = 0;
    screen = SCREEN_PLAY;
    announce('Green light in three, two, one.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    if (world.bestLapMs && (!best || world.bestLapMs < best)) {
      best = world.bestLapMs;
      saveBest(best);
    }
    announce(`Finished. Press R to race again.`);
  }

  function handleActions() {
    let actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (click) audio.unlock();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_LEFT) carIndex = (carIndex + CARS.length - 1) % CARS.length;
      if (actions & ACTION_RIGHT) carIndex = (carIndex + 1) % CARS.length;
      if (click) {
        const rects = carCardRects(window.innerWidth, window.innerHeight);
        const hit = rects.findIndex((r) => click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h);
        if (hit >= 0) {
          carIndex = hit;
          actions &= ~ACTION_CONFIRM; // picking a car must not also start the race
        } else {
          startRace();
          return;
        }
      }
      if (actions & ACTION_CONFIRM) startRace();
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        startRace();
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM) || click) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      } else if (actions & ACTION_RESTART) {
        startRace();
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & (ACTION_RESTART | ACTION_CONFIRM) || click) startRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      const prevCountdown = Math.ceil(world.countdown / 1.2);
      while (accumulator >= STEP) {
        const events = stepWorld(world, input.drive(), STEP);
        renderer.noteStep(world);
        accumulator -= STEP;
        if (events & EVENT_FINISH) {
          finishRace();
          break;
        }
        if (events & EVENT_SCRAPE) audio.thud();
      }
      const lit = world.phase === 'countdown'
        ? Math.max(0, Math.min(3, 3 - Math.floor(world.countdown / 1.2)))
        : 3;
      if (lit > lastLit) audio.countdownBeep(lit);
      lastLit = lit;
      audio.update(world.player.speed, world.player.drifting, world.phase === 'racing');
    } else {
      accumulator = 0;
      audio.update(0, false, false);
    }
    renderer.draw(world, { screen, carIndex, bestMs: best });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Coast GP. Pick a car, then press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
