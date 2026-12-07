// Every pixel: the stadium, the pitch, the players, the ball, the scoreboard
// and the overlays. Nothing here changes the game state; it only draws it.
import { PITCH, PLAYER, STRIPES, TEAMS, VIEW } from './config.js';
import { clamp, makeRng } from './random.js';
import { SCREEN_COUNTDOWN, SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE, clockText, possessionSplit, scoreText } from './match.js';

const CROWD_COLOURS = ['#ffd9a0', '#ffb08a', '#f2f2f2', '#9fd8ff', '#ffe9b0', '#c9b8ff', '#a0ffc8', '#ff9db0'];
const ADS = ['EMBER COLA', 'GULL WINGS AIR', 'PIXEL BOOTS', 'SUNSET SPORTS', 'MAKE.FUN CUP', 'SOLAR KICKS'];

let crowdCache = { seed: -1, dots: [] };
let confetti = [];
let lastGoalFlash = 0;

/** Deterministic crowd dots for a seed, spread over the four stands. */
function crowdDots(seed) {
  if (crowdCache.seed === seed) return crowdCache.dots;
  const rng = makeRng(seed * 7919 + 13);
  const dots = [];
  const band = 34;
  const put = (x, y) => {
    dots.push({ x, y, colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)], phase: rng() * Math.PI * 2, jump: rng() });
  };
  for (let i = 0; i < 520; i += 1) {
    const side = Math.floor(rng() * 4);
    if (side === 0) put(PITCH.x - 52 + rng() * (PITCH.width + 104), PITCH.y - band - 8 + rng() * band);
    else if (side === 1) put(PITCH.x - 52 + rng() * (PITCH.width + 104), PITCH.y + PITCH.height + 8 + rng() * band);
    else if (side === 2) put(PITCH.x - 52 + rng() * band, PITCH.y - 10 + rng() * (PITCH.height + 20));
    else put(PITCH.x + PITCH.width + 18 + rng() * band, PITCH.y - 10 + rng() * (PITCH.height + 20));
  }
  crowdCache = { seed, dots };
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world, now) {
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Stands: dark tiers with a crowd that bounces when the game excites them.
  const excitement = clamp(world.goalFlash > 0 ? 1 : 0.25 + Math.min(0.5, Math.hypot(world.ball.vx, world.ball.vy) / 1400), 0, 1);
  for (const dot of crowdDots(world.seed)) {
    const bounce = excitement * dot.jump * 3 * Math.max(0, Math.sin(now * 6 + dot.phase));
    ctx.fillStyle = dot.colour;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - bounce, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards between the stands and the pitch.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boards = 6;
  const boardW = PITCH.width / boards;
  for (let i = 0; i < boards; i += 1) {
    const x = PITCH.x + i * boardW;
    ctx.fillStyle = i % 2 === 0 ? '#0e2a4a' : '#123a5e';
    ctx.fillRect(x + 2, PITCH.y - 26, boardW - 4, 18);
    ctx.fillStyle = '#cfe8ff';
    ctx.fillText(ADS[i % ADS.length], x + boardW / 2, PITCH.y - 17);
  }
}

function drawPitch(ctx) {
  const { x, y, width: w, height: h } = PITCH;
  const stripeW = w / STRIPES;
  for (let i = 0; i < STRIPES; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2fae4e' : '#2a9c46';
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? x : x + w - 150, y + h / 2 - 120, 150, 240);
    ctx.strokeRect(side === 0 ? x : x + w - 62, y + h / 2 - 62, 62, 124);
    ctx.beginPath();
    ctx.arc(gx + dir * 104, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    ctx.beginPath();
    ctx.arc(side === 0 ? x : x + w, y, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(side === 0 ? x : x + w, y + h, 14, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const { x, y, width: w, height: h } = PITCH;
  const gx = side === 'left' ? x : x + w;
  const dir = side === 'left' ? -1 : 1;
  const cy = y + h / 2;
  const top = cy - PITCH.goalHalf;
  const bottom = cy + PITCH.goalHalf;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(gx, gx + dir * PITCH.goalDepth), top, PITCH.goalDepth, PITCH.goalHalf * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const ny = top + (i * PITCH.goalHalf * 2) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, ny);
    ctx.lineTo(gx + dir * PITCH.goalDepth, ny);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(gx, top);
  ctx.lineTo(gx, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gx, top, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, bottom, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, player, controlled, charge, now) {
  const team = TEAMS[player.team];
  const { x, y } = player;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled player: gold ring and a marker above.
  if (controlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(now * 5) * 2;
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(x, y - PLAYER.radius - 16 + bob);
    ctx.lineTo(x - 7, y - PLAYER.radius - 26 + bob);
    ctx.lineTo(x + 7, y - PLAYER.radius - 26 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Kit: circle, trim ring, number, facing tick.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER.radius - 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + player.faceX * (PLAYER.radius + 3), y + player.faceY * (PLAYER.radius + 3));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), x, y + 0.5);
  // Stamina bar under the controlled player.
  if (controlled) {
    const bw = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, x - bw / 2, y + PLAYER.radius + 6, bw, 6, 3);
    ctx.fill();
    ctx.fillStyle = player.stamina > 30 ? '#7dff8a' : '#ff9d5c';
    roundRect(ctx, x - bw / 2, y + PLAYER.radius + 6, bw * (player.stamina / 100), 6, 3);
    ctx.fill();
    // Shot power while charging.
    if (charge > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      roundRect(ctx, x - bw / 2, y - PLAYER.radius - 12, bw, 6, 3);
      ctx.fill();
      ctx.fillStyle = charge > 0.66 ? '#ff5c5c' : '#ffd23e';
      roundRect(ctx, x - bw / 2, y - PLAYER.radius - 12, bw * charge, 6, 3);
      ctx.fill();
    }
  }
}

function drawBall(ctx, ball) {
  const lift = ball.z * 0.55;
  const scale = 1 + ball.z / 500;
  // Shadow stays on the turf; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, 8 * scale, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 8 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(bx, by, 8 * scale, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon spots so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx, by, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - 5 * scale, by - 3 * scale, 1.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 5 * scale, by + 3 * scale, 1.6 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, dt) {
  for (const piece of confetti) {
    piece.vy += 260 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.rot += piece.spin * dt;
    piece.life -= dt;
  }
  confetti = confetti.filter((p) => p.life > 0 && p.y < VIEW.height + 20);
  for (const piece of confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rot);
    ctx.fillStyle = piece.colour;
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
}

function burstConfetti(world) {
  const rng = makeRng((world.seed + world.scoreHome * 31 + world.scoreAway * 17) * 97 + 5);
  const colours = ['#ffd23e', '#e8442e', '#2b6fe0', '#7fe3ff', '#ffffff'];
  confetti = [];
  for (let i = 0; i < 160; i += 1) {
    confetti.push({
      x: VIEW.width / 2 + (rng() - 0.5) * 500,
      y: 120 + rng() * 80,
      vx: (rng() - 0.5) * 260,
      vy: 40 + rng() * 120,
      rot: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 12,
      life: 2 + rng() * 1.2,
      colour: colours[Math.floor(rng() * colours.length)],
    });
  }
}

function drawScoreboard(ctx, world) {
  const w = 460;
  const x = (VIEW.width - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(8,16,30,0.88)';
  roundRect(ctx, x, y, w, 46, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, 46, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS.home.kit;
  ctx.fillText('FOX', x + 118, y + 24);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAMS.away.kit;
  ctx.fillText('GULL', x + w - 118, y + 24);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${world.scoreHome} — ${world.scoreAway}`, x + w / 2, y + 24);
  // The clock at the right end, clear of the score.
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(clockText(world), x + w - 12, y + 24);
}

function drawHints(ctx, text) {
  ctx.fillStyle = 'rgba(8,16,30,0.72)';
  roundRect(ctx, (VIEW.width - 640) / 2, VIEW.height - 34, 640, 24, 8);
  ctx.fill();
  ctx.fillStyle = '#cfe0f2';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.width / 2, VIEW.height - 22);
}

function drawBanner(ctx, banner) {
  if (!banner) return;
  const pop = clamp(1 - banner.secondsLeft / 0.25, 0.4, 1);
  ctx.save();
  ctx.translate(VIEW.width / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(8,16,30,0.82)';
  roundRect(ctx, -230, -58, 460, 116, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  roundRect(ctx, -230, -58, 460, 116, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(banner.text, 0, -12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(banner.sub, 0, 32);
  ctx.restore();
}

function drawCountdown(ctx, secondsLeft) {
  const n = Math.ceil(secondsLeft);
  ctx.fillStyle = 'rgba(8,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.fillText(String(n), VIEW.width / 2, VIEW.height / 2 - 20);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('KICK-OFF', VIEW.width / 2, VIEW.height / 2 + 70);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,12,24,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('SUNSET STRIKERS', VIEW.width / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Ember Cup Final  ·  5-a-side under the lights', VIEW.width / 2, 244);
  // The two teams, face to face.
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.home.kit;
  ctx.fillText('EMBER FOXES', VIEW.width / 2 - 190, 320);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('VS', VIEW.width / 2, 320);
  ctx.fillStyle = TEAMS.away.kit;
  ctx.fillText('HARBOUR GULLS', VIEW.width / 2 + 190, 320);
  ctx.fillStyle = '#cfe0f2';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('You are the Foxes’ No. 10 — dribble, pass, shoot, lift the cup.', VIEW.width / 2, 372);
  ctx.fillText('WASD / Arrows — move     SHIFT — sprint     SPACE (hold) — shoot     X — pass', VIEW.width / 2, 404);
  ctx.fillText('Click the pitch — pass toward the click     R — restart', VIEW.width / 2, 430);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 500);
  ctx.fillStyle = '#8fb4d8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('2-minute match  ·  first to the final whistle wins  ·  original game, original art', VIEW.width / 2, 548);
}

function drawFullTime(ctx, match) {
  const world = match.world;
  const split = possessionSplit(world);
  ctx.fillStyle = 'rgba(6,12,24,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const panel = { x: 340, y: 130, w: 600, h: 440 };
  ctx.fillStyle = 'rgba(10,20,38,0.94)';
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, panel.y + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.home.name}  ${world.scoreHome} — ${world.scoreAway}  ${TEAMS.away.name}`, VIEW.width / 2, panel.y + 112);
  const winner = world.scoreHome > world.scoreAway ? TEAMS.home.name : world.scoreAway > world.scoreHome ? TEAMS.away.name : null;
  ctx.fillStyle = '#cfe0f2';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(
    winner ? `${winner} lift the Ember Cup!` : 'Honours even — a draw under the lights.',
    VIEW.width / 2,
    panel.y + 152,
  );
  // Goal log.
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const goals = match.events.length === 0 ? ['No goals — defences on top.'] : match.events.map((e) => `${e.minute}′  ${TEAMS[e.team].name}  (${e.scoreHome} — ${e.scoreAway})`);
  goals.slice(0, 4).forEach((line, i) => {
    ctx.fillText(line, VIEW.width / 2, panel.y + 192 + i * 26);
  });
  // Stats.
  const statsY = panel.y + 316;
  ctx.fillStyle = '#9fc3e8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SHOTS', VIEW.width / 2 - 180, statsY);
  ctx.fillText('PASSES', VIEW.width / 2, statsY);
  ctx.fillText('POSSESSION', VIEW.width / 2 + 180, statsY);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`${world.shots.home} — ${world.shots.away}`, VIEW.width / 2 - 180, statsY + 28);
  ctx.fillText(`${world.passes.home} — ${world.passes.away}`, VIEW.width / 2, statsY + 28);
  ctx.fillText(`${split.home}% — ${split.away}%`, VIEW.width / 2 + 180, statsY + 28);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, panel.y + panel.h - 42);
}

