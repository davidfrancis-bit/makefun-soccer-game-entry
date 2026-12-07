// Pocket Pitch — team AI: shape, pressing, keeper, and the opponent's
// decisions with the ball (dribble, pass, shoot). Returns desired velocities
// and actions; the game loop applies them. No DOM, no canvas.

import { BALL, DIFFICULTY, GOAL_HALF, PITCH, PLAYER, clamp, distance } from './constants.js';
import { kickBall } from './physics.js';

export function goalXFor(teamId) {
  return teamId === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

export function ownGoalXFor(teamId) {
  return teamId === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

// Where a player should stand when their team does not have the ball:
// their formation spot, shifted toward the ball so the shape stays compact.
export function shapeTarget(player, ball, teamAttacking) {
  const attackRight = player.teamId === 'home';
  const shift = teamAttacking ? 0.16 : -0.06;
  const fx = attackRight ? clamp(player.homeX / PITCH.w + shift, 0.03, 0.97) : clamp(player.homeX / PITCH.w - shift, 0.03, 0.97);
  const ballPull = 0.22;
  const tx = player.homeX + (ball.x - player.homeX) * ballPull * (teamAttacking ? 1 : 0.6);
  const ty = player.homeY + (ball.y - player.homeY) * ballPull;
  return { x: clamp(tx, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: clamp(ty, PITCH.y + 20, PITCH.y + PITCH.h - 20), _fx: fx };
}

// Steer a player toward a point at up to `speed`; returns {vx, vy}.
export function steerToward(player, tx, ty, speed) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { vx: 0, vy: 0 };
  return { vx: (dx / d) * speed, vy: (dy / d) * speed };
}

// Pick the best pass target for `passer`: the teammate most in the direction
// the passer faces, weighted toward moving up-field. Returns null if none.
export function choosePassTarget(passer, teammates) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === passer || mate.role === 'GK') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 40 || d > 620) continue;
    const facing = (dx * passer.faceX + dy * passer.faceY) / d;
    const forward = passer.teamId === 'home' ? dx / d : -dx / d;
    const score = facing * 1.4 + forward * 1.0 - d / 900;
    if (score > bestScore) { best = mate; bestScore = score; }
  }
  return best;
}

// Pass to a teammate, leading them so the ball meets their run.
export function passTo(ball, passer, mate, match) {
  const lead = 0.32;
  const tx = mate.x + mate.vx * lead;
  const ty = mate.y + mate.vy * lead;
  kickBall(ball, passer, tx, ty, BALL.passSpeed, 40);
  if (match) {
    if (passer.teamId === 'home') match.stats.passesHome += 1;
    else match.stats.passesAway += 1;
  }
}

// Shoot at the opponent's goal from `shooter` with power 0..1. Aims at a
// corner away from the keeper, with a little error so not every shot is perfect.
// The lift is solved from the flight time, so the ball rises on its way and
// drops back under the bar as it crosses the line.
export function shootAtGoal(ball, shooter, power, random) {
  const gx = goalXFor(shooter.teamId);
  const cy = PITCH.y + PITCH.h / 2;
  const post = (random() < 0.5 ? -1 : 1) * (26 + random() * 18);
  const speed = BALL.shootMin + (BALL.shootMax - BALL.shootMin) * clamp(power, 0, 1);
  const dist = Math.hypot(gx - shooter.x, (cy + post) - shooter.y);
  const flightTime = dist / speed;
  const lift = 750 * flightTime + 15 / flightTime + (random() - 0.5) * 60;
  kickBall(ball, shooter, gx, cy + post, speed, lift);
}

