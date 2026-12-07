// The brains: how each player decides where to run, when to pass and when
// to shoot. The same module drives the opponents, the teammates, and the
// autopilot that plays the human side in the screenshot scenes.
import { FORMATION, PITCH } from './config.js';
import { distance } from './random.js';
import { attackGoalX, nearestPlayer, ownGoalX, passBall, shootBall } from './physics.js';

/** Formation spot for a player, shifted toward the ball (the team shape follows play). */
function formationSpot(world, player) {
  const team = player.team === 'home' ? world.home : world.away;
  const slot = team.indexOf(player);
  const spot = FORMATION[slot];
  const attackSign = player.team === 'home' ? 1 : -1;
  const fx = attackSign > 0 ? spot.x : 1 - spot.x;
  const ballPull = 0.22;
  const bx = (world.ball.x - (PITCH.x + PITCH.width / 2)) / PITCH.width;
  const by = (world.ball.y - (PITCH.y + PITCH.height / 2)) / PITCH.height;
  let x = PITCH.x + (fx + bx * ballPull) * PITCH.width;
  let y = PITCH.y + (spot.y + by * ballPull * 0.6) * PITCH.height;
  return { x, y };
}

/** The goalkeeper: stand on the line, shuffle with the ball, rush a close ball. */
function keeperTarget(world, player) {
  const ball = world.ball;
  const goalX = ownGoalX(player.team);
  const centre = PITCH.y + PITCH.height / 2;
  const ballDist = distance(ball.x, ball.y, goalX, centre);
  const toward = player.team === 'home' ? 1 : -1;
  let x = goalX + toward * 26;
  // Shade toward the middle as the ball nears shooting range: most shots
  // come back across the keeper, so the line is the place to be.
  const shade = ballDist < 320 ? 0.35 : 0.7;
  let y = centre + (ball.y - centre) * shade;
  if (ballDist < 150 && !ball.carrier) {
    x = ball.x - toward * 10;
    y = ball.y;
  }
  if (ball.carrier && ball.carrier.team === player.team) {
    x = goalX + toward * 26;
    y = centre;
  }
  // Dive: a fast free ball heading for our goal gets a sprint to its crossing point.
  if (!ball.carrier && Math.hypot(ball.vx, ball.vy) > 300) {
    const closing = (goalX - ball.x) * ball.vx;
    if (closing > 0) {
      const t = (goalX - ball.x) / ball.vx;
      if (t > 0 && t < 0.9) {
        const yAt = ball.y + ball.vy * t;
        if (Math.abs(yAt - centre) < PITCH.goalHalf + 30 && ball.z < 40) {
          player.sprinting = true;
          return { x: goalX + toward * 14, y: yAt };
        }
      }
    }
  }
  player.sprinting = false;
  return { x, y };
}

