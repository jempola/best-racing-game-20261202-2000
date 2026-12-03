// Seeded random numbers (mulberry32). The track decorations, the AI grid
// shuffle and the screenshot scenes all draw from one seed, so the same seed
// always builds the same race — and the same screenshots.

/** Make a random function from a 32-bit seed. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [min, max] from a random function. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Pick one item of an array from a random function. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
