// Sunset Strikers — configuration: pitch, teams, timings, colours.
// One place for every number the other modules share, so tuning the game
// never means hunting through the physics or the renderer.
export const VIEW = { width: 1280, height: 720 };

// The pitch lives inside the stands; goals sit on its left and right ends.
export const PITCH = {
  x: 96,
  y: 104,
  width: 1088,
  height: 512,
  goalHalf: 56, // half-height of the goal mouth
  goalDepth: 26, // how far the net sticks out past the line
};

export const MATCH_SECONDS = 120; // one half, two minutes, then full time
export const COUNTDOWN_SECONDS = 3;
export const GOAL_CELEBRATION_SECONDS = 3;

export const BALL = {
  radius: 8,
  friction: 0.4, // velocity lost per second (fraction)
  maxSpeed: 980,
  dribbleDistance: 20, // ball sits this far ahead of its carrier
  captureRadius: 22, // a free ball this close can be trapped
  captureSpeed: 620, // ...only while it travels slower than this (passes trap, shots fly through)
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 2600,
  friction: 5.2,
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 14,
  sprintFloor: 18, // below this, sprint is locked out until recovered
};

export const SHOOT = {
  minPower: 420,
  maxPower: 880,
  chargeSeconds: 0.7, // hold SPACE this long for a full-power shot
  maxAimError: 0.16, // radians of wobble on a weak shot
};

export const PASS = {
  speed: 560,
  leadSeconds: 0.25, // aim ahead of a running receiver
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'Ember Foxes',
    short: 'FOX',
    kit: '#e8442e',
    kitDark: '#a11f14',
    trim: '#ffd23e',
    attackX: 1, // attacks the right-hand goal
  },
  away: {
    id: 'away',
    name: 'Harbour Gulls',
    short: 'GULL',
    kit: '#2b6fe0',
    kitDark: '#173f8f',
    trim: '#7fe3ff',
    attackX: -1, // attacks the left-hand goal
  },
};

// 5-a-side: one goalkeeper and four outfield players, in a 1-2-1 shape.
// Formation spots are fractions of the pitch (0..1 across, 0..1 down),
// measured from the team's own goal, so the same table serves both sides.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.3, y: 0.28 },
  { role: 'DF', x: 0.3, y: 0.72 },
  { role: 'MF', x: 0.58, y: 0.38 },
  { role: 'FW', x: 0.62, y: 0.62 },
];

export const STRIPES = 12; // mowing stripes across the pitch
export const CROWD_ROWS = 3; // rows of crowd dots along each stand
