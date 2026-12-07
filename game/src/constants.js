// Pocket Pitch — shared constants: pitch geometry, team identities, tuning.
// One job: every magic number the rest of the game agrees on lives here.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The pitch rect on the canvas; the crowd stands fill the margins around it.
export const PITCH = { x: 96, y: 84, w: 1088, h: 552 };
export const GOAL_HALF = 52; // half-height of the goal mouth, in pitch pixels
export const GOAL_DEPTH = 18; // how far the net sticks out past the goal line

export const PLAYER_RADIUS = 15;
export const BALL_RADIUS = 8;

export const TEAM_HOME = {
  id: 'home',
  name: 'Ember Foxes',
  short: 'FOX',
  jersey: '#e23b3b',
  trim: '#ffd23e',
  skin: '#f2c89b',
  number: '#ffffff',
};

export const TEAM_AWAY = {
  id: 'away',
  name: 'Harbor Herons',
  short: 'HER',
  jersey: '#2b6fe3',
  trim: '#8fd6ff',
  skin: '#8a5a3b',
  number: '#ffffff',
};

// Match shape: two halves, each HALF_SECONDS of real time. The on-screen clock
// maps real seconds onto a 45-minute half, so a full match reads 90:00.
export const HALF_SECONDS = 90;
export const MATCH_HALF_MINUTES = 45;

// Player tuning (pixels per second, stamina in 0..100).
export const PLAYER = {
  walkSpeed: 205,
  sprintSpeed: 295,
  sprintDrain: 26, // stamina per second while sprinting
  sprintRegen: 15, // stamina per second while not sprinting
  accel: 1500,
  friction: 900,
  tackleCooldown: 1.6,
  tackleLunge: 430,
  tackleRange: 34,
};

// Ball tuning.
export const BALL = {
  friction: 150, // ground friction, px/s^2
  maxSpeed: 980,
  dribbleOffset: 24, // ball sits this far ahead of its carrier
  shootMin: 420,
  shootMax: 880,
  passSpeed: 520,
  gravity: 1500, // pulls the ball's height (z) back to the ground
};

// Difficulty presets, picked on the title screen.
export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.82, aiReact: 0.55, keeperSave: 0.22, aiShoot: 0.5 },
  pro: { label: 'Pro', aiSpeed: 0.95, aiReact: 0.8, keeperSave: 0.38, aiShoot: 0.85 },
  legend: { label: 'Legend', aiSpeed: 1.08, aiReact: 1.0, keeperSave: 0.55, aiShoot: 1.2 },
};
export const DIFFICULTY_ORDER = ['amateur', 'pro', 'legend'];

// Formation home spots, as fractions of the pitch (x from the team's own goal).
// Roles: GK, DF, DF, MF, FW. The home team attacks right; the away team attacks left.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.48, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

// Deterministic RNG (mulberry32) so screenshot presets are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
