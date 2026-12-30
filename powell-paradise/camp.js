// The cove: beach camp, trail to the overlook, water landmarks, wildlife and every activity you can start here.
import { T, V, PI, clamp, mix, smooth, world, rand } from './world.js';
import { rockMat, cliffMat, setShores, daylight } from './gfx.js';
import * as P from './props.js';
import { buildCourse } from './tow.js';

const { mats, mesh, box, link, sphere, sign, G } = P;

export const WATER_LANDMARKS = [
  { id: 'glassBay', name: 'Glasswater Bay', x: 0, z: 74, desc: 'Open, calm water and the slalom course' },
  { id: 'echoWall', name: 'Echo Wall', x: 44, z: -112, desc: 'Towering layers streaked with desert varnish' },
  { id: 'petroglyphs', name: 'Petroglyph Alcove', x: 49, z: -140, desc: 'Carvings pecked into the dark rock' },
  { id: 'hiddenArch', name: 'Hidden Arch', x: -44, z: -164, desc: 'An arch standing in the water' },
  { id: 'narrows', name: 'The Narrows', x: 0, z: -272, desc: 'Where the walls close in' },
];

export function trailHeight(x, z) {
  if (z > -28 || z < -77) return 0;
  const u = clamp((-z - 28) / 37, 0, 1),
    edge = Math.exp(-((x / 26) ** 4));
  return (0.15 + u * u * (3 - 2 * u) * 11.4) * edge;
}
export const campDeck = (x, z) => x > -6.85 && x < -1.15 && z > 10.7 && z < 27.5;
export const campDock = (x, z) => Math.abs(x + 4) < 1.95 && z >= 3 && z < 13.5;
export const campLand = (x, z) => (Math.abs(x) < 35 && z >= -37 && z <= 12) || (Math.abs(x) < 28 && z >= -77 && z < -28);
export function campSurface(x, z) {
  if (campDeck(x, z)) return 0.98;
  if (campDock(x, z)) return 0.44;
  return z < -28 ? Math.max(0.2, trailHeight(x, z)) : 0.22;
}

function trail() {
  // A slickrock dome rising behind the beach, with cairns marking the way up
  const geo = new T.PlaneGeometry(66, 62, 110, 96).rotateX(-PI / 2),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i) - 54,
      path = Math.exp(-(((x - pathX(z)) / 3) ** 2));
    let h = trailHeight(x, clamp(z, -76.9, -28.1));
    h *= 1 - smooth(-77, -85, z);
    // Rounded steps in the bedding, smoothed out along the path
    const step =
      (Math.sin(h * 3.4 + Math.sin(x * 0.2) * 1.2) * 0.13 + Math.sin(x * 0.5) * Math.sin(z * 0.6) * 0.16) *
      (1 - path) *
      smooth(0.3, 2, h);
    p.setY(i, h - 0.05 + step - 2.2 * Math.max(smooth(27, 33, Math.abs(x)), smooth(-79, -85, z)) - (z > -29 ? 0.25 : 0));
  }
  geo.computeVertexNormals();
  mesh(geo, rockMat, 0, 0, -54, world.root, false);
  for (let i = 0; i < 9; i++) {
    const z = -31 - i * 4.1,
      x = pathX(z) + (i % 2 ? 1.6 : -1.6),
      y = trailHeight(x, z);
    for (let k = 0; k < 4; k++) {
      const o = P.boulder(x, z, 0.24 - k * 0.045);
      o.position.y = y + 0.08 + k * 0.17;
    }
  }
  for (let i = 0; i < 16; i++) {
    const z = -30 - rand() * 42,
      x = (i % 2 ? -1 : 1) * (6 + rand() * 15),
      y = trailHeight(x, z);
    if (i % 3) P.boulder(x, z, 0.4 + rand() * 0.9).position.y += y;
    else P.juniper(x, z, y, 0.8 + rand() * 0.6);
  }
  const deck = G(world.root, 0, trailHeight(0, -66), -66);
  box(4.4, 0.14, 3.2, mats.wood, 0, 0.02, 0, deck);
  for (const x of [-2.1, 2.1]) for (const z of [-1.5, 1.5]) box(0.12, 1.1, 0.12, mats.wood, x, 0.56, z, deck);
  link(V(-2.1, 1, -1.5), V(2.1, 1, -1.5), 0.05, mats.wood, deck);
  for (const s of [-1, 1]) link(V(s * 2.1, 1, -1.5), V(s * 2.1, 1, 1.5), 0.05, mats.wood, deck);
  sign('CANYON OVERLOOK', 0, 0.72, -1.42, 1.7, 0.26, deck);
}
const pathX = (z) => Math.sin((-28 - z) * 0.18) * 2.5;

