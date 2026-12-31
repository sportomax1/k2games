// The team meeting room: film study on the big screen, a look at the tape at halftime, and
// the team picture after the game. These are the shifts of the "Whole team" role.
import * as T from 'three';
import { h } from './ui.js';
import { M, rbox, add, sign, glow, cyl, room, Venue } from './venues.js';
import { Actor, boss } from './people.js';
import { mascot } from './mascots.js';
import { Station, panel, label } from './station.js';
import { css, FONT } from './arena.js';
import { teams, logo, nick, city, abbr } from './data.js';
import { shade } from './human.js';
import { userLook, shuffle, pickOne } from './shift.js';
import { snap } from './photo.js';
import { Mini } from './mini.js';
import { clamp, lerp } from './anim.js';

const SCREEN = { w: 5, h: 2.7, y: 2.15, z: -4.7 };
// ---- the room --------------------------------------------------------------------------
export const MEETING_BLOCKS = [
  [-1.75, -0.55, 2.7, 0.8],
  [1.75, -0.55, 2.7, 0.8],
  [-1.75, 1.15, 2.7, 0.8],
  [1.75, 1.15, 2.7, 0.8],
  [3.9, -2.9, 1.1, 0.7],
];
const SEATS = [-0.55, 1.15].flatMap(z => [-2.6, -1.75, -0.9, 0.9, 1.75, 2.6].map(x => [x, z]));
export class Meeting extends Venue {
  constructor(app, club, color) {
    super(club);
    const g = this.group;
    room(g, 12, 10, 3.9, M(shade(color, 0.32), 0.98), M(0x262c36, 0.9), 0);
    add(g, rbox(12, 0.34, 0.05, 0.02), M(color, 0.6), 0, 3.7, -4.95);
    this.screen = panel(SCREEN.w, SCREEN.h, 200);
    this.screen.m.position.set(0, SCREEN.y, SCREEN.z);
    g.add(this.screen.m);
    add(g, rbox(SCREEN.w + 0.16, SCREEN.h + 0.16, 0.08, 0.03), M(0x0d1014, 0.4, 0.4), 0, SCREEN.y, SCREEN.z - 0.06);
    for (const s of [-1, 1]) {
      const b = sign([logo(teams[club][0]), nick(club).toUpperCase()], 1.5, 1.5, css(shade(color, 0.8)));
      b.position.set(s * 4.2, 2.35, -4.94);
      g.add(b);
      add(g, rbox(0.06, 0.04, 8, 0.01), glow(0xffe9c8, 2.2), s * 3.4, 3.84, 0);
    }
    const motto = sign(['ONE CITY. ONE TEAM.'], 4.6, 0.32, css(shade(color, 0.55)), '#ffffff');
    motto.position.set(0, 0.45, -4.93);
    g.add(motto);
    // Padded chairs with the club color on the back, two rows.
    for (const [x, z] of SEATS) {
      add(g, rbox(0.62, 0.14, 0.58, 0.05), M(0x15191f, 0.6), x, 0.42, z);
      add(g, rbox(0.62, 0.66, 0.12, 0.05), M(0x15191f, 0.6), x, 0.78, z + 0.32);
      add(g, rbox(0.5, 0.3, 0.02, 0.01), M(color, 0.6), x, 0.86, z + 0.39);
      add(g, cyl(0.05, 0.16, 0.34, 18), M(0x8b929c, 0.3, 0.8), x, 0.18, z);
      for (const s of [-1, 1]) add(g, rbox(0.07, 0.05, 0.42, 0.02), M(0x20252d, 0.5), x + s * 0.34, 0.62, z);
    }
    // The coach's lectern, with a laptop.
    add(g, rbox(0.9, 1.05, 0.5, 0.03), M(0x7a5a3c, 0.5), 3.9, 0.53, -2.9);
    add(g, rbox(0.42, 0.02, 0.3, 0.01), M(0xb8c0cb, 0.3, 0.7), 3.9, 1.07, -2.9);
    add(g, rbox(0.42, 0.28, 0.015, 0.01), glow(0x9fc8ff, 1.2), 3.9, 1.22, -2.74, 0.2);
    this.coach = this.actor(new Actor(boss(0, 0x1d2533, club)));
    this.coach.at(3.25, -3.1, 0.5);
    this.coach.play('talk');
    this.mates = [1, 4, 6, 10].map((s, i) => {
      const a = this.actor(new Actor(userLook(app, i + 1, club)));
      a.at(...SEATS[s], Math.PI);
      a.a.seated = true;
      a.a.seat = 0.5;
      a.play('sit');
      return a;
    });
    this.film = new Film(this.screen, color);
    this.film.idle();
    this.cam = { p: [0, 2.5, 3.1], l: [0, 1.75, -4.6], f: 43 };
    this.portK = 1.95;
  }
  // Left alone, the screen keeps running plays.
  tick(dt) {
    if (this.busy) return;
    this.film.play(dt);
    if (this.film.t > this.film.len + 2) this.film.idle();
  }
}

