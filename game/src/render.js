// Pocket Pitch — canvas rendering: pitch, crowd, players, ball, scoreboard,
// banners and screens. Drawing only; all game state comes from the caller.

import {
  BALL_RADIUS, CANVAS_HEIGHT, CANVAS_WIDTH, DIFFICULTY, DIFFICULTY_ORDER,
  GOAL_DEPTH, GOAL_HALF, PITCH, PLAYER_RADIUS, TEAM_AWAY, TEAM_HOME,
  clamp, mulberry32,
} from './constants.js';
import { clockText, halfLabel, possessionPercent, resultText } from './match.js';

export function makeCrowdDots(seed) {
  const random = mulberry32(seed);
  const dots = [];
  const rows = 3;
  for (let row = 0; row < rows; row += 1) {
    for (let x = PITCH.x - 20; x < PITCH.x + PITCH.w + 20; x += 16) {
      dots.push({ x, y: PITCH.y - 34 + row * 14, top: true, hue: random(), phase: random() * 6.28 });
      dots.push({ x, y: PITCH.y + PITCH.h + 22 + row * 14, top: false, hue: random(), phase: random() * 6.28 });
    }
  }
  return dots;
}

const CROWD_COLORS = ['#ffd23e', '#ff8a5c', '#8fd6ff', '#ffffff', '#ff6b9d', '#b8f28a'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  ctx.fillStyle = '#1d5c2e';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Mowing stripes.
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f8a44' : '#2a7d3d';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / 12, PITCH.y, PITCH.w / 12, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + PITCH.h / 2 - 130, 150, 260);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.y + PITCH.h / 2 - 78, 62, 156);
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(x0 + dir * 104, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + dir * 104, PITCH.y + PITCH.h / 2, 82, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0, a1] of [
    [PITCH.x, PITCH.y, 0, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2, Math.PI],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI, Math.PI * 1.5],
    [PITCH.x, PITCH.y + PITCH.h, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a1);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    const x1 = side === 0 ? PITCH.x : PITCH.x + PITCH.w + GOAL_DEPTH;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x0, x1), cy - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let gx = Math.min(x0, x1); gx <= Math.max(x0, x1); gx += 6) {
      ctx.beginPath(); ctx.moveTo(gx, cy - GOAL_HALF); ctx.lineTo(gx, cy + GOAL_HALF); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x1, cy - GOAL_HALF);
    ctx.lineTo(x0, cy - GOAL_HALF);
    ctx.lineTo(x0, cy + GOAL_HALF);
    ctx.lineTo(x1, cy + GOAL_HALF);
    ctx.stroke();
  }
}

function drawCrowd(ctx, dots, excitement, time) {
  for (const dot of dots) {
    const bounce = excitement * Math.abs(Math.sin(time * 9 + dot.phase)) * 7;
    ctx.fillStyle = CROWD_COLORS[Math.floor(dot.hue * CROWD_COLORS.length)];
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - bounce, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, player, isControlled, time) {
  const team = player.teamId === 'home' ? TEAM_HOME : TEAM_AWAY;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + PLAYER_RADIUS * 0.8, PLAYER_RADIUS * 0.95, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 7 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: jersey circle with trim ring, skin-tone head dot facing the run.
  ctx.fillStyle = team.jersey;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = team.skin;
  ctx.beginPath();
  ctx.arc(player.x + player.faceX * 5, player.y + player.faceY * 5 - 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = team.number;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 5);
  // Stamina arc under the controlled player.
  if (isControlled && player.stamina < 99) {
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = player.stamina > 35 ? '#7dff8a' : '#ff5c5c';
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 12, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  const heightScale = 1 + ball.z / 220;
  const shadowScale = clamp(1 - ball.z / 500, 0.55, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.3 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 6, BALL_RADIUS * shadowScale, (BALL_RADIUS * 0.5) * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS * heightScale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS * heightScale, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagons, so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3 * heightScale, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + 0.6;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 6 * heightScale, by + Math.sin(a) * 6 * heightScale, 1.8 * heightScale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Motion trail for fast balls.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 480) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x - (ball.vx / speed) * 6, by - (ball.vy / speed) * 6);
    ctx.stroke();
  }
}