/** The best teammate to pass to: ahead of the carrier, in space, toward goal. */
export function bestPassTarget(world, carrier) {
  const team = carrier.team === 'home' ? world.home : world.away;
  const goalX = attackGoalX(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team) {
    if (mate === carrier || mate.role === 'GK') continue;
    const forward = (mate.x - carrier.x) * (carrier.team === 'home' ? 1 : -1);
    const dist = distance(carrier.x, carrier.y, mate.x, mate.y);
    if (dist < 40 || dist > 520) continue;
    const opponents = carrier.team === 'home' ? world.away : world.home;
    const nearestFoe = nearestPlayer(opponents, mate.x, mate.y, null);
    const space = nearestFoe ? distance(nearestFoe.x, nearestFoe.y, mate.x, mate.y) : 300;
    const goalProgress = (mate.x - carrier.x) * (carrier.team === 'home' ? 1 : -1);
    const score = forward * 0.6 + space * 0.8 + goalProgress * 0.5 - Math.abs(mate.y - carrier.y) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Should this carrier shoot? Close in, or central with a clear lane. */
function shouldShoot(world, carrier) {
  const goalX = attackGoalX(carrier.team);
  const dist = distance(carrier.x, carrier.y, goalX, PITCH.y + PITCH.height / 2);
  if (dist < 180) return true;
  if (dist > 320) return false;
  const opponents = carrier.team === 'home' ? world.away : world.home;
  const between = opponents.filter(
    (foe) => Math.abs(foe.x - carrier.x) < Math.abs(goalX - carrier.x) && distance(foe.x, foe.y, carrier.x, carrier.y) < 120,
  );
  // A longer shot needs a clear lane and a central angle.
  const central = Math.abs(carrier.y - (PITCH.y + PITCH.height / 2)) < 120;
  return between.length === 0 && central;
}

/**
 * Decide one AI player's target and actions for this frame.
 * `carrier` is the ball carrier (or null); `presser` is the closest hunter.
 */
export function decidePlayer(world, player, carrier, presser) {
  const ball = world.ball;
  const myTeam = player.team === 'home' ? world.home : world.away;
  const foes = player.team === 'home' ? world.away : world.home;

  if (player.role === 'GK') {
    // With the ball, the keeper distributes: pick a teammate up the pitch.
    if (carrier === player) {
      player.targetX = player.x;
      player.targetY = player.y;
      return { pass: true, shoot: 0 };
    }
    const target = keeperTarget(world, player);
    player.targetX = target.x;
    player.targetY = target.y;
    return { pass: false, shoot: 0 };
  }

  if (carrier === player) {
    // With the ball: dribble at goal, shoot when it is on, else pass under pressure.
    const goalX = attackGoalX(player.team);
    const goalY = PITCH.y + PITCH.height / 2;
    player.targetX = goalX;
    player.targetY = goalY + (player.y - goalY) * 0.4;
    const hunter = nearestPlayer(foes, player.x, player.y, null);
    const hunterDist = hunter ? distance(hunter.x, hunter.y, player.x, player.y) : Infinity;
    // Sprint with the ball: a carrier who slows down gets caught and tackled.
    player.sprinting = true;
    if (shouldShoot(world, player)) return { pass: false, shoot: 0.85 };
    if (hunterDist < 60) {
      return { pass: true, shoot: 0 };
    }
    return { pass: false, shoot: 0 };
  }

  if (carrier && carrier.team === player.team) {
    // Teammate has it: hold a support spot, ready for the pass.
    const spot = formationSpot(world, player);
    player.targetX = spot.x;
    player.targetY = spot.y;
    return { pass: false, shoot: 0 };
  }

  if (!carrier) {
    // Loose ball: the closest hunter goes, the rest hold shape.
    if (presser === player) {
      player.targetX = ball.x;
      player.targetY = ball.y;
      player.sprinting = true;
    } else {
      const spot = formationSpot(world, player);
      player.targetX = spot.x;
      player.targetY = spot.y;
      player.sprinting = false;
    }
    return { pass: false, shoot: 0 };
  }

  // Defending: the closest hunter presses, the rest get goal-side.
  if (presser === player) {
    player.targetX = ball.x;
    player.targetY = ball.y;
    player.sprinting = true;
  } else {
    const spot = formationSpot(world, player);
    const goalX = ownGoalX(player.team);
    player.targetX = (spot.x + goalX) / 2;
    player.targetY = (spot.y + ball.y) / 2;
    player.sprinting = false;
  }
  return { pass: false, shoot: 0 };
}

/** Run the AI for every non-controlled player, and act on pass/shoot choices. */
export function stepAi(world, controlled) {
  const ball = world.ball;
  const carrier = ball.carrier;
  const homePresser = carrier ? nearestPlayer(world.home, ball.x, ball.y, carrier) : nearestPlayer(world.home, ball.x, ball.y, null);
  const awayPresser = carrier ? nearestPlayer(world.away, ball.x, ball.y, carrier) : nearestPlayer(world.away, ball.x, ball.y, null);

  for (const player of world.players) {
    if (player === controlled) continue;
    const presser = player.team === 'home' ? homePresser : awayPresser;
    const action = decidePlayer(world, player, carrier, presser);
    if (action.pass && carrier === player) {
      const target = bestPassTarget(world, player);
      if (target) passBall(world, player, target, 0.25);
    } else if (action.shoot > 0 && carrier === player) {
      shootBall(world, player, action.shoot);
    }
  }
}

/**
 * Autopilot for the human-controlled player, used by the screenshot scenes:
 * chase the ball, dribble at goal, pass under pressure, shoot when it is on.
 * Returns { move, sprint, shoot, pass } for the main loop to apply.
 */
export function autopilotControl(world, player) {
  const ball = world.ball;
  const carrier = ball.carrier;
  const foes = player.team === 'home' ? world.away : world.home;
  if (carrier === player) {
    const action = decidePlayer(world, player, carrier, player);
    if (action.shoot > 0) return { move: { x: 0, y: 0 }, sprint: false, shoot: action.shoot, pass: false };
    if (action.pass) {
      const target = bestPassTarget(world, player);
      if (target) return { move: { x: 0, y: 0 }, sprint: false, shoot: 0, pass: target };
    }
    const goalX = attackGoalX(player.team);
    const dx = goalX - player.x;
    const dy = PITCH.y + PITCH.height / 2 - player.y;
    const len = Math.hypot(dx, dy) || 1;
    return { move: { x: dx / len, y: dy / len }, sprint: true, shoot: 0, pass: false };
  }
  // No ball: run at it, or hold shape when a teammate has it.
  let tx;
  let ty;
  if (!carrier) {
    tx = ball.x;
    ty = ball.y;
  } else if (carrier.team === player.team) {
    const spot = formationSpot(world, player);
    tx = spot.x;
    ty = spot.y;
  } else {
    tx = ball.x;
    ty = ball.y;
  }
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy) || 1;
  const sprint = !carrier || carrier === player;
  return { move: { x: dx / len, y: dy / len }, sprint, shoot: 0, pass: false };
}
