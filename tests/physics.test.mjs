// Pocket Pitch — physics tests: ball, goals, walls, pickups, tackles, saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PITCH } from '../game/src/constants.js';
import {
  attemptTackle, dribbleBall, keeperSaveAttempt, kickBall, makeBall,
  makePlayer, stepBall, stepPlayer, tryPickup,
} from '../game/src/physics.js';

const cy = PITCH.y + PITCH.h / 2;

test('friction slows a rolling ball to a stop', () => {
  const ball = makeBall(600, 400);
  ball.vx = 300;
  for (let i = 0; i < 120; i += 1) stepBall(ball, 1 / 60);
  assert.equal(ball.vx, 0);
  assert.equal(ball.vy, 0);
});

test('ball crossing the left goal line inside the mouth is a goal for away', () => {
  const ball = makeBall(PITCH.x + 5, cy);
  ball.vx = -400;
  assert.equal(stepBall(ball, 1 / 60), 'goal-away');
});

test('ball crossing the right goal line inside the mouth is a goal for home', () => {
  const ball = makeBall(PITCH.x + PITCH.w - 5, cy);
  ball.vx = 400;
  assert.equal(stepBall(ball, 1 / 60), 'goal-home');
});

test('ball above the bar (z >= 30) does not count as a goal', () => {
  const ball = makeBall(PITCH.x + 5, cy);
  ball.vx = -400;
  ball.z = 40;
  ball.vz = 0;
  assert.equal(stepBall(ball, 1 / 60), null);
});

test('ball bounces off the touchline instead of leaving play', () => {
  const ball = makeBall(600, PITCH.y + 4);
  ball.vy = -300;
  stepBall(ball, 1 / 60);
  assert.ok(ball.y >= PITCH.y);
  assert.ok(ball.vy > 0);
});

test('a high ball falls back to the ground under gravity', () => {
  const ball = makeBall(600, 400);
  ball.z = 50;
  ball.vz = 0;
  for (let i = 0; i < 120; i += 1) stepBall(ball, 1 / 60);
  assert.equal(ball.z, 0);
  assert.equal(ball.vz, 0);
});

test('dribbling glues the ball ahead of its carrier', () => {
  const carrier = makePlayer('home', 'FW', 5, 500, 400);
  carrier.faceX = 1;
  carrier.faceY = 0;
  const ball = makeBall(500, 400);
  ball.owner = carrier;
  dribbleBall(ball, carrier);
  assert.equal(ball.x, 524);
  assert.equal(ball.y, 400);
});

test('a loose ball is picked up by the nearest player in range', () => {
  const ball = makeBall(500, 400);
  const near = makePlayer('home', 'FW', 5, 505, 400);
  const far = makePlayer('away', 'DF', 2, 700, 400);
  assert.equal(tryPickup(ball, [near, far]), near);
  assert.equal(ball.owner, near);
  assert.equal(near.hasBall, true);
});

test('a keeper cannot catch a fast shot with their body', () => {
  const ball = makeBall(500, 400);
  ball.vx = 600;
  const keeper = makePlayer('away', 'GK', 1, 505, 400);
  assert.equal(tryPickup(ball, [keeper]), null);
  assert.equal(ball.owner, null);
});

test('a keeper can collect a slow ball', () => {
  const ball = makeBall(500, 400);
  ball.vx = 200;
  const keeper = makePlayer('away', 'GK', 1, 505, 400);
  assert.equal(tryPickup(ball, [keeper]), keeper);
});

test('a tackle in range wins the ball and stumbles the carrier', () => {
  const ball = makeBall(500, 400);
  const carrier = makePlayer('home', 'FW', 5, 500, 400);
  ball.owner = carrier;
  carrier.hasBall = true;
  const tackler = makePlayer('away', 'DF', 2, 520, 400);
  assert.equal(attemptTackle(tackler, ball), true);
  assert.equal(ball.owner, null);
  assert.ok(carrier.stumbleTimer > 0);
});

test('a tackle out of range misses and stumbles the tackler', () => {
  const ball = makeBall(500, 400);
  const carrier = makePlayer('home', 'FW', 5, 500, 400);
  ball.owner = carrier;
  carrier.hasBall = true;
  const tackler = makePlayer('away', 'DF', 2, 700, 400);
  assert.equal(attemptTackle(tackler, ball), false);
  assert.equal(ball.owner, carrier);
  assert.ok(tackler.stumbleTimer > 0);
});

test('a tackle cannot be repeated during its cooldown', () => {
  const ball = makeBall(500, 400);
  const carrier = makePlayer('home', 'FW', 5, 500, 400);
  ball.owner = carrier;
  carrier.hasBall = true;
  const tackler = makePlayer('away', 'DF', 2, 520, 400);
  attemptTackle(tackler, ball);
  assert.equal(attemptTackle(tackler, ball), false);
});

test('a keeper parries a fast shot on target when the save lands', () => {
  const keeper = makePlayer('away', 'GK', 1, PITCH.x + PITCH.w - 20, cy);
  const ball = makeBall(PITCH.x + PITCH.w - 200, cy);
  ball.vx = 800;
  const alwaysSave = () => 0;
  assert.equal(keeperSaveAttempt(keeper, ball, 0.5, alwaysSave), true);
  assert.ok(ball.vx < 0, 'parried ball comes back out');
});

test('a keeper does not save a shot that is going wide', () => {
  const keeper = makePlayer('away', 'GK', 1, PITCH.x + PITCH.w - 20, cy);
  const ball = makeBall(PITCH.x + PITCH.w - 200, PITCH.y + 30);
  ball.vx = 800;
  assert.equal(keeperSaveAttempt(keeper, ball, 1, () => 0), false);
});

test('the keeper gets one roll per kick, not one per frame', () => {
  const keeper = makePlayer('away', 'GK', 1, PITCH.x + PITCH.w - 20, cy);
  const ball = makeBall(PITCH.x + PITCH.w - 200, cy);
  ball.vx = 800;
  // First roll misses (random 0.99 > chance 0.5): the shot is not saved...
  assert.equal(keeperSaveAttempt(keeper, ball, 0.5, () => 0.99), false);
  // ...and a second frame's roll, which would have saved it, never happens.
  assert.equal(keeperSaveAttempt(keeper, ball, 0.5, () => 0), false);
  // A fresh kick gets a fresh roll.
  kickBall(ball, keeper, PITCH.x, cy, 100, 0);
  ball.vx = 800;
  assert.equal(keeperSaveAttempt(keeper, ball, 0.5, () => 0), true);
});

test('players accelerate toward their desired velocity and stay on the pitch', () => {
  const p = makePlayer('home', 'FW', 5, PITCH.x + 10, PITCH.y + 10);
  stepPlayer(p, 1000, 0, 1 / 60);
  assert.ok(p.vx > 0 && p.vx <= 205);
  assert.ok(p.x >= PITCH.x - 18 && p.y >= PITCH.y);
});
