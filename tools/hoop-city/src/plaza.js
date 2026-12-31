// The event plaza outside the front doors: a stage, a food truck, a fountain and a crowd.
// The band plays here before the game.
import * as T from 'three';
import { Venue, FOOD, M, rbox, add, cyl, sign, glow, tiles } from './venues.js';
import { npc } from './people.js';
import { bander, jam, BAND_PADS } from './jobs-squad.js';
import { mill, few, Line } from './crowd.js';
import { skyline, bulbs } from './places.js';
import { shade } from './human.js';
import { css } from './arena.js';
import { Rhythm } from './rhythm.js';
import { Shift } from './shift.js';
import { clamp } from './anim.js';
import { adSign, nameSign, partners } from './sponsors.js';

const PI = Math.PI;
export const PLAZA_BLOCKS = [
  [0, -5.4, 7.4, 3],
  [-9.6, -3.6, 4.6, 2.2],
  [8.8, 0.6, 3.2, 3.2],
  [4, 2, 4, 0.5],
];
export class Plaza extends Venue {
  constructor(club, color, app, work) {
    super(club);
    const g = this.group,
      K = app.match.kits[app.match.homeT],
      fl = new T.MeshStandardMaterial({ map: tiles('#6f747d', '#7a7f88', 8), roughness: 0.9 });
    fl.map.repeat.set(9, 6);
    const f = add(g, new T.PlaneGeometry(34, 22), fl, 0, 0, -1, -PI / 2);
    f.castShadow = false;
    skyline(g, -30);
    // The stage.
    add(g, rbox(7.4, 0.5, 3, 0.04), M(0x23262c, 0.7), 0, 0.25, -5.4);
    add(g, rbox(7.4, 0.06, 0.06, 0.01), glow(color, 1.8), 0, 0.46, -3.88);
    for (const x of [-3.6, 3.6]) {
      add(g, rbox(0.2, 4, 0.2, 0.03), M(0x3a4048, 0.5, 0.6), x, 2, -6.6);
      add(g, rbox(0.7, 1.5, 0.6, 0.04), M(0x14171c, 0.8), x, 1.25, -4.5);
    }
    add(g, rbox(7.6, 0.25, 0.3, 0.03), M(0x3a4048, 0.5, 0.6), 0, 4, -6.6);
    const s = sign(['PREGAME LIVE'], 6.4, 1.1, css(shade(color, 0.7)));
    s.position.set(0, 3.2, -6.5);
    g.add(s);
    for (let i = 0; i < 5; i++) add(g, cyl(0.12, 0.16, 0.2, 20), glow([color, 0xffffff][i % 2], 2.2), -2.8 + i * 1.4, 3.82, -6.4);
    // The band. When it is your shift you are one of them.
    this.band = work
      ? []
      : ['snare', 'trumpet', 'sousa', 'trombone'].slice(0, few(app, 4)).map((k, i) => {
          const a = this.actor(bander(i, k, K));
          a.at(-2.1 + i * 1.4, -5, 0, 0.5);
          return a;
        });
    // The front of the building behind it all, with its name up in lights.
    add(g, rbox(30, 9, 1, 0.1), M(0x2b323d, 0.5, 0.3), 0, 4.5, -12);
    for (let i = 0; i < 8; i++)
      add(g, rbox(2.6, 3.6, 0.1, 0.04), new T.MeshBasicMaterial({ color: i % 2 ? 0xe8b66a : 0xc98f4a }), -12.25 + i * 3.5, 2.2, -11.48);
    const nm = nameSign(club, 15, 2.3);
    nm.position.set(0, 5.35, -11.45);
    g.add(nm);
    // Two partners with a tent and something to give away.
    partners(club)
      .slice(1, 3)
      .forEach((p, i) => {
        const x = [-13.2, 13.4][i],
          cloth = M(p.b, 0.8);
        for (const a of [-1.1, 1.1]) for (const b of [-0.8, 0.8]) add(g, cyl(0.03, 0.03, 2.3, 10), M(0xc9ced6, 0.3, 0.8), x + a, 1.15, -3 + b);
        const top = add(g, new T.ConeGeometry(1.75, 0.8, 4), cloth, x, 2.7, -3, 0, PI / 4);
        top.scale.z = 0.8;
        add(g, rbox(2.2, 0.9, 0.6, 0.03), cloth, x, 0.45, -2.5);
        const q = adSign(p, 2.1, 0.7);
        q.position.set(x, 0.5, -2.18);
        const t = adSign(p, 2.3, 0.36, { tag: '', name: p.name });
        t.position.set(x, 2.25, -2.12);
        g.add(q, t);
      });
    // Food truck, with a line.
    add(g, rbox(4.4, 2.1, 2, 0.12), M(0xe08a1e, 0.45), -9.6, 1.35, -3.6);
    add(g, rbox(2.6, 0.9, 0.06, 0.02), glow(0xffe3ae, 1.1), -9.9, 1.6, -2.57);
    add(g, rbox(3, 0.08, 0.9, 0.02), M(0xf2f3f5, 0.6), -9.9, 2.2, -2.2, 0.2);
    add(g, rbox(2.7, 0.06, 0.4, 0.02), M(0xc9ced6, 0.3, 0.8), -9.9, 1.1, -2.45);
    for (const x of [-11, -8.2]) add(g, cyl(0.34, 0.34, 0.24, 28), M(0x15181d, 0.8), x, 0.34, -2.62, PI / 2);
    const m = sign(['FULL COURT TACOS'], 3, 0.36, '#11151c', '#ffd34d');
    m.position.set(-9.7, 2.6, -2.56);
    g.add(m);
    ['nachos', 'soda', 'burger'].forEach((k, i) => {
      const o = FOOD[k](1);
      o.position.set(-10.6 + i * 0.6, 1.14, -2.42);
      o.scale.setScalar(1.3);
      g.add(o);
    });
    this.line = new Line(
      g,
      few(app, 4),
      i => ({ x: -9.6 + (i ? 0.1 : 0), z: -1.7 + i * 0.85, yaw: PI }),
      () => ({ x: -6 + Math.random() * 3, z: 3 }),
      { seed: 420 },
    );
    // Fountain, planters, trees with lights.
    add(g, cyl(1.6, 1.7, 0.5, 44), M(0x9aa2ad, 0.8), 8.8, 0.25, 0.6);
    add(g, cyl(1.45, 1.45, 0.06, 44), M(0x3f8fc0, 0.08, 0.2), 8.8, 0.48, 0.6);
    this.jets = [...Array(7)].map((_, i) => {
      const a = (i / 6) * PI * 2,
        r = i === 6 ? 0 : 0.9;
      return add(
        g,
        cyl(0.03, 0.06, 1, 10),
        M(0xd8f0ff, 0.1, 0, { transparent: true, opacity: 0.6 }),
        8.8 + Math.cos(a) * r,
        0.9,
        0.6 + Math.sin(a) * r,
      );
    });
    for (const x of [-15, -6.2, 6.2, 14]) {
      add(g, cyl(0.12, 0.16, 1.8, 12), M(0x5b4030, 0.9), x, 0.9, -7.6);
      add(g, new T.IcosahedronGeometry(1.1, 2), M(0x2f5f3a, 0.95), x, 2.6, -7.6);
    }
    bulbs(g, -15, -7.6, -3.6, -6.6, 4, 16);
    bulbs(g, 3.6, -6.6, 14, -7.6, 4, 16);
    // The big letters everybody takes a photo with.
    [...'HOOP'].forEach((c, i) => {
      const q = sign([c], 0.9, 1.1, css(color), '#ffffff', { size: 0.95 });
      q.position.set(2.6 + i * 0.95, 0.62, 2.14);
      g.add(q);
      add(g, rbox(0.9, 1.1, 0.24, 0.03), M(shade(color, 0.7), 0.6), 2.6 + i * 0.95, 0.62, 2);
    });
    // Fans by the stage, and people walking through.
    this.fans = [...Array(few(app, work ? 9 : 6))].map((_, i) => {
      const a = this.actor(npc(440 + i, i % 2 ? { top: color } : {}));
      a.at(-3 + (i % 5) * 1.5, -2.4 + Math.floor(i / 5) * 1.2, PI);
      return a;
    });
    mill(this, few(app, 5), { box: [-7, 0.4, 12, 6], blocks: PLAZA_BLOCKS, seed: 460 });
    this.k = 0.55;
  }
  tick(dt) {
    this.line.update(dt);
    const b = this.t * 1.93;
    this.band.forEach(a => jam(a, b, 0.7));
    this.fans.forEach((a, i) => {
      const k = Math.floor(b / 16 + i * 0.6) % 4;
      a.play(k < 2 ? 'dance' + (1 + ((i + k) % 3)) : k === 2 ? 'clap' : 'handsup', { b: b + i * 0.13 }, true);
      a.a.opt.b = b;
    });
    this.jets.forEach((j, i) => {
      const h = 0.7 + Math.sin(this.t * 2 + i) * 0.35 + (i === 6 ? 0.7 : 0);
      j.scale.y = h;
      j.position.y = 0.5 + h / 2;
    });
  }
  dispose() {
    this.line.end();
    super.dispose();
  }
}

