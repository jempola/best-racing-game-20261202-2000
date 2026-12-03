// Keyboard and mouse. Keys are read as a held set every frame; actions
// (confirm, pause, restart, mute, car pick) are edge-triggered and consumed
// once by takeActions(). Clicks report their canvas position for menus.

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
  const held = new Set();
  let queued = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.key);
    const action = KEY_ACTIONS[event.key];
    if (action) {
      queued |= action;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.key);
  });
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    click = { x: event.clientX, y: event.clientY };
    queued |= ACTION_CONFIRM;
  });

  function has(...keys) {
    return keys.some((k) => held.has(k));
  }

  return {
    /** This frame's driving input for the player car. */
    drive() {
      return {
        throttle: has('ArrowUp', 'w', 'W') ? 1 : 0,
        brake: has('ArrowDown', 's', 'S') ? 1 : 0,
        steer: (has('ArrowLeft', 'a', 'A') ? -1 : 0) + (has('ArrowRight', 'd', 'D') ? 1 : 0),
        drift: has(' '),
      };
    },
    /** Edge-triggered actions since the last call, then cleared. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** The latest click position (canvas CSS pixels), then cleared. */
    takeClick() {
      const at = click;
      click = null;
      return at;
    },
  };
}
