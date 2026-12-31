// The fan at home. The game is on the big TV; the party is everywhere else.
// Big plays only count if you were looking, so choose when to get up.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { Venue, FOOD, M, rbox, add, cyl, sign, room, glow } from './venues.js';
import { shirt } from './sets.js';
import { makeBall } from './arena.js';
import { V, pickOne, shuffle } from './shift.js';
import { Walk, detour } from './walk.js';
import { clamp } from './anim.js';
import { abbr, nick } from './data.js';
import { Phone } from './phone.js';

const TV = [0, 1.85, -4.9];
const pizza = () => {
  const g = new T.Group();
  add(g, rbox(0.42, 0.05, 0.42, 0.01), M(0xd8b98a, 0.9), 0, 0.03, 0);
  add(g, cyl(0.18, 0.18, 0.02, 36), M(0xe0a13c, 0.7), 0, 0.065, 0);
  for (let i = 0; i < 7; i++)
    add(
      g,
      cyl(0.026, 0.026, 0.008, 16),
      M(0xa3261c, 0.6),
      Math.cos(i * 2.4) * 0.03 * Math.sqrt(i * 4),
      0.08,
      Math.sin(i * 2.4) * 0.03 * Math.sqrt(i * 4),
    );
  return g;
};
const THING = {
  popcorn: () => FOOD.popcorn(1),
  soda: () => FOOD.soda(1),
  chips: () => FOOD.nachos(1),
  pizza,
  trash: () => {
    const g = new T.Group();
    add(g, new T.IcosahedronGeometry(0.17, 1).scale(1, 1.15, 1), M(0x20252d, 0.5), 0, 0.18, 0);
    return g;
  },
};
export class LivingRoom extends Venue {
  constructor(club, color, tv) {
    super(club);
    const g = this.group,
      wood = M(0x7d5a3c, 0.55),
      dark = M(0x2a2f38, 0.6);
    room(g, 14, 11, 3.4, M(0x9a7550, 0.6), M(0x46566b, 0.95), -0.4);
    add(g, new T.CircleGeometry(2.6, 60), M(color, 0.98), 0, 0.008, -1.7, -Math.PI / 2).scale.set(1.25, 0.8, 1);
    add(g, rbox(14, 0.14, 0.05, 0.02), M(0xe9ebee, 0.6), 0, 0.07, -5.85);
    // TV wall
    add(g, rbox(4.4, 0.5, 0.55, 0.03), wood, 0, 0.25, -5.4);
    const t = tv(3.3);
    t.position.set(TV[0], TV[1], -5.75);
    g.add(t);
    for (const x of [-2.05, 2.05]) add(g, rbox(0.3, 1.1, 0.3, 0.03), dark, x, 1.05, -5.45);
    this.glitch = sign(['BUFFERING…'], 3.3, 1.86, '#0b0f16', '#9fb0c4', { size: 0.16 });
    this.glitch.position.set(TV[0], TV[1], -5.68);
    this.glitch.visible = false;
    g.add(this.glitch);
    // couch, facing the TV
    const sofa = M(0x3b6ea5, 0.95);
    add(g, rbox(3.5, 0.42, 0.95, 0.1), sofa, 0, 0.24, -0.9);
    add(g, rbox(3.5, 0.62, 0.26, 0.1), sofa, 0, 0.6, -0.42);
    for (const x of [-1.75, 1.75]) add(g, rbox(0.28, 0.62, 0.98, 0.1), sofa, x, 0.33, -0.9);
    // coffee table
    add(g, rbox(2, 0.07, 0.8, 0.03), wood, 0, 0.42, -2.35);
    for (const x of [-0.85, 0.85]) for (const z of [-2.6, -2.1]) add(g, cyl(0.03, 0.03, 0.4, 14), dark, x, 0.2, z);
    // kitchen corner
    add(g, rbox(2.6, 0.9, 0.7, 0.03), M(0xe9ebee, 0.6), 5.1, 0.45, -5.3);
    add(g, rbox(2.7, 0.06, 0.78, 0.02), M(0x2a2f38, 0.3), 5.1, 0.93, -5.3);
    add(g, rbox(0.62, 0.36, 0.42, 0.03), dark, 4.5, 1.14, -5.35);
    this.micro = add(g, rbox(0.38, 0.24, 0.02, 0.01), glow(0xffb45a, 0.25), 4.43, 1.14, -5.13);
    add(g, rbox(2.6, 0.7, 0.36, 0.03), M(0xe9ebee, 0.6), 5.1, 2.2, -5.5);
    add(g, rbox(0.85, 1.95, 0.8, 0.04), M(0xc9ced6, 0.3, 0.6), 6.4, 0.98, -3.6);
    add(g, rbox(0.03, 0.6, 0.04, 0.01), dark, 5.95, 1.3, -3.35);
    // front door, router shelf, window
    this.door = new T.Group();
    add(this.door, rbox(0.07, 2.15, 1, 0.02), M(color, 0.6), 0, 1.08, 0.5);
    add(this.door, new T.SphereGeometry(0.045, 20, 14), M(0xd8b24a, 0.25, 0.9), 0.07, 1.05, 0.88);
    this.door.position.set(-6.94, 0, -2.6);
    g.add(this.door);
    add(g, rbox(0.5, 0.05, 1, 0.02), wood, -6.7, 1.05, 0.4);
    add(g, rbox(0.3, 0.06, 0.24, 0.02), dark, -6.7, 1.11, 0.4);
    for (const z of [0.3, 0.5]) add(g, cyl(0.012, 0.012, 0.3, 10), dark, -6.78, 1.28, z);
    this.led = add(g, new T.SphereGeometry(0.025, 14, 10), glow(0x4ef08a, 3), -6.56, 1.15, 0.4);
    add(g, rbox(1.8, 1.3, 0.05, 0.02), M(0xe9ebee, 0.6), -4.8, 1.95, -5.87);
    add(g, new T.PlaneGeometry(1.6, 1.1), new T.MeshBasicMaterial({ color: 0x1b2b4a }), -4.8, 1.95, -5.83);
    // lamp, plant, fan things on the wall
    add(g, cyl(0.02, 0.02, 1.5, 12), dark, -2.9, 0.75, -5.2);
    add(g, cyl(0.16, 0.26, 0.3, 30, true), glow(0xffdf9e, 1.5), -2.9, 1.6, -5.2);
    add(g, cyl(0.2, 0.15, 0.36, 24), M(0xd9dde2, 0.7), 3.1, 0.18, -5.2);
    add(g, new T.IcosahedronGeometry(0.36, 2).scale(1, 1.3, 1), M(0x3f7a45, 0.9), 3.1, 0.75, -5.2);
    const j = shirt(color, abbr(club), 0.9).m;
    j.position.set(6.9, 2.1, -1.6);
    j.rotation.set(0, -Math.PI / 2, 0);
    g.add(j);
    const s = sign([nick(club).toUpperCase() + ' FANS LIVE HERE'], 2.4, 0.3, '#' + color.toString(16).padStart(6, '0'));
    s.position.set(0, 3.05, -5.84);
    g.add(s);
    // mini hoop on the right-hand wall
    add(g, rbox(0.04, 0.6, 0.85, 0.02), M(0xf4f6f8, 0.4), 6.92, 2.05, 1.1);
    add(g, new T.TorusGeometry(0.16, 0.014, 12, 36), M(0xe8562a, 0.4), 6.7, 1.88, 1.1, Math.PI / 2);
    // the cat
    const c = (this.cat = new T.Group()),
      fur = M(0xd98a3a, 0.95);
    add(c, new T.CapsuleGeometry(0.11, 0.24, 10, 22), fur, 0, 0.2, 0, 0, 0, 0.35);
    add(c, new T.SphereGeometry(0.1, 24, 18), fur, -0.1, 0.43, 0);
    for (const z of [-0.05, 0.05]) add(c, new T.ConeGeometry(0.035, 0.07, 14), fur, -0.1, 0.54, z);
    this.tail = add(c, new T.CapsuleGeometry(0.022, 0.3, 6, 12), fur, 0.22, 0.2, 0, 0, 0, -0.8);
    c.scale.setScalar(1.5);
    c.position.set(-5.6, 0, 1.6);
    g.add(c);
    this.table = new T.Vector3(0, 0.46, -2.35);
  }
  tick() {
    this.tail.rotation.x = Math.sin(this.t * 2.2) * 0.5;
    this.micro.material.color.setHex(this.cook ? 0xffb45a : 0x2a3038).multiplyScalar(this.cook ? 1.6 : 1);
  }
}
// name, pin, where it starts, where it goes, seconds of patience
const CHORES = {
  popcorn: ['The popcorn is done', '🍿', [4.5, -4.45], 'table', 26],
  soda: ['A friend wants a drink', '🥤', [5.55, -3.6], 'friend', 28],
  chips: ['Fill the chip bowl', '🧀', [5.6, -4.45], 'table', 32],
  wifi: ['The stream froze', '📶', [-6, 0.4], null, 20],
  door: ['Pizza is at the door', '🍕', [-6.2, -2.1], 'table', 28],
  cat: ['The cat is watching too', '🐈', [-0.7, -4.4], null, 22],
  guest: ['Someone is at the door', '🚪', [-6.2, -2.1], null, 30],
  tune: ['Set up the TV', '📺', [1, -4.4], null, 40],
  order: ['Order the pizza', '📱', [2.8, -1.6], null, 40],
  trash: ['Take out the trash', '🗑️', [1.3, -2.9], 'door', 40],
  dishes: ['Do the dishes', '🧽', [5.4, -4.45], null, 40],
  clip: ['Post the best clip', '📱', [-2.8, -1.6], null, 40],
  bye: ['Say goodbye', '👋', [-6.2, -2.1], null, 40],
  hoop: ['Mini hoop: beat the house', '🏀', [4.6, 1.1], null, 40],
};
const PLAN = {
  pre: ['tune', 'order', 'guest', 'chips', 'soda', 'guest', 'popcorn', 'hoop', 'cat', 'door'],
  half: ['door', 'soda', 'hoop', 'popcorn', 'cat', 'chips', 'trash', 'hoop', 'soda'],
  post: ['clip', 'trash', 'bye', 'dishes', 'hoop', 'bye', 'trash', 'dishes'],
};
const LIVE = ['popcorn', 'cat', 'soda', 'wifi', 'chips', 'door'];
export class Couch extends Walk {
  setup() {
    this.title = this.live ? 'Watch party' : { pre: 'Before the party', half: 'Halftime at home', post: 'After the party' }[this.key];
    this.goal = this.live ? 'Sit down and call each possession. Get up when something needs you.' : 'Follow the arrow and get the place ready.';
    this.target = this.live ? 10 : Math.max(5, Math.round(this.dur / 9));
    this.timed = 1;
    const C = this.m.arena.color,
      v = this.venue(new LivingRoom(this.app.sel.mine, C, w => this.app.tvSet(w))),
      K = this.m.kits[0];
    // The TV on the wall is the only picture you get.
    this.tv0 = this.app.tvMode;
    this.app.tvMode = 0;
    this.roam(new Actor({ ...npcSpec(3), cache: 'home', top: K.court, bottom: 0x6b7280, outfit: 'casual' }), {
      x: 2.4,
      z: 0.7,
      box: [-6.5, -4.6, 6.4, 2.6],
      blocks: [
        [0, -0.75, 3.7, 1.1],
        [0, -2.35, 2, 0.8],
        [6.4, -3.6, 0.85, 0.8],
      ],
      speed: 4.4,
      cam: { h: 3.5, d: 4.9, f: 52, k: 0.45, cz: -1.2, ahead: 2.6, ly: 1.1, lim: [-3.4, 3.4], port: 1.4 },
    });
    this.pals = [];
    const n = { pre: 0, live1: 2, half: 2, live2: 2, post: 2 }[this.key];
    for (let i = 0; i < n; i++) this.friend(i);
    this.sSit = this.spot({
      x: 0,
      z: -0.75,
      r: 1.75,
      y: 1.5,
      first: -0.3,
      label: () => (this.sat || this.load ? null : 'Sit down'),
      tap: () => this.sit(),
    });
    this.sTable = this.spot({
      x: 0,
      z: -2.9,
      fz: 1,
      r: 1.5,
      y: 1.1,
      first: 0.2,
      label: () => (this.job?.to === 'table' ? 'Put it on the table' : null),
      tap: () => this.finish(),
    });
    this.sDoor = this.spot({
      x: -6.2,
      z: -2.1,
      fx: -1,
      r: 1.3,
      y: 1.7,
      first: 0.2,
      label: () => (this.job?.to === 'door' ? 'Take it out' : null),
      tap: () => this.finish(),
    });
    this.pals.forEach(p => this.palSpot(p));
    this.L = [];
    this.no = 0;
    this.cT = this.live ? 6 : 0.3;
    this.food = 0;
    this.mood = 0.7;
    this.big = this.seen = this.right = this.wrong = 0;
    this.run1 = 0;
    this.lastP = -1;
    this.ph = new Phone(this, ['fantasy', 'picks', 'chat', 'stats']);
    this.pos = [0, 1, 0];
    this.noise = 0.5;
    if (this.live) this.sit();
  }
  friend(i) {
    const a = this.v.actor(npc(34 + i * 9, i ? {} : { top: this.m.kits[0].court })),
      p = { a, x: i ? 1.12 : -1.12, z: -0.98 };
    a.at(p.x, p.z, Math.PI);
    a.a.seated = true;
    a.a.seat = 0.5;
    a.play('sit');
    this.pals.push(p);
    return p;
  }
  palSpot(p) {
    p.s = this.spot({
      x: p.x * 1.9,
      z: -1.6,
      fx: -Math.sign(p.x),
      r: 1.3,
      y: 1.6,
      first: 0.2,
      label: () => (this.job?.to === 'friend' && this.job.pal === p ? 'Hand it over' : null),
      tap: () => this.finish(),
    });
  }
  way(x, z, fx = this.x, fz = this.z) {
    return detour(this.o.blocks, fx, fz, x, z, this.o.box);
  }
  // ---- on the couch
  sit() {
    if (this.load || this.work) return;
    this.sat = 1;
    this.frozen = 1;
    this.vx = this.vz = 0;
    this.goal2 = null;
    this.x = 0;
    this.z = -0.98;
    this.me.yaw = Math.PI;
    this.me.a.seated = true;
    this.me.a.seat = 0.5;
    this.au.click();
  }
  stand() {
    this.sat = 0;
    this.frozen = 0;
    this.me.a.seated = false;
    this.me.a.stop();
    this.x = 2.3;
    this.z = -1.1;
  }
  place(dt, ox, oz) {
    if (this.sat) return;
    super.place(dt, ox, oz);
  }
  steer(dt) {
    // Push the stick and you are on your feet.
    const I = this.app.input.move;
    if (this.sat && !this.ph.open && Math.hypot(I.x, I.y) > 0.5) {
      this.upT = (this.upT || 0) + dt;
      if (this.upT > 0.12) this.stand();
    } else this.upT = 0;
    if (this.sat && this.goal2) this.stand();
    super.steer(dt);
    if (this.sat) {
      this.me.root.position.set(0, 0, -0.98);
      if (this.actT <= 0) this.me.play('sit', {}, true);
    }
  }
  get canCall() {
    const S = this.S;
    return this.live && this.sat && S.phase === 'live' && !this.call1 && this.lastP !== this.pid;
  }
  controls() {
    if (this.ph.open) return { stick: true, slots: { shoot: 'Select', pass: 'Put away' }, choices: this.ph.choices };
    const mob = [{ icon: '📱', label: 'Phone', sub: this.ph.new ? `${this.ph.new} new` : 'Fantasy, picks' }];
    if (!this.sat) return { ...super.controls(), ...(this.load || this.work ? {} : { choices: mob }) };
    if (this.qm) return this.qm.controls();
    const c = this.canCall;
    return {
      choices: mob,
      stick: true,
      slots: {
        ...(c ? { shoot: 'They score', pass: 'They get stopped' } : {}),
        skill: 'Cheer',
        steal: 'Get up',
        ...(this.help1?.label ? { timeout: this.help1.label } : {}),
      },
    };
  }
  choice(i) {
    if (this.ph.open) return this.ph.go(i);
    if (i || this.load || this.work || this.qm) return;
    this.frozen = 1;
    this.vx = this.vz = 0;
    this.act('phone', 0.8);
    this.ph.toggle(true);
  }
  down(s) {
    if (this.ph.open) {
      if (s === 'shoot') this.ph.press();
      if (s === 'pass') {
        this.ph.toggle(false);
        this.frozen = this.sat ? 1 : 0;
      }
      return;
    }
    if (!this.sat || this.qm || s === 'timeout') return super.down(s);
    if (s === 'steal') return this.stand();
    if (s === 'skill') return this.cheer();
    if (!this.canCall || !['shoot', 'pass'].includes(s)) return;
    this.call1 = { score: s === 'shoot', t: this.S.poss, pid: this.pid };
    this.lastP = this.pid;
    this.au.click();
    this.act('point', 0.6);
    this.ui.toast(`You called ${s === 'shoot' ? 'a score' : 'a stop'} for ${this.S.poss ? 'them' : 'your team'}`);
  }
  settle(score) {
    const c = this.call1;
    if (!c) return;
    this.call1 = null;
    if (c.score === score) {
      this.right++;
      this.run1++;
      this.hit(this.run1 > 2 ? `${this.run1} right in a row` : 'Called it', 8 + this.run1 * 2);
      this.mood = clamp(this.mood + 0.04);
    } else {
      this.wrong++;
      this.run1 = 0;
      this.streak = 0;
      this.ui.toast('Not this time');
    }
  }
  cheer() {
    if (this.chT > this.t) return;
    this.chT = this.t + 1.2;
    this.act(pickOne(['fistpump', 'clap', 'handsup']), 1);
    this.pals.forEach((p, i) => this.after(0.15 * i, () => p.a.play(pickOne(['clap', 'handsup']))));
    this.after(1.3, () => this.pals.forEach(p => p.a.play('sit')));
    // Cheer a good moment and the room lifts. Cheer all the time and the wall gets a knock.
    if (this.t < (this.hype || 0)) {
      this.hype = 0;
      this.mood = clamp(this.mood + 0.07);
      this.ui.toast('The whole room is up', 'good');
      this.au.roar(0.25);
    } else if ((this.loud = (this.loud || 0) + 1) % 5 === 0) {
      this.au.boom();
      this.mood = clamp(this.mood - 0.05);
      this.ui.toast('Knock, knock: the neighbor wants quiet', 'bad');
    }
  }
  // ---- the game on TV
  get watching() {
    return !this.v.glitch.visible && !this.L.some(c => c.k === 'cat') && (this.sat || (Math.abs(this.x) < 3.4 && this.z < 1.5));
  }
  event(e) {
    this.ph.event(e);
    if (!this.live) return;
    if (e.k === 'score') {
      if (this.call1) this.settle(e.team === this.call1.t);
      const mine = e.team === 0;
      if (e.kind === 'dunk' || e.pts === 3) this.moment(e.kind === 'dunk' ? 'a dunk' : 'a three', mine);
      else if (mine && this.watching) this.hype = this.t + 2.5;
    }
    if (e.k === 'block') this.moment('a block', this.S.pl[e.p].t === 0);
    if (e.k === 'steal') this.moment('a steal', this.S.pl[e.p].t === 0);
  }
  moment(t, mine) {
    this.big++;
    if (this.watching) {
      this.seen++;
      this.pts += 4;
      if (mine) {
        this.hype = this.t + 3;
        this.pals.forEach(p => p.a.play('handsup'));
        this.after(1.2, () => this.pals.forEach(p => p.a.play('sit')));
        this.mood = clamp(this.mood + 0.03);
      }
    } else {
      this.streak = 0;
      this.ui.toast(`You missed ${t}!`, 'bad');
      this.au.aww?.();
    }
  }
  // ---- chores
  add1(k) {
    const [name, icon, [x, z], to, wait] = CHORES[k];
    if (this.L.some(c => c.k === k)) return;
    if (k === 'bye' && !this.pals.length) return this.add1('dishes');
    const c = { k, name, icon, to, wait, t: 1 };
    if (to === 'friend') {
      if (!this.pals.length) return;
      c.pal = pickOne(this.pals);
    }
    if (k === 'wifi') this.v.glitch.visible = true;
    if (k === 'cat') this.v.cat.position.set(-0.7, 0.5, -5.3);
    if (k === 'popcorn') this.v.cook = 1;
    if (['door', 'guest'].includes(k)) this.au.tone(880, 0.25, { v: 0.12 });
    else if (k === 'popcorn') [0, 0.25, 0.5].forEach(t => this.after(t + 0.01, () => this.au.tone(1500, 0.1, { v: 0.09 })));
    const label = {
      popcorn: 'Take the popcorn',
      soda: 'Grab a cold drink',
      chips: 'Grab the chips',
      wifi: 'Restart the router',
      door: 'Pay for the pizza',
      cat: 'Move the cat',
      guest: 'Open the door',
      tune: 'Hold to tune the picture',
      order: 'Order dinner',
      trash: 'Bag it up',
      dishes: 'Wash up',
      clip: 'Hold to trim the clip',
      bye: 'Hug it out',
      hoop: 'Hold to shoot',
    }[k];
    c.s = this.spot({
      x,
      z,
      fx: x < -5 ? -1 : k === 'hoop' ? 1 : 0,
      fz: x < -5 || k === 'hoop' ? 0 : -1,
      r: 1.25,
      y: 1.8,
      first: 0.25,
      label: () => (this.job ? null : label),
      tap: () => this.take(c),
      hold: () => this.hold2(c),
    });
    this.L.push(c);
    this.pins();
  }
  hold2(c) {
    const k = c.k;
    if (k === 'tune' || k === 'clip')
      return {
        t: 1.6,
        green: 1,
        at: 0.72,
        w: 0.1,
        pose: k === 'clip' ? 'phone' : 'serve',
        done: (p, ok) => (ok ? this.finish(c) : this.ui.toast(p > 0.72 ? 'Too far, back up a little' : 'Not quite there', 'bad')),
      };
    if (k === 'hoop')
      return {
        t: 1,
        green: 1,
        at: 0.78,
        w: 0.1,
        pose: 'shoot',
        done: (p, ok) => this.toss(c, ok),
      };
    return null;
  }
  toss(c, ok) {
    const b = makeBall(0.07);
    this.v.group.add(b);
    this.ball = { b, t: 0, ok, x: this.x + 0.3, z: this.z };
    if (!ok) return;
    c.n = (c.n || 0) + 1;
    if (c.n >= 2) this.after(0.8, () => this.L.includes(c) && this.finish(c));
  }
  take(c) {
    if (c.k === 'cat') {
      this.v.cat.position.set(-5.6, 0, 1.6);
      return this.finish(c);
    }
    if (c.k === 'guest' || c.k === 'bye') return this.finish(c);
    // The chores that used to be one long press are small jobs of their own.
    const g = {
      wifi: { k: 'seq', title: 'Off and on again, in order', moves: ['Unplug', 'Count', 'Plug in', 'Wait'], n: 4, pose: 'serve' },
      dishes: { k: 'mash', title: 'Scrub both sides', label: 'Front', other: 'Back', n: 12, pose: 'desk' },
      order: { k: 'time', title: 'Tap each topping as it goes by', label: 'Add', n: 3, pose: 'phone' },
    }[c.k];
    if (g) return this.quiz(g, ok => this.L.includes(c) && (ok ? this.finish(c) : this.ui.toast('Not quite. Try again', 'bad')));
    this.job = c;
    if (c.k === 'popcorn') this.v.cook = 0;
    this.carry(THING[{ door: 'pizza' }[c.k] || c.k](), 0.02);
    this.act('serve', 0.35);
    this.au.click();
    this.pins();
  }
  finish(c = this.job) {
    this.job = null;
    if (this.load) {
      const o = this.load;
      this.carry(null);
      if (c.to === 'table') {
        o.position.set(-0.7 + (this.food % 4) * 0.46, 0.46, -2.4 + (this.food % 2) * 0.12);
        o.rotation.set(0, 0, 0);
        this.v.group.add(o);
        this.served ??= [];
        this.served.push(o);
        if (this.served.length > 4) this.served.shift().removeFromParent();
        this.food++;
      }
    }
    if (c.pal) c.pal.a.play('drink');
    if (c.k === 'wifi') this.v.glitch.visible = false;
    if (c.k === 'guest' && this.pals.length < 2) {
      const i = this.pals.length,
        a = this.v.actor(npc(34 + i * 9, i ? {} : { top: this.m.kits[0].court })),
        p = { a, x: i ? 1.12 : -1.12, z: -0.98 };
      a.at(-6.4, -2.1, Math.PI / 2);
      a.go(
        [
          [-2.6, -1.7],
          [p.x * 1.5, -1.62],
          [p.x, -1.4],
        ],
        2.4,
        () => {
          a.at(p.x, p.z, Math.PI);
          a.a.seated = true;
          a.a.seat = 0.5;
          a.play('sit');
        },
      );
      this.pals.push(p);
      this.palSpot(p);
    }
    if (c.k === 'bye') {
      const p = this.pals.pop();
      if (p) {
        this.unspot(p.s);
        p.a.a.seated = false;
        p.a.a.stop();
        p.a.at(p.x * 1.7, -1.7, Math.PI);
        p.a.go(
          [
            [p.x * 1.7, 0.2],
            [-4, 0.2],
            [-6.4, -2.1],
          ].slice(p.x < 0 ? 2 : 0),
          2.2,
          a => this.v?.drop(a),
        );
      }
    }
    if (['guest', 'bye', 'door', 'trash'].includes(c.k)) this.open1 = 1.4;
    this.mood = clamp(this.mood + 0.07);
    this.hit(
      {
        cat: 'The cat has moved on',
        wifi: 'Picture is back',
        guest: 'Welcome in',
        bye: 'See you next game',
        hoop: 'Two for two',
        tune: 'Crystal clear',
        order: 'Thirty minutes or so',
      }[c.k] || 'The room is happy',
      8 + Math.round(c.t * 7),
    );
    this.drop(c);
  }
  drop(c) {
    this.L = this.L.filter(q => q !== c);
    this.unspot(c.s);
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.L.map(c => {
        c.tag = this.tag(h('b', {}, c.icon), h('small', {}, c === this.job ? (c.to === 'friend' ? 'For your friend' : 'Bring it over') : c.name));
        const p = c === this.job && this.goalOf(c);
        return { pos: () => (p ? V.set(p.x, 1.7, p.z) : V.set(c.s.x, c.k === 'cat' ? 1.7 : 2.1, c.s.z)), node: c.tag.node };
      }),
    );
  }
  goalOf(c) {
    return c.to === 'friend' ? c.pal.s : c.to === 'door' ? this.sDoor : this.sTable;
  }
  end() {
    this.ph.dispose();
    super.end();
  }
  run(dt) {
    this.ph.update(dt);
    const S = this.S,
      v = this.v;
    this.app.tvMode = 0;
    if (this.app.pip) this.app.pip.style.display = 'none';
    // one number per possession, so each is called once
    if (S.poss !== this.po && S.phase !== 'tip') {
      if (this.call1 && this.call1.t !== S.poss) this.settle(false);
      this.po = S.poss;
      this.pid = (this.pid || 0) + 1;
    }
    if ((this.cT -= dt) < 0 && this.L.length < (this.live ? 2 : 3)) {
      const P = this.live ? (this.plan ??= [...shuffle(LIVE.slice(0, 3)), ...shuffle(LIVE.slice(3))]) : PLAN[this.key];
      this.add1(P[this.no++ % P.length]);
      this.cT = this.live ? 13 / this.rush : this.L.length < 2 ? 0.4 : 6;
    }
    for (const c of [...this.L]) {
      if (c === this.job || this.work?.s === c.s) continue;
      c.t -= (dt / c.wait) * this.rush * (this.live && S.phase !== 'live' ? 0.5 : 1);
      this.gauge(c.tag?.bar, c.t);
      if (c.t > 0) continue;
      this.mood = clamp(this.mood - 0.14);
      this.miss(
        { popcorn: 'The popcorn burned', wifi: 'It came back on its own, eventually', door: 'The pizza went next door', cat: 'The cat got bored' }[
          c.k
        ] || 'Too slow',
      );
      if (c.k === 'wifi') v.glitch.visible = false;
      if (c.k === 'cat') v.cat.position.set(-5.6, 0, 1.6);
      if (c.k === 'popcorn') v.cook = 0;
      this.drop(c);
    }
    this.open1 = Math.max(0, (this.open1 || 0) - dt);
    v.door.rotation.y += ((this.open1 || this.L.some(c => c.k === 'door' && c !== this.job) ? 1.2 : 0) - v.door.rotation.y) * Math.min(1, dt * 6);
    v.led.material.color.setHex(v.glitch.visible ? 0xff3a2a : 0x4ef08a);
    const b = this.ball;
    if (b) {
      b.t += dt / 0.7;
      const u = Math.min(1, b.t),
        tx = b.ok ? 6.7 : 6.8;
      b.b.position.set(b.x + (tx - b.x) * u, 1.7 + (1.95 - 1.7) * u + Math.sin(u * Math.PI) * 0.75, b.z + (1.1 + (b.ok ? 0 : 0.25) - b.z) * u);
      if (b.t > 1) b.b.position.y -= (b.t - 1) * 2.4;
      if (b.t > 1 && !b.d) {
        b.d = 1;
        b.ok ? this.au.swish() : this.au.rim();
      }
      if (b.t > 1.7) {
        b.b.removeFromParent();
        this.ball = null;
      }
    }
    this.mood = clamp(this.mood - dt * 0.0016);
    this.moodT = (this.moodT || 0) + this.mood * dt;
    const c = this.job || [...this.L].sort((p, q) => p.t - q.t)[0];
    this.aim = this.job ? this.goalOf(this.job) : c ? c.s : this.live && !this.sat ? this.sSit : null;
    const sub = this.live ? `Mood ${Math.round(this.mood * 100)}%  ·  Big plays ${this.seen}/${this.big}` : '';
    if (this.job)
      this.task(this.job.to === 'friend' ? 'Take it to your friend' : this.job.to === 'door' ? 'Take it outside' : 'Put it on the table', sub);
    else if (c) this.task(c.name, this.sat ? 'Get up, or gamble on one more play' : sub);
    else if (this.sat)
      this.task(this.canCall ? 'Will they score?' : this.call1 ? `You called ${this.call1.score ? 'a score' : 'a stop'}` : 'Enjoy the game', sub);
    else this.task(this.live ? 'Back to the couch' : 'Nearly there', sub);
  }
  want() {
    return this.sat ? null : this.aim;
  }
  camera(dt) {
    const cam = this.app.stage.camera,
      port = innerHeight > innerWidth,
      k = (this.ck = clamp((this.ck || 0) + (this.sat ? dt : -dt) * 2.2));
    super.camera(dt);
    if (k <= 0) return;
    const e = k * k * (3 - 2 * k),
      f = cam.fov;
    // Over your shoulders, with the whole TV in the picture.
    V.set(0, port ? 2.1 : 1.95, port ? 1.5 : 0.95);
    cam.position.lerp(V, e);
    const q = cam.quaternion.clone();
    cam.lookAt(0, port ? 1.5 : 1.45, -5.7);
    cam.quaternion.slerpQuaternions(q, cam.quaternion.clone(), e);
    cam.fov = f + ((port ? 62 : 40) - f) * e;
    cam.updateProjectionMatrix();
  }
  close() {
    this.app.tvMode = this.tv0;
    if (this.app.pip) this.app.pip.style.display = '';
    this.app.meter(null);
  }
  status() {
    return this.live ? `Called ${this.right}` : `${this.good} done`;
  }
  result() {
    if (!this.live)
      return {
        grade: this.grade(),
        lines: [
          ['Chores done', this.good],
          ['Missed', this.bad],
          ['Party mood', Math.round(this.mood * 100) + '%'],
        ],
      };
    const n = this.right + this.wrong,
      see = this.big ? this.seen / this.big : 1,
      mood = (this.moodT || 0) / Math.max(1, this.t);
    return {
      grade: clamp(see * 40 + (n ? this.right / n : 0) * 22 + clamp(n / 6) * 12 + clamp((mood - 0.25) / 0.5) * 26 - this.bad * 3, 0, 100),
      lines: [
        ['Big plays seen', `${Math.round(see * 100)}% (${this.seen} of ${this.big})`],
        ['Right calls', `${this.right} of ${n}`],
        ['Party mood', Math.round(mood * 100) + '%'],
        ['Chores missed', this.bad],
      ],
    };
  }
}
