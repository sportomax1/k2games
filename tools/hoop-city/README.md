# Hoop City source

`hoops-nation.html` in the repository root is generated from this folder. Edit
the files in `src/`, then rebuild:

    npm install --no-save esbuild
    node tools/hoop-city/build.mjs

- `sim.js`: the match simulation (no DOM or WebGL, runs in Node). `season.js`: the league.
- `match.js`, `arena.js`, `venues.js`, `human.js`, `anim.js`, `render.js`, `ballfx.js`: 3D presentation.
- `main.js`: app core, options and the frame loop. It mixes in `day.js` (game-day
  timeline and grading), `hud.js`, `menus.js`, `panels.js` (predictions, box score,
  tactics, team studio), `modes.js` (season, two players, contests, clutch,
  resume, trophies, photo mode) and `show.js` (intros, commentary, celebrations).
- `roles.js`: every job. `contests.js`: three-point and dunk contests.
- `content.js`: written content. `data.js`: clubs, rosters, looks, and which phase each job works.
- `input.js`: keyboard, controllers and touch, for one or two players.

Tests: `node --test tests/hoop-city-sim.test.cjs` (simulation, streaks, season).

- `bake/` contains the scripts that packed `assets/human.bin.gz` and `assets/tex`.

## Asset licences

- Character meshes, clothing and skin textures: derived from MakeHuman base
  assets, released under CC0.
- Barlow Condensed (`assets/fonts`): SIL Open Font License, see `OFL.txt`.
- three.js r170 (`vendor/`): MIT.
