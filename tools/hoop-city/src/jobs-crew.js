// Arena crew: parking, gate, patrol, ushering, box office, control room and
// floor crew. You are on your feet for nearly all of it.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { Lot, Gate, Venue, car, M, rbox, add, cyl, glow, sign, room, tiles } from './venues.js';
import { SECTIONS, makeBall } from './arena.js';
import { PROP, panel2 } from './sets.js';
import { V, pickOne } from './shift.js';
import { Station } from './station.js';
import { Walk, Floor } from './walk.js';
import { Trail, drive } from './follow.js';
import { clamp } from './anim.js';
const VEST = { top: 0xd8ff2f, bottom: 0x20242c, cap: 0xff7a1f };
const BADGE = { top: 0x14181f, bottom: 0x14181f, cap: 0x14181f };

const CARS = [0xb02a2a, 0x2a4fa8, 0xe9ebee, 0x1d2025, 0x8b929b, 0x2f7a55, 0xd09a2c, 0x6b3a7a];
const newCar = () => car(pickOne(CARS), Math.random() < 0.5 ? 1 : 0);
const marshal = () => new Actor({ ...npcSpec(3), cache: 'marshal', top: 0xd8ff2f, bottom: 0x20242c, cap: 0xff7a1f, outfit: 'casual' });
const guard = () => new Actor({ ...npcSpec(1), cache: 'guard', top: 0x14181f, bottom: 0x14181f, cap: 0x14181f });

// ================= PARKING ==========================================================
const TAG = { general: '🅿️ General', access: '♿ Permit', ev: '🔌 Electric', drop: '🚕 Drop-off' };
export class ParkingIn extends Walk {
  setup() {
    this.title = 'Arrivals';
    this.goal = 'Lead cars from the gate to a bay in the right zone.';
    this.target = 7;
    const v = this.venue(new Lot(this.app.sel.home, this.m.arena.color, 'park'));
    this.roam(marshal(), {
      x: -12,
      z: -1.2,
      yaw: 0,
      box: [-16, -11.5, 17, 13],
      speed: 5.4,
      cam: { h: 9.4, d: 9.2, f: 46, k: 0.9, cz: 1, ahead: 1.4, lim: [-9.5, 9], port: 1.35 },
    });
    const big = this.app.tvSet(6.4);
    big.position.set(0, 4.6, -21.6);
    v.group.add(big);
    this.q = [];
    this.trail = new Trail(4.9);
    this.moves = [];
    this.st = [];
    this.sp = 0;
    for (const [i, s] of v.zones.general.slots.entries()) if (i % 4 === 1) this.fill(s);
    for (let i = 0; i < 2; i++) this.spawn();
    this.sGate = this.spot({
      x: -12.6,
      z: -2.6,
      fx: -1,
      r: 2,
      y: 1.9,
      label: () => (this.ready() ? (this.trail.list.length < 3 ? 'Follow me' : null) : null),
      tap: () => {
        const q = this.q.shift();
        q.lead = true;
        this.trail.list.push(q);
        if (this.trail.list.length === 3) this.led3 = 1;
        this.act('traffic', 0.8);
        this.au.whistle();
        this.pins();
      },
    });
    for (const [k, z] of Object.entries(v.zones))
      for (const s of z.slots)
        this.spot({
          x: s.x,
          z: s.z + (k === 'drop' ? 2 : 0),
          r: 1.9,
          y: 1.2,
          bay: s,
          k,
          label: () => (!s.car && this.trail.list.some(q => q.k === k) ? 'Park here' : null),
          tap: () => this.park(s, k),
        });
    this.pins();
    // Another marshal waves the easy ones straight into general parking.
    this.mate(VEST, {
      x: -10.6,
      z: -0.6,
      yaw: -Math.PI / 2,
      find: (now, m) => {
        const q = this.q[0],
          s = this.v.zones.general.slots.filter(b => !b.car).at(-1);
        if (!this.ready() || q.k !== 'general' || !s || (!now && this.q.length < 3)) return null;
        return {
          ok: () => this.q[0] === q && !s.car,
          steps: [
            {
              x: -12.2,
              z: -1.7,
              fx: -1,
              fz: -0.6,
              act: 'traffic',
              t: 1.3,
              do: () => {
                this.q.shift();
                s.car = q.c;
                this.moves.push({
                  c: q.c,
                  path: [
                    [s.x - 4.5, -4],
                    [s.x, s.z + (s.z < -4 ? 5.2 : -5.2)],
                    [s.x, s.z],
                  ],
                  s,
                  k: 'general',
                });
                m.helped();
                this.pins();
              },
            },
          ],
        };
      },
    });
  }
  ready() {
    return this.q[0] && this.q[0].c.position.x > -16.6;
  }
  fill(s) {
    const c = newCar();
    c.position.set(s.x, 0, s.z);
    c.rotation.y = s.ry;
    this.v.group.add(c);
    s.car = c;
  }
  spawn() {
    const free = Object.entries(this.v.zones)
      .filter(([, z]) => z.slots.some(s => !s.car))
      .map(([k]) => k);
    const k = pickOne(['general', 'general', 'access', 'ev', 'drop'].filter(x => free.includes(x))) || 'general',
      c = newCar();
    c.position.set(-34, 0, -4);
    this.v.group.add(c);
    this.q.push({ c, k, p: 1 });
  }
  pins() {
    const L = Object.values(this.v.zones).map(z => ({ pos: z.c, label: z.name, cls: 'area' }));
    for (const q of [this.q[0], ...this.trail.list])
      if (q) {
        q.tag = this.tag(h('span', {}, TAG[q.k]));
        L.push({ pos: () => V.copy(q.c.position).setY(2.7), node: q.tag.node });
      }
    this.ui.pinSet(L);
  }
  park(s, k) {
    const q = this.trail.list.find(c => c.k === k);
    this.trail.list = this.trail.list.filter(c => c !== q);
    s.car = q.c;
    this.act('traffic', 0.9);
    // Swing wide, then nose straight into the bay.
    const path =
      k === 'drop'
        ? [
            [s.x - 3.4, s.z],
            [s.x, s.z],
          ]
        : [
            [s.x, s.z + (q.c.position.z > s.z ? 5.4 : -5.4)],
            [s.x, s.z],
          ];
    this.moves.push({ c: q.c, path, s, k });
    this.hit('Parked', 10 + Math.round(q.p * 8));
    // The last few feet are yours: stop them on the line.
    this.quiz({ k: 'time', title: 'Back, back… and stop!', label: 'Stop!', n: 1, t: 5, pose: 'traffic' }, ok => {
      if (ok) {
        this.pts += 6;
        this.au.whistle();
        this.ui.toast('Dead center in the bay', 'good');
      } else this.ui.toast('Crooked, but it is in');
      if (!this.trail.list.length && this.led3) this.hit('Three cars, one trip', 12);
      if (!this.trail.list.length) this.led3 = 0;
    });
    this.pins();
  }
  run(dt) {
    this.sp -= dt;
    if (this.sp < 0 && this.q.length < 5) {
      this.spawn();
      this.sp = 5.5;
      this.pins();
    }
    this.q.forEach((q, i) => drive(q.c, -15.4 - i * 5.2, -4, dt, 9));
    this.trail.walk(this.x, this.z);
    this.trail.list.forEach((q, i) => {
      // Each car aims for the bumper of the one ahead, not a point it would cut across to.
      const [x, z] = this.trail.at(i);
      if (Math.hypot(x - q.c.position.x, z - q.c.position.z) > 0.5) drive(q.c, x, z, dt, 8);
    });
    const all = [this.q[0], ...this.trail.list].filter(Boolean);
    for (const q of all) {
      q.p -= (dt / (q.lead ? 40 : 26)) * this.rush;
      this.gauge(q.tag?.bar, q.p);
      if (q.p < 0) {
        this.miss('That driver gave up and left');
        this.q = this.q.filter(c => c !== q);
        this.trail.list = this.trail.list.filter(c => c !== q);
        this.moves.push({
          c: q.c,
          path: [
            [q.c.position.x + 4, -5],
            [42, -5],
          ],
          gone: 1,
        });
        this.pins();
      }
    }
    for (const m of [...this.moves]) {
      const [x, z] = m.path[0],
        d = drive(m.c, x, z, dt, m.gone ? 10 : m.path.length > 1 ? 6 : 3.4, !m.gone && m.path.length === 1);
      if (d < (m.path.length > 1 ? 0.7 : 0.1)) {
        m.path.shift();
        if (m.path.length) continue;
        this.moves = this.moves.filter(q => q !== m);
        if (m.gone) m.c.removeFromParent();
        else this.st.push(Object.assign(m, { t: { drop: 7, general: 50 }[m.k] || 32 }));
      }
    }
    for (const m of [...this.st])
      if ((m.t -= dt) < 0) {
        this.st = this.st.filter(q => q !== m);
        m.s.car = null;
        this.moves.push({
          c: m.c,
          path: [
            [m.s.x + 4, m.k === 'drop' ? -7 : -4.5],
            [42, -5],
          ],
          gone: 1,
        });
      }
    const f = this.trail.list[0];
    this.aim = f
      ? this.spots.filter(s => s.k === f.k && !s.bay.car).sort((a, b) => this.dist(a) - this.dist(b))[0]
      : this.ready()
        ? this.sGate
        : null;
    this.task(
      f
        ? `Lead them to ${{ general: 'general parking', access: 'an accessible bay', ev: 'a charging bay', drop: 'drop-off' }[f.k]}`
        : 'Collect the next car at the gate',
      f && this.trail.list.length < 3 && this.ready() ? 'You can lead up to three at once' : '',
    );
  }
  want() {
    return this.aim;
  }
  status() {
    return `${this.good} parked`;
  }
}

