// Pocket Pitch — game loop and wiring: input, AI, physics, match phases,
// sound and rendering. The only module that touches the DOM and the clock.

import {
  BALL, CANVAS_HEIGHT, CANVAS_WIDTH, DIFFICULTY_ORDER, FORMATION,
  GOAL_HALF, PITCH, PLAYER, TEAM_AWAY, TEAM_HOME, clamp, distance, mulberry32,
} from './constants.js';
import { makeBall, makePlayer, stepBall, stepPlayer, dribbleBall, tryPickup, attemptTackle, keeperSaveAttempt } from './physics.js';
import { PHASE, clockText, makeMatch, recordGoal, recordShot, recordTackle, resetKickoff, startMatch, stepMatch } from './match.js';
import { aiKeeperTick, aiOutfieldTick, choosePassTarget, passTo, pickControlledPlayer, shootAtGoal } from './ai.js';
import { drawMatchFrame, drawResultScreen, drawTitleScreen, makeCrowdDots } from './render.js';
import { applyShotPreset } from './shots.js';
import { attachInput, consumeClick, consumePressed, makeInput, moveVector } from './input.js';
import {
  ensureAudio, playClick, playGoalCheer, playKick, playPass, playSave,
  playWhistle, setCrowd,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let lastNow = 0;

const input = makeInput();
attachInput(input, canvas);

// The game object: everything the renderer and the shot presets read.
const game = {
  players: [],
  ball: makeBall(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2),
  match: makeMatch(),
  difficulty: 'pro',
  controlled: null,
  charge: 0,
  charging: false,
  paused: false,
  crowdExcitement: 0,
  crowdDots: makeCrowdDots(20261207),
  time: 0,
  buttons: [],
  random: mulberry32((Date.now() % 2147483647) || 1),
  shotMode: null,
  frames: 0,
};

function buildTeams() {
  game.players = [];
  for (const team of [TEAM_HOME, TEAM_AWAY]) {
    FORMATION.forEach((spot, i) => {
      const fx = team.id === 'home' ? spot.x : 1 - spot.x;
      game.players.push(makePlayer(
        team.id, spot.role, i + 1,
        PITCH.x + fx * PITCH.w, PITCH.y + spot.y * PITCH.h,
      ));
    });
  }
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function kickoff() {
  startMatch(game.match);
  resetKickoff(game.match, game.players, game.ball);
  game.controlled = pickControlledPlayer(game.players, 'home', game.ball);
  game.charge = 0;
  game.charging = false;
  game.paused = false;
  game.crowdExcitement = 0.25;
  playWhistle(1);
  announce(`Kick off. ${TEAM_HOME.name} ${game.match.scoreHome}, ${TEAM_AWAY.name} ${game.match.scoreAway}.`);
}

// Phase changes the match machine reports; the loop reacts to them here.
function onPhase(phase, previous) {
  if (phase === PHASE.PLAY && previous === PHASE.GOAL) {
    resetKickoff(game.match, game.players, game.ball);
    game.controlled = pickControlledPlayer(game.players, 'home', game.ball);
  }
  if (phase === PHASE.KICKOFF && previous === PHASE.HALFTIME) {
    resetKickoff(game.match, game.players, game.ball);
    game.controlled = pickControlledPlayer(game.players, 'home', game.ball);
    playWhistle(1);
  }
  if (phase === PHASE.HALFTIME) playWhistle(2);
  if (phase === PHASE.FULLTIME) {
    playWhistle(3);
    announce(`Full time. ${TEAM_HOME.name} ${game.match.scoreHome}, ${TEAM_AWAY.name} ${game.match.scoreAway}.`);
  }
}

function handleGoal(scoringTeam) {
  recordGoal(game.match, scoringTeam);
  game.crowdExcitement = 1;
  game.charge = 0;
  game.charging = false;
  playGoalCheer();
  playWhistle(1);
  announce(`Goal! ${scoringTeam === 'home' ? TEAM_HOME.name : TEAM_AWAY.name} score. ${game.match.scoreHome} ${game.match.scoreAway}.`);
}

function humanShoot(power) {
  const shooter = game.controlled;
  if (!shooter || game.ball.owner !== shooter) return;
  shootAtGoal(game.ball, shooter, power, game.random);
  recordShot(game.match, 'home');
  playKick(power);
}

function humanPass(target) {
  const passer = game.controlled;
  if (!passer || game.ball.owner !== passer) return;
  const mate = target
    || choosePassTarget(passer, game.players.filter((p) => p.teamId === 'home'));
  if (!mate) return;
  passTo(game.ball, passer, mate, game.match);
  playPass();
  game.controlled = mate;
}

function stepPlay(dt) {
  const { match, ball, players } = game;
  const pressed = consumePressed(input);

  if (pressed.has('pause')) {
    game.paused = !game.paused;
    announce(game.paused ? 'Paused.' : 'Resumed.');
  }
  if (pressed.has('restart')) {
    kickoff();
    return;
  }
  if (game.paused) return;
  // The ball is dead during kickoff and goal celebrations: it sits where the
  // phase left it (in the net, on the spot) until the next kickoff resets it.
  if (match.phase !== PHASE.PLAY) return;

  // --- Human input on the controlled player ---
  const controlled = game.controlled;
  const move = moveVector(input);
  let speed = PLAYER.walkSpeed;
  const sprinting = input.keys.has('sprint') && controlled && controlled.stamina > 5 && (move.x !== 0 || move.y !== 0);
  if (sprinting) {
    speed = PLAYER.sprintSpeed;
    controlled.stamina = clamp(controlled.stamina - PLAYER.sprintDrain * dt, 0, 100);
  } else if (controlled) {
    controlled.stamina = clamp(controlled.stamina + PLAYER.sprintRegen * dt, 0, 100);
  }
  if (controlled && controlled.stumbleTimer <= 0) {
    stepPlayer(controlled, move.x * speed, move.y * speed, dt);
  }

  // Shooting: hold SPACE to charge, release to strike.
  if (input.keys.has('shoot') && ball.owner === controlled && controlled) {
    game.charging = true;
    game.charge = clamp(game.charge + dt / 0.9, 0, 1);
  } else if (game.charging) {
    humanShoot(game.charge);
    game.charging = false;
    game.charge = 0;
  }
  if (pressed.has('pass')) humanPass(null);
  if (pressed.has('tackle') && controlled) {
    if (attemptTackle(controlled, ball)) {
      recordTackle(match, 'home');
      playKick(0.3);
    }
  }

  // Mouse: click a teammate to pass to them.
  const click = consumeClick(input);
  if (click && ball.owner === controlled) {
    let best = null;
    let bestDist = 46;
    for (const mate of players) {
      if (mate.teamId !== 'home' || mate === controlled || mate.role === 'GK') continue;
      const d = distance(mate.x, mate.y, click.x, click.y);
      if (d < bestDist) { best = mate; bestDist = d; }
    }
    if (best) humanPass(best);
  }

  // --- AI for everyone else ---
  for (const p of players) {
    if (p === controlled) continue;
    if (p.role === 'GK') {
      const action = aiKeeperTick(p, ball, game.difficulty);
      stepPlayer(p, action.vx, action.vy, dt);
      continue;
    }
    const action = aiOutfieldTick(
      p, ball,
      players.filter((q) => q.teamId === p.teamId),
      players.filter((q) => q.teamId !== p.teamId),
      game.difficulty, dt, game.random,
    );
    if (action.type === 'move') {
      if (p.stumbleTimer <= 0) stepPlayer(p, action.vx, action.vy, dt);
    } else if (action.type === 'shoot' && ball.owner === p) {
      shootAtGoal(ball, p, action.power, game.random);
      recordShot(match, p.teamId);
      playKick(action.power);
    } else if (action.type === 'pass' && ball.owner === p) {
      passTo(ball, p, action.target, match);
      playPass();
    }
  }

  // AI defenders press with the occasional slide tackle — but a player winding
  // up a charged shot cannot be tackled mid-swing, so shooting stays viable.
  const carrier = ball.owner;
  if (carrier && carrier.teamId === 'home' && !(game.charging && carrier === game.controlled)) {
    for (const foe of players) {
      if (foe.teamId !== 'away' || foe.role === 'GK') continue;
      if (distance(foe.x, foe.y, carrier.x, carrier.y) < 30 && game.random() < dt * 0.45) {
        if (attemptTackle(foe, ball)) recordTackle(match, 'away');
      }
    }
  }

  // --- Ball ---
  if (ball.owner) {
    dribbleBall(ball, ball.owner);
  } else {
    const goal = stepBall(ball, dt);
    if (goal === 'goal-home') handleGoal('home');
    else if (goal === 'goal-away') handleGoal('away');
    else {
      // Keeper save attempts on fast shots at goal.
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 400) {
        for (const keeper of players.filter((p) => p.role === 'GK')) {
          if (keeperSaveAttempt(keeper, ball, { amateur: 0.22, pro: 0.38, legend: 0.55 }[game.difficulty], game.random)) {
            playSave();
            break;
          }
        }
      }
      tryPickup(ball, players);
    }
  }

  // Control follows the ball: the carrier, or the nearest outfield player.
  game.controlled = pickControlledPlayer(players, 'home', ball);

  // Possession clock.
  if (ball.owner) {
    if (ball.owner.teamId === 'home') match.stats.possessionHome += dt;
    else match.stats.possessionAway += dt;
  }
}

function handleTitleClick(click) {
  if (!click) return;
  for (const button of game.buttons) {
    if (click.x >= button.x && click.x <= button.x + button.w
      && click.y >= button.y && click.y <= button.y + button.h) {
      if (button.id.startsWith('difficulty:')) {
        game.difficulty = button.id.split(':')[1];
        playClick();
      } else if (button.id === 'kickoff') {
        ensureAudio();
        playClick();
        kickoff();
      }
      return;
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  // Real elapsed time (clamped), so the match runs at true speed whatever the
  // display's refresh rate is.
  const dt = lastNow === 0 ? 0.016 : Math.min(Math.max((now - lastNow) / 1000, 0), 0.05);
  lastNow = now;
  game.time += dt;
  game.frames += 1;

  if (game.match.phase === PHASE.TITLE) {
    const pressed = consumePressed(input);
    if (pressed.has('confirm')) { ensureAudio(); kickoff(); }
    handleTitleClick(consumeClick(input));
    game.buttons = drawTitleScreen(ctx, game.difficulty, input.mouseX, input.mouseY, game.time);
  } else if (game.match.phase === PHASE.FULLTIME) {
    const pressed = consumePressed(input);
    if (pressed.has('confirm') || pressed.has('restart')) kickoff();
    const click = consumeClick(input);
    if (click) {
      for (const button of game.buttons) {
        if (click.x >= button.x && click.x <= button.x + button.w
          && click.y >= button.y && click.y <= button.y + button.h
          && button.id === 'kickoff') {
          playClick();
          kickoff();
        }
      }
    }
    drawMatchFrame(ctx, game);
    game.buttons = drawResultScreen(ctx, game.match, input.mouseX, input.mouseY);
  } else {
    // In shot mode the staged frame is frozen: no clock, no AI, no physics,
    // so the screenshot shows exactly the preset moment.
    if (!game.shotMode) {
      const previous = game.match.phase;
      stepMatch(game.match, dt, null, (phase) => onPhase(phase, previous));
      if (game.match.phase === PHASE.PLAY || game.match.phase === PHASE.GOAL || game.match.phase === PHASE.KICKOFF) {
        stepPlay(dt);
      }
    }
    // Crowd excitement decays back to a murmur.
    game.crowdExcitement = Math.max(0.08, game.crowdExcitement - dt * 0.12);
    setCrowd(game.crowdExcitement);
    drawMatchFrame(ctx, game);
  }

  // Screenshot readiness: two painted frames, then the driver may capture.
  if (game.frames === 2) window.__shotReady = true;
  if (game.frames === 1) window.__shotReady = false;
}

// --- Boot ---
buildTeams();
resetKickoff(game.match, game.players, game.ball);
game.controlled = pickControlledPlayer(game.players, 'home', game.ball);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.shotMode = shot;
  // A shot preset stages the match, then the normal frame loop paints it.
  game.match.phase = PHASE.PLAY;
  if (applyShotPreset(game, shot)) {
    announce(`Screenshot preset: ${shot}.`);
  }
}

window.addEventListener('keydown', () => ensureAudio(), { once: true });
window.addEventListener('click', () => ensureAudio(), { once: true });
window.__pocketPitch = game;
requestAnimationFrame(frame);