// ---- the tape --------------------------------------------------------------------------
// Half a court, hoop at the top. x: -1 to 1 across, y: 0 to 1 from the baseline out.
const HOOP = [0, 0.09];
const SETS = [
  // Five starting spots, then where each player ends up.
  [
    [
      [0, 0.8],
      [0.12, 0.56],
    ],
    [
      [-0.72, 0.58],
      [-0.86, 0.3],
    ],
    [
      [0.72, 0.58],
      [0.86, 0.22],
    ],
    [
      [-0.3, 0.28],
      [0.32, 0.2],
    ],
    [
      [0.28, 0.48],
      [-0.3, 0.66],
    ],
  ],
  [
    [
      [-0.3, 0.78],
      [-0.52, 0.48],
    ],
    [
      [0.42, 0.76],
      [0.16, 0.72],
    ],
    [
      [0.9, 0.16],
      [0.82, 0.48],
    ],
    [
      [-0.9, 0.16],
      [-0.9, 0.14],
    ],
    [
      [0.1, 0.4],
      [0.22, 0.18],
    ],
  ],
  [
    [
      [0.3, 0.8],
      [0.5, 0.52],
    ],
    [
      [-0.5, 0.7],
      [-0.1, 0.74],
    ],
    [
      [-0.9, 0.2],
      [-0.72, 0.56],
    ],
    [
      [0.9, 0.18],
      [0.92, 0.2],
    ],
    [
      [0.05, 0.34],
      [-0.3, 0.2],
    ],
  ],
];
const ASK = {
  open: ['Who is open?', 'Pick the player with the most room', 'o'],
  lost: ['Who lost their man?', 'Pick the defender who fell asleep', 'd'],
  ball: ['Who has the ball?', 'You saw every pass. Pick the player', 'o'],
};
export class Film {
  constructor(p, color) {
    Object.assign(this, { p, color, dark: css(shade(color, 0.42)), hot: css(color) });
    this.last = -1;
  }
  px(x, y) {
    const { c } = this.p,
      s = c.height * 0.9;
    return [c.width / 2 + x * s * 0.62, c.height * 0.05 + y * s];
  }
  idle() {
    this.load('open', 1, null);
    this.quiet = 1;
  }
  // kind: what will be asked. k: how fast it runs.
  load(kind, k, who, head = '') {
    const flip = Math.random() < 0.5 ? -1 : 1,
      S = SETS[Math.floor(Math.random() * SETS.length)],
      ord = shuffle([1, 2, 3, 4]),
      n = kind === 'ball' ? 4 : 2;
    Object.assign(this, { kind, k, who, head, t: 0, mark: null, quiet: 0, ask: 0, len: 3.1 / k });
    this.o = S.map(([a, b]) => ({ a: [a[0] * flip, a[1]], b: [b[0] * flip, b[1]], p: [0, 0] }));
    this.want = ord[0];
    // The ball goes round; it never ends with the open player, or that would be no question.
    this.pass = kind === 'ball' ? [0, ...ord.slice(1, 4), pickOne([0, ord[0]])].slice(0, n + 1) : [0, ord[1]];
    if (kind === 'ball') this.want = this.pass.at(-1);
    this.d = this.o.map(() => ({ p: [0, 0] }));
    this.play(0);
  }
  get done() {
    return this.t >= this.len;
  }
  owner(u) {
    const n = this.pass.length - 1,
      q = clamp(u * 1.08) * (n + 1),
      i = Math.min(n, Math.floor(q)),
      f = i < n ? clamp((q - i - 0.72) / 0.28) : 0;
    return [this.pass[i], this.pass[Math.min(n, i + 1)], f];
  }
  play(dt) {
    this.t += dt;
    const u = clamp(this.t / this.len),
      e = u * u * (3 - 2 * u);
    this.o.forEach((o, i) => {
      o.p[0] = lerp(o.a[0], o.b[0], e) + Math.sin(u * 5 + i * 2) * 0.03;
      o.p[1] = lerp(o.a[1], o.b[1], e) + Math.cos(u * 4 + i) * 0.02;
    });
    const [a, b, f] = this.owner(u),
      A = this.o[a].p,
      B = this.o[b].p;
    this.ball = [lerp(A[0], B[0], f) + 0.045, lerp(A[1], B[1], f) + 0.02];
    this.d.forEach((d, i) => {
      const m = this.o[i].p;
      let x = lerp(m[0], HOOP[0], 0.2),
        y = lerp(m[1], HOOP[1], 0.2);
      // One defender drifts to the ball and forgets the player behind them.
      if (this.kind !== 'ball' && i === this.want) {
        const w = clamp((u - 0.35) / 0.5);
        x = lerp(x, lerp(this.ball[0], HOOP[0], 0.45), w * 0.8);
        y = lerp(y, lerp(this.ball[1], HOOP[1], 0.45), w * 0.8);
      }
      d.p = [x, y];
    });
    if (Math.abs(this.t - this.last) > 0.03 || !dt || this.done) this.draw();
  }
  draw() {
    this.last = this.t;
    const { c, x, t } = this.p,
      W = c.width,
      H = c.height,
      s = H * 0.9,
      P = q => this.px(...q);
    x.fillStyle = '#10151c';
    x.fillRect(0, 0, W, H);
    const [l, top] = this.px(-1, 0),
      [r, bot] = this.px(1, 1);
    x.fillStyle = '#c99a5b';
    x.fillRect(l, top, r - l, bot - top);
    x.fillStyle = this.dark;
    x.fillRect(...this.px(-0.32, 0), 0.64 * s * 0.62, s * 0.4);
    x.strokeStyle = 'rgba(255,255,255,.85)';
    x.lineWidth = 4;
    x.strokeRect(l, top, r - l, bot - top);
    x.strokeRect(...this.px(-0.32, 0), 0.64 * s * 0.62, s * 0.4);
    const [hx, hy] = P(HOOP);
    x.beginPath();
    x.arc(hx, hy, s * 0.53, 0.12, Math.PI - 0.12);
    x.stroke();
    x.beginPath();
    x.arc(hx, hy + s * 0.31, s * 0.11, 0, 7);
    x.stroke();
    x.strokeStyle = '#ff6a1f';
    x.beginPath();
    x.arc(hx, hy, 11, 0, 7);
    x.stroke();
    const R = H * 0.046;
    this.d.forEach((d, i) => {
      const [a, b] = P(d.p);
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(a - R * 0.7, b - R * 0.7);
      x.lineTo(a + R * 0.7, b + R * 0.7);
      x.moveTo(a + R * 0.7, b - R * 0.7);
      x.lineTo(a - R * 0.7, b + R * 0.7);
      for (const [w, c1] of [
        [15, '#0c1016'],
        [8, this.mark?.d === i ? (this.mark.ok ? '#27d17c' : '#ff4a3d') : '#ffffff'],
      ]) {
        x.lineWidth = w;
        x.strokeStyle = c1;
        x.stroke();
      }
    });
    this.o.forEach((o, i) => {
      const [a, b] = P(o.p);
      x.beginPath();
      x.arc(a, b, R, 0, 7);
      x.fillStyle = this.hot;
      x.fill();
      x.lineWidth = this.mark?.o === i ? 9 : 4;
      x.strokeStyle = this.mark?.o === i ? (this.mark.ok ? '#27d17c' : '#ff4a3d') : '#ffffff';
      x.stroke();
      label(x, String(this.who?.[i]?.number ?? i + 1), a, b + 2, R * 1.25);
    });
    if (this.mark?.ring) {
      const [a, b] = P(this.mark.ring);
      x.strokeStyle = '#ffe14d';
      x.lineWidth = 6;
      x.setLineDash([14, 9]);
      x.beginPath();
      x.arc(a, b, R * 2.1, 0, 7);
      x.stroke();
      x.setLineDash([]);
    }
    if (!(this.kind === 'ball' && this.done && !this.mark)) {
      const [a, b] = P(this.ball);
      x.fillStyle = '#ff8a2a';
      x.beginPath();
      x.arc(a, b, R * 0.42, 0, 7);
      x.fill();
      x.lineWidth = 2;
      x.strokeStyle = '#4a2208';
      x.stroke();
    }
    // Side panels: the tape counter and what to look for.
    const pw = l - 20;
    label(x, this.done ? '❚❚' : '▶', 34, 34, 32, '#ff4a3d', 'left');
    label(x, 'GAME FILM', 88, 36, 30, '#ffffff', 'left', pw - 80);
    if (!this.quiet) {
      const [q, sub] = ASK[this.kind],
        words = q.toUpperCase().split(' '),
        cut = Math.ceil(words.length / 2);
      label(x, words.slice(0, cut).join(' '), 24, H * 0.36, 52, '#ffe14d', 'left', pw);
      label(x, words.slice(cut).join(' '), 24, H * 0.36 + 54, 52, '#ffe14d', 'left', pw);
      x.font = `600 25px ${FONT}`;
      const L = sub.split(' ').reduce((a, w) => ((a.at(-1) + ' ' + w).length > 17 ? a.push(w) : (a[a.length - 1] += ' ' + w), a), ['']);
      L.forEach((q1, i) => label(x, q1.trim(), 24, H * 0.6 + i * 32, 28, '#c5ccd6', 'left', pw));
      label(x, this.head, W - 24, 36, 32, '#ffffff', 'right', pw);
    }
    t.needsUpdate = true;
  }
  // Where a marker is on the screen, in the room.
  at(q, out) {
    const { c, m, w, h: hh } = this.p,
      [a, b] = this.px(...q);
    return m.localToWorld(out.set((a / c.width - 0.5) * w, (0.5 - b / c.height) * hh, 0.03));
  }
  answer(i) {
    const side = ASK[this.kind][2],
      ok = i === this.want;
    this.mark = { [side]: i, ok, ring: this[side][this.want].p };
    this.draw();
    return ok;
  }
}
const KINDS = ['open', 'ball', 'lost'];
// Ask about one clip after another. s: the shift, H: its hands, v: the room.
class Reel {
  constructor(s, H, film, total, on) {
    Object.assign(this, { s, H, film, total, on, n: 0, wait: 0.5, left: 0 });
  }
  next() {
    const roster = this.on.who;
    this.kind = KINDS[this.n % 3];
    this.film.load(this.kind, 1 + this.n * 0.07 * this.s.rush, roster, `${this.n + 1} OF ${this.total}`);
    this.asked = this.used = 0;
    this.s.task(ASK[this.kind][0], 'Watch the clip');
  }
  tick(dt) {
    if (this.wait > 0) {
      if ((this.wait -= dt) > 0) return;
      if (this.n >= this.total) return this.on.end();
      this.next();
    }
    if (!this.film.done) return this.film.play(dt);
    if (!this.asked) {
      this.asked = 1;
      this.film.play(0);
      this.left = this.used ? 0.55 : 1;
      this.s.task(ASK[this.kind][0], ASK[this.kind][1]);
      const side = ASK[this.kind][2];
      this.things = this.film[side].map((q, i) =>
        this.H.add({ at: () => this.film.at(q.p, new T.Vector3()), r: 34, call: true, tap: () => this.pick(i) }),
      );
    }
    this.left -= (dt / 7) * this.s.rush;
    if (this.left <= 0) this.pick(-1);
  }
  // One look back per clip, and it costs you some of the clock.
  rewind() {
    if (!this.asked || this.used || this.wait > 0) return;
    this.used = 1;
    this.things.forEach(t => this.H.remove(t));
    this.asked = 0;
    this.film.t = 0;
    this.film.last = -1;
    this.s.au.whoosh();
  }
  pick(i) {
    if (this.wait > 0) return;
    this.things.forEach(t => this.H.remove(t));
    const ok = this.film.answer(i);
    this.n++;
    this.wait = 1.25;
    this.on.read(ok, i < 0, this.left);
  }
}

