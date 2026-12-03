// Keyboard and mouse. Held keys are read as a set every frame; actions
// (confirm, pause, restart, mute, car pick) are edge-triggered and spent
// once by takeActions(). Clicks report where they landed on the canvas,
// for the menus.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_LEFT = 16;
export const ACTION_RIGHT = 32;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  r: ACTION_RESTART,
  R: ACTION_RESTART,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
  ArrowLeft: ACTION_LEFT,
  a: ACTION_LEFT,
  A: ACTION_LEFT,
  ArrowRight: ACTION_RIGHT,
  d: ACTION_RIGHT,
  D: ACTION_RIGHT,
};

export function createInput(canvas) {
  const down = new Set();
  let pending = 0;
  let tap = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    down.add(event.key);
    const action = KEY_ACTIONS[event.key];
    if (action) {
      pending |= action;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    down.delete(event.key);
  });
  window.addEventListener('blur', () => down.clear());
  canvas.addEventListener('pointerdown', (event) => {
    tap = { x: event.clientX, y: event.clientY };
    pending |= ACTION_CONFIRM;
  });

  function pressed(...keys) {
    return keys.some((k) => down.has(k));
  }

  const api = {
    /** This frame's driving input for the player car. */
    drive() {
      const left = pressed('ArrowLeft', 'a', 'A') ? -1 : 0;
      const right = pressed('ArrowRight', 'd', 'D') ? 1 : 0;
      return {
        throttle: pressed('ArrowUp', 'w', 'W') ? 1 : 0,
        brake: pressed('ArrowDown', 's', 'S') ? 1 : 0,
        steer: left + right,
        drift: pressed(' '),
      };
    },
    /** Edge-triggered actions since the last call, then spent. */
    takeActions() {
      const actions = pending;
      pending = 0;
      return actions;
    },
    /** The latest click position (canvas CSS pixels), then spent. */
    takeClick() {
      const at = tap;
      tap = null;
      return at;
    },
  };
  return api;
}