export class ParkingOut extends Walk {
  setup() {
    this.title = 'Exit traffic';
    this.goal = 'Run between the lanes and wave people home.';
    this.target = 20;
    const v = this.venue(new Lot(this.app.sel.home, this.m.arena.color, 'exit'));
    this.roam(marshal(), {
      x: 2.6,
      z: 0,
      yaw: 0,
      box: [-12, -2.6, 14, 1.9],
      speed: 5.4,
      cam: { h: 8.6, d: 9.6, f: 46, k: 0.5, cz: 0, ahead: -0.6, lim: [-5, 7], port: 1.35 },
    });
    const big = this.app.tvSet(6.4);
    big.position.set(0, 4.6, -21.6);
    v.group.add(big);
    this.go = -1;
    this.out = [];
    this.w = [0.1, 0.2, 0, 0.1];
    this.cross = [];
    this.walk = [];
    this.fT = 9;
    v.lanes.forEach(l => {
      // Whoever left early is already on the highway.
      for (let k = 0; k < Math.max(2, Math.round(4 * this.app.vibe.here)); k++) this.addCar(l, k);
    });
    if (this.app.vibe.here < 0.85) this.ui.toast('Many left early: shorter lines tonight');
    this.tags = ['North lot', 'Main lot', 'South lot', 'Crossing'].map(l => this.tag(h('span', {}, l)));
    this.ui.pinSet(this.tags.map((t, i) => ({ pos: i < 3 ? new T.Vector3(-7 + i * 7, 2.6, 4.6) : new T.Vector3(16.6, 2.4, -1.5), node: t.node })));
    for (let i = 0; i < 4; i++) this.ped();
    this.sp4 = [0, 1, 2, 3].map(i =>
      this.spot({
        x: i < 3 ? -7 + i * 7 + 2.7 : 12.4,
        z: i < 3 ? 1.2 : -2,
        fz: i < 3 ? 2 : -0.5,
        fx: i < 3 ? -1 : 1.5,
        r: 1.6,
        y: 1.9,
        label: () => (this.stall === i ? 'Push it!' : i < 3 ? 'Hold to wave out' : 'Hold for the crossing'),
        tap: () => {
          this.quiz({ k: 'mash', title: 'Rock it, then push!', label: 'Rock back', other: 'Push', n: 12, pose: 'lift' }, ok => {
            if (this.stall !== i) return;
            if (!ok) return this.ui.toast('It rolled back. Again!', 'bad');
            this.stall = null;
            this.flag?.removeFromParent();
            this.au.boom();
            this.hit('Running again', 12);
          });
        },
        hold: () =>
          this.stall === i
            ? null
            : {
                t: 1e9,
                pose: 'traffic',
                tick: () => (this.go = i),
                stop: () => (this.go = -1),
                done: () => {},
              },
      }),
    );
    // A second marshal covers a lane or the crossing while you work another.
    this.go2 = -1;
    this.mate(VEST, {
      x: 10.6,
      z: -0.6,
      find: (now, m) => {
        const i = [0, 1, 2, 3]
          .filter(k => k !== this.stall && k !== this.go && this.dist(this.sp4[k]) > 2 && this.w[k] > (now ? 0.1 : 0.42))
          .sort((a, b) => this.w[b] - this.w[a])[now ? 0 : 1];
        if (i == null) return null;
        const s = this.sp4[i];
        return {
          ok: () => this.go !== i && this.stall !== i,
          off: () => (this.go2 = -1),
          steps: [
            {
              x: s.x,
              z: s.z,
              fx: s.fx,
              fz: s.fz,
              act: 'traffic',
              t: 4,
              on: () => (this.go2 = i),
              do: () => ((this.go2 = -1), m.helped()),
            },
          ],
        };
      },
    });
  }
  addCar(l, k) {
    const c = newCar();
    c.rotation.y = Math.PI / 2;
    c.position.set(l.x, 0, 5.4 + k * 5.3 + (l.cars.length > k ? 6 : 0));
    this.v.group.add(c);
    l.cars.push(c);
  }
  ped() {
    const a = npc(300 + Math.floor(Math.random() * 60));
    a.at(14 + Math.random() * 1.6, 1.2 + this.walk.length * 0.9, Math.PI);
    this.v.actor(a);
    this.walk.push(a);
  }
  run(dt) {
    this.cds ??= [0, 0, 0, 0];
    this.cds.forEach((_, i) => (this.cds[i] -= dt));
    const L = this.v.lanes,
      open = i => this.go === i || this.go2 === i;
    if ((this.fT -= dt) < 0 && this.stall == null) {
      this.fT = 15;
      this.stall = Math.floor(Math.random() * 3);
      this.push = 6;
      this.flag = new T.Group();
      add(this.flag, new T.SphereGeometry(0.14, 20, 14), glow(0xff7a1f, 2.4));
      const c = L[this.stall].cars[0].position;
      this.flag.position.set(c.x, 1.75, c.z);
      this.v.group.add(this.flag);
      this.ui.toast('Breakdown! Tap quickly to push it', 'bad');
    }
    if (this.flag) this.flag.visible = this.t % 0.6 < 0.35;
    L.forEach((l, i) => {
      l.cars.forEach((c, k) => {
        const tz = 5.4 + k * 5.3,
          d = c.position.z - tz;
        if (d > 0.02) {
          const v = Math.min(6, d * 2);
          c.position.z -= v * dt;
          c.wheels.forEach(w => (w.rotation.z -= (v * dt) / 0.35));
        }
      });
      const f = l.cars[0];
      if (open(i) && this.cds[i] < 0 && f && f.position.z < 6) {
        l.cars.shift();
        this.out.push({ c: f, t: 0 });
        this.cds[i] = 0.95;
        this.addCar(l, 4);
        if (this.go === i) {
          this.good++;
          this.streak++;
          this.best = Math.max(this.best, this.streak);
          this.pts += 5;
          // Nobody left waiting while you wave: the whole lot starts to flow.
          if (this.streak % 6 === 0) {
            this.pts += 10;
            this.ui.toast(`${this.streak} cars without a jam`, 'good');
            this.w = this.w.map(v => Math.max(0, v - 0.15));
          }
        }
        this.w[i] = Math.max(0, this.w[i] - 0.3);
      }
      if (!open(i)) this.w[i] += (dt / (this.stall === i ? 15 : 26)) * this.rush;
    });
    if (!open(3)) this.w[3] += dt / 22;
    else if (this.cds[3] < 0 && this.walk.length) {
      const a = this.walk.shift();
      a.go(
        [
          [14.6 + Math.random(), -0.5],
          [14.6 + Math.random(), -11],
          [18, -17],
        ],
        2.6,
        q => this.v?.drop(q),
      );
      this.cds[3] = 0.4;
      this.w[3] = Math.max(0, this.w[3] - 0.28);
      this.cross.push(a);
      this.after(4.6, () => this.cross.splice(this.cross.indexOf(a), 1));
      this.after(2.2, () => this.ped());
      this.pts += 2;
    }
    for (const o of [...this.out]) {
      o.t += dt;
      const p = o.c.position,
        near = this.cross.some(a => a.root.position.z < 0.5 && a.root.position.z > -9) && p.x < 11 && p.x > 6;
      let v = near ? 0 : 8;
      if (this.out.some(q => q !== o && q.t > o.t && q.c.position.x - p.x < 5.4 && q.c.position.x > p.x && Math.abs(q.c.position.z - p.z) < 2))
        v = Math.min(v, 1);
      if (p.z > -1.5) p.z -= Math.min(v, 6) * dt;
      else if (p.z > -4.3 || o.c.rotation.y > 0.05) {
        o.c.rotation.y = Math.max(0, o.c.rotation.y - dt * 1.9);
        p.x += Math.cos(o.c.rotation.y) * v * 0.7 * dt;
        p.z -= Math.sin(o.c.rotation.y) * v * 0.7 * dt;
      } else p.x += v * dt;
      o.c.wheels.forEach(w => (w.rotation.z -= (v * dt) / 0.35));
      if (p.x > 42) {
        o.c.removeFromParent();
        this.out = this.out.filter(q => q !== o);
      }
    }
    this.w.forEach((w, i) => {
      this.gauge(this.tags[i].bar, 1 - w);
      if (w >= 1) {
        this.w[i] = 0.4;
        this.miss(i < 3 ? 'Horns! That lane waited too long' : 'Pedestrians are stuck');
      }
    });
    const i = this.stall ?? this.w.indexOf(Math.max(...this.w));
    this.task(this.stall != null ? 'Push the broken-down car' : i < 3 ? `${['North', 'Main', 'South'][i]} lot is backing up` : 'Let people cross');
    this.aim = this.sp4[i];
  }
  want() {
    return this.aim;
  }
  status() {
    return `${this.good} cars out`;
  }
  result() {
    return {
      grade: clamp(Math.round((this.good / (this.dur / 2.9)) * 90 - this.bad * 6 + 8), 0, 100),
      lines: [
        ['Cars cleared', this.good],
        ['Backups', this.bad],
      ],
    };
  }
}

