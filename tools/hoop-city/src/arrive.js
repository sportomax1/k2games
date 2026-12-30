// Getting to work. Before the first shift of the day you come in, check in, get your
// gear and get ready, on foot through the building. Skippable, and worth a small bonus.
import { Actor, npcSpec } from './people.js';
import { castOf } from './cast.js';
import { World, place } from './world.js';
import { ROOMS } from './rooms.js';
import { roles } from './data.js';

// Each step: [where, button, line, pose, hold?, change?]
//   where: 'room:x,z' inside a room, 'x,z' by the court, 'hall:o,i' or 'bowl:o,i' on the ring.
//   change: put your work clothes on there.
const LOCKER = 'locker:3.2,-1.9';
const R = {
  intern: [
    'hall:16,12.5',
    ['hall:15,11', 'Collect your badge', 'Every door is open to you', 'serve', 0, 1],
    ['-1,8.9', 'Meet your supervisor', '“Try everything. Ask questions.”', 'highfive'],
  ],
  player: [
    'hall:16,8.8',
    [LOCKER, 'Hold to put your uniform on', 'Game face', 'serve', 1, 1],
    ['locker:-1.7,-0.2', 'Hold to tape your ankles', 'Taped and ready', 'crouchwork', 1],
    ['-8,-6.4', 'Hold to stretch', 'Loose', 'toetouch', 1],
  ],
  coach: [
    'hall:16,8.8',
    ['locker:0,-0.1', 'Give a word to the team', '“Defense first tonight”', 'talk'],
    ['-5.4,-7', 'Hold to lay out the play cards', 'Everything in order', 'desk', 1],
    ['-1.8,-7.2', 'Shake hands at the table', '“Good luck, coach”', 'highfive'],
  ],
  referee: [
    'hall:16,8.8',
    [LOCKER, 'Hold to put the stripes on', 'Whistle round your neck', 'serve', 1, 1],
    ['0.8,-7.2', 'Hold to check the game ball', 'Eight pounds of pressure', 'serve', 1],
    ['3.5,0', 'Meet the captains', '“Keep it clean, both of you”', 'highfive'],
  ],
  assistant: [
    'hall:16,8.8',
    [LOCKER, 'Hold to put your team shirt on', 'On the clock', 'serve', 1, 1],
    ['locker:-1.6,1.4', 'Hold to pack the medical bag', 'Ice, tape, towels', 'crouchwork', 1],
    ['-13.4,-7', 'Drop the bag at the bench', 'Bench is yours', 'crouchwork'],
  ],
  clock: [
    'hall:16,12.5',
    ['bowl:9.5,12', 'Say hi to the usher', '“Table is ready for you”', 'wave'],
    ['-1.6,-7.2', 'Hold to test the horn', 'Loud and clear', 'desk', 1, 1],
  ],
  stats: [
    'hall:16,12.5',
    ['bowl:9.5,12', 'Pick up the lineups', 'Fresh off the printer', 'serve'],
    ['1.8,-7.2', 'Hold to load the rosters', 'All ten starters in', 'desk', 1, 1],
  ],
  fan: [
    'hall:16.5,2.6',
    ['hall:15.3,4.1', 'Scan your ticket', '“Enjoy the game!”', 'ticket', 0, 1],
    ['hall:15,1.0', 'Get something to eat', 'One of everything', 'serve'],
    ['bowl:3.4,0', 'Find your section', 'What a view', 'handsup'],
  ],
  dj: [
    'hall:16,9.6',
    ['bowl:9.5,9', 'Hold to check the levels', 'Bass sounds right up here', 'phone', 1, 1],
    ['14.2,-6.6', 'Hold to plug in', 'Sound check done', 'desk', 1],
  ],
  mascot: [
    'hall:16,8.8',
    ['locker:3.2,-1.9', 'Hold to get into the suit', 'It is warm in here', 'crouchwork', 1, 1],
    ['0,3', 'Practice your entrance', 'The kids are pointing', 'dance1'],
  ],
  cheer: [
    'hall:16,8.8',
    [LOCKER, 'Hold to put your uniform on', 'Bows on straight', 'serve', 1, 1],
    ['-6,3', 'Hold to stretch', 'Ready to fly', 'toetouch', 1],
    ['0,3', 'Run the first eight', 'Together', 'vee'],
  ],
  band: [
    'hall:16,1.6',
    ['hall:15.2,0.5', 'Hold to unpack your instrument', 'Everything is there', 'crouchwork', 1, 1],
    ['bowl:1.6,0', 'Hold to tune up', 'In key', 'serve', 1],
  ],
  hype: [
    'hall:16,8.8',
    [LOCKER, 'Hold to put the crew shirt on', 'Bright enough', 'serve', 1, 1],
    ['8,8.8', 'Hold to load the cannon', 'Forty shirts, ready', 'crouchwork', 1],
  ],
  singer: [
    'hall:16,8.8',
    [LOCKER, 'Hold to warm up your voice', 'La, la, la', 'talk', 1, 1],
    ['-3,3', 'Hold for a mic check', 'One, two, one, two', 'mic', 1],
  ],
  broadcaster: [
    'hall:16,18.4',
    ['press:0,-0.4', 'Hold to go over your notes', 'You know every name', 'phone', 1, 1],
    ['press:3.6,-1.6', 'Hold for a mic check', 'Sounds good in the truck', 'mic', 1],
  ],
  replay: [
    'hall:16,18.4',
    ['press:0,-0.4', 'Hold to test the feeds', 'Eight angles, all live', 'phone', 1, 1],
    ['press:3.6,-1.6', 'Check in with the truck', '“We see you”', 'point'],
  ],
  photographer: [
    'hall:16,18.4',
    ['press:3.6,-1.6', 'Collect your vest', 'Baseline access', 'serve', 0, 1],
    ['14.8,4', 'Hold to test the light', 'Exposure is set', 'phone', 1],
  ],
  jumbotron: [
    'hall:16,18.4',
    ['press:0,-0.4', 'Pick up the run sheet', 'Every promo, to the second', 'serve', 0, 1],
    ['-14.6,-3', 'Hold to test the screen', 'Every pixel is on', 'phone', 1],
  ],
  concessions: [
    'hall:16.5,2.4',
    ['kitchen:-3,-4.9', 'Hold to wash your hands', 'Twenty seconds, both sides', 'desk', 1],
    ['kitchen:3,0.7', 'Tie on your apron', 'Looking sharp', 'serve', 0, 1],
    ['kitchen:-2.6,0.7', 'Hold to light the grill', 'It is getting hot', 'crouchwork', 1],
  ],
  parking: [
    'hall:16.5,21',
    ['lot:4,8', 'Put on your vest', 'Nobody will miss you now', 'serve', 0, 1],
    ['lot:-4,4', 'Hold to set the cones', 'Lanes are marked', 'crouchwork', 1],
    ['lot:0,-2', 'Test the wand', 'This way, please', 'traffic'],
  ],
  store: [
    'hall:16.5,5.4',
    ['store:7,2.4', 'Clock in', 'Name tag on', 'serve', 0, 1],
    ['store:4.6,2', 'Hold to count the drawer', 'Two hundred in small bills', 'desk', 1],
    ['store:-6,-4.3', 'Hold to straighten the tees', 'Neat piles', 'serve', 1],
  ],
  tickets: [
    'hall:16.5,8.4',
    ['gate:5.4,-0.2', 'Hold to open your window', 'Printer is loaded', 'desk', 1, 1],
    ['gate:0,-4', 'Look at the line', 'They are ready for you', 'wave'],
  ],
  security: [
    'hall:16.5,8.4',
    ['gate:-5,1.6', 'Collect your radio', '“Check, check”', 'phone', 0, 1],
    ['gate:0,-0.9', 'Hold to test the scanners', 'All lanes green', 'wand', 1],
  ],
  usher: [
    'hall:16,12.5',
    ['hall:15.2,11.2', 'Put on your jacket', 'Flashlight works', 'serve', 0, 1],
    ['bowl:11.8,12', 'Hold to wipe down the rail', 'Section is spotless', 'desk', 1],
    ['bowl:3.4,12', 'Learn the rows', 'A to M, left to right', 'point'],
  ],
  maintenance: [
    'hall:16.5,11.4',
    ['control:-4.1,0.4', 'Get your tool belt', 'Wrench, bulbs, tape', 'serve', 0, 1],
    ['control:2.6,-3.6', 'Read the work orders', 'It will be a long night', 'desk'],
  ],
  operations: [
    'hall:16.5,11.4',
    ['control:4.1,0.4', 'Take a radio', '“Control is open”', 'phone', 0, 1],
    ['control:-2.6,-3.6', 'Hold to bring the lights up', 'Good evening, arena', 'desk', 1],
  ],
  gm: [
    'hall:16.5,17.6',
    ['office:-1.5,-2.5', 'Hold to read the reports', 'Budget is tight', 'desk', 1],
    ['office:1.5,-2.5', 'Call the owner', '“Just win”', 'phone'],
  ],
  cfo: [
    'hall:16.5,17.6',
    ['office:-4.5,-2.5', 'Hold to check last night’s sales', 'Tickets were too expensive', 'desk', 1],
    ['office:4.5,-2.5', 'Greet the merch lead', '“Jerseys are flying”', 'highfive'],
  ],
  marketing: [
    'hall:16.5,17.6',
    ['office:1.5,-2.5', 'Pick up the sponsor list', 'Five names, one night', 'desk', 0, 1],
    ['hall:15.2,17.2', 'Hold to post the lineup', 'First likes are in', 'phone', 1],
  ],
};
export const hasArrival = r => !!R[r];

