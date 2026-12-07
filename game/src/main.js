// Sunset Strikers — the live loop: input, the fixed-step simulation, sound
// cues, and the screenshot scenes (?shot=start|play|goal|end&seed=N).
import { PITCH, SHOOT, VIEW } from './config.js';
import { createSoundBank } from './audio.js';
import { stepAi } from './ai.js';
import { createInput } from './input.js';
import { SCREEN_COUNTDOWN, SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE, createMatch, startMatch, stepMatch } from './match.js';
import { createWorld, kickBall, nearestPlayer, passBall, shootBall, spendStamina } from './physics.js';
import { bestPassTarget } from './ai.js';
import { drawScene } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? Date.now() % 2147483647) || 1;

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const sounds = createSoundBank();

const world = createWorld(seed);
const match = createMatch(world);
let charge = 0;
let shootWasHeld = false;
let prevScreen = SCREEN_TITLE;
let prevGoalCount = 0;
let now = 0;

/** The controlled player is the home outfielder nearest the ball. */
function switchControl() {
  const outfield = world.home.filter((p) => p.role !== 'GK');
  const best = nearestPlayer(outfield, world.ball.x, world.ball.y, null);
  if (best) world.controlled = best;
}

/** Drive the controlled player from the keyboard and mouse. */
function driveControlled(dt) {
  const player = world.controlled;
  const move = input.move();
  if (move.x !== 0 || move.y !== 0) {
    player.targetX = player.x + move.x * 140;
    player.targetY = player.y + move.y * 140;
  } else {
    player.targetX = player.x;
    player.targetY = player.y;
  }
  const sprinting = spendStamina(player, dt, input.sprint() && (move.x !== 0 || move.y !== 0));
  player.sprinting = sprinting;
  // Pass: X, or a click on the pitch (toward the click point).
  if (player.hasBall && (input.passPressed() || input.mouseClicked())) {
    const mouse = input.mouse();
    const inPitch = mouse.inside && mouse.x > PITCH.x && mouse.x < PITCH.x + PITCH.width && mouse.y > PITCH.y && mouse.y < PITCH.y + PITCH.height;
    if (input.mouseClicked() && inPitch) {
      const mate = nearestPlayer(
        world.home.filter((p) => p !== player && p.role !== 'GK'),
        mouse.x,
        mouse.y,
        null,
      );
      if (mate) passBall(world, player, mate, 0.25);
      else kickBall(world, player, mouse.x, mouse.y, 560, 0);
      sounds.thump(0.5);
    } else if (input.passPressed()) {
      const mate = bestPassTarget(world, player);
      if (mate) {
        passBall(world, player, mate, 0.25);
        sounds.thump(0.5);
      }
    }
    charge = 0;
  }
  // Shoot: hold SPACE to charge, release to strike.
  const held = input.shootHeld();
  if (player.hasBall && held) {
    charge = Math.min(1, charge + dt / SHOOT.chargeSeconds);
  } else if (shootWasHeld && charge > 0.05 && player.hasBall) {
    shootBall(world, player, charge);
    sounds.thump(charge);
    charge = 0;
  } else if (!player.hasBall) {
    charge = 0;
  }
  shootWasHeld = held;
}

function playFrame(dt) {
  now += dt;
  if (match.screen === SCREEN_TITLE) {
    if (input.confirmPressed() || input.mouseClicked()) {
      sounds.unlock();
      sounds.startCrowdBed();
      startMatch(match);
      sounds.whistle(1);
    }
    return;
  }
  if (match.screen === SCREEN_FULLTIME) {
    if (input.restartPressed() || input.mouseClicked()) {
      sounds.unlock();
      startMatch(match);
      sounds.whistle(1);
    }
    return;
  }
  if (match.screen === SCREEN_COUNTDOWN) {
    stepMatch(match, dt);
    if (match.screen === SCREEN_PLAY && prevScreen === SCREEN_COUNTDOWN) sounds.whistle(1);
    prevScreen = match.screen;
    return;
  }
  // Play: the human drives one Fox, the AI drives the other nine.
  if (world.ball.carrier && world.ball.carrier.team === 'home' && world.ball.carrier !== world.controlled && world.ball.carrier.role !== 'GK') {
    switchControl();
  }
  driveControlled(dt);
  stepAi(world, world.controlled);
  stepMatch(match, dt);
  // Goal: the crowd erupts, then the whistle brings the kick-off.
  if (match.events.length > prevGoalCount) {
    prevGoalCount = match.events.length;
    sounds.cheer(true);
    sounds.whistle(2);
  }
  sounds.setExcitement(world.goalFlash > 0 ? 1 : Math.min(0.6, Math.hypot(world.ball.vx, world.ball.vy) / 1600));
  prevScreen = match.screen;
}

function frame() {
  // Fixed steps keep the simulation identical at any refresh rate.
  playFrame(STEP);
  // The controlled player steers directly (not toward a stale target).
  drawScene(ctx, match, { now, dt: STEP, charge });
  input.endFrame();
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: stage the scene deterministically, draw it, and stop.
  stageShot(shotName, match);
  for (let i = 0; i < 3; i += 1) {
    now += STEP;
    drawScene(ctx, match, { now, dt: STEP, charge: 0 });
  }
  window.__game = { match, world };
  window.__ready = true;
} else {
  window.__game = { match, world, input };
  requestAnimationFrame(frame);
}
