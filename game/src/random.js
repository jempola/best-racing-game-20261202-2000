// Deterministic dice (mulberry32). One seed feeds the track decorations,
// the shuffled grid and the screenshot scenes, so a given seed always
// produces the same race — and the same screenshots.

/** Build a `random()`-style function from one 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole number between min and max, inclusive, from a random function. */
export function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One random entry from an array, from a random function. */
export function randomPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
