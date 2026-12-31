// Team photographer: walk the edge of the floor, frame the play, press the shutter
// on the moment. Every photo is a real picture of what was in the viewfinder.
import * as T from 'three';
import { h } from './ui.js';
import { abbr, city } from './data.js';
import { Actor, npcSpec } from './people.js';
import { mascot, mascotName } from './mascots.js';
import { M, rbox, add, cyl } from './venues.js';
import { C } from './sim.js';
import { V, wrap, pickOne } from './shift.js';
import { Floor } from './walk.js';
import { clamp } from './anim.js';
import { snap, roll } from './photo.js';

export const stars = q => clamp(Math.ceil(q * 5), 1, 5);
const row = q => '★'.repeat(stars(q)) + '☆'.repeat(5 - stars(q));
// What makes a picture, and how much of one it makes.
const MOMENT = {
  dunk: ['Dunk', 1],
  block: ['Block', 1],
  ankle: ['Ankle breaker', 0.95],
  three: ['Three goes in', 0.9],
  steal: ['Steal', 0.88],
  score: ['Bucket', 0.8],
  shot: ['Shot in the air', 0.68],
  rebound: ['Rebound', 0.62],
  foul: ['Hard contact', 0.6],
};

export class Photo extends Floor {
  setup() {
    this.title = this.live ? 'Courtside photos' : this.key === 'pre' ? 'Portraits' : 'Front page';
    this.goal = this.live ? 'Frame the play and press on the peak of the action.' : 'Get the pictures the editor asks for.';
    this.target = this.live ? 6 : this.key === 'post' ? 3 : 5;
    const K = this.m.kits[this.m.homeT];
    this.floor(new Actor({ ...npcSpec(6), cache: 'photo', top: 0x66707f, bottom: 0x3a3f4a, outfit: 'casual', cap: 0x14181f }), {
      x: this.live ? 11 : 3,
      speed: 5,
    });
    if (!this.live) {
      this.app.poseClear();
      this.app.poseWarmup();
      const mc = mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) }, this.app.sel.home);
      mc.at(-6, 8.9, Math.PI);
      mc.play('dance1');
      this.m.group.add(mc.root);
      this.crowd = [mc];
      const f = this.person(84, 11.5, 8.9, Math.PI, { top: K.court }),
        g = this.person(66, 2.5, 9, Math.PI, { top: K.court });
      f.play('handsup');
      g.play('flex');
      this.cast = [
        [mascotName(this.app.sel.home), mc],
        ['A superfan', f],
        ['A face in the crowd', g],
      ];
    }
    const c = new T.Group();
    add(c, rbox(0.17, 0.12, 0.09, 0.02), M(0x1b1f26, 0.4), 0, 0.2, 0.02);
    add(c, rbox(0.07, 0.05, 0.07, 0.01), M(0x1b1f26, 0.4), 0, 0.28, 0.02);
    add(c, cyl(0.055, 0.045, 0.24, 34), M(0xe4e6ea, 0.35), 0, 0.2, 0.18, Math.PI / 2);
    this.carry(c);
    this.eye = c;
    this.app.finder();
    this.lensZ = 1;
    this.rim = false;
    this.low = false;
    this.film = this.live ? 30 : 12;
    this.mine = [];
    this.log = [];
    this.wait = [];
    this.strip = h('div.shots');
    this.ui.hud.append(this.strip);
    this.sig = 1;
    if (this.live) {
      // The second shooter covers the other end of the floor.
      const m = this.mate({ seed: 5, top: 0x66707f, bottom: 0x3a3f4a }, { x: -15.3, z: 3, yaw: Math.PI / 2, find: () => null });
      const cam = c.clone();
      m.carry(cam);
      m.idle = 'carry';
    } else this.order();
  }
  // ---- requests from the picture desk --------------------------------------------------
  order() {
    if (!this.live && this.asked >= this.target) return this.key === 'post' ? this.cover() : (this.fin = true);
    this.asked = (this.asked || 0) + 1;
    const m = this.m,
      P = this.S.pl.map((p, i) => ({ n: this.nm(i), o: () => m.on[i]?.h })),
      L = this.live
        ? [
            ...m.staff.slice(0, 2).map((s, i) => ({ n: `The ${i ? 'visiting' : 'home'} coach`, o: () => s.h })),
            ...m.refs.slice(0, 1).map(r => ({ n: 'The referee', o: () => r.h })),
          ]
        : [
            ...P.slice(0, 5),
            ...this.cast.map(([n, a]) => ({ n, o: () => a.h })),
            ...m.staff.slice(0, 1).map(s => ({ n: 'The home coach', o: () => s.h })),
          ];
    this.rq = { ...pickOne(L.filter(s => s.n !== this.lastN)), t: 1 };
    this.lastN = this.rq.n;
    this.rq.tag = this.tag(h('span', {}, '🖼️ ' + this.rq.n));
    this.ui.pinSet([{ pos: () => this.headOf(this.rq.o(), V).add(UP), node: this.rq.tag.node }]);
  }
  drop() {
    this.rq = null;
    this.ui.pinSet([]);
  }
  nm(i) {
    const p = this.sim.info(this.S.pl[i]);
    return `#${p.number} ${p.name.split(' ').pop()}`;
  }
  headOf(q, o) {
    return q ? q.b.head.getWorldPosition(o) : o.set(0, 1.8, 0);
  }
  // ---- controls ------------------------------------------------------------------------
  idleAct() {
    return this.film ? 'Take photo' : null;
  }
  second() {
    return this.lensZ > 1 ? 'Wide lens' : 'Long lens';
  }
  second2() {
    this.lensZ = this.lensZ > 1 ? 1 : 1.9;
    this.au.click();
  }
  extra() {
    return this.live
      ? { steal: this.low ? 'Stand up' : 'Kneel', skill: this.rim ? 'Focus: ball' : 'Focus: rim' }
      : { steal: this.low ? 'Stand up' : 'Kneel' };
  }
  down(s) {
    if (s === 'skill') {
      if (this.live) this.rim = !this.rim;
      return this.au.click();
    }
    super.down(s);
  }
  other(s) {
    if (s !== 'steal') return;
    this.low = !this.low;
    this.au.click();
  }
  // Which picture was in the frame for a given point: 0 out of frame, 1 well composed.
  frame1(p) {
    const c = this.app.finderCam;
    V.copy(p).project(c);
    if (V.z > 1 || Math.abs(V.x) > 0.95 || Math.abs(V.y) > 1) return 0;
    const D = c.position.distanceTo(p),
      size = 1.9 / (2 * D * Math.tan((c.fov * Math.PI) / 360)),
      mid = Math.hypot(V.x, V.y * 0.5);
    return clamp(size / 0.5, 0.15) * clamp(1.2 - mid * 0.9);
  }
  idleUse() {
    if (!this.film || this.cd > 0) return;
    this.cd = 0.42;
    this.film--;
    this.au.burst(3200, 0.8, 0.05, 0.35);
    this.au.burst(1800, 0.8, 0.06, 0.25, { at: 0.06 });
    this.flash = 1;
    const src = snap(this.app),
      shot = { src, t: this.S.t, q: 0, cap: 'Quiet moment', low: this.low };
    if (this.rq) {
      const f = this.frame1(this.headOf(this.rq.o(), new T.Vector3()).setY(this.headOf(this.rq.o(), V).y - 0.35));
      if (f > 0.3) {
        shot.q = 0.35 + f * 0.65;
        shot.cap = this.rq.n;
        this.keep(shot);
        this.drop();
        return this.live ? null : this.after(0.8, () => this.order());
      }
      if (!this.live) return this.ui.toast('They were out of the frame');
    }
    // Where everyone was in the frame when the shutter opened.
    shot.f = this.S.pl.map((_, i) => {
      const q = this.m.on[i]?.h;
      return q ? this.frame1(q.b.chest.getWorldPosition(new T.Vector3())) : 0;
    });
    this.wait.push(shot);
  }
  event(e) {
    const k = e.k === 'score' ? (e.kind === 'ft' ? null : e.kind === 'dunk' ? 'dunk' : e.pts === 3 ? 'three' : 'score') : MOMENT[e.k] ? e.k : null;
    if (k && e.p >= 0) this.log.push({ k, t: e.t, p: e.p });
    if (this.log.length > 40) this.log.splice(0, 20);
    if (this.live && ['timeout', 'ftstart', 'foul', 'violation'].includes(e.k) && !this.rq && !this.wait.length) this.order();
  }
  // Judged a moment later, once we know what the picture caught.
  judge(s) {
    // How far off the peak still counts. Fingers are slower than eyes.
    const W = [1.35, 1, 0.75][this.app.opt.level];
    let best = null,
      q = 0.12;
    for (const e of this.log) {
      const dt = Math.abs(e.t - s.t);
      if (dt > W) continue;
      const v = MOMENT[e.k][1] * (0.4 * (1 - dt / W) + 0.6 * s.f[e.p]) * (s.f[e.p] > 0.05 ? 1 : 0.35);
      if (v > q) {
        q = v;
        best = { e, dt };
      }
    }
    s.q = Math.min(1, q);
    if (best) {
      // From a knee, looking up, a dunk looks twice as high.
      if (s.low && ['dunk', 'block'].includes(best.e.k)) {
        s.q = Math.min(1, s.q + 0.12);
        this.pts += 5;
      }
      s.cap = `${MOMENT[best.e.k][0]}, ${this.nm(best.e.p)}`;
      s.why = s.f[best.e.p] < 0.3 ? 'better framing next time' : best.dt > 0.4 ? 'just off the peak' : '';
    }
    this.keep(s);
  }
  keep(s) {
    this.mine.push(s);
    if (s.src) {
      const R = roll(this.app);
      R.push(s);
      R.sort((a, b) => b.q - a.q);
      R.length = Math.min(R.length, 9);
    }
    const n = stars(s.q);
    this.strip.prepend(h('figure', {}, s.src ? h('img', { src: s.src, alt: s.cap }) : null, h('figcaption', {}, row(s.q))));
    while (this.strip.children.length > 3) this.strip.lastChild.remove();
    if (n >= 3) this.hit(`${row(s.q)} ${s.cap}`, 6 + n * 4);
    else this.ui.toast(`${row(s.q)} ${s.cap}${s.why ? ': ' + s.why : ''}`);
  }
  tick(dt) {
    this.cd = (this.cd || 0) - dt;
    this.wait = this.wait.filter(s => {
      if (this.S.t - s.t < 0.8 && this.S.phase === 'live') return true;
      if (this.S.t - s.t < 0.8 && (s.w = (s.w || 0) + dt) < 0.9) return true;
      this.judge(s);
      return false;
    });
    const me = this.me,
      e = this.eye,
      y = me.root.rotation.y;
    me.h.b.head.getWorldPosition(e.position);
    e.position.x += Math.sin(y) * 0.13;
    e.position.z += Math.cos(y) * 0.13;
    e.position.y -= 0.22;
    // Autofocus: the request, the rim you picked, or the ball.
    const c = this.app.finderCam,
      b = this.m.ball.position,
      H = new T.Vector3();
    if (this.rq) this.headOf(this.rq.o(), H).y -= 0.35;
    else if (this.rim) H.set((this.x > 0 ? 1 : -1) * (C.RX - 0.5), 2.5, 0);
    else {
      const o = this.S.ball.owner;
      if (o >= 0 && this.m.on[o]) this.headOf(this.m.on[o].h, H).y -= 0.35;
      else H.copy(b).setY(clamp(b.y * 0.8, 1, 2.9));
    }
    const dx = H.x - this.x,
      dz = H.z - this.z,
      to = Math.atan2(dx, dz),
      D = Math.hypot(dx, dz);
    if (Math.hypot(this.vx, this.vz) < 0.6) me.yaw = to;
    const off = wrap(to - y),
      aim = y + clamp(off, -0.5, 0.5),
      yy = this.low ? 0.85 : 1.62;
    if (this.low && Math.hypot(this.vx, this.vz) < 0.6 && !(this.actT > 0)) this.me.play('crouchwork', {}, true);
    this.ay = (this.ay ?? aim) + wrap(aim - (this.ay ?? aim)) * Math.min(1, dt * 5.5);
    const ty = Math.atan2(H.y - yy, D);
    this.ap = (this.ap ?? ty) + (ty - (this.ap ?? ty)) * Math.min(1, dt * 5);
    c.position.set(this.x + Math.sin(y) * 0.45, yy, this.z + Math.cos(y) * 0.45);
    c.lookAt(c.position.x + Math.sin(this.ay), yy + Math.tan(this.ap), c.position.z + Math.cos(this.ay));
    c.fov = 36 / this.lensZ;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    const f = this.frame1(H),
      ok = f > 0.5;
    this.fr = f;
    this.flash = Math.max(0, (this.flash || 0) - dt * 4);
    this.app.finderNote(`${this.film} LEFT`, ok, this.flash > 0.3);
    if (this.rq) {
      this.rq.t -= (dt / (this.live ? 13 : 20)) * this.rush;
      this.gauge(this.rq.tag.bar, this.rq.t);
      if (this.rq.t < 0) {
        this.live ? this.ui.toast('The desk moved on') : this.miss('Missed that one');
        this.drop();
        if (!this.live) this.order();
      } else if (this.live && this.S.phase === 'live') this.drop();
    }
    this.aim = this.rq && !ok ? { x: clamp(H.x, -13, 13), z: this.live ? 8.6 : clamp(H.z + 3.6, -5, 8.7), y: 1.4 } : null;
    this.ok2 = ok;
    if (this.cv) return;
    this.task(
      this.rq ? `The desk wants: ${this.rq.n}` : this.film ? 'Press as it happens: dunks, blocks, threes, steals' : 'Out of film for this half',
      ok ? 'In frame' : this.lensZ < 1.5 && D > 7 ? 'Get closer, or use the long lens' : 'Let the lens settle',
    );
  }
  // ---- post-game: choose the cover -------------------------------------------------------
  cover() {
    const L = roll(this.app)
      .filter(s => !s.fan)
      .slice(0, 5)
      .sort(() => Math.random() - 0.5);
    if (L.length < 2) return (this.fin = true);
    this.L = L;
    this.frozen = true;
    this.strip.remove();
    this.cv = h(
      'div.covers',
      {},
      L.map((s, i) =>
        h(
          'button',
          { type: 'button', tabindex: '-1', onclick: () => this.choice(i) },
          h('img', { src: s.src, alt: s.cap }),
          h('span', {}, `${i + 1}  ${s.cap}`),
        ),
      ),
    );
    this.ui.hud.append(this.cv);
    this.task('Which one goes on the front page?', 'Pick the best picture of the night');
  }
  controls() {
    if (!this.cv) return super.controls();
    return { choices: this.L.map(s => ({ icon: '🖼️', label: s.cap.split(',')[0] })) };
  }
  choice(i) {
    if (!this.cv || this.front) return;
    const s = this.L[i],
      top = Math.max(...this.L.map(q => q.q));
    this.front = s;
    s.q > top - 0.08 ? this.hit('That sells papers', 30) : this.miss('There was a stronger one');
    this.mine.push({ q: s.q > top - 0.08 ? 1 : 0.45 });
    this.after(1, () => (this.fin = true));
  }
  close() {
    super.close();
    this.strip.remove();
    this.cv?.remove();
    this.app.finderOff();
  }
  status() {
    return `Keepers ${this.good}, film ${this.film}`;
  }
  // Judged on your best work, not on how often you pressed the button.
  result() {
    // Half a shift is not the time for a full roll of keepers.
    const n = Math.max(3, Math.round(this.target * (this.live ? clamp(this.dur / 60, 0.5, 1.3) : 1))),
      L = [...this.mine].sort((a, b) => b.q - a.q).slice(0, n),
      avg = L.reduce((a, s) => a + s.q, 0) / n,
      pics = L.filter(s => s.src).slice(0, 3);
    const S = this.S,
      w = S.score[0] > S.score[1] ? 0 : 1;
    return {
      grade: Math.round(clamp(avg * 1.12) * 100),
      lines: [
        ['Best photo', L[0] ? row(L[0].q) : '–'],
        ['Keepers', this.good],
        ['Photos taken', this.mine.length],
      ],
      art: this.front
        ? h(
            'div.paper',
            {},
            h('small', {}, 'THE HOOP CITY COURIER'),
            h('img', { src: this.front.src, alt: this.front.cap }),
            h('b', {}, `${city(w === 0 ? this.app.sel.mine : this.app.sel.opp)} win it, ${Math.max(...S.score)}–${Math.min(...S.score)}`),
            h('span', {}, this.front.cap),
          )
        : pics.length
          ? h(
              'div.roll',
              {},
              pics.map(s => h('figure', {}, h('img', { src: s.src, alt: s.cap }), h('figcaption', {}, `${row(s.q)} ${s.cap}`))),
            )
          : null,
    };
  }
}
const UP = new T.Vector3(0, 0.55, 0);
