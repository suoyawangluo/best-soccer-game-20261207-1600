# Sunset Strikers — Ember Cup Final

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/suoyawangluo/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/suoyawangluo/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original 5-a-side soccer game that plays offline in a desktop browser from its own files. Built for the [Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty on make.fun.

![Sunset Strikers kick-off](screenshots/1-start.jpg)

## Play it

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server, e.g. `node serve.ts` → http://localhost:8080). No network request, no build step.

You are the Ember Foxes' No. 10, against the Harbour Gulls, in a 2-minute Ember Cup Final.

| Control | Action |
|---|---|
| WASD / Arrow keys | Move |
| SHIFT | Sprint (drains stamina, shown under your player) |
| SPACE (hold, release) | Shoot — hold longer for a harder, rising shot |
| X | Pass to the best teammate ahead |
| Click the pitch | Pass toward the click |
| R | Restart after full time |
| ENTER / click | Kick off |

## What is in the game

- **A real match**: kick-off, 2:00 clock, scoreboard, goal celebrations with confetti and a roaring crowd, full-time report with the goal log, shots, passes and possession.
- **Depth**: passing to space, pressing and tackling (stay on a carrier to knock the ball loose), shooting with charge power, sprint stamina, goalkeepers who track the ball, rush loose balls and dive to parry shots back up the pitch.
- **Feel**: passes that travel, shots that rise off the turf (watch the shadow), a crowd that bounces and erupts on goals, and synthesised sound — whistle, kick thump, crowd roar — made with WebAudio, no audio files.
- **Look**: a striped pitch with marked boxes and corner arcs, two goals with nets, readable red/blue kits with numbers, ad boards, and stands full of supporters.

## How it was built

The game is plain static files under `game/` (ES modules, no library, no network):

- `game/src/config.js` — every number: pitch, teams, timings, colours
- `game/src/random.js` — seeded RNG, so a screenshot scene replays exactly
- `game/src/audio.js` — synthesised sound effects with WebAudio
- `game/src/input.js` — keyboard and mouse state
- `game/src/physics.js` — ball and player movement, kicks, passes, shots, tackling, goalkeeper parries
- `game/src/ai.js` — teammates, opponents and goalkeepers; the autopilot that plays the human side in the screenshot scenes
- `game/src/match.js` — the state machine: title, countdown, play, goal celebration, full time; scoreboard, clock and stats
- `game/src/render.js` — every pixel: stadium, pitch, players, ball, scoreboard, overlays
- `game/src/shots.js` — the screenshot scenes: each plays the real rules forward from kick-off with the autopilot, so every screenshot is a real render of the game
- `game/src/main.js` — the fixed-step loop that wires it together

Screenshots (`screenshots/`, the first by name is the cover) are real renders of the game in headless Chromium, staged by `shots.json` (`?shot=start|play|goal|end&seed=7`): the title over kick-off, open play, a goal celebration, and the full-time report.

`main.ts` (Node 22, standard library only) hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library. Check it locally with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
