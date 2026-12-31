// Autopilot and fast-forward. The pilot plays any job with the same buttons, stick and hand you
// have, at a person's pace, and lets go the moment you touch anything. Leave it alone for a few
// seconds and it carries on. A shift it mostly played for you is marked as such.
import { h } from './ui.js';
import { clamp } from './anim.js';
import { hoops } from './data.js';

const REST = 4; // seconds of peace before it takes over again
const REPLY = { 2: 'shoot', 3: 'pass', reb: 'steal', stop: 'skill' };
export class Pilot {
  constructor(app) {
    this.app = app;
    this.on = false;
    this.rest = 0;
    this.wait = 0;
    this.stuck = 0;
    const mine = e => {
      if (!e.isTrusted || !this.on) return;
      if (e.type === 'pointerdown' && e.target.closest?.('.tools,.mute,.layer')) return;
      if (e.type === 'keydown' && ['auto', 'fast', 'pause', 'mute', 'say'].includes(app.input.slot(e.code))) return;
      this.yield();
    };
    addEventListener('keydown', mine, true);
    addEventListener('pointerdown', mine, true);
  }
  // Can this be played for you at all?
  get can() {
    const a = this.app,
      s = a.shift;
    return !!s && !a.room && !a.day.two && !a.day.event && !['watch', 'press'].includes(s.role) && a.mode !== 'home';
  }
  get flying() {
    return this.on && this.can && this.rest <= 0;
  }
  toggle(v = !this.on) {
    const a = this.app;
    if (v && !this.can) return a.ui.toast(a.room ? 'No autopilot in a lobby: people are counting on you' : 'Nothing here to hand over');
    this.on = v;
    this.rest = 0;
    this.let();
    a.audio.click();
    a.ui.toast(v ? 'Autopilot on. Press anything to take over' : 'Autopilot off: it’s all you', v ? 'good' : '');
  }
  // A person touched something.
  yield() {
    if (this.on && this.rest <= 0) {
      this.let();
      if (this.can) this.app.ui.toast('You have it. Autopilot waits');
    }
    this.rest = REST;
  }
  // Steer a stick that works from where the camera looks (referee, court player).
  lean(x, z, k = 1) {
    const c = this.app.stage.camera,
      e = c.matrixWorld.elements,
      a = Math.atan2(-e[8], -e[10]),
      d = Math.max(0.5, Math.hypot(x, z)),
      m = this.app.input.auto;
    m.x = ((-x * Math.cos(a) + z * Math.sin(a)) / d) * k;
    m.y = (-(x * Math.sin(a) + z * Math.cos(a)) / d) * k;
  }
  // Drop everything the pilot was holding.
  let() {
    const a = this.app,
      s = a.shift;
    a.input.auto.x = a.input.auto.y = 0;
    a.input.auto.run = false;
    if (this.held) a.input.release(this.held);
    this.held = null;
    if (this.co && s?.hands && !s.hands.walk) s.hands.up();
    this.co = null;
    if (s?.goal2) s.goal2 = null;
    if (a.sim) a.sim.autopilot = a.sim.autoFT = false;
  }
  tap(k) {
    const I = this.app.input;
    I.press(k);
    I.release(k);
  }
  hold(k) {
    this.held = k;
    this.app.input.press(k);
  }
  free() {
    if (this.held) this.app.input.release(this.held);
    this.held = null;
  }
  // Ready for the next press? People do not press forty times a second.
  ready(s = 0.32) {
    if (this.wait > 0) return false;
    this.wait = s * (0.8 + Math.random() * 0.5);
    return true;
  }
  tick(dt) {
    const a = this.app,
      s = a.shift;
    if (s !== this.s) {
      this.s = s;
      this.co = this.held = null;
      this.stuck = 0;
      this.wait = 0.8;
      a.input.auto.x = a.input.auto.y = 0;
    }
    if (this.on && this.rest > 0) this.rest -= dt;
    if (!this.flying || a.intro || (a.match.rep && !s.tape)) {
      if (a.sim?.autopilot) a.sim.autopilot = a.sim.autoFT = false;
      return;
    }
    s.autoT = (s.autoT || 0) + dt;
    this.wait -= dt;
    const m = a.input.auto;
    m.x = m.y = 0;
    m.run = false;
    if (a.roving) return void (a.roving.sub ? this.mini(a.roving.sub.m, dt) : this.ready(1) && a.roveHome());
    const court = hoops(s.role) && s.ring;
    a.sim.autopilot = a.sim.autoFT = !!court;
    if (court) return;
    if (this.co) {
      if (this.co.next(dt).done) this.co = null;
      return;
    }
    const q = s.qm || s.mini || s.sub?.m;
    if (q) return this.mini(q, dt);
    if (s.sub) return void (this.ready(3) && s.down('pass'));
    // Inside an elevator: press the floor the job is on.
    if (s.ride1 && !s.ride1.go && !s.ride1.open) {
      const f = s.floor1?.() ?? -1;
      if (this.ready(0.8)) s.ride1.pick(f < 0 ? 0 : f);
      return;
    }
    if (s.pilot?.(this, dt)) return;
    if (this.known(s, dt)) return;
    if (s.steer && s.hands?.walk) return this.walk(s, dt);
    if (s.hands?.things) return this.drag(s, dt);
  }
  mini(q, dt) {
    q?.auto?.(this, dt);
  }
  // ---- jobs with a rhythm or a console of their own
  known(s, dt) {
    const m = this.app.input.auto,
      S = s.S;
    // The gym and the contests: jump shots.
    if (s.d?.press && s.d.release && (s.atSpot ?? true)) {
      if (s.d.st === 'ready' && !s.d.moving && !s.lock && !this.held && this.ready(0.4)) this.hold('shoot');
      if (s.d.st === 'charge' && s.d.c > 0.765) this.free();
      if (s.d.st !== 'charge' && s.d.st !== 'ready') this.free();
      if (!s.defend) return true;
    }
    // Falling pads.
    if (s.R?.notes) {
      const b = s.R.beat;
      for (const n of s.R.notes) if (!n.d && !n.au && n.b - b < 0.05 && n.b > b - 0.3) ((n.au = 1), s.choice(n.l));
      return true;
    }
    if (s.sat && s.settle && s.v) {
      if (s.canCall) this.ready(0.7) && this.tap(Math.random() < 0.45 ? 'shoot' : 'pass');
      else if (s.t < s.hype) this.ready(0.3) && this.tap('skill');
      else if (s.L.length) this.ready() && this.tap('steal');
      return true;
    }
    if (s.owe && s.on && s.owe[0] && s.owe[0].t > 0.6 && (S.phase === 'live') === s.going && !s.need)
      return (this.ready() && s.choice(s.owe[0].pts - 1), true);
    if (s.need && s.sMain && s.on) return (s.need.t > 0.3 && this.ready() && this.tap(s.need.n === 24 ? 'pass' : 'skill'), true);
    if (s.sMain && s.on && (S.phase === 'live') !== s.going) return (s.lag > 0.25 && this.ready() && this.tap('shoot'), true);
    if (s.pads && s.at?.t != null && s.first(s.at.t)) {
      const e = s.first(s.at.t);
      if (this.ready()) {
        s.choice(e.slot);
        this.tap(REPLY[e.k]);
      }
      return true;
    }
    if (s.D && s.desk && (!s.aim || s.aim === s.desk)) {
      const d = s.desk;
      if (this.ready()) {
        if (d.stock < d.cap * 0.3 && !d.way) this.tap('skill');
        else if (Math.abs(d.off) > 0.1) this.tap(d.off > 0 ? 'pass' : 'shoot');
      }
      return true;
    }
    if (s.st?.card) {
      if (s.pan) {
        m.x = clamp((s.pan.a - s.pan.x) * 1.5, -1, 1);
        if (s.pan.good && !s.pan.live && this.ready()) this.tap('shoot');
        return true;
      }
      if (s.cue1?.k === 'loud' && s.at === s.st.loud) {
        const b = (s.t * 2) % 1;
        if (Math.min(b, 1 - b) < 0.12 && this.ready(0.25)) this.tap('shoot');
        return true;
      }
    }
    if (s.uM) {
      if (s.cut) {
        const r = s.m.rep;
        if (!r) return true;
        const d = s.clip.key - r.i;
        m.x = Math.abs(d) < 1.6 ? 0 : Math.sign(d) * clamp(Math.abs(d) / 12, 0.2, 1);
        if (Math.abs(d) < 1.7 && this.ready()) this.tap('shoot');
        return true;
      }
      if (!s.clip && !s.pend && s.at === s.sM) {
        if (s.ev.some(e => !e.used) && this.ready()) this.tap('shoot');
        return true;
      }
    }
    if (s.film != null && this.camera(s, m)) return true;
    if (s.trail3 && s.on && s.singing) {
      const q = s.ph.n.find(n => s.beat >= n.b && s.beat < n.e);
      if (q) {
        m.y = clamp((s.u - (q[0] - s.lo) / (s.hi - s.lo)) * 9, -1, 1);
        if (q[1] >= 2 && !s.belt) this.hold('shoot');
        if (q[1] < 2 && s.belt) this.free();
      }
      return true;
    }
    if (s.tr && s.st) {
      const d = s.tx - s.px;
      if (s.st === 'run' && (d > 1.5 || d < 0.4) && this.ready(0.13)) this.tap('shoot');
      if (s.st === 'air') {
        if (s.u < 0.15 && !s.fl && this.ready(0.1)) this.tap('pass');
        if (s.u > 0.61) this.tap('shoot');
      }
      return true;
    }
    if (s.line?.[0]?.g != null) {
      const l = s.line.find(q => !q.st);
      if (l && Math.abs(l.a.root.position.x) < 0.35 && this.ready(0.2)) s.down(['shoot', 'pass', 'skill'][l.g]);
      return true;
    }
    if (s.told) {
      m.x = Math.sin(s.t * 0.5);
      if (s.who && s.cd <= 0 && this.ready(1.2)) this.tap('shoot');
      return true;
    }
    if (s.got !== undefined && s.ok1) {
      if (!s.rec && !this.held) this.hold('shoot');
      return true;
    }
    if (s.got !== undefined && this.held) this.free();
    // Dances and stunts, on the beat.
    if (s.job && s.toss?.f && s.at === s.job.s) {
      if (s.toss.st === 'air') return (s.toss.u > 0.9 && this.ready() && this.tap('shoot'), true);
      if (s.toss.st !== 'idle' || s.words?.(0)) {
        const b = (s.t * 2) % 1;
        if (Math.min(b, 1 - b) < 0.12 && s.words(0) && this.ready(0.3))
          this.tap((s.job.k === 'floor' ? 0 : !s.live ? s.job.n % 2 : S.poss === s.m.homeT ? 0 : 1) ? 'pass' : 'shoot');
        return true;
      }
    }
    if (s.job?.k === 'dance' && s.at === s.job.s) {
      const b = (s.t * 2) % 1;
      if (Math.min(b, 1 - b) < 0.12 && this.ready(0.3)) this.tap('shoot');
      return true;
    }
    if (s.truth != null && !s.lock && s.moved > 0.12) return (this.ready(0.8) && s.down(['shoot', 'pass'][s.truth]), true);
    return false;
  }
  camera(s, m) {
    const S = s.S;
    if (s.cv) return (this.ready(1) && s.choice(s.L.indexOf([...s.L].sort((a, b) => b.q - a.q)[0])), true);
    if (s.rq) {
      if (s.fr > 0.5 && s.film && this.ready()) return (this.tap('shoot'), true);
      return false;
    }
    if (!s.live) return false;
    const L = s.log.at(-1);
    if (L && S.t - L.t < 0.2 && !L.b && s.film) return ((L.b = 1), this.tap('shoot'), true);
    const o = S.ball.owner,
      g = o >= 0 ? (S.pl[o].x > 0 ? 11 : -11) : null;
    if (g != null && Math.abs(g - s.x) > 1.5) {
      m.x = Math.sign(g - s.x);
      m.y = clamp(8.7 - s.z, -1, 1);
      return true;
    }
    return false;
  }
  // ---- jobs on foot: go where the arrow points, and use what is there
  walk(s, dt) {
    const m = this.app.input.auto;
    if (s.work) {
      const w = s.work;
      if (!w.h.green || w.p < (w.h.at ?? 0.8) - 0.005) return;
      return this.held ? this.free() : s.stopWork();
    }
    if (this.held) this.free();
    // A door on its way shows as 1; a job may use the word for its own rush.
    if (s.frozen || s.busy === 1) return;
    if (s.next && s.p && s.tl !== undefined && s.tl !== s.next.tool && this.ready()) s.choice(s.next.tool);
    const w = s.want?.();
    if (!w) return;
    const x = s.sx(w),
      z = s.sz(w),
      far = s.hid(w) ? 99 : s.dist(w),
      W = s.route(x, z, w),
      dx = W[0] - s.x,
      dz = W[1] - s.z,
      d = Math.hypot(dx, dz);
    if (s.at === w || (far < (w.r || 1) * 0.8 && w.label)) {
      this.stuck = 0;
      if (s.at === w && this.ready(0.4)) {
        this.hold('shoot');
        if (!s.work) this.free();
      } else if (s.at !== w && d > 0.1) this.push(s, dx / d, dz / d, 0.6);
      return;
    }
    if (far < 0.35 && !w.label) return void (this.ready(0.6) && !w.r && this.tap('shoot'));
    // Not getting anywhere: try going round it on one side, then the other.
    this.stuck = Math.hypot(s.x - this.lx, s.z - this.lz) < 0.6 * dt ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.5);
    this.lx = s.x;
    this.lz = s.z;
    let ux = dx / Math.max(d, 0.4),
      uz = dz / Math.max(d, 0.4);
    if (this.stuck > 0.35) {
      const g = Math.floor(this.app.time * 0.7) % 2 ? 1 : -1;
      [ux, uz] = [-uz * g + ux * 0.2, ux * g + uz * 0.2];
    }
    this.push(s, ux, uz, 1);
    m.run = far > 9 && far < 90;
  }
  // World direction to stick: the inverse of Walk.stick().
  push(s, x, z, k) {
    const a = this.app.orbit.x + (s.lh != null && !s.v ? s.lh : s.base0()),
      c = Math.cos(a),
      n = Math.sin(a),
      m = this.app.input.auto;
    m.x = (x * c - z * n) * k;
    m.y = (x * n + z * c) * k;
  }
  // ---- jobs done with the hands: do what the ghost hand would show
  drag(s) {
    if (this.wait > 0) return;
    const g = s.hint?.();
    if (g) this.co = this.hand(s, g);
  }
  *hand(s, g) {
    const H = s.hands,
      p = v => H.px(v),
      glide = function* (a, b, T) {
        for (let t = 0; t < T;) {
          t += yield;
          const k = clamp(t / T),
            e = k * k * (3 - 2 * k);
          H.move(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, 'mouse');
        }
      },
      a = g.a ? p(g.a) : null;
    // Reach for it first.
    if (a) yield* glide([H.cur.x, H.cur.y], a, 0.22);
    if (H.dead) return;
    if (g.how === 'tap') {
      const q = p(g.a);
      H.down(q[0], q[1], 'mouse');
      H.up();
    } else if (g.how === 'drag') {
      const q = p(g.a);
      H.down(q[0], q[1], 'mouse');
      yield* glide(q, p(g.b), 0.4);
      yield;
      H.up();
    } else if (g.how === 'hold') {
      const q = p(g.a);
      H.down(q[0], q[1], 'mouse');
      for (let t = 0; !H.dead && !g.until() && t < 8;) t += yield;
      H.up();
    } else if (g.how === 'trace') {
      const L = g.path();
      if (L.length) {
        const q = p(L[0]);
        H.down(q[0], q[1], 'mouse');
        for (const v of L) {
          const b = p(v);
          H.move(b[0], b[1], 'mouse');
          yield;
        }
        H.up();
      }
    } else if (g.how === 'nudge') {
      const x = innerWidth / 2;
      H.down(x, 300, 'mouse');
      yield* glide([x, 300], [x + (g.sign * g.left * Math.min(innerWidth, 900)) / 2.4, 300], 0.35);
      H.up();
      this.wait = 1.2;
      return;
    } else if (g.how === 'scrub') {
      H.down(200, 300, 'mouse');
      yield* glide([200, 300], [500, 300], 0.4);
      H.up();
    }
    this.wait = 0.18;
  }
}

