// Pocket Pitch — match tests: clock, halves, goals, stats, kickoff resets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PITCH } from '../game/src/constants.js';
import {
  PHASE, clockText, halfLabel, makeMatch, possessionPercent, recordGoal,
  recordPass, recordShot, resetKickoff, resultText, startMatch, stepMatch,
} from '../game/src/match.js';
import { makeBall, makePlayer } from '../game/src/physics.js';

function squad() {
  const players = [];
  for (const teamId of ['home', 'away']) {
    for (let n = 1; n <= 5; n += 1) {
      players.push(makePlayer(teamId, n === 1 ? 'GK' : 'FW', n, 600, 400));
    }
  }
  return players;
}

test('the clock maps real seconds onto 45-minute halves', () => {
  const match = makeMatch();
  match.phase = PHASE.PLAY;
  match.half = 1;
  match.clock = 0;
  assert.equal(clockText(match), '00:00');
  match.clock = 45;
  assert.equal(clockText(match), '22:30');
  match.half = 2;
  match.clock = 90;
  assert.equal(clockText(match), '90:00');
});

test('half labels read 1ST HALF then 2ND HALF', () => {
  const match = makeMatch();
  match.half = 1;
  assert.equal(halfLabel(match), '1ST HALF');
  match.half = 2;
  assert.equal(halfLabel(match), '2ND HALF');
});

test('the first half ends in halftime, the second in full time', () => {
  const match = makeMatch();
  startMatch(match);
  match.phase = PHASE.PLAY;
  match.half = 1;
  match.clock = 89;
  stepMatch(match, 2, null, null);
  assert.equal(match.phase, PHASE.HALFTIME);
  // Halftime counts down, then the second half kicks off.
  stepMatch(match, 3.5, null, null);
  assert.equal(match.phase, PHASE.KICKOFF);
  assert.equal(match.half, 2);
  match.phase = PHASE.PLAY;
  match.clock = 89;
  stepMatch(match, 2, null, null);
  assert.equal(match.phase, PHASE.FULLTIME);
});

test('a goal increments the score and starts the celebration', () => {
  const match = makeMatch();
  match.phase = PHASE.PLAY;
  recordGoal(match, 'away');
  assert.equal(match.scoreAway, 1);
  assert.equal(match.scoreHome, 0);
  assert.equal(match.phase, PHASE.GOAL);
  assert.equal(match.lastGoalTeam, 'away');
  assert.ok(match.phaseTimer > 2);
});

test('the goal celebration ends and play resumes', () => {
  const match = makeMatch();
  match.phase = PHASE.GOAL;
  match.phaseTimer = 0.5;
  stepMatch(match, 1, null, null);
  assert.equal(match.phase, PHASE.PLAY);
});

test('kickoff puts the ball on the centre spot with the home forward', () => {
  const match = makeMatch();
  match.half = 1;
  const players = squad();
  const ball = makeBall(0, 0);
  resetKickoff(match, players, ball);
  assert.equal(ball.x, PITCH.x + PITCH.w / 2);
  assert.equal(ball.y, PITCH.y + PITCH.h / 2);
  assert.equal(ball.owner.teamId, 'home');
  assert.equal(ball.owner.role, 'FW');
});

test('the kicker stands on the centre spot, the other forward outside the circle', () => {
  const match = makeMatch();
  match.half = 1;
  const players = squad();
  const ball = makeBall(0, 0);
  resetKickoff(match, players, ball);
  const kicker = players.find((p) => p.teamId === 'home' && p.role === 'FW');
  const otherFw = players.find((p) => p.teamId === 'away' && p.role === 'FW');
  assert.equal(kicker.x, PITCH.x + PITCH.w / 2);
  assert.equal(kicker.y, PITCH.y + PITCH.h / 2);
  assert.ok(Math.abs(otherFw.x - kicker.x) >= 72, 'outside the centre circle');
});

test('second-half kickoff goes to the away forward', () => {
  const match = makeMatch();
  match.half = 2;
  const players = squad();
  const ball = makeBall(0, 0);
  resetKickoff(match, players, ball);
  assert.equal(ball.owner.teamId, 'away');
});

test('shot and pass stats count per team', () => {
  const match = makeMatch();
  recordShot(match, 'home');
  recordShot(match, 'home');
  recordShot(match, 'away');
  recordPass(match, 'away');
  assert.equal(match.stats.shotsHome, 2);
  assert.equal(match.stats.shotsAway, 1);
  assert.equal(match.stats.passesAway, 1);
});

test('possession splits 50/50 before anyone touches the ball', () => {
  const match = makeMatch();
  assert.deepEqual(possessionPercent(match), { home: 50, away: 50 });
  match.stats.possessionHome = 90;
  match.stats.possessionAway = 30;
  assert.deepEqual(possessionPercent(match), { home: 75, away: 25 });
});

test('result text names the winner, or the draw', () => {
  const match = makeMatch();
  match.scoreHome = 2;
  match.scoreAway = 1;
  assert.match(resultText(match), /Ember Foxes win/);
  match.scoreAway = 3;
  assert.match(resultText(match), /Harbor Herons win/);
  match.scoreHome = 3;
  assert.match(resultText(match), /all square/);
});

test('startMatch resets the score, clock and phase', () => {
  const match = makeMatch();
  match.scoreHome = 4;
  match.phase = PHASE.FULLTIME;
  startMatch(match);
  assert.equal(match.scoreHome, 0);
  assert.equal(match.clock, 0);
  assert.equal(match.half, 1);
  assert.equal(match.phase, PHASE.KICKOFF);
});
