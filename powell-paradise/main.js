// Powell Paradise: trip state, scenes, controls, camera and the main loop.
import {
  T,
  V,
  PI,
  clamp,
  mix,
  world,
  rand,
  reseed,
  particles,
  updateParticles,
  clearParticles,
  setParticleScale,
  splash,
  emit,
} from './world.js';
import { waterU, waterMat, setShores, sky, makeLighting, daylight } from './gfx.js';
import * as P from './props.js';
import { createStarDome, createStargazing, CONSTELLATIONS, DEEP_SKY } from './stars.js';
import { createGames, FISH } from './games.js';
import { createTow } from './tow.js';
import { createCamera, PHOTO_SUBJECTS } from './photo.js';
import { campScene, WATER_LANDMARKS, trailHeight, campDeck, campDock, campLand, campSurface } from './camp.js';
import { sfx, unlock, ambience, setMuted, suspend } from './audio.js';

const { mats, G, mesh, box, sphere, cylinder, link, sign, ground, bounds, human, gait, crate, cooler, truck, trailer } = P;
const {
  skiBoat,
  jetSki,
  houseboat,
  dock,
  chair,
  picnic,
  canopy,
  gasPump,
  building,
  roomFloor,
  bed,
  roadDecor,
  cliffs,
  beach,
  scrub,
} = P;
const $ = (id) => document.getElementById(id);
const CRAFT = new Set(['jet', 'skiBoat', 'waterski', 'tubing', 'kayak']);
const TOWED = new Set(['waterski', 'tubing']);
const PHASES = [
  'Home & planning',
  'Grocery & gear store',
  'Pack the caravan',
  'Road trip',
  'Overnight hotel',
  'Marina & docks',
  'Launch watercraft',
  'Navigate the lake',
  'Canyon basecamp',
  'Return home',
];
const DESCS = [
  'Choose your towing setup and make a shopping run.',
  'Browse the aisles and pick up supplies for your trip.',
  'Move the supplies into the truck, hitch the trailer, and meet your friend.',
  'Drive the desert highway. Take a break at the service station before reaching the hotel.',
  'Check in, carry your bag to the room and get some sleep.',
  'Get your houseboat keys and carry the supplies aboard from the dock.',
  'Back down the ramp, launch your craft and help the other driver.',
  'Pilot the houseboat and find a sandy cove to beach it.',
  'Secure your boat, then relax and explore. Stay as long as you like.',
  'Return the houseboat and watercraft, then drive back home.',
];
const ITEMS = [
  ['Food', '🥫', 'Meals & snacks', 4],
  ['Drinks', '🧃', 'Water & drinks', 4],
  ['Ice', '🧊', 'Cooler ice', 2],
  ['Cooler', '🧰', 'Insulated cooler', 1],
  ['Life jackets', '🦺', 'Flotation gear', 1],
  ['Ropes', '🪢', 'Mooring & tow lines', 1],
  ['Fuel can', '⛽', 'Spare fuel', 1],
  ['Fishing gear', '🎣', 'Rod and tackle', 1],
  ['Skis', '🎿', 'Water skis', 1],
  ['Float', '🛟', 'Inflatable tube', 1],
  ['Beach toys', '🪣', 'Bucket & shovel', 1],
  ['Hiking kit', '🎒', 'Daypack & shoes', 1],
  ['Bedding', '🛏', 'Sleeping supplies', 1],
  ['Games', '🎲', 'Board games', 1],
];
const SAVE = 'k2-powell-paradise-v1';
let saved = null;
try {
  saved = JSON.parse(localStorage.getItem(SAVE) || 'null');
} catch {}
const makeState = () => ({
  version: 1,
  phase: 0,
  minutes: 480,
  energy: 100,
  exhaustion: 0,
  days: 7,
  friends: 4,
  tow: 'Ski boat',
  pace: 'relaxed',
  quality: 'auto',
  items: {},
  done: {},
  fuel: 100,
  water: 100,
  food: 100,
  cove: 'Juniper Cove',
  journal: [],
  pos: null,
  heading: 0,
  mode: 'walk',
  touchMode: 'joystick',
  returnDone: false,
  stars: [], // constellations traced
  scope: [], // telescope objects seen
  wishes: 0,
  photos: {}, // subject id -> thumbnail
  fish: {}, // species -> best weight
  skips: 0,
  jump: 0,
  style: 0,
  buoys: 0,
  places: [],
  goals: {},
  muted: false,
});
// The bucket list: things worth doing on a trip, with no order and no deadline
const GOALS = [
  ['firstStar', '✨', 'Trace your first constellation'],
  ['allStars', '🌌', 'Find all 12 constellations'],
  ['telescope', '🔭', 'See four objects in the telescope'],
  ['wish', '🌠', 'Wish on a shooting star'],
  ['firstFish', '🎣', 'Land a fish'],
  ['fourFish', '🐟', 'Catch four different species'],
  ['bigFish', '🏆', 'Land a fish over 10 lb'],
  ['skip8', '🪨', 'Skip a stone eight times'],
  ['jump8', '🤸', 'Score 8 or more off Jump Rock'],
  ['buoys', '🎿', 'Round five buoys in a row'],
  ['spin', '🌀', 'Land a 360 behind the boat'],
  ['tube', '🛟', 'Go tubing'],
  ['places', '🧭', 'Visit every water landmark'],
  ['kayak', '🛶', 'Paddle to a landmark by kayak'],
  ['overlook', '🥾', 'Reach the canyon overlook'],
  ['photos', '📷', 'Photograph six subjects'],
  ['smore', '🍫', 'Toast a perfect s’more'],
  ['cook', '🍳', 'Cook for the crew'],
  ['castle', '🏰', 'Build a sandcastle'],
  ['dice', '🎲', 'Win a game of Canyon Dice'],
  ['song', '🎸', 'Play a campfire song'],
  ['night', '🌙', 'Sleep under canyon stars'],
];
let S = makeState(),
  started = false,
  phase = 8,
  keys = {},
  autoTarget = null,
  heading = 0,
  view = 0,
  speed = 0,
  mode = 'walk',
  activity = null,
  activeVehicle = null,
  player = null,
  waterMesh = null,
  hot = [],
  companions = [],
  camLook = null,
  cameraReady = false,
  stageTime = 0,
  last = performance.now(),
  tick = 0,
  selectedCove = 0,
  returnMode = false,
  roadDist = 0,
  toastTimer = 0,
  tow = null,
  timelapse = null,
  leaveAfterLap = false;
const scene = new T.Scene();
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  $('world').appendChild(renderer.domElement);
} catch (e) {
  $('loading').textContent = '3D graphics unavailable. Open this game in a browser with WebGL2 enabled.';
  throw e;
}
const cam = new T.PerspectiveCamera(58, 1, 0.07, 1300);
const light = makeLighting(scene),
  dome = createStarDome();
scene.add(dome.group, dome.streak, particles);

function textClock() {
  let m = Math.floor(S.minutes) % 1440,
    hr = Math.floor(m / 60),
    min = m % 60;
  return (
    'Day ' +
    (Math.floor(S.minutes / 1440) + 1) +
    ' · ' +
    (hr % 12 || 12) +
    ':' +
    String(min).padStart(2, '0') +
    (hr >= 12 ? ' PM' : ' AM')
  );
}
function log(t) {
  S.journal.unshift({ time: textClock(), text: t });
  if (S.journal.length > 90) S.journal.length = 90;
}
function note(t) {
  $('toast').textContent = t;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3200);
}
function save() {
  if (!started) return;
  S.phase = phase;
  S.mode = mode;
  S.heading = heading;
  const a = actor();
  S.pos = a ? { x: a.position.x, z: a.position.z } : null;
  S.roadDist = roadDist;
  S.selectedCove = selectedCove;
  try {
    localStorage.setItem(SAVE, JSON.stringify(S));
  } catch {}
}
function useTime(min, e = 0, ex = 0) {
  S.minutes += min;
  S.energy = clamp(S.energy + e, 0, 100);
  S.exhaustion = clamp(S.exhaustion + ex, 0, 100);
  refreshStats();
  save();
}
function refreshStats() {
  const L = daylight(S.minutes);
  $('clock').textContent = textClock();
  $('clockIcon').textContent = L.night > 0.8 ? '🌙' : L.dusk > 0.55 ? '🌅' : '☀️';
  $('energy').textContent = Math.round(S.energy) + '%';
  $('energyBar').style.width = S.energy + '%';
  const n = Object.keys(S.goals).length;
  $('goals').textContent = n + '/' + GOALS.length;
  $('goalBar').style.width = (n / GOALS.length) * 100 + '%';
}
function goal(id) {
  if (S.goals[id]) return;
  const g = GOALS.find((x) => x[0] === id);
  S.goals[id] = textClock();
  log('Bucket list: ' + g[2] + '.');
  $('award').innerHTML = '<span>' + g[1] + '</span><div><small>Bucket list</small><b>' + g[2] + '</b></div>';
  $('award').classList.add('show');
  clearTimeout(goal.timer);
  goal.timer = setTimeout(() => $('award').classList.remove('show'), 4200);
  refreshStats();
  save();
}
function mark(id, msg) {
  S.done[id] = true;
  if (msg) {
    log(msg);
    note(msg);
  }
  updatePanel();
  save();
}
function has(id) {
  return !!S.done[id];
}
function countSupplies() {
  return Object.values(S.items).reduce((a, b) => a + b, 0);
}
function stocked() {
  for (const i of ITEMS) S.items[i[0]] = Math.max(S.items[i[0]] || 0, i[3]);
}
function engage(h) {
  if (carrying) {
    if (h?.id === 'carryDeposit') resumeCarry();
    else note('Deliver the item you are carrying first.');
    return;
  }
  if (!h || busy() || travel || !started || !eligible(h)) return;
  autoCooldown = 1;
  if (canReach(h)) {
    autoTarget = null;
    h.fn();
  } else if (phase === 8 && !walking() && h.waterOnly) {
    navigateWater(h);
  } else {
    autoTarget = { ...h, ai: autoPilot };
    note('Heading to ' + h.name + '…');
  }
}
// True while an activity, mini-game, the camera or the night sky has the player's attention
function busy() {
  return !!activity || !!timelapse || games.active || gazing.active || camera.active;
}
function hotspot(id, name, x, z, y, icon, desc, fn, done = () => has(id), options = {}) {
  const el = document.createElement('button');
  el.className = 'world-label';
  el.innerHTML = '<i>' + icon + '</i><span>' + name + '</span>';
  el.setAttribute('aria-label', name);
  el.addEventListener('click', () => engage(h));
  $('labels').appendChild(el);
  const h = { id, name, x, z, y, icon, desc, fn, done, el, ...options };
  hot.push(h);
  return h;
}
function clearWorld() {
  games.stop();
  gazing.exit(true);
  camera.exit();
  tow?.dispose();
  tow = null;
  timelapse = null;
  activityProp = null;
  carrying = null;
  routeLine = null;
  campBoat = null;
  autoCraftRoute = null;
  if (world.root) {
    scene.remove(world.root);
    world.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !o.material.userData?.shared) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  world.root = G(scene);
  world.animated = [];
  world.obstacles = [];
  world.subjects = [];
  clearParticles();
  P.resetPeople();
  setShores([]);
  reseed(42);
  $('labels').replaceChildren();
  hot = [];
  companions = [];
  waterMesh = null;
  activeVehicle = null;
  player = null;
  autoTarget = null;
  activity = null;
  $('activity').hidden = true;
  speed = 0;
  stageTime = 0;
  cameraReady = false;
  scene.fog = new T.FogExp2(0xb9cdd1, 0.0021);
  waterU.reflectStrength.value = 0;
}

const mirrorTarget = new T.WebGLRenderTarget(420, 260, { depthBuffer: true }),
  mirrorCam = new T.PerspectiveCamera(58, 1, 0.07, 1300);
