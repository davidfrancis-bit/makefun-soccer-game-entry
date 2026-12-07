// Pocket Pitch — ball and player physics: movement, friction, walls, goals.
// Pure functions over plain state objects; no DOM, no canvas, unit-testable.

import { BALL, GOAL_DEPTH, GOAL_HALF, PITCH, PLAYER, PLAYER_RADIUS, clamp, distance } from './constants.js';

export function makeBall(x, y) {
  return { x, y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null, saveAttempted: false };
}

export function makePlayer(teamId, role, number, x, y) {
  return {
    teamId, role, number, x, y, vx: 0, vy: 0,
    faceX: teamId === 'home' ? 1 : -1, faceY: 0,
    stamina: 100, tackleTimer: 0, stumbleTimer: 0,
    homeX: x, homeY: y, hasBall: false,
  };
}

// Integrate one player for dt seconds toward a desired velocity.
export function stepPlayer(player, desiredVx, desiredVy, dt) {
  const speed = Math.hypot(desiredVx, desiredVy);
  const max = speed > 0.01 ? Math.min(speed, PLAYER.walkSpeed) : 0;
  const tx = speed > 0.01 ? (desiredVx / speed) * max : 0;
  const ty = speed > 0.01 ? (desiredVy / speed) * max : 0;
  player.vx += clamp(tx - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(ty - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.x - GOAL_DEPTH, PITCH.x + PITCH.w + GOAL_DEPTH);
  player.y = clamp(player.y, PITCH.y, PITCH.y + PITCH.h);
  if (Math.hypot(player.vx, player.vy) > 20) {
    const m = Math.hypot(player.vx, player.vy);
    player.faceX = player.vx / m;
    player.faceY = player.vy / m;
  }
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.stumbleTimer > 0) player.stumbleTimer -= dt;
}

// Integrate the ball: friction, height (z) with gravity, wall bounces.
// Returns 'goal-home' | 'goal-away' | null when the ball crosses a goal line
// inside the mouth; otherwise the ball stays in play (street rules: the walls
// keep it in, so the match never stalls on a throw-in).
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 0) {
    const drop = BALL.friction * dt;
    const next = Math.max(0, speed - drop);
    ball.vx = (ball.vx / speed) * next;
    ball.vy = (ball.vy / speed) * next;
  }
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  const cy = PITCH.y + PITCH.h / 2;
  const inMouth = Math.abs(ball.y - cy) < GOAL_HALF;
  if (ball.x < PITCH.x && inMouth && ball.z < 30) return 'goal-away';
  if (ball.x > PITCH.x + PITCH.w && inMouth && ball.z < 30) return 'goal-home';
  // Walls: bounce off the touchlines and the goal line outside the mouth.
  if (ball.y < PITCH.y) { ball.y = PITCH.y; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.y + PITCH.h) { ball.y = PITCH.y + PITCH.h; ball.vy = -Math.abs(ball.vy) * 0.55; }
  if (ball.x < PITCH.x && !inMouth) { ball.x = PITCH.x; ball.vx = Math.abs(ball.vx) * 0.55; }
  if (ball.x > PITCH.x + PITCH.w && !inMouth) { ball.x = PITCH.x + PITCH.w; ball.vx = -Math.abs(ball.vx) * 0.55; }
  // Behind the goal line but outside the mouth (net posts): keep it in.
  if (ball.x < PITCH.x - GOAL_DEPTH) { ball.x = PITCH.x - GOAL_DEPTH; ball.vx = Math.abs(ball.vx) * 0.4; }
  if (ball.x > PITCH.x + PITCH.w + GOAL_DEPTH) { ball.x = PITCH.x + PITCH.w + GOAL_DEPTH; ball.vx = -Math.abs(ball.vx) * 0.4; }
  return null;
}

// Keep the ball glued ahead of its carrier while dribbling.
export function dribbleBall(ball, carrier) {
  const d = BALL.dribbleOffset;
  ball.x = carrier.x + carrier.faceX * d;
  ball.y = carrier.y + carrier.faceY * d;
  ball.vx = carrier.vx;
  ball.vy = carrier.vy;
  ball.z = 0;
  ball.vz = 0;
}

// A loose ball is picked up by the first player close enough to it. A keeper
// cannot simply catch a fast shot: anything over 350 px/s has to be stopped
// by the dive (keeperSaveAttempt) or it goes in.
export function tryPickup(ball, players) {
  if (ball.owner || ball.z > 26) return null;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestDist = PLAYER_RADIUS + 12;
  for (const p of players) {
    if (p.stumbleTimer > 0) continue;
    if (p.role === 'GK' && ballSpeed > 350) continue;
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) { best = p; bestDist = d; }
  }
  if (best) {
    ball.owner = best;
    best.hasBall = true;
    ball.lastTouch = best.teamId;
  }
  return best;
}

// Kick the ball from `from` toward (tx, ty) with the given speed and lift.
export function kickBall(ball, from, tx, ty, speed, lift) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const m = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / m) * speed;
  ball.vy = (dy / m) * speed;
  ball.vz = lift;
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
  ball.lastTouch = from.teamId;
  ball.saveAttempted = false; // the keeper gets one roll at this kick, not one a frame
}

// A slide tackle: the tackler lunges; if the carrier is in range the ball pops
// loose, otherwise the tackler stumbles. Returns true when the ball was won.
export function attemptTackle(tackler, ball) {
  if (tackler.tackleTimer > 0 || tackler.stumbleTimer > 0) return false;
  tackler.tackleTimer = PLAYER.tackleCooldown;
  const carrier = ball.owner;
  if (!carrier || carrier.teamId === tackler.teamId) return false;
  const d = distance(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d > PLAYER.tackleRange + 14) {
    tackler.stumbleTimer = 0.55;
    return false;
  }
  const dx = carrier.x - tackler.x;
  const dy = carrier.y - tackler.y;
  const m = Math.hypot(dx, dy) || 1;
  tackler.vx = (dx / m) * PLAYER.tackleLunge;
  tackler.vy = (dy / m) * PLAYER.tackleLunge;
  kickBall(ball, carrier, carrier.x + (dx / m) * 90, carrier.y + (dy / m) * 90, 320, 60);
  carrier.stumbleTimer = 0.4;
  return true;
}

// Goalkeeper dive: when a shot is on target, the keeper commits toward the
// shot's crossing point. One roll per kick: the first frame the shot is close
// enough decides it, so a shot's save chance is the difficulty's, not one
// roll a frame. Returns true when the keeper gets a glove on it.
export function keeperSaveAttempt(keeper, ball, saveChance, random) {
  if (ball.owner || ball.saveAttempted) return false;
  const goalX = keeper.teamId === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const movingToward = keeper.teamId === 'home' ? ball.vx < -80 : ball.vx > 80;
  if (!movingToward) return false;
  const timeToLine = Math.abs((goalX - ball.x) / (ball.vx || 1));
  if (timeToLine > 0.9) return false;
  const crossY = ball.y + ball.vy * timeToLine;
  const cy = PITCH.y + PITCH.h / 2;
  if (Math.abs(crossY - cy) > GOAL_HALF + 6) return false;
  // The shot is in the save window: one roll, now, for this kick.
  ball.saveAttempted = true;
  if (random() > saveChance) return false;
  // Parry: ball deflects up-field and the keeper commits to the crossing point.
  keeper.y = crossY;
  ball.vx = -ball.vx * 0.45;
  ball.vy = (random() - 0.5) * 420;
  ball.vz = 180;
  return true;
}
