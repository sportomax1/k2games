// Hoop City: application shell. Owns the frame loop, the game-day timeline,
// the HUD and every menu. Jobs live in roles.js, the match in sim.js/match.js.
import { Cine } from './anime.js';
import { Vibe } from './vibe.js';
import { wrap } from './shift.js';
import { loadAssets } from './assets.js';
import { Stage } from './render.js';
import { Chat } from './chat.js';
import { Posters } from './posters.js';
import { Life } from './life.js';
import { Workers } from './workers.js';
import { Match } from './match.js';
import { Sim } from './sim.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Link } from './link.js';
import { UI, css, h } from './ui.js';
import { teams, rosters, custom, league, applyLeague, typed, hoops } from './data.js';
import { Comms } from './comms.js';
import { clamp, lerp } from './anim.js';
import { load, save } from './store.js';
import { showMixin } from './show.js';
import { dayMixin } from './day.js';
import { hudMixin } from './hud.js';
import { menusMixin } from './menus.js';
import { frontMixin } from './front.js';
import { lobbyMixin } from './lobby.js';
import { Mirror } from './mirror.js';
import { modes } from './modes.js';
import { panels } from './panels.js';
import { tvMixin } from './tv.js';
import { roveMixin, place } from './world.js';
import { guide } from './ring.js';
import * as T from 'three';
import { lookMixin } from './look.js';
import { sayMixin } from './say.js';
import { quickMixin } from './quick.js';
import { gymMixin } from './gym.js';
import { TimeoutTrick } from './acts.js';
import { everyone } from './people.js';
import { castOf } from './cast.js';
import { ROOM_RU } from './venues.js';
import { HALL, SKY } from './ring.js';
import { FanCam } from './fancam.js';
import { pilotMixin } from './autopilot.js';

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
  autoD: false,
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
  cine: 'full',
  fancam: true,
  tips: false,
  replay: true,
  haptics: true,
  look: 1,
  invert: false,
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
    this.zoom = 1;
    this.time = 0;
    this.mode = 'boot';
    this.stage = new Stage(document.getElementById('gl'));
    this.audio = new Audio();
    this.audio.voice = this.opt.voice;
    this.comms = new Comms(this);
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
        busy: () => this.pilot.on && !this.ui.modal && this.pilot.yield(),
        pad: on => this.ui.toast(on ? 'Controller connected' : 'Controller disconnected'),
      },
      load('k2-hoopcity-keys', {}),
    );
    this.input.haptics = this.opt.haptics;
    this.input.link = this.link = new Link(this);
    this.ui = new UI(this);
    this.pilotInit();
    this.buildHud();
    this.chat = new Chat(this);
    this.vibe = new Vibe(this);
    this.cine = new Cine(this);
    this.fancam = new FanCam(this);
    this.lookInit();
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
    if (!this.room && ['day', 'event'].includes(this.mode) && this.shift && !this.ui.modal && !navigator.webdriver) this.pauseMenu();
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
    if (this.lent) delete this.lent[k];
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
    if (this.sim) for (const k of ['level', 'shotClock', 'backcourt', 'fouls', 'autoSubs', 'manualFT', 'quick', 'autoD']) this.sim.o[k] = o[k];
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
    this.invited() || this.title();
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
  // Which player on the roster is you, so they can have the body you picked.
  whoAmI(role = this.opt.role) {
    const me =
      !this.day?.room && ['player', 'practice'].includes(role) && this.opt.you !== 'any' && !this.day?.two ? [this.sel.mine, this.opt.slot] : null;
    if (String(me) === String(league.me)) return;
    league.me = me;
    applyLeague();
  }
  keyFor() {
    this.whoAmI();
    const { home, away, side, venue } = this.cfg;
    return JSON.stringify([
      this.opt.league,
      this.opt.you,
      String(league.me),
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
    this.cine.drop();
    this.fancam.drop();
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
    this.stage.probe(m.arena, m.group);
    m.life = new Life(this, m);
    this.staff?.clear();
    this.staff = new Workers(this, m);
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
    const Kind = this.day.room && !this.room?.host ? Mirror : Sim;
    this.sim = new Kind(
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
        autoD: o.autoD,
        lock: o.control === 'one' ? o.slot : null,
        oppDefense: o.oppDef === 'vary' ? ['man', 'man', '2-3', '3-2', '1-3-1'][Math.floor(Math.random() * 5)] : o.oppDef,
      },
      undefined,
      this.room,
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
      showRefs: o.refs,
    });
    this.posed = null;
    this.acc = 0;
    m.arena.setFill(this.day.fill * (this.day.here ?? 1));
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
    this.stage.render(this.surface(), 0);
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
    if (this.cine.skippable && s === 'pass') return this.cine.stop(0.25);
    if (this.intro) {
      this.intro.t = 99;
      return;
    }
    if (s === 'camera') return this.venue ? this.tvCycle() : this.cycleCam();
    if (s === 'shoot' && !this.roving && this.shift?.hands && !this.shift.keepShoot)
      return this.shift.hands.down(this.shift.hands.cur.x, this.shift.hands.cur.y);
    if (s === 'ahead') return this.lookAhead();
    if (s === 'mouse') return this.toggleLock();
    if (s === 'say') return this.openSay();
    if (s === 'roam') return this.roveKey();
    if (s === 'auto') return this.mode === 'home' ? null : this.pilot.toggle();
    if (s === 'fast') return this.mode === 'home' ? null : this.fastToggle();
    if (s === 'guard') return hoops(this.shift?.role) && this.day.live && !this.room ? this.autoDToggle() : null;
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
  // ---- frame ------------------------------------------------------------------------
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    // The first frame can be stamped earlier than the clock we started from.
    const raw = clamp((now - this.last) / 1000, 0, 0.25);
    this.last = now;
    if (this.building || !this.match) return;
    for (let n = this.pace; n > 0; n--) this.tick(Math.min(0.05, raw));
    this.draw(raw);
    this.adapt(raw);
  }
  tick(dt) {
    if (this.hero && !this.ui.stack.includes(this.hero.p)) this.heroOff();
    this.time += dt;
    if (!this.ui.modal) this.pilot.tick(dt);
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
    // A lobby game waits for nobody's menu.
    const net = !home && this.day.room ? this.room : null;
    net?.before(dt);
    const pdt = paused && !net ? 0 : this.cine.before(dt);
    const run = net ? this.day.live && !net.waits : (home || this.day.live) && !paused && !m.rep && !this.intro && !(this.hold > 0);
    this.hold = Math.max(0, (this.hold || 0) - dt);
    if (run && (net?.mirror || !['break', 'final', 'idle'].includes(S.phase))) {
      this.acc += pdt;
      let n = 0;
      while (this.acc >= 1 / 60 && n++ < 4) {
        m.mark(sim);
        sim.step(1 / 60);
        this.acc -= 1 / 60;
      }
      if (this.acc > 0.1) this.acc = 0;
      if (S.phase === 'timeout' && S.ph > 6 && !['dj', 'mascot', 'fan', 'cheer', 'band', 'hype', 'jumbotron', 'assistant'].includes(s?.role))
        sim.resume();
    }
    const ev = sim.events.splice(0);
    net?.after(dt, ev);
    for (const e of ev) {
      m.event(e, sim);
      this.cine.event(e);
      if (!home) {
        this.act?.event(e);
        this.pickEvent(e);
        // A pickup game has nobody in the seats to react.
        if (!sim.pick) {
          this.chat.event(e);
          this.vibe.event(e);
          this.fancam.event(e);
        }
        this.call(e);
      }
    }
    this.chat.tick(dt);
    if (!paused && !home) (this.tt ??= new TimeoutTrick(this)).tick(dt);
    if (!home && !sim.pick) this.vibe.tick(paused ? 0 : dt);
    m.arena.calm = m.calm = this.opt.calm;
    m.au = !this.venue && !home ? this.audio : null;
    this.comms.tick(dt);
    m.arena.phones = !home && s && s.role === 'singer' ? 1 : 0;
    if (!paused && !home) this.pulseTick(dt);
    this.poseTick(dt);
    this.preview?.update(dt);
    if (this.cup) this.cup.rotation.y += dt * 0.5;
    this.lookTick(dt, paused || this.photo || this.mode === 'practice' || home);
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
    if (['clutch', 'pickup'].includes(this.day.event?.type)) {
      // A clutch moment ends with the period: level is a pass only where the goal says so.
      if (this.day.live && !paused && ['final', 'break'].includes(S.phase)) {
        this.endT = (this.endT || 0) + dt;
        if (this.endT > 2.2) {
          this.endT = 0;
          this.eventDone();
        }
      }
    } else if (this.day.live && !home && (net || !paused) && !this.intro) {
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
    } else
      m.update(pdt, sim, {
        u: this.acc * 60,
        ring: this.shift?.ring && !this.roving && this.opt.ring && !this.intro,
        frozen: !run,
      });
    if (!this.venue || this.venue.site) m.life.update(paused ? 0 : dt, m.arena.fill > 0.05);
    if (!paused) this.staff.update(dt);
    this.cine.update(dt);
    this.cine.tail(dt);
    if (!paused) this.fancam.tick(dt);
    this.confetti?.(dt);
    this.audio.crowd(
      this.venue
        ? this.venue.site
          ? 0.22
          : 0.06
        : this.opt.sound
          ? clamp(
              (m.arena.U?.uEx?.value ?? 0.2) * (home ? 0.35 : 0.9) * (0.45 + 0.6 * (m.arena.fill ?? 0.9)) * (this.phase === 'pre' && !home ? 0.5 : 1),
              0,
              1.2,
            )
          : 0,
      dt,
    );
    // camera
    const cam = this.stage.camera;
    if (this.front && !home) {
      this.front.dispose();
      this.front = null;
    }
    if (cam.view?.enabled && (this.hero || this.preview || this.photo || !this.front)) cam.clearViewOffset();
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
    if (this.front) {
      this.front.rest?.(dt);
      this.front.tick(dt);
      return this.front.camera(cam);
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
    } else if (!this.intro) {
      this.act.camera(dt);
      this.act.unblock?.(dt);
      this.cine.camera(dt);
    }
  }
  draw(dt) {
    const s = this.shift,
      cam = this.stage.camera;
    cam.updateMatrixWorld();
    if (!this.ui.modal && s && !this.intro)
      this.ui.controls(
        this.match.rep && !s.tape
          ? { slots: { shoot: 'Skip replay' } }
          : this.cine.skippable
            ? { stick: true, slots: { pass: 'Skip scene' } }
            : this.act.controls(),
      );
    else if (this.intro) this.ui.controls({ slots: { shoot: 'Skip intro' } });
    else if (!s) this.ui.controls({});
    this.hud();
    this.link.tick(dt);
    this.ui.pinUpdate(cam, V);
    this.room?.draw(cam);
    const hid = this.inTheWay();
    this.stage.render(this.surface(), dt);
    for (const r of hid) r.visible = true;
  }
  // Whoever stands right in front of the lens is left out of this frame, so nobody's head fills
  // the screen. Portraits and close-ups on purpose are left alone.
  inTheWay() {
    const L = [];
    if (this.cine.hide(L)) return L;
    if (this.hero || this.front || this.photo || this.intro || this.match.rep) return L;
    const c = this.stage.camera.position,
      me = this.act?.me?.root,
      S = this.sim.S,
      mine = this.shift?.ring && !this.roving ? this.match.on[S.active]?.h.root : null,
      look = r => {
        if (!r.visible || r === me || r === mine) return;
        const p = r.position,
          dy = c.y - p.y;
        if (dy < -0.2 || dy > 2.5 || Math.hypot(c.x - p.x, c.z - p.z) > 1.15) return;
        r.visible = false;
        L.push(r);
      };
    if (mine) for (const m of this.match.men.values()) look(m.h.root);
    if (mine || me) for (const a of everyone) look(a.root);
    return L;
  }
  // The shiny floor in view, for the mirror pass: the court, a room, or the concourse you are on.
  surface() {
    const p = this.act?.p,
      A = this.match.arena;
    if (this.venue) {
      if (this.venue.site) {
        this.stage.focus([this.act?.x || 0, 0, this.act?.z || 0]);
        return { RU: A.hallRU, y: 0, deck: 1 };
      }
      this.stage.focus(null);
      return this.venue.group.userData.shine ? { RU: ROOM_RU, y: 0, all: 1 } : null;
    }
    if (this.front?.hall) {
      this.stage.focus([-9, HALL.y, 27]);
      return { RU: A.hallRU, y: HALL.y, deck: 1 };
    }
    const up = p?.lv === 'hall' || (p?.lv === 'up' && p.o >= SKY.i),
      y = up ? (p.lv === 'hall' ? HALL.y : SKY.y) : 0;
    // The sun's shadow map covers the court; upstairs it follows you instead.
    this.stage.focus(up ? [this.act.x, y, this.act.z] : null);
    return up ? { RU: A.hallRU, y, deck: 1 } : A;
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
for (const mixin of [
  lookMixin,
  sayMixin,
  showMixin,
  dayMixin,
  hudMixin,
  menusMixin,
  frontMixin,
  lobbyMixin,
  modes,
  panels,
  tvMixin,
  roveMixin,
  quickMixin,
  gymMixin,
  pilotMixin,
])
  Object.defineProperties(App.prototype, Object.getOwnPropertyDescriptors(mixin));

const app = new App();
window.hoopCity = app;
app.ring = { guide, place, castOf };
app.start().catch(e => {
  console.error(e);
  const p = document.querySelector('#boot p');
  if (p) p.textContent = 'The arena could not open. This game needs WebGL 2 and a current browser.';
  document.title = 'ERR ' + e.message;
});