export const pilotMixin = {
  pilotInit() {
    this.pilot = new Pilot(this);
    this.speed = 1;
  },
  // How many steps of time per picture right now. Songs keep their own time, and a hands-on moment
  // you are playing yourself always runs at normal speed.
  get pace() {
    const a = this.act;
    if (this.speed === 1 || !a || this.ui.modal || this.room || this.intro || this.day.two || this.mode === 'home') return 1;
    if (a.clocked || a.R) return 1;
    if (!this.pilot.flying && (a.qm || a.sub || a.work)) return 1;
    return this.speed;
  },
  fastToggle(v) {
    if (this.room) return this.ui.toast('No fast-forward in a lobby: everyone shares one clock');
    this.speed = v || { 1: 2, 2: 4, 4: 1 }[this.speed];
    this.audio.click();
    const a = this.act;
    this.ui.toast(
      this.speed === 1 ? 'Normal speed' : a && (a.clocked || a.R) ? 'Songs play at normal speed. Fast again after this one' : `${this.speed}× speed`,
    );
  },
  autoDToggle() {
    const v = !this.opt.autoD;
    this.set('autoD', v);
    this.audio.click();
    this.ui.toast(v ? 'Auto-defense on: let go of the stick and your player guards for you' : 'Auto-defense off', v ? 'good' : '');
  },
  // The share of a shift the pilot played, and what that does to the grade.
  autoShare(s, r) {
    const k = clamp((s.autoT || 0) / Math.max(1, s.t));
    if (!r || k < 0.1) return 0;
    (r.lines ??= []).push(['On autopilot', Math.round(k * 100) + '%']);
    if (k > 0.5) {
      r.grade = Math.min(r.grade, 83);
      return 1;
    }
    return 0;
  },
  autoHud(B, ICON) {
    this.tools2 = h(
      'div.tools.two',
      {},
      (this.bDef = B(ICON.shield, 'Auto-defense', () => this.autoDToggle())),
      (this.bAuto = B(ICON.auto, 'Autopilot', () => this.pilot.toggle())),
      (this.bFast = B(ICON.fast, 'Fast-forward', () => this.fastToggle())),
    );
    this.bFast.append((this.fastN = h('small')));
    return this.tools2;
  },
  autoHudTick() {
    const s = this.shift,
      solo = !this.room && !this.day.two && this.mode !== 'home' && !this.intro,
      q = this.pilot;
    this.bAuto.style.display = q.can && !this.intro ? '' : 'none';
    this.bAuto.classList.toggle('on', q.on);
    this.bAuto.classList.toggle('idle', q.on && q.rest > 0);
    this.bFast.style.display = s && solo ? '' : 'none';
    this.bFast.classList.toggle('on', this.speed > 1);
    this.bFast.classList.toggle('idle', this.speed > 1 && this.pace === 1);
    const n = this.speed + '×';
    if (this.fastN.textContent !== n) this.fastN.textContent = n;
    this.bDef.style.display = s && hoops(s.role) && s.ring && !this.room && this.day.live && !this.roving ? '' : 'none';
    this.bDef.classList.toggle('on', !!this.opt.autoD);
    // On a tall phone the first buttons wrap and mute sits beside them, so these step down a row.
    const n1 = L => [...L.children].filter(e => e.style.display !== 'none' && !e.classList.contains('opt')).length,
      low = n1(this.tools) > 3 || n1(this.tools2) > 2;
    if (low !== this.low3) {
      this.low3 = low;
      this.ui.root.classList.toggle('row3', low);
    }
  },
};