waterU.reflection.value = mirrorTarget.texture;
function updateReflection() {
  if (gazing.active) return;
  if (!waterMesh || S.quality === 'low' || (innerWidth < 800 && S.quality !== 'high') || !renderer.setRenderTarget) {
    waterU.reflectStrength.value = 0;
    return;
  }
  if (tick % 4 !== 0 && waterU.reflectStrength.value > 0) return;
  mirrorCam.copy(cam);
  mirrorCam.position.y = -cam.position.y;
  let look = camLook.clone();
  look.y = -look.y;
  mirrorCam.up.set(0, -1, 0);
  mirrorCam.lookAt(look);
  mirrorCam.updateMatrixWorld();
  waterU.reflectionVP.value.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse);
  waterMesh.visible = false;
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(mirrorTarget);
  renderer.render(scene, mirrorCam);
  renderer.setRenderTarget(old);
  waterMesh.visible = true;
  waterU.reflectStrength.value = 0.8;
}
function lakeWater() {
  waterMesh = mesh(new T.PlaneGeometry(450, 720, 160, 200).rotateX(-PI / 2), waterMat, 0, 0, -120, world.root, false);
}
function npc(x, z, color = mats.red, range = 4) {
  const g = human(color);
  g.position.set(x, 0, z);
  companions.push({ g, x, z, k: rand() * 10, range });
  return g;
}
function shelf(x, z, idx) {
  const g = G(world.root, x, 0, z);
  box(2.8, 0.1, 0.9, mats.metal, 0, 0.15, 0, g);
  for (let y of [0.6, 1.22, 1.86]) {
    box(2.8, 0.08, 0.92, mats.metal, 0, y, 0, g);
    for (let j = 0; j < 10; j++) {
      let x = -1.22 + j * 0.27;
      const colors = [mats.red, mats.gold, mats.blue, mats.teal, mats.white, mats.green];
      if (idx === 1 || idx === 0) cylinder(0.1, 0.1, 0.3, colors[(idx + j) % 6], x, y + 0.19, 0, g, 10);
      else box(0.2, 0.27, 0.34, colors[(idx + j) % 6], x, y + 0.18, 0, g);
    }
  }
  for (let a of [-1, 1]) for (let b of [-1, 1]) box(0.075, 2.15, 0.075, mats.dark, a * 1.35, 1.075, b * 0.42, g);
  sign(ITEMS[idx][0], 0, 2.25, 0.48, 2.7, 0.34, g);
  bounds(x, z, 2.9, 0.95);
  return g;
}
function shopScene() {
  roomFloor(30, 26);
  box(30, 3.8, 0.2, mats.white, 0, 1.9, -13);
  for (let s of [-1, 1]) box(0.2, 3.8, 26, mats.white, s * 15, 1.9, 0);
  sign('CANYON MARKET  •  GROCERIES & OUTDOORS', 0, 3.1, -12.87, 17, 1.15);
  for (let i = 0; i < ITEMS.length; i++) {
    let x = ((i % 4) - 1.5) * 6.5,
      z = -8 + Math.floor(i / 4) * 5.3;
    shelf(x, z, i);
    let it = ITEMS[i];
    hotspot(
      'buy' + i,
      it[0],
      x,
      z + 1.3,
      2.4,
      it[1],
      it[2],
      () => {
        S.items[it[0]] = clamp((S.items[it[0]] || 0) + 1, 0, it[3] + 4);
        useTime(3, -0.3, 0.2);
        note(it[0] + ' added to cart (' + S.items[it[0]] + ')');
        updatePanel();
        save();
      },
      () => (S.items[it[0]] || 0) >= it[3],
    );
  }
  box(5, 0.9, 1.4, mats.wood, 7, 0.45, 10);
  box(0.8, 0.45, 0.6, mats.dark, 6, 1.15, 10);
  sign('CHECKOUT', 7, 2, 10, 3, 0.6);
  hotspot(
    'checkout',
    'Checkout',
    7,
    8,
    1.6,
    '🛒',
    'Review your cart and leave the store',
    () => {
      if (!countSupplies()) {
        note('Your cart is empty. Pick up supplies first.');
        return;
      }
      mark('checkout', 'Checked out with ' + countSupplies() + ' supplies.');
      go(2);
    },
    () => has('checkout'),
  );
  npc(-11, 1, mats.red, 2);
}
function homeScene() {
  ground(66, 60, mats.sand);
  box(32, 0.05, 28, mats.road, 0, 0.02, 5, world.root, false);
  building(0, -14, 23, 10, 6, 'HOME');
  box(8, 0.2, 5, mats.wood, -7, 0.12, -7);
  for (let i = 0; i < 5; i++) scrub(-12 + i * 6, -6);
  const t = truck();
  t.position.set(0, 0, 2);
  trailer(S.tow, t);
  const f = truck(mats.paintBlue);
  f.position.set(-7, 0, 4);
  trailer(S.tow === 'Ski boat' ? 'Jet ski' : 'Ski boat', f);
  for (let i = 0; i < 3; i++) npc(-5 + i * 3, -4, [mats.blue, mats.red, mats.green][i], 2);
  hotspot(
    'plan',
    'Trip planning',
    -6,
    -5,
    1.6,
    '🗺️',
    'Confirm the caravan and destination',
    () => {
      mark('plan', 'Caravan agreed: you tow the ' + S.tow.toLowerCase() + ', your friend tows the other craft.');
      useTime(10);
    },
    () => has('plan'),
  );
  hotspot(
    'store',
    'Head to the store',
    5,
    3,
    1.9,
    '🛒',
    'Start purchasing supplies',
    () => go(1),
    () => false,
  );
  hotspot(
    'gear',
    'Inspect trailer',
    0,
    9,
    1.8,
    '🚙',
    'Check the hitch and your watercraft',
    () => mark('gear', 'Trailer and lights inspected.'),
    () => has('gear'),
  );
}
function packScene() {
  ground(70, 60);
  building(0, -15, 24, 10, 6, 'HOME');
  box(34, 0.1, 32, mats.road, 0, 0.035, 4, world.root, false);
  let t = truck();
  t.position.set(0, 0, 1);
  trailer(S.tow, t);
  let f = truck(mats.paintBlue);
  f.position.set(-8, 0, 1);
  trailer(S.tow === 'Ski boat' ? 'Jet ski' : 'Ski boat', f);
  for (let i = 0; i < 5; i++) {
    let x = 6 + (i % 2) * 1.3,
      z = -6 + Math.floor(i / 2) * 1.2;
    let o = crate(x, 0, z);
    o.visible = !has('pack' + i);
    hotspot(
      'pack' + i,
      ['Food boxes', 'Bags and bedding', 'Cooler & ice', 'Outdoor gear', 'Safety equipment'][i],
      x,
      z + 1,
      1.3,
      '📦',
      'Carry to the truck bed',
      () => {
        if (!has('pack' + i))
          carryItem(
            o,
            ['Food boxes', 'Bags and bedding', 'Cooler & ice', 'Outdoor gear', 'Safety equipment'][i],
            0,
            4.4,
            'truck bed',
            () => {
              crate(((i % 2) - 0.5) * 0.8, 1.05, 1.6 + Math.floor(i / 2) * 0.45, t);
              mark('pack' + i, 'Loaded ' + ['food', 'bags', 'cooler', 'outdoor gear', 'safety equipment'][i] + '.');
              useTime(6, -1.8, 1.2);
            },
          );
      },
      () => has('pack' + i),
    );
    if (has('pack' + i)) crate(((i % 2) - 0.5) * 0.8, 1.05, 1.6 + Math.floor(i / 2) * 0.45, t);
  }
  hotspot(
    'hitch',
    'Check trailer hitch',
    0,
    9,
    1.5,
    '🔗',
    'Attach and check trailer',
    () => mark('hitch', 'Hitch locked and safety chains attached.'),
    () => has('hitch'),
  );
  hotspot(
    'friend',
    'Meet your caravan',
    -8,
    -2,
    1.8,
    '👋',
    'Confirm friend has the other boat',
    () => mark('friend', 'Your friend is ready with the ' + (S.tow === 'Ski boat' ? 'jet ski.' : 'ski boat.')),
    () => has('friend'),
  );
  npc(-9, -3, mats.blue, 1.5);
  hotspot(
    'depart',
    'Leave home',
    2,
    -2,
    1.7,
    '🚘',
    'Begin the road trip',
    () => {
      if (!packReady()) {
        note('Load the five bags and check the hitch first.');
        return;
      }
      go(3);
    },
    () => false,
  );
}
function packReady() {
  return [0, 1, 2, 3, 4].every((i) => has('pack' + i)) && has('hitch') && has('friend');
}

function roadScene(back = false) {
  returnMode = back;
  roadDecor(740);
  const t = truck();
  t.position.set(2, 0, 18);
  trailer(S.tow, t);
  activeVehicle = t;
  mode = 'road';
  const friend = truck(mats.paintBlue);
  trailer(S.tow === 'Ski boat' ? 'Jet ski' : 'Ski boat', friend);
  friend.position.set(2, 0, 35);
  world.animated.push(() => {
    friend.position.x = mix(friend.position.x, t.position.x * 0.75, 0.025);
    friend.position.z = mix(friend.position.z, t.position.z + 22, 0.035);
    friend.rotation.y = t.rotation.y * 0.5;
  });
  building(20, -240, 16, 15, 5, 'DESERT TRAVEL STOP');
  canopy(12, -220, 10, 13);
  gasPump(10, -220);
  gasPump(14, -220);
  box(22, 0.08, 35, mats.road, 14, 0.03, -226, world.root, false);
  sign('FUEL  •  SNACKS', 15, 4.6, -210, 8, 1);
  hotspot(
    back ? 'returnFuel' : 'refuel',
    'Service station',
    8,
    -220,
    2.8,
    '⛽',
    'Pull over and refill your fuel',
    () => {
      S.fuel = 100;
      useTime(22, -1, 1);
      mark(back ? 'returnFuel' : 'refuel', 'Refueled both caravan vehicles.');
      speed = 0;
    },
    () => has(back ? 'returnFuel' : 'refuel'),
    { radius: 12, drive: true },
  );
  hotspot(
    back ? 'returnSnacks' : 'snacks',
    'Travel snacks',
    10,
    -235,
    2.3,
    '🥤',
    'Grab drinks and stretch your legs',
    () => {
      S.items.Drinks = (S.items.Drinks || 0) + 2;
      useTime(15, 7, -4);
      mark(back ? 'returnSnacks' : 'snacks', 'Rest stop and snacks.');
      speed = 0;
    },
    () => has(back ? 'returnSnacks' : 'snacks'),
    { radius: 14, drive: true },
  );
  building(18, -630, 24, 16, 6, back ? 'WELCOME HOME' : 'CANYON INN');
  sign(back ? 'HOME EXIT' : 'HOTEL EXIT', 8, 3, -565, 7, 0.9);
  hotspot(
    'roadEnd',
    back ? 'Arrive home' : 'Arrive at hotel',
    5,
    -638,
    3,
    '🏨',
    back ? 'Finish the return journey' : 'Pull in to the parking lot',
    () => {
      if (back) {
        S.returnDone = true;
        setAutopilot(false, true);
        mark('homeAgain', 'Home again. Your memories are saved in your journal.');
        go(0);
        note('Welcome home! Start another trip whenever you like.');
      } else go(4);
    },
    {},
    { radius: 18, drive: true },
  );
  hot[hot.length - 1].done = () => false;
}
function hotelScene() {
  roomFloor(26, 25);
  box(26, 3.1, 0.18, mats.white, 0, 1.55, -12.5);
  box(0.16, 3.1, 25, mats.white, -13, 1.55, 0);
  box(0.16, 3.1, 25, mats.white, 13, 1.55, 0);
  box(26, 0.05, 2, mats.road, 0, 0.02, 10, world.root, false);
  sign('CANYON INN', 0, 2.65, -12.37, 9, 0.9);
  box(5, 1.07, 1.3, mats.wood, -6, 0.54, 1);
  box(0.85, 0.55, 0.13, mats.dark, -7, 1.31, 1);
  npc(-6, -1, mats.blue, 0);
  hotspot(
    'checkin',
    'Reception',
    -6,
    2.8,
    2,
    '🔑',
    'Check in for the night',
    () => {
      mark('checkin', 'Room key collected.');
      useTime(12);
    },
    () => has('checkin'),
  );
  box(0.18, 2.8, 15, mats.white, 1, 1.4, -5);
  box(11.8, 2.8, 0.18, mats.white, 7, 1.4, -3);
  bed(7, -8);
  box(1.8, 0.55, 0.65, mats.wood, 9.6, 0.28, -7);
  crate(4, 0, -5);
  hotspot(
    'hotelbag',
    'Bring luggage',
    4,
    -4,
    1.5,
    '🧳',
    'Unload your overnight bag',
    () => mark('hotelbag', 'Luggage is in the room.'),
    () => has('hotelbag'),
  );
  hotspot(
    'hotelsleep',
    'Sleep overnight',
    7,
    -6,
    1.9,
    '🌙',
    'Rest up before marina day',
    () => {
      if (!has('checkin')) {
        note('Visit reception first.');
        return;
      }
      startActivity('Sleep overnight', 'Rest until the next morning.', 8, () => {
        S.minutes = (Math.floor(S.minutes / 1440) + 1) * 1440 + 450;
        S.energy = 100;
        S.exhaustion = 0;
        mark('hotelsleep', 'Slept at the hotel. Ready for the marina.');
        refreshStats();
      });
    },
    () => has('hotelsleep'),
  );
  picnic(-5, -8);
  hotspot(
    'breakfast',
    'Grab breakfast',
    -5,
    -6,
    1.6,
    '🍳',
    'Eat before departure',
    () => {
      useTime(30, 15, -5);
      mark('breakfast', 'Breakfast at the hotel.');
    },
    () => has('breakfast'),
  );
  hotspot(
    'hotelExit',
    'Drive to marina',
    -6,
    9,
    1.7,
    '🚙',
    'Continue to Lake Powell',
    () => {
      if (!has('hotelsleep')) {
        note('Check in and sleep first, or skip this phase from Journey.');
        return;
      }
      go(5);
    },
    () => false,
  );
}
function marinaGround() {
  lakeWater();
  cliffs();
  setShores([[0, 17, 40, 18]]);
  ground(80, 36, mats.sand, 0, 17);
  box(59, 0.11, 25, mats.road, 0, 0.02, 19, world.root, false);
  box(70, 0.18, 2, mats.wood, 0, 0.14, -1.5, world.root, false);
  dock(0, -16, 30);
  dock(-21, -15, 28);
  dock(21, -15, 28);
  building(-20, 19, 18, 11, 5, 'POWELL MARINA');
  for (let i = 0; i < 6; i++) {
    let x = -28 + i * 10;
    box(0.14, 0.025, 7, mats.white, x, 0.1, 8, world.root, false);
  }
}
function marinaScene() {
  marinaGround();
  let hb = houseboat();
  hb.position.set(5.7, 0, -17);
  hb.rotation.y = 0;
  box(3.8, 0.17, 1.9, mats.wood, 2.4, 0.54, -11.8, world.root, false);
  let t = truck();
  t.position.set(-8, 0, 11);
  trailer(S.tow, t);
  let f = truck(mats.paintBlue);
  f.position.set(-15, 0, 11);
  trailer(S.tow === 'Ski boat' ? 'Jet ski' : 'Ski boat', f);
  hotspot(
    'keys',
    'Marina office',
    -20,
    12,
    2.5,
    '🔑',
    'Collect the houseboat keys and instructions',
    () => {
      mark('keys', 'Houseboat checked in. Time to load!');
      useTime(15, -1, 0.5);
    },
    () => has('keys'),
  );
  for (let i = 0; i < 5; i++) {
    let x = -7 + (i % 3) * 1.8,
      z = 5 + Math.floor(i / 3) * 1.5;
    let o = i === 2 ? cooler(x, 0, z) : crate(x, 0, z);
    o.visible = !has('load' + i);
    hotspot(
      'load' + i,
      ['Groceries', 'Bedding', 'Cooler', 'Water toys', 'Safety gear'][i],
      x,
      z - 1,
      1.4,
      '📦',
      'Carry onto the houseboat',
      () => {
        if (!has('keys')) {
          note('Pick up the houseboat keys first.');
          return;
        }
        if (!has('load' + i))
          carryItem(o, ['Groceries', 'Bedding', 'Cooler', 'Water toys', 'Safety gear'][i], 1.5, -11.8, 'houseboat dock', () => {
            crate(((i % 2) - 0.5) * 1.15, 1, 5.7 + Math.floor(i / 2) * 0.45, hb);
            mark(
              'load' + i,
              'Loaded ' + ['groceries', 'bedding', 'cooler', 'water toys', 'safety gear'][i] + ' onto the houseboat.',
            );
            useTime(8, -2, 1.6);
          });
      },
      () => has('load' + i),
    );
    if (has('load' + i)) crate(((i % 2) - 0.5) * 1.15, 1, 5.7 + Math.floor(i / 2) * 0.45, hb);
  }
  npc(-5, 3, mats.red, 2);
  npc(0, -9, mats.blue, 2);
  hotspot(
    'inspect',
    'Inspect houseboat',
    0,
    -17,
    2.0,
    '🚢',
    'See the cabin, galley and deck',
    () => {
      hb.userData.roof.visible = !hb.userData.roof.visible;
      hb.userData.cabin.visible = hb.userData.roof.visible;
      note(hb.userData.roof.visible ? 'Exterior view' : 'Cabin cutaway view');
    },
    () => false,
  );
  hotspot(
    'launchNext',
    'Go to launch ramp',
    -4,
    16,
    1.9,
    '⚓',
    'Launch both watercraft',
    () => {
      if (!has('keys') || ![0, 1, 2, 3, 4].every((i) => has('load' + i))) {
        note('Collect the keys and load the five supply groups first.');
        return;
      }
      go(6);
    },
    () => false,
  );
}
function launchScene() {
  marinaGround();
  const ramp = box(13, 0.3, 28, mats.road, 0, -0.04, -2);
  ramp.rotation.x = -0.018;
  const t = truck();
  t.position.set(-1, 0, 22);
  const tr = trailer(S.tow, t);
  activeVehicle = t;
  mode = 'launch';
  let f = truck(mats.paintBlue);
  f.position.set(12, 0, 20);
  trailer(S.tow === 'Ski boat' ? 'Jet ski' : 'Ski boat', f);
  let hb = houseboat();
  hb.position.set(-10, 0, -25);
  let launched = null;
  if (has('launchMine')) {
    tr.userData.craft.visible = false;
    launched = S.tow === 'Ski boat' ? skiBoat() : jetSki();
    launched.position.set(0, 0.05, -21);
  }
  if (has('launchFriend')) {
    let b = S.tow === 'Ski boat' ? jetSki() : skiBoat();
    b.position.set(7, 0.05, -23);
    f.children[f.children.length - 1].visible = false;
  }
  hotspot(
    'launchMine',
    'Launch your ' + S.tow.toLowerCase(),
    0,
    1,
    2.0,
    '⚓',
    'Reverse the trailer into the water',
    () => {
      if (has('launchMine')) {
        note('Your craft is afloat.');
        return;
      }
      tr.userData.craft.visible = false;
      launched = S.tow === 'Ski boat' ? skiBoat() : jetSki();
      launched.position.set(0, 0.05, -19);
      mark('launchMine', 'Your ' + S.tow.toLowerCase() + ' is afloat.');
      useTime(18, -4, 3);
      speed = 0;
    },
    () => has('launchMine'),
    { radius: 7, drive: true },
  );
  hotspot(
    'launchFriend',
    'Help your friend',
    9,
    6,
    1.9,
    '🚤',
    'Guide the second trailer onto the ramp',
    () => {
      if (!has('launchMine')) {
        note('Launch your own vessel first.');
        return;
      }
      if (!has('launchFriend')) {
        let b = S.tow === 'Ski boat' ? jetSki() : skiBoat();
        b.position.set(7, 0.05, -23);
        f.children[f.children.length - 1].visible = false;
        mark('launchFriend', 'Both watercraft are launched.');
        useTime(18, -3, 2);
        speed = 0;
      }
    },
    () => has('launchFriend'),
    { radius: 7, drive: true },
  );
  hotspot(
    'departure',
    'Board the houseboat',
    -8,
    9,
    2,
    '🚢',
    'Park the truck and depart',
    () => {
      if (!has('launchMine') || !has('launchFriend')) {
        note('Launch both watercraft first.');
        return;
      }
      go(7);
    },
    () => false,
    { radius: 8, drive: true },
  );
}
const COVES = [
  { name: 'Juniper Cove', x: -35, z: -222 },
  { name: 'Sandstone Bay', x: 0, z: -222 },
  { name: 'Sunset Inlet', x: 35, z: -222 },
];
function lakeScene() {
  lakeWater();
  cliffs();
  for (let c of COVES) beach(c.x, c.z - 17, 26, 31);
  setShores(COVES.map((c) => [c.x, c.z - 17, 14, 16.5]));
  for (let z of [-70, -140, -200]) {
    let buoy = cylinder(0.35, 0.22, 1.2, mats.orange, 0, 0.45, z);
    world.animated.push((t) => (buoy.position.y = 0.45 + Math.sin(t * 2 + z) * 0.07));
  }
  let hb = houseboat();
  hb.position.set(0, 0, 18);
  activeVehicle = hb;
  mode = 'houseboat';
  let sb = skiBoat(),
    js = jetSki();
  sb.position.set(-6, 0, 30);
  js.position.set(5, 0, 35);
  world.animated.push(() => {
    for (let [b, x, z] of [
      [sb, -6, 17],
      [js, 5, 23],
    ]) {
      let dx = Math.sin(heading) * z,
        dz = Math.cos(heading) * z;
      b.position.x = mix(b.position.x, hb.position.x + x + dx, 0.024);
      b.position.z = mix(b.position.z, hb.position.z + dz, 0.024);
      b.rotation.y = hb.rotation.y;
      b.position.y = 0.07 * Math.sin(stageTime * 2 + x);
    }
  });
  for (let i = 0; i < COVES.length; i++) {
    let c = COVES[i];
    hotspot(
      'cove' + i,
      c.name,
      c.x,
      c.z,
      2.8,
      '🏝️',
      'Beach the houseboat on this sandy shore',
      () => {
        selectedCove = i;
        S.cove = c.name;
        mark('beached', 'Beached the houseboat at ' + c.name + '.');
        useTime(40, -4, 5);
        go(8);
      },
      () => false,
      { radius: 12, drive: true },
    );
  }
}
function returnScene() {
  marinaGround();
  const b = houseboat();
  b.position.set(5, 0, -18);
  const t = truck();
  t.position.set(-8, 0, 11);
  trailer(S.tow, t);
  const f = truck(mats.paintBlue);
  f.position.set(-15, 0, 11);
  trailer(S.tow === 'Ski boat' ? 'Jet ski' : 'Ski boat', f);
  hotspot(
    'returnBoat',
    'Return houseboat',
    0,
    -15,
    2,
    '🚢',
    'Dock and return the keys',
    () => {
      mark('returnBoat', 'Houseboat returned to the marina.');
      useTime(40, -5, 5);
    },
    () => has('returnBoat'),
  );
  hotspot(
    'recover',
    'Recover both watercraft',
    -5,
    6,
    2,
    '🚤',
    'Load boat and jet ski onto trailers',
    () => {
      mark('recover', 'Both boats loaded and strapped down.');
      useTime(35, -5, 4);
    },
    () => has('recover'),
  );
  hotspot(
    'unload',
    'Transfer luggage',
    -8,
    2,
    2,
    '📦',
    'Move supplies and bags back to the trucks',
    () => {
      mark('unload', 'Luggage and equipment packed for home.');
      useTime(30, -4, 3);
    },
    () => has('unload'),
  );
  hotspot(
    'driveHome',
    'Start the drive home',
    -8,
    15,
    2,
    '🚙',
    'Return via the highway',
    () => {
      if (!['returnBoat', 'recover', 'unload'].every(has)) {
        note('Return the boat, recover the craft and load luggage first.');
        return;
      }
      mark('returnDrive', 'Departed the marina for home.');
      go(9);
    },
    () => false,
  );
}

