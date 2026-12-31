// The arcade on the lower concourse: six machines you can play, a prize counter, and now and
// then one that is out of order until somebody from maintenance (you, perhaps) opens it up.
import * as T from 'three';
import { Venue, M, rbox, add, cyl, sign, glow, room, tiles } from './venues.js';
import { npc } from './people.js';
import { stand } from './places.js';
import { mill, few } from './crowd.js';
import { makeBall } from './arena.js';
import { clamp, lerp } from './anim.js';
import { V } from './shift.js';
import { load, save } from './store.js';

const PI = Math.PI,
  COST = 2,
  KEY = 'k2-hoopcity-arcade',
  W = 240,
  H = 300,
  INK = ['#ff4d4d', '#3da5ff', '#3ddc84', '#ffd34d'];
// name, where it stands, where you stand, how close you have to be
export const GAMES = [
  { id: 'bricks', name: 'Backboard Breaker', x: -5.7, z: -6.9, at: -5.75, how: 'Slide the hands under the ball' },
  { id: 'break', name: 'Fast Break', x: -3.7, z: -6.9, at: -5.75, how: 'Change lanes, grab the balls' },
  { id: 'whack', name: 'Whack-a-Whistle', x: -1.7, z: -6.9, at: -5.75, how: 'Press the color that pops up' },
  { id: 'claw', name: 'the claw', x: 1.1, z: -6.8, at: -5.6, how: 'Line it up, then drop' },
  { id: 'hockey', name: 'air hockey', x: -3.2, z: -1.6, at: 0.15, how: 'First to three' },
  { id: 'hoops', name: 'Hoop Fever', x: 4.6, z: -6.4, at: -4.3, how: 'Hold, let go in the green' },
];
const DECOR = [-4.6, -3, 0.6];
const DESK = [6.7, -0.4];
export const ARCADE_BOX = [-7.4, -6.9, 7.4, 3.6];
export const ARCADE_BLOCKS = [
  [-3.7, -6.9, 5, 1.3],
  [1.1, -6.8, 1.5, 1.3],
  [4.6, -6.2, 3.3, 2.7],
  [-3.2, -1.6, 1.4, 2.5],
  [-7.3, -3.8, 1.2, 2.6],
  [-7.3, 0.6, 1.2, 1],
  [DESK[0] - 0.3, DESK[1], 1.5, 3],
];
export const isDown = (app, i) => app.day?.broke?.[i] || 0;
export const breakGame = (app, i, by = 1) => {
  (app.day.broke ??= {})[i] = by;
};
export const mendGame = (app, i) => {
  if (app.day?.broke) delete app.day.broke[i];
};
export const plush = (c = 0x8a5a34) => {
  const g = new T.Group(),
    f = M(c, 1),
    b = (r, x, y, z) => add(g, new T.SphereGeometry(r, 24, 18), f, x, y, z);
  b(0.09, 0, 0.09, 0);
  b(0.07, 0, 0.23, 0.005);
  for (const s of [-1, 1]) {
    b(0.026, s * 0.052, 0.29, 0);
    b(0.034, s * 0.095, 0.12, 0.02);
    b(0.04, s * 0.06, 0.025, 0.05);
    add(g, new T.SphereGeometry(0.009, 10, 8), M(0x111111, 0.2), s * 0.026, 0.245, 0.068);
  }
  add(g, new T.SphereGeometry(0.026, 16, 12), M(0xe9d3b0, 1), 0, 0.215, 0.06);
  return g;
};