// ---- before the game and at halftime ------------------------------------------------------
export class FilmRoom extends Station {
  // How the autopilot plays this one.
  pilot(P) {
    const R = this.reel;
    if (!this.hud1 && R.asked && R.film.done && R.left < 0.72 && !(R.wait > 0) && P.ready(0.5)) R.pick(R.film.want);
    return true;
  }
  get dur() {
    return 0;
  }
  // Nothing is being played while these jobs run, so the corner picture stays small.
  get noTv() {
    return 1;
  }
  setup() {
    const half = this.key === 'half',
      club = this.app.sel.mine;
    this.title = half ? 'Halftime film' : 'Film session';
    this.goal = half ? 'Find what went wrong in the first half.' : 'Study how they play before you play them.';
    this.keepShoot = false;
    this.speed = [];
    const v = new Meeting(this.app, club, this.m.kits[0].court);
    v.busy = 1;
    const H = this.open(v);
    this.target = half ? 5 : 7;
    this.reel = new Reel(this, H, v.film, this.target, {
      who: this.app.rosters[half ? club : this.app.sel.opp],
      read: (ok, late, left) => {
        if (ok) {
          this.speed.push(left);
          this.hit(pickOne(['Good eye', 'That is the read', 'Exactly', 'Coach nods']), 12);
          v.coach.play('point');
        } else {
          this.miss(late ? 'The tape moved on' : 'Look again: the yellow ring');
          v.coach.play('fold');
        }
        v.mates.forEach((a, i) => this.after(i * 0.12, () => a.play(ok ? 'clap' : 'sit')));
        this.after(1.4, () => this.hud1 || (v.coach.play('talk'), v.mates.forEach(a => a.play('sit'))));
      },
      end: () => this.huddle(),
    });
  }
  // Everybody up, hands in. The harder you call it, the more it carries onto the court.
  huddle() {
    if (this.qm || this.hud1) return;
    this.hud1 = 1;
    const v = this.v;
    this.keepShoot = true;
    this.hands.dead = 1;
    [...v.mates, v.coach].forEach((a, i) => {
      const u = (i / 5) * Math.PI * 1.1 - 0.15;
      a.a.seated = false;
      a.at(Math.cos(u) * 1.15, -2.55 - Math.sin(u) * 0.75);
      a.face(0, -2.2);
      a.root.rotation.y = a.yaw;
      a.play('clap');
    });
    v.cam = { p: [0, 2, 1.3], l: [0, 1.25, -2.7], f: 46 };
    this.task('Hands in', 'Tap as fast as you can');
    this.qm = new Mini(this, { k: 'mash', title: 'Break the huddle', label: 'Louder!', n: 16, t: 5 }, ok => {
      this.qm = null;
      this.loud = ok;
      [...v.mates, v.coach].forEach(a => a.play('handsup'));
      this.au.roar(ok ? 0.8 : 0.4);
      this.ui.big(`“${city(this.app.sel.mine)}!”`, ok ? 'They heard that upstairs' : 'A little flat', 1600);
      this.after(1.7, () => this.app.finishShift());
    });
  }
  act() {
    for (const a of this.v.mates) a.play('highfive');
  }
  controls() {
    const R = this.reel;
    return this.qm
      ? this.qm.controls()
      : {
          slots: {
            ...(this.app.input.dev === 'touch' ? {} : { shoot: 'Pick' }),
            ...(R?.asked && !R.used && !(R.wait > 0) && !this.hud1 ? { pass: 'Rewind' } : {}),
          },
        };
  }
  down(s) {
    if (s === 'pass' && !this.qm) return this.reel.rewind();
    this.qm?.down(s);
  }
  run(dt) {
    this.qm ? this.qm.tick(dt) : !this.hud1 && this.reel.tick(dt);
  }
  close() {
    if (this.qm && !this.qm.over) this.qm.close();
  }
  result() {
    // What the team learned carries into the next half.
    this.sim.shift(0, this.good * 0.014 + (this.loud ? 0.04 : 0));
    const q = this.speed.length ? this.speed.reduce((a, x) => a + x, 0) / this.speed.length : 0,
      n = this.good + this.bad;
    return {
      grade: n ? clamp(Math.round((78 * this.good) / this.target + 14 * q + (this.loud ? 8 : 2)), 0, 100) : 0,
      lines: [
        ['Good reads', `${this.good}/${this.target}`],
        ['Best streak', this.best],
        ['Time to spare', Math.round(q * 100) + '%'],
        ['Huddle', this.loud ? 'Loud' : 'Quiet'],
      ],
    };
  }
}

