// The recruiting scout. Three prospects a night: watch each one from the floor or the
// stands, write down what you really saw, then grade them. The report is only as good as
// your eyes, and other scouts are in the building after the same people.
import { h } from './ui.js';
import { Actor, coachSpec } from './people.js';
import { World, Body } from './world.js';
import { castOf } from './cast.js';
import { clamp } from './anim.js';
import { V, shuffle, userLook } from './shift.js';
import { abbr } from './data.js';

const GRADE = ['A: star', 'B: starter', 'C: bench', 'D: pass'];
// What a scout cares about, the ratings behind it, and how it shows up in a game.
const SKILL = {
  shoot: ['Shooting', r => (r.threePointer + r.midrange + r.catchShoot) / 3],
  pass: ['Passing', r => (r.passAccuracy + r.passVision + r.handling) / 3],
  guard: ['Defense', r => (r.perimeterDefense + r.contest + r.steal) / 3],
  board: ['Rebounding', r => (r.defensiveRebound + r.offensiveRebound + r.boxOut) / 3],
  legs: ['Athleticism', r => (r.speed + r.vertical + r.agility) / 3],
};
const grade4 = v => (v >= 86 ? 0 : v >= 77 ? 1 : v >= 68 ? 2 : 3);
const TESTS = [
  ['sprint', 'Time the sprint', { k: 'time', title: 'Stop the watch as they cross the line', n: 2, pose: 'whistle', label: 'Click' }, 'legs'],
  ['jump', 'Measure the jump', { k: 'time', title: 'Mark it at the top of the jump', n: 3, pose: 'point', label: 'Mark' }, 'legs'],
  [
    'shots',
    'Chart ten shots',
    {
      k: 'seq',
      title: 'Call each shot as it lands',
      moves: ['Make', 'Miss', 'Short', 'Long'],
      poses: ['point', 'noscore', 'fold', 'fold'],
      n: 6,
      t: 10,
    },
    'shoot',
  ],
  [
    'hands',
    'Run the passing drill',
    { k: 'seq', title: 'Feed the drill', moves: ['Chest', 'Bounce', 'Skip', 'Lob'], poses: ['throwT', 'throwT', 'throwT', 'throwT'], n: 5, t: 8 },
    'pass',
  ],
];
export class Scout extends World {
  // How the autopilot plays this one.
  pilot(P) {
    const c = this.show1,
      p = this.pro?.[this.k];
    if (!this.live || this.sub) return false;
    if (c) return (c.t < 3.8 && P.ready(0.6) && this.choice(c.opts.indexOf(c.k)), true);
    if (p.n > 2 && p.filed == null && P.ready(1)) return (this.down('skill'), true);
    // Somebody on the floor is worth more than somebody on the bench.
    if ((p.filed != null || !this.spotOf()) && P.ready(1.5)) {
      const i = this.pro.findIndex(q => q.filed == null && this.spotOf(q));
      if (i >= 0 && i !== this.k) this.choice(i);
    }
    return false;
  }
  setup() {
    if (!this.live) this.app.poseIdle();
    this.title = { pre: 'Pre-game workout', half: 'Work the hallway', post: 'File the report' }[this.key] || 'Watch the prospects';
    this.goal = this.live
      ? 'Stay close, keep your prospect in view, and note what they do.'
      : 'Follow the arrow and find out more about each prospect.';
    this.target = Math.max(3, Math.round(this.dur / (this.live ? 9 : 14)));
    this.timed = 1;
    this.out(castOf(this.app, 'scout').a, { lv: 'bowl', x: 2, z: 8.9 });
    const d = this.app.day;
    // The same three all night, one of them on the bench side of things.
    this.pro = d.pros ??= shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
      .slice(0, 3)
      .map(i => ({ t: i > 4 ? 1 : 0, r: i % 5, notes: {}, n: 0, filed: null }));
    this.k = this.pro.findIndex(p => p.filed == null);
    if (this.k < 0) this.k = 0;
    this.f = [];
    this.seenT = 0;
    this.cueT = 0;
    if (!this.live) this.stops();
    // A rival scout with a notebook works the same floor.
    this.rival = new Body(this, new Actor({ ...coachSpec(1, 0x5a4a3a), cache: 'rival' }), { lv: 'bowl', x: -6, z: 9 });
    this.rT = 4;
    this.pins();
  }
  man(p = this.pro[this.k]) {
    return this.app.sim.teams[p.t].roster[p.r];
  }
  name(p = this.pro[this.k]) {
    return this.man(p).name;
  }
  short(p) {
    return this.name(p).split(' ').pop();
  }
  // Where that player is on the floor right now, if they are on it.
  spotOf(p = this.pro[this.k]) {
    return this.S.pl.find(q => q.t === p.t && q.r === p.r);
  }
  worth(p, k) {
    return SKILL[k][1](this.man(p).r);
  }
  all(p) {
    return Object.keys(SKILL).reduce((a, k) => a + this.worth(p, k), 0) / 5;
  }
  jot(k, how) {
    const p = this.pro[this.k];
    p.notes[k] = (p.notes[k] || 0) + 1;
    p.n++;
    this.hit(`${how}: ${SKILL[k][0].toLowerCase()} looks ${['special', 'solid', 'average', 'shaky'][grade4(this.worth(p, k))]}`, 10);
    this.pins();
  }
  // Before the game and at the half people stand still long enough to be asked things.
  stops() {
    const K = this.m.kits,
      P = [
        [-7, 5.6],
        [0, 5.2],
        [7, 5.6],
      ];
    this.pro.forEach((p, i) => {
      const t = p.t ? this.app.sel.opp : this.app.sel.mine,
        a = new Actor({ ...userLook(this.app, p.r, t), uniform: { ...K[p.t], team: abbr(t) }, cache: null }),
        [x, z] = P[i];
      a.at(x, z, 0);
      a.hush = 1e9;
      a.play(['triple', 'hips', 'toetouch'][i]);
      this.m.group.add(a.root);
      const n = { a, p, i, x, z, did: 0 };
      this.f.push(n);
      n.s = this.spot({
        lv: 'bowl',
        x,
        z: z + 1.1,
        gy: 0,
        r: 1.4,
        y: 2.3,
        first: 0.4,
        label: () => this.what(n)?.[0],
        tap: () => this.what(n)?.[1](),
      });
    });
  }
  what(n) {
    const p = n.p,
      pick = () => ((this.k = n.i), this.pins());
    if (this.key === 'post') {
      if (n.did > 1) return null;
      if (!n.did)
        return [
          `Ask ${this.short(p)} one question`,
          () => {
            pick();
            n.a.play('talk');
            this.ask(
              {
                k: 'pick',
                title: `What do you ask ${this.name(p)}?`,
                card: [['You have', `${p.n} notes on them`]],
                opts: ['What did you learn tonight?', 'Why did you lose the ball?', 'How much do you want?'],
                ans: 0,
              },
              ok => {
                n.did = 1;
                ok ? this.hit('A real answer. That tells you plenty', 12) : this.miss('They closed up');
                p.n += ok ? 1 : 0;
                n.a.play(ok ? 'talk' : 'fold');
              },
            );
          },
        ];
      return [`Grade ${this.short(p)}`, () => (pick(), this.file(() => (n.did = 2)))];
    }
    const L = this.key === 'half' ? TESTS.slice(2) : TESTS,
      T = L[(n.did + n.i) % L.length];
    if (n.did >= 2) return null;
    return [
      `${T[1]}: ${this.short(p)}`,
      () => {
        pick();
        n.a.play({ sprint: 'jumpjoy', jump: 'rebound', shots: 'shoot', hands: 'throwT' }[T[0]]);
        this.ask({ ...T[2] }, ok => {
          n.did++;
          n.a.play('triple');
          ok ? this.jot(T[3], T[1]) : this.miss('Bad reading: it does not count');
        });
      },
    ];
  }
  // Put a grade on it. The notes narrow it down; a guess is a guess.
  file(done) {
    const p = this.pro[this.k],
      v = this.all(p),
      best = Object.keys(p.notes).sort((a, b) => this.worth(p, b) - this.worth(p, a)),
      fuzz = clamp(9 - p.n * 1.6, 1, 9);
    this.ask(
      {
        k: 'pick',
        t: 25,
        title: `${this.name(p)}, ${this.man(p).pos}`,
        card: [
          ['Your notes', p.n ? `${p.n}, says ${Math.round(v - fuzz)} to ${Math.round(v + fuzz)}` : 'None: you are guessing'],
          ['Best thing seen', best[0] ? SKILL[best[0]][0] : 'Nothing yet'],
          ['Scale', 'A 86+, B 77+, C 68+'],
        ],
        opts: GRADE,
        best: grade4(v),
      },
      (_, i) => {
        if (i == null) return;
        const off = Math.abs(i - grade4(v));
        p.filed = i;
        off
          ? off > 1
            ? this.miss(`Way off: that is a ${'ABCD'[grade4(v)]}`)
            : this.hit('Close enough: one grade out', 8)
          : this.hit('Dead on. The front office will love it', 22);
        this.app.day.scouted = (this.app.day.scouted || 0) + 1;
        done?.();
        const k = this.pro.findIndex(q => q.filed == null);
        if (k >= 0) this.k = k;
        this.pins();
      },
    );
  }
  controls() {
    const c = super.controls();
    if (this.sub || !this.live || !this.pro) return c;
    if (this.show1) return { ...c, choices: this.show1.opts.map(k => ({ icon: '✏️', label: SKILL[k][0] })) };
    c.choices ??= this.pro.map((p, i) => ({
      icon: p.filed == null ? '👀' : '✅',
      label: this.short(p),
      sub: p.filed == null ? `${p.n} notes` : 'Grade ' + 'ABCD'[p.filed],
      on: i === this.k,
    }));
    const p = this.pro[this.k];
    if (p.n > 2 && p.filed == null) c.slots.skill = `Grade ${this.short(p)}`;
    return c;
  }
  choice(i) {
    if (!this.sub && this.live && this.show1) {
      const c = this.show1,
        k = c.opts[i];
      if (!k) return;
      this.show1 = null;
      // Written down before the rival has found a pen.
      if (k === c.k && c.t > 3.4) {
        this.pts += 6;
        this.ui.toast('Ahead of the other scout', 'good');
      }
      return k === c.k ? this.jot(k, 'Noted') : this.miss(`That was ${SKILL[c.k][0].toLowerCase()}`);
    }
    if (super.choice(i) || !this.live || !this.pro[i]) return;
    this.k = i;
    this.au.click();
    this.pins();
  }
  down(s) {
    const p = this.pro[this.k];
    if (s === 'skill' && this.live && !this.sub && p.n > 2 && p.filed == null) return this.file();
    super.down(s);
  }
  // Close enough, and looking the right way.
  get watching() {
    const q = this.spotOf();
    if (!q || this.v || this.p.lv !== 'bowl') return false;
    const cam = this.app.stage.camera;
    V.set(q.x, 1.2, q.z).project(cam);
    return V.z < 1 && Math.abs(V.x) < 0.75 && Math.abs(V.y) < 0.9;
  }
  event(e) {
    super.event(e);
    if (!this.live || this.show1 || this.sub) return;
    const p = this.pro[this.k],
      me = i => i != null && this.S.pl[i]?.t === p.t && this.S.pl[i]?.r === p.r,
      k =
        e.k === 'score' && me(e.p) && e.kind !== 'ft'
          ? e.kind === 'dunk'
            ? 'legs'
            : 'shoot'
          : e.k === 'score' && me(e.ast)
            ? 'pass'
            : ['steal', 'block'].includes(e.k) && me(e.p)
              ? 'guard'
              : e.k === 'rebound' && me(e.p)
                ? 'board'
                : null;
    if (k) this.see(k);
  }
  see(k) {
    if (!this.watching) return this.ui.toast(`${this.short(this.pro[this.k])} did something and you missed it`, 'bad');
    this.show1 = { k, t: 5, opts: shuffle([k, ...shuffle(Object.keys(SKILL).filter(q => q !== k)).slice(0, 2)]) };
    this.ui.toast(`What did ${this.short(this.pro[this.k])} just show you?`);
    this.au.tone(760, 0.08, { v: 0.1 });
  }
  pins() {
    if (!this.live)
      return this.ui.pinSet(
        this.f.map(n => ({
          pos: new V.constructor(n.x, 2.45, n.z),
          node: this.tag(h('b', {}, `#${this.man(n.p).number} ${this.short(n.p)}`), h('small', {}, `${n.p.n} notes`)).node,
        })),
      );
    const p = this.pro[this.k];
    this.ui.pinSet([
      {
        pos: () => {
          const q = this.spotOf(p);
          return q ? V.set(q.x, 2.5 + (q.y || 0), q.z) : V.set(p.t ? 9 : -9, 2.2, -8.8);
        },
        node: this.tag(h('span', {}, `👀 ${this.short(p)}`), h('small', {}, p.filed == null ? `${p.n} notes` : 'Grade ' + 'ABCD'[p.filed])).node,
      },
    ]);
  }
  want() {
    if (this.v) return this.toward('hall');
    if (!this.live) return this.f.find(n => this.what(n))?.s || null;
    const q = this.spotOf();
    if (!q || this.watching) return null;
    return { lv: 'bowl', x: clamp(q.x * 0.8, -12, 12), z: 9.1, y: 1, gy: 0, r: 1 };
  }
  tick(dt) {
    this.f.forEach(n => n.a.update(dt));
    const R = this.rival;
    if ((this.rT -= dt) < 0) {
      this.rT = 5 + Math.random() * 6;
      R.to = { lv: 'bowl', x: -12 + Math.random() * 24, z: 9.1 };
    }
    if (!R.to || R.go(R.to, 1.8, dt, 0.4)) {
      R.go(R.p, 1, dt);
      R.a.play('fold', {}, true);
    }
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    const p = this.pro[this.k];
    if (!this.live) {
      const n = this.f.find(q => this.what(q));
      return this.task(n ? this.what(n)[0] : 'All three are in the book', `${this.pro.reduce((a, q) => a + q.n, 0)} notes so far`);
    }
    if (this.show1 && (this.show1.t -= dt) < 0) {
      this.show1 = null;
      this.miss('The moment passed: write faster');
    }
    const q = this.spotOf(),
      on = this.watching;
    // Good habits show without the ball too.
    if (on && this.S.phase === 'live' && p.filed == null && !this.show1 && !this.sub) {
      this.seenT += dt;
      if (this.seenT > 11) {
        this.seenT = 0;
        this.see(this.S.poss === p.t ? (Math.random() < 0.5 ? 'pass' : 'legs') : 'guard');
      }
    }
    this.task(
      this.pro.every(e => e.filed != null)
        ? 'All three graded'
        : this.show1
          ? 'What did you see?'
          : !q
            ? `${this.short(p)} is on the bench: watch another`
            : on
              ? `Watching ${this.short(p)}`
              : `Get ${this.short(p)} in view`,
      p.filed != null ? 'Pick the next prospect' : p.n > 2 ? 'Enough to put a grade on' : `${p.n} of 3 notes`,
    );
  }
  home() {}
  close() {
    this.f.forEach(n => n.a.dispose());
    this.rival.end();
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.pro.filter(p => p.filed != null).length} of 3 graded`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Notes taken', this.pro.reduce((a, p) => a + p.n, 0)],
        ['Prospects graded', this.pro.filter(p => p.filed != null).length],
        ['Bad reads', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}