// ================= SECURITY: GATE ===================================================
const BANNED = ['✂️', '🍾', '🔧', '🥁', '🎺', '🧨'];
export class GateShift extends Walk {
  setup() {
    this.title = 'Gate screening';
    this.goal = 'Check each guest, then act on what you find.';
    this.target = 9;
    const v = this.venue(new Gate(this.app.sel.home, this.m.arena.color)),
      g = v.group;
    const tv = this.app.tvSet(2.2);
    tv.position.set(5.6, 3, -10.8);
    const tv2 = this.app.tvSet(2.2);
    tv2.position.set(-5.6, 3, -10.8);
    g.add(tv, tv2);
    const desk = (x, text, col) => {
      add(g, rbox(1.9, 0.95, 0.7, 0.04), M(col, 0.5), x, 0.47, 1.6);
      add(g, rbox(2, 0.05, 0.8, 0.02), M(0xe9ebee, 0.3), x, 0.97, 1.6);
      const s = sign([text], 1.7, 0.36, '#11151c');
      s.position.set(x, 1.75, 1.3);
      g.add(s);
      for (const q of [-0.8, 0.8]) add(g, cyl(0.02, 0.02, 0.8, 10), M(0xc9ced6, 0.2, 0.9), x + q, 1.35, 1.3);
      const a = v.actor(npc(x > 0 ? 44 : 41, { top: this.m.arena.color }));
      a.at(x, 2.3, Math.PI);
      a.play('desk');
    };
    desk(-5.6, 'TICKET DESK', 0x2b4f86);
    desk(5.6, 'GUEST SERVICES', 0x2f7a55);
    add(g, rbox(1.4, 1, 0.6, 0.03), M(0x8d2723, 0.5), 0, 0.5, 2.2);
    const hs = sign(['ITEM CHECK'], 1.3, 0.3, '#5a1512');
    hs.position.set(0, 1.25, 1.95);
    g.add(hs);
    this.roam(guard(), {
      x: 0,
      z: 0.2,
      box: [-7, -0.95, 7, 3],
      blocks: [
        [-5.6, 1.7, 2, 0.8],
        [5.6, 1.7, 2, 0.8],
        [0, 2.2, 1.4, 0.6],
      ],
      speed: 4.2,
      cam: { h: 4, d: 5.2, f: 48, k: 0.4, cz: 0.4, ahead: 1.8, lim: [-3, 3], port: 1.4 },
    });
    this.trail = new Trail(0.95);
    this.seed = Math.floor(Math.random() * 60);
    this.L = [-3.4, 0, 3.4].map((x, i) => ({ x, i, g: null, t: i * 0.8, q: [] }));
    this.goal = 'Guests pick the shortest line. Check each one, then act on what you find.';
    this.inT = 0;
    this.L.forEach(l =>
      this.spot({
        x: l.x,
        z: -0.95,
        fz: -1,
        r: 1.25,
        y: 2.75,
        l,
        label: () => {
          const c = l.g;
          if (!c?.here || this.item) return null;
          return ['Hold to check', 'Take the item', 'Walk to ticket desk', 'Walk to guest services'][c.seen ? c.k : 0];
        },
        hold: () => (l.g.seen ? null : { t: 0.75, pose: 'wand', done: () => this.check(l) }),
        tap: () => this.deal(l),
      }),
    );
    this.sHold = this.spot({
      x: 0,
      z: 1.55,
      fz: 0.8,
      r: 1,
      y: 1.6,
      first: 0.2,
      label: () => (this.item ? 'Tag and store it' : null),
      tap: () => this.store(),
    });
    // A second guard screens too, and leaves anyone who needs walking somewhere to you.
    this.mate(BADGE, {
      x: 1.8,
      z: 0.9,
      find: (now, m) => {
        const L = this.L.filter(l => l.g?.here && !l.g.seen && !l.g.by).sort((a, b) => b.g.p - a.g.p),
          l = now ? L.at(-1) : L.length > 1 && L[0];
        if (!l) return null;
        const c = l.g;
        c.by = m.name;
        return {
          ok: () => l.g === c && !c.seen,
          off: () => (c.by = null),
          steps: [
            {
              x: l.x,
              z: -0.95,
              t: 1.4,
              act: 'wand',
              do: () => {
                c.seen = true;
                c.by = null;
                m.helped();
                if (!c.k) return (this.v.light(l.i, 0), this.enter(l));
                this.v.light(l.i, c.k === 1 ? 2 : 1);
                this.pins();
              },
            },
          ],
        };
      },
    });
    this.sTix = this.spot({ x: -5.2, z: 0.9, fz: 1, r: 1.3, y: 2.1, label: () => (this.led(2) ? 'Hand over' : null), tap: () => this.drop(2) });
    this.sInfo = this.spot({ x: 5.2, z: 0.9, fz: 1, r: 1.3, y: 2.1, label: () => (this.led(3) ? 'Hand over' : null), tap: () => this.drop(3) });
  }
  led(k) {
    return this.trail.list.find(a => a.k === k);
  }
  check(l) {
    const c = l.g;
    if (!c) return;
    c.seen = true;
    if (!c.k) {
      this.hit('Enjoy the game', 6 + Math.round(c.p * 5));
      this.v.light(l.i, 0);
      return this.enter(l);
    }
    this.v.light(l.i, c.k === 1 ? 2 : 1);
    this.au.tone(330, 0.16, { v: 0.12 });
    this.pins();
    if (c.k !== 1) return;
    // It beeped. Sweep slowly until you have found what set it off.
    c.seen = false;
    c.by = 'You';
    this.quiz({ k: 'aim', title: 'It beeped! Hold the wand over it', icon: '📟', hold: 1.1, pose: 'wand' }, ok => {
      if (l.g !== c) return;
      c.seen = true;
      if (ok) this.hit(`Found it: ${c.e}`, 6);
      else {
        this.miss(`${c.e} got past you`);
        this.enter(l);
      }
      this.pins();
    });
  }
  deal(l) {
    const c = l.g;
    if (c.k === 1) {
      this.item = c;
      this.carry(panel2(c.e), 0.12);
      this.enter(l);
      return this.pins();
    }
    this.trail.list.push(Object.assign(c.a, { k: c.k, p2: c.p }));
    this.v.light(l.i, 0);
    l.g = null;
    l.t = 1.2;
    this.pins();
  }
  enter(l) {
    const a = l.g.a;
    a.a.stop();
    a.go(
      [
        [l.x, 0.6],
        [l.x + (l.x ? 0 : 1.9), 5],
      ],
      2.6,
      q => this.v?.drop(q),
    );
    l.g = null;
    l.t = 1;
    this.after(0.6, () => this.v?.light(l.i, 0));
    this.pins();
  }
  store() {
    this.item = null;
    this.carry(null);
    this.act('serve', 0.5);
    this.hit('Item checked in', 14);
  }
  drop(k) {
    for (const a of this.trail.list.filter(q => q.k === k)) {
      this.trail.remove(a);
      this.hit(k === 2 ? 'Ticket sorted' : 'Looked after', 14);
      a.go(
        [
          [this.x + (k === 2 ? 1.4 : -1.4), 3.4],
          [this.x, 5],
        ],
        2.2,
        q => this.v?.drop(q),
      );
    }
  }
  pins() {
    this.ui.pinSet(
      this.L.filter(l => l.g?.here).map(l => {
        const c = l.g;
        c.tag = this.tag(h('span', {}, !c.seen ? '❔' : c.k === 1 ? `${c.e} not allowed` : c.k === 2 ? `🎟️ ${c.why}` : `“${c.why}”`));
        return { pos: new T.Vector3(l.x, 2.62, -2.2), node: c.tag.node };
      }),
    );
  }
  // People come in off the plaza and join whichever line is shortest.
  arrive1(dt) {
    if ((this.inT -= dt) > 0) return;
    this.inT = 1.1 + Math.random() * 1.5;
    const n = l => l.q.length + (l.g ? 1 : 0),
      most = { high: 4, med: 3, low: 2 }[this.app.q] || 3,
      l = [...this.L].sort((a, b) => n(a) - n(b) || Math.random() - 0.5)[0];
    if (n(l) >= most) return;
    const a = this.v.actor(npc(this.seed++));
    a.at(Math.random() - 0.5, -9.8, 0);
    a.on = -1;
    l.q.push(a);
  }
  // Everybody waiting stands one behind the other, and moves up when there is room.
  queues(dt) {
    this.arrive1(dt);
    for (const l of this.L)
      l.q.forEach((a, i) => {
        if (a.on === i) return void (a.path.length || a.play(['phone', 'fold', 'hips'][(i + l.i) % 3], {}, true));
        a.a.stop();
        const z = -3.2 - i * 0.85;
        a.go(
          a.on < 0
            ? [
                [l.x, -8.9],
                [l.x, z],
              ]
            : [[l.x, z]],
          2.6,
          q => (q.yaw = 0),
        );
        a.on = i;
      });
  }
  run(dt) {
    this.trail.walk(this.x, this.z);
    this.trail.people(4.6);
    this.queues(dt);
    for (const l of this.L) {
      if (!l.g) {
        if ((l.t -= dt) > 0 || !l.q.length || l.q[0].path.length) continue;
        const r = Math.random(),
          k = r < 0.4 ? 0 : r < 0.66 ? 1 : r < 0.84 ? 2 : 3,
          a = l.q.shift();
        a.a.stop();
        l.t = 1;
        l.g = {
          a,
          k,
          p: 1,
          e: pickOne(BANNED),
          why:
            k === 2
              ? pickOne(['already used', 'wrong date', 'not found'])
              : pickOne(['I can’t find my kids', 'Which way to the ramp?', 'I feel dizzy']),
        };
        a.go([[l.x, -2.35]], 2.4, q => {
          q.yaw = 0;
          l.g.here = true;
          this.pins();
        });
      } else if (l.g.here) {
        l.g.p -= (dt / 21) * this.rush;
        this.gauge(l.g.tag?.bar, l.g.p);
        if (l.g.p < 0) {
          this.miss('That line has stalled');
          l.g.p = 0.7;
        }
      }
    }
    const f = this.trail.list[0],
      l = this.L.filter(q => q.g?.here).sort((a, b) => a.g.p - b.g.p)[0];
    this.aim = this.item ? this.sHold : f ? (f.k === 2 ? this.sTix : this.sInfo) : l ? this.spots.find(s => s.l === l) : null;
    this.task(
      this.item
        ? 'Take it to item check'
        : f
          ? f.k === 2
            ? 'Lead them to the ticket desk'
            : 'Lead them to guest services'
          : l
            ? l.g.seen
              ? 'Sort out what you found'
              : 'Check the next guest'
            : 'More guests are coming',
    );
  }
  want() {
    return this.aim;
  }
  status() {
    return `${this.good} handled`;
  }
}