// ---- the three that play on a screen -----------------------------------------------------
const text = (x, t, px, py, s, c = '#fff', al = 'center') => {
  x.fillStyle = c;
  x.font = `800 ${s}px "Barlow Condensed", sans-serif`;
  x.textAlign = al;
  x.fillText(t, px, py);
};
const orb = (x, a, b, r) => {
  x.fillStyle = '#ff8a2b';
  x.beginPath();
  x.arc(a, b, r, 0, 7);
  x.fill();
  x.strokeStyle = '#5a2400';
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(a - r, b);
  x.lineTo(a + r, b);
  x.moveTo(a, b - r);
  x.lineTo(a, b + r);
  x.stroke();
};
class Bricks {
  constructor(hard = 1) {
    this.p = W / 2;
    this.n = 0;
    this.lives = 3;
    this.sp = 175 + hard * 25;
    this.k = 0;
    this.wide = 0;
    this.B = [...Array(35)].map((_, i) => ({ x: 6 + (i % 7) * 33, y: 44 + ((i / 7) | 0) * 16, c: INK[((i / 7) | 0) % 4] }));
    this.serve();
  }
  serve() {
    this.x = this.p;
    this.y = 200;
    const a = (Math.random() - 0.5) * 0.9;
    this.vx = Math.sin(a) * this.sp;
    this.vy = -Math.cos(a) * this.sp;
  }
  tick(dt, I, fx) {
    const w = (this.w = this.wide > 0 ? 46 : 28),
      u = this.up;
    this.wide -= dt;
    this.p = clamp(this.p + I.x * dt * 290, w, W - w);
    if (u && (u.y += dt * 85) > H - 54) {
      if (Math.abs(u.x - this.p) < w + 8) {
        this.wide = 10;
        this.n += 20;
        fx('good');
      }
      this.up = null;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if ((this.x < 6 && this.vx < 0) || (this.x > W - 6 && this.vx > 0)) this.vx *= -1;
    if (this.y < 32 && this.vy < 0) this.vy *= -1;
    if (this.vy > 0 && this.y > H - 54 && this.y < H - 36 && Math.abs(this.x - this.p) < w + 6) {
      const a = clamp((this.x - this.p) / (w + 6), -1, 1) * 1.05;
      this.sp += 5;
      this.vx = Math.sin(a) * this.sp;
      this.vy = -Math.cos(a) * this.sp;
      fx('hit');
    }
    const b = this.B.find(q => this.x > q.x - 5 && this.x < q.x + 35 && this.y > q.y - 5 && this.y < q.y + 18);
    if (b) {
      this.B = this.B.filter(q => q !== b);
      this.vy *= -1;
      this.n += 10;
      fx('good');
      // Every eighth brick lets a bonus fall: catch it for a wide paddle.
      if (++this.k % 8 === 0 && !this.up) this.up = { x: b.x + 15, y: b.y };
      if (!this.B.length) {
        this.n += 100;
        this.over = 1;
      }
    }
    if (this.y > H + 8) {
      fx('bad');
      if (--this.lives <= 0) this.over = 1;
      else this.serve();
    }
  }
  draw(x) {
    for (const b of this.B) {
      x.fillStyle = b.c;
      x.fillRect(b.x, b.y, 30, 13);
    }
    x.fillStyle = '#fff';
    x.fillStyle = this.wide > 0 ? '#ffd34d' : '#fff';
    x.fillRect(this.p - (this.w || 28), H - 46, (this.w || 28) * 2, 9);
    if (this.up) {
      x.fillStyle = '#ffd34d';
      x.fillRect(this.up.x - 11, this.up.y - 5, 22, 10);
    }
    orb(x, this.x, this.y, 6);
    for (let i = 0; i < this.lives; i++) orb(x, W - 14 - i * 16, 16, 5);
  }
}
class Break {
  constructor(hard = 1) {
    this.l = 1;
    this.x = 1;
    this.n = 0;
    this.v = 130 + hard * 20;
    this.L = [];
    this.g = 0;
    this.d = 0;
  }
  tick(dt, I, fx) {
    const s = Math.abs(I.x) > 0.5 ? Math.sign(I.x) : 0;
    if (s && s !== this.s) {
      // Leave it to the last moment and you break somebody's ankles.
      const late = this.L.some(q => !q.b && !q.off && q.i === this.l && q.y > H - 150 && q.y < H - 84);
      this.l = clamp(this.l + s, 0, 2);
      if (late) {
        this.n += 5;
        this.ank = 0.7;
      }
      fx(late ? 'good' : 'hit');
    }
    this.s = s;
    this.ank = (this.ank || 0) - dt;
    this.x += (this.l - this.x) * Math.min(1, dt * 16);
    this.v += dt * 6;
    this.d += this.v * dt;
    if ((this.g -= this.v * dt) < 0) {
      this.g = 86;
      // One lane is always open, and it is the one with the ball in it.
      const open = Math.floor(Math.random() * 3);
      for (let i = 0; i < 3; i++)
        if (i === open) Math.random() < 0.75 && this.L.push({ i, y: -14, b: 1 });
        else if (Math.random() < 0.72) this.L.push({ i, y: -14 });
    }
    for (const q of this.L) {
      q.y += this.v * dt;
      if (q.y > H - 82 && q.y < H - 48 && Math.abs(q.i - this.x) < 0.5 && !q.off) {
        q.off = 1;
        if (q.b) {
          this.n += 10;
          fx('good');
        } else {
          fx('bad');
          this.over = 1;
        }
      }
    }
    this.L = this.L.filter(q => q.y < H + 20 && !(q.b && q.off));
  }
  draw(x) {
    x.fillStyle = '#9c6a36';
    x.fillRect(18, 28, W - 36, H);
    x.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 8; i++) for (const a of [1, 2]) x.fillRect(18 + a * 68 - 1, 28 + ((i * 40 + this.d) % 320), 3, 20);
    const at = i => 52 + i * 68;
    for (const q of this.L)
      if (q.b) orb(x, at(q.i), q.y, 10);
      else {
        x.fillStyle = '#e8eaf0';
        x.fillRect(at(q.i) - 17, q.y - 8, 34, 18);
        x.fillStyle = '#23406b';
        x.beginPath();
        x.arc(at(q.i), q.y, 9, 0, 7);
        x.fill();
      }
    const a = at(this.x);
    x.fillStyle = '#d22b3b';
    x.fillRect(a - 16, H - 70, 32, 18);
    x.fillStyle = '#5b3a22';
    x.beginPath();
    x.arc(a, H - 62, 9, 0, 7);
    x.fill();
    orb(x, a + 20, H - 64 + Math.abs(Math.sin(this.d / 22)) * 10, 6);
    if (this.ank > 0) text(x, 'ANKLES! +5', W / 2, H - 96, 18, '#ffd34d', 'center');
  }
}
class Whack {
  constructor(hard = 1) {
    this.n = 0;
    this.hard = hard;
    this.up = -1;
    this.t = 0.6;
    this.left = 26;
    this.miss = 0;
  }
  tick(dt, I, fx) {
    this.left -= dt;
    if (this.left <= 0) return void (this.over = 1);
    if ((this.t -= dt) < 0) {
      if (this.up >= 0) {
        this.up = -1;
        this.t = 0.22;
      } else {
        this.up = Math.floor(Math.random() * 4);
        // A gold one now and then: quick to hide, worth three.
        this.gold = Math.random() < 0.18;
        this.t = this.t0 = Math.max(0.5, 1.25 - this.hard * 0.12 - (26 - this.left) * 0.022) * (this.gold ? 0.72 : 1);
        fx('pop');
      }
    }
  }
  press(i, fx) {
    if (i === this.up) {
      // The longer you go without a slip, the more each one is worth.
      this.run = (this.run || 0) + 1;
      this.n += (10 + Math.min(10, Math.floor(this.run / 4) * 2)) * (this.gold ? 3 : 1);
      this.up = -1;
      this.t = 0.2;
      fx('good');
    } else {
      this.run = 0;
      this.n = Math.max(0, this.n - 5);
      fx('bad');
    }
  }
  draw(x) {
    // Laid out like the four buttons of a controller.
    [
      [120, 230],
      [190, 165],
      [50, 165],
      [120, 100],
    ].forEach(([a, b], i) => {
      x.fillStyle = INK[i];
      x.beginPath();
      x.ellipse(a, b, 34, 20, 0, 0, 7);
      x.fill();
      x.fillStyle = '#0b0f18';
      x.beginPath();
      x.ellipse(a, b, 26, 14, 0, 0, 7);
      x.fill();
      if (this.up !== i) return;
      x.fillStyle = '#f2c9a0';
      x.beginPath();
      x.arc(a, b - 16, 15, 0, 7);
      x.fill();
      x.fillStyle = this.gold ? '#ffd34d' : '#17191e';
      x.fillRect(a - 16, b - 34, 32, 8);
      x.fillStyle = INK[i];
      x.fillRect(a - 7, b - 13, 14, 7);
    });
    text(x, Math.ceil(this.left) + 's', W - 12, 22, 18, '#ffd34d', 'right');
  }
}
const SCREEN = [Bricks, Break, Whack];