function drawScoreboard(ctx, match) {
  const w = 560;
  const h = 52;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(10,16,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = '#ff6b5e';
  ctx.textAlign = 'right';
  ctx.fillText(TEAM_HOME.short, x + 128, y + h / 2);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${match.scoreHome}  –  ${match.scoreAway}`, x + w / 2, y + h / 2 + 1);
  ctx.fillStyle = '#8fd6ff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(TEAM_AWAY.short, x + w - 128, y + h / 2);
  // Clock + half, right of the score.
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 19px system-ui, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(clockText(match), x + w / 2 + 118, y + 15);
  ctx.fillStyle = '#c9e8c9';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(halfLabel(match), x + w / 2 + 118, y + 36);
}

function drawChargeBar(ctx, charge) {
  if (charge <= 0) return;
  const w = 150;
  const h = 10;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = CANVAS_HEIGHT - 84;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 6);
  ctx.fill();
  ctx.fillStyle = charge > 0.85 ? '#ff5c5c' : '#ffd23e';
  roundRect(ctx, x, y, w * clamp(charge, 0, 1), h, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER — release SPACE', CANVAS_WIDTH / 2, y - 12);
}

function drawBanner(ctx, big, small) {
  ctx.fillStyle = 'rgba(8,12,9,0.55)';
  ctx.fillRect(0, CANVAS_HEIGHT / 2 - 74, CANVAS_WIDTH, 148);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(big, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 18);
  if (small) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(small, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 38);
  }
}

function drawHints(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Move  WASD / Arrows      Pass  X  (or click a teammate)      Shoot  hold SPACE      Tackle  Z      Sprint  SHIFT      Pause  P', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 16);
}

// Title screen. Returns the clickable buttons for this frame.
export function drawTitleScreen(ctx, difficulty, hoverX, hoverY, time) {
  drawPitch(ctx);
  drawGoals(ctx);
  ctx.fillStyle = 'rgba(8,16,10,0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 76px system-ui, sans-serif';
  ctx.fillText('POCKET PITCH', CANVAS_WIDTH / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Ember Foxes  vs  Harbor Herons  —  5-a-side street soccer', CANVAS_WIDTH / 2, 208);
  ctx.fillStyle = '#c9e8c9';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Two 45-minute halves in three real minutes. Walls keep the ball in play — no throw-ins, no stoppages.', CANVAS_WIDTH / 2, 244);
  ctx.fillText('Pass, press, shoot. Beat the keeper, hear the crowd.', CANVAS_WIDTH / 2, 272);

  const buttons = [];
  const bw = 170;
  const bh = 54;
  const gap = 24;
  const totalW = bw * 3 + gap * 2;
  const bx = (CANVAS_WIDTH - totalW) / 2;
  const by = 330;
  DIFFICULTY_ORDER.forEach((key, i) => {
    const x = bx + i * (bw + gap);
    const selected = difficulty === key;
    const hovered = hoverX >= x && hoverX <= x + bw && hoverY >= by && hoverY <= by + bh;
    ctx.fillStyle = selected ? '#ffd23e' : hovered ? '#3d6b4a' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, x, by, bw, bh, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, by, bw, bh, 10);
    ctx.stroke();
    ctx.fillStyle = selected ? '#1d2b1f' : '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(DIFFICULTY[key].label, x + bw / 2, by + bh / 2);
    buttons.push({ id: `difficulty:${key}`, x, y: by, w: bw, h: bh });
  });

  const kx = (CANVAS_WIDTH - 300) / 2;
  const ky = 430;
  const kickHovered = hoverX >= kx && hoverX <= kx + 300 && hoverY >= ky && hoverY <= ky + 64;
  ctx.fillStyle = kickHovered ? '#ffdf5e' : '#ffd23e';
  roundRect(ctx, kx, ky, 300, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#1d2b1f';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('KICK OFF', CANVAS_WIDTH / 2, ky + 33);
  buttons.push({ id: 'kickoff', x: kx, y: ky, w: 300, h: 64 });

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Move  WASD / Arrows      Pass  X  or click a teammate      Shoot  hold SPACE, release to strike', CANVAS_WIDTH / 2, 540);
  ctx.fillText('Tackle  Z      Sprint  SHIFT (uses stamina)      Pause  P      Restart  R', CANVAS_WIDTH / 2, 566);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('An original game — no real clubs, no licensed names. Sounds are synthesized live; nothing is downloaded.', CANVAS_WIDTH / 2, 610);
  return buttons;
}

// Full-time screen. Returns the clickable buttons for this frame.
export function drawResultScreen(ctx, match, hoverX, hoverY) {
  ctx.fillStyle = 'rgba(8,16,10,0.78)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`${TEAM_HOME.name}  ${match.scoreHome} – ${match.scoreAway}  ${TEAM_AWAY.name}`, CANVAS_WIDTH / 2, 205);
  ctx.fillStyle = '#c9e8c9';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(resultText(match), CANVAS_WIDTH / 2, 258);

  const poss = possessionPercent(match);
  const rows = [
    ['Shots', match.stats.shotsHome, match.stats.shotsAway],
    ['Passes', match.stats.passesHome, match.stats.passesAway],
    ['Tackles', match.stats.tacklesHome, match.stats.tacklesAway],
    ['Possession %', poss.home, poss.away],
  ];
  ctx.font = 'bold 20px system-ui, sans-serif';
  let ry = 320;
  for (const [label, home, away] of rows) {
    ctx.fillStyle = '#ff6b5e';
    ctx.textAlign = 'right';
    ctx.fillText(String(home), CANVAS_WIDTH / 2 - 90, ry);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, CANVAS_WIDTH / 2, ry);
    ctx.fillStyle = '#8fd6ff';
    ctx.textAlign = 'left';
    ctx.fillText(String(away), CANVAS_WIDTH / 2 + 90, ry);
    ry += 36;
  }

  const rx = (CANVAS_WIDTH - 300) / 2;
  const ry2 = 500;
  const hovered = hoverX >= rx && hoverX <= rx + 300 && hoverY >= ry2 && hoverY <= ry2 + 64;
  ctx.fillStyle = hovered ? '#ffdf5e' : '#ffd23e';
  roundRect(ctx, rx, ry2, 300, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#1d2b1f';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('PLAY AGAIN', CANVAS_WIDTH / 2, ry2 + 33);
  return [{ id: 'kickoff', x: rx, y: ry2, w: 300, h: 64 }];
}

// The main in-match frame. Returns no buttons (clicks go to pass targets).
export function drawMatchFrame(ctx, view) {
  const { players, ball, match, controlled, charge, crowdDots, crowdExcitement, time, paused } = view;
  drawPitch(ctx);
  drawGoals(ctx);
  drawCrowd(ctx, crowdDots, crowdExcitement, time);
  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, p === controlled, time);
  drawBall(ctx, ball);
  drawScoreboard(ctx, match);
  drawChargeBar(ctx, charge);
  drawHints(ctx);
  if (match.phase === 'goal') {
    const scorer = match.lastGoalTeam === 'home' ? TEAM_HOME.name : TEAM_AWAY.name;
    drawBanner(ctx, 'GOAL!', `${scorer}  ${match.scoreHome} – ${match.scoreAway}`);
  } else if (match.phase === 'halftime') {
    drawBanner(ctx, 'HALF TIME', `${TEAM_HOME.short} ${match.scoreHome} – ${match.scoreAway} ${TEAM_AWAY.short}   •   second half coming up`);
  } else if (match.phase === 'kickoff') {
    drawBanner(ctx, match.half === 1 ? 'KICK OFF!' : 'SECOND HALF', match.half === 1 ? 'Ember Foxes to start' : 'Harbor Herons to start');
  }
  if (paused) drawBanner(ctx, 'PAUSED', 'Press P to resume  •  R to restart');
}
