// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints whatever is there. Four screens: title (with car pick),
// play, paused and results.
//
// ?seed=N pins the decorations and the grid. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_SCRAPE, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_LEFT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_RIGHT, createInput } from './input.js';
import { carCardRects, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_CATCHUP = 0.25;

const query = new URLSearchParams(window.location.search);
const shotName = query.get('shot');
const seedText = Number.parseInt(query.get('seed') ?? '', 10);
const seed = Number.isInteger(seedText) ? seedText : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);
let picked = 0;
let race = createWorld(createRandom(seed), picked);

function loadBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function storeBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

function playShot(name) {
  const scene = stageShot(name, race);
  const best = loadBest();
  let painted = 0;
  function paint() {
    renderer.draw(race, { screen: scene.screen, carIndex: picked, bestMs: best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function playGame() {
  const input = createInput(canvas);
  let view = SCREEN_TITLE;
  let best = loadBest();
  let bank = 0;
  let prev = performance.now();
  let litCount = 0;

  function say(message) {
    status.textContent = message;
  }

  function beginRace() {
    audio.unlock();
    race = resetWorld(race, picked);
    bank = 0;
    litCount = 0;
    view = SCREEN_PLAY;
    say('Green light in three, two, one.');
  }

  function endRace() {
    view = SCREEN_OVER;
    if (race.bestLapMs && (!best || race.bestLapMs < best)) {
      best = race.bestLapMs;
      storeBest(best);
    }
    say(`Finished. Press R to race again.`);
  }

  function handleInput() {
    let actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (click) audio.unlock();
    if (view === SCREEN_TITLE) {
      if (actions & ACTION_LEFT) picked = (picked + CARS.length - 1) % CARS.length;
      if (actions & ACTION_RIGHT) picked = (picked + 1) % CARS.length;
      if (click) {
        const rects = carCardRects(window.innerWidth, window.innerHeight);
        const hit = rects.findIndex((r) => click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h);
        if (hit >= 0) {
          picked = hit;
          actions &= ~ACTION_CONFIRM; // picking a car must not also start the race
        } else {
          beginRace();
          return;
        }
      }
      if (actions & ACTION_CONFIRM) beginRace();
    } else if (view === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        view = SCREEN_PAUSED;
        say('Paused.');
      } else if (actions & ACTION_RESTART) {
        beginRace();
      }
    } else if (view === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM) || click) {
        view = SCREEN_PLAY;
        say('Racing.');
      } else if (actions & ACTION_RESTART) {
        beginRace();
      }
    } else if (view === SCREEN_OVER) {
      if (actions & (ACTION_RESTART | ACTION_CONFIRM) || click) beginRace();
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    bank += Math.min((now - prev) / 1000, MAX_CATCHUP);
    prev = now;
    handleInput();
    if (view === SCREEN_PLAY) {
      while (bank >= STEP) {
        const events = stepWorld(race, input.drive(), STEP);
        renderer.noteStep(race);
        bank -= STEP;
        if (events & EVENT_FINISH) {
          endRace();
          break;
        }
        if (events & EVENT_SCRAPE) audio.thud();
      }
      const lit = race.phase === 'countdown'
        ? Math.max(0, Math.min(3, 3 - Math.floor(race.countdown / 1.2)))
        : 3;
      if (lit > litCount) audio.countdownBeep(lit);
      litCount = lit;
      audio.update(race.player.speed, race.player.drifting, race.phase === 'racing');
    } else {
      bank = 0;
      audio.update(0, false, false);
    }
    renderer.draw(race, { screen: view, carIndex: picked, bestMs: best });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && view === SCREEN_PLAY) {
      view = SCREEN_PAUSED;
      say('Paused.');
    }
  });

  say('Ember Coast GP. Pick a car, then press Enter or click to start.');
  requestAnimationFrame(tick);
}

if (shotName) playShot(shotName);
else playGame();
