// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by
// the same AI that drives the rivals, so the frame is what a short game
// really looks like — and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { driveAI } from './ai.js';
import { stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 52;
const END_LIMIT_SECONDS = 420;

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the grid before the lights, play: mid-race on lap 2 in the pack,
 * end: the results board after the player takes the flag.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'end') {
    // Let the title camera settle over the grid.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      stepWorld(world, { throttle: 0, brake: 0, steer: 0, drift: false });
    }
    return { screen: SCREEN_TITLE };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = stepWorld(world, driveAI(world.player, world.track, null), STEP);
    // Play scene: a few seconds into lap 2, so the field is at speed and
    // spread out instead of bunched on the start line.
    if (name === 'play' && world.player.lap >= 1 && world.time - world.lapStart > 8) break;
    if (events & EVENT_FINISH) break;
  }
  if (name === 'end' && world.phase !== 'done') {
    // The autopilot should have finished; if it has not, the results board
    // still shows the race as it stands rather than a broken frame.
    return { screen: SCREEN_PLAY };
  }
  return { screen: name === 'end' ? SCREEN_OVER : SCREEN_PLAY };
}
