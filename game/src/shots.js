// Pocket Pitch — screenshot staging: deterministic match setups behind the
// ?shot= query param, so each screenshot shows a distinct moment of the game.
// The presets place players and the ball by hand (no gameplay randomness),
// then hand the frame to the normal renderer.

import { FORMATION, PITCH, mulberry32 } from './constants.js';
import { PHASE, resetKickoff } from './match.js';

function placeAt(player, fx, fy) {
  player.x = PITCH.x + fx * PITCH.w;
  player.y = PITCH.y + fy * PITCH.h;
  player.vx = 0;
  player.vy = 0;
  player.faceX = player.teamId === 'home' ? 1 : -1;
  player.faceY = 0;
}

// Spread both teams around the pitch with a seeded jitter, for natural shots.
function scatterTeams(players, seed) {
  const random = mulberry32(seed);
  for (const p of players) {
    const spot = FORMATION[p.number - 1];
    const fx = p.teamId === 'home' ? spot.x : 1 - spot.x;
    const jx = (random() - 0.5) * 0.1;
    const jy = (random() - 0.5) * 0.12;
    placeAt(p, clamp01(fx + jx), clamp01(spot.y + jy));
  }
}

function clamp01(v) {
  return v < 0.03 ? 0.03 : v > 0.97 ? 0.97 : v;
}

// Kickoff: teams in formation, the Foxes' forward on the ball at centre.
function presetKickoff(game) {
  const { match, players, ball } = game;
  resetKickoff(match, players, ball);
  match.phase = PHASE.PLAY;
  match.half = 1;
  match.clock = 0.4; // reads 00:12 on the match clock
  match.scoreHome = 0;
  match.scoreAway = 0;
}

// Attack: 1–0 to the Foxes, second part of the first half; the controlled
// forward carries the ball at the edge of the Herons' box, defenders closing.
function presetAttack(game) {
  const { match, players, ball } = game;
  scatterTeams(players, 7);
  match.phase = PHASE.PLAY;
  match.half = 1;
  match.clock = 68.4; // reads 34:12 on the match clock
  match.scoreHome = 1;
  match.scoreAway = 0;
  const carrier = players.find((p) => p.teamId === 'home' && p.role === 'FW');
  const defender = players.find((p) => p.teamId === 'away' && p.role === 'DF' && p.number === 2);
  const defender2 = players.find((p) => p.teamId === 'away' && p.role === 'DF' && p.number === 3);
  const keeper = players.find((p) => p.teamId === 'away' && p.role === 'GK');
  placeAt(carrier, 0.78, 0.42);
  carrier.faceX = 1;
  placeAt(defender, 0.84, 0.36);
  placeAt(defender2, 0.83, 0.55);
  placeAt(keeper, 0.965, 0.47);
  const mate = players.find((p) => p.teamId === 'home' && p.role === 'MF');
  placeAt(mate, 0.62, 0.62);
  ball.owner = carrier;
  carrier.hasBall = true;
  ball.x = carrier.x + 24;
  ball.y = carrier.y;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  game.controlled = carrier;
  game.charge = 0.55;
}

// Goal: 2–0, late in the second half; the ball is in the net, the crowd is up,
// and the GOAL! banner is showing.
function presetGoal(game) {
  const { match, players, ball } = game;
  scatterTeams(players, 21);
  match.phase = PHASE.GOAL;
  match.phaseTimer = 2.6;
  match.half = 2;
  match.clock = 45.2; // reads 67:36 on the match clock
  match.scoreHome = 2;
  match.scoreAway = 0;
  match.lastGoalTeam = 'home';
  const scorer = players.find((p) => p.teamId === 'home' && p.role === 'FW');
  placeAt(scorer, 0.86, 0.42);
  ball.owner = null;
  ball.x = PITCH.x + PITCH.w + 6;
  ball.y = PITCH.y + PITCH.h / 2 - 18;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  game.crowdExcitement = 1;
  game.controlled = scorer;
}

// Full time: 2–1, result screen with stats.
function presetFulltime(game) {
  const { match } = game;
  match.phase = PHASE.FULLTIME;
  match.half = 2;
  match.clock = 90;
  match.scoreHome = 2;
  match.scoreAway = 1;
  match.stats.shotsHome = 11;
  match.stats.shotsAway = 8;
  match.stats.passesHome = 46;
  match.stats.passesAway = 39;
  match.stats.tacklesHome = 9;
  match.stats.tacklesAway = 12;
  match.stats.possessionHome = 104;
  match.stats.possessionAway = 76;
}

const PRESETS = {
  kickoff: presetKickoff,
  attack: presetAttack,
  goal: presetGoal,
  fulltime: presetFulltime,
};

export function applyShotPreset(game, name) {
  const preset = PRESETS[name];
  if (!preset) return false;
  preset(game);
  return true;
}

export function shotNames() {
  return Object.keys(PRESETS);
}
