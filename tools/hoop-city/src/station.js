// Base for the hands-on jobs: a set or a spot in the arena, a pair of hands,
// and the small widgets they share.
import * as T from 'three';
import { h } from './ui.js';
import { Shift } from './shift.js';
import { Hands } from './hands.js';
import { clamp } from './anim.js';
import { cv, ctex, FONT } from './arena.js';

export class Station extends Shift {
  open(v) {
    if (v) this.venue(v);
    this.hands = new Hands(this);
    return this.hands;
  }
  // Pose for jobs that take place in the arena itself: [position, look-at, fov, speed]
  view() {
    return [[0, 4, 10], [0, 1, 0], 50, 3];
  }
  camera(dt) {
    if (this.v) return this.venueCam(dt);
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', look: this.look ?? 1, pose: this.view(dt) });
  }
  // A label with a patience bar, for pinning to something in the scene.
  tag(...kids) {
    const bar = h('i');
    const node = h('div.order', {}, ...kids, h('u', {}, bar));
    return { node, bar };
  }
  gauge(bar, k) {
    if (!bar) return;
    bar.style.width = clamp(k) * 100 + '%';
    bar.className = k < 0.3 ? 'low' : '';
  }
  // Run fn after s seconds of shift time; dies with the shift and stops while paused.
  after(s, fn) {
    (this.jobs ??= []).push([this.t + s, fn]);
  }
  jobsTick() {
    if (this.jobs?.length) {
      const due = this.jobs.filter(j => j[0] <= this.t);
      this.jobs = this.jobs.filter(j => j[0] > this.t);
      for (const j of due) if (!this.gone) j[1]();
    }
  }
  update(dt) {
    this.jobsTick();
    this.run?.(dt);
  }
  end() {
    this.gone = 1;
    this.close?.();
    this.v = null;
    this.app.meter(null);
    this.ui.pinSet([]);
  }
}
// Canvas on a flat panel.
export function panel(w, hh, res = 320, o = {}) {
  const [c, x] = cv(Math.round(w * res), Math.round(hh * res)),
    t = ctex(c),
    m = new T.Mesh(
      new T.PlaneGeometry(w, hh),
      o.lit
        ? new T.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.6, transparent: !!o.clear })
        : new T.MeshBasicMaterial({ map: t, transparent: !!o.clear }),
    );
  return { c, x, t, m, w, h: hh };
}
export function label(x, s, px, py, size, color = '#fff', align = 'center', max) {
  x.fillStyle = color;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.font = `800 ${size}px ${FONT}`;
  x.fillText(s, px, py, max);
}
export function emoji(e, size = 0.2, bg = null) {
  const [c, x] = cv(160, 160);
  if (bg) {
    x.fillStyle = bg;
    x.beginPath();
    x.arc(80, 80, 78, 0, 7);
    x.fill();
  }
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `${bg ? 92 : 124}px system-ui`;
  x.fillText(e, 80, 88);
  const s = new T.Sprite(new T.SpriteMaterial({ map: ctex(c), transparent: true }));
  s.scale.setScalar(size);
  return s;
}
