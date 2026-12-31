// Fan, DJ, mascot, broadcaster and front office: the people who make it a show.
import { trick } from './tricks.js';
import { OneTrick } from './acts.js';
import * as T from 'three';
import { h } from './ui.js';
import { abbr, nick } from './data.js';
import { Actor, npc, coachSpec, npcSpec } from './people.js';
import { mascot, mascotName, mascotKind } from './mascots.js';
import { M, rbox, add, cyl, glow, sign } from './venues.js';
import { C } from './sim.js';
import { V, pickOne, shuffle, userLook, wrap } from './shift.js';
import { label } from './station.js';
import { path } from './hands.js';
import { Walk, Floor } from './walk.js';
import { Board, drawCourt, COURT_SPOTS } from './jobs-court.js';
import { clamp, lerp } from './anim.js';
import { makeBall } from './arena.js';

const shirtBundle = c => {
  const g = new T.Group();
  add(g, rbox(0.3, 0.12, 0.22, 0.05), M(c, 0.8));
  add(g, rbox(0.03, 0.125, 0.225, 0.01), M(0xffffff, 0.7));
  return g;
};

// ================= FAN: BEFORE THE GAME =============================================
export class FanPre extends Floor {
  setup() {
    this.title = 'Doors open';
    this.goal = 'Do the rounds at courtside, then pick your seat.';
    this.target = 5;
    const K = this.m.kits[this.m.homeT];
    this.m.arena.setFill(0.4);
    this.floor(npc(83, { top: K.court }), { x: 5, z: 8.7 });
    this.app.poseClear();
    this.app.poseWarmup();
    const todo = (this.todo = {});
    const job = (id, x, z, y, name, icon, spot) => (todo[id] = { name, icon, s: this.spot({ x, z, y, r: 1.35, first: 0.1, ...spot }) });
    // merch cart
    const cart = new T.Group();
    add(cart, rbox(1.3, 0.85, 0.6, 0.04), M(K.court, 0.5), 0, 0.42, 0);
    const s = sign(['FAN CART'], 1.3, 0.3, '#11151c');
    s.position.y = 1.7;
    cart.add(s);
    for (const x of [-0.6, 0.6]) add(cart, cyl(0.02, 0.02, 0.8, 10), M(0xc9ced6, 0.2, 0.9), x, 1.2, 0);
    for (let i = 0; i < 3; i++) cart.add(this.finger(K.court, -0.4 + i * 0.4, 1.05));
    this.prop(cart, 9.4, 9.1);
    job('gear', 9.4, 8.2, 2, 'Foam finger', '☝️', {
      fz: 0.8,
      label: () => (todo.gear.ok ? null : 'Buy a foam finger'),
      tap: () => {
        const f = this.finger(K.court, 0, 0);
        this.carry(f, 0.1);
        this.done1('gear', 'Suited up');
        this.app.day.finger = 1;
      },
    });
    // players signing at the rail
    [-2.4, -7.2].forEach((x, i) => {
      const a = new Actor(userLook(this.app, 1 + i));
      a.at(x, 7.4, 0);
      a.play('talk');
      this.m.group.add(a.root);
      (this.crowd ??= []).push(a);
      const p = this.app.rosters[this.app.sel.mine][1 + i];
      job('sig' + i, x, 8.55, 2.3, `Autograph: ${p.name.split(' ').pop()}`, '✍️', {
        fz: -1,
        label: () => (todo['sig' + i].ok ? null : 'Hold the pen steady'),
        tap: () => {
          a.play('serve', {}, true);
          this.quiz({ k: 'steer', title: 'Hold the card still while they sign', hold: 2 }, ok => {
            a.a.stop();
            a.play('talk');
            ok ? this.done1('sig' + i, 'Signed!') : this.ui.toast('Smudged. Ask nicely for another', 'bad');
          });
        },
      });
    });
    const mc = mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) }, this.app.sel.home);
    mc.at(-12, 8.6, Math.PI / 2);
    mc.play('wave');
    this.m.group.add(mc.root);
    this.crowd.push(mc);
    job('pic', -10.9, 8.7, 2.6, `Selfie with ${mascotName(this.app.sel.home)}`, '🤳', {
      fx: -1,
      label: () => (todo.pic.ok ? null : 'Hold for the selfie'),
      hold: () => ({
        t: 1.2,
        green: 1,
        w: 0.13,
        pose: 'phone',
        tick: () => mc.play('flex', {}, true),
        stop: () => mc.play('wave'),
        done: (p2, ok) => {
          if (!ok) return this.ui.toast('Blinked! Again', 'bad');
          this.m.arena.flash?.();
          this.au.tone(1800, 0.05, { v: 0.15 });
          this.done1('pic', 'That one goes on the wall');
        },
      }),
    });
    // seats
    for (const [k, x, n] of [
      ['court', 2.2, 'Courtside'],
      ['lower', 6.2, 'Lower bowl'],
      ['upper', 13.6, 'Upper bowl'],
    ]) {
      const g = new T.Group();
      add(g, cyl(0.02, 0.02, 1.9, 10), M(0xc9ced6, 0.2, 0.9), 0, 0.95, 0);
      const q = sign([n.toUpperCase()], 1.25, 0.34, '#11151c', '#ffd34d');
      q.position.y = 2;
      g.add(q);
      this.prop(g, x, 9.35);
      this['s_' + k] = this.spot({
        x,
        z: 8.9,
        fz: 1,
        r: 0.95,
        y: 2.5,
        label: () => 'Sit: ' + n,
        tap: () => {
          this.app.day.seat = k;
          this.fin = true;
        },
      });
    }
    this.pins();
  }
  finger(c, x, y) {
    const g = new T.Group();
    add(g, rbox(0.17, 0.2, 0.05, 0.025), M(c, 0.9), 0, 0, 0);
    add(g, rbox(0.06, 0.24, 0.045, 0.022), M(c, 0.9), 0.03, 0.2, 0);
    add(g, rbox(0.05, 0.1, 0.045, 0.02), M(c, 0.9), -0.1, 0.05, 0, 0, 0, 0.6);
    g.position.set(x, y, 0);
    return g;
  }
  done1(id, t) {
    this.todo[id].ok = 1;
    this.hit(t, 18);
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      Object.values(this.todo)
        .filter(q => !q.ok)
        .map(q => ({ pos: new T.Vector3(q.s.x, q.s.y + 0.2, q.s.z), icon: q.icon, label: q.name, cls: 'area' })),
    );
  }
  tick() {
    const L = Object.values(this.todo).filter(q => !q.ok);
    const s = L.map(q => q.s).sort((a, b) => this.dist(a) - this.dist(b))[0];
    this.aim = s || this.s_lower;
    this.task(
      L.length ? `${4 - L.length} of 4 done` : 'Pick a seat',
      L.length ? 'Or sit down whenever you like' : 'Courtside, lower bowl or upper bowl',
    );
  }
  close() {
    super.close();
    this.m.arena.setFill(this.app.day.fill);
    this.app.day.seat ??= 'lower';
  }
  result() {
    return {
      grade: clamp(40 + this.good * 15, 0, 100),
      lines: [
        ['Memories made', `${this.good}/4`],
        ['Seat', { court: 'Courtside', lower: 'Lower bowl', upper: 'Upper bowl' }[this.app.day.seat || 'lower']],
      ],
    };
  }
}
// ================= FAN: HALFTIME SHOT ===============================================
export function halfCourt(Drill) {
  return class HalfCourt extends Walk {
    setup() {
      this.title = 'Halftime challenge';
      this.goal = 'Layup, free throw, three, half court. The last one pays.';
      this.keepShoot = true;
      this.app.poseIdle();
      this.m.hideBall = false;
      this.m.ballLock = true;
      this.m.arena.spots(0.55);
      const K = this.m.kits[this.m.homeT];
      this.d = new Drill(this, this.m.group, this.m.arena.hoops[1], 1, {
        look: { ...npcSpec(5), top: K.court, outfit: 'casual', cache: 'shotfan' },
        r: { shotConsistency: 62, threePointer: 60, midRange: 62, freeThrow: 65 },
        ball: this.m.ball,
      });
      this.host = npc(12, { top: 0x15171c });
      this.host.at(9.4, 3.4, -2.2);
      this.host.play('mic');
      this.m.group.add(this.host.root);
      this.S4 = [
        [11.4, 0.9, 'Layup', 25],
        [C.RX - 4.6, 0, 'Free throw', 50],
        [C.RX - 7.6, 0, 'Three-pointer', 100],
        [0.4, 0, 'Half court', 500],
      ];
      this.i = 0;
      this.cash = 0;
      this.miss1 = 0;
      this.walkTo();
      const g = (this.mark2 = new T.Mesh(new T.RingGeometry(0.4, 0.5, 44), glow(0xffd34d, 1.6)));
      g.rotation.x = -Math.PI / 2;
      this.m.group.add(g);
      this.x = this.d.x = 6;
      this.z = this.d.z = 3;
    }
    walkTo() {
      const q = this.S4[this.i];
      this.atSpot = false;
      this.d.tx = this.d.x;
      this.d.tz = this.d.z;
      this.task(`Walk to the ${q[2].toLowerCase()} spot`, `$${q[3]} if it drops`);
    }
    // The drill owns the shooter, so walking feeds it targets instead.
    update(dt) {
      const I = this.app.input,
        d = this.d,
        q = this.S4[this.i];
      if (!this.atSpot && d.st === 'ready' && q) {
        const m = Math.hypot(I.move.x, I.move.y),
          D = Math.hypot(q[0] - d.x, q[1] - d.z);
        if (m > 0.15) d.spot(clamp(d.x + I.move.x * 0.9, -6, 13.4), clamp(d.z + I.move.y * 0.9, -7, 7));
        else d.spot(d.x, d.z);
        if (D < 0.75) {
          this.atSpot = true;
          d.spot(q[0], q[1]);
          this.task(q[2], 'Hold, and let go in the green');
        }
      }
      if (q) this.mark2.position.set(q[0], 0.02, q[1]);
      this.mark2.visible = !!q && !this.atSpot;
      d.update(dt);
      this.host.update(dt);
      this.x = d.x;
      this.z = d.z;
      this.jobsTick();
    }
    steer() {}
    mark() {}
    want() {
      const q = this.S4[this.i];
      return q && !this.atSpot ? { x: q[0], z: q[1] } : null;
    }
    controls() {
      return { stick: !this.atSpot, slots: this.atSpot && this.d.st !== 'after' ? { shoot: 'Shoot' } : {} };
    }
    down(s) {
      if (s === 'shoot' && this.atSpot && !this.lock) this.d.press();
    }
    up(s) {
      if (s === 'shoot') this.d.release();
    }
    shot() {
      this.lock = 1;
    }
    landed(ok) {
      const q = this.S4[this.i];
      if (!q) return;
      if (ok) {
        // One and done pays double, except for the big one.
        const x2 = !this.miss1 && this.i < 3 ? 2 : 1;
        this.cash += q[3] * x2;
        this.hit(`${q[2]}! $${q[3] * x2}${x2 > 1 ? ', first try pays double' : ''}`, 20);
        this.m.arena.cheer(this.i === 3 ? 1.1 : 0.7, 2.5);
        if (this.i === 3) this.ui.big('FROM HALF COURT!', 'The building loses its mind');
        this.i++;
        this.miss1 = 0;
      } else {
        this.miss(++this.miss1 > 1 && this.i < 3 ? 'Next spot' : 'One more go');
        if (this.miss1 > 1 && this.i < 3) {
          this.i++;
          this.miss1 = 0;
        }
      }
      this.after(0.7, () => {
        this.lock = 0;
        if (this.i > 3) return (this.fin = true);
        this.walkTo();
      });
    }
    camera(dt) {
      const v = this.d.view();
      this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', look: 1, pose: [v.p, v.l, v.f, 4] });
    }
    status() {
      return `$${this.cash}`;
    }
    end() {
      this.gone = 1;
      this.d.dispose();
      this.host.dispose();
      this.mark2.removeFromParent();
      this.m.ballLock = false;
      this.m.arena.spots(0);
      this.app.poseClear();
    }
    result() {
      return {
        grade: clamp(30 + this.good * 18 - this.bad * 3, 0, 100),
        // The last one is the one that counts.
        place: this.cash >= 500 ? 1 : 2,
        lines: [
          ['Shots made', this.good],
          ['Winnings', '$' + this.cash],
        ],
      };
    }
  };
}

