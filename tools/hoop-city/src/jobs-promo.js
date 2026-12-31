// Marketing: the whole building is the billboard. Hang banners, film fans, hand out
// samples, throw towels into the stands and walk sponsors to their seats.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, coachSpec, npcSpec } from './people.js';
import { M, rbox, add, cyl, sign } from './venues.js';
import { World, Body, place } from './world.js';
import { ringOf, SECTIONS, BANKS, PORTS } from './ring.js';
import { shuffle, pickOne } from './shift.js';
import { adSign, partners } from './sponsors.js';

const KIND = {
  banner: ['🪧', 'Hang a banner', 900],
  demo: ['🥤', 'Hand out samples', 700],
  clip: ['📱', 'Film the fans', 1500],
  towels: ['🧻', 'Throw rally towels', 1200],
  club: ['✍️', 'Sign up fans', 600],
  guest: ['🤝', 'Meet a sponsor', 2000],
};
export class Marketing extends World {
  setup() {
    if (!this.live) this.app.poseIdle();
    this.title = 'Marketing';
    this.goal = 'Get people talking. Follow the arrow, or pick your own route.';
    this.target = Math.max(4, Math.round(this.dur / 12));
    this.timed = 1;
    this.out(new Actor({ ...npcSpec(5), cache: 'promo', top: 0xd6336c, bottom: 0x20242c, outfit: 'casual' }), place('hall', 16, 1.6));
    this.f = [];
    this.fT = 0.2;
    this.no = Math.floor(Math.random() * 3);
    this.reach = 0;
    this.up1 = [];
    this.pal = new Body(
      this,
      new Actor({ ...npcSpec(3), cache: 'promo2', top: 0xd6336c, bottom: 0x20242c, outfit: 'casual' }),
      place('hall', 16.4, 2.4),
    );
    this.pal.name = pickOne(['Sam', 'Rosa', 'Kai', 'Priya']);
  }
  controls() {
    const c = super.controls();
    if (this.pal && !this.pal.job && this.f.some(q => q !== this.next && q.k !== 'guest')) c.slots.skill = `Send ${this.pal.name}`;
    return c;
  }
  down(s) {
    if (s !== 'skill') return super.down(s);
    const n = this.f.find(q => q !== this.next && !q.by && q.k !== 'guest');
    if (this.pal.job || !n) return;
    n.by = this.pal.name;
    this.pal.job = n;
    this.pal.k = 0;
    this.act('phone', 0.7);
    this.ui.toast(`${this.pal.name}: “On it”`, 'good');
    this.pins();
  }
  task1() {
    const u = ringOf(this.x, this.z).u * SECTIONS,
      wr = d => ((d + SECTIONS * 1.5) % SECTIONS) - SECTIONS / 2,
      by = (L, o) => shuffle(L).sort((p, q) => Math.abs(wr(p - u)) - Math.abs(wr(q - u)))[Math.min(L.length - 1, o)],
      aisles = [...Array(SECTIONS).keys()].filter(q => !BANKS.includes(q)),
      order = (this.order ??= shuffle(['banner', 'clip', 'demo', 'towels', 'club', 'guest'])),
      k = order[this.no++ % order.length],
      n = { k, t: 1, n: 0, by: null, who: [], g: new T.Group(), brand: partners(this.app.sel.home)[this.no % 10] },
      g = n.g,
      C = this.m.arena.color;
    let lv = 'hall',
      o = 17.4,
      i = 0,
      y = 1.5,
      p;
    if (k === 'banner') {
      i = by(PORTS, 1) + 2.35;
      o = 14.1;
      y = 2;
      const f = (n.cloth = adSign(n.brand, 2.6, 0.95));
      f.material.side = T.DoubleSide;
      f.position.set(0, 2.1, -0.2);
      f.scale.y = 0.08;
      g.add(f);
      for (const x of [-1.3, 1.3]) add(g, cyl(0.03, 0.03, 2.7, 14), M(0xc9ced6, 0.25, 0.9), x, 1.35, -0.2);
    } else if (k === 'demo') {
      i = by(aisles, 2) + 0.4;
      add(g, rbox(1.7, 0.9, 0.6, 0.03), M(C, 0.6), 0, 0.45, 0.75);
      add(g, rbox(1.8, 0.05, 0.7, 0.02), M(0xf2f4f7, 0.4), 0, 0.92, 0.75);
      for (let q = 0; q < 10; q++)
        add(g, cyl(0.035, 0.028, 0.09, 18), M(q % 2 ? 0xf2f4f7 : 0xd6336c, 0.5), -0.6 + (q % 5) * 0.3, 0.99, 0.65 + Math.floor(q / 5) * 0.2);
      const s = adSign(n.brand, 1.6, 0.4, { tag: '' });
      s.position.set(0, 0.5, 1.07);
      const s2 = s.clone();
      s2.position.z = 0.43;
      s2.rotation.y = Math.PI;
      g.add(s, s2);
      n.fans = 3;
    } else if (k === 'clip') {
      if (this.no % 2) {
        lv = 'bowl';
        o = 1.6;
        i = by(aisles, 1);
      } else i = by(aisles, 1) + 0.3;
      n.fans = 2;
    } else if (k === 'towels') {
      lv = 'bowl';
      o = 3.4;
      i = by(aisles, 2);
      add(g, rbox(0.5, 0.34, 0.36, 0.02), M(0xb98a55, 0.9), 0.5, 0.17, 0);
      for (let q = 0; q < 4; q++) add(g, rbox(0.4, 0.05, 0.28, 0.02), M(q % 2 ? 0xffffff : C, 0.95), 0.5, 0.36 + q * 0.05, 0);
    } else if (k === 'club') {
      i = by(aisles, 1) + 0.6;
      add(g, rbox(0.5, 1.5, 0.12, 0.03), M(0x15181d, 0.4), 0.9, 0.75, 0.2);
      const s = sign(['FAN CLUB', 'JOIN HERE'], 0.44, 0.7, '#d6336c');
      s.position.set(0.9, 1.05, 0.13);
      s.rotation.y = Math.PI;
      g.add(s);
      n.fans = 3;
    } else {
      i = by(aisles, 1) + 0.5;
      o = 16.4;
    }
    p = place(lv, o, i);
    if (this.f.some(q => q.p.lv === p.lv && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 3)) return;
    n.p = p;
    g.position.set(p.x, p.y, p.z);
    g.lookAt(p.x * 2, p.y, p.z * 2);
    this.m.group.add(g);
    if (k === 'guest') {
      n.body = new Body(this, new Actor({ ...coachSpec(1, 0x3a4356), cache: null }), p, 0);
      // Their seats are courtside. The way down is any aisle.
      n.to = { lv: 'bowl', x: [-9, 9][this.no % 2], z: 9, y: 0 };
    }
    for (let q = 0; q < (n.fans || 0); q++) {
      const a = npc(200 + this.no * 5 + q, q ? {} : { top: C }),
        s = (q - (n.fans - 1) / 2) * 0.85;
      // They face whoever is running the show.
      a.at(s, k === 'demo' ? 1.7 : 1.5, Math.PI);
      a.root.scale.multiplyScalar(1);
      if (lv === 'bowl') a.at(s, 0.75, Math.PI);
      g.add(a.root);
      if (k === 'clip') a.play(q % 2 ? 'jumpjoy' : 'dance1', {}, true);
      n.who.push(a);
    }
    const done = () => this.fixed(n);
    n.s = this.spot({
      lv,
      x: () => (n.led ? n.to.x : p.x),
      z: () => (n.led ? n.to.z : p.z),
      gy: p.y,
      r: 1.35,
      y,
      first: 0.2,
      label: () =>
        n.by
          ? null
          : k === 'demo'
            ? 'Hand out samples'
            : k === 'club'
              ? 'Sign them up'
              : k === 'guest'
                ? n.led
                  ? null
                  : 'Greet the sponsor'
                : { banner: 'Hold to raise the banner', clip: 'Hold to film', towels: 'Hold to throw' }[k],
      tap: () => {
        if (k === 'guest') {
          n.led = 1;
          n.s.lv = 'bowl';
          n.s.gy = 0;
          n.body.a.play('wave');
          this.act('highfive', 0.6);
          this.ui.toast('“Show me to my seats?” Walk them courtside');
          return this.pins();
        }
        // One pitch for the whole group, not the same button three times.
        this.ask(
          k === 'demo'
            ? { k: 'time', title: 'Hand them out as they reach for one', label: 'Here you go', n: 3, pose: 'serve' }
            : { k: 'aim', title: 'Hold the code in the frame', icon: '🔳', hold: 1.3, pose: 'phone' },
          ok => {
            if (!this.f.includes(n)) return;
            if (!ok) return this.ui.toast(k === 'demo' ? 'Dropped a cup. Pour more' : 'It did not scan', 'bad');
            n.who.forEach(a => a.play(k === 'demo' ? 'drink' : 'phone'));
            done();
          },
        );
      },
      hold: () => {
        if (!['banner', 'clip', 'towels'].includes(k)) return null;
        return {
          t: { banner: 1.5, clip: 2, towels: 1.1 }[k],
          green: 1,
          at: { banner: 0.82, clip: 0.85, towels: 0.72 }[k],
          w: 0.12,
          pose: { banner: 'handsup', clip: 'phone', towels: 'serve' }[k],
          tick: (dt, q) => {
            if (n.cloth) n.cloth.scale.y = Math.max(0.08, Math.min(1, q / 0.8));
          },
          stop: () => {
            if (n.cloth) n.cloth.scale.y = 0.08;
          },
          done: (q, ok) => {
            if (!ok)
              return this.ui.toast(
                {
                  banner: q > 0.8 ? 'Crooked, try again' : 'Not all the way up',
                  clip: q > 0.8 ? 'You missed the end of it' : 'Too short to post',
                  towels: q > 0.7 ? 'Way over their heads' : 'It did not reach them',
                }[k],
                'bad',
              );
            if (k === 'towels') {
              this.fling(n);
              if (++n.n < 2) return this.au.ok();
            }
            done();
          },
        };
      },
    });
    this.f.push(n);
    this.pins();
  }
  // Towels sail up into the seats and the section wakes up.
  fling(n) {
    this.act('throwT', 0.6);
    this.au.boom();
    const A = this.m.arena;
    A.exT = Math.min(1, A.exT + 0.35);
    A.hold = 2;
    const L = Math.hypot(this.x, this.z) || 1;
    for (let i = 0; i < 7; i++) {
      const m = new T.Mesh(rbox(0.3, 0.02, 0.2, 0.008), M(i % 2 ? 0xffffff : this.m.arena.color, 0.95));
      m.position.set(this.x, this.o.y + 1.6, this.z);
      this.m.group.add(m);
      this.up1.push({ m, t: 0, vx: (this.x / L) * (3 + i * 0.5) + (i - 3) * 0.5, vz: (this.z / L) * (3 + i * 0.5) + (i - 3) * 0.5, vy: 5.5 });
    }
  }
  fixed(n, pal) {
    if (!this.f.includes(n)) return;
    const [, , v] = KIND[n.k],
      // Different promos back to back keep people talking.
      fresh = !pal && n.k !== this.lastK && this.streak > 1,
      two = this.live && this.S.phase === 'timeout' ? 2 : 1;
    this.reach += Math.round(v * (0.7 + n.t * 0.5) * (fresh ? 1.25 : 1)) * two;
    if (!pal) this.lastK = n.k;
    if (pal) this.team = (this.team || 0) + 1;
    else
      this.hit(
        two > 1
          ? 'Timeout promo: double reach'
          : { guest: 'The sponsor is happy', clip: 'Posted. It is taking off', banner: 'Banner is up' }[n.k] || 'Nice work',
        10 + Math.round(n.t * 8) + (two - 1) * 8,
      );
    n.who.forEach(a => a.play('jumpjoy'));
    if (n.cloth) {
      n.cloth.scale.y = 1;
      n.keep = 1;
    }
    this.drop(n, 1.4);
  }
  drop(n, wait = 0) {
    this.f = this.f.filter(q => q !== n);
    this.unspot(n.s);
    if (this.pal?.job === n) this.pal.job = null;
    (this.done1 ??= []).push(n);
    const off = () => {
      n.who.forEach(a => a.dispose());
      n.who = [];
      n.body?.end();
      n.body = null;
      if (!n.keep) n.g.removeFromParent();
    };
    wait ? this.after(wait, off) : off();
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.v
        ? []
        : this.f
            .filter(n => (n.led ? n.body.p.lv : n.p.lv) === this.p.lv || n === this.next)
            .map(n => {
              n.tag = this.tag(
                h('span', {}, `${KIND[n.k][0]} ${n.led ? 'Sponsor, to courtside' : KIND[n.k][1]}`),
                n.by ? h('small', {}, n.by + ' has it') : null,
              );
              const b = n.body;
              return {
                pos: () => new T.Vector3(b ? b.p.x : n.p.x, (b ? b.p.y : n.p.y) + (n.k === 'banner' ? 3 : 2.2), b ? b.p.z : n.p.z),
                node: n.tag.node,
              };
            }),
    );
  }
  entered() {
    this.pins();
  }
  want() {
    return this.v ? null : this.next?.s;
  }
  tick(dt) {
    if ((this.fT -= dt) < 0 && this.f.length < 3) {
      this.task1();
      this.fT = this.f.length < 2 ? 0.4 : 8 / this.rush;
    }
    for (const n of [...this.f]) {
      n.who.forEach(a => a.update(dt));
      n.t -= (dt / (n.k === 'guest' ? 75 : 60)) * this.rush * (n.by ? 0.3 : 1);
      this.gauge(n.tag?.bar, n.t);
      if (n.body) {
        const p = n.body.p;
        if (n.led) {
          // Close behind you, on any level.
          const far = p.lv !== this.p.lv || Math.hypot(p.x - this.x, p.z - this.z) > 1.5;
          n.body.go(far && !this.v ? this.p : p, 5, dt, 0.4);
          if (p.lv === 'bowl' && Math.hypot(p.x - n.to.x, p.z - n.to.z) < 2.4) this.fixed(n);
        } else n.body.go(p, 1, dt);
      }
      if (n.t < 0) {
        this.miss({ guest: 'The sponsor walked off', clip: 'The moment passed' }[n.k] || 'Too late for that one');
        this.drop(n);
      }
    }
    for (const n of this.done1 || []) {
      n.who.forEach(a => a.update(dt));
      n.body?.go(n.body.p, 1, dt);
    }
    for (const q of [...this.up1]) {
      q.t += dt;
      q.vy -= 8 * dt;
      q.m.position.x += q.vx * dt;
      q.m.position.y += q.vy * dt;
      q.m.position.z += q.vz * dt;
      q.m.rotation.x += dt * 6;
      if (q.t > 1.5) {
        q.m.removeFromParent();
        this.up1.splice(this.up1.indexOf(q), 1);
      }
    }
    const cost = n =>
        (n.led ? -9 : 0) +
        (n.p.lv === this.p.lv ? 0 : 0.3) +
        Math.hypot(n.p.x - this.x, n.p.z - this.z) / 60 +
        n.t * 0.5 -
        (n === this.next ? 0.3 : 0),
      best = this.f.filter(n => !n.by).sort((a, b) => cost(a) - cost(b))[0];
    if (best !== this.next || this.lvl !== this.p.lv + !!this.v) {
      this.next = best;
      this.lvl = this.p.lv + !!this.v;
      this.pins();
    }
    const pal = this.pal;
    if (pal.job) {
      if (pal.go(pal.job.p, 3.6, dt, 0.8)) {
        pal.a.play('serve', {}, true);
        if ((pal.k += dt) > 3) this.fixed(pal.job, 1);
      }
    } else pal.go(pal.p, 1, dt);
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    const n = this.next;
    this.task(
      this.v ? 'Head back out' : n ? (n.led ? 'Walk the sponsor courtside' : KIND[n.k][1]) : 'All quiet',
      n && !this.v
        ? this.live && this.S.phase === 'timeout'
          ? 'Timeout: everything counts double'
          : n.p.lv === 'hall' && !n.led
            ? 'On the concourse'
            : 'Down in the bowl'
        : '',
    );
  }
  home() {}
  close() {
    [...this.f, ...(this.done1 || [])].forEach(n => {
      n.who.forEach(a => a.dispose());
      n.body?.end();
      n.g.removeFromParent();
    });
    this.up1.forEach(q => q.m.removeFromParent());
    this.pal.end();
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.reach.toLocaleString('en-US')} reached`;
  }
  result() {
    const d = this.app.day;
    // Word gets round: a fuller, louder building later on.
    d.crowd = Math.min(1, (d.crowd || 0) + this.good * 0.04);
    return {
      grade: this.grade(),
      lines: [
        ['Promos', this.good],
        ['Missed', this.bad],
        ['People reached', this.reach.toLocaleString('en-US')],
        ['Best streak', this.best],
      ],
    };
  }
}
