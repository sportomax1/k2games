# Hoop City source

`hoops-nation.html` in the repository root is generated from this folder. Edit
the files in `src/`, then rebuild:

    npm install --no-save esbuild
    node tools/hoop-city/build.mjs

- `sim.js`: the match simulation (no DOM or WebGL, runs in Node). `season.js`: the league.
- `match.js`, `arena.js`, `venues.js`, `human.js`, `anim.js`, `render.js`, `ballfx.js`: 3D presentation.
  `render.js` owns the passes (shadows, floor mirror, contact shading, bloom); their shaders are
  in `post.js`. `match.js` draws players and ball between two simulation steps (`mark`,
  `between`), so motion is even at any screen refresh rate.
- `look.js`: everything that turns the view: drag, stick, keys, wheel and mouse lock.
- `front.js`: the opening reel, "press any button" and the home screen, with a line-up of whatever
  is highlighted. `menus.js`: the job picker (jobs come in crews, `FAMILIES` in `data.js`), game
  setup, settings, pause.
- `lobby.js`: playing with friends, each on their own device. The device that opens the lobby runs
  the only real simulation; `Room.pack` sends what changed about 20 times a second and
  `mirror.js` (a `Sim` that plays back that stream, and moves your own player at once) stands in
  for it on the others. A guest's requests all pass through `Room.from`, which checks them
  against their job. People in a starting five are `sim.nets`. Jobs away from the court run on
  each device; positions, talk and good moments are shared so friends see one another.
  Devices connect directly through PeerJS, as the phone controller does: there is no server of ours,
  so no public list of lobbies, and a network that blocks both a direct line and the relay fails.
- `main.js`: app core, options and the frame loop. It mixes in `day.js` (game-day
  timeline and grading), `hud.js`, `menus.js`, `panels.js` (pick settling, box score,
  tactics, team studio), `modes.js` (season, two players, contests, clutch,
  resume, trophies, photo mode) and `show.js` (intros, commentary, celebrations).
- `roles.js`: picks the shift for each job and phase, and holds the ones played as
  part of the match (player, whole team, coach, referee, fan) and the beat shows.
  "Player" is one person all night, judged on their own line and a mission for their
  position; "Whole Team" is all five, judged on the result and on sharing the ball.
  `makeShift` keeps the simulation in step with that (`lockTo` in `main.js`).
- `shift.js` is the base for a shift; `station.js` adds hands and timed steps;
  `walk.js` adds a person you walk around (`Walk` in a venue, `Floor` courtside).
  `hands.js` is drag, drop, hold and draw for mouse, touch, keys and controllers.
- `ring.js` is the plan of the building (seating bowl, concourse, escalators, upper deck):
  `step` moves somebody through it, `guide` finds the way. `concourse.js` draws it and
  `rooms.js` lists the rooms behind the doors. The food stands are part of it (`eats.js`): no
  door, no change of scene. The way in is parking lot, security,
  lower concourse, then escalators, stairs or elevators to the upper concourse, and down its aisles to the upper deck.
  Above that is the private third level (`suites.js`): suites, the owner's suite and the
  press box, by stairs or elevator, for pass holders and the people who work there.
- `world.js`: walking anywhere. `Rove` stands in for any job while its owner wanders off,
  with whistles, technical fouls, security and what it costs (`conduct`).
- `doormen.js`: the guards on staff-only doors. `mini.js`: short on-the-spot tasks (mash,
  sequence, balance, find with the look stick, read and decide). `jobs-roam.js`: jobs that
  take calls all over the building and use them. `quiet.js`: optional requests for every live job: small
  tasks in quiet spells, and one answer each to an emptying or an electric building.
- `anime.js`: the cinematic director. Watches match events, decides which plays earn a scene, runs the
  camera, slows time (never in a lobby) and swaps the arena for a painted backdrop in club colors. On
  the floor it takes your camera; for every other job it feeds the jumbotron and the TV sets.
  `animefx.js`: the energy itself: auras, ghosts, shockwaves, sparks, lightning, burning net, iced rim.