// ================= DJ: LIVE =========================================================
const CRATE = [
  ['defense', 'Defense', 0xff6a5a, 'defense', 104, '🛡️'],
  ['celebrate', 'Party', 0xffd34d, 'house', 122, '🎉'],
  ['lift', 'Organ', 0x5ec8ff, 'organ', 112, '⚡'],
  ['break', 'Chill', 0x7dffb0, 'chill', 92, '🎵'],
];
export class DJLive extends Walk {
  setup() {
    this.title = 'Arena DJ';
    this.goal = 'Watch the game, pull the right record and drop it.';
    this.target = 11;
    this.keepShoot = true;
    const g = (this.g = new T.Group()),
      col = this.m.arena.color;
    this.m.group.add(g);
    g.position.set(0, 0, 9.4);
    add(g, rbox(7.6, 0.3, 2, 0.04), M(0x1a1e25, 0.6), 0, 0.15, 1);
    add(g, rbox(2.2, 1, 0.62, 0.05), M(col, 0.5), 0, 0.8, 0.45);
    add(g, rbox(2.3, 0.06, 0.7, 0.02), M(0x111419, 0.3, 0.4), 0, 1.32, 0.45);
    this.decks = [-0.62, 0.62].map(x => {
      const d = add(g, cyl(0.26, 0.26, 0.035, 44), M(0x23272e, 0.25, 0.6), x, 1.37, 0.45);
      const m = new T.Mesh(cyl(0.1, 0.1, 0.04, 30), new T.MeshBasicMaterial({ color: 0x556070 }));
      d.add(m);
      add(d, rbox(0.03, 0.006, 0.13, 0.002), new T.MeshBasicMaterial({ color: 0xffffff }), 0, 0.02, 0.17);
      d.lab = m.material;
      return d;
    });
    this.roam(new Actor({ ...npcSpec(2), cache: 'dj', headset: 1, top: 0x15171c, bottom: 0x23262c, outfit: 'casual' }), {
      x: 0,
      z: 10.75,
      y: 0.3,
      yaw: Math.PI,
      box: [-3.5, 10.5, 3.5, 11.1],
      speed: 3.6,
    });
    this.crates = CRATE.map(([k, n, c], i) => {
      const x = [-2.9, -1.75, 1.75, 2.9][i],
        q = new T.Group();
      add(q, rbox(0.72, 0.5, 0.5, 0.03), M(0x3a2c20, 0.7), 0, 0.25, 0);
      for (let j = 0; j < 7; j++) add(q, rbox(0.52, 0.5, 0.012, 0.004), M(c, 0.6), 0, 0.42, -0.18 + j * 0.06, -0.12);
      const s = sign([n.toUpperCase()], 0.7, 0.17, '#0f1318', '#' + c.toString(16).padStart(6, '0'));
      s.position.set(0, 0.25, 0.26);
      q.add(s);
      q.position.set(x, 0.3, 0.5);
      g.add(q);
      return this.spot({
        x,
        z: 10.62,
        fz: -1,
        r: 0.7,
        y: 1.35,
        label: () => (this.rec === i ? 'Put it back' : `Pull ${n}`),
        tap: () => {
          this.rec = this.rec === i ? null : i;
          this.carry(this.rec == null ? null : this.disc1(c));
          this.act('serve', 0.3);
          this.au.click();
        },
      });
    });
    this.sDeck = this.spot({
      x: 0,
      z: 10.55,
      fz: -1,
      r: 0.95,
      y: 1.85,
      label: () => (this.rec != null ? 'Drop the record' : 'Scratch'),
      tap: () => (this.rec != null ? this.drop() : this.scratch()),
    });
  }
  disc1(c) {
    const q = new T.Group();
    const d = add(q, cyl(0.17, 0.17, 0.012, 40), M(0x0c0d10, 0.2), 0, 0.12, 0.05, 1.1);
    add(d, cyl(0.06, 0.06, 0.014, 24), M(c, 0.5));
    return q;
  }
  second() {
    return this.hc > 0 ? null : 'Air horn';
  }
  second2() {
    if (this.hc > 0) return;
    this.hc = 7;
    this.au.pad(4);
    this.m.arena.cheer(0.6, 1);
    const c = this.cue();
    if (c === 'celebrate' || c === 'break') this.pts += 6;
  }
  drop() {
    const i = this.rec,
      // Letting the old record run out makes a hole. Dropping on its beat hides the join.
      b = this.beatT > 0 ? this.au.beat % 1 : 0.5,
      mix = this.beatT > 0 && Math.min(b, 1 - b) < 0.2,
      [k, n, c, st, bpm] = CRATE[i],
      q = this.cue(),
      ok = k === q || (k === 'lift' && q === 'play');
    this.rec = null;
    this.carry(null);
    this.act('serve', 0.5);
    this.decks[0].lab.color.setHex(c).multiplyScalar(1.6);
    this.spin = 5;
    this.au.loop(st, bpm);
    this.beatT = 5;
    if (ok) {
      if (mix) {
        this.pts += 8;
        this.ui.big('In the mix', 'Dropped on the beat', 900);
      }
      this.m.arena.cheer(0.95, 2.8);
      this.sim.shift(this.m.homeT, 0.025);
      this.hit({ defense: 'The whole bowl is chanting', celebrate: 'Perfect drop', lift: 'You can feel it lift', break: 'Smooth break' }[k]);
    } else
      this.miss(
        {
          defense: 'They needed a defense chant',
          celebrate: 'That was a party moment',
          break: 'Break in play: go chill',
          lift: 'The crowd needs a lift',
          play: 'We have the ball: use the organ',
        }[q],
      );
  }
  scratch() {
    if (this.sc > 0) return;
    this.sc = 0.22;
    this.act('console', 0.4);
    this.decks[1].rotation.y -= 1.2;
    this.au.tone(240 + Math.random() * 260, 0.11, { type: 'sawtooth', v: 0.09 });
    // On the beat while a record plays, a scratch keeps the crowd going.
    if (this.beatT > 0) {
      const b = this.au.beat % 1,
        on = Math.min(b, 1 - b) < 0.2;
      if (on) {
        this.pts += 2;
        this.m.arena.cheer(0.55, 0.6);
        this.ui.toast('On the beat', 'good');
      }
    }
  }
  event(e) {
    if (e.k === 'score') this.lastScore = e.team;
  }
  run(dt) {
    this.hc = (this.hc || 0) - dt;
    this.sc = (this.sc || 0) - dt;
    if (this.beatT > 0 && (this.beatT -= dt) <= 0) this.au.stopLoop();
    this.decks[0].rotation.y += dt * (this.beatT > 0 ? 3.5 : 0.4);
    const q = this.cue(),
      i = Math.max(
        0,
        CRATE.findIndex(c => c[0] === (q === 'play' ? 'lift' : q)),
      );
    this.aim =
      this.beatT > 2.4 && this.rec == null ? null : this.rec === i ? this.sDeck : this.crates[this.rec != null && this.rec !== i ? this.rec : i];
    if (this.app.opt.level === 2) this.aim = null;
    this.task(
      {
        defense: 'They have the ball: get a defense chant going',
        celebrate: 'We scored! Party time',
        lift: 'The crowd is flat: lift them',
        break: 'Break in play: something chill',
        play: 'We have the ball: build it up',
      }[q],
    );
  }
  want() {
    return this.aim;
  }
  camera(dt) {
    const b = this.m.ball.position;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[this.x * 0.55 + b.x * 0.05, 4.1, 13.2], [lerp(this.x * 0.55, b.x, 0.22), 0.9, 5.6], 62, 4],
    });
  }
  close() {
    this.au.stopLoop();
    this.g.removeFromParent();
  }
}

