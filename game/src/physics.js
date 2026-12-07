// The world: the pitch, the ball and the ten players, and how they move.
// Physics only — no decisions here (those live in ai.js) and no drawing.
import { BALL, FORMATION, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';
import { clamp, distance, makeRng, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;

function makePlayer(team, slot, formation) {
  const spot = formation[slot];
  return {
    team: team.id,
    role: spot.role,
    number: slot + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team.attackX,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    targetX: 0,
    targetY: 0,
    hasBall: false,
  };
}

function placeTeam(players, team, formation, attackSign) {
  for (let i = 0; i < players.length; i += 1) {
    const player = players[i];
    const spot = formation[i];
    const fx = attackSign > 0 ? spot.x : 1 - spot.x;
    player.x = PITCH.x + fx * PITCH.width;
    player.y = PITCH.y + spot.y * PITCH.height;
    player.vx = 0;
    player.vy = 0;
    player.faceX = attackSign;
    player.faceY = 0;
    player.stamina = PLAYER.staminaMax;
    player.hasBall = false;
  }
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const home = FORMATION.map((_, i) => makePlayer(TEAMS.home, i, FORMATION));
  const away = FORMATION.map((_, i) => makePlayer(TEAMS.away, i, FORMATION));
  const world = {
    rng,
    seed,
    time: 0, // seconds of match clock elapsed
    timeLeft: MATCH_SECONDS,
    scoreHome: 0,
    scoreAway: 0,
    players: [...home, ...away],
    home,
    away,
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carrier: null },
    possession: 'home', // last team to touch the ball
    possessionTime: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    controlled: home[4], // the player starts as the home forward
    goalFlash: 0, // seconds left on the goal celebration
    lastGoalTeam: null,
  };
  resetPositions(world);
  return world;
}

/** Everyone back to their formation spots, ball on the centre spot. */
export function resetPositions(world) {
  placeTeam(world.home, TEAMS.home, FORMATION, 1);
  placeTeam(world.away, TEAMS.away, FORMATION, -1);
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.carrier = null;
  world.possession = 'home';
}

/** Goal line x for the goal a team attacks (home attacks right). */
export function attackGoalX(teamId) {
  return teamId === 'home' ? PITCH.x + PITCH.width : PITCH.x;
}

export function ownGoalX(teamId) {
  return teamId === 'home' ? PITCH.x : PITCH.x + PITCH.width;
}

function goalMouthY() {
  const centre = PITCH.y + PITCH.height / 2;
  return { top: centre - PITCH.goalHalf, bottom: centre + PITCH.goalHalf };
}

/** Move one player toward its target at up to `speed`, with acceleration. */
export function steerPlayer(player, dt, speed) {
  const dx = player.targetX - player.x;
  const dy = player.targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    player.vx *= Math.max(0, 1 - PLAYER.friction * dt);
    player.vy *= Math.max(0, 1 - PLAYER.friction * dt);
  } else {
    player.vx += (dx / dist) * PLAYER.accel * dt;
    player.vy += (dy / dist) * PLAYER.accel * dt;
    const v = Math.hypot(player.vx, player.vy);
    if (v > speed) {
      player.vx = (player.vx / v) * speed;
      player.vy = (player.vy / v) * speed;
    }
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.x - PITCH.goalDepth - 6, PITCH.x + PITCH.width + PITCH.goalDepth + 6);
  player.y = clamp(player.y, PITCH.y - 4, PITCH.y + PITCH.height + 4);
  if (Math.hypot(player.vx, player.vy) > 20) {
    player.faceX = player.vx / Math.hypot(player.vx, player.vy);
    player.faceY = player.vy / Math.hypot(player.vx, player.vy);
  }
}

/** Sprinting drains stamina; walking restores it. Returns true if sprinting. */
export function spendStamina(player, dt, wantSprint) {
  const canSprint = player.stamina > PLAYER.sprintFloor;
  player.sprinting = wantSprint && canSprint;
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }
  return player.sprinting;
}

/** Speed of a player right now: tired legs run slower; a diving keeper is quickest. */
export function playerSpeed(player, sprinting) {
  const tired = 0.82 + 0.18 * (player.stamina / PLAYER.staminaMax);
  if (player.role === 'GK' && sprinting) return 430;
  return (sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * tired;
}

/**
 * Kick the ball from `from` toward (`tx`, `ty`) at `power`.
 * `lift` gives the shot height, so a shot visibly rises off the turf.
 */
export function kickBall(world, from, tx, ty, power, lift) {
  const ball = world.ball;
  const dx = tx - from.x;
  const dy = ty - from.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  ball.vx = (dx / dist) * power;
  ball.vy = (dy / dist) * power;
  ball.vz = lift;
  ball.z = 0;
  ball.carrier = null;
  from.hasBall = false;
  world.possession = from.team;
}

/** Pass to a teammate, aiming a little ahead of their run. */
export function passBall(world, from, receiver, leadSeconds) {
  const tx = receiver.x + receiver.vx * leadSeconds;
  const ty = receiver.y + receiver.vy * leadSeconds;
  kickBall(world, from, tx, ty, 560, 0);
  world.passes[from.team] += 1;
}

/** Shoot at the goal the kicker attacks, with a little wobble on weak shots. */
export function shootBall(world, from, power) {
  const goalX = attackGoalX(from.team);
  const centre = PITCH.y + PITCH.height / 2;
  const error = range(world.rng, -1, 1) * (1 - power / 900) * 0.16;
  const ty = centre + Math.sin(error) * 220 + range(world.rng, -26, 26);
  const tx = goalX + (from.team === 'home' ? 30 : -30);
  kickBall(world, from, tx, ty, 430 + power * 470, 60 + power * 160);
  world.shots[from.team] += 1;
}

/** The nearest player of a team to a point, optionally excluding one player. */
export function nearestPlayer(players, x, y, exclude) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player === exclude) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** A free ball close and slow enough is trapped by the nearest player. */
function trapBall(world) {
  const ball = world.ball;
  if (ball.carrier || ball.z > 26) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  const catcher = nearestPlayer(world.players, ball.x, ball.y, null);
  if (!catcher) return;
  const dist = distance(catcher.x, catcher.y, ball.x, ball.y);
  // A goalkeeper in the way of a fast shot parries it: the ball is pushed
  // back up the pitch, away from the goal, and pops up so it cannot
  // dribble over the line behind the keeper.
  if (speed > BALL.captureSpeed) {
    if (catcher.role !== 'GK' || dist > 44) return;
    const upfield = catcher.team === 'home' ? 0 : Math.PI;
    const angle = upfield + range(world.rng, -0.85, 0.85);
    const out = speed * 0.45;
    ball.vx = Math.cos(angle) * out;
    ball.vy = Math.sin(angle) * out;
    ball.vz = 150;
    return;
  }
  if (dist > BALL.captureRadius) return;
  ball.carrier = catcher;
  catcher.hasBall = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  world.possession = catcher.team;
}

