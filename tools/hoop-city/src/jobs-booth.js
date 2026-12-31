// The press box, on the private third level: the big screen, the replay desk and the director.
// You work on your feet at the long desk and look down on the real game.
import * as T from 'three';
import { h } from './ui.js';
import { M, rbox, add } from './venues.js';
import { pickOne, V } from './shift.js';
import { clamp } from './anim.js';
import { C } from './sim.js';
import { Floor } from './walk.js';
import { Quiet } from './quiet.js';
import { Table, crew } from './jobs-table.js';
import { BOX3 } from './suites.js';

export class Booth extends Table {
  // Same desk work as the scorer's table, one long flight of stairs higher and facing the other way.
  desk(actor) {
    this.booth = 1;
    this.floor(actor, {
      x: 0,
      z: BOX3.z,
      y: BOX3.y,
      speed: 4.4,
      box: [-3.9, BOX3.z - 0.1, 5.4, BOX3.z + 2.3],
      blocks: [[-4.2, BOX3.z + 2.4, 2.4, 0.6]],
      exit: 4.6,
      cam: { h: 4.6, d: 2.2, f: 50, sx: 0.85, k: 0, ahead: 23, ly: -12.6, lim: [-3.9, 5] },
    });
    this.bound = null;
    // The voices of the night, at the end of the desk.
    for (const [i, x] of [-5.4, -4.5].entries()) {
      const a = this.person(130 + i, x, BOX3.z - 0.35, Math.PI, { headset: true, top: 0x1c2740, outfit: 'casual' });
      a.root.position.y = BOX3.y;
      a.a.seated = true;
      a.a.seat = 0.5;
      a.play(i ? 'point' : 'talk', { ph: i });
    }
  }
  // Where you stand for the screen at x.
  post(x, back = 0) {
    return { x: -x, z: BOX3.z + back, y: 1.8, gy: BOX3.y, fz: -1 };
  }
  // Where a coworker stands, a step behind the desk.
  seat(x, back = 0.35) {
    return { x: -x, z: BOX3.z + back, y: BOX3.y, yaw: Math.PI, find: () => null, idle: 'desk' };
  }
  unit(x, w, hh) {
    const p = super.unit(x, w, hh),
      g = this.props.at(-1);
    g.position.set(-x, BOX3.y + 0.83, BOX3.z - 0.98);
    g.rotation.set(-0.3, Math.PI, 0);
    return p;
  }
  way(x, z) {
    return [x, z];
  }
  zone() {
    return false;
  }
  get closed() {
    return false;
  }
  run(dt) {
    Floor.prototype.run.call(this, dt);
  }
  close() {
    Floor.prototype.close.call(this);
  }
}

