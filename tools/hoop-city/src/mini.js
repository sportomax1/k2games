// Short hands-on tasks you stop and do on the spot. Each is played with the buttons or the
// sticks, lasts a few seconds, and is over when `done(ok)` is called.
//   mash   work two buttons, left hand and right hand. The same one twice is worth half
//   seq    follow the moves in order. On Legend they hide after a look
//   steer  keep the marker centered with the left stick. An arrow warns you of the next push
//   find   turn with the look stick until the target is in the middle of the view: it pings when warm
//   pick   read the card, then choose. With no right answer it is a menu
//   time   press as the marker crosses the zone, which moves and shrinks. One slip is forgiven
//   fill   hold to fill, let go at the line, a few times over
//   sort   one thing after another: send each to the right place
//   aim    steer a sight onto something that will not keep still, and hold it there
import * as T from 'three';
import { h } from './ui.js';
import { clamp } from './anim.js';
import { shuffle, wrap } from './shift.js';

const KEYS = ['shoot', 'pass', 'steal', 'skill'];
const D = new T.Vector3();
const num = L => L.every(q => /^-?[\d.,]+$/.test(q));
export class Mini {
  constructor(s, g, done) {
    // The right answer is never always the first button.
    if (g.k === 'pick' && g.ans != null && !num(g.opts)) {
      this.ord = shuffle(g.opts.map((_, i) => i));
      g = { ...g, opts: this.ord.map(i => g.opts[i]), ans: this.ord.indexOf(+g.ans) };
    }
    Object.assign(this, { s, g, done, t: 0, p: 0, x: 0, y: 0, v: 0, i: 0, slips: 0 });
    this.max = g.t || { mash: 6, seq: 6.5, steer: 10, find: 14, pick: 10, time: 11, fill: 10, sort: 14, aim: 10 }[g.k];
    this.hard = s.app.opt.level;
    if (g.k === 'seq') {
      this.list = [];
      for (let i = 0; i < (g.n || 4); i++) {
        const q = shuffle([0, 1, 2, 3]).find(c => c !== this.list.at(-1));
        this.list.push(q);
      }
    }
    if (g.k === 'sort') this.list = Array.from({ length: g.n || 6 }, (_, i) => shuffle(g.items.filter(q => q !== this.last1 || i === 0)).at(0));
    if (g.k === 'time') this.x = -1;
    if (g.k === 'time' || g.k === 'fill') this.zone();
    if (g.k === 'steer') {
      this.push = Math.random() < 0.5 ? -1 : 1;
      this.flip = 1.6;
    }
    if (g.k === 'aim') this.ph = Math.random() * 6;
    this.bar = h('i');
    this.time = h('i');
    this.body = h('div.mb');
    this.node = h('div.mini.m-' + g.k, {}, h('b', {}, g.title), this.body, h('u', {}, this.time));
    s.ui.hud.append(this.node);
    if (g.k === 'find') s.ui.hud.append((this.ring = h('div.reticle')));
    this.draw();
  }
  // Where to press or let go this time.
  zone() {
    const k = this.g.k === 'fill';
    this.w = (k ? 0.1 : 0.25) - this.i * (k ? 0.012 : 0.025) - this.hard * (k ? 0.012 : 0.02);
    this.c = k ? 0.55 + Math.random() * 0.33 : this.i ? Math.random() * 0.9 - 0.4 : 0;
  }
  draw() {
    const g = this.g,
      B = this.body,
      I = this.s.app.input,
      L = [];
    if (g.k === 'seq') {
      const hide = this.hard > 1 && this.t > 1.8;
      B.replaceChildren(
        ...this.list.map((q, i) =>
          h(
            'span' + (i < this.i ? '.ok' : i === this.i ? '.now' : ''),
            {},
            hide && i > this.i ? '?' : g.moves[q],
            i === this.i && I.dev !== 'touch' ? h('kbd', {}, I.hint(KEYS[q])) : null,
          ),
        ),
      );
    } else if (g.k === 'pick') B.replaceChildren(...g.card.map(([a, b]) => h('div.row', {}, h('small', {}, a), h('strong', {}, b))));
    else if (g.k === 'steer') B.replaceChildren(h('div.lane', {}, h('em'), (this.dot = h('i')), (this.warn = h('strong'))));
    else if (g.k === 'time') {
      const a = (this.c - this.w + 1) * 50,
        b = (1 - this.c - this.w) * 50;
      B.replaceChildren(h('div.lane', {}, h('em', { style: `inset:0 ${b}% 0 ${a}%` }), (this.dot = h('i'))));
      for (let i = 0; i < (g.n || 1); i++) L.push(h('s' + (i < this.i ? '.ok' : '')));
    } else if (g.k === 'fill') {
      B.replaceChildren(
        h('div.lane.pour', {}, this.bar, h('em', { style: `inset:0 ${(1 - this.c - this.w) * 100}% 0 ${(this.c - this.w) * 100}%` })),
      );
      for (let i = 0; i < (g.n || 3); i++) L.push(h('s' + (i < this.i ? '.ok' : '')));
    } else if (g.k === 'sort') {
      const q = this.list[this.i];
      B.replaceChildren(h('div.thing', {}, q[0]), h('div.fill', {}, this.bar));
      for (let i = 0; i < this.list.length; i++) L.push(h('s' + (i < this.i ? '.ok' : '')));
    } else if (g.k === 'aim') B.replaceChildren(h('div.field', {}, (this.tgt = h('em', {}, g.icon || '🎯')), (this.dot = h('i'))));
    else B.replaceChildren(h('div.fill', {}, this.bar));
    if (L.length) B.append(h('div.pips', {}, ...L));
  }
  // What the buttons do meanwhile.
  controls() {
    const g = this.g;
    if (g.k === 'seq' || g.k === 'sort') return { stick: false, eye: false, slots: Object.fromEntries(g.moves.map((m, i) => [KEYS[i], m])) };
    if (g.k === 'pick') return { stick: false, eye: true, slots: Object.fromEntries(g.opts.map((m, i) => [KEYS[i], m])) };
    if (g.k === 'mash') return { stick: false, eye: false, slots: { shoot: g.label || 'Left hand', pass: g.other || 'And again' } };
    if (g.k === 'fill') return { stick: false, eye: false, slots: { shoot: g.label || 'Hold to fill' } };
    if (g.k === 'time') return { stick: false, eye: false, slots: { shoot: g.label || 'Now' } };
    return { stick: g.k === 'steer' || g.k === 'aim', eye: g.k === 'find', slots: {} };
  }
  slip() {
    const s = this.s;
    s.au.tone(170, 0.14, { v: 0.14 });
    s.app.input.feel('nope');
    this.node.classList.remove('shake');
    void this.node.offsetWidth;
    this.node.classList.add('shake');
    if (++this.slips > (this.g.k === 'sort' ? 2 : 1)) this.end(false);
  }
  step(pose, f = 420) {
    const s = this.s;
    s.act(pose || 'serve', 0.45);
    s.au.tone(f + this.i * 90, 0.09, { v: 0.13 });
    s.app.input.feel('good');
    this.i++;
  }
  down(k) {
    const g = this.g,
      s = this.s;
    if (this.over) return;
    if (g.k === 'mash' && (k === 'shoot' || k === 'pass')) {
      this.p += (k === this.was ? 0.5 : 1.15) / (g.n || 14);
      this.was = k;
      s.act(g.pose || 'serve', 0.35);
      s.au.tone((k === 'shoot' ? 300 : 360) + this.p * 420, 0.04, { v: 0.1 });
      s.app.input.feel('tick');
      if (this.p >= 1) this.end(true);
    } else if (g.k === 'seq' && KEYS.includes(k)) {
      const q = KEYS.indexOf(k);
      if (q !== this.list[this.i]) return this.slip();
      g.step?.(this.i);
      this.step(g.poses?.[q] || 'highfive');
      if (this.i >= this.list.length) this.end(true);
      else this.draw();
    } else if (g.k === 'sort' && KEYS.includes(k)) {
      if (KEYS.indexOf(k) !== this.list[this.i][1]) return this.slip();
      this.step(g.pose);
      this.v = 0;
      if (this.i >= this.list.length) this.end(true);
      else this.draw();
    } else if (g.k === 'pick' && KEYS.indexOf(k) >= 0 && KEYS.indexOf(k) < g.opts.length) {
      const i = KEYS.indexOf(k);
      this.chose = this.ord ? this.ord[i] : i;
      this.end(g.ans == null || i === +g.ans);
    } else if (g.k === 'time' && k === 'shoot') {
      if (Math.abs(this.x - this.c) > this.w) return this.slip();
      this.step(g.pose || 'handsup', 520);
      if (this.i >= (g.n || 1)) return this.end(true);
      this.x = -1;
      this.zone();
      this.draw();
    } else if (g.k === 'fill' && k === 'shoot') {
      this.on = 1;
      this.p = 0;
    }
  }
  // The button coming up again. Only filling cares.
  pour() {
    const g = this.g;
    this.on = 0;
    if (Math.abs(this.p - this.c) > this.w) {
      this.s.ui.toast(this.p > this.c ? 'Too much' : 'A little more', 'bad');
      this.p = 0;
      return this.slip();
    }
    this.p = 0;
    this.step(g.pose);
    if (this.i >= (g.n || 3)) return this.end(true);
    this.zone();
    this.draw();
  }
  tick(dt) {
    if (this.over) return;
    this.t += dt;
    const g = this.g,
      s = this.s,
      I = s.app.input;
    this.time.style.width = clamp(1 - this.t / this.max) * 100 + '%';
    if (g.k === 'mash') {
      this.p = Math.max(0, this.p - dt * 0.09 * s.rush);
      this.bar.style.width = this.p * 100 + '%';
    } else if (g.k === 'seq') {
      if (this.hard > 1 && this.t > 1.8 && !this.hid) ((this.hid = 1), this.draw());
    } else if (g.k === 'steer') {
      // It wants to fall one way, then the other. Lean against it.
      const hard = 0.75 + s.rush * 0.35;
      if ((this.flip -= dt) < 0) {
        this.push = this.nx || -this.push;
        this.nx = 0;
        this.flip = 1.1 + Math.random() * 1.5;
      } else if (this.flip < 0.45) this.nx = -this.push;
      this.warn.textContent = this.nx ? (this.nx > 0 ? '▶▶' : '◀◀') : '';
      this.warn.className = this.nx > 0 ? 'r' : 'l';
      this.v += (this.push * 1.5 * hard + this.x * 1.7 + Math.sin(this.t * 3.1) * 0.7 + clamp(I.move.x, -1, 1) * 5.6) * dt;
      this.v *= Math.exp(-dt * 1.9);
      this.x += this.v * dt;
      this.dot.style.left = 50 + clamp(this.x, -1, 1) * 46 + '%';
      this.dot.className = Math.abs(this.x) < 0.36 ? 'ok' : '';
      if (Math.abs(this.x) < 0.36) this.p += dt / (g.hold || 3);
      g.move?.(this.x);
      if (Math.abs(this.x) > 1) {
        this.x = this.v = 0;
        return this.slip();
      }
      this.time.style.width = clamp(this.p) * 100 + '%';
      if (this.p >= 1) return this.end(true);
    } else if (g.k === 'time') {
      this.x += dt * (1.05 + this.i * 0.22) * (0.75 + s.rush * 0.3);
      this.dot.style.left = 50 + clamp(this.x, -1, 1) * 46 + '%';
      this.dot.className = Math.abs(this.x - this.c) < this.w ? 'ok' : '';
      if (this.x > 1) {
        this.x = -1;
        return this.slip();
      }
    } else if (g.k === 'fill') {
      // Slow at first, then it comes with a rush.
      if (this.on) {
        this.p += dt * (0.32 + this.p * 0.75) * (0.8 + s.rush * 0.25);
        if (!this.held(I) || this.p > 1) this.pour();
        else if (this.t % 0.1 < dt) s.au.tone(220 + this.p * 500, 0.03, { v: 0.05 });
        if (this.over) return;
      }
      this.bar.style.width = clamp(this.p) * 100 + '%';
    } else if (g.k === 'sort') {
      this.v += dt / (2.9 - Math.min(1.2, this.i * 0.15) - this.hard * 0.4);
      this.bar.style.width = clamp(1 - this.v) * 100 + '%';
      if (this.v >= 1) {
        this.v = 0;
        return this.slip();
      }
    } else if (g.k === 'aim') {
      const q = this.t * (0.75 + this.hard * 0.18) + this.ph,
        tx = Math.sin(q * 1.3) * 0.7 + Math.sin(q * 2.9) * 0.16,
        ty = Math.cos(q * 1.7) * 0.6;
      this.off2 = [tx - this.x, ty - this.y];
      this.x = clamp(this.x + I.move.x * dt * 2.4, -1, 1);
      this.y = clamp(this.y + I.move.y * dt * 2.4, -1, 1);
      const on = Math.hypot(tx - this.x, (ty - this.y) * 0.7) < 0.24;
      this.p = clamp(this.p + (on ? dt / (g.hold || 1.6) : -dt * 0.25));
      if (on && this.t % 0.22 < dt) s.au.tone(420 + this.p * 480, 0.04, { v: 0.07 });
      for (const [e, x, y] of [
        [this.tgt, tx, ty],
        [this.dot, this.x, this.y],
      ]) {
        e.style.left = 50 + x * 44 + '%';
        e.style.top = 50 + y * 40 + '%';
      }
      this.dot.className = on ? 'ok' : '';
      this.time.style.width = this.p * 100 + '%';
      if (this.p >= 1) return this.end(true);
    } else if (g.k === 'find') {
      const cam = s.app.stage.camera,
        q = g.target();
      cam.getWorldDirection(D);
      const a = wrap(Math.atan2(q.x - cam.position.x, q.z - cam.position.z) - Math.atan2(D.x, D.z));
      this.off = a;
      const on = Math.abs(a) < 0.1;
      this.p = clamp(this.p + (on ? dt / 0.8 : -dt));
      this.ring.classList.toggle('on', on);
      this.bar.style.width = this.p * 100 + '%';
      // Warmer, colder.
      if ((this.ping = (this.ping || 0) - dt) < 0) {
        this.ping = 0.14 + Math.abs(a) * 0.3;
        s.au.tone(880 - Math.abs(a) * 160, 0.03, { v: 0.05 });
      }
      // A nudge in the right direction if you are stuck.
      if (this.t > 5) this.ring.dataset.way = on ? '' : a > 0 ? '◀' : '▶';
      if (this.p >= 1) return this.end(true);
    }
    if (this.t > this.max) this.end(false);
  }
  held(I) {
    return I.isDown('shoot') || I.held.has('shoot');
  }
  // How the autopilot plays each of them.
  auto(P, dt) {
    const g = this.g,
      m = P.app.input.auto;
    if (this.t < 0.5) return;
    if (g.k === 'mash') P.ready(0.13) && P.tap(this.was === 'shoot' ? 'pass' : 'shoot');
    else if (g.k === 'seq') P.ready(0.4) && P.tap(KEYS[this.list[this.i]]);
    else if (g.k === 'sort') P.ready(0.6) && P.tap(KEYS[this.list[this.i][1]]);
    else if (g.k === 'pick') this.t > 1.4 && P.ready(1) && P.tap(KEYS[g.ans ?? g.best ?? 0]);
    else if (g.k === 'time') Math.abs(this.x - this.c) < this.w * 0.5 && P.ready(0.2) && P.tap('shoot');
    else if (g.k === 'steer') m.x = clamp(-(this.x * 3.2 + this.v * 1.3 + this.push * 0.3), -1, 1);
    else if (g.k === 'aim') [m.x, m.y] = this.off2 ? this.off2.map(v => clamp(v * 5, -1, 1)) : [0, 0];
    else if (g.k === 'find') P.app.orbit.x += clamp((this.off || 0) * 3, -1.6, 1.6) * dt;
    else if (g.k === 'fill') {
      if (!this.on) P.held ? P.free() : P.ready(0.4) && P.hold('shoot');
      else if (this.p > this.c - 0.015) P.free();
    }
  }
  end(ok) {
    if (this.over) return;
    this.over = 1;
    this.close();
    // Quick and clean is worth a little more.
    if (ok && !this.slips && ['mash', 'seq', 'sort'].includes(this.g.k) && this.t < this.max * 0.5) {
      this.s.pts += 4;
      this.s.ui.toast('Flawless', 'good');
    }
    this.done(ok, this.chose);
  }
  close() {
    this.node.remove();
    this.ring?.remove();
  }
}