// One clip on the big screen, for anybody who walks in.
export class Clip {
  constructor(w, done) {
    w.vx = w.vz = 0;
    w.goal2 = null;
    Object.assign(this, { w, done, i: 0, left: 1 });
    this.v = w.v;
    this.v.busy = 1;
    const F = this.v.film;
    F.load(pickOne(KINDS), 1.05, w.app.rosters[w.app.sel.opp], '');
    this.side = ASK[F.kind][2];
    this.cam0 = this.v.cam;
    w.task(ASK[F.kind][0], 'Watch the clip');
  }
  controls() {
    const F = this.v.film;
    return {
      stick: false,
      slots: { pass: 'Leave it' },
      choices:
        F.done && !F.mark
          ? F[this.side].map((_, i) => ({
              icon: this.side === 'o' ? '#' + F.who[i].number : '✕ ' + F.who[i].number,
              label: this.side === 'o' ? '' : 'Defender',
            }))
          : [],
    };
  }
  choice(i) {
    const F = this.v.film;
    if (!F.done || F.mark) return;
    this.ok = F.answer(i);
    this.ok ? this.w.au.ok() : this.w.au.bad();
    this.w.ui.toast(this.ok ? 'Good eye' : 'Look at the yellow ring', this.ok ? 'good' : 'bad');
    this.end1 = 1.6;
  }
  down(s) {
    if (s === 'pass') this.w.play1(null);
  }
  tick(dt) {
    const F = this.v.film;
    if (this.end1 != null) {
      if ((this.end1 -= dt) < 0) {
        this.w.play1(null);
        this.done?.(this.ok);
      }
      return;
    }
    if (!F.done) return F.play(dt);
    if (!this.told) {
      this.told = 1;
      F.play(0);
      this.w.task(ASK[F.kind][0], ASK[F.kind][1]);
    }
  }
  camera(dt) {
    this.v.cam = { p: [0, 2.2, -0.4], l: [0, 2.05, -4.6], f: 46 };
    this.w.venueCam(dt);
  }
  end() {
    this.v.busy = 0;
    this.v.cam = this.cam0;
    this.w.cs = null;
    this.v.film.idle();
  }
}