// ================= DIRECTOR ==========================================================
export class Director extends Booth {
  setup() {
    this.title = 'Direct the show';
    this.tape = true;
    this.goal = 'Cut to the feed that tells the story, and get to the right desk between cuts.';
    this.desk(crew(7, 'director', { top: 0x3c6a9c, headset: 1 }));
    const st = this.app.stage,
      q = this.app.q;
    this.cams = [0, 1, 2, 3].map(() => {
      const c = new T.PerspectiveCamera(40, 16 / 9, 0.1, 150);
      c.layers.enable(0);
      return c;
    });
    this.names = ['Wide', 'Close-up', 'Rim', 'Bench & crowd'];
    this.on = 0;
    this.sm = this.cams.map(() => ({ p: new T.Vector3(0, 8, 16), l: new T.Vector3() }));
    const [w, hh] = q === 'high' ? [384, 216] : [256, 144];
    this.rt = this.cams.map(() => new T.WebGLRenderTarget(w, hh, { type: T.HalfFloatType, samples: q === 'low' ? 0 : 2 }));
    st.feeds = this.cams.map((c, i) => ({ camera: c, target: this.rt[i], every: q === 'high' ? 4 : 8, phase: i * (q === 'high' ? 1 : 2) }));
    this.lay = h(
      'div.feeds',
      {},
      this.names.map((n, i) =>
        h('button.feed', { type: 'button', tabindex: '-1', onpointerdown: () => this.choice(i) }, h('span', {}, `${i + 1} ${n}`)),
      ),
    );
    this.ui.hud.append(this.lay);
    this.air = 0;
    this.score = 0;
    this.time = 0;
    this.cutT = 0;
    this.hi = 0;
    this.cuts = 0;
    this.quiet = 0;
    // What is on air, big, over the desk.
    const pg = new T.Group();
    add(pg, rbox(2.5, 1.46, 0.07, 0.02), M(0x0b0d10, 0.35, 0.4));
    this.pgm = add(pg, new T.PlaneGeometry(2.4, 1.35), new T.MeshBasicMaterial({ map: this.rt[0].texture }), 0, 0, 0.04);
    pg.rotation.set(-0.35, 0.35, 0);
    this.prop(pg, -4, BOX3.z - 2.9, BOX3.y + 2.75);
    this.uG = this.unit(2.6, 0.95, 0.46);
    this.uR = this.unit(-0.68, 0.95, 0.46);
    this.uT = this.unit(-3.4, 0.95, 0.46);
    this.sG = this.spot({ ...this.post(2.2), r: 1, label: () => 'Put up the stats', tap: () => this.graphic() });
    this.sR = this.spot({ ...this.post(0), r: 1.1, label: () => 'Roll the replay', tap: () => this.roll() });
    this.sT = this.spot({ ...this.post(-2.7), r: 1, label: () => 'Cue the commentators', tap: () => this.toss() });
    this.mate({ seed: 2, top: 0x3c6a9c, headset: 1 }, this.seat(1.1, 0.05));
  }
  // The feed that tells the story right now.
  story() {
    const S = this.S;
    if (S.phase === 'dead' || S.phase === 'ft') return S.phase === 'ft' ? 2 : 1;
    if (['timeout', 'break', 'idle', 'final'].includes(S.phase)) return 3;
    if (S.ball.mode === 'shot' || (this.m.ball.position.y > 2.6 && Math.abs(this.m.ball.position.x) > 10)) return 2;
    return 0;
  }
  extra() {
    return { skill: 'Next feed' };
  }
  choice(i) {
    if (i > 3 || i === this.on) return;
    this.on = i;
    this.cuts++;
    if (this.cutT < 1.1) this.ui.toast('Too quick: let it breathe', '');
    // Being there as the story moves is the whole craft.
    else if (i === this.story() && this.t - (this.turnT ?? -9) < 1.3) {
      this.sharp = (this.sharp || 0) + 1;
      this.pts += 4 + Math.min(8, this.sharp * 2);
      this.score += 0.8;
      this.ui.toast(this.sharp > 1 ? `Sharp cuts x${this.sharp}` : 'Sharp cut', 'good');
    } else this.sharp = 0;
    this.cutT = 0;
    this.m.cutTo = 1;
    this.au.click();
  }
  down(s) {
    if (s === 'skill') return this.choice((this.on + 1) % 4);
    if (this.m.rep) return this.m.endReplay();
    super.down(s);
  }
  roll() {
    this.act('desk', 0.5);
    if (this.hi > 0) {
      this.hit('Replay on the money', 20);
      this.hi = 0;
    } else if (this.S.phase === 'live') return this.miss('Live play! No replay now');
    this.m.replay(4.5);
  }
  graphic() {
    const b = this.sim.potg();
    this.act('desk', 0.5);
    this.ui.big(`${b.p.name}`, `${b.pts} PTS · ${b.reb} REB · ${b.ast} AST`, 2600);
    if (this.S.phase === 'live') return this.ui.toast('Covering live play', 'bad');
    this.gT > 0 ? this.ui.toast('They just saw that one') : this.hit('Good time for a graphic', 8);
    this.gT = 12;
  }
  // The voices fill the gaps, so give them one.
  toss() {
    this.act('point', 0.7);
    if (this.S.phase === 'live') return this.miss('They talked over the play');
    if (this.quiet > 0) return this.ui.toast('They are still talking');
    this.quiet = 14;
    this.hit('“Let’s look at the numbers so far...”', 8);
  }
  event(e) {
    if ((e.k === 'score' && (e.kind === 'dunk' || e.pts === 3)) || e.k === 'block' || e.k === 'ankle') {
      this.hi = 8;
      this.ui.toast('Producer: that’s a replay!', '');
    }
  }
  tick(dt) {
    this.hi -= dt;
    this.gT = (this.gT || 0) - dt;
    this.quiet -= dt;
    this.cutT += dt;
    const b = this.m.ball.position,
      S = this.S,
      own = S.pl[S.ball.owner >= 0 ? S.ball.owner : (S.lastPass?.to ?? 0)],
      hx = (b.x > 0 ? 1 : -1) * C.RX,
      tb = Math.floor(this.app.time / 6) % 2;
    const P = [
      [[b.x * 0.6, 7.4, 18], [b.x * 0.82, 0.8, -0.6], 34],
      [[own.x + (own.x > 0 ? -3.6 : 3.6), 1.75, own.z + 4.4], [own.x, 1.45, own.z], 30],
      [[hx * 0.86, 3.9, 5.2], [hx * 0.98, 2.4, -0.2], 48],
      [tb ? [-3.2, 2, -5.2] : [6, 3.4, 4], tb ? [-7, 1.1, -9.4] : [9, 3.6, 16], 44],
    ];
    const e = 1 - Math.exp(-dt * 4);
    P.forEach(([p, l, f], i) => {
      const s = this.sm[i];
      if (this.t < 0.2) {
        s.p.set(...p);
        s.l.set(...l);
      }
      s.p.lerp(V.set(...p), e);
      s.l.lerp(V.set(...l), e);
      const c = this.cams[i];
      c.position.copy(s.p);
      c.lookAt(s.l);
      c.fov = f;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
    });
    if (this.S.phase !== 'break' || this.t > 1) {
      this.time += dt;
      const w = this.story();
      if (w !== this.told) {
        this.told = w;
        this.turnT = this.t;
      }
      if (this.m.rep || w === this.on) this.score += dt;
      else if (w === 0 && this.on === 1) this.score += dt * 0.6;
      else this.score += dt * 0.15;
    }
    this.pgm.material.map = this.rt[this.on].texture;
    const stop = this.S.phase !== 'live';
    this.uR.say('REPLAY', this.hi > 0 ? 'TAPE READY' : '', this.hi > 0 ? '#0d4a2a' : '#0d1420');
    this.uG.say('GRAPHICS', stop && this.gT <= 0 ? 'READY' : '', stop && this.gT <= 0 ? '#0d4a2a' : '#0d1420');
    this.uT.say('COMMENTARY', stop && this.quiet <= 0 ? 'READY' : 'TALKING', stop && this.quiet <= 0 ? '#0d4a2a' : '#0d1420');
    this.aim = this.hi > 0 ? this.sR : stop && this.gT <= 0 ? this.sG : stop && this.quiet <= 0 ? this.sT : null;
    const go = this.story();
    this.task(
      this.hi > 0 ? 'Big play: get to the replay desk' : go !== this.on ? `Cut to ${go + 1}: ${this.names[go]}` : 'Good picture. Stay with it',
      stop ? 'Play is stopped: graphics and commentary' : 'Stay ahead of the ball',
    );
    const tl = [...this.lay.children];
    this.app.stage.tiles = tl.map((el, i) => {
      const r = el.getBoundingClientRect();
      el.classList.toggle('air', this.on === i && !this.m.rep);
      el.classList.toggle('want', go === i && this.on !== i);
      return { tex: this.rt[i].texture, x: r.x + 2, y: r.y + 2, w: r.width - 4, h: r.height - 4 };
    });
  }
  status() {
    return `Story score ${Math.round((100 * this.score) / Math.max(1, this.time))}%`;
  }
  close() {
    super.close();
    this.app.stage.feeds = [];
    this.app.stage.tiles = [];
    this.rt.forEach(r => r.dispose());
    this.lay.remove();
    this.m.cutTo = 1;
  }
  result() {
    const s = this.score / Math.max(1, this.time);
    return {
      grade: clamp(Math.round(s * 88 + this.good * 4 - this.bad * 3), 0, 100),
      lines: [
        ['Right feed on air', Math.round(s * 100) + '%'],
        ['Cuts', this.cuts],
        ['Replays & graphics', this.good],
      ],
    };
  }
}