// ---- the room --------------------------------------------------------------------------
export class Arcade extends Venue {
  constructor(club, color, app) {
    super(club);
    this.app = app;
    const g = this.group,
      dark = M(0x161b26, 0.5),
      steel = M(0xc4cad2, 0.25, 0.9),
      fl = new T.MeshStandardMaterial({ map: tiles('#1a1530', '#241c44', 8), roughness: 0.5 });
    fl.map.repeat.set(4, 3);
    room(g, 16, 12, 4, fl, M(0x1c1a33, 0.9), -1.7);
    const s = sign(['THE ARCADE'], 4.4, 0.62, '#0d0b1c', '#ff7ad1');
    s.position.set(-3.7, 3.3, -7.66);
    g.add(s);
    for (const [y, c] of [
      [2.75, 0xff3da5],
      [3.75, 0x3da5ff],
    ]) {
      add(g, rbox(15.8, 0.04, 0.04, 0.01), glow(c, 1.8), 0, y, -7.66).castShadow = false;
      for (const x of [-7.96, 7.96]) add(g, rbox(0.04, 0.04, 11.8, 0.01), glow(c, 1.8), x, y, -1.7).castShadow = false;
    }
    this.scr = [];
    this.out = GAMES.map((q, i) => {
      const n = sign(['OUT OF ORDER'], 0.86, 0.24, '#f2c21a', '#17191e');
      n.position.set(q.x, i === 4 ? 1.02 : 1.42, i === 4 ? q.z + 0.6 : q.z + (i === 5 ? 1.55 : 0.55));
      if (i === 4) n.rotation.x = -PI / 2.6;
      n.visible = false;
      g.add(n);
      return n;
    });
    // Cabinets: the three you can play, then three along the left wall for everybody else.
    const cab = (x, z, ry, i) => {
      const c = new T.Group(),
        col = [0xb92b6a, 0x2b5fb9, 0x2f8a55][i % 3],
        side = M(col, 0.45);
      for (const e of [-0.42, 0.42]) add(c, rbox(0.05, 1.9, 0.8, 0.02), side, e, 0.95, 0);
      add(c, rbox(0.8, 0.86, 0.72, 0.02), dark, 0, 0.43, 0);
      add(c, rbox(0.8, 0.07, 0.42, 0.02), dark, 0, 0.92, 0.28, 0.16);
      add(c, rbox(0.8, 0.3, 0.6, 0.02), side, 0, 1.76, 0.02);
      add(c, rbox(0.8, 0.95, 0.3, 0.02), dark, 0, 1.3, -0.18, -0.16);
      add(c, cyl(0.012, 0.012, 0.1, 10), steel, -0.2, 1, 0.3);
      add(c, new T.SphereGeometry(0.032, 18, 14), M(0xd22b3b, 0.25), -0.2, 1.06, 0.3);
      INK.forEach((k, j) =>
        add(
          c,
          cyl(0.026, 0.026, 0.025, 18),
          M(new T.Color(k).getHex(), 0.3),
          0.06 + (j % 2) * 0.12,
          0.975 - (j >> 1) * 0.016,
          0.24 + (j >> 1) * 0.1,
          0.16,
        ),
      );
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      const map = new T.CanvasTexture(cv);
      map.colorSpace = T.SRGBColorSpace;
      const p = add(c, new T.PlaneGeometry(0.66, 0.825), new T.MeshBasicMaterial({ map }), 0, 1.32, -0.02, -0.16);
      p.castShadow = false;
      const t = sign([GAMES[i % 3].name.toUpperCase()], 0.76, 0.2, '#0d0b1c', '#ffd34d');
      t.position.set(0, 1.76, 0.33);
      c.add(t);
      c.position.set(x, 0, z);
      c.rotation.y = ry;
      g.add(c);
      const sc = { x: cv.getContext('2d'), map, i: i % 3, demo: new SCREEN[i % 3](0), t: Math.random(), k: i };
      this.scr.push(sc);
      return sc;
    };
    for (let i = 0; i < 3; i++) cab(GAMES[i].x, GAMES[i].z, 0, i);
    DECOR.forEach((z, i) => {
      cab(-7.45, z, PI / 2, 3 + ((i + 1) % 3));
      if (i !== 1 || app.q !== 'low') stand(this, 610 + i * 7, -6.6, z, -PI / 2, 'console');
    });
    // The claw: a glass case full of bears, a rail and three fingers.
    const cx = GAMES[3].x,
      cz = GAMES[3].z,
      glass = M(0x9fd0e8, 0.05, 0.1, { transparent: true, opacity: 0.16 });
    add(g, rbox(1.3, 0.8, 1.1, 0.03), M(0xd6336c, 0.45), cx, 0.4, cz);
    add(g, rbox(1.3, 0.3, 1.1, 0.03), M(0xd6336c, 0.45), cx, 2.1, cz);
    for (const a of [-0.62, 0.62]) for (const b of [-0.52, 0.52]) add(g, rbox(0.05, 1.2, 0.05, 0.01), steel, cx + a, 1.4, cz + b);
    add(g, new T.PlaneGeometry(1.24, 1.15), glass, cx, 1.38, cz + 0.53).castShadow = false;
    add(g, new T.PlaneGeometry(1.2, 0.01), glow(0xffffff, 2), cx, 1.93, cz + 0.3, PI / 2).castShadow = false;
    const cs = sign(['LUCKY CLAW'], 1.1, 0.22, '#0d0b1c', '#ffd34d');
    cs.position.set(cx, 2.1, cz + 0.57);
    g.add(cs);
    this.toys = [];
    for (let i = 0; i < 11; i++) {
      const p = plush([0x8a5a34, 0xd6a24a, color, 0xe9e2d6, 0x3da5ff][i % 5]);
      p.position.set(cx - 0.42 + (i % 4) * 0.27 + (i > 7 ? 0.14 : 0), 0.8 + (i > 7 ? 0.1 : 0), cz - 0.3 + (((i / 4) | 0) % 3) * 0.26);
      p.rotation.y = i * 1.3;
      // The front left corner is the chute.
      if (p.position.x < cx - 0.25 && p.position.z > cz + 0.1) continue;
      g.add(p);
      this.toys.push(p);
    }
    add(g, rbox(0.36, 0.02, 0.34, 0.01), M(0x05070b, 0.9), cx - 0.43, 0.81, cz + 0.33);
    const claw = (this.claw = new T.Group());
    add(claw, cyl(0.008, 0.008, 1, 8), steel, 0, 0.5, 0);
    add(claw, cyl(0.05, 0.06, 0.07, 20), steel, 0, 0.02, 0);
    this.fing = [0, 1, 2].map(i => {
      const f = new T.Group();
      add(f, rbox(0.018, 0.13, 0.012, 0.004), steel, 0, -0.06, 0.055, 0.35);
      f.rotation.y = (i * PI * 2) / 3;
      claw.add(f);
      return f;
    });
    claw.position.set(cx, 1.5, cz);
    g.add(claw);
    // Air hockey.
    const hx = GAMES[4].x,
      hz = GAMES[4].z;
    add(g, rbox(1.3, 0.62, 2.4, 0.04), M(0x23406b, 0.4), hx, 0.42, hz);
    add(g, rbox(1.16, 0.03, 2.26, 0.01), M(0xeef3f8, 0.12), hx, 0.75, hz);
    for (const a of [-1, 1]) {
      add(g, rbox(0.07, 0.1, 2.4, 0.02), M(color, 0.4), hx + a * 0.62, 0.79, hz);
      for (const b of [-1, 1]) add(g, rbox(0.4, 0.1, 0.07, 0.02), M(color, 0.4), hx + a * 0.44, 0.79, hz + b * 1.17);
    }
    add(g, rbox(1.14, 0.004, 0.03, 0.001), M(0xd22b3b, 0.4), hx, 0.768, hz);
    this.puck = add(g, cyl(0.045, 0.045, 0.014, 28), glow(0xff3da5, 1.4), hx, 0.776, hz);
    this.mal = [0xd22b3b, 0x3da5ff].map((c, i) => {
      const q = new T.Group();
      add(q, cyl(0.065, 0.07, 0.03, 28), M(c, 0.3), 0, 0.015, 0);
      add(q, cyl(0.022, 0.026, 0.06, 18), M(c, 0.3), 0, 0.055, 0);
      q.position.set(hx, 0.768, hz + (i ? -0.85 : 0.85));
      g.add(q);
      return q;
    });
    // Hoop Fever: two lanes.
    const bx = GAMES[5].x,
      bz = GAMES[5].z;
    for (const a of [-0.8, 0.8]) {
      add(g, rbox(1.4, 0.72, 2.4, 0.03), M(0x20252d, 0.5), bx + a, 0.36, bz);
      add(g, rbox(1.3, 0.04, 2.3, 0.01), M(color, 0.6), bx + a, 0.78, bz, 0.1);
      add(g, rbox(1.15, 0.8, 0.05, 0.02), M(0xf2f4f7, 0.3), bx + a, 2.35, bz - 1.05);
      add(g, rbox(0.4, 0.28, 0.055, 0.01), M(color, 0.6), bx + a, 2.24, bz - 1.045);
      add(g, new T.TorusGeometry(0.2, 0.018, 12, 40), M(0xff6a1f, 0.35, 0.5), bx + a, 2.02, bz - 0.78, PI / 2);
      for (const e of [-0.68, 0.68])
        add(g, rbox(0.03, 2.1, 2.3, 0.01), M(0x9fb4c8, 0.5, 0.2, { transparent: true, opacity: 0.13 }), bx + a + e, 1.8, bz).castShadow = false;
      for (let i = 0; i < 3; i++) {
        const b = makeBall(0.105);
        b.position.set(bx + a - 0.28 + i * 0.28, 0.99, bz + 0.92);
        g.add(b);
      }
    }
    const hs = sign(['HOOP FEVER'], 2.8, 0.36, '#0d0b1c', '#ff8a2b');
    hs.position.set(bx, 3.05, bz - 1.02);
    g.add(hs);
    this.guest = stand(this, 655, bx + 0.8, -4.3, PI, 'handsup');
    // Prizes, and somebody to hand them over.
    const [dx, dz] = DESK;
    add(g, rbox(0.6, 1, 2.9, 0.03), M(0x3a2a5e, 0.5), dx - 0.6, 0.5, dz);
    add(g, rbox(0.7, 0.05, 3, 0.02), M(0xe7e9ec, 0.3), dx - 0.6, 1.03, dz);
    for (let r = 0; r < 3; r++) {
      add(g, rbox(0.3, 0.04, 3, 0.01), M(0x5b4a86, 0.5), 7.8, 1.1 + r * 0.55, dz);
      for (let i = 0; i < 6; i++) {
        const p = plush([0xd6336c, 0xd6a24a, 0x3da5ff, color, 0xe9e2d6][(i + r * 2) % 5]);
        p.scale.setScalar(1.1);
        p.position.set(7.8, 1.12 + r * 0.55, dz - 1.2 + i * 0.48);
        p.rotation.y = -PI / 2;
        g.add(p);
      }
    }
    const ps = sign(['PRIZES'], 1.7, 0.34, '#0d0b1c', '#3ddc84');
    ps.position.set(7.9, 3.1, dz);
    ps.rotation.y = -PI / 2;
    g.add(ps);
    this.clerk = stand(this, 9, dx + 0.35, dz, -PI / 2, 'desk', { top: color });
    // The house technician looks after things when nobody else does.
    this.tech = this.actor(npc(3, { top: 0xe58a2b, bottom: 0x2b3950 }));
    this.tech.at(5.4, 2.6, PI);
    mill(this, few(app, 5), { box: [-5.6, -4.6, 5, 3], blocks: ARCADE_BLOCKS, seed: 640, acts: ['phone', 'talk', 'clap', 'drink', 'hips'] });
    if (!app.day.broke) {
      app.day.broke = {};
      if (app.shift?.role !== 'maintenance' && Math.random() < 0.6) breakGame(app, Math.floor(Math.random() * GAMES.length));
    }
  }
  paint(s, g) {
    const x = s.x;
    x.fillStyle = '#0b0f18';
    x.fillRect(0, 0, W, H);
    if (!g) {
      x.fillStyle = '#1b2a4a';
      for (let i = 0; i < 26; i++) x.fillRect(0, Math.random() * H, W, 1 + Math.random() * 3);
      text(x, 'NO SIGNAL', W / 2, H / 2, 34, '#5f7396');
    } else {
      g.draw(x);
      text(x, String(g.n), 10, 22, 20, '#fff', 'left');
      if (g !== s.live) text(x, 'INSERT COIN', W / 2, H - 70, 26, Math.floor(this.t * 2) % 2 ? '#ffd34d' : '#fff');
    }
    s.map.needsUpdate = true;
  }
  tick(dt) {
    const app = this.app;
    GAMES.forEach((_, i) => (this.out[i].visible = !!isDown(app, i)));
    for (const s of this.scr) {
      const down = s.k < 3 && isDown(app, s.k);
      if (s.live && !down) {
        this.paint(s, s.live);
        continue;
      }
      // Machines nobody is playing show themselves off, a few frames a second.
      if ((s.t += dt) < 0.16) continue;
      const d = s.demo,
        aim = s.i === 0 ? clamp((d.x - d.p) / 30, -1, 1) : 0;
      if (!down) d.tick(Math.min(0.05, s.t), { x: aim, y: 0 }, () => {});
      if (d.over) s.demo = new SCREEN[s.i](0);
      s.t = 0;
      this.paint(s, down ? null : s.demo);
    }
    const t = this.tech;
    if (app.act?.role === 'maintenance') return;
    if (this.fixI == null) {
      const i = Object.keys(app.day.broke || {})[0];
      if (i == null || this.busy1) return;
      // Slow to notice on their own, quick when somebody tells them.
      this.wait1 = (this.wait1 ?? 24) - dt * (app.day.broke[i] === 2 ? 14 : 1);
      if (this.wait1 > 0) return;
      this.fixI = +i;
      this.fixT = 9;
      this.there = 0;
      const q = GAMES[i],
        z = +i === 4 ? q.z + 1.7 : q.at + 0.1;
      t.a.stop();
      t.go(
        [
          [3.4, 1.6],
          [q.x > 3 ? 3.4 : q.x + 1, -3.9],
          [q.x + (+i === 4 ? 0.4 : 0), z],
        ],
        1.7,
        () => {
          this.there = 1;
          t.yaw = t.root.rotation.y = PI;
          t.play('crouchwork', {}, true);
        },
      );
    } else if (this.there && (this.fixT -= dt) < 0) {
      mendGame(app, this.fixI);
      app.audio.ok();
      app.ui.toast(`${GAMES[this.fixI].name.replace(/^t/, 'T').replace(/^a/, 'A')} is working again`, 'good');
      this.fixI = null;
      this.wait1 = null;
      t.a.stop();
      this.busy1 = 1;
      t.go(
        [
          [3.4, -3.9],
          [5.4, 2.6],
        ],
        1.4,
        () => (this.busy1 = 0),
      );
    }
  }
}