- `fancam.js`: T-shirts on home threes and the fan cam games at timeouts.
- `sponsors.js`: ten made-up companies, their artwork, and the name each one puts on an arena. Used by
  the ribbon boards, scorer's table, floor, baskets, blimp, both concourses, the press backdrop, the
  plaza and the front of the building.
- `mascots.js`: one mascot per club. `WHO` lists the parts; `mascot()` builds the costume from them.
- `vibe.js`: the mood of the building. Energy from the game drives noise, chants and tips; fans walk
  out early when a result looks settled (sooner for a losing home side with a poor record). Also the
  camera flashes and phone lights in the stands.
- `rafters.js`: each club's made-up history (Hall of Famers, titles) and the banners that show it over
  the court. Winning a season hangs one of your own. `fancontest.js`: the fan contests, at halftime
  as a fan or from the Contests menu.
- `gym.js`: the practice gym menu and pickup games, 1 on 1 to 5 on 5 (rules in `Sim.pickup`).
- `workout.js`: the team warm-up before a game (six short drills) and `Crew`, the coach and rebounder who
  are there whenever you practice.
- `tricks.js`: every trick shot: pose, odds, ball path and props. Shared by PIG, HORSE, the mascot and the hype crew.
- `acts.js`: halftime acts (trick-shot show, plate stacking), and the trick the mascot does at timeouts.
- `lanes.js`: lines at the security entrance. Everybody joins the shortest one.
- `quick.js`: Jump in (pick a mood, play at once; a mood borrows settings through `borrow` and never
  saves them), today's challenge (same job for everyone, kept on the device) and the share text.
- `rank.js`: experience and rank per job, and the one line of advice in the shift report.
- `arcade.js`: the arcade: six machines, the prize counter, and machines that break until
  maintenance (or the house technician) repairs them. State lives on `app.day.broke`.
- `jobs-build.js`: maintenance, the intern (short stints of other jobs) and the CFO.
- `jobs-store.js`: the team store (`aisles.js` is its floor plan). `jobs-promo.js`: marketing.
  `jobs-home.js`: the fan at home. `office.js`: the business office set.
- `jobs-bar.js`: the bartender. `jobs-supply.js`: logistics. `jobs-clean.js`: the custodian.
  `jobs-scout.js`: the recruiting scout.
- `places.js`, `plaza.js`: restaurant, gym, patio, dock, elevator car and event plaza.
  `amenities.js`: what you can do at each counter, and the elevator ride. `fun.js`: yard games
  and the fitting room. `courtgames.js`: PIG, HORSE, Around the World, Knockout, 21, shoot around.
- `life.js`: walkers, lines, restrooms and crowd moments. `crowd.js`: lines and milling people.
  `chat.js`: talk bubbles and chants. `say.js`: the bubble you type yourself (stays on the device, except in a lobby, where friends see it). `stars.js`: the (made up) celebrities courtside.
- `records.js`: club records and the attendance they draw. `fantasy.js`: fantasy on the phone.
- Men, women or coed: `league`, `sexOf` and `asSex` in `data.js`; `mine` and `boss` in `people.js`.
- `arrive.js`: getting to work, the short walk-in and prep before the first shift of the day.
- `jobs-court.js` (player, coach, referee), `jobs-stand.js` (food),
  `jobs-crew.js` (parking, gate, seats, building) and `jobs-show.js` (DJ, mascot,
  camera, studio, GM): the hands-on jobs. `jobs-squad.js`: cheer squad and pep band.
  `jobs-table.js`: the courtside table (scorekeeper, statistician). `jobs-booth.js`: the
  press box (broadcaster, jumbotron, replay desk). `jobs-media.js`
  (photographer; `photo.js` reads the viewfinder back as a still), `jobs-team.js`
  (team assistant, hype crew, delivery runs) and `jobs-sing.js` (anthem and halftime show).
  `phone.js`: the fan's smartphone. `sets.js`: the rooms they happen in.