// ================= MASCOT: LIVE =====================================================
// Good from anywhere the crowd can see it. [trick, x, z]
const TOSS = [
  ['behind', 8, 1.6],
  ['backward', 7, -1.4],
  ['tramp', 6, 1.2],
  ['floor', 7.4, 0],
];
export class MascotLive extends Floor {
  // The floor is yours at timeouts.
  stage = 1;
  setup() {
    this.title = 'Work the floor';
    const me = this.app.sel.home;
    this.goal = `You are ${mascotName(me)} the ${mascotKind(me)}. Run the rails, slap hands, dance on the beat, fire the cannon.`;
    this.target = 9;
    this.floor(this.body(), { x: 9, z: 8.7, speed: 6 });
    this.ammo = 3;
    this.sh = [];
    this.next();
  }
  // Hooks for the hype crew, who work the same rails with different kit.
  body() {
    const K = this.m.kits[this.m.homeT];
    return mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) }, this.app.sel.home);
  }
  get kinds() {
    return this.S.phase === 'timeout' ? ['trick'] : ['five', 'dance', 'cannon'];
  }
  // A timeout is yours: the floor is clear and everybody is looking.
  event(e) {
    if (e.k === 'timeout' && this.job?.k !== 'trick' && !this.tk) this.next();
  }
  tricks(J) {
    const [k, x, z] = pickOne(TOSS),
      side = this.x < 0 ? -1 : 1;
    J.tk = trick(k);
    J.x = x * side;
    J.z = z;
    J.s = this.spot({
      x: J.x,
      z,
      fx: side,
      r: 1.3,
      y: 2.4,
      label: () => (this.tk ? null : `Hold: ${J.tk.name.toLowerCase()}`),
      hold: () => ({ t: 1, green: 1, w: [0.16, 0.11, 0.08][this.app.opt.level], pose: 'carry', done: (p, ok) => this.throw1(J, ok) }),
    });
  }
  throw1(J, ok) {
    this.frozen = 1;
    this.goal2 = null;
    const good = Math.random() < (ok ? 0.93 : 0.12);
    this.tk = new OneTrick(this.m, this.au, this.me, J.tk.k, good, hit => {
      if (this.job !== J) return;
      if (hit) {
        this.pts += 14;
        this.au.roar(0.8);
        this.ui.big(J.tk.name, 'Nothing but net', 1400);
        this.win(`${J.tk.name}: it went in!`);
      } else {
        this.miss(ok ? 'In and out!' : 'Off the mark: let go in the green');
        this.after(0.5, () => this.job === J && this.next());
        J.over = 1;
      }
    });
  }
  // The body belongs to the trick until it lands.
  steer(dt) {
    if (!this.tk) return super.steer(dt);
    if (!this.tk.update(dt)) return void this.me.update(dt);
    this.tk.end();
    this.tk = null;
    const p = this.me.root.position;
    this.x = p.x;
    this.z = p.z;
    this.frozen = 0;
    this.me.a.stop();
  }
  get signs() {
    return { five: '🙌 High-five line', dance: '🕺 Dance break', cannon: '👕 They want shirts', trick: '🎩 Trick shot' };
  }
  rig() {}
  slap() {}
  // Dance anywhere. On Easy that is a job well done in itself.
  idleUse() {
    if (this.actT > 0) return;
    this.wow = (this.wow || 0) + 1;
    this.act(['dance1', 'dance2', 'wave', 'dance3', 'spin'][this.wow % 5], 0.6);
    this.au.tone(420 + (this.wow % 5) * 80, 0.07, { v: 0.1 });
    this.m.arena.cheer(0.5, 0.8);
    if (this.app.opt.level === 0 && this.wow % 5 === 0)
      this.hit(pickOne(['The kids copy your moves', 'They love it!', 'The whole row is dancing']), 8);
  }
  text1(J) {
    return [
      {
        five: 'Run along the line and slap every hand',
        dance: 'Get there and dance on the beat',
        cannon: 'Aim at the stand and fire',
        trick: `Timeout! ${J.tk?.name} from the spot`,
      }[J.k],
      J.k === 'five' ? `${J.n} of 6` : J.k === 'dance' ? '●'.repeat(1 + (Math.floor(this.t * 2) % 4)) : '',
    ];
  }
  shoot(x, z, a, pw, n = 3) {
    this.au.boom();
    for (let i = 0; i < n; i++) {
      const m = shirtBundle(this.m.arena.color),
        q = a + (i - (n - 1) / 2) * 0.18;
      m.position.set(x, 1.6, z);
      this.m.group.add(m);
      this.sh.push({ m, v: new T.Vector3(Math.sin(q) * pw * 0.75, pw * 0.95, Math.cos(q) * pw * 0.75), t: 0 });
    }
  }
  zone() {
    const L = [
      [-9.5, 8.9, 0],
      [-4.5, 8.9, 0],
      [4.5, 8.9, 0],
      [9.5, 8.9, 0],
      [15.3, 4, 1],
      [-15.3, 4, -1],
    ].filter(p => Math.hypot(p[0] - this.x, p[1] - this.z) > 4);
    return pickOne(L);
  }
  next() {
    this.job?.s && this.unspot(this.job.s);
    this.job?.mark?.removeFromParent();
    this.crowd?.forEach(a => a.dispose());
    this.crowd = [];
    const k = (this.kind = pickOne(this.kinds.filter((q, _, L) => L.length < 2 || q !== this.kind))),
      [x, z, side] = this.zone(),
      J = (this.job = { k, x, z, side, t: 1, n: 0 });
    const out = side ? [side, 0] : [0, 1];
    if (k === 'five') {
      // a line of kids along the rail: run past close enough and it lands by itself
      J.kids = [...Array(6)].map((_, i) => {
        const o = (i - 2.5) * 0.95,
          a = this.person(
            100 + i + Math.floor(Math.random() * 40),
            x + (side ? out[0] * 0.62 : o),
            z + (side ? o : 0.62),
            side ? -side * (Math.PI / 2) : Math.PI,
            { scale: 0.68 },
          );
        a.play('handsup');
        return a;
      });
      J.s = this.spot({ x: x - (side ? 0 : 2.6), z: side ? z - 2.6 : z, r: 0, y: 1.9, label: () => null });
    }
    if (k === 'dance') J.s = this.spot({ x, z, r: 1.2, y: 2.3, label: () => 'Dance on the beat', tap: () => this.step1() });
    if (k === 'cannon')
      J.s = this.spot({
        x,
        z,
        fx: out[0],
        fz: out[1],
        r: 1.4,
        y: 2.3,
        label: () => 'Hold to charge the cannon',
        hold: () => ({ t: 1.2, green: 1, pose: 'cannon', done: (p, ok) => this.fire(p, ok) }),
      });
    if (k === 'trick') this.tricks(J);
    this.rig(J);
    this.tg = this.tag(h('span', {}, this.signs[k]));
    this.ui.pinSet([{ pos: new T.Vector3(J.x, 2.7, J.z), node: this.tg.node }]);
  }
  step1() {
    // Past two in a row on the beat, the section copies you.
    if (this.job.n > 1) this.crowd?.forEach(a => a.play('dance1'));
    const b = (this.t * 2) % 1,
      on = Math.min(b, 1 - b) < [0.5, 0.22, 0.18][this.app.opt.level] + 0.001;
    this.act(['dance1', 'dance2', 'dance3', 'spin'][this.job.n % 4], 0.6);
    this.au.tone(on ? 520 : 200, 0.08, { v: 0.14 });
    if (!on) return this.ui.toast('Off the beat');
    this.m.arena.cheer(0.6 + this.job.n * 0.1, 1);
    if (++this.job.n >= 4) this.win('The section is on its feet');
    else this.ui.toast(`${this.job.n} of 4`, 'good');
  }
  fire(p, ok) {
    const J = this.job,
      a = this.me.root.rotation.y;
    this.shoot(this.x, this.z, a, 6 + p * 6);
    if (ok) {
      // Straight into somebody's hands, now and then all the way upstairs.
      if (Math.abs(p - 0.8) < 0.035) {
        this.pts += 10;
        this.shoot(this.x, this.z, a, 14, 1);
        return this.win('Upper deck! They cannot believe it');
      }
      return this.win('Right into the seats');
    }
    this.miss(p > 0.9 ? 'Over their heads' : 'Fell short');
    if (++J.n > 1) this.next();
  }
  win(t) {
    this.hit(t, 12 + Math.round(this.job.t * 8));
    this.m.arena.cheer(0.95, 2);
    this.sim.shift(this.m.homeT, 0.012);
    this.after(0.4, () => this.next());
    this.job.over = 1;
  }
  tick(dt) {
    const J = this.job;
    if (J.over) return;
    J.t -= (dt / 17) * this.rush;
    this.gauge(this.tg.bar, J.t);
    // Play is back on: get off the floor, no harm done.
    if (J.k === 'trick' && !this.tk && this.S.phase !== 'timeout') return this.next();
    if (J.t < 0) {
      this.miss('The moment passed');
      return this.next();
    }
    if (J.k === 'five') {
      J.kids.forEach(a => {
        if (a.done1 || Math.hypot(a.root.position.x - this.x, a.root.position.z - this.z) > 0.95) return;
        a.done1 = 1;
        a.play('jumpjoy');
        this.slap(a);
        this.act('highfive', 0.25);
        this.au.tone(700 + J.n * 60, 0.05, { v: 0.12 });
        this.pts += 3;
        J.n++;
      });
      if (J.n >= 6) this.win('Six for six');
      const l = J.kids.find(a => !a.done1);
      if (l) {
        const s = J.side;
        J.s.x = l.root.position.x - s * 0.62;
        J.s.z = l.root.position.z - (s ? 0 : 0.62);
      }
    }
    this.aim = J.s;
    this.task(...this.text1(J));
    if (J.k === 'dance' && this.at === J.s) {
      const b = Math.floor(this.t * 2);
      if (b !== this.lb) this.au.tone(b % 4 ? 90 : 130, 0.05, { v: 0.2 });
      this.lb = b;
      this.disc.scale.setScalar(1.5 - ((this.t * 2) % 1) * 0.5);
    } else this.disc.scale.setScalar(1);
  }
  run(dt) {
    super.run(dt);
    for (const s of [...this.sh]) {
      s.t += dt;
      s.v.y -= 9.8 * dt;
      s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += dt * 9;
      if (s.t > 1.6) {
        s.m.removeFromParent();
        this.sh = this.sh.filter(q => q !== s);
      }
    }
  }
  close() {
    super.close();
    this.tk?.end();
    this.sh.forEach(s => s.m.removeFromParent());
  }
}
// ---- halftime: trampoline dunks --------------------------------------------------------
export class Trampoline extends Walk {
  setup() {
    this.title = 'Trampoline dunks';
    this.goal = 'Sprint, bounce, flip, slam. Four attempts.';
    this.keepShoot = true;
    this.app.poseIdle();
    const m = this.m,
      K = m.kits[m.homeT],
      g = (this.g = new T.Group());
    m.group.add(g);
    m.arena.spots(0.7);
    m.boardLock = 1;
    m.arena.board({ big: 'DUNK SHOW', line: nick(this.app.sel.home) });
    this.a = mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) }, this.app.sel.home);
    g.add(this.a.root);
    this.tx = C.RX - 3.5;
    const tr = (this.tr = new T.Group());
    add(tr, new T.TorusGeometry(0.62, 0.05, 14, 44), M(0x2a5bd0, 0.5), 0, 0.42, 0, Math.PI / 2);
    this.bed = add(tr, cyl(0.6, 0.6, 0.02, 40), M(0x0e1013, 0.7), 0, 0.42, 0);
    for (let i = 0; i < 4; i++)
      add(tr, cyl(0.02, 0.02, 0.42, 10), M(0xc9ced6, 0.3, 0.8), Math.cos(i * 1.57 + 0.8) * 0.6, 0.21, Math.sin(i * 1.57 + 0.8) * 0.6);
    tr.position.set(this.tx, 0, 0);
    tr.rotation.z = -0.12;
    const mat = add(g, rbox(2.4, 0.26, 3.4, 0.1), M(K.court, 0.8), C.RX - 0.2, 0.13, 0);
    mat.receiveShadow = true;
    g.add(tr);
    this.ball = makeBall(0.121);
    g.add(this.ball);
    this.n = 0;
    this.sc = [];
    this.again();
  }
  again() {
    if (this.n >= 4) return (this.fin = true);
    this.n++;
    this.st = 'run';
    this.px = -3;
    this.y = 0;
    this.v = 0;
    this.fl = this.sp = 0;
    this.q = 0;
    this.m.cutTo = 1;
    this.a.a.stop();
    this.task(`Dunk ${this.n} of 4`, 'Tap Run in an even stride, about three a second');
  }
  controls() {
    const s = { run: { shoot: this.px > this.tx - 2.2 ? 'JUMP!' : 'Run' }, air: { shoot: 'Slam', pass: 'Flip', skill: 'Spin' } }[this.st];
    return { slots: s || {} };
  }
  down(s) {
    if (this.st === 'run' && s === 'shoot') {
      const d = this.tx - this.px;
      if (d < 1.5) {
        this.q = clamp(1 - Math.abs(d - 0.15) / 1.4);
        this.pop();
      } else {
        // A stride has a rhythm: even steps carry you further than hammering the button.
        const gap = this.t - (this.lastS ?? -1),
          good = gap > 0.2 && gap < 0.42;
        this.lastS = this.t;
        this.v = Math.min(8.4, this.v + (good ? 1.9 : 0.75));
        this.au.tone((good ? 150 : 80) + this.v * 14, 0.05, { v: good ? 0.16 : 0.08 });
        this.app.input.feel(good ? 'good' : 'tick');
      }
      return;
    }
    if (this.st !== 'air') return;
    // What you can fit in depends on how well you hit the bed.
    const room = (this.q > 0.75 ? 3 : 2) - this.fl - this.sp;
    if (s !== 'shoot' && room <= 0) return this.ui.toast('No height for another one');
    if (s === 'pass') this.fl++;
    if (s === 'skill') this.sp++;
    if (s !== 'shoot') return this.au.tone(400 + (this.fl + this.sp) * 120, 0.08, { v: 0.12 });
    // u is how far through the flight: the slam window opens at the top of it
    const e = Math.abs(this.u - 0.62);
    this.slam = e < 0.12 ? 1 : e < 0.24 ? 0.6 : 0;
    this.st = 'slam';
  }
  pop() {
    this.st = 'air';
    this.u = 0;
    this.pk = 1.7 + this.q * 0.9 + this.v * 0.05;
    this.T = 1.35 + this.q * 0.35;
    this.rx = this.ry = 0;
    this.au.boom();
    this.bedT = 1;
    this.task('Flip and spin, then slam in the green');
  }
  land() {
    const need = this.fl * 2 * Math.PI,
      clean = Math.abs(this.rx - need) < 1.1,
      ok = this.slam && clean,
      pts = ok ? Math.round(5 + this.q * 1.5 + (this.fl + this.sp) * 0.9 * this.slam + (this.slam === 1 ? 1 : 0)) : 0;
    const s = Math.min(10, pts);
    this.sc.push(s);
    if (ok) {
      this.hit(`${s} out of 10`, s * 2);
      this.m.arena.hoops[1].swish(1.6);
      this.m.arena.hoops[1].rattle(1.6);
      this.m.arena.cheer(0.6 + s * 0.05, 3);
      this.ui.big(`${s}`, s > 8 ? 'The judges are out of their seats' : this.fl + this.sp ? 'Nice' : 'Add a flip next time', 1500);
    } else this.miss(!clean ? 'Over-rotated!' : 'Mistimed the slam');
    this.st = 'down';
    this.dn = 0;
    this.ok = ok;
  }
  run(dt) {
    const a = this.a,
      R = a.root;
    this.bedT = Math.max(0, (this.bedT || 0) - dt * 3);
    this.bed.position.y = 0.42 - Math.sin(this.bedT * Math.PI) * 0.16;
    if (this.st === 'run') this.vy = 0;
    const mid = 0.95; // rotate around the waist rather than the feet
    let rx = 0,
      ry = 0,
      vz = 0;
    if (this.st === 'run') {
      this.v = Math.max(1.2, this.v - dt * 3.4);
      this.px += this.v * dt;
      vz = this.v;
      if (this.px > this.tx) {
        this.q = 0.15;
        this.pop();
      }
      a.a.dribble = { f: (this.df = (this.df || 0) + dt * 1.9), side: 1 };
    } else a.a.dribble = null;
    if (this.st === 'air' || this.st === 'slam') {
      this.u += dt / this.T;
      const u = this.u;
      this.px = lerp(this.tx, C.RX - 0.5, Math.min(1, u / 0.72));
      this.y = 0.42 + this.pk * 4 * u * (1 - u) * 0.9 + (u < 0.72 ? 0 : 0);
      const e = clamp(u / 0.6),
        k = e * e * (3 - 2 * e);
      this.rx += (this.fl * 2 * Math.PI * k - this.rx) * Math.min(1, dt * 16);
      this.ry += (this.sp * 2 * Math.PI * k - this.ry) * Math.min(1, dt * 16);
      rx = this.rx;
      ry = this.ry;
      a.a.play('dunk', { two: 1 }, true);
      a.a.at = this.u < 0.62 ? 0.12 + this.u * 0.3 : 0.32 + (this.u - 0.62) * 1.2;
      if (this.st === 'air') this.app.meter(V.set(this.px, this.y + 2.3, 0), this.u * 1.29, 0.8, 0.15);
      if (this.u > 0.72) {
        this.app.meter(null);
        this.land();
      }
    }
    if (this.st === 'down') {
      this.dn += dt;
      if (this.ok && this.dn < 0.45) this.y = Math.max(0.26, this.y);
      else {
        this.vy = (this.vy || 0) - 9.8 * dt;
        this.y = Math.max(0.26, this.y + this.vy * dt);
      }
      if (this.y <= 0.27) {
        this.vy = 0;
        a.a.play(this.ok ? 'flex' : 'dejected', {}, true);
      }
      if (this.dn > 2.2) this.again();
    }
    // Position so that the waist is the pivot of the flip.
    a.yaw = Math.PI / 2;
    R.rotation.set(0, 0, 0);
    R.rotation.order = 'YXZ';
    R.rotation.y = Math.PI / 2 + ry;
    R.rotation.x = rx;
    const up = V.set(0, mid, 0).applyEuler(R.rotation);
    R.position.set(this.px - up.x, this.y + mid - up.y, -up.z);
    a.a.y = this.y;
    a.a.update(dt, 0, vz, 0);
    R.updateMatrixWorld(true);
    const b = this.ball.position;
    if (this.st === 'down') {
      if (this.ok) b.set(C.RX, Math.max(0.38, C.RY - 0.1 - 4.9 * this.dn * this.dn), 0);
      else b.set(C.RX - 0.6 - this.dn * 1.4, Math.max(0.12, 2.6 - 4.9 * this.dn * this.dn), this.dn * 1.1);
    } else if (!a.a.ballWorld(b)) {
      a.h.b.handR.getWorldPosition(b);
      a.h.b.handL.getWorldPosition(V);
      b.add(V).multiplyScalar(0.5);
    }
  }
  steer() {}
  mark() {}
  camera(dt) {
    const f = this.st !== 'run';
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: f ? [[C.RX - 4.6, 2.3, 5.6], [C.RX - 1.7, 2.1, 0], 50, 5] : [[this.px - 1.2, 2.3, 6.4], [this.px + 2.2, 1.3, 0], 50, 5],
    });
  }
  status() {
    return this.sc.length ? 'Scores ' + this.sc.join(' · ') : 'Attempt 1';
  }
  close() {
    this.a.dispose();
    this.g.removeFromParent();
    this.m.arena.spots(0);
    this.m.boardLock = 0;
    this.app.poseClear();
  }
  result() {
    const s = this.sc.reduce((a, b) => a + b, 0);
    return {
      grade: clamp(Math.round(s * 2.9), 0, 100),
      lines: [
        ['Total', `${s}/40`],
        ['Best dunk', Math.max(0, ...this.sc)],
        ['Missed', this.bad],
      ],
    };
  }
}

