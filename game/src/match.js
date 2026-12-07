// The match state machine: title, countdown, play, goal celebration and
// full time — plus the scoreboard, the clock and the match statistics.
import { COUNTDOWN_SECONDS, GOAL_CELEBRATION_SECONDS, MATCH_SECONDS, TEAMS } from './config.js';
import { EVENT_GOAL_AWAY, EVENT_GOAL_HOME, kickoff, resetPositions, stepWorld } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_FULLTIME = 'fulltime';

export function createMatch(world) {
  return {
    world,
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    goalTimer: 0,
    banner: null, // { text, sub, secondsLeft }
    elapsed: 0, // real seconds since kick-off, for the clock
    concededTeam: 'home', // who kicks off next
    events: [], // goal log: { team, minute, scoreHome, scoreAway }
  };
}

export function startMatch(match) {
  const world = match.world;
  resetPositions(world);
  world.scoreHome = 0;
  world.scoreAway = 0;
  world.timeLeft = MATCH_SECONDS;
  world.possessionTime.home = 0;
  world.possessionTime.away = 0;
  world.shots.home = 0;
  world.shots.away = 0;
  world.passes.home = 0;
  world.passes.away = 0;
  world.goalFlash = 0;
  match.events = [];
  match.screen = SCREEN_COUNTDOWN;
  match.countdown = COUNTDOWN_SECONDS;
  match.concededTeam = 'home';
  match.banner = null;
  match.elapsed = 0;
  kickoff(world, 'home');
}

export function showBanner(match, text, sub, seconds) {
  match.banner = { text, sub, secondsLeft: seconds };
}

/** mm:ss left on the clock. */
export function clockText(world) {
  const seconds = Math.max(0, Math.ceil(world.timeLeft));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function scoreText(world) {
  return `${world.scoreHome} — ${world.scoreAway}`;
}

export function teamName(teamId) {
  return TEAMS[teamId].name;
}

function minuteOf(world) {
  return Math.max(1, Math.floor((MATCH_SECONDS - world.timeLeft) / 60) + 1);
}

/** Feed a physics event (a goal) into the match. Returns true if play stops. */
function onGoal(match, event) {
  const world = match.world;
  const team = event === EVENT_GOAL_HOME ? 'home' : 'away';
  world.goalFlash = GOAL_CELEBRATION_SECONDS;
  match.goalTimer = GOAL_CELEBRATION_SECONDS;
  match.concededTeam = team === 'home' ? 'away' : 'home';
  match.events.push({
    team,
    minute: minuteOf(world),
    scoreHome: world.scoreHome,
    scoreAway: world.scoreAway,
  });
  showBanner(match, 'GOAL!', `${teamName(team)} score — ${scoreText(world)}`, GOAL_CELEBRATION_SECONDS);
  return true;
}

/**
 * Advance the match by `dt` seconds. Returns nothing; the match object
 * and the world carry the new state.
 */
export function stepMatch(match, dt) {
  const world = match.world;
  if (match.banner) {
    match.banner.secondsLeft -= dt;
    if (match.banner.secondsLeft <= 0) match.banner = null;
  }
  if (match.screen === SCREEN_COUNTDOWN) {
    match.countdown -= dt;
    if (match.countdown <= 0) {
      match.screen = SCREEN_PLAY;
      match.countdown = 0;
    }
    return;
  }
  if (match.screen !== SCREEN_PLAY) return;

  if (world.goalFlash > 0) {
    // Celebration: the ball is dead, players hold, then kick-off resumes.
    // The flash ticks down here, not in the physics step, because the
    // physics step does not run while the celebration holds play.
    world.goalFlash -= dt;
    match.goalTimer -= dt;
    if (match.goalTimer <= 0) {
      kickoff(world, match.concededTeam);
      match.screen = SCREEN_COUNTDOWN;
      match.countdown = 1.2;
    }
    return;
  }

  world.timeLeft -= dt;
  match.elapsed += dt;
  const event = stepWorld(world, dt);
  if (event === EVENT_GOAL_HOME || event === EVENT_GOAL_AWAY) {
    onGoal(match, event);
  }
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    match.screen = SCREEN_FULLTIME;
    const winner =
      world.scoreHome > world.scoreAway ? 'home' : world.scoreAway > world.scoreHome ? 'away' : null;
    showBanner(
      match,
      'FULL TIME',
      winner ? `${teamName(winner)} win ${scoreText(world)}` : `Honours even — ${scoreText(world)}`,
      999,
    );
  }
}

/** Possession split as a percentage of the match so far. */
export function possessionSplit(world) {
  const total = world.possessionTime.home + world.possessionTime.away;
  if (total <= 0) return { home: 50, away: 50 };
  return {
    home: Math.round((world.possessionTime.home / total) * 100),
    away: Math.round((world.possessionTime.away / total) * 100),
  };
}
