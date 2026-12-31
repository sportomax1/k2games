// Base class and small helpers shared by every job. A shift is one phase of one
// job: it owns its camera, prompts and scoring, and reports a 0-100 grade.
import * as T from 'three';
import { clamp } from './anim.js';
import { h } from './ui.js';
import { abbr, look, kit } from './data.js';

export const V = new T.Vector3();
export const pickOne = a => a[Math.floor(Math.random() * a.length)];
export const shuffle = a =>
  a
    .map(x => [Math.random(), x])
    .sort((p, q) => p[0] - q[0])
    .map(x => x[1]);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const letter = g => (g >= 97 ? 'A+' : g >= 90 ? 'A' : g >= 84 ? 'B+' : g >= 76 ? 'B' : g >= 68 ? 'C+' : g >= 58 ? 'C' : g >= 45 ? 'D' : 'F');

// Jobs where people leave something for you, and how often.
export const TIPS = {
  bartender: 0.7,
  vendor: 0.45,
  concessions: 0.35,
  parking: 0.35,
  usher: 0.25,
  security: 0.05,
  logistics: 0.2,
  mascot: 0.15,
  custodian: 0.1,
};

// Jobs that move the mood of the whole building.
export const LIFTERS = ['dj', 'mascot', 'cheer', 'band', 'hype', 'jumbotron', 'fan', 'singer', 'marketing'];

export class Shift {
  constructor(app, key) {
    this.app = app;
    this.key = key;
    this.live = key.startsWith('live');
    this.t = 0;
    this.good = 0;
    this.bad = 0;
    this.pts = 0;
    this.streak = 0;
    this.best = 0;
    this.lines = [];
    this.trouble = { warn: 0, tech: 0, view: 0, staff: 0, away: 0 };
  }
  get dur() {
    return this.app.opt.shift;
  }
  get m() {
    return this.app.match;
  }
  get sim() {
    return this.app.sim;
  }
  get S() {
    return this.app.sim.S;
  }
  get ui() {
    return this.app.ui;
  }
  get au() {
    return this.app.audio;
  }
  setup() {}
  update() {}
  down() {}
  up() {}
  choice() {}
  event() {}
  camera() {}
  end() {}
  controls() {
    if (!this.hands) return {};
    return { slots: this.app.input.dev === 'touch' ? {} : { shoot: this.hands.held ? 'Drop' : this.verb || 'Grab' } };
  }
  // One line at the top of the screen that says what to do right now.
  task(text, sub = '') {
    const k = text + '|' + sub;
    if (k === this._tk) return;
    this._tk = k;
    this.note?.remove();
    this.note = text ? h('div.task', {}, h('b', {}, text), sub ? h('small', {}, sub) : null) : null;
    if (this.note) this.ui.hud.append(this.note);
  }
  // Impatience, scaled by difficulty.
  get rush() {
    return [0.72, 1, 1.25][this.app.opt.level];
  }
  venue(v) {
    this.v = v;
    this.app.showVenue(v);
    return v;
  }
  venueCam(dt) {
    const c = this.v.cam,
      cam = this.app.stage.camera,
      port = innerHeight > innerWidth,
      o = this.app.orbit;
    const s = (this.cs ??= { p: new T.Vector3(...c.p), l: new T.Vector3(...c.l), f: c.f });
    const e = 1 - Math.exp(-dt * 4);
    s.p.lerp(V.set(...c.p), e);
    s.l.lerp(V.set(...c.l), e);
    s.f += (c.f - s.f) * e;
    cam.position.copy(s.p);
    if (o.x || o.y) {
      V.subVectors(s.p, s.l).applyAxisAngle(new T.Vector3(0, 1, 0), clamp(o.x, -0.5, 0.5));
      cam.position.copy(s.l).add(V);
      cam.position.y += clamp(o.y, -0.3, 0.6) * V.length() * 0.3;
    }
    cam.position.lerp(s.l, clamp(1 - this.app.zoom, -0.25, 0.4));
    cam.lookAt(s.l);
    cam.fov = port ? Math.min(92, (2 * Math.atan(Math.tan((s.f * Math.PI) / 360) * (this.v.portK || 1.5)) * 180) / Math.PI) : s.f;
    cam.updateProjectionMatrix();
  }
  // Good service sometimes pays a little extra.
  tip(n) {
    if (this.empty) return;
    this.tipJar = (this.tipJar || 0) + n;
    this.au.cash?.();
  }
  hit(txt, n = 10) {
    if (Math.random() < (TIPS[this.role] || 0) * (0.65 + (this.app.vibe?.e ?? 0.5) * 0.7)) {
      const $ = 1 + Math.floor(Math.random() * 5);
      this.tip($);
      txt += `  ·  $${$} tip`;
    }
    if (LIFTERS.includes(this.role)) this.app.vibe?.boost(0.018);
    this.app.room?.did(txt, LIFTERS.includes(this.role));
    this.good++;
    this.streak++;
    this.best = Math.max(this.best, this.streak);
    this.pts += n + Math.min(10, this.streak);
    this.ui.toast(txt, 'good');
    this.au.ok();
    this.app.input.feel('good');
  }
  miss(txt) {
    this.bad++;
    this.streak = 0;
    this.ui.toast(txt, 'bad');
    this.au.bad();
    this.app.input.feel('bad');
  }
  grade() {
    const n = this.good + this.bad,
      // A fixed target is written for a one-minute shift; shorter and longer ones move it.
      T = Math.max(1, (this.target || 8) * (this.timed || !this.dur ? 1 : clamp(this.dur / 60, 0.5, 1.5))),
      v = this.good / T;
    // Meeting the target is an A. The last few points are for going well past it.
    return n ? clamp(Math.round(((100 * this.good) / n) * (0.55 + 0.37 * Math.min(1, v) + 0.16 * clamp(v - 1, 0, 0.5))), 0, 100) : 0;
  }
  result() {
    return { grade: this.grade(), lines: [['Handled', this.good], ['Missed', this.bad], ['Best streak', this.best], ...this.lines] };
  }
  // what the building needs right now; drives the DJ, mascot and fan prompts
  cue() {
    const S = this.S,
      H = this.m.homeT;
    if (S.phase === 'timeout' || S.phase === 'break') return 'break';
    if (S.phase === 'dead' && S.reason === 'score' && this.lastScore === H) return 'celebrate';
    if (S.phase === 'live' && S.poss !== H) return 'defense';
    if (S.score[H] < S.score[1 - H] - 5 || S.mom * (H ? -1 : 1) < -0.3) return 'lift';
    return S.phase === 'live' ? 'play' : 'lift';
  }
}

// Your place in the starting five: the one you picked, or the first when you run the whole team.
export const mySpot = app => (app.opt.control === 'one' && !app.day?.two ? app.opt.slot : 0);
// The rest of the five.
export const others = app => [0, 1, 2, 3, 4].filter(i => i !== mySpot(app));
export const userLook = (app, i = mySpot(app), t = app.sel.mine) => {
  const p = app.rosters[t][i],
    L = look(t, i, p.pos),
    K = t === app.sel.mine && !app.preview ? app.match.kits[0] : kit(t, false);
  return {
    ...L,
    headband: L.headband ? K.alt : null,
    uniform: { ...K, team: abbr(t) },
    name: p.name.split(' ').pop(),
    number: p.number,
    shoeAccent: K.alt,
  };
};