// ================= CAMERA: broadcast crew and scouting ================================
// Walk the floor with a lens. The viewfinder shows exactly what you are pointing at.
export class CamOp extends Floor {
  // How the autopilot plays this one.
  pilot(P) {
    if (this.ok1 || !this.aim) return false;
    if (this.rec) this.rec = false;
    if (Math.hypot(this.aim.x - this.x, this.aim.z - this.z) > 0.9) return false;
    if (this.zoom1 < 1.5 && P.ready(0.6)) this.second2();
    return true;
  }
  setup() {
    this.scout = this.role === 'gm';
    this.title = this.scout ? 'Courtside scouting' : 'Camera crew';
    this.goal = this.scout ? 'Keep each target in the glass to fill the report.' : 'Get the shots the director asks for.';
    this.target = 7;
    const K = this.m.kits[this.m.homeT];
    this.floor(new Actor(this.scout ? coachSpec(1, 0x20304a) : { ...npcSpec(3), cache: 'camop', top: 0x20242c, headset: 1, outfit: 'casual' }), {
      x: 3,
      speed: 4.6,
    });
    if (!this.live) {
      this.app.poseClear();
      this.app.poseWarmup();
      this.crowd = [];
      const mc = mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) }, this.app.sel.home);
      mc.at(-6, 8.9, Math.PI);
      mc.play('dance1');
      this.m.group.add(mc.root);
      this.crowd.push(mc);
      const f = this.person(84, 11.5, 8.9, Math.PI, { top: K.court });
      f.play('handsup');
      this.extra1 = [
        [`${mascotName(this.app.sel.home)} dancing`, mc],
        ['A superfan', f],
      ];
    }
    const c = new T.Group();
    if (this.scout) {
      for (const x of [-0.045, 0.045]) add(c, cyl(0.035, 0.045, 0.17, 24), M(0x15181d, 0.35), x, 0.2, 0.1, Math.PI / 2);
    } else {
      add(c, rbox(0.16, 0.2, 0.42, 0.03), M(0x1b1f26, 0.4), 0, 0.2, 0.05);
      add(c, cyl(0.07, 0.085, 0.2, 30), M(0x0c0d10, 0.25), 0, 0.2, 0.34, Math.PI / 2);
      this.red = add(c, new T.SphereGeometry(0.018, 12, 10), glow(0xff2a1f, 3), 0.05, 0.32, 0.2);
    }
    this.carry(c);
    this.eye = c;
    this.app.finder();
    this.zoom1 = 1;
    this.next();
  }
  subs() {
    const S = this.S,
      m = this.m;
    const P = S.pl.map((p, i) => {
      const r = m.rosters[p.t][p.r];
      return { n: `#${r.number} ${r.name.split(' ').pop()}`, o: () => m.on[i]?.h, i, k: `${p.t}${p.r}` };
    });
    if (this.scout) return P.filter((_, i) => i > 4 || Math.random() < 0.3);
    return [
      ...P,
      ...(this.extra1 || []).map(([n, a]) => ({ n, o: () => a.h })),
      ...m.staff.slice(0, 2).map((s, i) => ({ n: `The ${i ? 'visiting' : 'home'} coach`, o: () => s.h })),
    ];
  }
  next() {
    const L = this.subs().filter(s => s.n !== this.sj?.n);
    this.sj = pickOne(L);
    this.fr = 0;
    this.left = 1;
    this.tg = this.tag(h('span', {}, (this.scout ? '🔍 ' : '🎬 ') + this.sj.n));
    this.ui.pinSet([{ pos: () => this.head(V).add(UP5), node: this.tg.node }]);
  }
  head(o) {
    const q = this.sj.o();
    return q ? q.b.head.getWorldPosition(o) : o.set(0, 1.8, 0);
  }
  second() {
    return ['Zoom in', 'Zoom out'][this.zoom1 > 1 ? 1 : 0];
  }
  second2() {
    this.zoom1 = this.zoom1 > 1 ? 1 : 1.9;
    this.au.click();
  }
  idleAct() {
    return this.scout ? 'Hold to observe' : 'Hold to record';
  }
  idleUse() {
    this.rec = true;
  }
  up(s) {
    if (s === 'shoot') this.rec = false;
  }
  tick(dt) {
    // The lens sits at eye level, with both hands on it.
    this.me.h.b.head.getWorldPosition(this.eye.position);
    const ry = this.me.root.rotation.y;
    this.eye.position.x += Math.sin(ry) * 0.12 - (this.scout ? 0 : Math.cos(ry) * 0.13);
    this.eye.position.z += Math.cos(ry) * 0.12 + (this.scout ? 0 : Math.sin(ry) * 0.13);
    this.eye.position.y -= this.scout ? 0.13 : 0.14;
    const c = this.app.finderCam,
      H = this.head(new T.Vector3());
    // The lens follows your body; when you stand still it settles onto the subject
    // if you are roughly facing it, like a real operator's hands would.
    const y = this.me.root.rotation.y,
      dx = H.x - this.x,
      dz = H.z - this.z,
      to = Math.atan2(dx, dz),
      off = wrap(to - y),
      D = Math.hypot(dx, dz);
    if (Math.hypot(this.vx, this.vz) < 0.6) this.me.yaw = to;
    const aim = y + clamp(off, -0.35, 0.35);
    this.ay = (this.ay ?? aim) + wrap(aim - (this.ay ?? aim)) * Math.min(1, dt * 7);
    const ty = Math.atan2(H.y - 0.35 - 1.65, D);
    this.ap = (this.ap ?? ty) + (ty - (this.ap ?? ty)) * Math.min(1, dt * 6);
    c.position.set(this.x + Math.sin(y) * 0.45, 1.65, this.z + Math.cos(y) * 0.45);
    c.lookAt(c.position.x + Math.sin(this.ay), 1.65 + Math.tan(this.ap), c.position.z + Math.cos(this.ay));
    c.fov = 34 / this.zoom1;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    // Framing: how central, and how much of the frame the subject fills.
    V.copy(H).project(c);
    const size = 1.9 / (2 * D * Math.tan((c.fov * Math.PI) / 360)),
      cen = V.z < 1 ? Math.hypot(V.x, V.y * 0.4) : 9;
    this.fr = cen < 0.55 ? clamp(size / 0.42) * clamp(1.5 - cen * 1.2) : 0;
    const ok = this.fr > 0.72;
    this.app.finderNote(ok ? (this.rec ? '● REC' : 'IN FRAME') : cen > 0.55 ? 'TURN TO SUBJECT' : 'GET CLOSER', ok, this.rec);
    if (this.red) this.red.visible = !!this.rec;
    this.got ??= 0;
    // Tight framing gets there sooner, and whoever has the ball is always worth more tape.
    const tight = this.zoom1 > 1 && this.fr > 0.85,
      hot = this.sj.i != null && this.S.ball.owner === this.sj.i;
    if (this.rec && ok) {
      this.got += (dt / 1.7) * (tight ? 1.35 : 1);
      if (hot) this.hotT = (this.hotT || 0) + dt;
    }
    this.left -= (dt / 17) * this.rush;
    this.gauge(this.tg.bar, this.rec && ok ? this.got : this.left);
    if (this.got >= 1) {
      this.got = 0;
      const act = this.hotT > 0.4;
      this.hotT = 0;
      this.hit(
        this.scout ? 'Report filed' : act ? 'Caught them with the ball' : tight ? 'Tight shot' : 'Great shot',
        10 + Math.round(this.left * 9) + (act ? 8 : 0) + (tight ? 4 : 0),
      );
      if (this.scout) this.app.day.scouted = (this.app.day.scouted || 0) + 1;
      this.next();
    } else if (this.left < 0) {
      this.got = 0;
      this.miss(this.scout ? 'Lost track of them' : 'Director moved on');
      this.next();
    }
    this.task(
      `${this.scout ? 'Watch' : 'Shot'}: ${this.sj.n}`,
      ok ? (this.rec ? 'Hold it there' : 'Hold the button') : cen > 0.55 ? 'Turn toward them' : 'Move closer, or zoom in',
    );
    this.ok1 = ok;
    // Walk to the nearest legal spot with a clear view.
    const wx = clamp(H.x, -12, 12);
    this.aim = ok ? null : { x: wx, z: this.live ? 8.6 : clamp(H.z + 4, -5, 8.7), y: 1.4 };
  }
  close() {
    super.close();
    this.app.finderOff();
  }
  status() {
    return `${this.good} ${this.scout ? 'reports' : 'shots'}`;
  }
}
const UP5 = new T.Vector3(0, 0.55, 0);

