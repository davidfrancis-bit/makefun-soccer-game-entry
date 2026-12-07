// Pocket Pitch — AI tests: passing choices, shooting, keeper shape, control.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PITCH } from '../game/src/constants.js';
import { aiKeeperTick, aiOutfieldTick, choosePassTarget, pickControlledPlayer, shootAtGoal } from '../game/src/ai.js';
import { makeBall, makePlayer, stepBall } from '../game/src/physics.js';

const cy = PITCH.y + PITCH.h / 2;

function team(teamId) {
  return [
    makePlayer(teamId, 'GK', 1, teamId === 'home' ? PITCH.x + 30 : PITCH.x + PITCH.w - 30, cy),
    makePlayer(teamId, 'DF', 2, 400, 200),
    makePlayer(teamId, 'DF', 3, 400, 600),
    makePlayer(teamId, 'MF', 4, 640, 360),
    makePlayer(teamId, 'FW', 5, 800, 360),
  ];
}

test('a pass target is a teammate ahead of the passer, never the keeper', () => {
  const home = team('home');
  const passer = home[3]; // midfielder at (640, 360), with the forward ahead
  passer.faceX = 1;
  passer.faceY = 0;
  const target = choosePassTarget(passer, home);
  assert.ok(target);
  assert.notEqual(target.role, 'GK');
  assert.ok(target.x > passer.x, 'target is up-field of the passer');
});

test('a close-range shot arrives under the bar and counts as a goal', () => {
  const shooter = makePlayer('home', 'FW', 5, 1060, cy);
  const ball = makeBall(1060, cy);
  ball.owner = shooter;
  shootAtGoal(ball, shooter, 0.8, () => 0.5);
  let result = null;
  for (let i = 0; i < 120 && result === null; i += 1) result = stepBall(ball, 1 / 60);
  assert.equal(result, 'goal-home');
});

test('shooting sends the ball toward the opponent goal with lift', () => {
  const shooter = makePlayer('home', 'FW', 5, 900, cy);
  const ball = makeBall(900, cy);
  ball.owner = shooter;
  shootAtGoal(ball, shooter, 0.8, () => 0.5);
  assert.ok(ball.vx > 500, 'ball travels toward the right goal');
  assert.ok(ball.vz > 0, 'the shot rises');
  assert.equal(ball.owner, null);
});

test('an AI carrier in shooting range takes the shot', () => {
  const home = team('home');
  const away = team('away');
  const carrier = home[4];
  carrier.x = PITCH.x + PITCH.w - 200;
  carrier.y = cy;
  const ball = makeBall(carrier.x, carrier.y);
  ball.owner = carrier;
  const action = aiOutfieldTick(carrier, ball, home, away, 'pro', 1, () => 0.01);
  assert.equal(action.type, 'shoot');
});

test('an AI carrier under pressure passes instead of dribbling into trouble', () => {
  const home = team('home');
  const away = team('away');
  const carrier = home[4];
  carrier.x = 600;
  carrier.y = 360;
  carrier.faceX = 1;
  const ball = makeBall(600, 360);
  ball.owner = carrier;
  const presser = away[1];
  presser.x = 620;
  presser.y = 360;
  const action = aiOutfieldTick(carrier, ball, home, away, 'pro', 1, () => 0.01);
  assert.equal(action.type, 'pass');
  assert.ok(action.target);
});

test('an AI defender without the ball presses the carrier', () => {
  const home = team('home');
  const away = team('away');
  const carrier = home[4];
  const ball = makeBall(800, 360);
  ball.owner = carrier;
  const defender = away[1];
  defender.x = 900;
  defender.y = 360;
  const action = aiOutfieldTick(defender, ball, away, home, 'pro', 1 / 60, () => 0.5);
  assert.equal(action.type, 'move');
  assert.ok(action.vx < 0, 'defender runs toward the carrier on the left');
});

test('the keeper holds the line between the ball and the goal centre', () => {
  const keeper = makePlayer('away', 'GK', 1, PITCH.x + PITCH.w - 20, cy);
  const ball = makeBall(PITCH.x + PITCH.w - 400, PITCH.y + 100);
  const action = aiKeeperTick(keeper, ball, 'pro');
  assert.ok(action.vy < 0, 'keeper shifts toward the ball side (up the pitch)');
});

test('control follows the carrier, otherwise the nearest outfield player', () => {
  const home = team('home');
  const ball = makeBall(800, 360);
  const carrier = home[4];
  ball.owner = carrier;
  assert.equal(pickControlledPlayer(home, 'home', ball), carrier);
  ball.owner = null;
  ball.x = 420;
  ball.y = 210;
  assert.equal(pickControlledPlayer(home, 'home', ball), home[1]);
});

test('the keeper is never picked as the controlled player', () => {
  const home = team('home');
  const ball = makeBall(PITCH.x + 40, cy);
  ball.owner = null;
  const picked = pickControlledPlayer(home, 'home', ball);
  assert.notEqual(picked.role, 'GK');
});