function landmarks(cove) {
  P.mesa(-71, -53, 17 + cove * 2, 26, 30 + cove * 9, 3 + cove);
  P.mesa(68, -72, 18, 22, 40 - cove * 5, 8 + cove);
  // Hidden Arch: a weathered span between two buttresses
  const arch = new T.TorusGeometry(8, 2.4, 20, 60, PI),
    a = arch.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      k = 1 + 0.07 * Math.sin(x * 1.3 + cove) + 0.05 * Math.sin(y * 2.1);
    a.setXYZ(i, x * k, y * 1.25 * k, a.getZ(i) * (1.3 + 0.2 * Math.sin(x)));
  }
  arch.computeVertexNormals();
  mesh(arch, cliffMat, -50, -0.6, -174, world.root, false).rotation.y = 0.45;
  P.mesa(-60, -179, 6, 7, 13, 4);
  P.mesa(-42, -170, 4, 5, 8, 5);
  box(4, 17, 16, cliffMat, 60.4, 6, -140, world.root, false);
  P.petroglyphs(58.3, 4.6, -140, -PI / 2);
}

export function campScene(app) {
  const { has, mark, useTime, log, note, startActivity, enterCraft, play } = app,
    S = app.S;
  P.cliffs();
  P.beach(0, -12, 70, 48);
  setShores([
    [0, -12, 36, 25],
    [0, -54, 27, 26],
  ]);
  trail();
  landmarks(clamp(app.cove, 0, 2));
  const course = buildCourse();

  // ---- Boats ----
  const hb = P.houseboat();
  hb.position.set(-4, 0, 20);
  box(2.7, 0.12, 3.6, mats.wood, -4, 0.59, 11.8, world.root, false);
  P.dock(-4, 8, 10);
  const home = has('taxi'),
    sb = P.skiBoat(),
    js = P.jetSki(),
    ky = P.kayak();
  sb.position.set(11, 0.04, home ? 16 : 36);
  js.position.set(19, 0.03, home ? 17.5 : 43);
  ky.position.set(26.5, 0.02, 16);
  let taxiStart = -1;
  world.animated.push((t) => {
    for (const b of [sb, js, ky]) {
      if (app.vehicle === b) continue;
      b.position.y = 0.04 + 0.04 * Math.sin(t * 1.4 + b.position.x);
      b.rotation.z = 0.025 * Math.sin(t * 1.1 + b.position.x);
    }
    if (taxiStart < 0) return;
    const f = clamp((t - taxiStart) / 3.2, 0, 1);
    if (app.vehicle !== sb) sb.position.z = mix(36, 16, f);
    if (app.vehicle !== js) js.position.z = mix(43, 17.5, f);
    if (f === 1) taxiStart = -1;
  });

  // ---- Camp dressing ----
  const table = P.picnic(-11, -9);
  table.position.y = 0.2;
  P.lantern(-10.4, 1.12, -9);
  for (const [x, z, r] of [
    [-6, -5, 0],
    [-3, -5, 0.2],
    [8, -3, 0],
    [-14.6, -1.2, 1.2],
    [-14.2, 1.7, 2.1],
  ]) {
    const c = P.chair(x, z);
    c.position.y = 0.2;
    c.rotation.y = r + (z < -2 ? PI : 0);
  }
  P.umbrella(-4, -6);
  P.cooler(-8.7, 0.2, -8);
  const fire = P.campfire(-12, 0);
  // Log seats by the fire
  for (const [x, z, r] of [
    [-10.12, 0.4, PI / 2],
    [-10.34, -1.58, 0.75],
  ]) {
    const log = P.cylinder(0.19, 0.2, 1.3, mats.bark, x, 0.3, z);
    log.rotation.set(PI / 2, 0, r === PI / 2 ? 0 : -r, 'YXZ');
  }
  P.tent(-20, -15, 0.7, 0xd98a3d);
  P.tent(-25, -8, 1.2, 0x3f7f86);
  P.tent(24, -20, -0.7, 0xb5533c);
  const poles = [V(-16.5, 3, -12.5), V(-6, 3, -12.5), V(-5.6, 3, -5.5), V(-16.5, 3, -5.5), V(-16.5, 3, -12.5)];
  for (const q of poles.slice(0, 4)) link(V(q.x, 0, q.z), q, 0.045, mats.wood);
  P.glowBulbs(poles);
  const glow = new T.PointLight(0xffb868, 0, 17, 1.6);
  glow.position.set(-11, 2.7, -9);
  world.root.add(glow);
  world.animated.push(() => (glow.intensity = world.night * 22));
  P.telescope(17, -15);
  const blanket = box(2.6, 0.04, 2, mats.teal, 18.8, 0.26, -13.8, world.root, false);
  blanket.rotation.y = 0.35;
  for (let i = 0; i < 9; i++) P.juniper((i % 2 ? -1 : 1) * (20 + rand() * 12), -20 - rand() * 14, 0.15, 0.8 + rand() * 0.5);
  for (let i = 0; i < 12; i++) P.boulder((rand() - 0.5) * 60, -33 - rand() * 4, 0.7 + rand() * 1.6);
  for (let i = 0; i < 4; i++) sphere(0.05, 0.02, 0.05, mats.dark, 3.6 + i * 0.3, 0.24, 10.4 + (i % 2) * 0.3);

  // Jump Rock on the eastern shore, with a plank bolted to the top
  P.mesa(35.5, -16, 5.5, 5.5, 7, 5, rockMat);
  box(4.6, 0.14, 1.1, mats.wood, 37.6, 7.72, -16);
  const ledge = V(39.7, 7.8, -16);

  // ---- Mooring lines ----
  P.boulder(-22, 0, 1.6);
  P.boulder(22, 1, 1.5);
  const tie = (s) => link(V(-4 + s * 2.7, 1.1, 20), V(s * 22, 0.9, s > 0 ? 1 : 0), 0.045, mats.tan);
  const lines = { anchorLeft: has('anchorLeft') && tie(-1), anchorRight: has('anchorRight') && tie(1) };
  hb.userData.releaseLines = () => Object.values(lines).forEach((l) => l && (l.visible = false));

  // ---- Wildlife and other photo subjects ----
  const heron = P.heron(-37.5, -3, -0.35),
    lizardRock = P.boulder(4.6, -24.6, 0.8);
  heron.rotation.y = 0.9;
  lizardRock.scale.y = 0.55;
  lizardRock.rotation.set(0, 0.4, 0);
  const lizard = P.lizard(4.6, -24.6, 0.66);
  const sheep = [
    [-10, -50, 0.8],
    [-13.5, -54, 2.2],
    [-8.5, -56, -0.6],
  ].map(([x, z, r]) => P.bighorn(x, z, trailHeight(x, z), r));
  const eagle = P.eagle(6, -28, 24, 25);
  const watch = (id, name, pos, range, more = {}) => world.subjects.push({ id, name, pos, range, ...more });
  const up = (o, y) => () => o.position.clone().add(V(0, y, 0));
  const clock = () => daylight(app.S.minutes);
  watch('heron', 'Great blue heron', up(heron, 0.8), 16);
  watch('bighorn', 'Desert bighorn', up(sheep[0], 0.9), 24);
  watch('eagle', 'Bald eagle', up(eagle, 0), 42, { when: () => eagle.visible });
  watch('lizard', 'Collared lizard', up(lizard, 0), 6);
  watch('arch', 'Hidden Arch', () => V(-50, 7, -174), 70);
  watch('petroglyphs', 'Petroglyph panel', () => V(58.3, 4.6, -140), 30);
  watch('houseboat', 'Houseboat', up(hb, 2.4), 45);
  watch('campfire', 'Fire after dark', () => V(-12, 0.8, 0), 16, { when: () => clock().night > 0.5 });
  watch('sunset', 'Lake Powell sunset', null, 0, {
    facing: () => clock().sun,
    align: 0.72,
    when: () => clock().hour > 18.7 && clock().hour < 20.4,
  });
  watch('milkyway', 'Milky Way', null, 0, { facing: () => V(0, 1, 0), align: 0.42, when: () => clock().night > 0.9 });

  // ---- Activities ----
  const spot = (group, id, name, icon, x, z, desc, fn, more = {}) =>
    app.hotspot(id, name, x, z, more.y || 1.9, icon, desc, fn, more.done || (() => false), { group, ...more });
  const ready = () => {
    if (has('anchorLeft') && has('anchorRight') && has('taxi')) return true;
    note('Secure the houseboat and bring in the boats first.');
    return false;
  };
  const go = (fn) => () => ready() && fn();

  for (const [id, name, x, z, icon] of [
    ['anchorLeft', 'Port mooring line', -19, 0, '🪢'],
    ['anchorRight', 'Starboard mooring line', 19, 1, '⚓'],
  ])
    spot(
      'Set up camp',
      id,
      name,
      icon,
      x,
      z,
      'Tie the houseboat to the rock',
      () => {
        if (has(id)) return;
        lines[id] = tie(id === 'anchorLeft' ? -1 : 1);
        mark(id, `${name} secured.`);
        useTime(16, -3, 2);
      },
      { done: () => has(id) },
    );
  spot(
    'Set up camp',
    'taxi',
    'Bring in the boats',
    '🚤',
    1,
    9,
    'Friends ferry both craft to the beach',
    () => {
      if (!has('anchorLeft') || !has('anchorRight')) return note('Secure both mooring lines first.');
      taxiStart = app.time;
      mark('taxi', 'Friends are bringing the ski boat and jet ski to the beach.');
      useTime(15, -2, 1);
    },
    { done: () => has('taxi') },
  );

  const night = (fn) => () => {
    if (!ready()) return;
    if (clock().night > 0.9) return fn();
    app.askWait('The stars are not out yet', 'Relax at camp until full darkness, around 9:45 PM?', 21.75, fn);
  };
  spot(
    'After dark',
    'stargaze',
    'Stargazing',
    '🔭',
    17,
    -13.6,
    'Trace constellations, use the telescope, wish on meteors',
    night(app.stargaze),
  );
  spot(
    'After dark',
    'smores',
    'Toast s’mores',
    '🍫',
    -10.7,
    1.2,
    'Golden brown, not on fire',
    go(() => {
      app.seat(-10.2, 0.4, PI / 2, true);
      play('smores', { fire: fire.position });
    }),
    { radius: 2.2 },
  );
  spot(
    'After dark',
    'guitar',
    'Campfire guitar',
    '🎸',
    -13.9,
    -1,
    'Play along while the fire burns down',
    go(() => {
      app.seat(-10.4, -1.5, 2.3, true);
      play('guitar', { fire: fire.position });
    }),
    { radius: 1.8 },
  );

  spot(
    'On the water',
    'waterski',
    'Water ski',
    '🎿',
    13.5,
    7,
    'Carve, jump the wake and round the buoys',
    go(() => {
      if (!S.items.Skis) {
        note('No skis packed. You borrow a pair from your friend.');
        S.items.Skis = 1;
      }
      enterCraft(sb, 'waterski', course);
    }),
    { y: 1.6 },
  );
  spot(
    'On the water',
    'tubing',
    'Tubing',
    '🛟',
    9,
    9,
    'Hang on while the tube bounces over the wake',
    go(() => enterCraft(sb, 'tubing', course)),
    { y: 1.4 },
  );
  spot(
    'On the water',
    'kayak',
    'Paddle the kayak',
    '🛶',
    27,
    11,
    'Glide quietly to arches and rock art',
    go(() => enterCraft(ky, 'kayak')),
    { y: 1.4 },
  );
  spot(
    'On the water',
    'jet',
    'Ride the jet ski',
    '🌊',
    20,
    11.5,
    'Open the throttle through the canyon',
    go(() => enterCraft(js, 'jet')),
    { y: 1.6 },
  );
  spot(
    'On the water',
    'skiBoat',
    'Pilot the ski boat',
    '🚤',
    11,
    12,
    'Cruise the main channel',
    go(() => enterCraft(sb, 'skiBoat')),
    { radius: 2 },
  );
  const ring = P.tube();
  ring.position.set(7, 0.02, 14.5);
  spot(
    'On the water',
    'float',
    'Float & swim',
    '🏊',
    7,
    13,
    'Drift in the cove and recover energy',
    go(() =>
      startActivity(
        'Floating',
        'The lake gently rocks your float.',
        9,
        () => {
          useTime(55, 17, -8);
          log('Drifted on a float in the cove.');
        },
        'float',
      ),
    ),
    { y: 1.2 },
  );

  spot(
    'Beach & shore',
    'jumpRock',
    'Jump Rock',
    '🤸',
    30.5,
    -14,
    'Leap from the plank: dives, flips and cannonballs',
    go(() => play('jump', { ledge })),
    { y: 3 },
  );
  const rod = link(V(0, 0, 0), V(0.27, 2.1, -0.7), 0.03, mats.dark);
  rod.position.set(-21, 0.2, 9);
  spot(
    'Beach & shore',
    'fish',
    'Fish from shore',
    '🎣',
    -18,
    11,
    'Cast, strike and reel in seven species',
    go(() => {
      app.seat(-18, 11.4, PI);
      play('fishing', {});
    }),
  );
  spot(
    'Beach & shore',
    'stones',
    'Skip stones',
    '🪨',
    4,
    10.8,
    'Low angle, strong throw',
    go(() => {
      app.seat(4, 11.4, PI);
      play('stones', {});
    }),
    { y: 1.3, radius: 2 },
  );
  const castle = P.castle(9, -9);
  castle.position.y = 0.18;
  castle.visible = has('sandcastle');
  spot(
    'Beach & shore',
    'sandcastle',
    'Build a sandcastle',
    '🏰',
    9,
    -7.4,
    'Tip each bucket at the right moment',
    go(() => {
      app.seat(9, -7.2, 0);
      play('sandcastle', {
        at: V(9, 0, -9),
        progress: (f) => {
          castle.visible = f > 0 || has('sandcastle');
          castle.scale.set(0.6 + f * 0.4, 0.15 + f * 0.85, 0.6 + f * 0.4);
        },
      });
    }),
    { y: 1.5 },
  );
  const top = trailHeight(0, -66);
  spot(
    'Beach & shore',
    'overlook',
    'Hike to the overlook',
    '🥾',
    0,
    -65.4,
    'Climb the slickrock for the best view of the cove',
    go(() =>
      startActivity(
        'Canyon overlook',
        'The whole bay glitters below you.',
        6,
        () => {
          useTime(35, 2, -2);
          app.goal('overlook');
          log('Took in the view from the canyon overlook.');
        },
        'view',
      ),
    ),
    { y: top + 2.1, radius: 2.6, label: 'Canyon overlook' },
  );

  spot(
    'Around camp',
    'cook',
    'Camp kitchen',
    '🍳',
    -11,
    -7.4,
    'Flip breakfast or dinner at the right moment',
    go(() => {
      app.seat(-11, -7.6, 0);
      play('cooking', { breakfast: clock().hour < 11, eye: V(-8.2, 2.3, -5.2), look: V(-11, 0.9, -9) });
    }),
  );
  spot(
    'Around camp',
    'games',
    'Canyon Dice',
    '🎲',
    -8.8,
    -10.4,
    'Push your luck against a friend',
    go(() => {
      app.seat(-9.3, -9.2, PI / 2);
      play('dice', { eye: V(-13.6, 2.3, -5.6), look: V(-11, 0.9, -9) });
    }),
    { y: 1.6 },
  );
  spot('Around camp', 'photo', 'Photo safari', '📷', -1, -9, 'Take the camera out and fill your album', () => app.photo(), {
    y: 1.5,
  });
  spot(
    'Around camp',
    'cabin',
    'Board the houseboat',
    '🚢',
    -4,
    17,
    'Look around the deck and cabin',
    () => note('Aboard: galley, berth, helm and sun deck.'),
    { y: 2.5 },
  );
  spot(
    'Around camp',
    'nap',
    'Nap on the houseboat',
    '🛏️',
    -4,
    21,
    'Rest in the shade',
    go(() =>
      startActivity(
        'Houseboat nap',
        'A quiet rest in the shade.',
        6,
        () => {
          useTime(75, 28, -20);
          log('Napped on the houseboat.');
        },
        'nap',
      ),
    ),
    { y: 2.5 },
  );
  spot(
    'Around camp',
    'sleep',
    'Sleep until morning',
    '🌙',
    -4,
    24,
    'End the day and wake refreshed',
    go(() => startActivity('Sleeping', 'The stars wheel over the cove.', 7, () => app.newDay(), 'sleep')),
    { y: 2.5 },
  );
  spot('Around camp', 'return', 'Pack up & head home', '🚙', -28, -12, 'End the lake stay whenever you want', app.openReturn, {
    y: 1.6,
  });

  for (const o of WATER_LANDMARKS) {
    const buoy = P.cylinder(0.24, 0.18, 0.65, mats.orange, o.x, 0.4, o.z);
    world.animated.push((t) => (buoy.position.y = 0.36 + 0.08 * Math.sin(t * 2 + o.z)));
    app.hotspot(
      o.id,
      o.name,
      o.x,
      o.z,
      2.3,
      '🧭',
      o.desc,
      () => app.visit(o),
      () => app.S.places.includes(o.id),
      { radius: 9, waterOnly: true, group: 'Landmarks' },
    );
  }

  for (let i = 0; i < S.friends; i++) {
    const c = app.npc(-16 + (i % 4) * 8, -15 + Math.floor(i / 4) * 7, [mats.red, mats.blue, mats.gold, mats.green][i % 4], 3.5);
    c.dest = V(-18 + i * 5, 0, -8);
    c.next = 2 + i * 1.2;
  }
  return hb;
}