export const mop = () => {
  const g = new T.Group();
  add(g, cyl(0.014, 0.014, 1.35, 12), M(0xd9b98a, 0.6), 0, -0.25, 0.22, 0.55);
  add(g, rbox(0.62, 0.06, 0.14, 0.02), M(0xf2f4f6, 0.95), 0, -0.86, 0.6);
  return g;
};
const kit = () => {
  const g = new T.Group();
  add(g, rbox(0.36, 0.24, 0.16, 0.03), M(0xd8302a, 0.45), 0, 0.02, 0.08);
  add(g, rbox(0.14, 0.045, 0.01, 0.003), M(0xffffff, 0.5), 0, 0.03, 0.166);
  add(g, rbox(0.045, 0.14, 0.01, 0.003), M(0xffffff, 0.5), 0, 0.03, 0.167);
  return g;
};
const SPOTS = [
  [-12, 8.9],
  [-8, 9],
  [-4, 9],
  [4, 9],
  [8, 9],
  [12, 8.9],
  [15.4, 4.4],
  [15.4, -4.4],
  [-15.4, 4.4],
  [-15.4, -4.4],
];
export class Patrol extends Floor {
  setup() {
    const post = this.key === 'post';
    this.title = post ? 'Safe exit' : 'Floor patrol';
    this.goal = post ? 'Get everyone out safely.' : 'Trouble pops up around the court. Get there and fix it.';
    this.target = 7;
    if (post) this.m.arena.setFill(0.35);
    this.floor(guard(), { x: 2 });
    this.trail = new Trail(0.9);
    // Supply cart and help point, at opposite corners.
    const cart = new T.Group();
    add(cart, rbox(0.9, 0.5, 0.5, 0.04), M(0xe0a52f, 0.5), 0, 0.42, 0);
    for (const x of [-0.35, 0.35]) for (const z of [-0.2, 0.2]) add(cart, cyl(0.07, 0.07, 0.05, 18), M(0x15181d, 0.6), x, 0.08, z, Math.PI / 2);
    const k0 = kit();
    k0.position.set(0.22, 0.78, 0);
    const m0 = mop();
    m0.position.set(-0.28, 1.05, -0.35);
    cart.add(k0, m0);
    this.prop(cart, -15.3, 8.7);
    const help = new T.Group();
    add(help, rbox(1.1, 0.95, 0.5, 0.04), M(this.m.arena.color, 0.5), 0, 0.47, 0);
    const s = sign([post ? 'EXIT' : 'HELP POINT'], 1.2, 0.3, post ? '#1d7a45' : '#11151c');
    s.position.set(0, 1.75, 0);
    help.add(s);
    this.prop(help, 15.4, 8.9);
    this.cart = this.spot({
      x: -14.5,
      z: 8.6,
      fx: -0.8,
      r: 1.2,
      y: 1.7,
      label: () => (this.tool ? 'Put it back' : this.cur?.need ? `Take the ${this.cur.need === 'mop' ? 'mop' : 'first-aid kit'}` : null),
      tap: () => {
        this.tool = this.tool ? null : this.cur.need;
        this.carry(this.tool ? { mop, kit }[this.tool]() : null, this.tool === 'mop' ? 0.05 : 0);
        this.au.click();
      },
    });
    this.help = this.spot({
      x: 14.5,
      z: 8.7,
      fx: 0.8,
      r: 1.4,
      y: 2,
      label: () => (this.trail.list.length ? (post ? 'Show them out' : 'Hand over') : null),
      tap: () => {
        for (const a of [...this.trail.list]) {
          this.trail.remove(a);
          this.hit(post ? 'Safely out' : 'Reunited', 16);
          a.go(
            [
              [16, 8.9],
              [16, 12],
            ],
            2.6,
            () => this.part(a),
          );
        }
      },
    });
    this.inc = [];
    this.iT = 0.2;
    this.seed = 60;
    // Your partner takes whatever you are not heading for.
    this.mate(BADGE, {
      x: -13,
      z: 8.9,
      v: 3.4,
      find: (now, m) => {
        const L = this.inc.filter(n => n.k !== 'lost' && !n.by && (n !== this.cur || now) && this.dist(n) > 2.5).sort((a, b) => b.t - a.t),
          n = now ? L.at(-1) : this.inc.length > 1 && L[0];
        if (!n) return null;
        n.by = m.name;
        this.pins();
        return {
          ok: () => this.inc.includes(n),
          off: () => ((n.by = null), this.pins()),
          steps: [
            ...(n.need
              ? [{ x: this.cart.x, z: this.cart.z, fx: -1, t: 0.6, do: () => m.carry({ mop, kit }[n.need](), n.need === 'mop' ? 0.05 : 0) }]
              : []),
            {
              x: n.x,
              z: n.z,
              r: 0.5,
              fx: n.s.fx,
              fz: n.s.fz,
              t: 2,
              act: { spill: 'broom', faint: 'crouchwork', row: 'talk' }[n.k],
              tick: (dt, p) => n.m?.scale.set(1 - p, 0.7 * (1 - p), 1),
              do: () => (m.helped(), this.end1(n)),
            },
          ],
        };
      },
    });
  }
  spawn() {
    const post = this.key === 'post';
    const free = SPOTS.filter(p => !this.inc.some(n => n.x === p[0] && n.z === p[1]) && Math.hypot(p[0] - this.x, p[1] - this.z) > 3);
    const [x, z] = pickOne(free);
    const K = post ? ['lost', 'lost', 'spill', 'faint', 'row'] : ['spill', 'faint', 'lost', 'row'];
    const k = pickOne(K.filter(q => q !== this.lastK));
    this.lastK = k;
    const D = {
      spill: ['🥤 Spill', 'mop', 'Mop it up'],
      faint: ['🤕 Fan feels faint', 'kit', 'Hold to help'],
      lost: [post ? '🧭 Needs the exit' : '🧒 Lost child', null, 'Come with me'],
      row: ['🗣️ Seat dispute', null, 'Hold to calm them down'],
    }[k];
    const n = { k, x, z, t: 1, need: D[1], name: D[0], a: [] };
    const out = Math.abs(x) > 14.8 ? [Math.sign(x) * 0.55, 0] : [0, 0.55];
    if (k === 'spill') {
      n.m = new T.Mesh(
        new T.CircleGeometry(0.62, 40),
        new T.MeshStandardMaterial({ color: 0x5a2412, roughness: 0.05, transparent: true, opacity: 0.8 }),
      );
      n.m.rotation.x = -Math.PI / 2;
      n.m.scale.set(1, 0.7, 1);
      this.prop(n.m, x, z, 0.02);
    } else if (k === 'row')
      [-0.45, 0.45].forEach((q, i) => {
        const a = this.person(this.seed++, x + (out[0] ? out[0] : q), z + (out[1] ? out[1] : q), 0);
        a.face(x - (out[0] ? -out[0] : q), z - (out[1] ? -out[1] : q));
        a.root.rotation.y = a.yaw;
        a.play(i ? 'yell' : 'talk');
        n.a.push(a);
      });
    else {
      const a = this.person(this.seed++, x + out[0] * 0.6, z + out[1] * 0.6, 0, k === 'lost' && !post ? { scale: 0.62 } : {});
      a.play(k === 'faint' ? 'dejected' : 'wave');
      n.a.push(a);
    }
    n.s = this.spot({
      x,
      z,
      fx: out[0],
      fz: out[1],
      r: 1.35,
      y: k === 'lost' && !post ? 1.5 : 2,
      n,
      label: () => (n.need && this.tool !== n.need ? null : !n.need && this.tool ? null : D[2]),
      tap: () => {
        // Each kind of trouble is its own piece of work.
        const g = {
          spill: { k: 'mash', title: 'Mop it dry, left and right', label: 'Left', other: 'Right', n: 12, pose: 'broom' },
          faint: { k: 'fill', title: 'Sips of water. Slowly', label: 'Hold to pour', n: 2, pose: 'crouchwork' },
          row: { k: 'steer', title: 'Keep both of them calm', hold: 2.4, pose: 'talk' },
        }[k];
        if (g) {
          const won = { spill: 'Dry floor', faint: 'Feeling better', row: 'Peace restored' }[k];
          n.by = 'You';
          return this.quiz(g, ok => {
            n.by = null;
            if (!this.inc.includes(n)) return;
            ok ? this.fixed(n, won) : this.ui.toast({ spill: 'Still slippery', faint: 'Steady, try again', row: 'They are still arguing' }[k], 'bad');
          });
        }
        const a = n.a.pop();
        a.a.stop();
        this.trail.list.push(a);
        this.end1(n);
      },
    });
    this.inc.push(n);
    this.pins();
  }
  fixed(n, t) {
    this.hit(t, 10 + Math.round(n.t * 8));
    if (n.need) {
      this.tool = null;
      this.carry(null);
    }
    this.end1(n);
  }
  end1(n) {
    this.unspot(n.s);
    this.inc = this.inc.filter(q => q !== n);
    n.m?.removeFromParent();
    n.a.forEach(a => {
      a.a.stop();
      a.play('clap');
      this.after(1.2, () => this.part(a));
    });
    if (this.cur === n) this.cur = null;
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.inc.map(n => {
        n.tag = this.tag(h('span', {}, n.name), n.by && n.by !== 'You' ? h('small', {}, n.by + ' has it') : null);
        return { pos: new T.Vector3(n.x, 2.4, n.z), node: n.tag.node };
      }),
    );
  }
  tick(dt) {
    if ((this.iT -= dt) < 0 && this.inc.length < 4) {
      this.spawn();
      this.iT = 5.2 / this.rush;
    }
    for (const n of [...this.inc]) {
      n.t -= (dt / 27) * this.rush;
      this.gauge(n.tag.bar, n.t);
      if (n.t < 0) {
        this.miss('Took too long: ' + n.name.slice(3).toLowerCase());
        this.end1(n);
      }
    }
    const wet = this.qm && this.inc.find(n => n.k === 'spill' && n.by === 'You');
    if (wet) wet.m.scale.set(1 - this.qm.p * 0.9, 0.7 * (1 - this.qm.p * 0.9), 1);
    this.cur = this.inc.includes(this.cur) && !this.cur.by ? this.cur : this.inc.filter(n => !n.by).sort((a, b) => a.t - b.t)[0];
    const n = this.cur,
      led = this.trail.list.length;
    this.aim = led
      ? this.help
      : this.tool && !this.inc.some(q => q.need === this.tool)
        ? this.cart
        : n
          ? n.need && this.tool !== n.need
            ? this.cart
            : n.s
          : null;
    if (this.tool && n && n.need !== this.tool) this.aim = this.inc.find(q => q.need === this.tool)?.s || this.cart;
    this.task(
      led
        ? this.key === 'post'
          ? 'Lead them to the exit'
          : 'Take them to the help point'
        : !n
          ? 'All quiet. Watch the floor'
          : n.need && this.tool !== n.need
            ? `Fetch the ${n.need === 'mop' ? 'mop' : 'first-aid kit'} from the cart`
            : n.name.slice(3),
    );
  }
  close() {
    super.close();
    if (this.key === 'post') this.m.arena.setFill(this.app.day.fill);
  }
  status() {
    return `${this.good} handled`;
  }
}
// ---- late arrivals: walk groups to their section ---------------------------------------
export class Usher extends Floor {
  setup() {
    this.title = { pre: 'Doors open', half: 'Back to your seats' }[this.key] || 'Late arrivals';
    this.goal = this.live
      ? 'Lead groups to their section, seat them between plays, and sort out wrong seats.'
      : 'Lead each group to the section on their tickets.';
    this.gap = { pre: 4, half: 3.4 }[this.key] || 5.5;
    this.target = 7;
    this.floor(new Actor({ ...npcSpec(4), cache: 'usher', top: this.m.arena.color, bottom: 0x15171c, outfit: 'casual' }), { x: 12, z: 8.7 });
    this.trail = new Trail(0.95);
    this.sec = SPOTS.map(([x, z], i) => {
      const s = sign([String(101 + i * 2)], 0.8, 0.34, '#11151c', '#ffd34d'),
        side = Math.abs(x) > 14.8;
      const g = new T.Group();
      add(g, cyl(0.02, 0.02, 1.9, 10), M(0xc9ced6, 0.2, 0.9), 0, 0.95, 0);
      s.position.y = 1.95;
      g.add(s);
      this.prop(g, x + (side ? Math.sign(x) * 0.5 : 0), z + (side ? 0 : 0.5));
      return this.spot({
        x,
        z,
        r: 1.4,
        y: 2.3,
        n: 101 + i * 2,
        label: () => (this.trail.list.some(a => a.sec === 101 + i * 2) ? 'Seat them here' : null),
        tap: () => {
          const L = this.trail.list.filter(a => a.sec === 101 + i * 2);
          L.forEach((a, k) => {
            this.trail.remove(a);
            this.after(k * 0.25, () => a.go([[x + (side ? Math.sign(x) * 2.5 : 0), z + (side ? 0 : 2.5)]], 2.2, () => this.part(a)));
          });
          this.act('point', 0.8);
          // Good ushers wait for a whistle before walking people past the front row.
          const calm = this.live && this.S.phase !== 'live';
          this.hit(calm ? 'Seated between plays, nobody’s view blocked' : 'Enjoy the game', 10 + L.length * 2 + (calm ? 8 : 0));
          this.pins();
        },
      });
    });
    this.desk = [15.4, 8.2];
    this.wait = [];
    this.gT = 0;
    this.sIn = this.spot({
      x: 14.4,
      z: 8.6,
      fx: 0.8,
      r: 1.5,
      y: 2.2,
      first: 0.2,
      label: () => (this.wait[0]?.here && this.trail.list.length < 6 ? 'Follow me' : null),
      tap: () => {
        const g = this.wait.shift();
        this.trail.list.push(...g.a);
        this.act('point', 0.6);
        this.pins();
      },
    });
    this.seed = 90;
    // Another usher walks the next group round while you are away.
    this.trail2 = new Trail(0.95);
    this.mate(
      { top: this.m.arena.color, bottom: 0x15171c },
      {
        x: 13.2,
        z: 9,
        v: 3,
        find: (now, m) => {
          const g = this.wait[0];
          if (!g?.here || (!now && (this.wait.length < 2 || this.dist(this.sIn) < 3))) return null;
          const s = this.sec.find(q => q.n === g.sec),
            side = Math.abs(s.x) > 14.8;
          return {
            ok: () => this.wait[0] === g || this.trail2.list.includes(g.a[0]),
            steps: [
              {
                x: 14.2,
                z: 8.7,
                fx: 1,
                act: 'point',
                t: 0.8,
                do: () => {
                  if (this.wait[0] !== g) return;
                  this.wait.shift();
                  this.trail2.p = [];
                  this.trail2.list.push(...g.a);
                  this.pins();
                },
              },
              {
                x: s.x,
                z: s.z,
                r: 0.6,
                act: 'point',
                t: 1.4,
                do: () => {
                  for (const a of [...this.trail2.list]) {
                    this.trail2.remove(a);
                    a.go([[s.x + (side ? Math.sign(s.x) * 2.5 : 0), s.z + (side ? 0 : 2.5)]], 2.2, () => this.part(a));
                  }
                  m.helped();
                },
              },
            ],
          };
        },
      },
    );
  }
  // Every so often somebody sits in the wrong section and will not move until asked.
  mixup(dt) {
    if (this.key === 'pre') return;
    this.mT = (this.mT ?? 11) - dt;
    if (this.mT < 0 && !this.bad1) {
      const at = pickOne(this.sec.filter(s => Math.abs(s.x) < 14 && this.dist(s) > 3)),
        to = pickOne(this.sec.filter(s => s !== at));
      const a = this.person(this.seed++, at.x + 1.5, 9.45, Math.PI);
      a.play('fold');
      a.sec = to.n;
      const s = this.spot({
        x: at.x + 1.5,
        z: 8.7,
        fz: 1,
        r: 1.2,
        y: 2.3,
        first: 0.35,
        label: () => (this.trail.list.length < 6 ? 'Check their ticket' : null),
        tap: () => {
          this.act('point', 0.7);
          // Read it before you move anybody: now and then they are right and the complaint was wrong.
          const fine = Math.random() < 0.35,
            row = 2 + Math.floor(Math.random() * 7);
          if (this.qm) return;
          this.quiz(
            {
              k: 'pick',
              title: 'Right seat or wrong seat?',
              card: [
                ['Ticket', `Section ${fine ? at.n : a.sec}, row ${row}`],
                ['They are in', `Section ${at.n}, row ${row}`],
              ],
              opts: ['Leave them be', 'Move them'],
              ans: fine ? 0 : 1,
            },
            ok => {
              if (this.bad1?.a !== a) return;
              this.unspot(s);
              this.bad1 = null;
              this.mT = 16;
              a.a.stop();
              if (fine) {
                this.after(1.5, () => this.part(a));
                ok ? this.hit('Right seat all along. Sorry to bother you', 12) : this.miss('That was their seat');
              } else if (ok) {
                this.trail.list.push(a);
                this.hit(`Their seats are in ${a.sec}`, 8);
              } else {
                this.miss('The people who paid for that seat complained');
                this.part(a);
              }
              this.pins();
            },
          );
        },
      });
      this.bad1 = { s, a, p: 1 };
      this.pins();
    }
    const b = this.bad1;
    if (!b) return;
    b.p -= (dt / 24) * this.rush;
    this.gauge(b.tag?.bar, b.p);
    if (b.p < 0) {
      this.miss('The people who paid for that seat complained');
      this.unspot(b.s);
      this.part(b.a);
      this.bad1 = null;
      this.mT = 14;
      this.pins();
    }
  }
  pins() {
    const L = [];
    if (this.bad1) {
      const b = this.bad1;
      b.tag = this.tag(h('span', {}, '🎫 Wrong seat'));
      L.push({ pos: () => V.copy(b.a.root.position).setY(2.3), node: b.tag.node });
    }
    const g = this.wait[0];
    if (g) {
      g.tag = this.tag(h('span', {}, `🎟️ Section ${g.sec}`));
      L.push({ pos: () => V.copy(g.a[0].root.position).setY(2.3), node: g.tag.node });
    }
    const led = [...new Set(this.trail.list.map(a => a.sec))];
    for (const s of led)
      L.push({ pos: () => V.copy(this.trail.list.find(a => a.sec === s)?.root.position || V.set(0, -9, 0)).setY(2.3), label: '🎟️ ' + s, cls: 'hot' });
    this.ui.pinSet(L);
  }
  tick(dt) {
    this.trail2.walk(this.mates[0].x, this.mates[0].z);
    this.trail2.people(3.6);
    if ((this.gT -= dt) < 0 && this.wait.length < 2) {
      this.gT = this.gap;
      const sec = pickOne(this.sec.filter(s => Math.abs(s.x - 14) > 3)).n,
        n = 1 + Math.floor(Math.random() * 3);
      const g = { sec, p: 1, a: [] };
      for (let i = 0; i < n; i++) {
        const a = this.person(this.seed++, 15.6, 12 + i, Math.PI);
        a.sec = sec;
        a.go([[15.6 - (i % 2) * 0.7, 8.8 - i * 0.25]], 2.4, () => (g.here = true));
        g.a.push(a);
      }
      this.wait.push(g);
      this.pins();
    }
    const g = this.wait[0];
    if (g?.here) {
      g.p -= (dt / 26) * this.rush;
      this.gauge(g.tag?.bar, g.p);
      if (g.p < 0) {
        this.miss('They wandered off on their own');
        this.wait.shift();
        g.a.forEach(a => a.go([[15.6, 13]], 2.4, () => this.part(a)));
        this.pins();
      }
    }
    this.mixup(dt);
    const f = this.trail.list[0];
    this.aim = f ? this.sec.find(s => s.n === f.sec) : this.bad1 ? this.bad1.s : g?.here ? this.sIn : null;
    this.task(
      f
        ? `Lead them to section ${f.sec}`
        : this.bad1
          ? 'Someone is in the wrong seat. Check their ticket'
          : g
            ? 'A group is waiting at the entrance'
            : 'More people are on the way',
    );
  }
  status() {
    return `${this.good} groups`;
  }
}
// ---- box office: seat each party on the bowl -------------------------------------------
export class BoxOffice extends Station {
  setup() {
    this.title = 'Box office';
    this.goal = 'Drag each party to seats they will love and can afford.';
    this.target = 8;
    this.app.poseIdle();
    this.m.arena.setFill(this.app.day.fill * 0.6);
    this.open();
    const A = this.m.arena,
      mid = s => {
        const L = A.seats.filter(q => q.sec === s),
          q = L[Math.floor(L.length * 0.4)];
        return new T.Vector3(q.x, q.y + 0.8, q.z);
      };
    // Pick sections on the far side, where the camera can see them.
    const far = t =>
      [...Array(SECTIONS).keys()]
        .map(i => i + t * SECTIONS)
        .filter(s => A.seats.some(q => q.sec === s))
        .map(s => ({ s, p: mid(s) }))
        .filter(q => q.p.z < -4)
        .sort((a, b) => a.p.x - b.p.x);
    const lo = far(0),
      hi = far(1),
      at = (L, k) => L[Math.round((L.length - 1) * k)];
    this.Z = [
      { n: 'Upper bowl', c: 28, w: 'cheap', say: ['“Cheapest seats, please.”', '“We just want to be in the building.”'], ...at(hi, 0.35) },
      { n: 'Family zone', c: 45, w: 'family', say: ['“Two kids, quick exits.”', '“Somewhere calm for the little ones.”'], ...at(hi, 0.72) },
      { n: 'Lower bowl', c: 85, w: 'close', say: ['“Close enough to hear them.”', '“A great view, not front row.”'], ...at(lo, 0.25) },
      { n: 'Courtside', c: 240, w: 'best', say: ['“Money is no object tonight.”', '“It’s our anniversary. The best you have.”'], ...at(lo, 0.68) },
    ];
    this.Z[3].p = new T.Vector3(7.5, 1.1, -9.6);
    this.left = [40, 30, 26, 8];
    this.Z.forEach((z, i) =>
      this.hands.drop({
        at: z.p,
        r: 84,
        take: () => true,
        put: () => this.sell(i),
      }),
    );
    this.rev = 0;
    this.next();
  }
  next() {
    // A sold-out area gets a held-back block released, so there is always somewhere to send them.
    this.left.forEach((q, k) => q < 4 && Math.random() < 0.35 && (this.left[k] += 12));
    const open = [0, 1, 2, 3].filter(k => this.left[k] >= (k === 3 ? 2 : 4));
    if (!open.length) open.push(0) && (this.left[0] += 20);
    const i = pickOne(open),
      n = i === 3 ? 2 : 1 + Math.floor(Math.random() * 4),
      g = new T.Group();
    this.who?.forEach(a => a.dispose());
    this.who = [...Array(n)].map((_, k) => {
      const a = npc(Math.floor(Math.random() * 90));
      a.at((k - (n - 1) / 2) * 0.62, 0, 0);
      a.play(['wave', 'talk', 'clap', 'phone'][k % 4]);
      g.add(a.root);
      return a;
    });
    g.scale.setScalar(1.5);
    g.position.set(0, 6.4, 13.6);
    this.m.group.add(g);
    this.g?.removeFromParent();
    this.g = g;
    this.p = { i, n, p: 1, b: Math.round((this.Z[i].c * n * (1.05 + Math.random() * 0.25)) / 5) * 5 };
    this.hands.remove(this.tk);
    this.tk = this.hands.add({ obj: g, grab: true, r: 95, y: 1.2 });
    this.tg = this.tag(
      h('span', {}, pickOne(this.Z[i].say)),
      h('span', { style: 'display:block;color:#ffd34d' }, `Party of ${n}, $${this.p.b} to spend`),
    );
    this.pins();
    this.task('Drag the party to the right seats');
  }
  pins() {
    this.ui.pinSet([
      ...this.Z.map((z, i) => ({
        pos: z.p.clone().add(new T.Vector3(0, 1.6, 0)),
        label: `${z.n}  $${z.c * this.p.n} for ${this.p.n}, ${this.left[i]} left`,
        cls: this.left[i] >= this.p.n && z.c * this.p.n <= this.p.b ? 'area' : '',
      })),
      // Across the legs: clear of the price tags behind and of the bottom of the screen.
      { pos: () => V.copy(this.g.position).add(new T.Vector3(0, 0.55, 0)), node: this.tg.node },
    ]);
  }
  sell(i) {
    const z = this.Z[i],
      q = this.p,
      c = z.c * q.n;
    if (c > q.b) {
      this.miss(`$${c} is over their budget`);
      return false;
    }
    if (this.left[i] < q.n) {
      this.ui.toast(`${z.n} is sold out`, 'bad');
      return false;
    }
    this.left[i] -= q.n;
    this.seated = (this.seated || 0) + 1;
    this.rev += c;
    // Emptying a row in one go is worth something to the building.
    if (q.n === 4) this.pts += 4;
    this.au.cash();
    this.m.arena.highlight(z.s);
    this.after(0.9, () => this.m.arena.highlight(null));
    i === q.i
      ? this.hit(`Sold ${q.n}, $${c}`, 14)
      : ((this.good += 0.5), (this.bad += 0.25), (this.streak = 0), (this.pts += 4), this.ui.toast('Sold, but not what they pictured'));
    this.next();
  }
  run(dt) {
    this.who.forEach(a => a.update(dt));
    this.p.p -= (dt / 17) * this.rush;
    this.gauge(this.tg.bar, this.p.p);
    if (this.p.p < 0) {
      this.miss('They left the window');
      this.next();
    }
  }
  view() {
    const port = innerHeight > innerWidth;
    return [[0, 11.5, port ? 24 : 20.5], [0, 3.4, -6], port ? 58 : 50, 4];
  }
  hint() {
    return this.p && { a: this.hands.where(this.tk, new T.Vector3()), b: this.Z[this.p.i].p, how: 'drag' };
  }
  close() {
    this.who.forEach(a => a.dispose());
    this.g.removeFromParent();
    this.m.arena.highlight(null);
    this.app.poseClear();
  }
  status() {
    return `$${this.rev}`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Parties seated', this.seated || 0],
        ['Lost', Math.floor(this.bad)],
        ['Gate revenue', '$' + this.rev],
      ],
    };
  }
}

