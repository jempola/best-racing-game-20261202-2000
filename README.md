# Ember Coast GP

![Best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![Rank](https://make.fun/badge/best-racing-game-20261202-2000/jempola/best-racing-game-20261202-2000/rank.svg)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/jempola/best-racing-game-20261202-2000/reward.svg)

A complete, original top-down racing game for the [make.fun](https://make.fun/bounty/best-racing-game-20261202-2000) best-racing-game bounty. It runs offline in a desktop browser from its own static files — no network request, no build step.

## The game

Three laps around a coastal circuit — a long start straight, a hairpin, an
S-complex and a fast sweeper — against five AI rivals. Pick one of three
cars that really drive differently: the balanced Comet GT, the
top-speed Falcon S, or the grippy Badger R.

- **Driving:** W / A / S / D or arrow keys, drift with Space, pause with P,
  sound with M, restart with R. Menus are clickable with the mouse.
- **Feel:** arcade physics with drift, skid marks and tyre smoke, off-road
  slowdown, wall scrapes, a chasing camera that zooms out at speed, and a
  synthesised engine note (WebAudio, no sound files).
- **Race:** 3-lap grand prix, live positions, lap and best-lap timing,
  a minimap, sector-checked laps so cutting the start line cannot farm laps,
  and light rubber-banding so the field stays close for a whole race.
- **Depth:** corners that reward braking early, three cars with different
  top speed, acceleration and grip, and five rivals with their own skill
  and nerve.

## Play it

```sh
python3 -m http.server 8080 --directory game   # then open http://localhost:8080
```

Or open `game/index.html` through any static server. `?seed=N` fixes the
track decorations and the grid; `?shot=start|play|end&seed=N` stages a
deterministic screenshot scene.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page; `game/src/` is the game, one job per file:
  `config.js` (tuning), `track.js` (circuit spline), `physics.js` (car
  step), `ai.js` (rival drivers), `world.js` (race state, laps, timing),
  `render.js` (ground, camera, cars, HUD, screens), `audio.js`
  (synthesised sound), `input.js` (keyboard and mouse), `shots.js`
  (screenshot scenes), `main.js` (boot and the one loop).
- `screenshots/` — three real renders of the game's own code.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

Built for the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).