// ---- after the game: the team picture -------------------------------------------------------
class Studio extends Venue {
  constructor(club, color, accent) {
    super(club);
    const g = this.group;
    room(g, 13, 10, 4.6, M(0x3a3f48, 0.6), M(0x20252d, 0.95), -0.5);
    const p = panel(7.4, 3.9, 120),
      { x, c } = p,
      q = x.createLinearGradient(0, 0, c.width, c.height);
    q.addColorStop(0, css(color));
    q.addColorStop(1, css(shade(color, 0.35)));
    x.fillStyle = q;
    x.fillRect(0, 0, c.width, c.height);
    x.globalAlpha = 0.28;
    label(x, nick(club).toUpperCase(), c.width / 2, c.height * 0.32, 300, css(accent), 'center', c.width * 0.94);
    x.globalAlpha = 1;
    p.m.position.set(0, 2.05, -3.4);
    g.add(p.m);
    const floor = add(g, new T.PlaneGeometry(7.4, 4.2), M(shade(color, 0.5), 0.8), 0, 0.012, -1.4, -Math.PI / 2);
    floor.castShadow = false;
    for (const s of [-1, 1]) {
      add(g, cyl(0.025, 0.025, 2.9, 12), M(0x14171c, 0.5), s * 4.1, 1.45, 0.4);
      add(g, rbox(1, 0.8, 0.14, 0.04), glow(0xfff5e6, 3.2), s * 4.1, 2.9, 0.4, 0.25, -s * 0.75);
      add(g, rbox(1.12, 0.92, 0.1, 0.04), M(0x14171c, 0.6), s * 4.16, 2.92, 0.34, 0.25, -s * 0.75);
    }
    this.cam = { p: [0, 1.6, 4.3], l: [0, 1.25, -1.6], f: 42 };
    this.portK = 1.9;
  }
}
const GOOFY = [
  ['phone', '📱'],
  ['dance2', '🕺'],
  ['yell', '🗣️'],
  ['wave', '👋'],
  ['drink', '🥤'],
  ['toetouch', '👟'],
];
const POSES = ['fold', 'hips', 'fold', 'flex', 'fold', 'hips', 'handsup'];
export class TeamPhoto extends Station {
  // How the autopilot plays this one.
  pilot(P) {
    const p = this.cast.find(q => !q.ok);
    if (this.fin || this.cool > 0) return true;
    if (this.ready > 6 || (this.ready > 5 && this.cast.some(q => q.ok && q.t < 0.5))) P.ready(0.25) && this.down('pass');
    else if (p && P.ready(0.4)) this.fix(p);
    return true;
  }
  get dur() {
    return Math.min(75, this.app.opt.shift);
  }
  get noTv() {
    return 1;
  }
  setup() {
    const club = this.app.sel.mine,
      K = this.m.kits[0];
    this.title = 'Team photo';
    this.goal = 'Get everybody to pose at the same time, then take the picture.';
    this.keepShoot = false;
    this.target = 5;
    this.shots = [];
    const v = new Studio(club, K.court, K.accent || K.alt),
      H = this.open(v);
    const who = [
      ...[0, 1, 2, 3, 4].map(i => new Actor(userLook(this.app, i))),
      new Actor(boss(0, 0x1d2533, club)),
      mascot(K.court, K.accent || K.alt, { ...K, team: abbr(club) }, club),
    ];
    const at = [
      [0, -2.2],
      [-1.2, -2.2],
      [1.2, -2.2],
      [-2.3, -2.1],
      [2.3, -2.1],
      [-0.62, -1.25],
      [0.62, -1.25],
    ];
    this.cast = who.map((a, i) => {
      v.actor(a);
      a.at(at[i][0], at[i][1], -at[i][0] * 0.1);
      const p = { a, i, ok: false, t: 0, icon: '' };
      p.tag = this.tag(h('b', {}, ''));
      p.thing = H.add({ obj: a.h.b.chest, r: 44, call: true, tap: () => this.fix(p) });
      this.off(p);
      return p;
    });
    this.strip = h('div.shots');
    this.ui.hud.append(this.strip);
    this.flash1 = h('div.flash');
    this.ui.root.append(this.flash1);
    this.pins();
    this.task('Tap whoever is not posing', 'Then take the picture');
  }
  off(p) {
    const g = pickOne(GOOFY);
    p.ok = false;
    p.thing.live = true;
    p.tag.node.firstChild.textContent = g[1];
    p.a.play(g[0], {}, true);
  }
  fix(p) {
    if (p.ok) return;
    p.ok = true;
    p.thing.live = false;
    // They hold it for a while. Later pictures are harder: patience runs out.
    p.t = p.t0 = (6.2 + Math.random() * 4) / (this.rush * (1 + this.shots.length * 0.14));
    p.a.play(POSES[p.i], {}, true);
    this.au.tone(420 + this.ready * 70, 0.08, { v: 0.12 });
    this.pins();
  }
  get ready() {
    return this.cast.filter(p => p.ok).length;
  }
  pins() {
    const V = new T.Vector3();
    this.ui.pinSet(
      this.cast
        .filter(p => !p.ok)
        .map(p => ({ node: p.tag.node, pos: () => p.a.h.b.head.getWorldPosition(V.clone()).setY(p.a.h.b.head.getWorldPosition(V).y + 0.34) })),
    );
  }
  controls() {
    const n = this.ready;
    return {
      slots: { ...(this.app.input.dev === 'touch' ? {} : { shoot: 'Get their attention' }), pass: n > 6 ? '📸 Now!' : `Take photo (${n} of 7)` },
    };
  }
  down(s) {
    if (s !== 'pass' || this.cool > 0 || this.fin) return;
    const n = this.ready;
    this.cool = 1;
    this.flash1.classList.remove('on');
    void this.flash1.offsetWidth;
    this.flash1.classList.add('on');
    this.au.burst(3200, 0.8, 0.05, 0.35);
    const src = this.expose();
    this.shots.push({ n, src });
    this.strip.prepend(h('figure', {}, src ? h('img', { src, alt: `Team photo ${this.shots.length}` }) : null, h('figcaption', {}, `${n} of 7`)));
    while (this.strip.children.length > 3) this.strip.lastChild.remove();
    n > 5 ? this.hit(n > 6 ? 'Everybody is looking. Perfect' : 'So close. Keep it', 8 + n) : this.miss(`${7 - n} of them were not ready`);
    if (this.shots.length >= this.target) {
      this.fin = 1;
      this.task('That’s a wrap', 'The best one goes on the wall');
      return this.after(1.3, () => this.app.finishShift());
    }
    // Everyone relaxes the moment they hear the shutter.
    this.after(0.7, () => {
      shuffle([...this.cast])
        // A perfect one keeps the group together for the next.
        .slice(0, (n > 6 ? 2 : 3) + Math.min(4, this.shots.length))
        .forEach(p => this.off(p));
      this.pins();
    });
  }
  expose() {
    const r = this.app.stage.r,
      rt = (this.rt ??= new T.WebGLRenderTarget(768, 432, { type: T.HalfFloatType, samples: 4 })),
      cam = new T.PerspectiveCamera(32, 16 / 9, 0.1, 40),
      old = r.getRenderTarget();
    cam.position.set(0, 1.55, 4.4);
    cam.lookAt(0, 1.22, -2);
    r.setRenderTarget(rt);
    r.clear();
    r.render(this.app.stage.scene, cam);
    r.setRenderTarget(old);
    return snap(this.app, 768, rt);
  }
  run(dt) {
    this.cool = Math.max(0, (this.cool || 0) - dt);
    let ch = 0;
    for (const p of this.cast)
      if (p.ok && !this.fin && (p.t -= dt) < 0) {
        this.off(p);
        ch = 1;
      }
    if (ch) this.pins();
  }
  close() {
    this.strip?.remove();
    this.flash1?.remove();
    this.rt?.dispose();
    const b = this.shots.reduce((m, s) => (s.n >= (m?.n ?? 5) ? s : m), null);
    if (b?.src && this.app.sel.mine === this.app.sel.home) this.m.posters?.retake(b.src).catch(() => {});
  }
  result() {
    const L = this.shots.map(s => s.n),
      sum = L.reduce((a, n) => a + Math.max(0, n - 2), 0),
      best = Math.max(0, ...L);
    return {
      grade: clamp(Math.round((100 * sum) / (this.target * 5)), 0, 100),
      lines: [
        ['Photos', `${L.length}/${this.target}`],
        ['Best photo', `${best} of 7 posing`],
        ['Perfect photos', L.filter(n => n > 6).length],
        ...(best > 4 ? [['On the wall', 'New team poster']] : []),
      ],
    };
  }
}