// ================= BROADCASTER: TELESTRATOR AND HIGHLIGHT REEL ========================
export class Studio extends Board {
  setup() {
    this.host = { ...npcSpec(4), cache: 'anchor', top: this.m.arena.color, headset: 1 };
    super.setup();
    this.title = this.key === 'post' ? 'Highlight reel' : 'Telestrator';
    this.goal = this.key === 'post' ? 'Build tonight’s reel, then draw up the big play.' : 'Draw on the replay so viewers see what you see.';
  }
  result() {
    const n = this.good + this.bad,
      need = this.key === 'post' ? 6 : 4;
    return {
      grade: n ? clamp(Math.round((100 * this.good) / Math.max(n, need)), 0, 100) : 0,
      lines: [
        ['On air', `${this.good}/${Math.max(n, need)}`],
        ['Best streak', this.best],
      ],
    };
  }
  plan() {
    return this.key === 'post' ? ['reel', 'circle', 'play'] : ['circle', 'play', 'circle', 'play'];
  }
  circle() {
    const S = this.S,
      B = this.sim.box(0).concat(this.sim.box(1)),
      best = B.filter(b => b.on).sort((a, b) => b.pts + b.reb + b.ast - (a.pts + a.reb + a.ast))[0] || B[0],
      t = this.sim.box(0).includes(best) || this.sim.teams[0].roster.includes(best.p) ? 0 : 1,
      L = S.lineup[t].map(r => this.m.rosters[t][r]),
      n = pickOne([0, 1, 2, 3, 4]),
      pl = L[n],
      [u, v] = COURT_SPOTS[n],
      A = 3.4 / 2.05,
      ring = path(
        [...Array(13)].map((_, i) => [u + Math.cos(i * 0.5236) * 0.075, v + Math.sin(i * 0.5236) * 0.075 * A]),
        34,
      );
    this.pen.base = (x, W, H) => {
      drawCourt(x, W, H);
      label(x, `Circle ${pl.name}, #${pl.number}`, W / 2, H * 0.93, 58, '#1d2733');
    };
    this.pen.reset();
    this.pen.guide = ring.map(([a, b]) => ({ u: a, v: b, on: 0 }));
    this.task(`Circle number ${pl.number}`);
    // Still looking after a while: the ring shows itself faintly.
    this.pen.guideColor = 'rgba(0,0,0,0)';
    this.after(6, () => !done && (this.pen.guideColor = 'rgba(255,170,40,.55)'));
    L.forEach((p, i) => this.put(p.number, this.m.kits[t].court, ...COURT_SPOTS[i]));
    let done = false;
    this.hands.board(this.v.b.m, (k, a, b) => {
      if (done) return;
      // The guide stays hidden: drawing on the wrong player is a miss.
      this.pen.stroke(k, a, b);
      if (this.pen.done > 0.85) {
        done = true;
        this.hands.pen = null;
        this.hit('Nice spot', 12);
        this.after(0.9, () => this.step());
      }
    });
    this.auto = () => {
      const q = !done && this.pen.next(8),
        at = z => this.v.at(z.u, z.v, 0.01);
      return q && { a: at(q[0]), b: at(q[1]), how: 'trace', path: () => this.pen.guide.filter(z => !z.on).map(at) };
    };
  }
  clips() {
    const L = shuffle(this.S.log.filter(e => e.k === 'score' && e.r != null));
    const out = [];
    for (const e of L) if (out.length < 4 && !out.some(o => o.txt === this.txt(e))) out.push({ e, txt: this.txt(e) });
    const rest = [
      ['Q1', 'Tip-off'],
      ['Q2', 'Buzzer at the half'],
      ['Q3', 'Bench on its feet'],
      ['Q4', 'Final horn'],
    ];
    while (out.length < 4) {
      const [q, t] = rest[out.length];
      out.push({ e: { q: +q[1], c: 100 }, txt: `${q}  ${t}` });
    }
    return out.sort((a, b) => a.e.q - b.e.q || b.e.c - a.e.c).map((c, i) => ({ ...c, i }));
  }
  txt(e) {
    const c = Math.ceil(e.c || 0);
    return `Q${e.q}  ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}  ${e.r != null ? this.m.rosters[e.t][e.r].name.split(' ').pop() + ' ' + (e.kind === 'dunk' ? 'dunk' : e.n === 3 ? 'three' : 'bucket') : ''}`;
  }
  cards(L, slots, head, ok, done) {
    this.pen.base = (x, W, H) => {
      x.fillStyle = '#10161f';
      x.fillRect(0, 0, W, H);
      label(x, head, W / 2, H * 0.09, 52, '#fff');
      slots.forEach(([u, v], i) => {
        x.strokeStyle = '#ffb347';
        x.lineWidth = 6;
        x.setLineDash([16, 12]);
        x.strokeRect((u - 0.112) * W, (1 - v - 0.11) * H, 0.224 * W, 0.22 * H);
        x.setLineDash([]);
        label(x, String(i + 1), u * W, (1 - v) * H, 76, 'rgba(255,179,71,.4)');
      });
    };
    this.pen.reset();
    let left = Math.min(slots.length, L.length);
    slots.forEach(([u, v], i) => {
      const d = this.hands.drop({
        at: this.v.at(u, v, 0.05),
        r: 84,
        put: t => {
          this.hands.remove(d);
          this.hands.remove(t);
          t.obj.position.copy(this.v.at(u, v, 0.05));
          ok(t.data, i);
          if (!--left) this.after(1, done || (() => this.step()));
        },
      });
      d.i = i;
    });
    shuffle(L).forEach((c, i) => {
      const p = this.card(c.l1, c.l2, c.col);
      p.position.copy(this.v.at(0.14 + (i % 4) * 0.24, 0.16 + Math.floor(i / 4) * 0.2, 0.05));
      this.hands.add({ obj: p, grab: true, r: 66, data: c });
    });
    this.auto = () => {
      const d = this.hands.drops[0],
        t = d && this.hands.things.reduce((a, b) => (Math.abs(b.data.i - d.i) < Math.abs(a.data.i - d.i) ? b : a));
      return t && { a: this.hands.where(t, new T.Vector3()), b: this.hands.where(d, new T.Vector3()), how: 'drag' };
    };
  }
  card(a, b, col = '#fff') {
    const c = sign([a, b], 0.72, 0.4, '#223044', col);
    this.v.group.add(c);
    this.mag.push(c);
    return c;
  }
  reel() {
    // The clock on the card gave the answer away. Past Easy you go by the quarter and by memory.
    const easy = !this.app.opt.level,
      L = this.clips().map(c => ({
        i: c.i,
        q: c.e.q,
        l1: easy ? c.txt.slice(0, 9).trim() : c.txt.slice(0, 2),
        l2: c.txt.slice(9).trim() || 'Big play',
      }));
    this.task('Drag the clips into the order they happened');
    this.cards(
      L,
      [0.14, 0.38, 0.62, 0.86].map(u => [u, 0.62]),
      'HIGHLIGHT REEL',
      (d, i) =>
        d.i === i || (!easy && L[i].q === d.q) ? this.hit('Clip in place', 12) : this.miss(`That one goes ${d.i < i ? 'earlier' : 'later'}`),
    );
  }
}
// ================= FRONT OFFICE: THREE STARS OF THE NIGHT ==============================
export class Stars extends Studio {
  setup() {
    super.setup();
    this.title = 'Roster review';
    this.goal = 'Rank tonight’s performers, then file the notes.';
  }
  plan() {
    return ['rank', 'match'];
  }
  rank() {
    const B = [...this.sim.box(0)]
      .sort(
        (a, b) =>
          b.pts +
          b.reb * 1.2 +
          b.ast * 1.5 +
          (b.stl || 0) * 2 +
          (b.blk || 0) * 2 -
          (a.pts + a.reb * 1.2 + a.ast * 1.5 + (a.stl || 0) * 2 + (a.blk || 0) * 2),
      )
      .slice(0, 6);
    const L = B.map((b, i) => ({ i, l1: `#${b.p.number} ${b.p.name.split(' ').pop()}`, l2: `${b.pts}p ${b.reb}r ${b.ast}a` }));
    this.task('Drag your three stars into place', 'Best performance goes first');
    this.cards(
      L,
      [0.24, 0.5, 0.76].map(u => [u, 0.68]),
      'THREE STARS OF THE NIGHT',
      (d, i) =>
        d.i === i
          ? this.hit('Exactly right', 16)
          : Math.abs(d.i - i) < 2
            ? (this.good++, (this.pts += 6), this.ui.toast('Close call'))
            : this.miss('Others did more tonight'),
    );
  }
  result() {
    const n = this.good + this.bad;
    return {
      grade: n ? clamp(Math.round((100 * this.good) / Math.max(n, 6)), 0, 100) : 0,
      lines: [
        ['Good reads', `${this.good}/${n}`],
        ['Budget left', `$${this.app.day.budget ?? 160}k`],
      ],
    };
  }
}
// ---- pre-game and halftime: walk the building with the checkbook ---------------------
const DEPT = [
  {
    k: 'train',
    n: 'Trainer',
    i: '🩺',
    w: 'Ice baths and hydration',
    c: 40,
    fx: a => a.sim.lift(null, 0.08),
    r: 'Fresher legs',
  },
  { k: 'fans', n: 'Fan crew', i: '📣', w: 'Towels on every seat', c: 30, fx: a => (a.day.crowd = (a.day.crowd || 0) + 0.18), r: 'Louder crowd' },
  {
    k: 'box',
    n: 'Box office',
    i: '🎟️',
    w: 'A late ticket offer',
    c: 25,
    fx: a => a.match.arena.setFill((a.day.fill = Math.min(1, a.day.fill + 0.08))),
    r: 'Fuller seats',
  },
  { k: 'coach', n: 'Coach', i: '📋', w: 'A video analyst', c: 35, fx: a => a.sim.shift(0, 0.08), r: 'Better prepared' },
  { k: 'show', n: 'Show crew', i: '💡', w: 'A bigger light show', c: 20, fx: a => (a.day.crowd = (a.day.crowd || 0) + 0.12), r: 'Better show' },
];
export class Rounds extends Floor {
  setup() {
    this.title = this.key === 'pre' ? 'Walk the building' : 'Halftime rounds';
    this.goal = 'Meet your people and fund what they need. One budget all night.';
    this.target = 5;
    this.app.day.budget ??= 160;
    this.floor(new Actor(coachSpec(1, 0x20304a)), { x: 0, z: 6 });
    if (this.key === 'pre') {
      this.app.poseClear();
      this.app.poseWarmup();
    }
    const cs = new T.Group();
    add(cs, rbox(0.42, 0.28, 0.1, 0.02), M(0x4a2f1c, 0.45), 0, -0.05, 0.06);
    add(cs, rbox(0.14, 0.03, 0.03, 0.01), M(0xd8b45a, 0.3, 0.8), 0, 0.11, 0.06);
    this.carry(cs);
    const P = shuffle([
      [-11, 8.7],
      [-5, 8.8],
      [6, 8.8],
      [12, 8.7],
      [15.1, 0],
    ]);
    this.people1 = DEPT.map((d, i) => {
      const [x, z] = P[i],
        a = this.person(50 + i * 7, x, z, x > 14 ? -Math.PI / 2 : Math.PI, { top: [0xf4f4f0, this.m.arena.color, 0x2b4f86, 0x1d2533, 0x20242c][i] });
      a.play(['fold', 'wave', 'talk', 'board', 'point'][i]);
      const q = { ...d, a, ask: Math.round((d.c * (0.8 + Math.random() * 0.5)) / 5) * 5 };
      q.s = this.spot({
        x: x > 14 ? x - 1 : x,
        z: x > 14 ? z : z - 1,
        fx: x > 14 ? 1 : 0,
        fz: x > 14 ? 0 : 1,
        r: 1.3,
        y: 2.3,
        label: () => (q.ok ? null : !q.met ? 'Say hello' : 'Hold to sign the check'),
        tap: () => {
          q.met = 1;
          a.play('talk');
          this.act('talk', 0.8);
          this.pins();
        },
        hold: () => (q.met ? { t: 1.6, green: 1, w: 0.12, pose: 'serve', done: (p, ok) => this.pay(q, p, ok) } : null),
      });
      return q;
    });
    this.pins();
  }
  pay(q, p, ok) {
    const amt = Math.round((q.ask * p) / 0.8 / 5) * 5,
      D = this.app.day;
    if (amt > D.budget) return this.miss('That is more than you have left');
    if (p < 0.4) return this.ui.toast('Write a proper number');
    D.budget -= amt;
    q.ok = 1;
    q.a.play(ok ? 'fistpump' : 'fold');
    q.fx(this.app);
    this.au.cash();
    ok ? this.hit(`${q.r}, $${amt}k`, 16) : this.miss(p > 0.9 ? `Overpaid: $${amt}k for a $${q.ask}k job` : `Underfunded at $${amt}k`);
    this.pins();
    if (this.people1.every(z => z.ok)) this.after(1.4, () => (this.fin = true));
  }
  pins() {
    this.ui.pinSet(
      this.people1
        .filter(q => !q.ok)
        .map(q => ({
          pos: new T.Vector3(q.a.root.position.x, 2.45, q.a.root.position.z),
          icon: q.i,
          label: q.met ? `${q.w}: $${q.ask}k` : q.n,
          cls: q.met ? 'hot' : 'area',
        })),
    );
  }
  // Everybody asks for a bit more than they need.
  second() {
    const q = this.people1.find(z => z.s === this.at);
    return q && q.met && !q.ok && !q.hag ? 'Haggle' : null;
  }
  second2() {
    const q = this.people1.find(z => z.s === this.at);
    if (!q || q.hag || !q.met || q.ok) return;
    q.hag = 1;
    this.quiz({ k: 'time', title: `“$${q.ask}k is the best I can do”`, label: 'Counter', n: 2, t: 8, pose: 'talk' }, ok => {
      q.ask = Math.max(5, Math.round((q.ask * (ok ? 0.75 : 1.1)) / 5) * 5);
      q.a.play(ok ? 'fistpump' : 'fold');
      this.ui.toast(ok ? `Deal: $${q.ask}k` : `You annoyed them: $${q.ask}k now`, ok ? 'good' : 'bad');
      this.pins();
    });
  }
  tick() {
    const L = this.people1.filter(q => !q.ok && (q.ask <= this.app.day.budget || !q.met)).sort((a, b) => this.dist(a.s) - this.dist(b.s));
    this.aim = L[0]?.s;
    this.task(L.length ? 'Walk over and hear them out' : 'The money is spent', 'Skip anyone you would rather not fund');
  }
  status() {
    return `$${this.app.day.budget}k left`;
  }
  result() {
    return {
      grade: clamp(Math.round((100 * this.good) / 4) - this.bad * 6, 0, 100),
      lines: [
        ['Funded well', this.good],
        ['Off the mark', this.bad],
        ['Budget left', `$${this.app.day.budget}k`],
      ],
    };
  }
}
