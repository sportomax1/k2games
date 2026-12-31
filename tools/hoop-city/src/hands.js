// Hands-on input for the jobs: pick things up, drag them, drop them, hold them,
// draw on them. One path serves the mouse, touch, keyboard and controllers; the
// last two steer an on-screen hand. Picking is done in screen space, so small
// props stay easy to grab on a phone.
import * as T from 'three';
import { h } from './ui.js';
import { clamp } from './anim.js';

const V = new T.Vector3();
const Q = new T.Vector3();
const N = new T.Vector3();
const ray = new T.Raycaster();
const P2 = new T.Vector2();
const plane = new T.Plane();

export class Hands {
  constructor(shift) {
    this.s = shift;
    this.app = shift.app;
    this.things = [];
    this.drops = [];
    this.held = null;
    this.boards = [];
    this.cur = { x: innerWidth / 2, y: innerHeight * 0.55 };
    this.mode = this.app.input.dev === 'touch' ? 'touch' : this.app.input.dev === 'pad' ? 'stick' : 'mouse';
    this.idle = 0;
    this.used = 0;
    this.vel = [0, 0];
    this.reticle = h('div.reticle', {}, h('i'));
    this.ghost = h('div.ghost', {}, '👆');
    this.rings = h('div.rings');
    this.el = h('div.hands', {}, this.rings, this.ghost, this.reticle);
    this.app.ui.root.append(this.el);
  }
  // thing: { obj | at, r, grab, tap, hold, up, y, lift, scale, on, off, plane, onGrab, onMove, onMiss }
  add(t) {
    t = { r: 46, live: true, ...t };
    if (t.grab) {
      t.home = t.obj.position.clone();
      t.hq = t.obj.quaternion.clone();
    }
    this.things.push(t);
    return t;
  }
  // drop: { obj | at, r, take(thing) -> truthy if it belongs, put(thing), no(thing) }
  drop(d) {
    d = { r: 70, ...d };
    this.drops.push(d);
    return d;
  }
  // A flat mesh to draw on. on(phase, u, v)
  board(mesh, on) {
    const b = { mesh, on };
    this.boards.push(b);
    return b;
  }
  remove(t) {
    if (!t) return;
    if (this.held === t) this.held = null;
    this.things = this.things.filter(q => q !== t);
    this.drops = this.drops.filter(q => q !== t);
    this.boards = this.boards.filter(q => q !== t);
  }
  clear() {
    this.held = this.pen = this.pressed = null;
    this.things = [];
    this.drops = [];
    this.boards = [];
  }
  where(t, out = V) {
    if (t.at) return out.copy(typeof t.at === 'function' ? t.at() : t.at);
    t.obj.getWorldPosition(out);
    if (t.y) out.y += t.y;
    return out;
  }
  px(v) {
    Q.copy(v).project(this.app.stage.camera);
    return [(Q.x * 0.5 + 0.5) * innerWidth, (0.5 - Q.y * 0.5) * innerHeight, Q.z < 1];
  }
  // Pick radius: larger on phones, scaled with the window.
  rad(t) {
    return t.r * (this.mode === 'touch' ? 1.15 : 1) * clamp(Math.min(innerWidth, innerHeight) / 620, 0.72, 1.6);
  }
  near(list, x, y, ok) {
    let best = null,
      m = 1;
    for (const t of list) {
      if (t.live === false || (ok && !ok(t))) continue;
      const [a, b, vis] = this.px(this.where(t));
      if (!vis) continue;
      const d = Math.hypot(a - x, b - y) / this.rad(t) - (t.first || 0);
      if (d < m) {
        m = d;
        best = t;
      }
    }
    return best;
  }
  aim(x, y) {
    ray.setFromCamera(P2.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.app.stage.camera);
    return ray;
  }
  // Point under the cursor on a plane through p (facing the camera unless n is given).
  on(x, y, p, n, out = new T.Vector3()) {
    this.app.stage.camera.getWorldDirection(N);
    plane.setFromNormalAndCoplanarPoint(n ? N.copy(n) : N, p);
    return this.aim(x, y).ray.intersectPlane(plane, out);
  }
  uv(b, x, y) {
    return this.aim(x, y).intersectObject(b.mesh, false)[0]?.uv || null;
  }
  // ---- pointer path. Returns true when the press belongs to the job.
  down(x, y, src) {
    if (this.dead) return false;
    if (src) this.mode = src;
    this.cur.x = x;
    this.cur.y = y;
    this.idle = 0;
    this.vel = [0, 0];
    if (this.held || this.pen) return true;
    const t = this.near(this.things, x, y);
    if (t) {
      this.used++;
      if (t.grab) {
        if (t.can && !t.can()) return true;
        this.held = t;
        t.back = 0;
        this.from = [x, y];
        this.dep = this.where(t, new T.Vector3());
        t.onGrab?.(t);
        this.app.audio.grab();
        this.app.input.feel('grab');
      } else if (t.hold) {
        this.app.input.feel('tick');
        this.pressed = t;
        t.hold(t);
      } else {
        this.app.input.feel('tick');
        t.tap?.(t);
      }
      return true;
    }
    for (const b of this.boards) {
      const u = this.uv(b, x, y);
      if (u) {
        this.pen = b;
        this.used++;
        b.on('down', u.x, u.y);
        return true;
      }
    }
    if (this.free) {
      this.pen = { free: 1 };
      this.free('down', x, y);
      return true;
    }
    return false;
  }
  move(x, y, src) {
    if (this.dead) return false;
    if (src) this.mode = src;
    const c = this.cur;
    this.vel = [this.vel[0] * 0.5 + (x - c.x) * 0.5, this.vel[1] * 0.5 + (y - c.y) * 0.5];
    c.x = x;
    c.y = y;
    if (this.pen?.free) this.free?.('move', x, y);
    else if (this.pen) {
      const u = this.uv(this.pen, x, y);
      if (u) this.pen.on('move', u.x, u.y);
    }
    return !!(this.held || this.pen || this.pressed);
  }
  up() {
    if (this.dead) return;
    this.idle = 0;
    if (this.pen) {
      const p = this.pen;
      this.pen = null;
      p.free ? this.free?.('up', this.cur.x, this.cur.y) : p.on('up', 0, 0);
      return;
    }
    if (this.pressed) {
      const p = this.pressed;
      this.pressed = null;
      p.up?.(p);
      return;
    }
    const t = this.held;
    if (!t) return;
    this.held = null;
    // A thing can be dropped where the finger is or where the object itself is drawn.
    const o = this.px(this.where(t));
    const list = this.drops.filter(d => !d.kinds || d.kinds.includes(t.kind));
    const d = this.near(list, this.cur.x, this.cur.y) || this.near(list, o[0], o[1]);
    const tapped = Math.hypot(this.cur.x - this.from[0], this.cur.y - this.from[1]) < 9;
    if (d && !(tapped && t.auto)) {
      const ok = d.take ? d.take(t) : true;
      if (ok) {
        this.app.audio.drop();
        this.app.input.feel('drop');
        if (d.put(t) === false) t.back = 1;
      } else {
        t.back = 1;
        this.app.input.feel('nope');
        d.no?.(t);
      }
    } else if (tapped && t.auto) t.auto(t);
    else if (t.onMiss?.(t, this.vel) !== true) t.back = 1;
  }
  // ---- stick and keyboard hand
  jump(dx, dy) {
    this.mode = 'stick';
    this.idle = 0;
    const L = this.held
      ? this.drops
      : [...this.things.filter(t => t.live !== false), ...this.boards.map(b => ({ at: b.mesh.getWorldPosition(new T.Vector3()) }))];
    let best = null,
      m = 1e9;
    for (const t of L) {
      const [a, b, vis] = this.px(this.where(t));
      if (!vis) continue;
      const x = a - this.cur.x,
        y = b - this.cur.y,
        f = x * dx + y * dy,
        s = Math.abs(x * dy) + Math.abs(y * dx);
      if (f < 12) continue;
      if (f + s * 2 < m) {
        m = f + s * 2;
        best = [a, b];
      }
    }
    if (best) this.move(best[0], best[1]);
  }
  update(dt) {
    const I = this.app.input,
      mv = I.move,
      m = Math.hypot(mv.x, mv.y);
    if (m > 0.15 && !this.walk) {
      this.mode = 'stick';
      this.sp = Math.min(1, (this.sp || 0.35) + dt * 2.2);
      const k = Math.min(innerWidth, innerHeight * 1.6) * 0.85 * this.sp * (I.sprint ? 1.6 : 1) * (this.pen ? 0.5 : 1) * dt;
      this.move(clamp(this.cur.x + mv.x * k, 8, innerWidth - 8), clamp(this.cur.y + mv.y * k, 8, innerHeight - 8));
      this.idle = 0;
    } else {
      this.sp = 0.35;
      // Settle on whatever is closest once the stick is let go.
      if (this.mode === 'stick' && !this.pen && !this.pressed) {
        const t = this.near(this.held ? this.drops : this.things, this.cur.x, this.cur.y);
        if (t) {
          const [a, b] = this.px(this.where(t));
          const e = 1 - Math.exp(-dt * 9);
          this.cur.x += (a - this.cur.x) * e;
          this.cur.y += (b - this.cur.y) * e;
        }
      }
    }
    this.idle += dt;
    const t = this.held;
    if (t) {
      const off = this.mode === 'touch' ? 34 : 0;
      const p = this.on(this.cur.x, this.cur.y - off, t.plane?.p || this.dep, t.plane?.n);
      if (p) {
        t.limit?.(p);
        t.obj.parent.worldToLocal(p);
        t.obj.position.lerp(p, 1 - Math.exp(-dt * 22));
        t.onMove?.(t, dt);
      }
    }
    for (const q of this.things)
      if (q.back && q !== t) {
        q.obj.position.lerp(q.home, 1 - Math.exp(-dt * 12));
        q.obj.quaternion.slerp(q.hq, 1 - Math.exp(-dt * 12));
        if (q.obj.position.distanceTo(q.home) < 0.004) {
          q.obj.position.copy(q.home);
          q.back = 0;
          q.onHome?.(q);
        }
      }
    this.overlay();
  }
  overlay() {
    const modal = this.app.ui.modal;
    this.el.style.display = modal ? 'none' : '';
    if (modal) return;
    const R = this.reticle,
      hov = this.held || this.near(this.things, this.cur.x, this.cur.y);
    R.style.display = this.mode === 'stick' ? '' : 'none';
    R.style.transform = `translate(${this.cur.x}px,${this.cur.y}px)`;
    R.className = 'reticle' + (this.held || this.pressed || this.pen ? ' shut' : hov ? ' hov' : '');
    this.app.stage.r.domElement.style.cursor =
      this.mode === 'mouse' ? (this.held ? 'grabbing' : hov ? (hov.grab ? 'grab' : 'pointer') : this.boards.length ? 'crosshair' : '') : '';
    // Rings: where a held thing can go, or what can be picked up right now.
    const L = [];
    if (this.held) for (const d of this.drops) !d.quiet && (!d.kinds || d.kinds.includes(this.held.kind)) && L.push([d, 'to']);
    else {
      if (hov) L.push([hov, 'hov']);
      for (const q of this.things) if (q.call && q !== hov && q.live !== false) L.push([q, 'call']);
    }
    while (this.rings.children.length < L.length) this.rings.append(h('i'));
    [...this.rings.children].forEach((e, i) => {
      const q = L[i];
      if (!q) return (e.style.display = 'none');
      const [x, y, vis] = this.px(this.where(q[0])),
        r = this.rad(q[0]) * (q[1] === 'hov' ? 0.8 : 0.9);
      e.style.display = vis ? '' : 'none';
      e.className = q[1];
      e.style.width = e.style.height = r * 2 + 'px';
      e.style.transform = `translate(${x - r}px,${y - r}px)`;
    });
    // Ghost hand: shows the next move when the player has stopped, or has not started.
    const g = this.idle > (this.used ? 5 : 1.6) && !this.held && !this.pen ? this.s.hint?.() : null;
    this.ghost.style.display = g ? '' : 'none';
    if (g) {
      const a = this.px(g.a),
        b = this.px(g.b || g.a),
        u = (this.s.t * 0.7) % 1,
        k = clamp((u - 0.2) / 0.55),
        e = k * k * (3 - 2 * k);
      this.ghost.style.transform = `translate(${a[0] + (b[0] - a[0]) * e}px,${a[1] + (b[1] - a[1]) * e}px) scale(${g.b ? 1 : 1 + 0.16 * Math.sin(this.s.t * 6)})`;
      this.ghost.style.opacity = g.b ? Math.min(1, u * 8, (1 - u) * 8) : 1;
    }
  }
  dispose() {
    this.dead = 1;
    this.clear();
    this.clear();
    this.free = null;
    this.el.remove();
    this.app.stage.r.domElement.style.cursor = '';
  }
}