// ================= JUMBOTRON OPERATOR ================================================
const DESK = {
  card: [3, '🪪 Player card'],
  roll: [1, '🎞️ Replay'],
  fan: [-1, '🕺 Fan cam'],
  loud: [-3, '📢 Noise'],
};
export class JumboLive extends Booth {
  setup() {
    this.title = 'Run the big screen';
    this.goal = 'The right thing on the board at the right moment.';
    this.target = 12;
    this.tape = true;
    this.desk(crew(4, 'jumbo', { top: 0x5a2f86, headset: 1 }));
    this.st = {};
    for (const [k, [x, n]] of Object.entries(DESK)) {
      const u = this.unit(x, 0.95, 0.46);
      this.st[k] = this.spot({
        ...this.post(x - 0.68),
        r: 0.85,
        u,
        k,
        n,
        label: () => (this.pan ? null : this.verb1(k)),
        tap: () => this.fire(k),
        hold: null,
      });
    }
    this.st.roll.hold = () => (this.cue1?.k === 'roll' ? { t: 1.1, green: 1, pose: 'desk', done: (p, ok) => this.roll(ok) } : null);
    this.app.finder();
    this.help1 = new Quiet(this, true);
    this.bv = 0;
    this.wait = 2;
    this.fans = [];
    // A graphics artist warms up the next card at the far end.
    this.mate({ seed: 3, top: 0x5a2f86 }, this.seat(1.4, 0.05));
  }
  verb1(k) {
    if (k === 'loud' && this.cue1?.k === 'loud') return 'Tap on the beat';
    if (k === 'roll' && this.cue1?.k === 'roll') return 'Hold to cue the tape';
    return { card: 'Show player card', roll: 'Roll replay', fan: 'Go to fan cam', loud: 'Get loud' }[k];
  }
  call(k, text, o = {}) {
    if (this.pan) return;
    // A bigger moment pushes a routine one off the list without a penalty.
    if (this.cue1 && !(k === 'roll' && this.cue1.k !== 'fan')) return;
    this.cue1 = { k, text, t: 1, n: 0, ...o };
  }
  event(e) {
    const H = this.m.homeT;
    if (e.k === 'score' && e.kind !== 'ft') {
      const p = this.sim.info(this.S.pl[e.p]);
      if (e.kind === 'dunk' || e.pts === 3) this.call('roll', e.kind === 'dunk' ? 'What a dunk! Roll it again' : 'From deep! Show it again');
      else if (e.team === H) this.call('card', `${p.name} scores. Put up the card`, { p: e.p });
    }
    if (e.k === 'block' || e.k === 'ankle') this.call('roll', e.k === 'block' ? 'Huge block! Roll the tape' : 'Broken ankles! Show it again');
    if (e.k === 'timeout' || (e.k === 'period' && !e.half)) this.call('fan', 'Break in play. Find a dancer');
  }
  put(big, line, s = 4) {
    this.m.boardLock = 1;
    this.m.arena.board({ big, line });
    this.show = s;
  }
  fire(k) {
    this.act('desk', 0.5);
    this.au.click();
    const c = this.cue1;
    if (!c) return this.miss('Nothing to show yet');
    if (c.k !== k) return this.miss('Wrong screen for this moment');
    if (k === 'card') {
      const p = this.sim.info(this.S.pl[c.p]);
      this.put(`#${p.number} ${p.name.split(' ').pop().toUpperCase()}`, `${this.sim.st(this.S.pl[c.p]).pts} POINTS TONIGHT`);
      this.m.arena.cheer(0.8, 2);
      this.win('Card is up');
    }
    if (k === 'loud') {
      const b = (this.t * 2) % 1,
        on = Math.min(b, 1 - b) < 0.24;
      this.au.tone(on ? 520 : 200, 0.08, { v: 0.14 });
      if (!on) {
        c.off = 1;
        return this.ui.toast('Off the beat');
      }
      c.n++;
      this.put(c.def ? 'DE-FENSE' : 'GET LOUD', '█'.repeat(c.n * 3) + '░'.repeat(12 - c.n * 3), 3);
      this.m.arena.cheer(0.55 + c.n * 0.14, 1.6);
      if (c.n >= 4) {
        this.sim.shift(this.m.homeT, c.off ? 0.02 : 0.035);
        if (!c.off) this.pts += 10;
        this.win(c.off ? 'The roof is coming off' : 'Four for four. The floor is shaking');
      }
    }
    if (k === 'fan') this.pick();
  }
  roll(ok) {
    if (!ok) return this.miss('Cued to the wrong frame');
    this.put('REPLAY', 'HOOP CITY VISION', 4);
    this.win('Replay on the board');
    this.m.replay(3.6);
  }
  // Fan cam: pan along the front row until the dancer fills the frame.
  pick() {
    // A different game every time, never the same one twice running.
    const K = [
      { a: ['dance1', 'dance2', 'dance3'], n: 'DANCE CAM', w: 'DANCER', t: 'dancing' },
      { a: ['flex'], n: 'FLEX CAM', w: 'MUSCLES', t: 'flexing' },
      { a: ['wave'], n: 'LOOK-ALIKE CAM', w: 'LOOK-ALIKE', t: 'waving like a star' },
      { a: ['handsup'], n: 'LOUDEST FAN', w: 'LOUD ONE', t: 'on their feet screaming' },
    ];
    this.camNo = ((this.camNo ?? Math.floor(Math.random() * 4)) + 1) % 4;
    this.pan = { a: 0, v: 0, ok: 0, K: K[this.camNo], at: this.t };
    this.ui.toast(this.pan.K.n);
    this.frozen = true;
    const X = [-9, -5.4, 5.4, 9],
      w = pickOne([0, 1, 2, 3]);
    this.fans = X.map((x, i) => {
      const a = this.person(60 + Math.floor(Math.random() * 30), x, 9.5, Math.PI, i === w ? { top: this.m.arena.color } : {});
      a.play(i === w ? pickOne(this.pan.K.a) : 'fold', {}, true);
      return a;
    });
    this.pan.x = X[w];
    this.pan.a = -X[w] * 0.4;
    // The board itself shows the camera picture.
    const f = this.app.stage.feeds[0],
      A = this.m.arena;
    f.before = () => (A.scr.map = A.jt);
    f.after = () => (A.scr.map = this.app.tvRt.texture);
  }
  unpan() {
    if (!this.pan) return;
    this.pan = null;
    this.frozen = false;
    this.fans.forEach(a => this.part(a));
    const f = this.app.stage.feeds[0];
    if (f) f.before = f.after = null;
    this.m.arena.scr.map = this.m.arena.jt;
  }
  win(t) {
    this.hit(t, 12 + Math.round((this.cue1?.t || 0) * 8));
    this.cue1 = null;
    this.wait = 1.2;
  }
  controls() {
    if (this.pan) return { stick: true, slots: { shoot: 'Go live' } };
    return super.controls();
  }
  down(s) {
    if (this.m.rep) return this.m.endReplay();
    if (this.pan) {
      if (s !== 'shoot') return;
      if (this.pan.good) {
        this.m.arena.cheer(1, 3);
        this.au.roar(0.8);
        const quick = this.t - this.pan.at < 3.5;
        if (quick) this.pts += 8;
        this.win(quick ? 'Found them in a flash' : 'Star of the night');
        const p = this.pan;
        p.live = 1.8;
      } else this.ui.toast(`Find the one who is ${this.pan.K.t}`);
      return;
    }
    super.down(s);
  }
  tick(dt) {
    const c = this.cue1,
      S = this.S,
      cam = this.app.finderCam;
    if (this.show > 0 && (this.show -= dt) <= 0) this.m.boardLock = 0;
    if (this.pan) {
      const p = this.pan;
      p.a = clamp(p.a - this.app.input.move.x * dt * 8, -11, 11);
      cam.position.set(0, 2.1, 2.2);
      cam.lookAt(p.a, 1.25, 9.5);
      cam.fov = 15;
      cam.updateProjectionMatrix();
      p.good = Math.abs(p.a - p.x) < 0.75;
      this.app.finderNote(p.live ? 'ON AIR' : p.good ? p.K.w : 'PAN', p.good, !!p.live);
      if (p.live && (p.live -= dt) < 0.05) return this.unpan();
      this.task(p.live ? 'You are on the big screen' : `Pan to the fan who is ${p.K.t}`, p.good ? 'Go live' : 'Move left or right');
    } else {
      cam.position.set(0, 11.4, -15);
      cam.lookAt(0, 12.3, 0);
      cam.fov = 21;
      cam.updateProjectionMatrix();
      this.app.finderNote('ON THE BOARD', true, false);
    }
    if (!c) {
      // Quiet spells: ask the building for noise, on defense most of all.
      if ((this.wait -= dt) < 0 && S.phase === 'live' && !this.pan) {
        const def = S.poss !== this.m.homeT;
        if (def || S.score[this.m.homeT] < S.score[1 - this.m.homeT] - 4)
          this.call('loud', def ? 'They have the ball. Get the crowd up' : 'We need a lift. Get loud', { def });
        this.wait = 7;
      }
    } else if (!this.pan) {
      c.t -= (dt / 12) * this.rush;
      if (c.t < 0) {
        this.miss('The moment passed');
        this.cue1 = null;
        this.wait = 1;
      }
    }
    const say = { card: 'PLAYER CARD', roll: 'REPLAY', fan: 'FAN CAM', loud: 'NOISE' };
    for (const [k, s] of Object.entries(this.st))
      s.u.say(say[k], c?.k === k && c.t < this.help ? 'READY' : '', c?.k === k && c.t < this.help ? '#0d4a2a' : '#0d1420');
    this.aim = c && !this.pan && c.t < this.help ? this.st[c.k] : null;
    this.help1.tick(dt, !c && !this.pan && !this.m.rep);
    if (!this.pan)
      this.task(
        c ? c.text : 'Watch the game for the next moment',
        c?.k === 'loud' && this.at?.k === 'loud' ? '●'.repeat(1 + (Math.floor(this.t * 2) % 4)) : c ? `${Math.ceil(c.t * 12)}s` : '',
      );
    if (c?.k === 'loud' && this.at?.k === 'loud') {
      const b = Math.floor(this.t * 2);
      if (b !== this.lb) this.au.tone(b % 4 ? 90 : 130, 0.05, { v: 0.2 });
      this.lb = b;
    }
  }
  // How soon the right desk lights up, by difficulty.
  get help() {
    return [2, 0.8, 0.45][this.app.opt.level];
  }
  close() {
    this.unpan();
    super.close();
    this.m.boardLock = 0;
    this.app.finderOff();
  }
  status() {
    return `${this.good} on the board`;
  }
}