- `autopilot.js`: plays any job for you (Z), fast-forwards it (X, 2x and 4x; songs keep their own time)
  and the auto-defense switch (H). Touching a control takes over; the autopilot resumes when you stop.
  A shift it mostly played is capped at a B. Off in lobbies, apart from what each player does by hand.
- `shots.js`: how hard a shot is (distance, defenders, Easy/Medium/Hard), shared by the match, the gym and the court games.
- `setup.js`: the "Before doors" shift, in an empty building, for the jobs that get it ready.
- `workers.js`: other roles at their posts and on their rounds while you do your job.
- `film.js`: the team meeting room, film study, and the team photo. `lockerfun.js`: quick
  games in the locker room.
- `posters.js`: portraits of the starting five and a team picture, rendered from the real
  players when a matchup loads, hung on both concourses and in the rooms (`DECOR`).
- `crew.js`: coworkers. A shift calls `this.mate(look, { find })`; `find` returns the
  steps of the next useful thing to do. `cast.js`: the figure shown for each role in the selector.
- `tv.js`: keeps the match running and on screen while a job is away from the court.
- `follow.js`: people and cars that follow you. `contests.js`: three-point and dunk contests.
- `content.js`: written content. `data.js`: clubs, rosters, looks, and which phase each job works.
- `input.js`: keyboard, controllers and touch, for one or two players. On touch the left half
  of the screen is the movement stick and the right half looks around; a quick tap on either
  walks or uses.

Tests: `node --test tests/hoop-city-sim.test.cjs` (simulation, streaks, season).

- `physics.js`: the ball against the ring, glass and bracket. A shot is solved for a real flight that goes in or misses, then flown step by step.
- `moves.js`: the dribble moves, who has which signature dunk, and how the stick picks a move.
- `cords.js`: the net, as a mesh of cords pushed about by the ball. (`net.js` is the online connection.)
- `comms.js`: play-by-play, analyst and PA lines, spoken by the device's own voices.
- `mocap.js`: captured walk, run and a celebration, made by `bake/mocap.mjs`. `anim.js` uses the captured
  stride going forward and keeps placing the feet itself, so they never slide.
- `surface.js`: planks, ball leather and sweat, and the finer meshes for the ten on the floor (High).
- `kit.js`: modular arena parts (trusses, catwalk, speakers, rails, tunnels), merged into a few meshes.
- `air.js`: light shafts, drifting dust, sweat, floor dust and confetti. `Stage.probe` in `render.js`
  takes the arena's reflections from the arena itself; `dofPass` in `post.js` is the replay lens.
- `haptics.js`: named vibration patterns for phones and controllers. `audio.js`: every sound is
  synthesized; the `mute` slot silences all of it at once.
- `net.js`, `link.js`, `pad/`: phones as controllers. `pad/` builds to
  `controller/hoop-city.html` (not a game, so not at the root). A linked phone appears to
  `input.js` as one more gamepad. The public PeerJS service introduces the two devices, and is
  only contacted once the Phone controller panel is opened (or after a reload with phones in
  use, so they can come straight back). In play the phone shows stick, look pad and labeled
  buttons; in a menu it shows the menu's own items (`menuList` in `ui.js`).
- `bake/` contains the scripts that packed `assets/human.bin.gz` and `assets/tex`.

## Asset licenses

- Character meshes, clothing and skin textures: derived from MakeHuman base
  assets, released under CC0.
- Barlow Condensed (`assets/fonts`): SIL Open Font License, see `OFL.txt`.
- Captured movement (`src/mocap.js`): obtained from mocap.cs.cmu.edu, created with funding from NSF
  EIA-0196217; free for any use.
- three.js r170 (`vendor/`): MIT.

Libraries in `/vendor`: PeerJS 1.5.5 (MIT, `peerjs-LICENSE.txt`) and qrcode-generator 2.0.4
(MIT, license in the file).
