// Hoop City: application shell. Owns the frame loop, the game-day timeline,
// the HUD and every menu. Jobs live in roles.js, the match in sim.js/match.js.
import { wrap } from './shift.js';
import { loadAssets } from './assets.js';
import { Stage } from './render.js';
import { Chat } from './chat.js';
import { Posters } from './posters.js';
import { Life } from './life.js';
import { Match } from './match.js';
import { Sim } from './sim.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Link } from './link.js';
import { UI, css, h } from './ui.js';
import { teams, rosters, custom, league, applyLeague, typed, hoops } from './data.js';
import { clamp, lerp } from './anim.js';
import { load, save } from './store.js';
import { showMixin } from './show.js';
import { dayMixin } from './day.js';
import { hudMixin } from './hud.js';
import { menusMixin } from './menus.js';
import { modes } from './modes.js';
import { panels } from './panels.js';
import { tvMixin } from './tv.js';
import { roveMixin, place } from './world.js';
import { guide } from './ring.js';
import * as T from 'three';

const V = new T.Vector3();
const coarse = matchMedia('(pointer:coarse)').matches;
const DEF = {
  format: 'quarters',
  period: 120,
  level: 1,
  shift: 60,
  gfx: 'auto',
  shotClock: true,
  backcourt: true,
  fouls: true,
  autoSubs: true,
  manualFT: true,
  quick: false,
  control: 'team',
  arrive: true,
  slot: 0,
  cam: 'Broadcast',
  zoom: 1,
  lift: 1,
  shotZoom: true,
  tags: 'active',
  ring: true,
  meter: true,
  messages: true,
  chips: true,
  thoughts: 'lively',
  league: 'coed',
  you: 'any',
  refs: true,
  sound: true,
  vol: 0.8,
  crowdVol: 1,
  musicVol: 1,
  voice: true,
  intro: 'short',
  introStyle: 'variety',
  oppDef: 'vary',
  meterPos: 'player',
  text: 1,
  calm: false,
  tips: false,
  replay: true,
  haptics: true,
  look: 1,
  picks: true,
  halftime: 'report',
  home: 4,
  away: 1,
  side: 0,
  venue: 'home',
  role: 'player',
};
class App {
  constructor() {
    this.opt = { ...DEF, ...load('k2-hoopcity-prefs', {}) };
    this.rosters = rosters;
    this.applyStudio(load('k2-studio', null));
    this.career = load('k2-hoopcity-career', {});
    this.day = { fill: 0.92 };
    this.orbit = { x: 0, y: 0 };
    this.zoom = 1;
    this.time = 0;
    this.mode = 'boot';
    this.stage = new Stage(document.getElementById('gl'));
    this.audio = new Audio();
    this.audio.voice = this.opt.voice;
    this.audio.mix(this.opt.crowdVol, this.opt.musicVol);
    this.audio.set(this.opt.sound, this.opt.vol);
    this.input = new Input(
      {
        down: s => this.down(s),
        down2: s => this.down2(s),
        up2: s => this.shift?.up(s, 1),
        up: s => (s === 'shoot' && this.shift?.hands && !this.shift.keepShoot ? this.shift.hands.up() : this.shift?.up(s)),
        choice: (n, pad) => this.choice(n, pad),
        nav: (x, y) => this.ui.nav(x, y),
        accept: () => {
          this.audio.start();
          this.ui.accept();
        },
        back: () => this.ui.back(),
        modal: () => this.ui.modal,
        mute: () => this.toggleMute(),
        pad: on => this.ui.toast(on ? 'Controller connected' : 'Controller disconnected'),
      },
      load('k2-hoopcity-keys', {}),
    );
    this.input.haptics = this.opt.haptics;
    this.input.link = this.link = new Link(this);
    this.ui = new UI(this);
    this.buildHud();
    this.chat = new Chat(this);
    this.gestures();
    addEventListener('resize', () => {
      this.stage.resize();
      this.shift?.R?.size();
    });
    addEventListener('pointerdown', () => this.audio.start(), true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.autopause();
    });
    addEventListener('blur', () => this.autopause());
  }
  autopause() {
    if (['day', 'event'].includes(this.mode) && this.shift && !this.ui.modal && !navigator.webdriver) this.pauseMenu();
  }
  toggleMute() {
    const on = !this.opt.sound || !this.opt.vol;
    if (on && !this.opt.vol) this.opt.vol = DEF.vol;
    this.audio.start();
    this.set('sound', on);
    if (on) this.audio.ok();
    this.ui.toast(on ? 'Sound on' : 'Sound off');
  }
  set(k, v) {
    this.opt[k] = v;
    save('k2-hoopcity-prefs', this.opt);
    this.applyOpt();
  }
  applyOpt() {
    const o = this.opt,
      m = this.match;
    this.audio.voice = o.voice;
    this.audio.mix(o.crowdVol, o.musicVol);
    this.audio.set(o.sound, o.vol);
    this.muteIcon?.();
    this.input.haptics = o.haptics;
    if (league.mode !== o.league || league.you !== o.you) {
      Object.assign(league, { mode: o.league, you: o.you });
      applyLeague();
    }
    document.documentElement.style.setProperty('--ts', o.text);
    this.ui.root.classList.toggle('calm', o.calm);
    if (this.sim) for (const k of ['level', 'shotClock', 'backcourt', 'fouls', 'autoSubs', 'manualFT', 'quick']) this.sim.o[k] = o[k];
    if (this.sim) {
      this.sim.o.lock = o.control === 'one' ? o.slot : null;
      if (this.sim.user.on && this.sim.lock != null) this.sim.S.active = this.sim.lock;
    }
    if (m) {
      // Two players share one wide view, whatever the saved camera is.
      m.camMode = this.day.two && !['Broadcast', 'High', 'Tactical'].includes(o.cam) ? 'Broadcast' : o.cam;
      m.calm = o.calm;
      m.lift = o.lift;
      m.shotZoom = o.shotZoom;
      m.showRefs = o.refs;
    }
  }
  get q() {
    const g = this.opt.gfx,
      T = ['high', 'med', 'low'];
    return g !== 'auto' ? g : T[Math.min(2, (coarse ? ((navigator.deviceMemory || 4) < 4 ? 2 : 1) : 0) + (this.opt.stepDown || 0))];
  }
  applyStudio(s) {
    if (!Array.isArray(s)) return;
    s.forEach((a, i) => {
      if (!teams[i] || !Array.isArray(a)) return;
      if (typeof a[0] === 'string' && a[0].trim()) teams[i][1] = a[0].slice(0, 40);
      if (Number.isFinite(a[1])) teams[i][2] = a[1];
      (a[2] || []).forEach((n, k) => {
        if (rosters[i][k] && typeof n === 'string' && n.trim()) rosters[i][k].name = n.slice(0, 32);
      });
      if (a[3] && typeof a[3] === 'object') {
        custom[i] = a[3];
        for (const k in a[3]) if (rosters[i][k] && Number.isFinite(a[3][k]?.num)) rosters[i][k].number = a[3][k].num;
      }
    });
  }
  saveStudio() {
    save(
      'k2-studio',
      teams.map((a, i) => [a[1], a[2], rosters[i].map((p, k) => (typed(i, k) ? p.name : 0)), custom[i] || 0]),
    );
  }
  credits() {
    const n = Number(load('k2credits40', 1000));
    return Number.isFinite(n) ? n : 1000;
  }
  setCredits(n) {
    save('k2credits40', n);
  }

  // ---- boot and matches ------------------------------------------------------
  async start() {
    const bar = document.querySelector('#boot i'),
      P = k => (bar.style.width = k * 100 + '%');
    await loadAssets(k => P(k * 0.7));
    await document.fonts?.load('800 40px "Barlow Condensed"');
    await document.fonts?.load('600 40px "Barlow Condensed"');
    this.stage.setQuality(this.q);
    await this.newMatch(k => P(0.7 + k * 0.3));
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
    this.title();
    setTimeout(() => {
      document.getElementById('boot').classList.add('off');
      setTimeout(() => document.getElementById('boot')?.remove(), 600);
      window.ready = 1;
    }, 60);
  }
  // The game being set up: a season or saved fixture if there is one, else the home-screen matchup.
  get cfg() {
    const { home, away, side, venue } = this.fixed || this.opt;
    return { home, away, side: side ? 1 : 0, venue };
  }
  get sel() {
    const { home, away, side } = this.cfg;
    return { home, away, side, mine: side ? away : home, opp: side ? home : away };
  }
  // As the player you are one person all night; as the team you are whoever has the ball.
  lockTo(role) {
    if (!hoops(role)) return;
    this.opt.control = role === 'player' && !this.day?.two ? 'one' : 'team';
    if (this.sim) this.sim.o.lock = this.opt.control === 'one' ? this.opt.slot : null;
  }
  keyFor() {
    const { home, away, side, venue } = this.cfg;
    return JSON.stringify([
      this.opt.league,
      this.opt.you,
      home,
      away,
      side,
      venue,
      this.q,
      teams[home],
      teams[away],
      custom[home],
      custom[away],
      rosters[home],
      rosters[away],
    ]);
  }
  // Which club's building hosts the game.
  hall({ home, away, venue }) {
    if (venue === 'away') return away;
    if (venue === 'neutral') return teams.findIndex((t, i) => i !== home && i !== away && t[3] > 85);
    if (venue === 'random') return Math.floor(Math.random() * teams.length);
    return teams[+venue] ? +venue : home;
  }
  async newMatch(P = () => {}) {
    const c = this.cfg;
    this.building = true;
    this.match?.dispose();
    this.match = null;
    const m = new Match({ home: c.home, away: c.away, side: c.side, venue: this.hall(c), quality: this.q }, this.stage);
    m.orbit = this.orbit;
    this.key = this.keyFor();
    let i = 0;
    for (const _ of m.build([rosters[this.sel.mine], rosters[this.sel.opp]]))
      if (++i % 3 === 0) {
        P(Math.min(1, i / 28));
        await new Promise(r => setTimeout(r));
      }
    this.match = m;
    this.stage.scene.add(m.group);
    m.life = new Life(this, m);
    m.posters = new Posters(this, m);
    this.newSim();
    this.applyOpt();
    this.tint();
    this.building = false;
    P(1);
  }
  tint() {
    document.documentElement.style.setProperty('--team', css(this.match.kits[0].court));
  }
  newSim() {
    const o = this.opt,
      m = this.match;
    this.clearShift();
    this.sim = new Sim(
      [0, 1].map(t => ({ roster: m.rosters[t], h: m.heights(t) })),
      {
        format: o.format,
        period: o.period,
        level: o.level,
        shotClock: o.shotClock,
        backcourt: o.backcourt,
        fouls: o.fouls,
        autoSubs: o.autoSubs,
        manualFT: o.manualFT,
        quick: o.quick,
        lock: o.control === 'one' ? o.slot : null,
        oppDefense: o.oppDef === 'vary' ? ['man', 'man', '2-3', '3-2', '1-3-1'][Math.floor(Math.random() * 5)] : o.oppDef,
      },
    );
    Object.assign(m, {
      rec: [],
      rep: null,
      over: {},
      boardLock: 0,
      hideBall: false,
      userRef: null,
      benchHype: [0, 0],
      cutTo: 1,
      held: null,
      off: null,
    });
    this.posed = null;
    this.acc = 0;
    m.arena.setFill(this.day.fill);
  }
  fade(fn) {
    this.fader.classList.add('on');
    return new Promise(r =>
      setTimeout(async () => {
        await fn?.();
        setTimeout(() => {
          this.fader.classList.remove('on');
          r();
        }, 60);
      }, 290),
    );
  }

  // Straight from one place to the next: the last picture melts into the new one, no blackout.
  async cut(fn) {
    await null;
    const c = (this.cutC ??= h('canvas.cut')),
      d = this.stage.r.domElement;
    if (!c.isConnected) this.fader.after(c);
    c.width = Math.round(d.width / 2);
    c.height = Math.round(d.height / 2);
    this.stage.render(this.venue ? null : this.match.arena, 0);
    c.getContext('2d').drawImage(d, 0, 0, c.width, c.height);
    c.style.transition = 'none';
    c.style.opacity = 1;
    await fn?.();
    setTimeout(() => {
      c.style.transition = '';
      c.style.opacity = 0;
    }, 50);
  }

  // ---- input ----------------------------------------------------------------------
  down(s) {
    this.audio.start();
    if (this.match?.rep && s !== 'pause' && !this.shift?.tape) return this.match.endReplay();
    if (s === 'pause') return this.mode === 'home' ? null : this.pauseMenu();
    if (this.intro) {
      this.intro.t = 99;
      return;
    }
    if (s === 'camera') return this.venue ? this.tvCycle() : this.cycleCam();
    if (s === 'shoot' && !this.roving && this.shift?.hands && !this.shift.keepShoot)
      return this.shift.hands.down(this.shift.hands.cur.x, this.shift.hands.cur.y);
    if (s === 'ahead') return this.lookAhead();
    if (s === 'roam') return this.roveKey();
    this.act?.down(s, 0);
  }
  down2(s) {
    if (!this.day.two || this.intro || this.ui.modal || this.match?.rep) return;
    this.shift?.down(s, 1);
  }
  choice(i, pad) {
    this.audio.start();
    if (this.intro || this.ui.modal) return;
    const c = this.act?.controls?.().choices;
    if (c && (i >= c.length || c[i].off)) return;
    if (!c && this.act?.hands && pad) {
      const d = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ][i];
      return d && this.act.hands.jump?.(...d);
    }
    this.act?.choice(i);
  }
  get zoomRange() {
    return this.photo ? [0.25, 2.2] : [0.6, 1.6];
  }
  // On foot the camera turns all the way round.
  get free() {
    return !!this.act?.o?.box;
  }
  // Swing round behind yourself and look where you are facing. Again to go back.
  lookAhead() {
    const a = this.act;
    if (!this.free || !a.me) return;
    const x = wrap(a.me.root.rotation.y + Math.PI - (a.base0?.() || 0));
    this.orbit.x = Math.abs(wrap(x - this.orbit.x)) < 0.12 ? 0 : x;
    this.orbit.y = 0;
  }
  // A tap on the scene: use what is there, or walk to it.
  tap(x, y) {
    const H = this.ui.modal || this.intro || this.photo ? null : this.act?.hands;
    if (H?.down(x, y, 'touch')) H.up();
  }
  gestures() {
    const c = this.stage.r.domElement,
      P = new Map();
    let pd = 0;
    const kind = e => (e.pointerType === 'mouse' ? 'mouse' : 'touch');
    // While a job uses its hands, presses go there first and only then to the camera.
    const hands = () => (this.ui.modal || this.intro || this.photo ? null : this.act?.hands);
    let hid = null,
      eye = null;
    // On touch a drag on the right half turns the view; a tap still goes to the job.
    const lift = e => {
      if (e.pointerId === eye?.id) {
        if (e.type === 'pointerup' && eye.far < 9 && performance.now() - eye.t < 300) this.tap(eye.x, eye.y);
        eye = null;
      }
      if (e.pointerId !== hid) return;
      hid = null;
      this.act?.hands?.up();
    };
    c.addEventListener('pointerdown', e => {
      this.audio.start();
      const look = e.pointerType !== 'mouse' && this.ui.eye && !this.ui.modal && !this.intro,
        turn = look || e.button === 2;
      if (look && !eye) eye = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 };
      if (hid == null && !turn && hands()?.down(e.clientX, e.clientY, kind(e))) {
        hid = e.pointerId;
        try {
          c.setPointerCapture(hid);
        } catch {}
        return;
      }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      try {
        c.setPointerCapture(e.pointerId);
      } catch {}
      if (P.size === 2) {
        const [a, b] = [...P.values()];
        pd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointermove', e => {
      if (e.pointerId === hid || (hid == null && !P.size && e.pointerType === 'mouse')) {
        const L = e.getCoalescedEvents?.() || [];
        for (const q of L.length ? L : [e]) hands()?.move(q.clientX, q.clientY, kind(e));
        if (e.pointerId === hid) return;
      }
      const q = P.get(e.pointerId);
      if (!q) return;
      const dx = e.clientX - q[0],
        dy = e.clientY - q[1];
      q[0] = e.clientX;
      q[1] = e.clientY;
      if (e.pointerId === eye?.id) eye.far = Math.max(eye.far, Math.hypot(e.clientX - eye.x, e.clientY - eye.y));
      if (P.size === 1) {
        // Half a phone screen is enough to look right behind you.
        const v = this.opt.look * (e.pointerId === eye?.id ? 1.6 : 1);
        this.orbit.x = this.free ? wrap(this.orbit.x - dx * 0.006 * v) : clamp(this.orbit.x - dx * 0.004 * v, -3.2, 3.2);
        this.orbit.y = clamp(this.orbit.y + dy * 0.003 * v, -0.6, 0.9);
      } else if (P.size === 2) {
        const [a, b] = [...P.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pd) this.zoom = clamp((this.zoom * pd) / d, ...this.zoomRange);
        pd = d;
      }
    });
    for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, e => (lift(e), P.delete(e.pointerId)));
    addEventListener(
      'wheel',
      e => {
        if (this.ui.modal && this.mode !== 'home' && !this.photo) return;
        this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0009), ...this.zoomRange);
      },
      { passive: true },
    );
  }

  // ---- frame ------------------------------------------------------------------------
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    // The first frame can be stamped earlier than the clock we started from.
    const raw = clamp((now - this.last) / 1000, 0, 0.25);
    this.last = now;
    if (this.building || !this.match) return;
    this.tick(Math.min(0.05, raw));
    this.draw(raw);
    this.adapt(raw);
  }
  tick(dt) {
    if (this.hero && !this.ui.stack.includes(this.hero.p)) this.heroOff();
    this.time += dt;
    this.input.update(dt);
    this.audio.update();
    const m = this.match,
      sim = this.sim,
      S = sim.S,
      s = this.shift,
      home = this.mode === 'home',
      paused = !home && this.ui.modal;
    m.zoom = this.zoom;
    this.dt = dt;
    if (home) {
      if (S.phase === 'idle') sim.start();
      if (S.phase === 'final') this.newSim();
      else if (S.phase === 'break') sim.nextPeriod();
    }
    if (this.intro && !paused) this.introTick(dt);
    const run = (home || this.day.live) && !paused && !m.rep && !this.intro && !(this.hold > 0);
    this.hold = Math.max(0, (this.hold || 0) - dt);
    if (run && !['break', 'final', 'idle'].includes(S.phase)) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= 1 / 60 && n++ < 4) {
        sim.step(1 / 60);
        this.acc -= 1 / 60;
      }
      if (this.acc > 0.1) this.acc = 0;
      if (S.phase === 'timeout' && S.ph > 6 && !['dj', 'mascot', 'fan', 'cheer', 'band', 'hype', 'jumbotron', 'assistant'].includes(s?.role))
        sim.resume();
    }
    const ev = sim.events.splice(0);
    for (const e of ev) {
      m.event(e, sim);
      if (!home) {
        this.act?.event(e);
        this.pickEvent(e);
        this.chat.event(e);
        this.call(e);
      }
    }
    this.chat.tick(dt);
    if (!paused && !home) this.pulseTick(dt);
    this.poseTick(dt);
    this.preview?.update(dt);
    if (this.cup) this.cup.rotation.y += dt * 0.5;
    const look = this.input.look.map(v => v * this.opt.look);
    if (paused || this.photo || this.mode === 'practice' || home);
    else if (this.free) {
      this.orbit.x = wrap(this.orbit.x - look[0] * dt * 2.7);
      this.orbit.y = clamp(this.orbit.y + look[1] * dt * 1.5, -0.6, 0.9);
    } else if (this.venue) {
      this.orbit.x = clamp(this.orbit.x - look[0] * dt * 1.5, -0.5, 0.5);
      this.orbit.y = clamp(this.orbit.y + look[1] * dt * 1.2, -0.3, 0.6);
    } else if (this.day.live && s?.role !== 'fan') {
      this.orbit.x = clamp(this.orbit.x - look[0] * dt * 1.8, -1.1, 1.1);
      this.orbit.y = clamp(this.orbit.y + look[1] * dt * 1.2, -0.5, 0.9);
    }
    if (!paused && s && !this.intro && this.shift === s) {
      s.t += dt;
      const r = this.roving;
      if (r) r.t += dt;
      else s.hands?.update(dt);
      (r || s).update(dt);
      if (this.shift === s) {
        const L = this.left();
        if (s.fin || (L === 0 && !s.fly && !s.tapHold)) this.finishShift();
      }
    }
    if (this.day.event?.type === 'clutch') {
      // A clutch moment ends with the period: level is a pass only where the goal says so.
      if (this.day.live && !paused && ['final', 'break'].includes(S.phase)) {
        this.endT = (this.endT || 0) + dt;
        if (this.endT > 2.2) {
          this.endT = 0;
          this.eventDone();
        }
      }
    } else if (this.day.live && !home && !paused && !this.intro) {
      this.first();
      if (this.phaseOver()) {
        this.endT = (this.endT || 0) + dt;
        if (this.endT > 2.6) {
          this.endT = 0;
          if (this.shift) this.finishShift();
          else this.next();
        }
      } else if (S.phase === 'break') {
        this.endT = (this.endT || 0) + dt;
        if (this.endT > 3.4) {
          this.endT = 0;
          sim.nextPeriod();
        }
      } else this.endT = 0;
    }
    if (this.venue) {
      if (!paused) this.venue.update(dt);
      this.tvTick(paused ? 0 : dt, !run);
    } else m.update(paused ? 0 : dt, sim, { ring: this.shift?.ring && !this.roving && this.opt.ring && !this.intro, frozen: !run });
    this.confetti?.(dt);
    this.audio.crowd(
      this.venue
        ? 0.06
        : this.opt.sound
          ? clamp((m.arena.U?.uEx?.value ?? 0.2) * (home ? 0.35 : 0.9) * (this.phase === 'pre' && !home ? 0.5 : 1), 0, 1.2)
          : 0,
      dt,
    );
    // camera
    const cam = this.stage.camera;
    if (this.photo) return this.photoCamera(dt);
    if (this.hero) {
      // Role selector: head to toe in the clear space between the list and the details.
      const port = innerHeight > innerWidth,
        a = Math.sin(this.time * 0.3) * 0.3 + this.orbit.x,
        r = (port ? 13.6 : 5) * this.zoom,
        t = Math.tan(Math.PI / 12),
        off = port ? -r * t * cam.aspect * 0.52 : 0;
      cam.position.set(Math.sin(a) * r + Math.cos(a) * off, 1.3 + this.orbit.y, Math.cos(a) * r - Math.sin(a) * off);
      cam.lookAt(Math.cos(a) * off, port ? 1.02 - r * t * 0.55 : 1.02, -Math.sin(a) * off);
      cam.fov = 30;
      cam.updateProjectionMatrix();
      return;
    }
    if (this.preview) {
      // Team studio: the player stands clear of the panel, slowly turning.
      const port = innerHeight > innerWidth;
      const a = Math.sin(this.time * 0.25) * 0.35 + this.orbit.x;
      const r = (port ? 4.6 : 4.3) * this.zoom;
      const off = port ? 0 : 1.05;
      cam.position.set(Math.sin(a) * r + Math.cos(a) * off, 1.45 + this.orbit.y, Math.cos(a) * r - Math.sin(a) * off);
      cam.lookAt(Math.cos(a) * off, port ? 0.35 : 1.08, -Math.sin(a) * off);
      cam.fov = port ? 50 : 38;
      cam.updateProjectionMatrix();
      return;
    }
    if (home || (!this.shift && !this.intro)) {
      const a = this.time * 0.045 + this.orbit.x,
        z = this.zoom,
        port = innerHeight > innerWidth,
        sh = home && !port;
      m.camera(cam, dt, sim, {
        mode: 'Custom',
        pose: [
          [Math.sin(a) * 11.5 * z, 2.7 + 1.6 * Math.sin(this.time * 0.06) + this.orbit.y * 5 + 1.2, Math.cos(a) * 11.2 * z],
          [m.ball.position.x * 0.35 - (sh ? Math.cos(a) * 2.6 : 0), port ? 0.2 : 1.5, m.ball.position.z * 0.3 + (sh ? Math.sin(a) * 2.6 : 0)],
          46,
          2.2,
        ],
      });
    } else if (!this.intro) this.act.camera(dt);
  }
  draw(dt) {
    const s = this.shift,
      cam = this.stage.camera;
    cam.updateMatrixWorld();
    if (!this.ui.modal && s && !this.intro) this.ui.controls(this.match.rep && !s.tape ? { slots: { shoot: 'Skip replay' } } : this.act.controls());
    else if (this.intro) this.ui.controls({ slots: { shoot: 'Skip intro' } });
    else if (!s) this.ui.controls({});
    this.hud();
    this.link.tick(dt);
    this.ui.pinUpdate(cam, V);
    this.stage.render(this.venue ? null : this.match.arena, dt);
  }
  adapt(raw) {
    if (this.opt.gfx !== 'auto' || document.hidden || navigator.webdriver) return;
    this.fa = lerp(this.fa || raw, raw, 0.04);
    this.fn = (this.fn || 0) + 1;
    if (this.fn < 150) return;
    if (this.fa > 1 / 38) {
      const st = this.stage;
      if (st.useReflect !== false && st.q === 'high') st.useReflect = false;
      else if ((st.scale || 1) > 0.56) {
        st.scale = (st.scale || 1) * 0.82;
        st.resize();
      } else if (!this.stepped) {
        this.stepped = 1;
        this.opt.stepDown = Math.min(2, (this.opt.stepDown || 0) + 1);
        save('k2-hoopcity-prefs', this.opt);
      }
      this.fn = 0;
    } else this.fn = 90;
  }
}
// Object.assign would run the getters, so copy property descriptors instead.
for (const mixin of [showMixin, dayMixin, hudMixin, menusMixin, modes, panels, tvMixin, roveMixin])
  Object.defineProperties(App.prototype, Object.getOwnPropertyDescriptors(mixin));

const app = new App();
window.hoopCity = app;
app.ring = { guide, place };
app.start().catch(e => {
  console.error(e);
  const p = document.querySelector('#boot p');
  if (p) p.textContent = 'The arena could not open. This game needs WebGL 2 and a current browser.';
  document.title = 'ERR ' + e.message;
});
