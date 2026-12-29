# Hoop City source

`hoops-nation.html` in the repository root is generated from this folder. Edit
the files in `src/`, then rebuild:

    npm install --no-save esbuild
    node tools/hoop-city/build.mjs

- `src/sim.js` is the match simulation (no DOM or WebGL, runs in Node).
- `src/match.js`, `arena.js`, `venues.js`, `human.js`, `anim.js`, `render.js` draw it.
- `src/roles.js` holds every job; `src/data.js` lists which game-day phase each one works.
- `src/main.js` is the day timeline, HUD and menus.
- `bake/` contains the scripts that packed `assets/human.bin.gz` and `assets/tex`.

## Asset licences

- Character meshes, clothing and skin textures: derived from MakeHuman base
  assets, released under CC0.
- Barlow Condensed (`assets/fonts`): SIL Open Font License, see `OFL.txt`.
- three.js r170 (`vendor/`): MIT.
