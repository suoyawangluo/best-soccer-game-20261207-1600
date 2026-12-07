// The screenshot scenes behind ?shot=start|play|goal|end.
// Each one plays the real rules forward from a fresh kick-off for a fixed
// number of steps, steered by the same autopilot that drives the AI teams,
// so every frame is what a short game really looks like — and the same seed
// always gives the same frame.
import { GOAL_CELEBRATION_SECONDS, MATCH_SECONDS } from './config.js';
import { autopilotControl, stepAi } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE, createMatch, startMatch, stepMatch } from './match.js';
import { EVENT_GOAL_AWAY, EVENT_GOAL_HOME, attackGoalX, createWorld, passBall, shootBall } from './physics.js';
import { bestPassTarget } from './ai.js';

const STEP = 1 / 60;
const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const MAX_GOAL_HUNT_SECONDS = 100;

/** Apply the autopilot to the human-controlled player for one step. */
function autopilotStep(match, world, dt) {
  const player = world.controlled;
  const control = autopilotControl(world, player);
  if (control.pass) {
    passBall(world, player, control.pass, 0.25);
  } else if (control.shoot > 0) {
    shootBall(world, player, control.shoot);
  }
  if (control.move.x !== 0 || control.move.y !== 0) {
    player.targetX = player.x + control.move.x * 120;
    player.targetY = player.y + control.move.y * 120;
  } else {
    player.targetX = player.x;
    player.targetY = player.y;
  }
  player.sprinting = control.sprint;
}

/** Step one frame of a match whose human side is autopiloted. */
function stepAuto(match, dt) {
  const world = match.world;
  if (match.screen === SCREEN_PLAY && world.goalFlash <= 0) {
    autopilotStep(match, world, dt);
    stepAi(world, world.controlled);
  }
  stepMatch(match, dt);
}

/**
 * Set the match to the named scene (start, play, goal or end; anything else
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, match) {
  const world = match.world;
  startMatch(match);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    // Title over a fresh kick-off: step a little so the players settle.
    match.screen = SCREEN_TITLE;
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepAuto(match, STEP);
    match.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE };
  }
  // Skip the countdown, then play for real.
  match.screen = SCREEN_PLAY;
  match.countdown = 0;
  let goalSeen = false;
  const limit = name === 'end' ? MATCH_SECONDS + GOAL_CELEBRATION_SECONDS * 4 + 5 : name === 'goal' ? MAX_GOAL_HUNT_SECONDS : PLAY_SECONDS;
  for (let t = 0; t < limit; t += STEP) {
    if (match.screen === SCREEN_FULLTIME) break;
    stepAuto(match, STEP);
    const last = match.events[match.events.length - 1];
    if (name === 'goal' && last && !goalSeen) {
      goalSeen = true;
      // A second into the celebration: banner up, confetti falling.
      for (let i = 0; i < 1.1 / STEP; i += 1) stepAuto(match, STEP);
      return { screen: SCREEN_PLAY };
    }
    if (name === 'play' && t >= PLAY_SECONDS) break;
  }
  if (name === 'goal' && !goalSeen) {
    // No goal fell in the hunt: set up a scripted one — ball at the
    // striker's feet, a clean lane, a full-power shot — then play it out.
    const striker = world.home[4];
    const goalX = attackGoalX('home');
    const cy = 360;
    striker.x = goalX - 260;
    striker.y = cy + 40;
    striker.vx = 0;
    striker.vy = 0;
    world.ball.carrier = striker;
    striker.hasBall = true;
    world.ball.x = striker.x + 20;
    world.ball.y = striker.y;
    shootBall(world, striker, 1);
    for (let i = 0; i < 2.2 / STEP; i += 1) {
      stepAuto(match, STEP);
      if (world.goalFlash > 0) break;
      if (match.events.length > 0) break;
    }
    for (let i = 0; i < 1.1 / STEP; i += 1) stepAuto(match, STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // Run the clock out for real; if extra time is still needed, fast-forward.
    let guard = 0;
    while (match.screen !== SCREEN_FULLTIME && guard < 600) {
      stepAuto(match, STEP);
      guard += 1;
      if (world.timeLeft <= 0 && world.goalFlash <= 0) break;
    }
    match.screen = SCREEN_FULLTIME;
    return { screen: SCREEN_FULLTIME };
  }
  return { screen: SCREEN_PLAY };
}

/** A goal happened during this step (used by the live loop, not the scenes). */
export function isGoalEvent(event) {
  return event === EVENT_GOAL_HOME || event === EVENT_GOAL_AWAY;
}
