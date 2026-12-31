// Jobs that take you all over the building. Calls come in from both concourses, both decks
// and the floor; you walk there and do something with your hands when you arrive.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, coachSpec, npcSpec } from './people.js';
import { castOf } from './cast.js';
import { M, rbox, add, cyl } from './venues.js';
import { World, Body, place } from './world.js';
import { ringOf, SECTIONS, BANKS } from './ring.js';
import { shuffle, pickOne } from './shift.js';
import { snack } from './rooms.js';
import { Mini } from './mini.js';
import { rest } from './crew.js';

const UP = 28.2;
const wr = d => ((d + SECTIONS * 1.5) % SECTIONS) - SECTIONS / 2;
const aisles = [...Array(SECTIONS).keys()].filter(q => !BANKS.includes(q));
const where = p => ({ hall: 'Lower concourse', bowl: 'Down in the bowl', up: p.o > 23 ? 'Upper concourse' : 'Upper deck' })[p.lv];

// A call: { icon, name, at: [lv, o, i], who, prop(g), label, sub?, life?,
//   and one of: taps, hold: { t, at, w, pose }, game: a Mini, lead: [lv, o, i], run,
//   yes, no }
export class Calls extends World {
  start(actor, p, title, goal) {
    if (!this.live) this.app.poseIdle();
    this.title = title;
    this.goal = goal;
    this.target = Math.max(4, Math.round(this.dur / 15));
    this.timed = 1;
    this.out(actor, p);
    this.f = [];
    this.gone1 = [];
    this.fT = 0.2;
    this.no = Math.floor(Math.random() * this.kinds.length);
  }
  // An aisle a little way round from here.
  by(n = 1) {
    const u = ringOf(this.x, this.z).u * SECTIONS;
    return shuffle(aisles).sort((p, q) => Math.abs(wr(p - u)) - Math.abs(wr(q - u)))[Math.min(aisles.length - 1, n)];
  }
  call1() {
    const k = this.kinds[this.no++ % this.kinds.length],
      c = this.make(k, this.no);
    if (!c) return;
    const [lv, o, i] = c.at,
      p = place(lv, o, i),
      n = { ...c, k, p: { ...p, o }, t: 1, n: 0, who: [], g: new T.Group() };
    if (this.f.some(q => q.p.lv === lv && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 3.5)) return;
    n.g.position.set(p.x, p.y, p.z);
    n.g.lookAt(p.x * 2, p.y, p.z * 2);
    this.m.group.add(n.g);
    c.prop?.(n.g);
    const mk = q => (q instanceof Actor ? q : typeof q === 'number' ? npc(q) : new Actor({ cache: null, ...npcSpec(q.id || 4), ...q }));
    if (c.lead || c.run) n.body = new Body(this, mk(c.who[0]), p, 0);
    else
      (c.who || []).forEach((q, j, L) => {
        const a = mk(q.o || q);
        a.at((j - (L.length - 1) / 2) * 0.85, q.z ?? 1.15, Math.PI);
        if (q.x != null) a.at(q.x, q.z ?? 1.15, q.yaw ?? Math.PI);
        if (q.kid) a.root.scale.multiplyScalar(0.62);
        if (q.play) a.play(q.play, {}, true);
        n.g.add(a.root);
        n.who.push(a);
      });
    if (c.lead) n.to = place(...c.lead);
    const B = n.body;
    n.s = this.spot({
      lv,
      x: () => (n.led ? n.to.x : B ? B.p.x : p.x),
      z: () => (n.led ? n.to.z : B ? B.p.z : p.z),
      gy: p.y,
      r: 1.45,
      y: c.y || 1.9,
      first: 0.3,
      label: () => (n.led || n.over || this.mini || (n.need && !n.need()) || c.run ? null : typeof c.label === 'function' ? c.label() : c.label),
      tap: () => {
        if (c.lead) {
          n.led = 1;
          n.s.lv = n.to.lv;
          n.s.gy = n.to.y;
          B.a.play('wave');
          this.act('point', 0.7);
          this.ui.toast(c.sub || 'Lead the way');
          return this.pins();
        }
        if (c.game) return this.play(n);
        this.act(c.pose || 'serve', 0.45);
        this.au.tone(520 + n.n * 90, 0.07, { v: 0.1 });
        n.who[n.n]?.play(c.each || 'jumpjoy');
        c.tapped?.(n);
        if (++n.n >= (c.taps || 1)) this.done(n);
      },
      hold: () =>
        c.hold
          ? {
              green: 1,
              t: 1.4,
              at: 0.8,
              w: 0.11,
              pose: 'serve',
              ...c.hold,
              done: (q, ok) => {
                c.hold.done?.(q, ok, n);
                ok ? this.done(n) : this.slip(n);
              },
            }
          : null,
    });
    this.f.push(n);
    this.pins();
  }
  play(n) {
    const g = typeof n.game === 'function' ? n.game(n) : n.game;
    this.frozen = 1;
    this.vx = this.vz = 0;
    this.goal2 = null;
    this.me.yaw = Math.atan2(n.p.x - this.x, n.p.z - this.z);
    this.mini = new Mini(this, g, ok => {
      this.mini = null;
      this.frozen = 0;
      if (g.k === 'find') this.app.orbit.x = this.app.orbit.y = 0;
      ok ? this.done(n) : this.slip(n);
    });
  }
  // One more try, then they give up on you.
  slip(n) {
    if (!this.f.includes(n)) return;
    if (++n.slips > 1 || n.once) {
      this.miss(n.no || 'That did not work');
      return this.drop(n);
    }
    this.streak = 0;
    this.au.bad();
    this.ui.toast(`${n.no || 'Not quite'}. One more try`, 'bad');
  }
  done(n) {
    if (!this.f.includes(n)) return;
    // Right the first time, in good time, and people remember your name.
    const neat = !n.slips && n.t > 0.6;
    this.neat = neat ? (this.neat || 0) + 1 : 0;
    if (this.neat && this.neat % 3 === 0) {
      this.pts += 12;
      this.ui.big('Three in a row, first try', 'Word gets around', 1200);
    }
    this.hit(n.yes || 'Sorted', 10 + Math.round(n.t * 9));
    n.won?.(n);
    n.who.forEach(a => a.play('jumpjoy'));
    this.m.arena.cheer?.(0.45, 1);
    this.drop(n, 1.6);
  }
  drop(n, wait = 0) {
    this.f = this.f.filter(q => q !== n);
    n.over = 1;
    this.unspot(n.s);
    if (this.next === n) this.next = null;
    this.gone1.push(n);
    const off = () => {
      this.gone1 = this.gone1.filter(q => q !== n);
      this.scrap(n);
    };
    wait ? this.after(wait, off) : off();
    this.pins();
  }
  scrap(n) {
    n.who.forEach(a => a.dispose());
    n.body?.end();
    n.g.removeFromParent();
    n.who = [];
    n.body = null;
  }
  pins() {
    this.ui.pinSet(
      this.v
        ? []
        : this.f
            .filter(n => (n.led ? n.to.lv : (n.body?.p || n.p).lv) === this.p.lv || n === this.next)
            .map(n => {
              n.tag = this.tag(h('span', {}, `${n.icon} ${n.name}`), n.badge ? h('small', {}, n.badge) : null);
              const b = n.body;
              return { pos: () => new T.Vector3(b ? b.p.x : n.p.x, (b ? b.p.y : n.p.y) + 2.3, b ? b.p.z : n.p.z), node: n.tag.node };
            }),
    );
  }
  entered() {
    this.pins();
  }
  want() {
    return this.mini ? null : this.v ? this.toward('hall') : this.next?.s;
  }
  controls() {
    return this.mini ? this.mini.controls() : super.controls();
  }
  down(s) {
    if (this.mini) return this.mini.down(s);
    super.down(s);
  }
  tick(dt) {
    this.mini?.tick(dt);
    if ((this.fT -= dt) < 0 && this.f.length < 3) {
      this.call1();
      this.fT = this.f.length < 2 ? 0.4 : 9 / this.rush;
    }
    for (const n of [...this.f]) {
      n.slips ??= 0;
      n.who.forEach(a => a.update(dt));
      if (!(this.mini && this.next === n)) n.t -= (dt / (n.life || (n.lead ? 80 : 62))) * this.rush * (n.led ? 0.6 : 1);
      this.gauge(n.tag?.bar, n.t);
      const B = n.body;
      if (B && n.run) this.runner(n, dt);
      else if (B && n.led) {
        const p = B.p,
          far = p.lv !== this.p.lv || Math.hypot(p.x - this.x, p.z - this.z) > 1.5;
        B.go(far && !this.v ? this.p : p, 5, dt, 0.4);
        if (p.lv === n.to.lv && Math.hypot(p.x - n.to.x, p.z - n.to.z) < 2.3) this.done(n);
      } else B?.go(B.p, 1, dt);
      if (n.t < 0 && this.f.includes(n)) {
        this.miss(n.late || 'Too late for that one');
        this.drop(n);
      }
    }
    for (const n of this.gone1) {
      n.who.forEach(a => a.update(dt));
      n.body?.go(n.body.p, 1, dt);
    }
    const cost = n =>
        (n.led ? -9 : n.run && n.seen ? -5 : 0) +
        (n.p.lv === this.p.lv ? 0 : 0.3) +
        Math.hypot(n.p.x - this.x, n.p.z - this.z) / 60 +
        n.t * 0.5 -
        (n === this.next ? 0.3 : 0),
      best = this.f.sort((a, b) => cost(a) - cost(b))[0];
    if (best !== this.next || this.lvl !== this.p.lv + !!this.v) {
      this.next = best;
      this.lvl = this.p.lv + !!this.v;
      this.pins();
    }
    this.more?.(dt);
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    const n = this.next;
    this.task(
      this.v ? 'Head back out' : n ? (n.led ? n.sub || 'Lead the way' : n.name) : 'All quiet',
      n && !this.v ? where(n.led ? { ...n.to, o: n.lead[1] } : n.body ? { ...n.body.p, o: ringOf(n.body.p.x, n.body.p.z).o } : n.p) : '',
    );
  }
  // Somebody who does not want to be caught. Faster than a walk, slower than a sprint.
  runner(n, dt) {
    const B = n.body,
      c = ringOf(B.p.x, B.p.z),
      d = B.p.lv === this.p.lv ? Math.hypot(B.p.x - this.x, B.p.z - this.z) : 99;
    if (d < 11 && !n.seen) {
      n.seen = 1;
      this.ui.toast('There! After them', 'bad');
    }
    const me = ringOf(this.x, this.z).u;
    n.dir ??= wr((c.u - me) * SECTIONS) > 0 ? 1 : -1;
    n.ranT = (n.ranT || 0) + (n.seen ? dt : 0);
    if (n.seen)
      B.go(
        place(n.p.lv, n.p.o + Math.sin(this.t * 1.7) * 1.3, c.u * SECTIONS + n.dir * 0.9),
        n.slow > 0 ? 1.6 : Math.max(3.6, 5.6 - n.ranT * 0.1),
        dt,
      );
    else B.go(B.p, 1, dt);
    // Close enough and they feel it: a stumble you can use.
    if (d < 3 && !n.trip && n.ranT > 2.5) {
      n.trip = 1;
      n.slow = 1.1;
      this.ui.toast('They stumble. Now!', 'good');
      this.au.tone(180, 0.2, { v: 0.12 });
    }
    n.slow = (n.slow || 0) - dt;
    if (d < 1.15 && !this.v) {
      this.act('point', 0.8);
      B.a.play('handsup');
      this.done(n);
    }
  }
  home() {}
  close() {
    this.mini?.close();
    [...this.f, ...this.gone1].forEach(n => this.scrap(n));
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.good} done`;
  }
  result() {
    return { grade: this.grade(), lines: [['Done', this.good], ['Missed', this.bad], ['Best streak', this.best], ...(this.extra1?.() || [])] };
  }
}

// ================= SECURITY =========================================================
const AREAS = ['PRESS', 'OFFICE', 'KITCHEN', 'LOCKER ROOM'];
export class Beat extends Calls {
  setup() {
    this.start(
      castOf(this.app, 'security').a,
      place('hall', 17, 8.4),
      'Walk the beat',
      'The whole building is your post. Check badges, find people, keep it calm.',
    );
  }
  get kinds() {
    return ['badge', 'lost', 'calm', 'runner', 'bag', 'badge', 'look'];
  }
  make(k, no) {
    if (k === 'badge') {
      const door = pickOne([
          ['OFFICE', 17.15],
          ['PRESS', 19.6],
          ['KITCHEN', 14.1],
          ['LOCKER ROOM', 8.6],
        ]),
        good = Math.random() < 0.5,
        old = !good && Math.random() < 0.4,
        area = good || old ? door[0] : pickOne(AREAS.filter(a => a !== door[0]));
      return {
        icon: '🪪',
        name: 'Check a badge',
        at: ['hall', 16.2, door[1]],
        who: [40 + no],
        label: 'Ask for the badge',
        once: 1,
        game: {
          k: 'pick',
          title: 'Do they belong here?',
          card: [
            ['This door', door[0]],
            ['Badge says', area],
            ['Valid', old ? 'LAST SEASON' : 'TONIGHT'],
          ],
          opts: ['Let them in', 'Turn them away'],
          ans: good ? 0 : 1,
        },
        yes: good ? 'Badge is good. In they go' : '“Employees only, sorry.” Good catch',
        no: good ? 'That badge was fine' : 'That badge was no good',
      };
    }
    if (k === 'lost' || k === 'look') {
      const up = no % 2,
        i = this.by(2) + 0.4,
        lv = up ? 'up' : 'hall',
        s = pickOne([-1, 1]) * (0.9 + Math.random() * 0.4),
        q = place(lv, up ? UP + 1 : 19.5, i + s),
        lost = k === 'lost';
      return {
        icon: lost ? '🧒' : '👀',
        name: lost ? 'Lost child' : 'Somebody without a ticket',
        at: [lv, up ? UP : 17.6, i],
        who: [lost ? { o: 61 + no, kid: 1, play: 'wave' } : 70 + no],
        label: lost ? 'Look for their parent' : 'Ask where they went',
        prop: g => {
          const a = new Actor({ ...npcSpec(9 + (no % 5)), cache: null, top: lost ? 0xff2f2f : 0xffe14d, cap: lost ? 0xff2f2f : 0xffe14d });
          a.at(q.x, q.z, Math.atan2(-q.x, -q.z), q.y);
          a.play(lost ? 'wave' : 'phone', {}, true);
          this.m.group.add(a.root);
          this.far1 = a;
          g.userData.far = a;
        },
        game: () => ({
          k: 'find',
          title: lost ? 'Look around: a parent in red' : 'Look around: yellow cap',
          target: () => new T.Vector3(q.x, q.y, q.z),
        }),
        yes: lost ? 'Back together' : 'Spotted. Radio sent',
        no: 'You lost sight of them',
      };
    }
    if (k === 'calm')
      return {
        icon: '🗣️',
        name: 'Argument over a seat',
        at: no % 2 ? ['up', 16.4, this.by(2)] : ['bowl', 5.2, this.by(2)],
        who: [
          { o: 80 + no, x: -0.5, z: 0.8, yaw: Math.PI / 2, play: 'yell' },
          { o: 90 + no, x: 0.5, z: 0.8, yaw: -Math.PI / 2, play: 'yell' },
        ],
        label: 'Step in',
        game: {
          k: 'seq',
          title: 'Keep it calm, one step at a time',
          moves: ['Listen', 'Step between', 'Check tickets', 'Point them back'],
          poses: ['fold', 'armsout', 'phone', 'point'],
        },
        yes: 'Handshake. Everybody sits down',
        no: 'You made it worse',
      };
    if (k === 'runner')
      return {
        icon: '🏃',
        name: 'Runner: catch them',
        at: no % 2 ? ['hall', 18, this.by(4) + 0.4] : ['up', UP, this.by(4) + 0.4],
        who: [{ id: 6, top: 0xff7a1f, bottom: 0x20242c }],
        run: 1,
        life: 55,
        yes: 'Got them. Good legs',
        late: 'They got away',
      };
    return {
      icon: '🎒',
      name: 'Bag left behind',
      at: no % 2 ? ['up', UP, this.by(1) + 0.4] : ['hall', 19, this.by(1) + 0.4],
      y: 0.8,
      prop: g => add(g, rbox(0.42, 0.5, 0.26, 0.1), M(0x2f5a8a, 0.9), 0, 0.26, 0.4),
      label: 'Scan it',
      game: { k: 'aim', title: 'Keep the scanner on the bag, slowly', icon: '📟', hold: 1.8, pose: 'wand' },
      yes: 'Just homework. Off to lost and found',
      no: 'The reading was not clear',
    };
  }
  scrap(n) {
    n.g.userData.far?.dispose();
    n.g.userData.far = null;
    super.scrap(n);
  }
  more(dt) {
    for (const n of [...this.f, ...this.gone1]) n.g.userData.far?.update(dt);
  }
}

// ================= USHER ============================================================
export class AisleRun extends Calls {
  setup() {
    this.start(
      castOf(this.app, 'usher').a,
      place('hall', 17, 12.3),
      'Every aisle',
      'Seat people on both levels, clear the steps, find what they lost.',
    );
    this.lit = 0;
  }
  get kinds() {
    return ['seat', 'steps', 'phone', 'seat', 'chair', 'tray'];
  }
  make(k, no) {
    const a = this.by(2);
    if (k === 'seat') {
      const up = no % 2,
        to = aisles[(aisles.indexOf(this.by(0)) + 1 + (no % 2)) % aisles.length],
        sec = (up ? 301 : 101) + to;
      return {
        icon: '🎟️',
        name: `Seat them: section ${sec}`,
        badge: up ? 'Upper deck' : 'Lower bowl',
        at: ['hall', 18.4, a + 0.4],
        who: [{ id: 3 + (no % 6) }],
        label: 'Read their ticket',
        lead: up ? ['up', 15.2, to] : ['bowl', 7.6, to],
        sub: `Walk them to section ${sec}`,
        yes: 'Perfect seats. Enjoy the game',
        late: 'They went looking on their own',
      };
    }
    if (k === 'steps')
      return {
        icon: '🚧',
        name: 'People sitting on the steps',
        at: no % 2 ? ['up', 17, a] : ['bowl', 6, a],
        who: [
          { o: 20 + no, x: -0.35, z: 0.5, play: 'phone' },
          { o: 24 + no, x: 0.35, z: 0.9, play: 'phone' },
        ],
        label: 'Wave them along',
        game: { k: 'mash', title: 'Wave them along', label: 'Wave', pose: 'traffic', n: 12 },
        yes: 'Aisle is clear',
        no: 'Nobody moved',
      };
    if (k === 'phone')
      return {
        icon: '🔦',
        name: 'Phone lost under a seat',
        at: no % 2 ? ['bowl', 4.3, a] : ['up', 18.6, a],
        who: [30 + no],
        label: 'Shine a light',
        game: { k: 'aim', title: 'Sweep the light until it glints', icon: '🔦', hold: 1.2, pose: 'wand' },
        yes: 'Found it. Barely a scratch',
        no: 'Nothing there',
      };
    if (k === 'chair')
      return {
        icon: '♿',
        name: 'Help with a wheelchair',
        at: ['hall', 17.5, a + 0.4],
        who: [{ o: 50 + no, x: -0.7, z: 0.7 }],
        prop: g => {
          for (const x of [-0.3, 0.3]) add(g, new T.TorusGeometry(0.3, 0.025, 12, 40), M(0x20242c, 0.4), x, 0.32, 0.7, 0, Math.PI / 2);
          add(g, rbox(0.52, 0.06, 0.5, 0.02), M(0x2f5a8a, 0.8), 0, 0.5, 0.7);
          add(g, rbox(0.52, 0.5, 0.06, 0.02), M(0x2f5a8a, 0.8), 0, 0.8, 0.95);
        },
        label: 'Take the handles',
        game: { k: 'steer', title: 'Keep it straight down the ramp' },
        yes: 'Smooth ride',
        no: 'You clipped the wall',
      };
    return {
      icon: '🥤',
      name: 'Hands full of drinks',
      at: ['up', UP, a + 0.4],
      who: [44 + no],
      prop: g => {
        const t = snack('soda');
        t.position.set(0.6, 0.9, 0.7);
        g.add(t);
      },
      label: 'Carry the tray for them',
      game: { k: 'steer', title: 'Do not spill a drop', hold: 3.4 },
      yes: 'Not a drop spilled',
      no: 'All over your shoes',
    };
  }
}

// ================= CONCESSIONS, OUT IN THE STANDS ===================================
const MENU = [
  ['🌭', 'Hot dog', 'hotdog'],
  ['🥤', 'Soda', 'soda'],
  ['🍿', 'Popcorn', 'popcorn'],
  ['🥜', 'Peanuts', 'popcorn'],
];
export class Vendor extends Calls {
  // How the autopilot plays this one.
  pilot(P) {
    const n = this.next;
    if (!this.mini && !this.work && !this.v && n && this.tray !== n.food && this.stock[n.food] && P.ready(0.5)) this.ready1();
    return false;
  }
  setup() {
    this.start(
      castOf(this.app, 'vendor').a,
      place('hall', 18, 1),
      this.live ? 'Work the stands' : 'Concourse rounds',
      `Hands are up all over the ${this.live ? 'seats' : 'concourses'}. Carry what they want, and refill at any food stand.`,
    );
    this.tray = 0;
    this.stock = [3, 3, 3, 3];
    this.cash = 0;
    for (const [lv, o, i] of [
      ['hall', 17.3, 1.15],
      ['hall', 17.3, 13.15],
      ['up', 29.8, 1.5],
      ['up', 29.8, 13.5],
    ])
      this.put(lv, o, i, lv === 'hall' ? -1.2 : 0, {
        r: 1.9,
        y: 1.9,
        first: 0.5,
        refill: 1,
        label: () => (this.stock.some(q => q < 3) ? 'Refill the tray' : null),
        tap: () => {
          this.stock = [3, 3, 3, 3];
          this.act('serve', 0.8);
          this.au.ok();
          this.ui.toast('Tray is full', 'good');
        },
      });
    // A second vendor on the other side takes what you are not heading for.
    this.pal = new Body(
      this,
      new Actor({ ...npcSpec(3), cache: 'vendor2', outfit: 'casual', top: 0xf4c451, bottom: 0x1c2027, cap: this.m.arena.color }),
      place('hall', 17, 9),
    );
    this.palT = snack('popcorn');
    this.m.group.add(this.palT);
    this.hold1();
  }
  palTick(dt) {
    const B = this.pal;
    if (B.job && !this.f.includes(B.job)) B.job = null;
    if (!B.job && (this.palW = (this.palW || 6) - dt) < 0) {
      B.job = this.f.filter(n => n !== this.next && n.t < 0.75)[0];
      B.k = 0;
      this.palW = 3;
    }
    if (!B.job) B.go(B.p, 1, dt);
    else if (B.job === this.next && B.k === 0) B.job = null;
    else if (B.go(B.job.p, 3.2, dt, 1) && (B.k += dt) > 1.2) {
      this.team = (this.team || 0) + 1;
      B.job.who.forEach(a => a.play('drink'));
      this.drop(B.job, 1.2);
      B.job = null;
    }
    B.a.play('carry', {}, true);
    rest(B.a, this.palT, 0.02);
  }
  close() {
    this.pal.end();
    this.palT.removeFromParent();
    super.close();
  }
  hold1() {
    this.carry(snack(MENU[this.tray][2]), 0.02);
  }
  get kinds() {
    return ['hand', 'toss', 'hand', 'row', 'hand', 'change'];
  }
  controls() {
    const c = super.controls();
    if (!this.mini) c.choices ??= MENU.map(([icon, l], i) => ({ icon, label: `${l} ${this.stock[i]}`, on: i === this.tray }));
    return c;
  }
  choice(i) {
    if (super.choice(i) || this.work || this.mini || !MENU[i]) return;
    this.tray = i;
    this.au.click();
    this.hold1();
  }
  // Being walked there includes taking the right thing.
  ready1() {
    const n = this.next;
    if (n && this.stock[n.food] && this.tray !== n.food) this.choice(n.food);
  }
  // The right food in your hands, and some of it left.
  can(f) {
    return this.tray === f && this.stock[f] > 0;
  }
  make(k, no) {
    const f = k === 'toss' ? 3 : no % 3,
      up = no % 3 === 0,
      // In the seats while the ball is live, out on the concourses when everyone is up.
      at = !this.live
        ? up
          ? ['up', UP, this.by(2) + 0.4]
          : ['hall', 17.6, this.by(2) + 0.4]
        : up
          ? ['up', 14 + (no % 3) * 1.6, this.by(2)]
          : ['bowl', 2.6 + (no % 4) * 1.6, this.by(2)],
      base = {
        icon: MENU[f][0],
        name: MENU[f][1],
        at,
        who: [{ o: 100 + no * 3, x: 0.9, z: 0.4, play: 'handsup' }],
        food: f,
        need: () => this.can(f),
        won: () => this.sold(f),
        late: 'They gave up waiting',
      };
    if (k === 'toss')
      return {
        ...base,
        name: 'Peanuts, down the row',
        label: 'Hold to toss them',
        hold: { t: 1.1, at: 0.72, w: 0.1, pose: 'serve', done: (q, ok) => this.act('throwT', 0.5) },
        yes: 'Caught it! What an arm',
        no: 'That hit somebody’s hat',
      };
    if (k === 'row')
      return {
        ...base,
        name: `${MENU[f][1]}, end of the row`,
        label: 'Pass it along',
        game: { k: 'steer', title: 'Steady hands along the row', hold: 2.6 },
        yes: 'Made it all the way',
        no: 'Dropped halfway',
      };
    if (k === 'change') {
      const cost = 6 + (no % 5),
        ok = Math.random() < 0.5,
        ch = 20 - cost + (ok ? 0 : pickOne([-3, 2, 5]));
      return {
        ...base,
        name: `${MENU[f][1]}, paying cash`,
        label: 'Take the money',
        once: 1,
        game: {
          k: 'pick',
          title: 'Is that the right change?',
          card: [
            ['Price', '$' + cost],
            ['They gave you', '$20'],
            ['Change in your hand', '$' + ch],
          ],
          opts: ['Hand it over', 'Count again'],
          ans: ok ? 0 : 1,
        },
        yes: 'Exact change',
        no: 'The money was off',
      };
    }
    return { ...base, label: `Hand over the ${MENU[f][1].toLowerCase()}`, taps: 1, each: 'drink', yes: 'Enjoy' };
  }
  sold(f) {
    this.stock[f]--;
    this.cash += [8, 6, 7, 5][f];
    // One sale next to another: the whole section starts waving.
    if (this.t - (this.lastS ?? -99) < 14) {
      this.cash += 2;
      this.pts += 5;
      this.ui.toast('That section is hungry: +$2', 'good');
    }
    this.lastS = this.t;
    this.act('serve', 0.5);
  }
  want() {
    const n = this.next;
    if (n && !this.v && !this.mini && !this.stock[n.food]) {
      const d = q => (q.lv === this.p.lv ? 0 : 25) + Math.hypot(q.x - this.x, q.z - this.z);
      return this.spots.filter(q => q.refill).sort((a, b) => d(a) - d(b))[0];
    }
    return super.want();
  }
  more(dt) {
    this.palTick(dt);
    // Finish off the snack in hand yourself and the tray comes back.
    if (!this.load && !this.v) this.hold1();
  }
  task(a, b) {
    const n = this.next;
    if (n && !this.v && !this.mini && !this.guards)
      if (!this.stock[n.food]) [a, b] = ['Refill at a food stand', 'Lower or upper concourse'];
      else if (this.tray !== n.food) a = `Take the ${MENU[n.food][1].toLowerCase()}: button ${n.food + 1}`;
    super.task(a, b);
  }
  extra1() {
    return [['Sales', '$' + this.cash]];
  }
  status() {
    return `$${this.cash} sold`;
  }
}

// ================= GENERAL MANAGER, HALFTIME ========================================
export class Owner extends Calls {
  setup() {
    this.start(
      castOf(this.app, 'gm').a,
      place('hall', 17, 17.2),
      'Halftime rounds',
      'Fifteen minutes, one building. Shake hands, fix problems, look after the guests.',
    );
  }
  get kinds() {
    return ['shake', 'guest', 'call', 'autos', 'complaint', 'scout'];
  }
  make(k, no) {
    const a = this.by(2) + 0.4,
      up = no % 2;
    if (k === 'shake')
      return {
        icon: '🤝',
        name: 'Season-ticket holder',
        at: up ? ['up', UP, a] : ['hall', 17.6, a],
        who: [{ ...coachSpec(no % 3, 0x4a3a5a), id: no % 6 }],
        label: 'Do the handshake',
        game: {
          k: 'seq',
          title: 'Twenty years, same handshake',
          moves: ['Slap', 'Bump', 'Snap', 'Point'],
          poses: ['highfive', 'fistpump', 'wave', 'point'],
          n: 5,
        },
        yes: 'Renewed for another year',
        no: 'That was awkward',
      };
    if (k === 'guest')
      return {
        icon: '⭐',
        name: 'Sponsor wants a tour',
        at: ['hall', 17, a],
        who: [{ ...coachSpec(1, 0x3a4356), id: 5 }],
        label: 'Offer to show them round',
        lead: up ? ['up', 28, this.by(1) + 0.5] : ['bowl', 1.4, this.by(1)],
        sub: up ? 'Show them the upper concourse' : 'Show them the front row',
        yes: 'They are in for next season',
        late: 'The sponsor left',
      };
    if (k === 'call')
      return {
        icon: '📞',
        name: 'Trade call. Find a quiet spot',
        at: ['up', 28.6, a],
        label: 'Take the call',
        game: { k: 'aim', title: 'Keep the deal in the sweet spot', icon: '📈', hold: 2.2, pose: 'phone' },
        yes: 'Good talk. The deal stays open',
        no: 'You showed your hand',
      };
    if (k === 'autos')
      return {
        icon: '✍️',
        name: 'Kids want an autograph',
        at: ['bowl', 1.6, this.by(1)],
        who: [0, 1, 2].map(q => ({ o: 110 + no + q, x: (q - 1) * 0.6, z: 0.7, kid: 1, play: 'jumpjoy' })),
        label: 'Sign everything',
        game: { k: 'mash', title: 'Sign as fast as you can', label: 'Sign', n: 16 },
        yes: 'Fans for life',
        no: 'The pen ran out',
      };
    if (k === 'complaint')
      return {
        icon: '😤',
        name: 'Unhappy fan',
        at: up ? ['up', 17, this.by(1)] : ['bowl', 7.2, this.by(1)],
        who: [{ o: 130 + no, play: 'yell' }],
        label: 'Hear them out',
        game: { k: 'steer', title: 'Keep the conversation on an even keel', hold: 3.2 },
        yes: 'They thanked you for listening',
        no: 'They will write a letter',
      };
    return {
      icon: '📋',
      name: 'Read the scout’s note',
      at: ['bowl', 1.6, this.by(1)],
      who: [{ id: 2, top: 0x3a4356 }],
      label: 'Take the note',
      once: 1,
      game: () => {
        const S = this.S,
          H = this.m.homeT,
          up1 = S.score[H] >= S.score[1 - H],
          say = Math.random() < 0.5;
        return {
          k: 'pick',
          title: 'Does the note match the scoreboard?',
          card: [
            ['Scout says', say ? 'WE LEAD OR IT IS TIED' : 'WE TRAIL'],
            ['Scoreboard', `${S.score[H]} : ${S.score[1 - H]} (us first)`],
          ],
          opts: ['Agree', 'Correct it'],
          ans: say === up1 ? 0 : 1,
        };
      },
      yes: 'Sharp eyes',
      no: 'Check the board again',
    };
  }
}

// ================= MASCOT, BEFORE THE GAME ==========================================
export class MeetGreet extends Calls {
  setup() {
    this.start(castOf(this.app, 'mascot').a, place('hall', 17.4, 6.6), 'Meet and greet', 'Doors are open. Find your fans on both concourses.');
  }
  get kinds() {
    return ['five', 'photo', 'dance', 'shy', 'hide', 'photo'];
  }
  make(k, no) {
    const a = this.by(2) + 0.4,
      at = no % 2 ? ['up', UP, a] : ['hall', 17.6, a],
      kid = (q, x, play) => ({ o: 150 + no * 4 + q, x, z: 0.95, kid: 1, play });
    if (k === 'five')
      return {
        icon: '🙌',
        name: 'High-five line',
        at,
        who: [kid(0, -0.9, 'handsup'), kid(1, -0.3, 'handsup'), kid(2, 0.3, 'handsup'), kid(3, 0.9, 'handsup')],
        label: 'Slap every hand',
        game: { k: 'mash', title: 'High fives', label: 'Slap', pose: 'highfive', n: 15 },
        yes: 'Every last hand',
        no: 'You left them hanging',
      };
    if (k === 'photo')
      return {
        icon: '📸',
        name: 'Family photo',
        at,
        who: [{ o: 170 + no, x: -0.7, z: 0.9 }, kid(1, 0, 'jumpjoy'), { o: 180 + no, x: 0.7, z: 0.9 }],
        label: 'Strike a pose',
        game: { k: 'time', title: 'A new pose for every flash', label: 'Pose', n: 3, pose: 'flex' },
        yes: 'One for the fridge',
        no: 'Somebody blinked',
      };
    if (k === 'dance')
      return {
        icon: '🕺',
        name: 'Dance battle',
        at,
        who: [kid(0, 0, 'dance1')],
        label: 'Accept the challenge',
        game: {
          k: 'seq',
          title: 'Copy the moves',
          moves: ['Shimmy', 'Bounce', 'Slide', 'Spin'],
          poses: ['dance1', 'dance2', 'dance3', 'spin'],
          n: 5,
        },
        yes: 'The crowd goes wild',
        no: 'You fell over your own feet',
      };
    if (k === 'shy')
      return {
        icon: '🫣',
        name: 'Nervous little fan',
        at,
        who: [kid(0, 0, 'fold')],
        label: 'Tiptoe closer',
        game: { k: 'steer', title: 'Slow and gentle. Stay in the middle' },
        yes: 'A shy little wave',
        no: 'Tears. Try being smaller',
      };
    const s = pickOne([-1, 1]) * (0.8 + Math.random() * 0.4),
      q = place(at[0], at[1] + 1, a + s);
    return {
      icon: '🙈',
      name: 'Hide and seek',
      at,
      who: [kid(0, 0, 'wave')],
      label: 'Count to ten',
      prop: g => {
        const b = new Actor({ ...npcSpec(7), cache: null, top: 0xff4fa0, cap: 0xff4fa0 });
        b.root.scale.multiplyScalar(0.66);
        b.at(q.x, q.z, 0, q.y);
        b.play('wave', {}, true);
        this.m.group.add(b.root);
        g.userData.far = b;
      },
      game: { k: 'find', title: 'Look around: who is in pink?', target: () => new T.Vector3(q.x, q.y, q.z) },
      yes: 'Found you!',
      no: 'They win this one',
    };
  }
  scrap(n) {
    n.g.userData.far?.dispose();
    n.g.userData.far = null;
    super.scrap(n);
  }
  more(dt) {
    for (const n of [...this.f, ...this.gone1]) n.g.userData.far?.update(dt);
  }
}

// ================= FAN, AFTER THE GAME ==============================================
export class Memories extends Calls {
  setup() {
    this.start(
      castOf(this.app, 'fan').a,
      place('bowl', 3.4, 1),
      'One last lap',
      'The game is over, the night is not. Collect some memories on the way out.',
    );
    this.kept = [];
  }
  get kinds() {
    return ['selfie', 'towel', 'shake', 'chant', 'friends', 'sing'];
  }
  make(k, no) {
    const a = this.by(1);
    const c = {
      selfie: {
        icon: '🤳',
        name: 'Selfie with the view',
        at: ['up', 22.8, a],
        label: 'Take a selfie',
        game: { k: 'aim', title: 'Arm out, keep yourself in the frame', icon: '🤳', hold: 1.5, pose: 'phone' },
        yes: 'New lock screen',
        no: 'Blurry',
        keep: 'Selfie',
      },
      towel: {
        icon: '🧻',
        name: 'Rally towel under the seats',
        at: ['bowl', 5.8, a],
        y: 0.8,
        prop: g => add(g, rbox(0.4, 0.05, 0.28, 0.02), M(this.m.arena.color, 0.95), 0.3, 0.1, 0.3),
        label: 'Grab the towel',
        taps: 1,
        pose: 'crouchwork',
        yes: 'Souvenir number one',
        keep: 'Rally towel',
      },
      shake: {
        icon: '🤜',
        name: 'Fan from the other team',
        at: ['hall', 17.6, a + 0.4],
        who: [{ id: 5, top: 0x7a7f88 }],
        label: 'No hard feelings',
        game: { k: 'seq', title: 'Make up a handshake', moves: ['Slap', 'Bump', 'Snap', 'Hug'], poses: ['highfive', 'fistpump', 'wave', 'armsout'] },
        yes: 'See you next time',
        no: 'You poked them in the eye',
        keep: 'New friend',
      },
      chant: {
        icon: '📣',
        name: 'Get the concourse chanting',
        at: ['hall', 18, a + 0.4],
        who: [200 + no, 204 + no, 208 + no],
        label: 'Start the chant',
        game: { k: 'mash', title: 'Louder!', label: 'Shout', pose: 'yell', n: 15 },
        yes: 'They can hear it on the street',
        no: 'It fizzled out',
        keep: 'The chant',
      },
      friends: {
        icon: '👋',
        name: 'Lost your friend in the crowd',
        at: ['hall', 17.6, a + 0.4],
        label: 'Look for them',
        y: 1.4,
        prop: g => {
          const p = (g.userData.p = place('hall', 19, a + 0.4 + pickOne([-1, 1]))),
            b = new Actor({ ...npcSpec(3), cache: null, top: 0x37c871, cap: 0x37c871 });
          b.at(p.x, p.z, 0, p.y);
          b.play('handsup', {}, true);
          this.m.group.add(b.root);
          g.userData.far = b;
        },
        game: n => ({ k: 'find', title: 'Look around: green shirt, arms up', target: () => new T.Vector3(n.g.userData.p.x, 0, n.g.userData.p.z) }),
        yes: '“There you are!”',
        no: 'You will meet at the car',
        keep: 'Your friend',
      },
      sing: {
        icon: '🎶',
        name: 'Sway along in the upper deck',
        at: ['up', 17, a],
        who: [220 + no, 224 + no],
        label: 'Put your arms round them',
        game: { k: 'steer', title: 'Sway together, not over', hold: 3.2 },
        yes: 'Nobody knows the words',
        no: 'Down goes the row',
        keep: 'The song',
      },
    }[k];
    return {
      ...c,
      won: () => {
        this.kept.push(c.keep);
        // A different one every time makes a full scrapbook.
        const n = new Set(this.kept).size;
        if (n === 4 && !this.book) {
          this.book = 1;
          this.pts += 20;
          this.ui.big('Scrapbook full', 'Four different memories', 1400);
        }
      },
    };
  }
  scrap(n) {
    MeetGreet.prototype.scrap.call(this, n);
  }
  more(dt) {
    MeetGreet.prototype.more.call(this, dt);
  }
  extra1() {
    return this.kept.length ? [['Memories', [...new Set(this.kept)].join(', ')]] : [];
  }
  status() {
    return `${this.kept.length} memories`;
  }
}

// ================= BAND, AFTER A GAME ===============================================
// Lead the band round the building. Everybody behind you, a stop at every crowd.
export class March extends Calls {
  setup() {
    this.start(
      castOf(this.app, 'band').a,
      place('bowl', 1.6, 0),
      this.S.score[this.m.homeT] >= this.S.score[1 - this.m.homeT] ? 'Victory march' : 'One more for the fans',
      'Lead the band through the building and play wherever people are.',
    );
    const C = this.m.arena.color;
    this.line = [1, 2, 3].map(
      i => new Body(this, new Actor({ ...npcSpec(i + 1), cache: null, top: C, bottom: 0xffffff, cap: C }), place('bowl', 1.6, 23.9 - i * 0.12)),
    );
    this.line.forEach((b, i) => {
      const d = add(
        b.a.root,
        i === 1 ? cyl(0.3, 0.3, 0.32, 40) : cyl(0.16, 0.05, 0.6, 32),
        M(i === 1 ? 0xf2f4f7 : 0xe0b23a, 0.25, i === 1 ? 0 : 0.9),
        0,
        1.05,
        0.38,
      );
      d.rotation.x = Math.PI / 2;
    });
    this.path = [];
  }
  get kinds() {
    return ['tune', 'step', 'salute', 'tune', 'sway'];
  }
  make(k, no) {
    const a = this.by(2),
      at = [
        ['hall', 17.6, a + 0.4],
        ['bowl', 1.6, a],
        ['up', UP, a + 0.4],
      ][no % 3],
      who = [240 + no, 244 + no, 248 + no];
    const note = i => this.au.tone([392, 494, 587, 784][i % 4], 0.22, { v: 0.16 });
    return {
      tune: {
        icon: '🎺',
        name: 'Play them a tune',
        at,
        who,
        label: 'Strike up the band',
        game: {
          k: 'seq',
          title: 'Follow the parts',
          moves: ['Trumpet', 'Drums', 'Tuba', 'Cymbals'],
          poses: ['brass', 'sticks', 'tuba', 'crash'],
          n: 6,
          t: 8,
          step: note,
        },
        yes: 'They are singing along',
        no: 'A few wrong notes',
      },
      step: {
        icon: '🥁',
        name: 'Drum roll, please',
        at,
        who,
        label: 'Start the roll',
        game: { k: 'mash', title: 'Drum roll', label: 'Drum', pose: 'sticks', n: 18 },
        yes: 'What a finish',
        no: 'It ran out of steam',
      },
      salute: {
        icon: '🎖️',
        name: 'Hold the last note',
        at,
        who,
        label: 'Hold the note',
        game: { k: 'aim', title: 'Keep the note steady', icon: '🎵', hold: 2, pose: 'brass' },
        yes: 'Held to the very end',
        no: 'You ran out of breath',
      },
      sway: {
        icon: '🎷',
        name: 'Balance the baton',
        at,
        who,
        label: 'Show off',
        game: { k: 'steer', title: 'Balance the baton', hold: 3 },
        yes: 'Applause',
        no: 'It landed on the tuba',
      },
    }[k];
  }
  more(dt) {
    // They follow in your footsteps, one behind the other.
    const L = this.path,
      q = L.at(-1);
    if (!this.v && (!q || q.lv !== this.p.lv || Math.hypot(q.x - this.x, q.z - this.z) > 0.6)) L.push({ lv: this.p.lv, x: this.x, z: this.z });
    if (L.length > 12) L.shift();
    this.line.forEach((b, i) => {
      const to = L[Math.max(0, L.length - 3 - i * 2)] || b.p;
      const at = b.go(to, 6, dt, 0.5);
      if (at) b.a.play(['brass', 'sticks', 'tuba'][i], {}, true);
    });
  }
  close() {
    this.line.forEach(b => b.end());
    super.close();
  }
}
