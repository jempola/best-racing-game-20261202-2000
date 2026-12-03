// Ember Coast GP — every tunable number in one place. Nothing else in the
// game hard-codes a size, a speed or a rule; this file is the single source
// of truth for all of it.

/** One fixed physics tick, in seconds. */
export const STEP = 1 / 60;

/** How many laps make a race. */
export const LAPS = 3;

/** Cars on the grid, counting the player. */
export const CAR_COUNT = 6;

/** Half the width of the road, in world units. */
export const ROAD_HALF = 58;

/** localStorage key where the best lap is remembered. */
export const BEST_KEY = 'ember-coast-gp-best-lap-ms';

/** The rectangle the pre-painted ground covers. */
export const WORLD = { minX: -900, minY: -1350, width: 1900, height: 1550 };

/**
 * Centreline of the circuit, running clockwise from the start line. The
 * points trace a wobbly ellipse centred near (320, -560), so the loop is
 * star-shaped and the road can never cross itself (a checker script proves
 * it): a long start straight along the south coast, a quick right-hand side,
 * a kinked northern edge and a fiddly left-hand side.
 */
export const TRACK_POINTS = [
  [0, 0],
  [245, -126],
  [489, -209],
  [704, -371],
  [774, -609],
  [632, -823],
  [390, -928],
  [190, -985],
  [0, -1080],
  [-275, -1153],
  [-568, -1073],
  [-708, -849],
  [-666, -609],
  [-552, -422],
  [-420, -266],
  [-236, -144],
];

/** Samples the spline is chopped into; also the unit of race progress. */
export const TRACK_SAMPLES = 720;

/**
 * The three bodies the player can choose. They genuinely handle differently:
 * the Falcon is quickest in a straight line, the Badger grips and jumps off
 * the line, the Comet sits in the middle. The AI field drives these same
 * three bodies.
 */
export const CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    blurb: 'Balanced all-rounder',
    color: '#e8442e',
    dark: '#8f1d10',
    topSpeed: 335,
    accel: 235,
    grip: 3.4,
    brake: 420,
  },
  {
    id: 'falcon',
    name: 'Falcon S',
    blurb: 'Top speed, loose tail',
    color: '#2e7de8',
    dark: '#123f7d',
    topSpeed: 365,
    accel: 205,
    grip: 3.0,
    brake: 390,
  },
  {
    id: 'badger',
    name: 'Badger R',
    blurb: 'Grips, launches hard',
    color: '#f2a007',
    dark: '#8a5c00',
    topSpeed: 315,
    accel: 265,
    grip: 4.1,
    brake: 460,
  },
];

/** The rival field: name, which body they drive, skill and nerve. */
export const RIVALS = [
  { name: 'Mara Voss', car: 1, skill: 0.985, nerve: 0.96 },
  { name: 'Ito Ren', car: 0, skill: 0.965, nerve: 0.92 },
  { name: 'Petra Kova', car: 2, skill: 0.945, nerve: 0.90 },
  { name: 'Sam Okafor', car: 0, skill: 0.925, nerve: 0.86 },
  { name: 'Lena Brandt', car: 1, skill: 0.905, nerve: 0.84 },
];

/** How the player is named on the results board. */
export const PLAYER_NAME = 'You';

/** Convert world-units-per-second into the km/h shown on the HUD. */
export const KMH = 0.55;