// ---- the band's own show out here ----------------------------------------------------
export class PlazaGig extends Shift {
  setup() {
    this.title = 'Plaza show';
    this.goal = 'Play the crowd in. A long run fills the tip bucket.';
    const K = this.m.kits[this.m.homeT];
    this.venue(new Plaza(this.app.sel.home, this.m.arena.color, this.app, 1));
    this.v.cam = { p: [0, 2.2, 1.6], l: [0, 1.25, -5], f: 50 };
    this.v.portK = 1.7;
    const kit = ['snare', 'trumpet', 'trumpet', 'sousa', 'trombone', 'cymbals'];
    this.band = kit.map((k, i) => {
      const a = bander(i, k, K);
      a.at(i ? [-1.3, 1.3, -2.5, 2.5, 0][i - 1] : 0, i === 5 ? -6.2 : i ? -5.4 : -4.5, 0, 0.5);
      this.v.group.add(a.root);
      return a;
    });
    // The bucket at the front of the stage.
    this.pot = new T.Group();
    add(this.pot, cyl(0.17, 0.13, 0.3, 28, true), M(0xd8a640, 0.3, 0.8, { side: T.DoubleSide }), 0, 0.15, 0);
    this.cash = add(this.pot, cyl(0.15, 0.13, 0.05, 24), M(0x3f8f4a, 0.9), 0, 0.04, 0);
    this.pot.position.set(1.4, 0.5, -4.1);
    this.v.group.add(this.pot);
    this.R = new Rhythm(this.app, {
      labels: BAND_PADS,
      bpm: 116,
      style: 'band',
      beats: (this.dur * 116) / 60 - 2,
      density: [0.42, 0.58, 0.74][this.app.opt.level],
      onHit: (l, q) => this.onHit(l, q),
    });
    this.hk = 0.4;
  }
  controls() {
    return { choices: BAND_PADS.map(([icon, label]) => ({ icon, label })) };
  }
  choice(i) {
    this.R?.press(i);
  }
  down(s) {
    const i = ['steal', 'pass', 'skill', 'shoot'].indexOf(s);
    if (i >= 0) this.R?.press(i);
  }
  onHit(l, q) {
    this.hk = q > 0 ? 1 : 0.2;
    if (q <= 0) return void (q < 0 && this.bad++);
    this.good++;
    [
      () => this.au.burst(2300, 0.7, 0.1, 0.5),
      () => this.au.burst(1500, 0.7, 0.12, 0.5),
      () => this.au.tone(900, 0.05, { type: 'square', v: 0.12 }),
      () => this.au.pad(2),
    ][l]();
    // A long run stops people in their tracks.
    if (this.R.combo && this.R.combo % 16 === 0) {
      this.ui.big(`${this.R.combo} in a row`, 'A crowd is gathering', 900);
      this.v.actors?.forEach((a, k) => k % 2 && a.play('handsup', { hold: 1.4 }));
      this.app.input.feel('good');
    }
    if (this.R.combo && this.R.combo % 8 === 0) {
      this.tip(1 + Math.floor(Math.random() * 4) + Math.floor(this.R.combo / 16));
      const k = Math.min(1, (this.tipJar || 0) / 60);
      this.cash.position.y = 0.04 + k * 0.22;
    }
  }
  update(dt) {
    const b = this.au.beat;
    this.R.update(dt);
    this.hk += (0.55 - this.hk) * dt;
    const n = clamp(0.35 + this.R.combo * 0.09);
    if (this.au.lp) this.au.lp.mix = { drums: this.hk, brass: n, low: n, cym: n };
    this.band.forEach((a, i) => {
      jam(a, b, i ? clamp(0.4 + this.R.combo * 0.08) : this.hk + 0.2);
      a.update(dt);
    });
  }
  camera(dt) {
    this.v.cam.p[0] = Math.sin(this.t * 0.16) * 2.4;
    this.venueCam(dt);
  }
  status() {
    return `Combo ${this.R?.combo || 0}`;
  }
  end() {
    this.R?.stop();
    this.band?.forEach(a => a.dispose());
    this.app.day.crowd = (this.app.day.crowd || 0) + (this.R?.acc() || 0) * 0.2;
  }
  result() {
    const R = this.R;
    return {
      grade: Math.round(clamp(R.acc() * 1.06) * 100),
      lines: [
        ['Perfect', R.p],
        ['Good', R.g],
        ['Missed', R.m],
        ['Longest combo', R.max || 0],
      ],
    };
  }
}
