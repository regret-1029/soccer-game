# Golden Boot Derby — 5-a-side arcade soccer

A complete, original soccer game that plays offline in a desktop browser
from its own files. No network requests, no libraries, no build step:
open `game/index.html` (or serve `game/` with any static server) and play.

## The game

**Blue vs Red, 5-a-side, 2:00 on the clock.** You are Blue, attacking
right. Most goals wins. Tied at full time? Golden goal — the next goal
takes the derby.

- A striped pitch with chalk lines, penalty boxes, corner arcs, two
  goals with nets, and a dotted crowd in the stands.
- Two teams of five: a goalkeeper, two defenders, two forwards. The
  gold ring marks the player you control; control switches to the blue
  outfielder nearest the ball.
- A real match: dribbling, passing, shooting, goalkeeper saves and
  clearances, kickoffs after every goal, a goal banner, an event log,
  and a full-time screen with the final score and match stats.
- Deterministic: the match is seeded (mulberry32) and runs on a fixed
  60 Hz timestep, so the same seed and inputs always replay the same
  match. `main.ts` proves it by replaying a scripted match twice.

## How to play

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Move your player |
| SHIFT | Sprint |
| SPACE | Shoot at the red goal |
| X or mouse click | Pass toward a teammate (click: toward the cursor) |
| P | Pause |
| M | Sound on/off |
| R | Restart the match |
| ENTER | Kick off from the title / end screen |

Shoot from close in and place it — long shots spray wide, central shots
get saved, and a rocket beats an outfield player but not a keeper who
gets a hand to it. The keeper clears anything he catches upfield.

## Files

- `main.ts` — entry program (Node 22+, stdlib only): verifies the game
  deterministically, copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page; `game/src/` holds the game, one job
  per file:
  - `simulation.mjs` — pure match logic (teams, AI, ball physics,
    goals, clock, golden goal). No browser APIs, so Node can replay it.
  - `random.mjs` — seeded RNG (mulberry32).
  - `render.js` — canvas drawing: pitch, goals, players, ball, HUD.
  - `input.js` — keyboard + mouse input.
  - `audio.js` — synthesised WebAudio sounds (whistle, kick, goal).
  - `shots.js` — deterministic staged scenes for the screenshots.
  - `main.js` — game loop, screens, wiring.
- `screenshots/` — 4 real renders of the game's own code.
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.
- `shots.json` — the screenshot scenes.

## Run it

```sh
# Play: serve game/ with any static server, then open it
python3 -m http.server --directory game 8080
# then open http://localhost:8080

# Verify + build the entry output
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
