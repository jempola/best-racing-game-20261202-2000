// Ember Coast GP — constants: world size, physics, cars, race rules.
// Everything tunable lives here so the other files stay small and single-purpose.

/** Fixed simulation step, seconds. The loop runs the world in these slices. */
export const STEP = 1 / 60;
/** Race length in laps. */
export const LAPS = 3;
/** Cars on the grid, player included. */
export const CAR_COUNT = 6;
/** Half the road width, world units. */
export const ROAD_HALF = 58;
/** localStorage key for the best lap. */
export const BEST_KEY = 'ember-coast-gp-best-lap-ms';

/** World bounds used for the pre-rendered ground layer. */
export const WORLD = { minX: -900, minY: -1350, width: 1900, height: 1550 };

/**
 * The circuit centreline, clockwise from the start line. The points sit on
 * a perturbed ellipse around (320, -560), so the loop is star-shaped and
 * the road can never fold back on itself (checked by scripts/check-track.mjs):
 * a long southern start straight along the coast, a fast right side, a
 * kinked northern edge and a technical left side.
 */
export const TRACK_POINTS = [
  [0, 0], [245, -126], [489, -209], [704, -371], [774, -609], [632, -823],
  [390, -928], [190, -985], [0, -1080], [-275, -1153], [-568, -1073],
  [-708, -849], [-666, -609], [-552, -422], [-420, -266], [-236, -144],
];

/** How many samples the spline is cut into (also the progress scale). */
export const TRACK_SAMPLES = 720;

/**
 * The three cars the player can pick. They really do drive differently:
 * Falcon is fastest on the straight, Badger grips and launches, Comet sits
 * between them. AI drivers use the same three bodies.
 */
export const CARS = [
  {
    id: 'comet', name: 'Comet GT', blurb: 'Balanced all-rounder',
    color: '#e8442e', dark: '#8f1d10', topSpeed: 335, accel: 235, grip: 3.4, brake: 420,
  },
  {
    id: 'falcon', name: 'Falcon S', blurb: 'Top speed, loose tail',
    color: '#2e7de8', dark: '#123f7d', topSpeed: 365, accel: 205, grip: 3.0, brake: 390,
  },
  {
    id: 'badger', name: 'Badger R', blurb: 'Grips, launches hard',
    color: '#f2a007', dark: '#8a5c00', topSpeed: 315, accel: 265, grip: 4.1, brake: 460,
  },
];

/** AI field: name, car body and skill (top-speed factor, corner nerve). */
export const RIVALS = [
  { name: 'Mara Voss', car: 1, skill: 0.985, nerve: 0.96 },
  { name: 'Ito Ren', car: 0, skill: 0.965, nerve: 0.92 },
  { name: 'Petra Kova', car: 2, skill: 0.945, nerve: 0.90 },
  { name: 'Sam Okafor', car: 0, skill: 0.925, nerve: 0.86 },
  { name: 'Lena Brandt', car: 1, skill: 0.905, nerve: 0.84 },
];

/** Player display name on the results board. */
export const PLAYER_NAME = 'You';

/** Speed shown on the HUD: world units per second become km/h. */
export const KMH = 0.55;
