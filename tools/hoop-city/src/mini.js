// Short hands-on tasks you stop and do on the spot. Each is played with the buttons or the
// sticks, lasts a few seconds, and is over when `done(ok)` is called.
//   mash   tap fast enough to fill the bar
//   seq    follow the moves in order
//   steer  keep the marker centered with the left stick
//   find   turn with the look stick until the target is in the middle of the view
//   pick   read the card, then choose. With no right answer it is a menu
//   time   press as the marker crosses the middle, a few times in a row
import * as T from 'three';
import { h } from './ui.js';
import { clamp } from './anim.js';
import { shuffle, wrap } from './shift.js';

const KEYS = ['shoot', 'pass', 'steal', 'skill'];
const D = new T.Vector3();
export class Mini {
  constructor(s, g, done) {
    Object.assign(this, { s, g, done, t: 0, p: 0, x: 0, v: 0, i: 0 });
    this.max = g.t || { mash: 5, seq: 6.5, steer: 9, find: 14, pick: 10, time: 9 }[g.k];
    if (g.k === 'seq') {
      this.list = [];
      for (let i = 0; i < (g.n || 4); i++) {
        const q = shuffle([0, 1, 2, 3]).find(c => c !== this.list.at(-1));
        this.list.push(q);
      }
    }
    if (g.k === 'time') this.x = -1;
    if (g.k === 'steer') this.push = Math.random() < 0.5 ? -1 : 1;
    this.bar = h('i');
    this.time = h('i');
    this.body = h('div.mb');
    this.node = h('div.mini.m-' + g.k, {}, h('b', {}, g.title), this.body, h('u', {}, this.time));
    s.ui.hud.append(this.node);
    if (g.k === 'find') s.ui.hud.append((this.ring = h('div.reticle')));
    this.draw();
  }
  draw() {
    const g = this.g,
      B = this.body;
    if (g.k === 'seq') B.replaceChildren(...this.list.map((q, i) => h('span' + (i < this.i ? '.ok' : i === this.i ? '.now' : ''), {}, g.moves[q])));
    else if (g.k === 'pick') B.replaceChildren(...g.card.map(([a, b]) => h('div.row', {}, h('small', {}, a), h('strong', {}, b))));
    else if (g.k === 'steer' || g.k === 'time') B.replaceChildren(h('div.lane', {}, h('em'), (this.dot = h('i'))));
    else B.replaceChildren(h('div.fill', {}, this.bar));
  }
  // What the buttons do meanwhile.
  controls() {
    const g = this.g;
    if (g.k === 'seq') return { stick: false, eye: false, slots: Object.fromEntries(g.moves.map((m, i) => [KEYS[i], m])) };
    if (g.k === 'pick') return { stick: false, eye: true, slots: Object.fromEntries(g.opts.map((m, i) => [KEYS[i], m])) };
    if (g.k === 'mash' || g.k === 'time') return { stick: false, eye: false, slots: { shoot: g.label || 'Now' } };
    return { stick: g.k === 'steer', eye: g.k === 'find', slots: {} };
  }
  down(k) {
    const g = this.g,
      s = this.s;
    if (this.over) return;
    if (g.k === 'mash' && k === 'shoot') {
      this.p += 1 / (g.n || 14);
      s.act(g.pose || 'serve', 0.35);
      s.au.tone(300 + this.p * 420, 0.04, { v: 0.1 });
      s.app.input.feel('tick');
      if (this.p >= 1) this.end(true);
    } else if (g.k === 'seq' && KEYS.includes(k)) {
      const q = KEYS.indexOf(k);
      if (q !== this.list[this.i]) {
        this.slips = (this.slips || 0) + 1;
        s.au.tone(170, 0.14, { v: 0.14 });
        s.app.input.feel('nope');
        if (this.slips > 1) this.end(false);
        return;
      }
      s.act(g.poses?.[q] || 'highfive', 0.45);
      s.au.tone(420 + this.i * 90, 0.08, { v: 0.12 });
      s.app.input.feel('tap');
      g.step?.(this.i);
      if (++this.i >= this.list.length) this.end(true);
      else this.draw();
    } else if (g.k === 'pick' && KEYS.indexOf(k) >= 0 && KEYS.indexOf(k) < g.opts.length) {
      this.chose = KEYS.indexOf(k);
      this.end(g.ans == null || this.chose === +g.ans);
    } else if (g.k === 'time' && k === 'shoot') {
      if (Math.abs(this.x) > 0.24) {
        s.au.tone(170, 0.14, { v: 0.14 });
        return this.end(false);
      }
      s.act(g.pose || 'handsup', 0.6);
      s.au.tone(520 + this.i * 120, 0.1, { v: 0.14 });
      s.app.input.feel('good');
      if (++this.i >= (g.n || 1)) return this.end(true);
      this.x = -1;
      this.v = 0;
    }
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
    } else if (g.k === 'steer') {
      // It wants to fall one way, then the other. Lean against it.
      const hard = 0.75 + s.rush * 0.35;
      if (Math.random() < dt * 0.55) this.push *= -1;
      this.v += (this.push * 1.5 * hard + this.x * 1.7 + Math.sin(this.t * 3.1) * 0.7 + clamp(I.move.x, -1, 1) * 5.6) * dt;
      this.v *= Math.exp(-dt * 1.9);
      this.x += this.v * dt;
      this.dot.style.left = 50 + clamp(this.x, -1, 1) * 46 + '%';
      this.dot.className = Math.abs(this.x) < 0.36 ? 'ok' : '';
      if (Math.abs(this.x) < 0.36) this.p += dt / (g.hold || 3);
      g.move?.(this.x);
      if (Math.abs(this.x) > 1) return this.end(false);
      this.time.style.width = clamp(this.p) * 100 + '%';
      if (this.p >= 1) return this.end(true);
    } else if (g.k === 'time') {
      this.x += dt * (1.15 + this.i * 0.25) * (0.75 + s.rush * 0.3);
      this.dot.style.left = 50 + clamp(this.x, -1, 1) * 46 + '%';
      this.dot.className = Math.abs(this.x) < 0.24 ? 'ok' : '';
      if (this.x > 1) return this.end(false);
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
      // A nudge in the right direction if you are stuck.
      if (this.t > 5) this.ring.dataset.way = on ? '' : a > 0 ? '◀' : '▶';
      if (this.p >= 1) return this.end(true);
    }
    if (this.t > this.max) this.end(false);
  }
  end(ok) {
    if (this.over) return;
    this.over = 1;
    this.close();
    this.done(ok, this.chose);
  }
  close() {
    this.node.remove();
    this.ring?.remove();
  }
}