// One AI tick for a single outfield player who is NOT controlled by the human.
// Returns an action the loop should apply: {type:'shoot'|'pass', ...} or null.
export function aiOutfieldTick(player, ball, teammates, opponents, difficulty, dt, random) {
  const diff = DIFFICULTY[difficulty];
  const speed = PLAYER.walkSpeed * diff.aiSpeed;
  const carrier = ball.owner;
  const myTeamHasBall = carrier && carrier.teamId === player.teamId;
  const iHaveBall = carrier === player;

  if (iHaveBall) {
    // With the ball: drive at goal, pass when pressed, shoot in range.
    const gx = goalXFor(player.teamId);
    const cy = PITCH.y + PITCH.h / 2;
    const distGoal = distance(player.x, player.y, gx, cy);
    const nearestFoe = opponents.reduce((best, o) => {
      const d = distance(player.x, player.y, o.x, o.y);
      return d < best.d ? { p: o, d } : best;
    }, { p: null, d: Infinity });
    if (distGoal < 260 && random() < dt * diff.aiShoot * 1.6) {
      return { type: 'shoot', power: 0.55 + random() * 0.4 };
    }
    if (nearestFoe.d < 55 && random() < dt * 2.2) {
      const mate = choosePassTarget(player, teammates);
      if (mate) return { type: 'pass', target: mate };
    }
    // Dribble: toward goal, but veer away from the nearest presser.
    let tx = gx;
    let ty = cy + (player.y < cy ? -60 : 60) * 0.3;
    if (nearestFoe.p) {
      tx += (player.x - nearestFoe.p.x) * 0.4;
      ty += (player.y - nearestFoe.p.y) * 0.4;
    }
    return { type: 'move', ...steerToward(player, tx, ty, speed) };
  }

  if (myTeamHasBall) {
    // Support run: push up-field into space ahead of the carrier.
    const forward = player.teamId === 'home' ? 1 : -1;
    const tx = clamp(carrier.x + forward * 130, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    const laneY = player.homeY + (ball.y - player.homeY) * 0.3;
    return { type: 'move', ...steerToward(player, tx, clamp(laneY, PITCH.y + 30, PITCH.y + PITCH.h - 30), speed * 0.92) };
  }

  // Defending: the nearest two press the carrier, the rest hold shape.
  const sorted = [...teammates].sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
  const pressers = sorted.slice(0, 2);
  if (pressers.includes(player) && carrier) {
    const lead = 0.18;
    return { type: 'move', ...steerToward(player, carrier.x + carrier.vx * lead, carrier.y + carrier.vy * lead, speed * 1.04) };
  }
  const spot = shapeTarget(player, ball, false);
  return { type: 'move', ...steerToward(player, spot.x, spot.y, speed * 0.85) };
}

// Keeper positioning: stand on the line between the ball and the goal's centre,
// a step off the line; on a shot, the physics layer decides the save.
export function aiKeeperTick(keeper, ball, difficulty) {
  const diff = DIFFICULTY[difficulty];
  const gx = ownGoalXFor(keeper.teamId);
  const cy = PITCH.y + PITCH.h / 2;
  const stepOff = 26;
  const gxIn = keeper.teamId === 'home' ? gx + stepOff : gx - stepOff;
  // Project the ball onto the goal line to pick the keeper's y.
  const t = clamp((gxIn - ball.x) / ((gx - ball.x) || 1), 0, 1);
  const lineY = ball.y + (cy - ball.y) * (1 - t) * 0.35;
  const ty = clamp(cy + (lineY - cy) * 0.55, cy - GOAL_HALF - 10, cy + GOAL_HALF + 10);
  const speed = PLAYER.walkSpeed * diff.aiSpeed * 1.05;
  return { type: 'move', ...steerToward(keeper, gxIn, ty, speed) };
}

// When the human's team loses the ball, control passes to the nearest outfield
// player to the ball; when they win it, control goes to the carrier.
export function pickControlledPlayer(players, teamId, ball) {
  const outfield = players.filter((p) => p.teamId === teamId && p.role !== 'GK');
  if (ball.owner && ball.owner.teamId === teamId) return ball.owner;
  let best = outfield[0];
  let bestDist = Infinity;
  for (const p of outfield) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) { best = p; bestDist = d; }
  }
  return best;
}