export class Arrive extends World {
  constructor(app, role) {
    super(app, 'pre');
    this.job1 = role;
  }
  get dur() {
    return 0;
  }
  // Coming to work: every door you need is open to you.
  staffOf() {
    return true;
  }
  setup() {
    const r = this.job1,
      [at, ...L] = R[r],
      S = this.spotOf(at),
      p = place(S.lv, S.o, S.i);
    this.title = 'Getting to work';
    this.goal = null;
    this.i = 0;
    this.ready = 0;
    this.kit = castOf(this.app, r).a;
    const o = this.kit.h.o,
      swap = L.some(q => q[5]);
    // Street clothes until you get changed. Same person underneath.
    const street =
      swap && r !== 'mascot'
        ? new Actor({
            ...o,
            uniform: undefined,
            outfit: 'casual',
            top: 0x5b6472,
            bottom: 0x2f4058,
            cap: null,
            headset: false,
            headband: null,
            cache: null,
          })
        : swap
          ? new Actor({ ...npcSpec(3), cache: null, top: 0x5b6472 })
          : null;
    this.out(street || this.kit, p);
    if (!street) this.kit = null;
    this.steps = [['here', 'Badge in', 'Good to see you', 'ticket'], ...L].map(([where, label, line, pose, hold, change], i) => {
      const w = where === 'here' ? { lv: 'hall', o: S.o - 1, i: S.i } : this.spotOf(where),
        q = w.rm
          ? { rm: w.rm, x: w.x, z: w.z }
          : w.o == null
            ? { lv: 'bowl', x: w.x, z: w.z, gy: 0 }
            : (({ x, z, y }) => ({ lv: w.lv, x, z, gy: y }))(place(w.lv, w.o, w.i)),
        go = () => this.did(i, line, change),
        s = this.spot({
          ...q,
          r: 1.35,
          y: 1.7,
          first: 0.5,
          label: () => (this.i === i ? label : null),
          tap: () => {
            this.act(pose, 1);
            go();
          },
          hold: () => (hold ? { t: 1.1, pose, done: go } : null),
        });
      return { s, label, rm: w.rm };
    });
    this.app.ui.big?.(roles[r].name, 'Time to get ready for work', 1600);
  }
  spotOf(t) {
    const [a, b] = t.includes(':') ? t.split(':') : ['floor', t],
      [x, z] = b.split(',').map(Number);
    return a === 'floor' ? { x, z } : a === 'hall' || a === 'bowl' ? { lv: a, o: x, i: z } : { rm: a, x, z };
  }
  did(i, line, change) {
    if (this.i !== i) return;
    this.i++;
    this.au.ok();
    this.ui.toast(line, 'good');
    if (change) this.dress();
    if (this.i < this.steps.length) return;
    this.ready = this.t < 100 ? 5 : 3;
    this.after(0.9, () => (this.fin = true));
  }
  dress() {
    const k = this.kit,
      a = this.me;
    if (!k) return;
    this.kit = null;
    k.at(this.x, this.z, a.root.rotation.y, this.o.y);
    a.dispose();
    this.me = k;
    this.regroup();
  }
  want() {
    const s = this.steps[this.i];
    if (!s) return null;
    if (this.v) return s.rm === this.room ? s.s : this.spots.find(q => q.rm === this.room && q.label?.() === 'Leave the room');
    if (!s.rm) return s.s;
    // Doors: the nearest way in.
    const d = q => (q.lv === this.p.lv ? 0 : 20) + Math.hypot(q.x - this.x, q.z - this.z);
    return this.spots.filter(q => q.to === s.rm).sort((a, b) => d(a) - d(b))[0];
  }
  tick() {
    const s = this.steps[this.i];
    if (this.guards) return this.task('Security is after you');
    this.task(
      !s
        ? 'Ready to go'
        : s.rm && s.rm !== this.room
          ? `Go to ${ROOMS[s.rm].name}`
          : this.v && !s.rm
            ? 'Head back out'
            : s.label.replace(/^Hold to (.)/, (_, c) => c.toUpperCase()).replace(/^Hold for a (.)/, (_, c) => c.toUpperCase()),
      s ? `Getting ready: ${this.i + 1} of ${this.steps.length}` : '',
    );
  }
  second() {
    return super.second() || 'Skip to work';
  }
  second2() {
    if (this.sat) return super.second2();
    this.fin = true;
  }
  close() {
    this.kit?.dispose();
    this.app.poseClear();
  }
  status() {
    return `${this.i} of ${this.steps.length} ready`;
  }
  result() {
    return null;
  }
}