// ================= REPLAY OPERATOR ===================================================
const KEY = {
  dunk: ['the slam', 1],
  three: ['the ball dropping in', 1],
  block: ['the block', 1],
  steal: ['the steal', 0.7],
  ankle: ['the crossover', 0.8],
  foul: ['the contact', 0.6],
};
export class TapeLive extends Booth {
  setup() {
    this.title = 'Cut the tape';
    this.goal = 'Mark big plays as they happen, then find the exact frame.';
    this.target = 10;
    this.tape = true;
    this.desk(crew(8, 'tape', { top: 0x20303c, headset: 1 }));
    this.uM = this.unit(0.9, 1, 0.5);
    this.uP = this.unit(-2.7, 1, 0.5);
    this.uR = this.unit(3, 1, 0.5);
    this.ev = [];
    this.err = [];
    this.sM = this.spot({ ...this.post(0), r: 1.1, label: () => (this.clip ? null : 'Mark the play'), tap: () => this.mark1() });
    const cut = (x, ref) =>
      this.spot({
        ...this.post(x),
        r: 1,
        first: 0.3,
        label: () => (this.clip && !!this.clip.ref === ref ? (this.S.phase === 'live' ? 'Wait for the whistle' : 'Cut the replay') : null),
        tap: () => (this.S.phase === 'live' ? this.ui.toast('Live play. Wait for a stop') : this.open1()),
      });
    this.sP = cut(-1.9, false);
    this.sR = cut(2.2, true);
    this.mate({ seed: 2, top: 0x20303c, headset: 1 }, this.seat(-0.95, 0.05));
    this.fill = h('i');
    this.knob = h('b');
    this.time = h('span');
    this.bar = h('div.scrub', { style: 'display:none' }, h('u', {}, this.fill, this.knob), this.time);
    this.ui.hud.append(this.bar);
  }
  event(e) {
    const k = e.k === 'score' ? (e.kind === 'dunk' ? 'dunk' : e.pts === 3 ? 'three' : null) : KEY[e.k] ? e.k : null;
    if (k) this.ev.push({ k, t: e.t, p: e.p, big: KEY[k][1] > 0.75 });
  }
  mark1() {
    this.act('desk', 0.4);
    this.au.click();
    const t = this.S.t,
      e = [...this.ev].reverse().find(e => !e.used && t - e.t < 2.4);
    if (!e) return this.miss('Nothing worth keeping there');
    e.used = 1;
    this.uM.say('MARKED', this.name(e.p));
    this.hit(`Marked ${KEY[e.k][0]}`, 8 + Math.round((1 - (t - e.t) / 2.4) * 8));
    this.pend = { e, at: this.t + 0.7 };
  }
  open1() {
    const c = this.clip;
    if (this.m.rep) return;
    const b = c.f[clamp(Math.round(c.key), 0, c.f.length - 1)].b;
    // One angle from the side, which the operator swings round by hand.
    this.m.rep = {
      f: c.f,
      i: 4,
      manual: 1,
      key: c.key,
      d: Math.sign(b.x) || 1,
      s: b.z > 0 ? 1 : -1,
      a: 'side',
      z: 'side',
      fx: 1,
      ang: 0.4,
      done: null,
    };
    this.m.held = null;
    this.m.cutTo = 1;
    this.cut = { left: 1, a: 0 };
    this.bar.style.display = '';
    this.m.boardLock = 1;
    this.m.arena.board({ big: c.ref ? 'UNDER REVIEW' : 'REPLAY', line: 'HOOP CITY VISION' });
  }
  freeze() {
    const c = this.clip,
      off = Math.abs(this.m.rep.i - c.key) / 32;
    this.err.push(off);
    // Looking at it from both sides first is what the officials pay you for.
    if (off < 0.3 && this.cut.a > 0) {
      this.pts += 6;
      this.ui.big('Both angles', 'No doubt about it', 900);
    }
    if (off < 0.13) this.hit(off < 0.05 ? 'Perfect frame' : 'Got it', 20);
    else if (off < 0.3) this.hit(`${off.toFixed(2)}s off, close enough`, 9);
    else this.miss(`${off.toFixed(2)}s away from ${KEY[c.k][0]}`);
    this.shut();
    // Then the building sees it, slowed down.
    this.m.rep.manual = 0;
    this.m.rep.i = Math.max(0, c.key - 26);
    this.m.rep.f = c.f.slice(0, Math.min(c.f.length, c.key + 24));
    if (off < 0.3) this.m.arena.cheer(0.9, 2.5);
    this.after(3.4, () => (this.m.boardLock = 0));
  }
  shut() {
    this.cut = null;
    this.clip = null;
    this.bar.style.display = 'none';
  }
  controls() {
    if (this.cut) return { stick: true, slots: { shoot: 'Freeze it here', pass: 'Other angle' } };
    if (this.m.rep) return { slots: { shoot: 'Skip replay' } };
    return super.controls();
  }
  down(s) {
    if (this.cut) {
      if (s === 'shoot') this.freeze();
      if (s === 'pass') {
        this.m.rep.ang += 1.5;
        this.cut.a++;
        this.m.cutTo = 1;
        this.au.click();
      }
      return;
    }
    if (this.m.rep) return this.m.endReplay();
    super.down(s);
  }
  tick(dt) {
    const S = this.S;
    this.frozen = !!this.cut;
    if (this.pend && this.t > this.pend.at && !this.m.rep) {
      const e = this.pend.e,
        f = this.m.rec.slice(-105);
      this.pend = null;
      const key = f.findIndex(x => x.t >= e.t);
      if (key > 3 && !this.clip) this.clip = { f, key, k: e.k, ref: e.k === 'foul', t: 1 };
    }
    const old = this.ev.find(e => !e.used && S.t - e.t > 2.6);
    if (old) {
      old.used = 1;
      if (old.big && !this.clip) this.miss(`Missed ${KEY[old.k][0]}`);
    }
    if (this.ev.length > 20) this.ev.splice(0, 10);
    const c = this.clip;
    if (this.cut) {
      const r = this.m.rep;
      if (!r) return this.shut();
      const mv = this.app.input.move.x;
      if (Math.abs(mv) > 0.12) {
        r.i = clamp(r.i + mv * dt * 30, 0, r.f.length - 3);
        if (Math.floor(r.i / 3) !== this.ck) this.au.tone(1400, 0.015, { v: 0.03 });
        this.ck = Math.floor(r.i / 3);
      }
      this.cut.left -= (dt / 14) * this.rush;
      const u = r.i / (r.f.length - 3);
      this.fill.style.width = this.knob.style.left = u * 100 + '%';
      this.time.textContent = `frame ${Math.round(r.i)} · ${Math.ceil(this.cut.left * 14)}s left`;
      if (this.cut.left < 0) this.freeze();
    } else if (c && S.phase !== 'live' && !this.m.rep) {
      c.t -= (dt / 16) * this.rush;
      if (c.t < 0) {
        this.miss('They moved on without the replay');
        this.clip = null;
      }
    }
    this.uP.say('PLAYOUT', c && !c.ref ? 'TAPE READY' : 'EMPTY', c && !c.ref ? '#0d4a2a' : '#0d1420');
    this.uR.say('OFFICIALS', c?.ref ? 'REVIEW WAITING' : 'EMPTY', c?.ref ? '#5a4310' : '#0d1420');
    if (!this.pend) this.uM.say('● REC', c ? 'TAPE LOADED' : 'WATCHING', '#2a1014');
    this.aim = this.cut ? null : c ? (c.ref ? this.sR : this.sP) : Math.abs(this.x) > 1 ? this.sM : null;
    this.task(
      this.cut
        ? `Find ${KEY[c.k][0]}`
        : c
          ? c.ref
            ? 'The officials want a look. Go to their screen'
            : 'Take it to the playout desk'
          : 'Watch the game. Mark any big play the moment it happens',
      this.cut ? 'Left and right move the tape' : c ? (S.phase === 'live' ? 'Cut it at the next stop' : '') : 'Dunks, threes, blocks, steals, fouls',
    );
  }
  hands1(x) {
    if (this.cut && this.m.rep) this.m.rep.i = clamp(this.m.rep.i + x, 0, this.m.rep.f.length - 3);
  }
  roam(a, o) {
    super.roam(a, o);
    // Dragging anywhere scrubs the tape while a cut is open.
    const H = this.hands,
      dn = H.down,
      mv = H.move;
    let x0 = null;
    H.down = (x, y) => {
      x0 = x;
      return this.cut ? true : dn(x, y);
    };
    H.move = (x, y) => {
      if (!this.cut) return mv(x, y);
      if (x0 != null) this.hands1(((x - x0) / Math.min(innerWidth, 1000)) * 110);
      x0 = x;
    };
    const up = H.up;
    H.up = () => {
      x0 = null;
      up();
    };
  }
  close() {
    this.bar.remove();
    super.close();
    if (this.m.rep) this.m.endReplay();
    this.m.boardLock = 0;
  }
  status() {
    return `Replays cut: ${this.err.length}`;
  }
  result() {
    const e = this.err;
    return {
      grade: this.grade(),
      lines: [
        ['Good marks and cuts', this.good],
        ['Missed', this.bad],
        ['Replays cut', e.length],
        ['Average miss', e.length ? (e.reduce((a, x) => a + x, 0) / e.length).toFixed(2) + 's' : '–'],
      ],
    };
  }
}