// ================= OPERATIONS =======================================================
export class Control extends Venue {
  constructor(club, color, tv) {
    super(club);
    const g = this.group,
      st = M(0x6b7787, 0.45, 0.35),
      dk = M(0x171b21, 0.6);
    room(g, 13, 10, 4, new T.MeshStandardMaterial({ map: tiles('#8a929c', '#7f8791'), roughness: 0.4 }), M(0x56677c, 0.85), -1);
    for (const x of [-3.5, 0, 3.5]) add(g, rbox(2.2, 0.04, 0.3, 0.01), glow(0xf2f6ff, 1.9), x, 3.9, -2.5);
    const t = tv(3.6);
    t.position.set(0, 2.6, -5.9);
    g.add(t);
    add(g, rbox(13, 0.12, 0.06, 0.02), glow(color, 1.3), 0, 3.85, -5.95);
    this.st = {};
    const lamp = (x, y, z) => add(g, new T.SphereGeometry(0.09, 20, 14), new T.MeshBasicMaterial({ color: 0x2fdc7a }), x, y, z);
    const put = (k, x, z, name, w, hh, d) => {
      add(g, rbox(w, hh, d, 0.04), st, x, hh / 2, z);
      const s = sign([name], 1.15, 0.24, '#0f1318', '#cfe2f5');
      s.position.set(x, hh + 0.42, z + (z < -2 ? d / 2 : 0));
      g.add(s);
      this.st[k] = { x, z, w, d, hh, lamp: lamp(x, hh + 0.14, z) };
    };
    put('power', -4.9, -4.6, 'POWER', 1.4, 1.9, 0.5);
    put('air', -2.6, -5.1, 'CLIMATE', 1.3, 1.3, 0.6);
    put('sound', 2.6, -5.1, 'SOUND', 1.3, 1.6, 0.6);
    put('water', 4.9, -4.6, 'WATER', 1.4, 1.3, 0.6);
    put('light', -5.2, 0.4, 'LIGHTING', 1.2, 0.95, 0.9);
    put('radio', 5.2, 0.4, 'RADIO', 1.2, 0.95, 0.9);
    this.sw = [...Array(6)].map((_, i) => add(g, rbox(0.12, 0.24, 0.07, 0.02), M(0xe9ebee, 0.4), -5.35 + i * 0.18, 1.3, -4.32));
    this.dial = new T.Group();
    add(this.dial, cyl(0.2, 0.2, 0.06, 34), M(0xdfe4ea, 0.3, 0.5), 0, 0, 0, Math.PI / 2);
    add(this.dial, rbox(0.03, 0.17, 0.03, 0.008), M(0xd8302a, 0.4), 0, 0.09, 0.04);
    this.dial.position.set(-2.6, 0.95, -4.78);
    g.add(this.dial);
    this.wheel = new T.Group();
    add(this.wheel, new T.TorusGeometry(0.21, 0.025, 12, 36), M(0xd8302a, 0.4));
    for (let i = 0; i < 4; i++) add(this.wheel, rbox(0.4, 0.025, 0.025, 0.008), M(0xd8302a, 0.4), 0, 0, 0, 0, 0, (i * Math.PI) / 4);
    this.wheel.position.set(4.9, 0.95, -4.25);
    g.add(this.wheel);
    for (let i = 0; i < 3; i++) add(g, cyl(0.055, 0.055, 1.7, 18), M(0x4a7fb5, 0.35, 0.6), 4.55 + i * 0.35, 2.1, -5.4);
    this.eq = [...Array(9)].map((_, i) => add(g, rbox(0.07, 0.5, 0.03, 0.006), glow(0x4bffa0, 1.4), 2.2 + i * 0.1, 0.95, -4.78));
    this.fad = [...Array(5)].map((_, i) => add(g, rbox(0.09, 0.05, 0.05, 0.012), M(0xffd34d, 0.4), -5.55 + i * 0.17, 0.98, 0.4));
    add(g, rbox(0.4, 0.16, 0.2, 0.03), dk, 5.2, 1.03, 0.4);
    add(g, cyl(0.008, 0.008, 0.6, 8), dk, 5.36, 1.35, 0.35);
    // spares cupboard
    add(g, rbox(1.5, 0.9, 0.6, 0.03), M(0x8d6a45, 0.6), 0, 0.45, 2.6);
    for (let i = 0; i < 4; i++) add(g, rbox(0.12, 0.2, 0.12, 0.02), M([0xe0a52f, 0x2f8fd8][i % 2], 0.4), -0.5 + i * 0.33, 1, 2.6);
  }
}
const FAULT = {
  power: ['Breakers tripped', 'fuse'],
  air: ['Bowl is overheating', null],
  sound: ['Speakers are out', null],
  water: ['Burst pipe', 'wrench'],
  light: ['Court lights are dim', null],
  radio: ['Crew is calling', null],
};
export class ControlRoom extends Walk {
  setup() {
    this.title = this.key === 'pre' ? 'Building open' : 'Control room';
    this.goal = 'Run to each alarm and fix it by hand.';
    this.target = 9;
    const v = this.venue(new Control(this.app.sel.home, this.m.arena.color, w => this.app.tvSet(w)));
    this.roam(new Actor({ ...npcSpec(3), cache: 'ops', top: 0x2b4f86, bottom: 0x20242c, cap: 0xe9ebee, outfit: 'casual' }), {
      x: 0,
      z: -1.4,
      box: [-6, -5, 6, 2.4],
      blocks: Object.values(v.st)
        .map(s => [s.x, s.z, s.w, s.d])
        .concat([[0, 2.6, 1.5, 0.6]]),
      speed: 4.6,
      cam: { h: 4.7, d: 5.6, f: 48, k: 0.6, cz: -1.8, ahead: 1.2, lim: [-2.4, 2.4], port: 1.4 },
    });
    this.f = [];
    this.fT = 0.3;
    this.sSp = this.spot({
      x: 0,
      z: 1.95,
      fz: 0.8,
      r: 1,
      y: 1.6,
      label: () => {
        const n = this.need();
        return this.tool ? 'Put it back' : n ? `Take a ${n}` : null;
      },
      tap: () => {
        this.tool = this.tool ? null : this.need();
        this.carry(this.tool ? this.gear(this.tool) : null);
        this.au.click();
      },
    });
    for (const [k, s] of Object.entries(v.st)) {
      const side = s.z > -2;
      this[k] = this.spot({
        x: s.x + (side ? -Math.sign(s.x) * 1.05 : 0),
        z: s.z + (side ? 0 : 0.8),
        fx: side ? Math.sign(s.x) : 0,
        fz: side ? 0 : -1,
        r: 1.05,
        y: s.hh + 0.7,
        label: () => {
          const n = this.f.find(q => q.k === k);
          if (!n || (n.need && this.tool !== n.need) || (!n.need && this.tool)) return null;
          return {
            power: 'Reset the breakers',
            air: 'Hold to set the dial',
            sound: 'Restart the amp',
            water: 'Hold to turn the valve',
            light: 'Hold to raise the lights',
            radio: 'Answer the radio',
          }[k];
        },
        tap: () => {
          const n = this.f.find(q => q.k === k),
            g = {
              power: { k: 'seq', title: 'Reset them in the order they tripped', moves: ['Court', 'Stands', 'Kitchen', 'Signs'], n: 4 },
              sound: { k: 'time', title: 'Bring the amp back on the beat', label: 'Reset', n: 2 },
              radio: {
                k: 'sort',
                title: 'Who do you send?',
                moves: ['Electrician', 'Plumber', 'Cleaners'],
                n: 3,
                items: [
                  ['“Lights are out in 112”', 0],
                  ['“The scoreboard is dark”', 0],
                  ['“Sink is overflowing”', 1],
                  ['“No water at the bar”', 1],
                  ['“Nachos all over the stairs”', 2],
                  ['“Bins are full at gate B”', 2],
                ],
              },
            }[k];
          n.by = 'You';
          return this.quiz(g, ok => {
            n.by = null;
            if (!this.f.includes(n)) return;
            if (!ok) return this.ui.toast('Not fixed yet', 'bad');
            if (k === 'power') v.sw.forEach(q => (q.rotation.x = -0.5));
            this.fixed(n);
          });
        },
        hold: () => {
          const n = this.f.find(q => q.k === k);
          if (k === 'air' || k === 'light')
            return {
              t: k === 'air' ? 1.5 : 1.15,
              green: 1,
              pose: 'serve',
              tick: (dt, p) => {
                if (k === 'air') v.dial.rotation.z = -p * 3.4;
                else v.fad.forEach((f, i) => (f.position.z = 0.62 - p * 0.4 - (i % 2) * 0.03));
              },
              done: (p, ok) => (ok ? this.fixed(n) : this.ui.toast(p > 0.9 ? 'Too far' : 'Not enough', 'bad')),
            };
          if (k === 'water') return { t: 1.7, pose: 'crouchwork', tick: dt => (v.wheel.rotation.z -= dt * 5), done: () => this.fixed(n) };
          return null;
        },
      });
    }
  }
  // A colleague at the desks takes faults that need no tool.
  cover(now, m) {
    const L = this.f.filter(n => !n.need && !n.by && this.dist(this[n.k]) > 1.6).sort((a, b) => b.t - a.t),
      n = now ? L.at(-1) : this.f.length > 1 && L[0];
    if (!n) return null;
    n.by = m.name;
    this.pins();
    const s = this[n.k];
    return {
      ok: () => this.f.includes(n),
      off: () => ((n.by = null), this.pins()),
      steps: [
        {
          x: s.x,
          z: s.z,
          fx: s.fx,
          fz: s.fz,
          t: 2.6,
          act: n.k === 'radio' ? 'phone' : 'console',
          do: () => {
            m.helped();
            this.clearF(n);
          },
        },
      ],
    };
  }
  need() {
    return this.f.find(q => q.need && !this.f.some(z => z.t < q.t && z.need))?.need || null;
  }
  gear(k) {
    const g = new T.Group();
    if (k === 'fuse')
      (add(g, rbox(0.14, 0.24, 0.14, 0.02), M(0xe0a52f, 0.4), 0, 0.08, 0.06), add(g, rbox(0.15, 0.05, 0.15, 0.01), M(0x15181d, 0.4), 0, 0.08, 0.06));
    else {
      add(g, rbox(0.05, 0.4, 0.03, 0.01), M(0xc9ced6, 0.25, 0.9), 0, 0.05, 0.06, 0, 0, 0.7);
      add(g, new T.TorusGeometry(0.055, 0.02, 10, 24, 4.6), M(0xc9ced6, 0.25, 0.9), -0.15, 0.2, 0.06);
    }
    return g;
  }
  fixed(n) {
    this.hit(FAULT[n.k][0] === 'Crew is calling' ? 'Crew is on it' : 'Fixed', 9 + Math.round(n.t * 9));
    if (n.need) {
      this.tool = null;
      this.carry(null);
    }
    this.clearF(n);
  }
  clearF(n) {
    this.f = this.f.filter(q => q !== n);
    this.v.st[n.k].lamp.material.color.setHex(0x2fdc7a);
    if (n.k === 'power') this.after(0.6, () => this.v?.sw.forEach(s => (s.rotation.x = 0)));
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.f.map(n => {
        const s = this.v.st[n.k];
        n.tag = this.tag(h('span', {}, '⚠️ ' + FAULT[n.k][0]), n.by && n.by !== 'You' ? h('small', {}, n.by + ' has it') : null);
        return { pos: new T.Vector3(s.x, s.hh + 0.95, s.z), node: n.tag.node };
      }),
    );
  }
  run(dt) {
    const v = this.v;
    if ((this.fT -= dt) < 0 && this.f.length < 4) {
      const k = pickOne(Object.keys(FAULT).filter(q => !this.f.some(n => n.k === q) && q !== this.lk));
      this.lk = k;
      this.f.push({ k, t: 1, n: { power: 6, sound: 4, radio: 1 }[k] || 1, need: FAULT[k][1] });
      this.fT = 3.9 / this.rush;
      this.au.tone(520, 0.12, { v: 0.1 });
      this.pins();
    }
    for (const n of [...this.f]) {
      n.t -= (dt / 23) * this.rush;
      this.gauge(n.tag.bar, n.t);
      v.st[n.k].lamp.material.color.setHex(this.t % 0.5 < 0.25 ? 0xff3a2c : 0x4a120e);
      if (n.t < 0) {
        this.miss(FAULT[n.k][0] + ' got worse');
        n.t = 0.55;
      }
    }
    const down = this.f.some(n => n.k === 'sound');
    v.eq.forEach((b, i) => (b.scale.y = down ? 0.06 : 0.3 + 0.7 * Math.abs(Math.sin(this.t * (3 + i * 0.7) + i))));
    const n = this.f
      .filter(q => !q.by)
      .sort((a, b) => a.t - b.t)
      .find(q => (this.tool ? q.need === this.tool : true));
    this.aim = this.tool && !n ? this.sSp : n ? (n.need && this.tool !== n.need ? this.sSp : this[n.k]) : null;
    if (n?.need && !this.tool && this.need() !== n.need) this.aim = this.sSp;
    this.task(
      !n
        ? this.tool
          ? 'Put the tool back'
          : 'Everything is running. Catch the game'
        : n.need && this.tool !== n.need
          ? `${FAULT[n.k][0]}: get a ${this.need()}`
          : FAULT[n.k][0],
    );
  }
  want() {
    return this.aim;
  }
  status() {
    return `${this.good} fixed`;
  }
}
// ---- floor crew: halftime turnover and clean-up ---------------------------------------
export class FloorCrew extends Floor {
  setup() {
    const post = this.key === 'post';
    this.title = post ? 'Clean-up' : 'Halftime turnover';
    this.goal = post ? 'Bag the litter and clear the floor.' : 'Dry the floor and rack the balls before play restarts.';
    this.target = post ? 16 : 14;
    this.post = post;
    if (post) this.m.arena.setFill(0.12);
    this.floor(new Actor({ ...npcSpec(6), cache: 'crew', top: 0x2f7a55, bottom: 0x20242c, cap: 0x2f7a55, outfit: 'casual' }), {
      x: 0,
      z: 3,
      speed: 5.6,
      cam: { h: 6.4, d: 8, f: 46, sx: 0.94, k: 1, ahead: 1.2, lim: [-13, 13] },
    });
    this.wet = [];
    this.bits = [];
    if (!post) this.carry(mop(), 0.05);
    // rack and bin
    const rack = new T.Group();
    if (post) {
      add(rack, cyl(0.36, 0.3, 0.95, 34), M(0x2f6b45, 0.6), 0, 0.48, 0);
      add(rack, cyl(0.37, 0.37, 0.06, 34), M(0x15181d, 0.5), 0, 0.97, 0);
    } else {
      for (const y of [0.45, 0.95]) add(rack, rbox(1.5, 0.04, 0.34, 0.01), M(0xc9ced6, 0.3, 0.8), 0, y, 0);
      for (const x of [-0.75, 0.75]) add(rack, rbox(0.05, 1.15, 0.36, 0.01), M(0x20252d, 0.4), x, 0.57, 0);
    }
    this.rk = this.prop(rack, 0, post ? 7.6 : 8.6);
    this.held = [];
    this.sRack = this.spot({
      x: 0,
      z: post ? 6.7 : 7.7,
      fz: 0.9,
      r: 1.4,
      y: 1.6,
      first: 0.2,
      label: () => (this.held.length ? (post ? 'Empty the bag' : 'Rack it') : null),
      tap: () => {
        if (this.held.length > (post ? 5 : 2)) this.ui.big(post ? 'Full bag' : 'All three!', 'One trip', 900);
        this.held.forEach((o, i) => {
          this.hit(post ? 'Binned' : 'Racked', 6);
          if (!post) {
            o.position.set(-0.55 + (this.rn = (this.rn ?? -1) + 1) * 0.28, 1.1, 0);
            if (this.rn < 5) rack.add(o);
          }
        });
        this.held = [];
        this.carry(post ? null : mop(), 0.05);
      },
    });
    this.fillUp();
    for (const s of [-1, 1])
      this.mate({ seed: 5 + s, top: 0x2f7a55, bottom: 0x20242c, cap: 0x2f7a55 }, { x: 7 * s, z: 5, v: 2.4, find: (now, m) => this.cover(m) });
  }
  // The rest of the crew works the far side of the floor from you.
  cover(m) {
    const far = L => L.filter(q => !q.by && this.dist(q) > 3).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
    const w = far(this.wet);
    if (w) {
      w.by = m;
      if (!m.load) m.carry(mop(), 0.05);
      return {
        ok: () => this.wet.includes(w),
        off: () => (w.by = null),
        steps: [
          {
            x: w.x,
            z: w.z + 0.6,
            t: 2.6,
            act: 'broom',
            tick: dt => {
              w.k = Math.max(0.02, w.k - dt / 2.8);
              w.g.scale.setScalar(w.k);
            },
            do: () => {
              w.g.removeFromParent();
              this.wet = this.wet.filter(q => q !== w);
              m.helped();
            },
          },
        ],
      };
    }
    const b = this.post && far(this.bits);
    if (!b) return null;
    b.by = m;
    return {
      ok: () => this.bits.includes(b),
      off: () => (b.by = null),
      steps: [
        {
          x: b.x,
          z: b.z + 0.3,
          t: 1.1,
          act: 'crouchwork',
          do: () => {
            this.unspot(b);
            this.bits = this.bits.filter(q => q !== b);
            b.g.removeFromParent();
            m.helped();
          },
        },
      ],
    };
  }
  fillUp() {
    const X = () => (Math.random() - 0.5) * 25,
      Z = () => (Math.random() - 0.5) * 13;
    if (this.post) for (let i = 0; i < 16; i++) this.litter(X(), Z());
    else {
      for (let i = 0; i < 9; i++) this.puddle(X(), Z());
      for (let i = 0; i < 4; i++) this.loose(X(), Z());
    }
  }
  puddle(x, z) {
    const g = new T.Group();
    for (let i = 0; i < 5; i++) {
      const m = new T.Mesh(
        new T.CircleGeometry(0.25 + Math.random() * 0.3, 30),
        (this.wm ??= new T.MeshPhysicalMaterial({ color: 0xbfe0f5, roughness: 0.02, transparent: true, opacity: 0.42, clearcoat: 1 })),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set((Math.random() - 0.5) * 0.8, 0.012 + i * 0.001, (Math.random() - 0.5) * 0.7);
      g.add(m);
    }
    this.prop(g, x, z);
    this.wet.push({ g, x, z, k: 1, s: { x, z, y: 0.7, r: 0 } });
  }
  loose(x, z) {
    const b = makeBall(0.12);
    this.prop(b, x, z, 0.12);
    const s = this.spot({
      x,
      z,
      r: 1.1,
      y: 0.9,
      label: () => (this.held.length < 3 ? 'Pick up' : null),
      tap: () => {
        this.unspot(s);
        // Up to three in your arms at once.
        const g = this.held.length ? this.load : new T.Group();
        b.position.set([0, -0.14, 0.14][this.held.length], this.held.length ? 0.02 : 0.2, 0);
        g.add(b);
        if (this.load !== g) this.carry(g);
        this.held.push(b);
        this.bits = this.bits.filter(q => q !== s);
        this.au.bounce(0.3);
      },
    });
    this.bits.push(s);
  }
  litter(x, z) {
    const k = pickOne(['cup', 'box', 'bottle']),
      g = new T.Group();
    if (k === 'cup') add(g, cyl(0.045, 0.034, 0.14, 24), M(0xf4f6f8, 0.5), 0, 0.05, 0, 0, 0, 1.5);
    else if (k === 'box') add(g, rbox(0.15, 0.1, 0.12, 0.01), M(0xd22b2b, 0.8), 0, 0.05, 0, 0, Math.random() * 3);
    else {
      const b = PROP.bottle(0xd8302a);
      b.rotation.z = Math.PI / 2;
      b.position.y = 0.04;
      g.add(b);
    }
    g.scale.setScalar(1.5);
    this.prop(g, x, z);
    const s = this.spot({
      x,
      z,
      g,
      r: 0.95,
      y: 0.7,
      label: () => (this.held.length < 8 ? 'Pick up' : null),
      tap: () => {
        this.unspot(s);
        this.bits = this.bits.filter(q => q !== s);
        g.removeFromParent();
        this.held.push(g);
        this.act('crouchwork', 0.3);
        this.au.click();
        if (!this.load) {
          const b = new T.Group();
          this.sack = add(b, new T.SphereGeometry(0.2, 26, 18), M(0x1c2027, 0.35), 0, -0.05, 0.1);
          this.carry(b);
        }
        this.sack.scale.set(1 + this.held.length * 0.1, 1.15 + this.held.length * 0.12, 1 + this.held.length * 0.08);
        if (this.held.length === 8) this.ui.toast('Bag is full');
        // Keep moving and the pieces come faster and faster.
        this.run3 = this.t - (this.lastB ?? -9) < 1.6 ? (this.run3 || 1) + 1 : 1;
        this.lastB = this.t;
        this.au.tone(420 + Math.min(8, this.run3) * 70, 0.06, { v: 0.1 });
        if (this.run3 > 2) {
          this.pts += this.run3;
          this.ui.toast(`Sweep x${this.run3}`, 'good');
        }
      },
    });
    this.bits.push(s);
  }
  tick(dt) {
    // Litter goes in the bag as you run over it: no stopping for every cup.
    if (this.post && this.held.length < 8 && Math.hypot(this.vx, this.vz) > 1.5)
      for (const s of [...this.bits]) if (!s.by && this.dist(s) < 0.55) s.tap();
    // The mop works wherever you push it.
    if (!this.post && !this.held.length) {
      const y = this.me.root.rotation.y,
        mx = this.x + Math.sin(y) * 0.7,
        mz = this.z + Math.cos(y) * 0.7;
      for (const w of [...this.wet])
        if (Math.hypot(w.x - mx, w.z - mz) < 0.85) {
          w.k -= dt * 1.7;
          w.g.scale.setScalar(Math.max(0.01, w.k));
          if (Math.random() < dt * 6) this.au.squeak();
          if (w.k < 0) {
            w.g.removeFromParent();
            this.wet = this.wet.filter(q => q !== w);
            this.hit('Dry', 8);
          }
        }
    }
    if (!this.wet.length && !this.bits.length && !this.held.length) {
      this.round = (this.round || 1) + 1;
      this.ui.big('Section clear', 'Next area');
      this.fillUp();
    }
    const near = L => [...L].sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
    if (this.post) this.aim = this.held.length > 7 || (this.held.length && !this.bits.length) ? this.sRack : near(this.bits);
    else this.aim = this.held.length ? (this.held.length < 3 && near(this.bits)) || this.sRack : near(this.wet)?.s || near(this.bits);
    this.task(
      this.post
        ? this.aim === this.sRack
          ? 'Empty the bag in the bin'
          : 'Pick up the litter'
        : this.held.length
          ? 'Put the ball on the rack'
          : this.wet.length
            ? 'Push the mop over the wet patches'
            : 'Rack the loose balls',
      `${this.wet.length + this.bits.length} left`,
    );
  }
  close() {
    super.close();
    if (this.post) this.m.arena.setFill(this.app.day.fill);
  }
  status() {
    return `${this.good} done`;
  }
}