let craftHome = null,
  activityProp = null,
  manualRun = false,
  lookYaw = 0,
  lookPitch = 0.08,
  lookFreeUntil = 0,
  autoPilot = false,
  autoCooldown = 0,
  autoActivityIndex = 0,
  autoCraftRoute = null,
  travel = null,
  returnSail = false,
  campBoat = null,
  routeLine = null,
  carrying = null,
  cleanHUD = false,
  adaptiveScale = 1,
  frameEMA = 16.7,
  lastPadId = '',
  lastPadTime = 0,
  gamepadFocus = 0;
const touch = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, gas: false, brake: false };
const padPrev = new Set();
function walking() {
  return mode === 'walk' || mode === 'swim';
}
function actor() {
  return walking() ? player : activeVehicle || player;
}
function canReach(h) {
  const a = actor();
  return !!a && Math.hypot(a.position.x - h.x, a.position.z - h.z) < (h.radius || 2.5);
}
function setQuality() {
  const q = S.quality;
  let ratio =
    q === 'low'
      ? 0.72
      : q === 'high'
        ? Math.min(devicePixelRatio, 1.6)
        : Math.min(devicePixelRatio, innerWidth < 800 ? 1 : 1.35) * adaptiveScale;
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = q !== 'low' && (q === 'high' || innerWidth >= 800 || adaptiveScale > 0.77);
  light.sun.shadow.mapSize.set(innerWidth < 800 && q !== 'high' ? 512 : 1024, innerWidth < 800 && q !== 'high' ? 512 : 1024);
  renderer.setSize(innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  setParticleScale((innerHeight * ratio) / (2 * Math.tan((58 / 360) * PI)));
}
function initWorld(p, restore = false) {
  const restorePos = restore && S.pos ? { ...S.pos } : null,
    restoreMode = S.mode,
    restoreHeading = S.heading;
  clearWorld();
  phase = p;
  returnSail = false;
  returnMode = false;
  mode = 'walk';
  heading = 0;
  view = autoPilot ? 3 : 0;
  roadDist = restore ? S.roadDist || 0 : 0;
  let spawn = V(0, 0, 10);
  switch (p) {
    case 0:
      homeScene();
      spawn = V(3, 0, 12);
      break;
    case 1:
      shopScene();
      spawn = V(0, 0, 6.5);
      break;
    case 2:
      packScene();
      spawn = V(5, 0, 9);
      break;
    case 3:
      roadScene();
      spawn = V(2, 0, 18);
      break;
    case 4:
      hotelScene();
      spawn = V(-4, 0, 9);
      break;
    case 5:
      marinaScene();
      spawn = V(-5, 0, 13);
      break;
    case 6:
      launchScene();
      spawn = V(-1, 0, 22);
      heading = PI;
      break;
    case 7:
      lakeScene();
      spawn = V(0, 0, 18);
      break;
    case 8:
      lakeWater();
      campBoat = campScene(app);
      spawn = V(3, 0, -1);
      break;
    case 9:
      if (has('returnDrive')) {
        roadScene(true);
        spawn = V(2, 0, 18);
      } else {
        returnScene();
        spawn = V(-5, 0, 13);
      }
      break;
  }
  player = human(mats.teal, world.root, 6);
  player.position.copy(spawn);
  if (activeVehicle) {
    activeVehicle.position.copy(spawn);
    activeVehicle.rotation.y = heading;
    player.visible = false;
  }
  if (restore && p === 8 && restoreMode === 'houseboatReturn') beginReturnSail();
  if (restorePos && Number.isFinite(restorePos.x) && Number.isFinite(restorePos.z) && !CRAFT.has(restoreMode)) {
    actor().position.set(restorePos.x, 0, restorePos.z);
    heading = restoreHeading || 0;
    actor().rotation.y = heading;
  }
  lookYaw = heading;
  lookPitch = 0.08;
  lookFreeUntil = 0;
  autoCooldown = 0.7;
  cameraReady = false;
  lightWorld(true);
  setQuality();
  refreshStats();
  updatePanel();
  updateControlHUD();
  updateCamera(0.1, true);
  renderMap();
  if (started) save();
}
function go(p) {
  if (!started || travel) return;
  if (carrying) {
    carrying.source.visible = true;
    player.remove(carrying.prop);
    carrying = null;
  }
  autoTarget = null;
  speed = 0;
  keys = {};
  resetTouch();
  let title = PHASES[p],
    from = PHASES[phase];
  const descriptions = [
    'Heading home',
    'Driving to the market',
    'Returning to load the caravan',
    'Leaving the driveway',
    'Pulling into the hotel',
    'Following the highway to the marina',
    'Moving down to the launch ramp',
    'Leaving the marina with the caravan afloat',
    'Easing into ' + S.cove,
    'Returning to the marina',
  ];
  travel = { p, from, title, elapsed: 0, duration: 1.8, switched: false };
  $('transitionFrom').textContent = from + ' →';
  $('transitionTitle').textContent = title;
  $('transitionText').textContent = descriptions[p];
  $('transitionScreen').classList.add('visible');
  $('transitionScreen').style.opacity = '0';
  $('transitionFill').style.width = '0%';
  save();
}
function advanceTravel(dt) {
  if (!travel) return;
  let t = travel;
  t.elapsed += Math.max(0, dt);
  let f = clamp(t.elapsed / t.duration, 0, 1);
  $('transitionFill').style.width = f * 100 + '%';
  $('transitionScreen').style.opacity = String(Math.min(1, f * 3.8, (1 - f) * 3.8));
  if (f >= 0.47 && !t.switched) {
    t.switched = true;
    if (t.p !== phase) log('Arrived at ' + PHASES[t.p] + '.');
    initWorld(t.p);
    save();
  }
  if (f >= 1) {
    travel = null;
    $('transitionScreen').classList.remove('visible');
    $('transitionScreen').style.opacity = '0';
    note(t.title);
    autoCooldown = 0.8;
  }
}
function carryDefaults(p) {
  if (p > 1) stocked();
  if (p > 2) {
    for (let i = 0; i < 5; i++) S.done['pack' + i] = true;
    S.done.hitch = S.done.friend = true;
  }
  if (p > 4) {
    S.done.checkin = S.done.hotelsleep = true;
  }
  if (p > 5) {
    S.done.keys = true;
    for (let i = 0; i < 5; i++) S.done['load' + i] = true;
  }
  if (p > 6) {
    S.done.launchMine = S.done.launchFriend = true;
  }
  if (p > 7) S.done.beached = S.done.anchorLeft = S.done.anchorRight = S.done.taxi = true;
}
function openReturn() {
  showModal(
    'End the lake stay?',
    '<p>Cast off and pilot the houseboat back through the canyon. Your friends will follow in the other vessels. You can sail yourself or let autopilot take you.</p><button class="primary wide" id="returnConfirm">Cast off and sail back</button>',
  );
  $('returnConfirm').onclick = () => {
    closeModal();
    beginReturnSail();
  };
}
function updatePanel() {
  if (!started) {
    $('phaseTitle').textContent = 'Plan your getaway';
    $('phaseNum').textContent = 'Lake Powell';
    $('actionList').innerHTML = '<p class="desc">Start a new vacation or continue your saved trip.</p>';
    return;
  }
  $('phaseNum').textContent = phase === 8 ? 'Free roam · ' + S.cove : 'Journey · ' + (phase + 1) + ' of 10';
  $('phaseTitle').textContent = PHASES[phase];
  $('location').textContent =
    phase === 8 ? S.cove + ' · Lake Powell' : phase === 7 ? 'Lake Powell · main channel' : PHASES[phase];
  $('progress').innerHTML = PHASES.map((_, i) => '<i class="' + (i <= phase ? 'active' : '') + '"></i>').join('');
  $('mapcaption').textContent =
    mode === 'walk'
      ? 'On foot'
      : mode === 'swim'
        ? 'Swimming'
        : mode === 'road'
          ? 'Caravan · ' + Math.round(S.fuel) + '% fuel'
          : mode === 'launch'
            ? 'Trailer launch'
            : mode === 'houseboat' || mode === 'houseboatReturn'
              ? 'Houseboat · ' + Math.round(S.fuel) + '% fuel'
              : { waterski: 'Water skiing', tubing: 'Tubing', kayak: 'Kayaking' }[mode] || 'On the water';
  let list = $('actionList');
  list.replaceChildren();
  if (carrying) {
    let d = document.createElement('p');
    d.className = 'desc';
    d.textContent = 'Carrying ' + carrying.label + '. Walk to the marked loading spot or let the guide take you.';
    list.append(d);
    let b = document.createElement('button');
    b.className = 'action';
    b.innerHTML = '<span>📦</span><strong>Deliver to ' + carrying.destination + '</strong><span class="arrow">›</span>';
    b.onclick = resumeCarry;
    list.append(b);
    return;
  }
  let desc = document.createElement('p');
  desc.className = 'desc';
  desc.textContent =
    mode === 'houseboatReturn'
      ? 'Pilot the houseboat to the marina channel.'
      : TOWED.has(mode)
        ? 'Steer to carve. Jump on the wake for big air, and hold left or right to spin.'
        : CRAFT.has(mode)
          ? 'Explore the canyon. Return to camp whenever you are ready.'
          : mode === 'swim'
            ? 'Swim around the beach and walk ashore whenever you like.'
            : DESCS[phase];
  list.append(desc);
  if (CRAFT.has(mode)) {
    let b = document.createElement('button');
    b.className = 'action';
    b.innerHTML = '<span>↩</span><strong>Return to shore</strong><span class="arrow">›</span>';
    b.onclick = () => leaveCraft();
    list.append(b);
  }
  let group = null;
  // Evening activities rise to the top once the sun gets low
  const late = S.minutes % 1440 > 1080 || S.minutes % 1440 < 300,
    order = [
      'Set up camp',
      ...(late ? ['After dark'] : []),
      'On the water',
      'Beach & shore',
      'Around camp',
      'After dark',
      'Landmarks',
    ],
    rank = (h) => order.indexOf(h.group);
  for (const h of [...hot].sort((p, q) => rank(p) - rank(q))) {
    if (!eligible(h) || (h.group === 'Set up camp' && h.done())) continue;
    if (h.group && h.group !== group) {
      group = h.group;
      const g = document.createElement('div');
      g.className = 'group';
      g.textContent = group;
      list.append(g);
    }
    let done = typeof h.done === 'function' && h.done();
    let b = document.createElement('button');
    b.className = 'action' + (done ? ' done' : '');
    let name = h.name;
    if (h.id.startsWith('buy')) {
      let v = ITEMS[Number(h.id.slice(3))];
      name += ' · ' + (S.items[v[0]] || 0) + '/' + v[3];
    }
    b.innerHTML =
      '<span>' +
      h.icon +
      '</span><span><strong>' +
      name +
      '</strong><small>' +
      h.desc +
      '</small></span><span class="arrow">' +
      (done ? '✓' : '›') +
      '</span>';
    b.onclick = () => engage(h);
    list.append(b);
  }
  if (phase === 1) {
    let b = document.createElement('button');
    b.className = 'next';
    b.textContent = 'Add one of every missing supply';
    b.onclick = () => {
      stocked();
      note('Cart stocked with essentials. Checkout when ready.');
      useTime(25, -2, 1);
      updatePanel();
    };
    list.append(b);
  }
}
function showModal(title, content) {
  resetTouch();
  $('modalTitle').textContent = title;
  $('modalContent').innerHTML = content;
  $('modal').hidden = false;
  keys = {};
  autoTarget = null;
}
function closeModal() {
  $('modal').hidden = true;
  gamepadFocus = 0;
}
function showInventory() {
  let h =
    '<p>Supplies you bought and packed for the trip. Items remain with you throughout the vacation.</p><div class="inventory">';
  for (let i of ITEMS)
    h += '<div class="item"><b>' + i[1] + ' ' + i[0] + '</b><small>' + String(S.items[i[0]] || 0) + ' packed</small></div>';
  h += '</div><div class="subtle">Fuel ' + Math.round(S.fuel) + '% · Food supplies and gear are optional in relaxed play.</div>';
  if (phase === 8) h += '<button class="wide" id="restock">Borrow essentials from friends</button>';
  showModal('Trip supplies', h);
  if ($('restock'))
    $('restock').onclick = () => {
      stocked();
      note('Your friends shared supplies.');
      save();
      showInventory();
    };
}
function showJournal() {
  let h = '<p>A record of your trip, without scores or rankings.</p><div class="journal">';
  for (let j of S.journal) {
    let e = document.createElement('span');
    e.textContent = j.text;
    h += '<div><small>' + j.time + '</small>' + e.innerHTML + '</div>';
  }
  h += (S.journal.length ? '' : '<p>Your vacation memories will appear here.</p>') + '</div>';
  showModal('Vacation journal', h);
}
function showJourney() {
  let h =
    '<p>Play the full journey or jump directly to a different environment. Skipping pre-trip stages supplies the essentials.</p>';
  for (let i = 0; i < PHASES.length; i++)
    h +=
      '<button class="action journey" data-phase="' +
      i +
      '"><span>' +
      (i === phase ? '●' : '○') +
      '</span><span><strong>' +
      PHASES[i] +
      '</strong><small>' +
      (i === phase ? 'Current location' : i < phase ? 'Revisit' : 'Jump here') +
      '</small></span><span class="arrow">›</span></button>';
  showModal('Your journey', h);
  document.querySelectorAll('.journey').forEach(
    (b) =>
      (b.onclick = () => {
        let n = Number(b.dataset.phase);
        if (n > phase) carryDefaults(n);
        closeModal();
        go(n);
      }),
  );
}
function showMenu() {
  showModal(
    'Vacation menu',
    '<p>Take a break, change graphics quality or return to the trip planner. Progress saves automatically.</p><div class="fields"><label>Graphics<select id="menuQuality"><option value="auto">Auto</option><option value="low">Low</option><option value="high">High</option></select></label><label>Time pace<select id="menuPace"><option value="relaxed">Relaxed</option><option value="slow">Slow</option><option value="realistic">Fast simulation</option></select></label></div><div class="fields"><label>Touch layout<select id="menuTouch"><option value="joystick">Dual joysticks</option><option value="arrows">Arrow controls</option></select></label><label>Autopilot<select id="menuAuto"><option value="off">Manual control</option><option value="on">Watch AI</option></select></label></div><button class="wide" id="menuMute"></button><button class="wide" id="saveNow">Save vacation</button><button class="wide" id="openSupplies">Trip supplies</button><button class="wide" id="openJourney">Journey / skip phase</button><button class="wide" id="mainMenu">Return to trip planner</button><p class="subtle">Keyboard: WASD move/steer, E or space interact and jump, C camera view, F take photos, T skip time, B bucket list, Shift run, P autopilot. Touch: left move/steer, right look, throttle/reverse pedals. Xbox / PS: left stick, right stick, RT/R2 throttle, LT/L2 reverse, A/Cross interact, B/Circle cancel, X/Square run, Y/Triangle view, RB/R1 AI, LB/L1 recenter, Start menu.</p>',
  );
  const muteText = () => ($('menuMute').textContent = S.muted ? '🔇 Sound is off' : '🔊 Sound is on');
  muteText();
  $('menuMute').onclick = () => {
    S.muted = !S.muted;
    setMuted(S.muted);
    muteText();
    save();
  };
  $('menuQuality').value = S.quality;
  $('menuPace').value = S.pace;
  $('menuTouch').value = S.touchMode || 'joystick';
  $('menuAuto').value = autoPilot ? 'on' : 'off';
  $('menuTouch').onchange = (e) => {
    S.touchMode = e.target.value;
    updateControlHUD();
    save();
  };
  $('menuAuto').onchange = (e) => setAutopilot(e.target.value === 'on');
  $('menuQuality').onchange = (e) => {
    S.quality = e.target.value;
    setQuality();
    save();
  };
  $('menuPace').onchange = (e) => {
    S.pace = e.target.value;
    save();
  };
  $('saveNow').onclick = () => {
    save();
    note('Vacation saved.');
    closeModal();
  };
  $('openSupplies').onclick = showInventory;
  $('openJourney').onclick = showJourney;
  $('mainMenu').onclick = () => {
    save();
    saved = JSON.parse(JSON.stringify(S));
    started = false;
    setAutopilot(false, true);
    closeModal();
    $('startOverlay').hidden = false;
    document.body.classList.add('title');
    $('continueGame').hidden = false;
    initWorld(8);
  };
}
function carryItem(source, label, x, z, destination, complete) {
  if (carrying) {
    note('Finish the delivery first.');
    return;
  }
  source.visible = false;
  let prop = crate(0, 0.72, -0.45, player);
  prop.scale.setScalar(0.68);
  const target = {
    id: 'carryDeposit',
    name: 'Deliver ' + label + ' to ' + destination,
    x,
    z,
    y: 1.5,
    radius: 1.8,
    ai: autoPilot,
    fn: finishCarry,
  };
  carrying = { source, prop, label, target, destination, complete };
  player.userData.arms?.forEach((arm) => (arm.rotation.x = -0.9));
  updatePanel();
  resumeCarry();
}
function resumeCarry() {
  if (!carrying) return;
  if (canReach(carrying.target)) {
    finishCarry();
    return;
  }
  autoTarget = { ...carrying.target, ai: autoPilot };
  note('Carrying ' + carrying.label + ' to the ' + carrying.destination + '.');
}
function finishCarry() {
  if (!carrying) return;
  let c = carrying;
  carrying = null;
  autoTarget = null;
  player.remove(c.prop);
  c.prop.traverse((o) => {
    o.geometry?.dispose();
  });
  player.userData.arms?.forEach((arm) => (arm.rotation.x = 0));
  c.complete();
  autoCooldown = 0.7;
  updatePanel();
  save();
}
function startActivity(name, desc, seconds, finish, kind = 'rest') {
  if (busy()) return;
  autoTarget = null;
  activity = { name, seconds, elapsed: 0, finish, kind };
  $('activityName').textContent = name;
  $('activityText').textContent = desc;
  $('activityFill').style.width = '0%';
  $('activity').hidden = false;
  speed = 0;
  if (kind === 'float') {
    player.position.set(7, 0.1, 17.5);
    player.rotation.set(-1.25, 0, 0, 'YXZ');
    P.pose(player, { arm: [0.2, 0.2], spread: 0.9, leg: [0.3, 0.3], knee: [0.3, 0.3] });
    activityProp = P.tube();
    activityProp.position.set(7, 0.02, 17.5);
  } else if (kind === 'nap' || kind === 'sleep') {
    player.position.set(-4.5, 1.55, 24);
    player.rotation.x = PI / 2;
  }
}
function endActivity(completed) {
  if (!activity) return;
  autoCooldown = 1.0;
  let a = activity;
  activity = null;
  $('activity').hidden = true;
  if (activityProp) {
    world.root.remove(activityProp);
    activityProp = null;
  }
  if (player) {
    player.rotation.x = 0;
    player.position.y = 0;
    if (a.kind === 'float') player.position.set(7, 0, 11);
    if (a.kind === 'nap' || a.kind === 'sleep') player.position.set(-4, 0, 17);
    P.pose(player);
  }
  if (completed) {
    a.finish();
    save();
    updatePanel();
  } else {
    useTime(Math.floor(a.elapsed * 2), 2, -1);
    note('Stopped ' + a.name.toLowerCase() + '.');
  }
}
function enterCraft(craft, type, course) {
  autoTarget = null;
  craftHome = craft.position.clone();
  activeVehicle = craft;
  mode = type;
  speed = 0;
  heading = PI;
  lookYaw = heading;
  lookFreeUntil = 0;
  autoCraftRoute = null;
  leaveAfterLap = false;
  if (TOWED.has(type)) {
    craft.position.set(8, 0.05, 40);
    tow = createTow({
      boat: craft,
      player,
      kind: type,
      course,
      sfx,
      say: note,
      getState: () => S,
      report: (r) => {
        if (r.buoys >= 5) goal('buoys');
        if (r.spin >= 360) goal('spin');
      },
    });
    if (type === 'tubing') goal('tube');
  } else if (type === 'kayak') {
    P.pose(player, { leg: [1.5, 1.5], knee: [0.15, 0.15] });
  }
  cameraReady = false;
  updateControlHUD();
  updatePanel();
  note(
    TOWED.has(type)
      ? 'Steer to carve. Jump with ' + (touchOnly ? 'the Jump button' : 'space or E') + ' on the wake.'
      : type === 'kayak'
        ? 'Paddle gently. Wildlife stays put when you are quiet.'
        : 'Use the movement controls to ride.',
  );
  save();
}
// Shared surface handed to the camp scene and its activities
const app = {
  get S() {
    return S;
  },
  get vehicle() {
    return activeVehicle;
  },
  get time() {
    return stageTime;
  },
  get cove() {
    return selectedCove || 0;
  },
  has,
  mark,
  useTime,
  log,
  note,
  goal,
  hotspot,
  npc,
  startActivity,
  enterCraft,
  openReturn: () => openReturn(),
  photo: () => openCamera(),
  stargaze: () => openStars(),
  askWait,
  play: startGame,
  newDay() {
    S.minutes = (Math.floor(S.minutes / 1440) + 1) * 1440 + 400;
    S.energy = 100;
    S.exhaustion = 0;
    goal('night');
    const day = Math.floor(S.minutes / 1440) + 1;
    log('Woke up to sunrise at ' + S.cove + '.');
    note(day === S.days ? 'Last planned day of the trip. Make it count, or stay longer.' : 'Good morning! Day ' + day + '.');
    refreshStats();
  },
  visit(o) {
    if (!S.places.includes(o.id)) {
      S.places.push(o.id);
      log('Explored ' + o.name + ' by water.');
      sfx.chime();
    }
    if (mode === 'kayak') goal('kayak');
    if (WATER_LANDMARKS.every((l) => S.places.includes(l.id))) goal('places');
    note(o.name + ': ' + o.desc.toLowerCase() + '. Press F for the camera.');
    useTime(10, -1, 1);
    updatePanel();
  },
  // Place the player for an activity, facing a heading
  seat(x, z, yaw, sitting = false) {
    player.position.set(x, campSurface(x, z) - (sitting ? 0.36 : 0), z);
    player.rotation.set(0, yaw, 0);
    heading = lookYaw = yaw;
  },
};
const touchOnly = matchMedia('(pointer: coarse)').matches;
let returnSpot = null;
const games = createGames({ ui: $('game'), sfx, getState: () => S });
const gazing = createStargazing({
  ui: $('stargaze'),
  cam,
  dome,
  getState: () => S,
  sfx,
  onFind(kind, item) {
    if (kind === 'constellation') {
      log('Found ' + item.name + ' in the night sky.');
      goal('firstStar');
      if (S.stars.length === CONSTELLATIONS.length) goal('allStars');
    } else if (kind === 'wish') goal('wish');
    else {
      log('Saw ' + item.name + ' through the telescope.');
      if (S.scope.length >= 4) goal('telescope');
    }
    save();
  },
  onExit(quiet) {
    document.body.classList.remove('focus');
    cameraReady = false;
    useTime(45, -2, 2);
    if (!quiet) note('Your eyes adjust back to the campfire light.');
    autoCooldown = 1;
    updatePanel();
  },
});
const camera = createCamera({
  ui: $('photo'),
  renderer,
  scene,
  cam,
  sfx,
  getState: () => S,
  onPhoto(fresh) {
    for (const f of fresh) log('Photographed: ' + f.name + '.');
    if (Object.keys(S.photos).length >= 6) goal('photos');
    save();
  },
  onExit() {
    document.body.classList.remove('shooting');
    cameraReady = false;
    updatePanel();
  },
});
function startGame(id, ctx) {
  if (busy()) return;
  autoTarget = null;
  speed = 0;
  returnSpot = { x: player.position.x, z: player.position.z };
  cameraReady = false;
  document.body.classList.add('focus');
  games.start(id, {
    ...ctx,
    player,
    report: gameResult,
    exit() {
      document.body.classList.remove('focus');
      player.rotation.set(0, heading, 0);
      player.position.set(returnSpot.x, campSurface(returnSpot.x, returnSpot.z), returnSpot.z);
      P.pose(player);
      cameraReady = false;
      autoCooldown = 1;
      updatePanel();
      save();
    },
  });
}
function gameResult(id, r) {
  if (id === 'fishing') {
    useTime(20, -1, 0);
    log('Caught and released a ' + r.weight + ' lb ' + r.fish.toLowerCase() + '.');
    goal('firstFish');
    if (Object.keys(S.fish).length >= 4) goal('fourFish');
    if (r.weight >= 10) goal('bigFish');
  } else if (id === 'stones') {
    useTime(3);
    if (r.record) log('Skipped a stone ' + r.skips + ' times.');
    if (r.skips >= 8) goal('skip8');
  } else if (id === 'jump') {
    useTime(8, -2, 1);
    log('Jump Rock: ' + r.name + ', ' + r.score + '/10.');
    if (r.score >= 8) goal('jump8');
  } else if (id === 'smores') {
    useTime(12, 4, -2);
    if (r.golden) goal('smore');
  } else if (id === 'cooking') {
    if (S.items.Food > 0) S.items.Food--;
    useTime(40, 14 + r.score, -6);
    log('Cooked ' + r.name.toLowerCase() + ' for the crew.');
    goal('cook');
  } else if (id === 'sandcastle') {
    S.done.sandcastle = true;
    useTime(30, -3, 2);
    goal('castle');
  } else if (id === 'dice') {
    useTime(25, 5, -2);
    if (r.won) goal('dice');
  } else if (id === 'guitar') {
    useTime(20, 6, -3);
    log('Played guitar by the fire.');
    goal('song');
  }
  save();
}
function openStars() {
  if (busy()) return;
  autoTarget = null;
  document.body.classList.add('focus');
  gazing.enter(V(0, 34, -58));
}
function openCamera() {
  if (busy() || !started || travel || TOWED.has(mode)) return;
  autoTarget = null;
  document.body.classList.add('shooting');
  camera.enter();
}
// Let the sky wheel forward to a time of day, then carry on
function waitUntil(hour, then) {
  if (busy() || travel) return;
  const day = Math.floor(S.minutes / 1440) * 1440;
  let to = day + hour * 60;
  if (to <= S.minutes + 1) to += 1440;
  autoTarget = null;
  speed = 0;
  timelapse = { from: S.minutes, to, t: 0, length: 2.6 + (to - S.minutes) / 500, then };
}
function askWait(title, text, hour, then) {
  if (autoPilot) return waitUntil(hour, then);
  showModal(title, '<p>' + text + '</p><button class="primary wide" id="waitGo">Relax until then</button>');
  $('waitGo').onclick = () => {
    closeModal();
    waitUntil(hour, then);
  };
}
function showTime() {
  if (!started || travel || busy()) return;
  if (!walking() || phase === 3) return note('Stop and get back to land before skipping ahead.');
  const times = [
    ['🌄', 'Sunrise', 6.3],
    ['☀️', 'Midday', 12],
    ['🌅', 'Sunset', 19.35],
    ['🌌', 'Night sky', 21.75],
  ];
  showModal(
    'Skip ahead',
    '<p>Take it easy and let the sun do the work.</p><div class="times">' +
      times.map((t, i) => '<button data-time="' + i + '"><span>' + t[0] + '</span>' + t[1] + '</button>').join('') +
      '</div>',
  );
  document.querySelectorAll('[data-time]').forEach(
    (b) =>
      (b.onclick = () => {
        closeModal();
        waitUntil(times[b.dataset.time][2], () => useTime(0, 6, -6));
      }),
  );
}
function showGoals() {
  const n = Object.keys(S.goals).length;
  showModal(
    'Bucket list · ' + n + '/' + GOALS.length,
    '<p>' +
      (n === GOALS.length ? 'You did it all. What a trip!' : 'Do as many or as few as you like, in any order.') +
      '</p><div class="goals">' +
      GOALS.map(
        (g) =>
          '<div class="' +
          (S.goals[g[0]] ? 'got' : '') +
          '"><span>' +
          g[1] +
          '</span><div><b>' +
          g[2] +
          '</b><small>' +
          (S.goals[g[0]] || '') +
          '</small></div></div>',
      ).join('') +
      '</div><h3>Personal bests</h3><div class="bests"><div><b>' +
      S.stars.length +
      '/' +
      CONSTELLATIONS.length +
      '</b>constellations</div><div><b>' +
      S.scope.length +
      '/' +
      DEEP_SKY.length +
      '</b>telescope</div><div><b>' +
      S.wishes +
      '</b>wishes</div><div><b>' +
      S.skips +
      '</b>stone skips</div><div><b>' +
      S.jump +
      '/10</b>best jump</div><div><b>' +
      S.style +
      '</b>ski style</div></div><h3>Fish log</h3><div class="bests">' +
      FISH.map((f) => '<div><b>' + (S.fish[f.name] ? S.fish[f.name] + ' lb' : '?') + '</b>' + f.name + '</div>').join('') +
      '</div>',
  );
}
function showAlbum() {
  showModal(
    'Photo album',
    '<p>' +
      Object.keys(S.photos).length +
      ' of ' +
      PHOTO_SUBJECTS.length +
      ' subjects captured. Press F or the camera button anywhere to shoot.</p><div class="album">' +
      PHOTO_SUBJECTS.map(
        ([id, name, icon, hint]) =>
          '<figure>' +
          (S.photos[id] ? '<img alt="' + name + '" src="' + S.photos[id] + '">' : '<div>' + icon + '</div>') +
          '<figcaption><b>' +
          name +
          '</b>' +
          (S.photos[id] ? '' : hint) +
          '</figcaption></figure>',
      ).join('') +
      '</div>',
  );
}

function navigateWater(target) {
  let a = actor();
  if (!a) return;
  let queue = [],
    from = a.position,
    to = target;
  if (phase === 8 && from.z > 0 && to.z < -38) {
    let side = to.x >= 0 ? 44 : -44;
    queue.push({ x: side, z: 22, name: 'Clear the beach', radius: 5.5 });
    queue.push({ x: side, z: -43, name: 'Round the sandstone point', radius: 5.5 });
  } else if (phase === 8 && from.z < -38 && to.z > 0) {
    let side = from.x >= 0 ? 44 : -44;
    queue.push({ x: side, z: -43, name: 'Round the sandstone point', radius: 6 });
    queue.push({ x: side, z: 22, name: 'Clear the beach', radius: 6 });
  } else if (phase === 8 && from.z < -38 && to.z < -38 && Math.sign(from.x) !== Math.sign(to.x)) {
    queue.push(
      { x: from.x, z: -93, name: 'Clear the overlook', radius: 7 },
      { x: to.x, z: -93, name: 'Cross the channel', radius: 7 },
    );
  }
  queue.push(target);
  function next() {
    let p = queue.shift();
    if (!p) return;
    autoTarget = {
      ...p,
      ai: autoPilot,
      fn: () => {
        if (p.fn) p.fn();
        if (queue.length) next();
      },
    };
  }
  next();
  note('Course set to ' + target.name + '.');
}
function leaveCraft(force = false) {
  if (!activeVehicle || mode === 'houseboatReturn') return;
  const home = craftHome || V(12, 0.02, 16);
  if (tow) {
    tow.dispose();
    tow = null;
    force = true;
  }
  if (!force && activeVehicle.position.distanceTo(home) > 6) {
    navigateWater({ x: home.x, z: home.z, name: 'Camp beach', radius: 5, waterOnly: true, fn: () => leaveCraft(true) });
    return;
  }
  activeVehicle.position.copy(home);
  activeVehicle.rotation.set(0, 0, 0);
  player.position.set(home.x, 0.22, Math.min(11, home.z - 4));
  player.visible = true;
  player.rotation.order = 'XYZ';
  player.rotation.set(0, 0, 0);
  P.pose(player);
  activeVehicle = null;
  heading = lookYaw = 0;
  mode = 'walk';
  speed = 0;
  autoCraftRoute = null;
  cameraReady = false;
  useTime(20, -4, 3);
  log('Returned to the beach.');
  updateControlHUD();
  updatePanel();
  save();
}
function beginReturnSail() {
  if (!campBoat) {
    go(9);
    return;
  }
  if (activeVehicle && activeVehicle !== campBoat) leaveCraft(true);
  campBoat.userData.releaseLines?.();
  campBoat.userData.roof.visible = true;
  campBoat.userData.cabin.visible = true;
  S.done.anchorLeft = false;
  S.done.anchorRight = false;
  activeVehicle = campBoat;
  mode = 'houseboatReturn';
  returnSail = true;
  heading = lookYaw = PI;
  speed = 0;
  player.visible = false;
  hotspot(
    'marinaRoute',
    'Marina channel',
    0,
    101,
    3,
    '⚓',
    'Pilot the houseboat out of the cove and toward the marina',
    () => {
      log('Returned by houseboat to the marina.');
      useTime(55, -6, 5);
      go(9);
    },
    () => false,
    { radius: 12, waterOnly: true },
  );
  updateControlHUD();
  updatePanel();
  note('Mooring lines recovered. Follow the marina channel.');
  if (autoPilot) engage(hot.find((h) => h.id === 'marinaRoute'));
  save();
}
function resize() {
  setQuality();
  layoutHUD();
}
window.addEventListener('resize', resize);
function eligible(h) {
  if (!h) return false;
  if (phase === 8) {
    if (mode === 'houseboatReturn') return h.id === 'marinaRoute';
    if (TOWED.has(mode)) return false;
    if (CRAFT.has(mode)) return !!h.waterOnly;
    return !h.waterOnly;
  }
  return !h.waterOnly;
}
function nearest() {
  if (!started || busy() || travel) return null;
  let p = actor();
  if (!p) return null;
  let best = null,
    d = Infinity;
  for (let h of hot) {
    if (!eligible(h)) continue;
    const r = Math.hypot(h.x - p.position.x, h.z - p.position.z);
    if (r < (h.radius || 2.5) && r < d) {
      best = h;
      d = r;
    }
  }
  return best;
}
function interact() {
  if (!started || travel || !$('modal').hidden || !$('startOverlay').hidden) return;
  if (camera.active) return camera.shoot();
  if (busy()) return;
  if (tow) return tow.jump();
  if (carrying) {
    if (canReach(carrying.target)) finishCarry();
    else resumeCarry();
    return;
  }
  const h = nearest();
  if (h) return h.fn();
  if (autoTarget) {
    autoTarget = null;
    note('Stopped walking.');
  } else if (CRAFT.has(mode)) leaveCraft();
  else note('Walk up to a labeled spot, or choose one from the list.');
}
function resetTouch() {
  touch.move.x = touch.move.y = touch.look.x = touch.look.y = 0;
  touch.gas = touch.brake = false;
  for (let id of ['moveKnob', 'lookKnob']) {
    let el = $(id);
    if (el) el.style.transform = 'translate(0px,0px)';
  }
  for (let id of ['moveStick', 'lookStick', 'accelerateBtn', 'brakeBtn']) $(id)?.classList.remove('held');
}
function updateControlHUD() {
  let drive = !walking();
  document.body.classList.toggle('towing', TOWED.has(mode));
  $('pedals').hidden = !drive || TOWED.has(mode);
  let arrows = S.touchMode === 'arrows';
  $('leftCluster').classList.toggle('hide-joystick', arrows);
  $('dpad').classList.toggle('visible', arrows);
  $('moveLabel').textContent = TOWED.has(mode) ? 'Carve + spin' : drive ? 'Steer + throttle' : mode === 'swim' ? 'Swim' : 'Move';
  $('sprintBtn').textContent = drive ? 'Center' : manualRun ? 'Walk' : 'Run';
  $('sprintBtn').classList.toggle('active', manualRun && !drive);
  $('autoBtn').classList.toggle('on', autoPilot);
  $('autoButtonText').textContent = autoPilot ? 'AI On' : 'AI Off';
  $('autoBtn').setAttribute?.('aria-pressed', String(autoPilot));
}
function setAutopilot(on, silent = false) {
  autoPilot = !!on;
  autoCooldown = 0.45;
  autoCraftRoute = null;
  if (on) {
    if (autoTarget) autoTarget.ai = true;
    view = 3;
    cameraReady = false;
    if (!silent) note('Autopilot enabled. Move or press AI Off to take over.');
  } else {
    if (autoTarget?.ai || !silent) autoTarget = null;
    if (cleanHUD) setCleanHUD(false);
    if (view === 3) {
      view = 0;
      cameraReady = false;
    }
    if (!silent) note('You have control.');
  }
  updateControlHUD();
  if (started) save();
}
function takeControl() {
  if (autoPilot) {
    setAutopilot(false);
    if (activity) endActivity(false);
    games.stop();
  } else autoTarget = null;
}
function setCleanHUD(on) {
  cleanHUD = !!on;
  document.querySelector?.('.hud')?.classList.toggle('watch-clean', cleanHUD);
  $('hudRestore').hidden = !cleanHUD;
  note(cleanHUD ? 'Cinematic viewing · show controls whenever you like.' : 'Controls visible.');
}
function recenter() {
  lookYaw = heading;
  lookPitch = 0.08;
  lookFreeUntil = 0;
  cameraReady = false;
  note('Camera centered');
}
function cycleView() {
  view = (view + 1) % 4;
  cameraReady = false;
  note(['Follow camera', 'First-person view', 'Wide scenic view', 'Cinematic camera'][view]);
}
function controlKey(e, down) {
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase(),
    v = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd', enter: 'e' }[k] || k;
  const onButton = e.target?.tagName === 'BUTTON' && (k === 'enter' || k === ' ');
  if (onButton && !$('game').contains(e.target)) return;
  if (games.active && /^[1-4]$/.test(v) && down && !e.repeat) return games.key(Number(v) - 1);
  if (!['w', 'a', 's', 'd', 'shift', 'e', 'c', 'p', 'h', 'f', 't', 'b', 'escape', ' '].includes(v)) return;
  e.preventDefault();
  if (e.repeat) return;
  const act = v === 'e' || v === ' ';
  if (v === 'escape' && down) return back();
  if (games.active) {
    if (act) down ? games.press() : games.release();
    else if (down && v === 'f') games.alt();
    return;
  }
  keys[v] = down;
  if (!down) return;
  if (gazing.active) {
    if (act) gazing.press();
    if (v === 'h') gazing.hint();
    if (v === 't') gazing.scope();
    return;
  }
  if (!$('modal').hidden) return;
  if (act) interact();
  if (!started || travel) return;
  if (camera.active) return;
  if (v === 'f') openCamera();
  if (v === 't') showTime();
  if (v === 'b') showGoals();
  if (v === 'c') cycleView();
  if (v === 'p') setAutopilot(!autoPilot);
  if (v === 'h') setCleanHUD(!cleanHUD);
  if (['w', 'a', 's', 'd'].includes(v)) takeControl();
}
// Escape or the pad's B button: close whatever is open, innermost first
function back() {
  if (travel) return;
  if (!$('modal').hidden) closeModal();
  else if (games.active) games.stop();
  else if (gazing.active) gazing.exit();
  else if (camera.active) camera.exit();
  else if (activity) endActivity(false);
  else if (started) showMenu();
}
window.addEventListener('keydown', (e) => controlKey(e, true));
window.addEventListener('keyup', (e) => controlKey(e, false));
window.addEventListener('blur', () => {
  keys = {};
  resetTouch();
  document.querySelectorAll('.control').forEach((b) => b.classList.remove('on'));
});
for (let b of document.querySelectorAll('[data-key]')) {
  let k = b.dataset.key;
  let down = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    keys[k] = true;
    takeControl();
    b.classList.add('on');
  };
  let up = (e) => {
    keys[k] = false;
    b.classList.remove('on');
  };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
  b.addEventListener('lostpointercapture', up);
}
function bindStick(id, knobId, key) {
  let el = $(id),
    knob = $(knobId),
    pointer = null;
  function move(e) {
    let r = el.getBoundingClientRect(),
      rad = Math.min(r.width, r.height) * 0.34,
      dx = (e.clientX - r.left - r.width / 2) / rad,
      dz = (e.clientY - r.top - r.height / 2) / rad,
      d = Math.hypot(dx, dz);
    if (d > 1) {
      dx /= d;
      dz /= d;
    }
    let dead = 0.09;
    let m = Math.hypot(dx, dz);
    if (m < dead) {
      dx = 0;
      dz = 0;
    } else {
      let q = (m - dead) / (1 - dead);
      dx = (dx / m) * q;
      dz = (dz / m) * q;
    }
    touch[key].x = dx;
    touch[key].y = -dz;
    knob.style.transform = 'translate(' + dx * rad + 'px,' + dz * rad + 'px)';
  }
  el.addEventListener('pointerdown', (e) => {
    if (pointer !== null) return;
    e.preventDefault();
    pointer = e.pointerId;
    el.setPointerCapture(pointer);
    el.classList.add('held');
    if (key === 'move') takeControl();
    move(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === pointer) {
      e.preventDefault();
      move(e);
    }
  });
  let end = (e) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    touch[key].x = touch[key].y = 0;
    knob.style.transform = 'translate(0px,0px)';
    el.classList.remove('held');
  };
  for (let ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
}
bindStick('moveStick', 'moveKnob', 'move');
bindStick('lookStick', 'lookKnob', 'look');
for (let [id, k] of [
  ['accelerateBtn', 'gas'],
  ['brakeBtn', 'brake'],
]) {
  let el = $(id);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    takeControl();
    touch[k] = true;
    el.classList.add('held');
  });
  let end = () => {
    touch[k] = false;
    el.classList.remove('held');
  };
  for (let ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
}
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (drag) return;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId || !started || travel) return;
  lookYaw -= (e.clientX - drag.x) * 0.0045;
  lookPitch = clamp(lookPitch + (e.clientY - drag.y) * 0.003, -0.32, 0.8);
  lookFreeUntil = stageTime + 7;
  drag.x = e.clientX;
  drag.y = e.clientY;
});
for (let ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
  renderer.domElement.addEventListener(ev, (e) => {
    if (drag?.id === e.pointerId) drag = null;
  });
$('cameraBtn').onclick = cycleView;
$('hudToggle').onclick = () => setCleanHUD(true);
$('hudRestore').onclick = () => setCleanHUD(false);
$('sprintBtn').onclick = () => {
  if (!walking()) {
    recenter();
    return;
  }
  manualRun = !manualRun;
  updateControlHUD();
  note(manualRun ? 'Running' : 'Walking');
};
$('autoBtn').onclick = () => {
  if (started && !travel) setAutopilot(!autoPilot);
};
$('interactBtn').onclick = interact;
$('journalBtn').onclick = showJournal;
$('modalClose').onclick = closeModal;
$('menuBtn').onclick = () => {
  if (started && !travel) showMenu();
};
$('stopActivity').onclick = () => endActivity(false);
$('goalsStat').onclick = () => started && !busy() && showGoals();
$('clockStat').onclick = showTime;
$('photoBtn').onclick = openCamera;
$('albumBtn').onclick = showAlbum;
$('goalsBtn').onclick = showGoals;
$('jumpBtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  tow?.jump();
});
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
$('collapse').onclick = () => {
  $('side').classList.toggle('collapsed');
  $('collapse').textContent = $('side').classList.contains('collapsed') ? '+' : '−';
};
$('mapToggle').onclick = () => {
  $('minimap').classList.toggle('minimized');
  $('mapToggle').textContent = $('minimap').classList.contains('minimized') ? '+' : '−';
};
function layoutHUD() {
  let head = document.querySelector?.('.head');
  if (head && document.documentElement?.style) {
    document.documentElement.style.setProperty('--hud-top', Math.ceil(head.getBoundingClientRect().bottom + 10) + 'px');
  }
}
function mobileLayout() {
  layoutHUD();
  if (innerWidth <= 720 || (innerHeight <= 540 && innerWidth > innerHeight)) {
    $('side').classList.add('collapsed');
    $('collapse').textContent = '+';
  }
}
mobileLayout();
$('continueGame').hidden = !(
  saved &&
  saved.version === 1 &&
  Number.isInteger(saved.phase) &&
  saved.phase >= 0 &&
  saved.phase <= 9
);
$('newGame').onclick = () => {
  S = makeState();
  S.days = parseInt($('days').value);
  S.friends = Number($('friends').value);
  S.tow = $('tow').value;
  S.quality = $('quality').value;
  S.pace = $('pace').value;
  S.touchMode = $('touchMode').value;
  started = true;
  S.muted = !!saved?.muted;
  setMuted(S.muted);
  autoPilot = $('playMode').value === 'auto';
  autoActivityIndex = 0;
  const [p, hour] = $('startAt').value.split('@').map(Number);
  if (hour) S.minutes = hour * 60;
  carryDefaults(p);
  $('startOverlay').hidden = true;
  document.body.classList.remove('title');
  log('Vacation started. ' + S.days + ' days planned with ' + S.friends + ' companions.');
  initWorld(p);
  mobileLayout();
  updateControlHUD();
  save();
};
$('continueGame').onclick = () => {
  if (!saved) return;
  S = { ...makeState(), ...saved };
  S.items = S.items || {};
  S.done = S.done || {};
  S.journal = Array.isArray(S.journal) ? S.journal : [];
  selectedCove = S.selectedCove || 0;
  started = true;
  autoPilot = false;
  $('startOverlay').hidden = true;
  document.body.classList.remove('title');
  initWorld(S.phase, true);
  mobileLayout();
  updateControlHUD();
  setMuted(S.muted);
  note('Welcome back to your vacation.');
};
function gamepadMenu(g, edge) {
  let scope = !$('modal').hidden ? $('modal') : $('startOverlay');
  let nodes = Array.from(scope.querySelectorAll?.('button:not([hidden]):not([disabled]),select') || []).filter(
    (x) => x.getClientRects?.().length,
  );
  if (!nodes.length) return;
  let current = nodes.indexOf(document.activeElement);
  if (current >= 0) gamepadFocus = current;
  if (edge(13) || edge(15)) gamepadFocus = (gamepadFocus + 1) % nodes.length;
  if (edge(12) || edge(14)) gamepadFocus = (gamepadFocus - 1 + nodes.length) % nodes.length;
  let active = nodes[gamepadFocus % nodes.length];
  if (edge(12) || edge(13) || edge(14) || edge(15)) active.focus?.();
  if (edge(0)) {
    if (active.tagName === 'SELECT') {
      active.selectedIndex = (active.selectedIndex + 1) % active.options.length;
      active.dispatchEvent(new Event('change', { bubbles: true }));
      active.focus?.();
    } else active.click?.();
  }
}
function padInput(dt = 0.016) {
  let g = Array.from(navigator.getGamepads?.() || []).find(Boolean);
  if (!g) {
    if (lastPadId) {
      lastPadId = '';
      $('controllerStatus').classList.remove('connected');
      padPrev.clear();
    }
    return { x: 0, y: 0, run: false, lx: 0, ly: 0 };
  }
  if (g.id !== lastPadId) {
    lastPadId = g.id;
    $('controllerStatus').textContent = /dual|playstation|wireless controller/i.test(g.id)
      ? 'PlayStation controller connected'
      : 'Controller connected';
    $('controllerStatus').classList.add('connected');
    if (started) note('Gamepad connected. A / Cross interact · RB / R1 autopilot.');
  }
  const is = (n) => !!g.buttons[n]?.pressed,
    edge = (n) => is(n) && !padPrev.has(n);
  const stick = (n) => {
    let a = g.axes[n] || 0;
    return Math.abs(a) < 0.15 ? 0 : (Math.sign(a) * (Math.abs(a) - 0.15)) / 0.85;
  };
  let x = stick(0),
    y = -stick(1),
    lx = stick(2),
    ly = -stick(3),
    gas = g.buttons[7]?.value || 0,
    brake = g.buttons[6]?.value || 0;
  if (travel) {
    padPrev.clear();
    for (let n = 0; n < g.buttons.length; n++) if (is(n)) padPrev.add(n);
    return { x: 0, y: 0, run: false, lx: 0, ly: 0 };
  }
  if (!$('startOverlay').hidden || !$('modal').hidden) {
    gamepadMenu(g, edge);
    if ((edge(1) || edge(9)) && $('startOverlay').hidden) closeModal();
    x = y = lx = ly = 0;
  } else if (games.active) {
    if (edge(0)) games.press();
    if (!is(0) && padPrev.has(0)) games.release();
    if (edge(2)) games.alt();
    if (edge(1)) games.stop();
    x = y = lx = ly = 0;
  } else if (gazing.active) {
    if (edge(0)) gazing.press();
    if (edge(3)) gazing.scope();
    if (edge(2)) gazing.hint();
    if (edge(1)) gazing.exit();
    x += lx;
    y += ly;
    lx = ly = 0;
  } else if (camera.active) {
    if (edge(0) || edge(5)) camera.shoot();
    if (edge(1)) camera.exit();
  } else if (started) {
    if (edge(0)) interact();
    if (edge(1)) {
      if (activity) endActivity(false);
      else if (autoPilot) setAutopilot(false);
      else if (autoTarget) {
        autoTarget = null;
        note('Navigation canceled.');
      } else if (!walking()) leaveCraft();
    }
    if (edge(3)) cycleView();
    if (edge(4)) recenter();
    if (edge(5)) setAutopilot(!autoPilot);
    if (edge(8)) showJourney();
    if (edge(9)) showMenu();
    if (is(14)) x = -1;
    if (is(15)) x = 1;
    if (is(12)) y = 1;
    if (is(13)) y = -1;
    if (!walking() && (gas > 0.08 || brake > 0.08)) y = clamp(gas - brake, -1, 1);
    if (Math.abs(x) > 0.05 || Math.abs(y) > 0.05) takeControl();
  }
  padPrev.clear();
  for (let n = 0; n < g.buttons.length; n++) if (is(n)) padPrev.add(n);
  return { x, y, run: is(2) || is(10), lx, ly };
}
function walkLimits(x, z) {
  if (phase === 1) return [clamp(x, -13.8, 13.8), clamp(z, -11.8, 12.5)];
  if (phase === 4) return [clamp(x, -12, 12), clamp(z, -11.3, 12)];
  if (phase === 5 || phase === 9) return [clamp(x, -34, 34), clamp(z, -29, 32)];
  if (phase === 8) return [clamp(x, -52, 52), clamp(z, -74, 63)];
  return [clamp(x, -31, 31), clamp(z, -21, 26)];
}
function smoothAngle(a, b, t) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}
function movement(dt, input) {
  let a = actor();
  if (!a) return;
  let drive = !walking(),
    x = input.x + touch.move.x + (keys.d ? 1 : 0) - (keys.a ? 1 : 0),
    y = input.y + touch.move.y + (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
  if (touch.gas || touch.brake) y = (touch.gas ? 1 : 0) - (touch.brake ? 1 : 0);
  x = clamp(x, -1, 1);
  y = clamp(y, -1, 1);
  let run = manualRun || keys.shift || input.run,
    target = autoTarget;
  let lx = clamp((input.lx || 0) + touch.look.x, -1, 1),
    ly = clamp((input.ly || 0) + touch.look.y, -1, 1);
  if (Math.abs(lx) > 0.04 || Math.abs(ly) > 0.04) {
    lookYaw -= lx * dt * 2.0;
    lookPitch = clamp(lookPitch + ly * dt * 0.95, -0.32, 0.8);
    lookFreeUntil = stageTime + 6;
  }
  if (activity || games.active || timelapse) {
    speed = 0;
    return;
  }
  if (!drive) {
    let move = 0,
      dx = 0,
      dz = 0,
      wasSwim = mode === 'swim';
    const coll = (xx, zz) =>
      world.obstacles.some((o) => Math.abs(xx - o.x) < o.w / 2 + 0.28 && Math.abs(zz - o.z) < o.d / 2 + 0.28);
    if (target) {
      let tx = target.x - a.position.x,
        tz = target.z - a.position.z,
        dist = Math.hypot(tx, tz);
      if (dist < (target.radius || 2.5) * 0.82) {
        autoTarget = null;
        target.fn();
        return;
      }
      let rate = wasSwim ? 2.8 : 5.5;
      heading = smoothAngle(heading, Math.atan2(-tx, -tz), Math.min(1, dt * 10));
      if (stageTime > lookFreeUntil) lookYaw = smoothAngle(lookYaw, heading, Math.min(1, dt * 3.3));
      move = Math.min(dist, rate * dt);
      dx = (tx / dist) * move;
      dz = (tz / dist) * move;
      // Steer around shelf ends instead of passing through grocery racks.
      if (coll(a.position.x + dx, a.position.z + dz)) {
        let o = world.obstacles.find(
          (o) => Math.abs(a.position.x + dx - o.x) < o.w / 2 + 0.28 && Math.abs(a.position.z + dz - o.z) < o.d / 2 + 0.28,
        );
        if (o) {
          let side = target.x >= o.x ? 1 : -1,
            edge = o.x + side * (o.w / 2 + 0.6);
          if (Math.abs(a.position.x - edge) > 0.15) {
            dx = Math.sign(edge - a.position.x) * move;
            dz = 0;
          } else {
            dx = 0;
            dz = Math.sign(tz || 1) * move;
          }
        }
      }
    } else {
      let mag = Math.hypot(x, y);
      if (mag > 1) {
        x /= mag;
        y /= mag;
        mag = 1;
      }
      let rate = wasSwim ? 2.35 : run ? 6.8 : 3.8;
      rate *= mix(0.68, 1, S.energy / 100);
      let fx = -Math.sin(lookYaw),
        fz = -Math.cos(lookYaw),
        rx = Math.cos(lookYaw),
        rz = -Math.sin(lookYaw);
      dx = (fx * y + rx * x) * rate * dt;
      dz = (fz * y + rz * x) * rate * dt;
      move = Math.hypot(dx, dz);
      if (move > 0.0001) heading = smoothAngle(heading, Math.atan2(-dx, -dz), Math.min(1, dt * 12));
    }
    let nx = a.position.x + dx,
      nz = a.position.z + dz;
    if (!coll(nx, a.position.z) || target) a.position.x = nx;
    if (!coll(a.position.x, nz) || target) a.position.z = nz;
    let b = walkLimits(a.position.x, a.position.z);
    a.position.x = b[0];
    a.position.z = b[1];
    a.rotation.y = heading;
    if (phase === 8) {
      let onGround =
        campLand(a.position.x, a.position.z) || campDeck(a.position.x, a.position.z) || campDock(a.position.x, a.position.z);
      let next = onGround ? 'walk' : 'swim';
      if (mode !== next) {
        mode = next;
        updateControlHUD();
        updatePanel();
        if (!target) note(next === 'swim' ? 'Swimming · steer back to the beach to walk.' : 'Back on land.');
      }
      if (next === 'swim') {
        a.position.y = 0.1 + 0.045 * Math.sin(stageTime * 3);
        a.rotation.x = -1.15;
        gait(a, stageTime, move > 0.001 ? 0.8 : 0.2);
      } else {
        a.position.y = campSurface(a.position.x, a.position.z);
        a.rotation.x = 0;
        gait(a, stageTime, move > 0.001 ? (run ? 0.8 : 0.48) : 0);
      }
      // Open the cutaway only while actually aboard, preserving the exterior from shore.
      if (campBoat && campBoat.userData.roof && campBoat.userData.cabin) {
        let aboard = campDeck(a.position.x, a.position.z);
        if (aboard && !campBoat.userData.walkAboard) {
          campBoat.userData.walkAboard = true;
          campBoat.userData.roof.visible = false;
          campBoat.userData.cabin.visible = false;
        } else if (!aboard && campBoat.userData.walkAboard) {
          campBoat.userData.walkAboard = false;
          campBoat.userData.roof.visible = true;
          campBoat.userData.cabin.visible = true;
        }
      }
    } else gait(a, stageTime, move > 0.001 ? (run ? 0.8 : 0.48) : 0);
    speed = move / Math.max(dt, 0.001);
    if (carrying) {
      player.userData.arms?.forEach((arm) => (arm.rotation.x = -0.9));
      if (canReach(carrying.target) && autoPilot && !autoTarget) finishCarry();
    }
    if (speed > 0.1) {
      S.energy = clamp(S.energy - dt * (mode === 'swim' ? 0.14 : run ? 0.17 : 0.032), 0, 100);
      S.exhaustion = clamp(S.exhaustion + dt * (mode === 'swim' ? 0.085 : run ? 0.1 : 0.018), 0, 100);
    }
    return;
  }
  if (tow) {
    if (autoPilot) {
      // Weave through the course and hop the wake
      x = Math.sin(stageTime * 1.35) * 0.9;
      if (Math.random() < dt * 0.25) tow.jump();
      if (tow.laps > 1.05) return leaveCraft();
    }
    tow.update(dt, x);
    heading = tow.heading;
    speed = tow.speed;
    if (stageTime > lookFreeUntil) lookYaw = smoothAngle(lookYaw, heading, Math.min(1, dt * 3));
    S.energy = clamp(S.energy - dt * 0.12, 0, 100);
    return;
  }
  let bigBoat = mode === 'houseboat' || mode === 'houseboatReturn';
  let cap = mode === 'road' ? 35 : mode === 'launch' ? 5 : bigBoat ? 10 : mode === 'jet' ? 26 : mode === 'kayak' ? 6.5 : 18;
  let accel = mode === 'road' ? 13 : bigBoat ? 4 : 7;
  let turn = bigBoat ? 0.7 : mode === 'road' ? 0.9 : 1.65,
    prevX = a.position.x,
    prevZ = a.position.z;
  if (target) {
    let dx = target.x - a.position.x,
      dz = target.z - a.position.z,
      d = Math.hypot(dx, dz);
    if (d < (target.radius || 2.5) * 0.78) {
      speed = 0;
      autoTarget = null;
      target.fn();
      return;
    }
    let goal = Math.atan2(-dx, -dz);
    if (mode === 'launch') {
      let diff = Math.atan2(Math.sin(goal - heading), Math.cos(goal - heading));
      if (Math.abs(diff) > PI * 0.55) {
        goal += PI;
        y = -1;
      } else y = 1;
    } else y = 1;
    heading = smoothAngle(heading, goal, Math.min(1, dt * (bigBoat ? 1.2 : 2.5)));
    let lim = Math.min(cap, Math.max(2, d * 0.65));
    speed = mix(speed, y * lim, Math.min(1, dt * 2.1));
  } else {
    heading -= x * turn * dt * (0.4 + 0.6 * Math.min(1, Math.abs(speed) / 4));
    const goal = y >= 0 ? y * cap : y * (mode === 'launch' ? cap : cap * 0.28);
    speed = mix(speed, goal, Math.min(1, dt * (accel / cap + 0.45)));
  }
  if (stageTime > lookFreeUntil) lookYaw = smoothAngle(lookYaw, heading, Math.min(1, dt * 2.8));
  if (S.fuel <= 0 && mode !== 'launch') {
    speed = mix(speed, 0, dt * 2);
    if (tick % 150 === 0) {
      S.fuel = 25;
      note('A friend shared spare fuel.');
    }
  }
  let dx = -Math.sin(heading) * speed * dt,
    dz = -Math.cos(heading) * speed * dt;
  a.position.x += dx;
  a.position.z += dz;
  if (mode === 'road') {
    a.position.x = clamp(a.position.x, -8, 10);
    a.position.z = clamp(a.position.z, -665, 45);
    if (Math.abs(a.position.x) > 6.8) speed *= 0.92;
    roadDist = Math.max(roadDist, -a.position.z);
    S.fuel = clamp(S.fuel - Math.abs(speed) * dt * 0.008, 0, 100);
    if (roadDist > 620 && !has(returnMode ? 'returnFuel' : 'refuel') && tick % 300 === 0)
      note('You can stop for fuel at the service station or continue.');
  } else if (mode === 'launch') {
    a.position.x = clamp(a.position.x, -12, 15);
    a.position.z = clamp(a.position.z, -4, 32);
    if (a.position.z < 0 && !has('launchMine') && Math.abs(speed) < 1.5) {
      let h = hot.find((h) => h.id === 'launchMine');
      if (h && canReach(h)) h.fn();
    }
  } else {
    a.position.x = clamp(a.position.x, -57, 57);
    a.position.z = clamp(a.position.z, phase === 7 ? -225 : -318, phase === 7 ? 47 : 120);
    if (phase === 8 && campLand(a.position.x, a.position.z)) {
      a.position.x = prevX;
      a.position.z = prevZ;
      speed *= 0.45;
    }
    S.fuel = clamp(S.fuel - Math.abs(speed) * dt * 0.01, 0, 100);
    a.position.y = 0.055 * Math.sin(stageTime * 2 + a.position.z * 0.15);
    a.rotation.z = -x * Math.min(Math.abs(speed) / cap, 0.8) * 0.15;
    a.rotation.x = 0.018 * Math.sin(stageTime * 3);
  }
  a.rotation.y = heading;
  S.energy = clamp(S.energy - dt * (mode === 'kayak' ? 0.05 : 0.012), 0, 100);
  S.exhaustion = clamp(S.exhaustion + dt * 0.008, 0, 100);
  if (mode === 'jet' || mode === 'skiBoat') {
    const jet = mode === 'jet',
      seat = V(jet ? 0 : 0.68, jet ? -0.02 : 0.12, jet ? 0.35 : -0.05).applyEuler(a.rotation);
    player.position.copy(a.position).add(seat);
    player.rotation.copy(a.rotation);
    P.pose(player, {
      leg: [1.35, 1.35],
      knee: [1.35, 1.35],
      arm: [1.05, 1.05],
      elbow: [0.25, 0.25],
      spread: 0.05,
      lean: jet ? 0.25 : 0,
    });
  }
  if (mode === 'kayak') {
    const stroke = stageTime * 3.1,
      pull = Math.min(1, Math.abs(speed) / 3);
    a.userData.paddle.rotation.set(0, Math.cos(stroke) * 0.4 * pull, Math.sin(stroke) * 0.5 * pull);
    player.position
      .copy(a.position)
      .add(V(0, -0.52, 0))
      .addScaledVector(V(Math.sin(heading), 0, Math.cos(heading)), 0.15);
    player.rotation.set(0, heading, a.rotation.z);
    P.pose(player, {
      leg: [1.5, 1.5],
      knee: [0.1, 0.1],
      arm: [0.9 + 0.3 * Math.sin(stroke) * pull, 0.9 - 0.3 * Math.sin(stroke) * pull],
      elbow: [0.7, 0.7],
      spread: 0.25,
    });
  } else if (!bigBoat && CRAFT.has(mode) && Math.abs(speed) > 5) {
    // Bow spray grows with speed
    const back = V(Math.sin(heading), 0, Math.cos(heading)),
      side = V(back.z, 0, -back.x);
    for (const s of [-1, 1])
      emit(
        a.position
          .clone()
          .addScaledVector(side, s * 0.8)
          .addScaledVector(back, 0.4)
          .add(V(0, 0.15, 0)),
        side
          .clone()
          .multiplyScalar(s * (1.5 + Math.random() * speed * 0.13))
          .add(V(0, 0.8 + Math.random() * speed * 0.09, 0)),
        { life: 0.6, size: 0.12 + speed * 0.007, color: 0xe8f6f4, gravity: 6, alpha: 0.7 },
      );
  }
}
function updateCamera(dt, force = false) {
  let a = actor();
  if (!a) return;
  const drive = !walking(),
    dir = V(-Math.sin(lookYaw), 0, -Math.cos(lookYaw)),
    fwd = V(-Math.sin(heading), 0, -Math.cos(heading));
  if (gazing.active) return;
  let eye, look;
  let bigBoat = mode === 'houseboat' || mode === 'houseboatReturn';
  if (!started) {
    const drift = performance.now() * 0.00004;
    eye = V(-19 + Math.sin(drift) * 7, 4.6, 6);
    look = V(-40, 6.5, -30);
  } else if (games.active) {
    eye = V();
    look = V();
    games.camera(eye, look);
    if (innerHeight > innerWidth) eye.addScaledVector(look.clone().sub(eye).normalize(), -1.2);
  } else if (camera.active) {
    eye = a.position.clone().add(V(0, drive ? (bigBoat ? 4.8 : 1.7) : mode === 'swim' ? 0.66 : 1.66, 0));
    look = eye
      .clone()
      .add(
        V(
          -Math.sin(lookYaw) * Math.cos(lookPitch * 2.4),
          -Math.sin(lookPitch * 2.4),
          -Math.cos(lookYaw) * Math.cos(lookPitch * 2.4),
        ).multiplyScalar(12),
      );
  } else if (tow && view !== 2) {
    eye = tow.position
      .clone()
      .addScaledVector(dir, view === 1 ? -3.2 : -7.2)
      .add(V(view === 3 ? 4 : 0, view === 1 ? 1.9 : 2.9 + lookPitch * 3, 0));
    look = tow.position
      .clone()
      .lerp(a.position, 0.55)
      .add(V(0, 1, 0));
  } else if (view === 3) {
    let orbit = lookYaw + 0.5 + Math.sin(stageTime * 0.12) * 0.6,
      dist = bigBoat ? 21 : drive ? (mode === 'road' ? 14 : 11) : 7.3;
    let altitude = bigBoat ? 10 : drive ? 6.1 : 4.2;
    eye = a.position.clone().add(V(Math.sin(orbit) * dist, altitude + lookPitch * 3, Math.cos(orbit) * dist));
    look = a.position
      .clone()
      .addScaledVector(fwd, drive ? 3 : 1.2)
      .add(V(0, drive ? 1.7 : 1.2, 0));
  } else if (view === 2) {
    eye = a.position.clone().add(V(17, 18, 25));
    look = a.position.clone().add(V(0, 1, -6));
  } else if (view === 1) {
    if (drive) {
      eye = a.position
        .clone()
        .add(V(0, bigBoat ? 4.8 : 2.6, 0))
        .addScaledVector(fwd, bigBoat ? 1.8 : 1);
      look = eye
        .clone()
        .addScaledVector(dir, 14)
        .add(V(0, lookPitch * 5, 0));
    } else {
      eye = a.position.clone().add(V(0, mode === 'swim' ? 0.66 : 1.68, 0));
      look = eye
        .clone()
        .addScaledVector(dir, 12)
        .add(V(0, lookPitch * 5, 0));
    }
  } else {
    let dist = drive ? (bigBoat ? 17 : mode === 'road' || mode === 'launch' ? 12 : mode === 'kayak' ? 6 : 8) : 6.3;
    let height = drive
      ? bigBoat
        ? 8
        : mode === 'road' || mode === 'launch'
          ? 5.3
          : mode === 'kayak'
            ? 2.7
            : 4.1
      : mode === 'swim'
        ? 2.4
        : 3.3;
    eye = a.position
      .clone()
      .addScaledVector(dir, -dist)
      .add(V(0, height + lookPitch * 4, 0));
    look = a.position
      .clone()
      .addScaledVector(dir, drive ? 5 : 2.1)
      .add(V(0, drive ? 1.9 : 1.3, 0));
  }
  if (travel && !travel.switched) {
    let f = clamp(travel.elapsed / travel.duration, 0, 1);
    eye.addScaledVector(fwd, -f * 3);
    look.addScaledVector(fwd, f * 2);
  }
  if ((phase === 1 || phase === 4) && view !== 1 && view !== 2 && view !== 3) {
    eye.x = clamp(eye.x, phase === 1 ? -14.5 : -12.5, phase === 1 ? 14.5 : 12.5);
    eye.z = clamp(eye.z, phase === 1 ? -12.5 : -11.9, 12.5);
  }
  if (phase === 8 && walking() && view !== 1 && eye.z < -28) eye.y = Math.max(eye.y, trailHeight(eye.x, eye.z) + 1.8);
  if (!cameraReady || force || camera.active) {
    cam.position.copy(eye);
    camLook = look.clone();
    cameraReady = true;
  } else {
    let k = 1 - Math.exp(-Math.max(dt, 0) * 7);
    cam.position.lerp(eye, k);
    camLook.lerp(look, k);
  }
  cam.lookAt(camLook);
  // Keep the action clear of the activity panel
  if (games.active) {
    const wide = innerWidth > 900 || innerWidth > innerHeight;
    cam.setViewOffset(innerWidth, innerHeight, wide ? 190 : 0, wide ? 0 : innerHeight * 0.17, innerWidth, innerHeight);
  } else if (cam.view?.enabled) cam.clearViewOffset();
  const riding = CRAFT.has(mode);
  if (player)
    player.visible =
      started &&
      !camera.active &&
      (games.active || ((walking() || (riding && !TOWED.has(mode))) && view !== 1) || TOWED.has(mode));
  sky.position.copy(cam.position);
}
function lightWorld() {
  const minutes = started ? S.minutes : 19.1 * 60,
    a = games.active || !activeVehicle ? player : activeVehicle;
  light.update(renderer, minutes, stageTime, a ? a.position : V(), phase === 1 || phase === 4);
  P.updateNightLights(world.night);
}
const mapCtx = $('map').getContext('2d');
function renderMap() {
  let a = actor();
  if (!a) return;
  let m = mapCtx,
    w = 288,
    h = 220;
  m.fillStyle = '#284a4a';
  m.fillRect(0, 0, w, h);
  let scale = mode === 'road' ? 0.45 : phase === 7 ? 0.55 : phase === 8 ? (walking() ? 1.8 : 0.62) : 3.8;
  let ox = w / 2 - a.position.x * scale,
    oz = h / 2 - a.position.z * scale;
  const rect = (x, z, wi, de, col) => {
    m.fillStyle = col;
    m.fillRect(ox + (x - wi / 2) * scale, oz + (z - de / 2) * scale, wi * scale, de * scale);
  };
  if (mode === 'road') {
    rect(0, -310, 14, 750, '#87918a');
    rect(14, -220, 18, 35, '#d6aa75');
  } else if (phase === 7 || phase === 8 || phase === 5 || phase === 6 || phase === 9) {
    rect(0, -130, 120, 550, '#467c7d');
    if (phase === 7) for (let c of COVES) rect(c.x, c.z - 17, 33, 31, '#c4a077');
    if (phase === 8) {
      rect(0, -12, 70, 48, '#c9a67b');
      rect(0, -52, 56, 45, '#bb8f65');
      rect(-4, 19, 5.7, 15, '#e7e5d8');
    }
    if ([5, 6, 9].includes(phase)) rect(0, 17, 80, 36, '#bda079');
  } else rect(0, 0, 29, 27, '#aa9b80');
  m.strokeStyle = '#ffffff16';
  m.lineWidth = 1;
  for (let x = 0; x < w; x += 24) {
    m.beginPath();
    m.moveTo(x, 0);
    m.lineTo(x, h);
    m.stroke();
  }
  for (let y = 0; y < h; y += 24) {
    m.beginPath();
    m.moveTo(0, y);
    m.lineTo(w, y);
    m.stroke();
  }
  for (let p of hot) {
    if (!eligible(p)) continue;
    let x = ox + p.x * scale,
      y = oz + p.z * scale;
    if (x < 5 || x > w - 5 || y < 5 || y > h - 5) continue;
    m.fillStyle = typeof p.done === 'function' && p.done() ? '#92b5a4' : '#f1c790';
    m.beginPath();
    m.arc(x, y, 4.5, 0, PI * 2);
    m.fill();
  }
  if (autoTarget) {
    m.strokeStyle = '#f2d1a5';
    m.lineWidth = 2;
    m.setLineDash?.([5, 5]);
    m.beginPath();
    m.moveTo(w / 2, h / 2);
    m.lineTo(ox + autoTarget.x * scale, oz + autoTarget.z * scale);
    m.stroke();
    m.setLineDash?.([]);
  }
  m.save();
  m.translate(w / 2, h / 2);
  m.rotate(-lookYaw);
  m.fillStyle = '#fff';
  m.beginPath();
  m.moveTo(0, -11);
  m.lineTo(7, 8);
  m.lineTo(0, 4);
  m.lineTo(-7, 8);
  m.closePath();
  m.fill();
  m.restore();
  m.fillStyle = '#fff';
  m.font = 'bold 14px system-ui';
  m.fillText('N', w - 20, 18);
}
function updateLabels() {
  let a = actor();
  if (!a) return;
  const active = nearest(),
    placed = [],
    list = hot.map((h) => ({ h, d: Math.hypot(h.x - a.position.x, h.z - a.position.z) })).sort((p, q) => p.d - q.d);
  const show = started && !cleanHUD && !busy() && !travel && !tow;
  // Nearest labels win; ones further away shrink to an icon, and anything that would overlap is hidden
  for (const { h, d } of list) {
    let visible =
      show && eligible(h) && !(h.group === 'Set up camp' && h.done()) && d < (!walking() ? (mode === 'launch' ? 40 : 170) : 38);
    if (visible) {
      const p = V(h.x, h.y, h.z).project(cam);
      visible = Math.abs(p.z) <= 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.85;
      const x = (p.x * 0.5 + 0.5) * innerWidth,
        y = (-p.y * 0.5 + 0.5) * innerHeight,
        small = walking() && d > 11 && h !== active,
        w = small ? 17 : 16 + h.name.length * 3.7;
      if (visible && placed.some((q) => Math.abs(q.x - x) < q.w + w && Math.abs(q.y - y) < 32)) visible = false;
      if (visible) {
        placed.push({ x, y, w });
        h.el.style.left = x + 'px';
        h.el.style.top = y + 'px';
        h.el.classList.toggle('small', small);
        h.el.classList.toggle('near', h === active);
        h.el.classList.toggle('done', typeof h.done === 'function' && h.done());
      }
    }
    h.el.style.display = visible ? 'flex' : 'none';
  }
  let btn = $('interactBtn'),
    craft = CRAFT.has(mode);
  btn.hidden = !!tow || !started || !!travel || busy() || (!active && !craft && !carrying);
  btn.textContent = carrying
    ? canReach(carrying.target)
      ? 'Unload ' + carrying.label
      : 'Guide to ' + carrying.destination
    : active
      ? 'Interact · ' + active.name
      : craft
        ? 'Return to shore'
        : 'Interact';
  $('hint').textContent = !started
    ? ''
    : autoPilot
      ? 'Watching AI · move to take control'
      : autoTarget
        ? 'Heading to ' + autoTarget.name + ' · steer to cancel'
        : walking()
          ? 'Move · drag or right stick to look · E interact'
          : mode === 'launch'
            ? 'Reverse to back the trailer down the ramp'
            : tow
              ? 'A / D carve · space jump · hold a direction in the air to spin'
              : 'Throttle / reverse · steer · separate camera look';
  $('navGuide').hidden = !started || (busy() && !activity) || !!travel || (!autoTarget && !autoPilot && !carrying);
  let nav = autoTarget || carrying?.target;
  if (nav) {
    let distance = Math.hypot(nav.x - a.position.x, nav.z - a.position.z);
    $('navTitle').textContent = (autoPilot ? 'AI · ' : '') + nav.name;
    $('navDetail').textContent =
      Math.round(distance) + ' m away · ' + (walking() ? 'on foot' : mode === 'road' ? 'on the road' : 'navigating');
  } else if (autoPilot) {
    $('navTitle').textContent = activity
      ? 'AI · ' + activity.name
      : tow
        ? 'AI · ' + (mode === 'tubing' ? 'Tubing' : 'Water skiing')
        : 'AI is choosing what to do';
    $('navDetail').textContent = 'Move any direction to take control';
  }
  if (!routeLine) {
    let geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    routeLine = new T.Line(
      geo,
      new T.LineDashedMaterial({
        color: 0xf1d5a7,
        dashSize: 1.6,
        gapSize: 1.2,
        transparent: true,
        opacity: 0.72,
        depthTest: true,
      }),
    );
    world.root.add(routeLine);
    routeLine.frustumCulled = false;
  }
  routeLine.visible = !!nav && started && !travel;
  if (routeLine.visible) {
    let g = routeLine.geometry.attributes.position,
      y = a.position.y + 0.12,
      dy = phase === 8 && walking() ? campSurface(nav.x, nav.z) + 0.12 : 0.15;
    g.setXYZ(0, a.position.x, y, a.position.z);
    g.setXYZ(1, nav.x, dy, nav.z);
    g.needsUpdate = true;
    routeLine.computeLineDistances();
  }
}
function aiChoose(ids) {
  for (let id of ids) {
    let h = hot.find((x) => x.id === id);
    if (h && eligible(h) && !(typeof h.done === 'function' && h.done())) return h;
  }
  return null;
}
function updateAutopilot(dt) {
  if (!autoPilot || travel || !started) return;
  autoCooldown = Math.max(0, autoCooldown - dt);
  if (autoTarget || busy() || tow || autoCooldown > 0) return;
  if (carrying) {
    resumeCarry();
    return;
  }
  let h = null;
  switch (phase) {
    case 0:
      h = aiChoose(['plan', 'gear', 'store']);
      break;
    case 1:
      h = aiChoose([...ITEMS.map((_, i) => 'buy' + i), 'checkout']);
      break;
    case 2:
      h = aiChoose(['pack0', 'pack1', 'pack2', 'pack3', 'pack4', 'hitch', 'friend', 'depart']);
      break;
    case 3:
      h = aiChoose(['refuel', 'snacks', 'roadEnd']);
      break;
    case 4:
      h = aiChoose(['checkin', 'hotelbag', 'hotelsleep', 'breakfast', 'hotelExit']);
      break;
    case 5:
      h = aiChoose(['keys', 'load0', 'load1', 'load2', 'load3', 'load4', 'inspect', 'launchNext']);
      if (h?.id === 'inspect') h = hot.find((x) => x.id === 'launchNext');
      break;
    case 6:
      h = aiChoose(['launchMine', 'launchFriend', 'departure']);
      break;
    case 7:
      h = hot.find((x) => x.id === 'cove' + selectedCove) || hot.find((x) => x.id === 'cove1');
      break;
    case 8:
      if (mode === 'houseboatReturn') {
        h = hot.find((x) => x.id === 'marinaRoute');
        break;
      }
      if (CRAFT.has(mode)) {
        if (!autoCraftRoute)
          autoCraftRoute =
            mode === 'kayak'
              ? ['glassBay']
              : mode === 'jet'
                ? ['glassBay', 'echoWall', 'petroglyphs']
                : ['glassBay', 'hiddenArch'];
        let next = autoCraftRoute.shift();
        if (!next || S.energy < 20) {
          leaveCraft();
          autoCooldown = 1;
          return;
        }
        h = hot.find((x) => x.id === next);
        break;
      }
      h = aiChoose(['anchorLeft', 'anchorRight', 'taxi']);
      if (h) break;
      const minute = S.minutes % 1440;
      if (S.energy < 25 || minute > 1410 || minute < 300) {
        h = hot.find((x) => x.id === 'sleep');
        break;
      }
      // Daytime on the water, evenings by the fire, then the stars
      const plan =
        minute > 1230
          ? ['smores', 'guitar', 'stargaze', 'sleep']
          : [
              'cook',
              'jumpRock',
              'waterski',
              'fish',
              'jet',
              'sandcastle',
              'float',
              'overlook',
              'stones',
              'tubing',
              'skiBoat',
              'games',
              'kayak',
            ];
      const id = plan[autoActivityIndex++ % plan.length];
      h = hot.find((x) => x.id === id);
      break;
    case 9:
      h = has('returnDrive')
        ? aiChoose(['returnFuel', 'returnSnacks', 'roadEnd'])
        : aiChoose(['returnBoat', 'recover', 'unload', 'driveHome']);
      break;
  }
  if (h) {
    autoCooldown = 1.1;
    engage(h);
  } else {
    autoCooldown = 2;
    note('AI is waiting for another activity.');
  }
}
function animateActivity(dt) {
  if (!activity) return;
  const a = activity;
  a.elapsed += dt;
  if (activityProp && a.kind === 'float') {
    activityProp.position.y = 0.02 + Math.sin(stageTime * 2) * 0.04;
    player.position.y = 0.28 + Math.sin(stageTime * 2) * 0.04;
  }
  $('activityFill').style.width = Math.min(100, (a.elapsed / a.seconds) * 100) + '%';
  if (a.elapsed >= a.seconds) endActivity(true);
}
function animateCompanions(dt) {
  for (let c of companions) {
    if (phase === 8 && c.dest) {
      if (stageTime > c.next || c.g.position.distanceTo(c.dest) < 0.6) {
        let points = [
          [-11, -9],
          [-12, 0],
          [9, -7],
          [-4, 8],
          [5, -18],
          [18, 1],
          [-20, -6],
        ];
        let p = points[Math.floor(rand() * points.length)];
        c.dest.set(p[0] + (rand() - 0.5) * 2, 0.22, p[1] + (rand() - 0.5) * 2);
        c.next = stageTime + 8 + rand() * 12;
      }
      let dx = c.dest.x - c.g.position.x,
        dz = c.dest.z - c.g.position.z,
        d = Math.hypot(dx, dz);
      if (d > 0.5) {
        let step = Math.min(d, dt * 1.7);
        c.g.position.x += (dx / d) * step;
        c.g.position.z += (dz / d) * step;
        c.g.position.y = campSurface(c.g.position.x, c.g.position.z);
        c.g.rotation.y = smoothAngle(c.g.rotation.y, Math.atan2(-dx, -dz), Math.min(1, dt * 6));
        gait(c.g, stageTime + c.k, 0.32);
      } else gait(c.g, stageTime, 0);
    } else {
      let t = stageTime * 0.24 + c.k;
      let px = c.x + Math.sin(t) * c.range,
        pz = c.z + Math.cos(t * 0.8) * c.range;
      c.g.position.set(px, 0, pz);
      c.g.rotation.y = Math.atan2(-Math.cos(t), Math.sin(t * 0.8));
      gait(c.g, stageTime + c.k, c.range ? 0.26 : 0);
    }
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  const raw = Math.max(0, now - last);
  last = now;
  tick++;
  if (raw > 0 && raw < 150) frameEMA = mix(frameEMA, raw, 0.032);
  if (started && S.quality === 'auto' && tick % 180 === 0) {
    const old = adaptiveScale;
    if (frameEMA > 34) adaptiveScale = Math.max(0.68, adaptiveScale - 0.09);
    else if (frameEMA < 19) adaptiveScale = Math.min(1, adaptiveScale + 0.05);
    if (Math.abs(old - adaptiveScale) > 0.02) setQuality();
  }
  step(clamp(raw / 1000, 0, 0.05));
  updateReflection();
  renderer.render(scene, cam);
}
function step(dt) {
  const input = padInput(dt),
    playing = started && $('modal').hidden && $('startOverlay').hidden;
  if (travel || playing || !started) {
    stageTime += dt;
    for (const f of world.animated) f(stageTime, dt);
    updateParticles(dt);
  }
  if (travel) advanceTravel(dt);
  else if (playing) {
    if (timelapse) {
      const w = timelapse;
      w.t = Math.min(1, w.t + dt / w.length);
      S.minutes = mix(w.from, w.to, w.t * w.t * (3 - 2 * w.t));
      if (w.t >= 1) {
        timelapse = null;
        w.then?.();
        updatePanel();
        save();
      }
    }
    updateAutopilot(dt);
    if (gazing.active) {
      gazing.update(
        dt,
        input.x + touch.move.x + touch.look.x + (keys.d ? 1 : 0) - (keys.a ? 1 : 0),
        input.y + touch.move.y + touch.look.y + (keys.w ? 1 : 0) - (keys.s ? 1 : 0),
        autoPilot,
      );
      S.minutes += dt * 0.5;
    } else movement(dt, input);
    games.update(dt, autoPilot);
    if (camera.active) camera.update(dt);
    if (activity) animateActivity(dt);
    else if (!timelapse && !games.active) S.minutes += dt * (S.pace === 'slow' ? 0.09 : S.pace === 'realistic' ? 0.75 : 0.25);
    animateCompanions(dt);
    if (tick % 80 === 0) save();
  }
  updateCamera(dt);
  if (tick % 5 === 0 || timelapse) {
    lightWorld();
    refreshStats();
  }
  if (tick % 5 === 0) {
    updateLabels();
    renderMap();
    const motor =
      { jet: 74, skiBoat: 52, waterski: 52, tubing: 52, houseboat: 34, houseboatReturn: 34, road: 42, launch: 40 }[mode] || 0;
    ambience({
      water: !!waterMesh,
      night: world.night,
      speed: Math.abs(speed),
      motor: playing ? motor : 0,
      outdoors: phase !== 1 && phase !== 4,
    });
  }
  if (tick % 60 === 0) layoutHUD();
  dome.update(dt, started ? S.minutes : 19.1 * 60, cam, world.night, renderer.getPixelRatio());
  if (gazing.active) sky.position.copy(cam.position);
  if (activeVehicle && mode !== 'road' && mode !== 'launch') {
    waterU.wake.value.copy(activeVehicle.position);
    waterU.wakeDir.value.set(-Math.sin(heading), 0, -Math.cos(heading));
    waterU.wakePower.value = clamp(Math.abs(speed) / 7, 0, 1);
    waterU.wakeWidth.value = mode.startsWith('houseboat') ? 4.6 : mode === 'jet' || mode === 'kayak' ? 0.9 : 2.1;
  } else waterU.wakePower.value = 0;
}
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    save();
    keys = {};
    resetTouch();
  }
  suspend(document.hidden);
});
initWorld(8);
$('loading').hidden = true;
requestAnimationFrame(loop);
// Test hook: lets automated checks drive the simulation without waiting for real time
if (new URLSearchParams(location.search).has('debug'))
  window.powell = {
    app,
    games,
    gazing,
    camera,
    step,
    go,
    initWorld,
    waitUntil,
    keys,
    touch,
    setAutopilot,
    hot: () => hot,
    state: () => ({
      mode,
      phase,
      busy: busy(),
      speed,
      tow,
      target: autoTarget?.name,
      pos: actor()?.position.toArray(),
      cam: cam.position.toArray(),
    }),
  };
