// Pocket Pitch — match state: clock, score, phases, stats.
// The match is a small state machine: title -> kickoff -> play -> (goal) ->
// play ... -> halftime -> play -> fulltime. No DOM, no canvas, unit-testable.

import { FORMATION, HALF_SECONDS, MATCH_HALF_MINUTES, PITCH } from './constants.js';

export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
};

export function makeMatch() {
  return {
    phase: PHASE.TITLE,
    half: 1,
    clock: 0, // real seconds elapsed in the current half
    scoreHome: 0,
    scoreAway: 0,
    phaseTimer: 0, // seconds left in a timed phase (kickoff, goal, halftime)
    lastGoalTeam: null,
    stats: {
      shotsHome: 0, shotsAway: 0,
      passesHome: 0, passesAway: 0,
      tacklesHome: 0, tacklesAway: 0,
      possessionHome: 0, possessionAway: 0,
    },
  };
}

// Place both teams in formation for a kickoff. `homeKicksOff` picks who starts
// with the ball; the kicking team's forward stands on the centre spot.
export function resetKickoff(match, players, ball) {
  for (const p of players) {
    const spot = FORMATION[p.number - 1];
    const attackRight = p.teamId === 'home';
    const fx = attackRight ? spot.x : 1 - spot.x;
    p.x = PITCH.x + fx * PITCH.w;
    p.y = PITCH.y + spot.y * PITCH.h;
    p.vx = 0; p.vy = 0;
    p.faceX = attackRight ? 1 : -1; p.faceY = 0;
    p.stamina = 100; p.tackleTimer = 0; p.stumbleTimer = 0; p.hasBall = false;
  }
  const kicker = players.find((p) => p.teamId === (match.half === 1 ? 'home' : 'away') && p.role === 'FW');
  // The kicker stands on the centre spot; the other forward waits outside the
  // centre circle, on their own half.
  const otherFw = players.find((p) => p.teamId !== kicker.teamId && p.role === 'FW');
  kicker.x = PITCH.x + PITCH.w / 2;
  kicker.y = PITCH.y + PITCH.h / 2;
  if (otherFw) {
    otherFw.x = PITCH.x + PITCH.w / 2 + (kicker.teamId === 'home' ? 84 : -84);
    otherFw.y = PITCH.y + PITCH.h / 2;
  }
  // Everyone on the non-kicking team stays outside the centre circle, so the
  // kickoff carrier gets a moment with the ball.
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  for (const p of players) {
    if (p.teamId === kicker.teamId || p.role === 'GK') continue;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d < 90) {
      const s = 90 / (d || 1);
      p.x = cx + dx * s;
      p.y = cy + dy * s;
    }
  }
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.owner = kicker;
  ball.lastTouch = kicker.teamId;
  if (kicker) kicker.hasBall = true;
}

export function startMatch(match) {
  match.phase = PHASE.KICKOFF;
  match.phaseTimer = 1.2;
  match.half = 1;
  match.clock = 0;
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.lastGoalTeam = null;
  match.stats = {
    shotsHome: 0, shotsAway: 0,
    passesHome: 0, passesAway: 0,
    tacklesHome: 0, tacklesAway: 0,
    possessionHome: 0, possessionAway: 0,
  };
}

// The on-screen clock: real seconds in the half mapped onto 45 match minutes.
export function clockText(match) {
  const totalMinutes = (match.half - 1) * MATCH_HALF_MINUTES
    + (match.clock / HALF_SECONDS) * MATCH_HALF_MINUTES;
  const minutes = Math.floor(totalMinutes);
  const seconds = Math.floor((totalMinutes - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function halfLabel(match) {
  return match.half === 1 ? '1ST HALF' : '2ND HALF';
}

// Advance the match by dt seconds. `onGoal` fires with the scoring team id;
// `onPhase` fires with the new phase name whenever it changes.
export function stepMatch(match, dt, onGoal, onPhase) {
  const setPhase = (phase, timer = 0) => {
    match.phase = phase;
    match.phaseTimer = timer;
    if (onPhase) onPhase(phase);
  };
  if (match.phase === PHASE.KICKOFF) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) setPhase(PHASE.PLAY);
    return;
  }
  if (match.phase === PHASE.GOAL) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) setPhase(PHASE.PLAY);
    return;
  }
  if (match.phase === PHASE.HALFTIME) {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      match.half = 2;
      match.clock = 0;
      setPhase(PHASE.KICKOFF, 1.2);
    }
    return;
  }
  if (match.phase !== PHASE.PLAY) return;
  match.clock += dt;
  if (match.clock >= HALF_SECONDS) {
    if (match.half === 1) {
      match.clock = HALF_SECONDS;
      setPhase(PHASE.HALFTIME, 3.0);
    } else {
      match.clock = HALF_SECONDS;
      setPhase(PHASE.FULLTIME);
    }
  }
}

// Record a goal, then move into the celebration phase. The caller resets the
// kickoff when the celebration ends.
export function recordGoal(match, scoringTeam) {
  if (scoringTeam === 'home') match.scoreHome += 1;
  else match.scoreAway += 1;
  match.lastGoalTeam = scoringTeam;
  match.phase = PHASE.GOAL;
  match.phaseTimer = 2.6;
}

export function recordShot(match, teamId) {
  if (teamId === 'home') match.stats.shotsHome += 1;
  else match.stats.shotsAway += 1;
}

export function recordPass(match, teamId) {
  if (teamId === 'home') match.stats.passesHome += 1;
  else match.stats.passesAway += 1;
}

export function recordTackle(match, teamId) {
  if (teamId === 'home') match.stats.tacklesHome += 1;
  else match.stats.tacklesAway += 1;
}

// Possession share as whole percents, from accumulated ball-owner seconds.
export function possessionPercent(match) {
  const total = match.stats.possessionHome + match.stats.possessionAway;
  if (total < 1) return { home: 50, away: 50 };
  const home = Math.round((match.stats.possessionHome / total) * 100);
  return { home, away: 100 - home };
}

export function resultText(match) {
  if (match.scoreHome > match.scoreAway) return 'Ember Foxes win!';
  if (match.scoreAway > match.scoreHome) return 'Harbor Herons win!';
  return 'It ends all square!';
}
