# Neon Street Cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/rizalarkana77/best-soccer-game-20261207-1600-remake/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/rizalarkana77/best-soccer-game-20261207-1600-remake/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original 5-a-side street soccer game for the
[make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
It runs in a desktop browser from static files with no network request,
played with keyboard and mouse.

## The game

Under the floodlights of a walled street court, the **Neon Vipers** take on the
**Ember Wolves** in fast 5-a-side football: two halves on a neon-lined court,
a golden-goal decider when level, and a penalty shootout if nobody breaks
through. The crowd bounces, the LED boards scroll, and every goal rains
confetti.

- **You control one Viper at a time** — the ball carrier in attack, the
  nearest defender without it (Q switches). WASD / arrows to move,
  hold SPACE to charge a shot, X to pass, C to tackle, SHIFT to sprint
  (stamina matters), click to pass toward the mouse.
- **Real match flow** — kickoff, halves with swapped ends, half-time,
  golden goal, penalties (aim with the keys, hold SPACE for power; then
  mind the goal as keeper), full-time stats and a trophy ceremony.
- **Living opponents** — teammates make support runs, defenders press and
  contain, keepers guard their line and dive at shots. Three difficulties:
  Street, Pro, Legend.
- **Three ways to play** — Quick Match, Golden Goal (first goal wins),
  Penalty Shootout.
- **Attract mode** — the menu plays an AI-vs-AI demo behind it.
- **Synthesized sound** — kicks, whistles, cheers and a goal jingle, all
  built with WebAudio. No audio files, no network.

## Play it

```sh
node serve.ts        # then open http://localhost:8078/
```

or open `game/index.html` from any static server. Everything the game loads
is a file under `game/` (or a `data:` URI) — there is no build step.

## Screenshots

The four screenshots under `screenshots/` are real renders of this game's own
code, taken in headless Chromium at 1280×720 with deterministic staged
frames (`?shot=kickoff|attack|goal|fulltime&seed=neon-cup-2026`):

1. `1-kickoff.png` — kickoff under the floodlights, 0–0
2. `2-attack.png` — 63', 1–1, Nadia charging a shot at the edge of the box
3. `3-goal.png` — GOAL 2–1, confetti over the net
4. `4-fulltime.png` — FULL TIME 3–2, trophy and the stats panel

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` via the vendored
`vendor/makefun-game.ts` (copied from the kit unchanged):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE). All teams, names, art and sounds are original.