// Tracing or painting on a canvas-backed mesh. A guide is a list of [u, v]
// points; progress is how much of it has been covered, neatness how much of the
// ink stayed near it.
export class Pen {
  constructor({ canvas, texture, aspect = 1, base, color = '#111', width = 9, reach = 0.045 }) {
    Object.assign(this, { c: canvas, t: texture, aspect, base, color, width, reach });
    this.x = canvas.getContext('2d');
    this.reset();
  }
  reset(guide = null) {
    this.guideColor = null;
    this.guide = guide?.map(([u, v]) => ({ u, v, on: 0 })) || null;
    this.ink = 0;
    this.off = 0;
    this.last = null;
    this.paint();
  }
  paint() {
    const { x, c } = this;
    x.globalAlpha = 1;
    x.setLineDash([]);
    this.base?.(x, c.width, c.height);
    if (this.guide) {
      x.save();
      x.strokeStyle = this.guideColor || 'rgba(255,170,40,.95)';
      x.lineWidth = this.width * 0.8;
      x.lineCap = 'round';
      x.setLineDash([2, this.width * 1.9]);
      x.beginPath();
      this.guide.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p.u * c.width, (1 - p.v) * c.height));
      x.stroke();
      x.setLineDash([]);
      const s = this.guide[0];
      x.fillStyle = '#ff7a1f';
      x.beginPath();
      x.arc(s.u * c.width, (1 - s.v) * c.height, this.width * 1.5, 0, 7);
      x.fill();
      x.restore();
    }
    this.t.needsUpdate = true;
  }
  stroke(phase, u, v) {
    const { x, c } = this;
    if (phase === 'up') {
      this.last = null;
      return;
    }
    const X = u * c.width,
      Y = (1 - v) * c.height,
      l = phase === 'down' || !this.last ? [X, Y, u, v] : this.last;
    x.strokeStyle = this.color;
    x.lineWidth = this.width;
    x.lineCap = x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(l[0], l[1]);
    x.lineTo(X + 0.01, Y);
    x.stroke();
    this.t.needsUpdate = true;
    const n = Math.max(1, Math.ceil(Math.hypot(u - l[2], (v - l[3]) / this.aspect) / 0.012));
    for (let i = 1; i <= n; i++) this.touch(l[2] + ((u - l[2]) * i) / n, l[3] + ((v - l[3]) * i) / n);
    this.last = [X, Y, u, v];
  }
  touch(u, v) {
    this.ink++;
    if (!this.guide) return;
    let m = 9;
    for (const g of this.guide) {
      const d = Math.hypot(g.u - u, (g.v - v) / this.aspect);
      if (d < this.reach) g.on = 1;
      m = Math.min(m, d);
    }
    if (m > this.reach * 1.25) this.off++;
  }
  get done() {
    return this.guide ? this.guide.filter(g => g.on).length / this.guide.length : 0;
  }
  get neat() {
    return this.ink ? 1 - this.off / this.ink : 1;
  }
  // Where the pen should go next, for the ghost hand and for tests.
  next(n = 1) {
    if (!this.guide) return null;
    const i = this.guide.findIndex(g => !g.on);
    return i < 0 ? null : [this.guide[i], this.guide[Math.min(this.guide.length - 1, i + n)]];
  }
}
// Densify a polyline or Catmull-Rom control points into guide points.
export const path = (pts, n = 40) => new T.CatmullRomCurve3(pts.map(([u, v]) => new T.Vector3(u, v, 0))).getSpacedPoints(n).map(p => [p.x, p.y]);