/** Draw one frame. `now` is seconds since the page loaded; `charge` is 0..1 shot power. */
export function drawScene(ctx, match, opts) {
  const world = match.world;
  const now = opts.now;
  const dt = opts.dt;
  if (world.goalFlash > 0 && lastGoalFlash <= 0) burstConfetti(world);
  lastGoalFlash = world.goalFlash;

  drawStands(ctx, world, now);
  drawPitch(ctx);
  drawGoal(ctx, 'left');
  drawGoal(ctx, 'right');
  for (const player of world.players) {
    drawPlayer(ctx, player, player === world.controlled && match.screen === SCREEN_PLAY, opts.charge ?? 0, now);
  }
  drawBall(ctx, world.ball);
  drawConfetti(ctx, dt);
  drawScoreboard(ctx, world);

  if (match.screen === SCREEN_TITLE) {
    drawTitle(ctx, world);
  } else if (match.screen === SCREEN_COUNTDOWN) {
    drawCountdown(ctx, match.countdown);
    drawHints(ctx, 'WASD / Arrows — move    ·    SHIFT — sprint    ·    SPACE — shoot    ·    X — pass');
  } else if (match.screen === SCREEN_PLAY) {
    drawBanner(ctx, match.banner);
    drawHints(ctx, 'WASD / Arrows — move    ·    SHIFT — sprint    ·    SPACE (hold) — shoot    ·    X — pass    ·    Click — pass to point');
  } else if (match.screen === SCREEN_FULLTIME) {
    drawFullTime(ctx, match);
  }
}
