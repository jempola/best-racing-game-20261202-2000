# Ember Coast GP

![Best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![Rank](https://make.fun/badge/best-racing-game-20261202-2000/jempola/best-racing-game-20261202-2000/rank.svg)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/jempola/best-racing-game-20261202-2000/reward.svg)

An original top-down racing game, built for the [make.fun](https://make.fun/bounty/best-racing-game-20261202-2000) best-racing-game bounty. It runs offline in a desktop browser straight from its own static files — no network requests, no build step.

## The race

Three laps of a coastal circuit — a long start straight, a hairpin, an
S-complex and a fast sweeper — against five AI rivals. Choose one of three
cars that genuinely handle differently: the balanced Comet GT, the
straight-line-fast Falcon S, or the grippy Badger R.

- **Controls:** W / A / S / D or arrow keys to drive, Space to drift, P to
  pause, M for sound, R to restart. The menus work with the mouse too.
- **Feel:** arcade physics with drifting, skid marks and tyre smoke,
  off-road slowdown, wall scrapes, a chasing camera that pulls back at
  speed, and a synthesised engine note (WebAudio, no sound files).
- **Rules:** a 3-lap grand prix with live positions, lap and best-lap
  timing, a minimap, sector-checked laps so sitting on the start line
  cannot farm laps, and light rubber-banding that keeps the field close
  for the whole race.
- **Depth:** corners that reward braking early, three cars with different
  top speed, acceleration and grip, and five rivals with their own skill
  and nerve.

## How to play

```sh
python3 -m http.server 8080 --directory game   # then open http://localhost:8080
```

Any static server will do. `?seed=N` pins the track decorations and the
grid; `?shot=start|play|end&seed=N` stages a deterministic screenshot scene.

## What's where

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page. `game/src/` holds the game, one job per
  file: `config.js` (tuning), `track.js` (circuit spline), `physics.js`
  (car step), `ai.js` (rival drivers), `world.js` (race state, laps,
  timing), `render.js` (ground, camera, cars, HUD, screens), `audio.js`
  (synthesised sound), `input.js` (keyboard and mouse), `shots.js`
  (screenshot scenes), `main.js` (boot and the one loop).
- `screenshots/` — three real renders produced by the game's own code.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

Built for the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).
