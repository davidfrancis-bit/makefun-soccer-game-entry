[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/davidfrancis-bit/makefun-soccer-game-entry/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/davidfrancis-bit/makefun-soccer-game-entry/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Pocket Pitch

A 5-a-side street soccer game, built for the [make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600).

Ember Foxes in red against Harbor Herons in blue, two 45-minute halves in
three real minutes. Walls keep the ball in play — no throw-ins, no stoppages.
Pass, press, shoot. Beat the keeper, hear the crowd.

## How to play

Open `game/index.html` in a desktop browser. No build step, no network — the
game is plain static files, and all art and sound are made in code.

- **Move** — WASD or arrow keys. The gold ring marks the player you control;
  control follows the ball, switching to the carrier or the nearest outfield
  player.
- **Pass** — X, or click a teammate. Passes lead the receiver's run.
- **Shoot** — hold SPACE to charge the shot, release to strike. The shot
  rises and drops under the bar; the keeper gets one diving save per shot.
- **Tackle** — Z, a slide tackle with a cooldown. Miss and you stumble.
- **Sprint** — SHIFT, which drains stamina (the arc under your player).
- **P** pauses · **R** restarts · **Enter** kicks off from the title screen.

Pick a difficulty on the title screen — Amateur, Pro, or Legend — and the
opponent's speed, reactions, shooting, and keeper all step up. After the
final whistle the result screen shows the score plus shots, passes, tackles,
and possession.

## Files

- `game/` — the playable game (canvas, no libraries, no network requests)
  - `game/src/constants.js` — pitch geometry, teams, and tuning
  - `game/src/physics.js` — ball and player movement, goals, tackles, saves
  - `game/src/match.js` — clock, score, halves, and the match state machine
  - `game/src/ai.js` — team shape, pressing, keeper, passing and shooting
  - `game/src/render.js` — all the painting: pitch, crowd, players, scoreboard
  - `game/src/input.js` — keyboard and mouse
  - `game/src/audio.js` — WebAudio synthesis, no audio files
  - `game/src/shots.js` — the staged screenshot scenes
  - `game/src/main.js` — the game loop and wiring
- `tests/` — unit and logic tests (`node --test tests/*.test.mjs`)
- `screenshots/` — four real renders of the game's own code in headless Chrome
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` (run with
  `MAKEFUN_OUTPUT_DIR=out node main.ts`)

## License

SPDX-License-Identifier: MIT — see [LICENSE](LICENSE).