// ---- playing ------------------------------------------------------------------------------
// One session on one machine. It pays tickets when it is over.
class Play {
  constructor(w, i) {
    Object.assign(this, { w, i, q: GAMES[i], v: w.v, t: 0, n: 0, wait: 0.5 });
    w.cs = null;
    w.x = this.q.x - (i === 5 ? 0.8 : 0);
    w.z = this.q.at;
    w.vx = w.vz = 0;
    w.me.yaw = w.me.root.rotation.y = PI;
    this.hard = w.app.opt.level;
    // You are looking through your own eyes, except where the shot itself is worth seeing.
    w.me.root.visible = i === 5;
    this.start();
  }
  start() {}
  fx(k) {
    const a = this.w.au,
      I = this.w.app.input;
    if (k === 'good') (a.tone(740 + Math.random() * 200, 0.08, { type: 'square', v: 0.06 }), I.feel('tap'));
    else if (k === 'bad') (a.tone(180, 0.24, { type: 'square', v: 0.08, to: 80 }), I.feel('bad'));
    else if (k === 'pop') a.tone(420, 0.05, { type: 'square', v: 0.04 });
    else (a.tone(300, 0.04, { type: 'square', v: 0.05 }), I.feel('tick'));
  }
  say(a, b) {
    this.w.task(a, b ?? this.q.how);
  }
  down(s) {
    if (s === 'pass') this.finish();
  }
  cam(p, l, f) {
    this.w.v.cam = { p, l, f };
  }
  camera(dt) {
    this.w.venueCam(dt);
  }
  end() {
    this.w.me.root.visible = true;
    this.w.cs = null;
  }
  // points: what the machine shows. tickets: what it is worth at the counter.
  finish(points = this.n, tickets = Math.round(points / 10)) {
    if (this.done) return;
    this.done = 1;
    const w = this.w,
      app = w.app,
      best = load(KEY, {}),
      rec = points > (best[this.q.id] || 0);
    w.play1(null);
    if (rec) save(KEY, { ...best, [this.q.id]: points });
    app.day.tix = (app.day.tix || 0) + tickets;
    w.fun = (w.fun || 0) + 1;
    w.act(tickets > 5 ? 'fistpump' : 'clap', 1.1);
    w.ui.big(rec && points ? 'New high score' : `${points} points`, `${tickets} tickets  ·  you have ${app.day.tix}`, 2000);
    tickets > 5 ? w.au.cash() : w.au.click();
    // Old machines: sometimes that was one game too many.
    if (w.role !== 'maintenance' && Math.random() < 0.14) {
      breakGame(app, this.i);
      w.ui.toast(`Uh-oh. ${this.q.name.replace(/^t/, 'T').replace(/^a/, 'A')} just went dark`, 'bad');
    }
  }
}
class OnScreen extends Play {
  start() {
    this.s = this.v.scr[this.i];
    this.g = this.s.live = new SCREEN[this.i](this.hard);
    const { x, z } = this.q;
    this.cam([x, 1.52, z + 1.42], [x, 1.3, z], 46);
  }
  controls() {
    return this.i === 2 ? { slots: { shoot: 'Red', pass: 'Blue', steal: 'Green', skill: 'Gold' } } : { stick: true, slots: { pass: 'Stop playing' } };
  }
  down(s) {
    if (this.i !== 2) return super.down(s);
    const k = ['shoot', 'pass', 'steal', 'skill'].indexOf(s);
    if (k >= 0 && !this.g.over) this.g.press(k, q => this.fx(q));
  }
  tick(dt) {
    this.t += dt;
    if ((this.wait -= dt) > 0) return;
    this.g.tick(dt, this.w.app.input.move, k => this.fx(k));
    this.say(`${this.g.n} points`);
    if (this.g.over || this.t > 75) this.finish(this.g.n);
  }
  end() {
    this.s.live = null;
    super.end();
  }
}
class Claw extends Play {
  start() {
    this.left = 18;
    this.st = 0;
    const { x, z } = this.q;
    this.c = [0.2, 0];
    this.y = 1.5;
    // A light on the pile, straight under the claw. Judging depth through glass was the whole problem.
    this.dot = new T.Mesh(
      new T.RingGeometry(0.05, 0.075, 32).rotateX(-PI / 2),
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }),
    );
    this.dot.renderOrder = 5;
    this.v.group.add(this.dot);
    this.cam([x + 0.25, 1.95, z + 2.1], [x, 1.2, z], 44);
  }
  controls() {
    return { stick: true, slots: { shoot: this.st ? 'Wait' : 'Drop the claw', pass: 'Stop playing' } };
  }
  down(s) {
    if (s === 'shoot' && !this.st) {
      this.st = 1;
      this.fx('hit');
    } else super.down(s);
  }
  tick(dt) {
    const v = this.v,
      { x, z } = this.q,
      I = this.w.app.input.move,
      C = this.c;
    if (!this.st) {
      this.left -= dt;
      C[0] = clamp(C[0] + I.x * dt * 0.55, -0.48, 0.48);
      C[1] = clamp(C[1] + I.y * dt * 0.55, -0.36, 0.36);
      const o = Math.min(...v.toys.map(t => Math.hypot(t.position.x - x - C[0], t.position.z - z - C[1])));
      this.dot.position.set(x + C[0], 1.0, z + C[1]);
      this.dot.material.color.setHex(o < 0.06 ? 0x4ef08a : o < 0.13 ? 0xffd34d : 0xffffff);
      this.say(`${Math.ceil(this.left)} seconds`, o < 0.06 ? 'Right on top of one. Now!' : undefined);
      if (this.left <= 0) this.st = 1;
    } else if (this.st === 1) {
      this.y -= dt * 0.65;
      const near = v.toys.map(t => [Math.hypot(t.position.x - x - C[0], t.position.z - z - C[1]), t]).sort((a, b) => a[0] - b[0])[0];
      this.near = near;
      if (this.y < (near?.[0] < 0.15 ? near[1].position.y + 0.36 : 0.98)) {
        this.st = 2;
        // Dead center holds. Off to one side it slips.
        const d = near?.[0] ?? 9;
        this.hold = d < 0.055 + (3 - this.hard) * 0.018 ? 2 : d < 0.13 ? 1 : 0;
        this.w.au.drop();
        this.w.app.input.feel('drop');
      }
    } else if (this.st === 2) {
      this.y += dt * 0.55;
      if (this.hold === 1 && this.y > 1.3) {
        this.slip = this.near[1];
        this.v0 = 0;
        this.hold = 0;
        this.fx('bad');
      }
      if (this.y >= 1.5) this.st = this.hold ? 3 : 5;
    } else if (this.st === 3) {
      const d = [-0.43 - C[0], 0.33 - C[1]],
        m = Math.hypot(...d),
        k = Math.min(1, (dt * 0.6) / Math.max(m, 0.001));
      C[0] += d[0] * k;
      C[1] += d[1] * k;
      if (m < 0.02) this.st = 4;
    } else if (this.st === 4) {
      const t = this.near[1];
      v.toys = v.toys.filter(q => q !== t);
      t.removeFromParent();
      this.st = 6;
      this.w.happy('A bear! It is coming home with you');
      this.w.carry(plush(0xd6a24a), 0.02);
      return this.finish(100, 15);
    } else if (this.st === 5 && !this.slip) return this.finish(10, 1);
    if (this.slip) {
      this.v0 += dt * 6;
      this.slip.position.y -= this.v0 * dt;
      if (this.slip.position.y < 0.81) {
        this.slip.position.y = 0.81;
        this.slip = null;
      }
    }
    v.claw.position.set(x + C[0], this.y, z + C[1]);
    const shut = this.st > 1 && this.st < 5 ? 0.35 : 0;
    v.fing.forEach(f => f.children.forEach(q => (q.rotation.x = 0.35 - shut)));
    if (this.hold) this.near[1].position.set(x + C[0], this.y - 0.36, z + C[1]);
  }
  end() {
    this.dot.removeFromParent();
    this.v.claw.position.set(this.q.x, 1.5, this.q.z);
    // Left early with one in the air: back in the pile.
    if (this.hold && this.st < 6) this.near[1].position.y = 0.81;
    if (this.slip) this.slip.position.y = 0.81;
    super.end();
  }
}
class Hockey extends Play {
  start() {
    const { x, z } = this.q;
    this.foe = npc(83, { top: 0x2b5fb9 });
    this.foe.at(x, z - 1.75, 0);
    this.v.group.add(this.foe.root);
    this.foe.play('console');
    this.me = [0, 0.85];
    this.op = [0, -0.85];
    this.sc = [0, 0];
    this.serve(1);
    this.cam([x, 2.35, z + 2.25], [x, 0.7, z - 0.15], 46);
  }
  serve(s) {
    this.p = [0, s * 0.3];
    this.pv = [(Math.random() - 0.5) * 0.3, s * 0.35];
    this.wait = 0.7;
  }
  controls() {
    return { stick: true, slots: { pass: 'Stop playing' } };
  }
  knock(m, mv) {
    const dx = this.p[0] - m[0],
      dz = this.p[1] - m[1],
      d = Math.hypot(dx, dz);
    if (d > 0.115) return;
    const nx = dx / (d || 1),
      nz = dz / (d || 1) || 1,
      into = (this.pv[0] - mv[0]) * nx + (this.pv[1] - mv[1]) * nz;
    this.p = [m[0] + nx * 0.116, m[1] + nz * 0.116];
    if (into >= 0) return;
    this.pv[0] -= into * 1.85 * nx;
    this.pv[1] -= into * 1.85 * nz;
    const s = Math.hypot(...this.pv),
      k = s > 3.4 ? 3.4 / s : 1;
    this.pv = this.pv.map(v => v * k);
    this.ral = (this.ral || 0) + 1;
    this.fx('hit');
  }
  tick(dt) {
    const I = this.w.app.input.move,
      { x, z } = this.q;
    this.t += dt;
    this.foe.update(dt);
    const mv = [I.x * 1.9, I.y * 1.9],
      a0 = [...this.me];
    this.me = [clamp(this.me[0] + mv[0] * dt, -0.5, 0.5), clamp(this.me[1] + mv[1] * dt, 0.1, 1.04)];
    // They guard the goal, and step up when the puck comes to them.
    const sp = [0.75, 1.05, 1.4][this.hard] * (this.sc[1] > this.sc[0] ? 0.88 : 1),
      go = this.p[1] < -0.05 ? [this.p[0], this.pv[1] > 0.4 ? -0.9 : this.p[1] - 0.07] : [this.p[0] * 0.55, -0.88],
      d = [go[0] - this.op[0], go[1] - this.op[1]],
      m = Math.hypot(...d),
      st = Math.min(m, sp * dt),
      ov = m > 0.001 ? d.map(q => ((q / m) * st) / Math.max(dt, 0.001)) : [0, 0];
    this.op = [clamp(this.op[0] + ov[0] * dt, -0.5, 0.5), clamp(this.op[1] + ov[1] * dt, -1.04, -0.1)];
    if ((this.wait -= dt) <= 0) {
      const mine = [(this.me[0] - a0[0]) / Math.max(dt, 0.001), (this.me[1] - a0[1]) / Math.max(dt, 0.001)];
      for (let n = 0; n < 3; n++) {
        this.p[0] += (this.pv[0] * dt) / 3;
        this.p[1] += (this.pv[1] * dt) / 3;
        if (Math.abs(this.p[0]) > 0.53) {
          this.p[0] = Math.sign(this.p[0]) * 0.53;
          this.pv[0] *= -0.92;
          this.fx('hit');
        }
        if (Math.abs(this.p[1]) > 1.08) {
          if (Math.abs(this.p[0]) < 0.22) return this.goal(this.p[1] < 0 ? 0 : 1);
          this.p[1] = Math.sign(this.p[1]) * 1.08;
          this.pv[1] *= -0.92;
          this.fx('hit');
        }
        this.knock(this.me, mine);
        this.knock(this.op, ov);
      }
      this.pv = this.pv.map(v => v * Math.exp(-dt * 0.22));
      // Never let it die in a corner.
      this.slow = Math.hypot(...this.pv) < 0.12 ? (this.slow || 0) + dt : 0;
      if (this.slow > 1.4) this.serve(this.p[1] > 0 ? 1 : -1);
    }
    this.v.puck.position.set(x + this.p[0], 0.776, z + this.p[1]);
    this.v.mal[0].position.set(x + this.me[0], 0.768, z + this.me[1]);
    this.v.mal[1].position.set(x + this.op[0], 0.768, z + this.op[1]);
    this.say(`You ${this.sc[0]}, them ${this.sc[1]}`);
    if (this.t > 90) this.finish(this.sc[0] * 30);
  }
  goal(who) {
    this.sc[who]++;
    // A long rally makes the goal worth more, and they get careless when they are ahead.
    if (!who && this.ral > 5) {
      this.extra = (this.extra || 0) + 10;
      this.w.ui.toast(`${this.ral}-hit rally: bonus`, 'good');
    }
    this.ral = 0;
    this.fx(who ? 'bad' : 'good');
    this.w.app.input.feel(who ? 'bad' : 'three');
    this.w.ui.toast(who ? 'They score' : 'Goal!', who ? '' : 'good');
    if (this.sc[who] >= 3) return this.finish(this.sc[0] * 30 + (who ? 0 : 60) + (this.extra || 0));
    this.serve(who ? 1 : -1);
  }
  end() {
    this.foe.dispose();
    const { x, z } = this.q;
    this.v.puck.position.set(x, 0.776, z);
    this.v.mal.forEach((m, i) => m.position.set(x, 0.768, z + (i ? -0.85 : 0.85)));
    super.end();
  }
}
class Fever extends Play {
  start() {
    this.left = 25;
    this.c = -1;
    this.run = 0;
    this.B = [];
    this.x = this.q.x - 0.8;
    this.cam([this.x - 1.15, 2.2, this.q.z + 3.6], [this.x, 1.75, this.q.z - 0.7], 46);
  }
  controls() {
    return { slots: { shoot: 'Hold, let go to shoot', pass: 'Stop playing' } };
  }
  down(s) {
    if (s === 'shoot' && this.c < 0 && this.left > 0) this.c = 0.12;
    else super.down(s);
  }
  up(s) {
    if (s === 'shoot' && this.c >= 0) this.shoot();
  }
  shoot() {
    const e = this.c - 0.78;
    this.c = -1;
    this.w.app.meter(null);
    this.w.act('throwT', 0.35);
    const b = makeBall(0.105);
    this.v.group.add(b);
    this.B.push({ b, t: 0, e, in: Math.abs(e) < [0.1, 0.08, 0.06][this.hard] });
    this.w.au.whoosh();
    this.w.app.input.feel('tap');
  }
  tick(dt) {
    if (this.left > 6 && this.left - dt <= 6) this.w.ui.big('Last six seconds', 'Everything counts double', 900);
    this.left -= dt;
    const z = this.q.z;
    if (this.c >= 0) {
      this.c += dt / 0.72;
      this.w.app.meter(V.set(this.x + 0.35, 1.4, this.q.at), this.c, 0.78, [0.1, 0.08, 0.06][this.hard]);
      if (this.c > 1.12) this.shoot();
    }
    for (const q of [...this.B]) {
      q.t += dt / 0.7;
      const u = Math.min(1, q.t),
        far = z - 0.78 - q.e * 1.4;
      if (q.t <= 1) q.b.position.set(this.x + 0.12 * (1 - u), lerp(1.5, 2.06, u) + Math.sin(u * PI) * 0.85, lerp(this.q.at - 0.3, far, u));
      else {
        if (!q.hit) {
          q.hit = 1;
          if (q.in) {
            this.run++;
            // The last six seconds are always worth double.
            this.n += (this.run > 2 ? 20 : 10) * (this.left < 6 ? 2 : 1);
            this.w.au.swish();
            this.w.app.input.feel('swish');
            if (this.run === 3) this.w.ui.toast('On fire: double points', 'good');
          } else {
            this.run = 0;
            this.w.au.rim();
            this.w.app.input.feel('rim');
          }
        }
        q.b.position.y -= dt * (1.5 + (q.t - 1) * 6);
        q.b.position.z += dt * (q.in ? 0.15 : 0.9);
      }
      q.b.rotation.x -= dt * 7;
      if (q.t > 1.7) {
        q.b.removeFromParent();
        this.B = this.B.filter(r => r !== q);
      }
    }
    this.say(`${this.n} points  ·  ${Math.max(0, Math.ceil(this.left))}s`, this.run > 2 ? 'Double points until you miss' : undefined);
    if (this.left <= 0 && !this.B.length) this.finish();
  }
  end() {
    this.w.app.meter(null);
    this.B.forEach(q => q.b.removeFromParent());
    super.end();
  }
}
const KIND = [OnScreen, OnScreen, OnScreen, Claw, Hockey, Fever];
const play = (w, i) => {
  if (w.app.credits() < COST) return w.ui.toast(`A game costs ${COST} credits`, 'bad');
  w.app.setCredits(w.app.credits() - COST);
  w.au.tone(1568, 0.07, { type: 'square', v: 0.07 });
  w.play1(new KIND[i](w, i));
};
// ---- repairs: open the back, then one of three short jobs ------------------------------------
const FIX = [
  { k: 'seq', title: 'Match the wires', moves: ['Red', 'Blue', 'Green', 'Gold'], poses: Array(4).fill('crouchwork'), n: 5, t: 8 },
  { k: 'time', title: 'Solder each joint as it lines up', label: 'Solder', n: 3, pose: 'crouchwork' },
  { k: 'steer', title: 'Slide the board back in, dead straight', hold: 2.4, t: 14 },
];
const mend = (w, i) => {
  if (w.tl != null && w.tl !== 3) return w.ui.toast('That needs the tester', 'bad');
  w.ask({ ...FIX[i % 3] }, ok => {
    if (!ok) return w.ui.toast('It sparks. Have another go', 'bad');
    mendGame(w.app, i);
    w.au.join();
    w.app.input.feel('good');
    if (w.mended) w.mended(i);
    else w.happy('Lights on, music on. It works');
  });
};
const PRIZE = [
  ['Sticker sheet', 10],
  ['Bear', 30],
  ['Giant bear', 70],
];
const prizes = w => {
  const n = w.app.day.tix || 0;
  w.ask(
    {
      k: 'pick',
      title: 'Prize counter',
      card: [['Your tickets', String(n)], ...PRIZE.map(([a, b]) => [a, `${b} tickets`])],
      opts: [...PRIZE.map(p => p[0]), 'Keep saving'],
    },
    (_, i) => {
      if (!PRIZE[i]) return;
      const [name, c] = PRIZE[i];
      if (n < c) return w.ui.toast(`${c - n} tickets short`, 'bad');
      w.app.day.tix = n - c;
      w.au.cash();
      if (i) {
        const p = plush(w.m.arena.color);
        if (i > 1) p.scale.setScalar(2);
        w.carry(p, 0.02);
      }
      w.happy(`${name}: all yours`);
    },
  );
};
const fixer = w => w.role === 'maintenance';
export const ARCADE_ACTS = [
  ...GAMES.map((q, i) => ({
    x: q.x - (i === 5 ? 0.8 : 0),
    z: q.at,
    r: 1,
    game: i,
    label(w) {
      const d = isDown(w.app, i);
      if (!d) return `Play ${q.name}, ${COST} credits`;
      return fixer(w) ? `Fix ${q.name}` : d === 2 ? null : 'Out of order: tell the staff';
    },
    do(w) {
      if (!isDown(w.app, i)) return play(w, i);
      if (fixer(w)) return mend(w, i);
      breakGame(w.app, i, 2);
      w.happy('“Thanks, sending somebody over”');
    },
  })),
  { x: DESK[0] - 1.5, z: DESK[1], r: 1.4, label: w => `Prize counter: ${w.app.day.tix || 0} tickets`, do: prizes },
];