/** Step the ball: friction, height, walls, and the goal mouths. Returns an event. */
function stepBall(world, dt) {
  const ball = world.ball;
  if (ball.carrier) {
    const carrier = ball.carrier;
    ball.x = carrier.x + carrier.faceX * BALL.dribbleDistance;
    ball.y = carrier.y + carrier.faceY * BALL.dribbleDistance;
    ball.z = 0;
    return EVENT_NONE;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 900 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    ball.vz = 0;
  }
  const drag = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }

  const mouth = goalMouthY();
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;

  // A ball crossing a goal line inside the mouth, on the ground, is a goal.
  if (ball.x < left - 4 && inMouth && ball.z < 30) {
    world.scoreAway += 1;
    world.lastGoalTeam = 'away';
    return EVENT_GOAL_AWAY;
  }
  if (ball.x > right + 4 && inMouth && ball.z < 30) {
    world.scoreHome += 1;
    world.lastGoalTeam = 'home';
    return EVENT_GOAL_HOME;
  }
  // Otherwise the ball bounces off the boards, keeping the game flowing.
  if (ball.x < left + BALL.radius && !(inMouth && ball.vx < 0)) {
    ball.x = left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.72;
  }
  if (ball.x > right - BALL.radius && !(inMouth && ball.vx > 0)) {
    ball.x = right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.72;
  }
  if (ball.y < top + BALL.radius) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.72;
  }
  if (ball.y > bottom - BALL.radius) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }
  // A ball that flew into the net area but missed the mouth bounces back out.
  if (ball.x < left - 2 && !inMouth) {
    ball.x = left - 2;
    ball.vx = Math.abs(ball.vx) * 0.6;
  }
  if (ball.x > right + 2 && !inMouth) {
    ball.x = right + 2;
    ball.vx = -Math.abs(ball.vx) * 0.6;
  }
  // Backstop: a shot over the bar (too high to count) hits the netting and
  // drops back in, so the ball can never leave the world.
  if (ball.x < left - PITCH.goalDepth - 4) {
    ball.x = left - PITCH.goalDepth - 4;
    ball.vx = Math.abs(ball.vx) * 0.5;
  }
  if (ball.x > right + PITCH.goalDepth + 4) {
    ball.x = right + PITCH.goalDepth + 4;
    ball.vx = -Math.abs(ball.vx) * 0.5;
  }
  return EVENT_NONE;
}

/** One fixed step of the world. Returns an event (goal or none). */
export function stepWorld(world, dt) {
  for (const player of world.players) {
    steerPlayer(player, dt, playerSpeed(player, player.sprinting));
  }
  const event = stepBall(world, dt);
  trapBall(world);
  tackleCheck(world, dt);
  if (world.possession) {
    world.possessionTime[world.possession] += dt;
  }
  if (world.goalFlash > 0) world.goalFlash -= dt;
  return event;
}

/**
 * Pressing wins the ball: a defender glued to the carrier for a third of a
 * second knocks it loose. No tackling, no defending — and no fun.
 */
function tackleCheck(world, dt) {
  const carrier = world.ball.carrier;
  if (!carrier) {
    world.tackleClock = 0;
    return;
  }
  const foes = carrier.team === 'home' ? world.away : world.home;
  const hunter = nearestPlayer(foes, carrier.x, carrier.y, null);
  if (hunter && distance(hunter.x, hunter.y, carrier.x, carrier.y) < 24) {
    world.tackleClock = (world.tackleClock || 0) + dt;
    if (world.tackleClock > 0.35) {
      const angle = world.rng() * Math.PI * 2;
      world.ball.carrier = null;
      carrier.hasBall = false;
      world.ball.x = carrier.x + Math.cos(angle) * 20;
      world.ball.y = carrier.y + Math.sin(angle) * 20;
      world.ball.vx = Math.cos(angle) * 260;
      world.ball.vy = Math.sin(angle) * 260;
      world.tackleClock = 0;
    }
  } else {
    world.tackleClock = 0;
  }
}

/** Give the ball to the home forward for kick-off. */
export function kickoff(world, teamId) {
  resetPositions(world);
  const team = teamId === 'home' ? world.home : world.away;
  const forward = team[4];
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.carrier = forward;
  forward.hasBall = true;
  forward.x = PITCH.x + PITCH.width / 2 - 24 * (teamId === 'home' ? 1 : -1);
  forward.y = PITCH.y + PITCH.height / 2;
  world.controlled = teamId === 'home' ? world.home[4] : world.home[4];
  world.possession = teamId;
}
