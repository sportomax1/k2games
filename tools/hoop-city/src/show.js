// The show around the game: posing the real players for huddles and warm-ups,
// line-up introductions, commentary and sound for match events, celebrations.
import * as T from 'three';
import { teams, abbr, hoops } from './data.js';
import { clamp, lerp } from './anim.js';
import { HEAT, heat } from './ballfx.js';

const V = new T.Vector3();

export const showMixin = {
  pose(mode, fn) {
    const S = this.sim.S;
    if (this.running()) return;
    this.poseClear();
    this.posed = { mode, s: S.pl.map(p => [p.x, p.z, p.ang, p.y]), b: { ...S.ball } };
    S.pl.forEach(p => {
      p.act = null;
      p.vx = p.vz = p.y = 0;
    });
    fn(S);
  },
  running() {
    return this.day.live && !['break', 'idle', 'final'].includes(this.sim.S.phase);
  },
  poseIdle() {
    this.pose('idle', S => {
      S.pl.forEach((p, i) => {
        p.x = 60 + i;
        p.z = 60;
      });
      this.match.showRefs = false;
      this.match.hideBall = true;
      this.match.staff.forEach(s => (s.root.visible = false));
    });
  },
  poseHuddle() {
    this.pose('huddle', S => {
      S.pl.forEach((p, i) => {
        const k = i % 5,
          a = (k - 2) * 0.42;
        if (i < 5) {
          p.x = -7.4 + Math.sin(a) * 1.75;
          p.z = -6.75 - Math.cos(a) * 1.35;
          p.ang = Math.atan2(-7.4 - p.x, -6.5 - p.z);
          this.match.over[i] = { a: ['hips', 'clap', 'fold', 'hips', 'drink'][k] };
          this.match.showRefs = false;
        } else {
          p.x = 6.5 + Math.sin(a) * 1.7;
          p.z = -7 - Math.cos(a) * 1.2;
          p.ang = Math.atan2(6.5 - p.x, -6.5 - p.z);
        }
      });
      this.match.hideBall = true;
    });
  },
  poseWarmup(user) {
    this.pose('warm', S => {
      if (user) {
        // 2: the whole team is busy with its own warm-up.
        for (let i = 0; i < (user === 2 ? 5 : 1); i++) S.pl[i].x = S.pl[i].z = 60;
      }
      this.posed.user = user;
      if (user) this.match.showRefs = false;
      this.match.hideBall = !user;
    });
  },
  poseClear() {
    const P = this.posed;
    if (!P) return;
    this.sim.S.pl.forEach((p, i) => {
      [p.x, p.z, p.ang, p.y] = P.s[i];
      p.vx = p.vz = 0;
    });
    this.posed = null;
    const m = this.match;
    m.showRefs = this.opt.refs;
    m.hideBall = false;
    m.over = {};
    m.staff.forEach(s => (s.root.visible = true));
    m.cutTo = 1;
  },
  poseTick(dt) {
    // layup lines: a moving loop past each rim
    if (this.posed?.mode !== 'warm') return;
    this.sim.S.pl.forEach((p, i) => {
      if (this.posed.user && i < (this.posed.user === 2 ? 5 : 1)) return;
      const d = i < 5 ? (this.posed.user ? -1 : 1) : this.posed.user ? -1 : -1,
        u = (this.time * 0.085 + i * 0.2 + (i > 4 ? 0.1 : 0)) % 1,
        Q = [
          [3, 5.4],
          [7, 4.4],
          [11.4, 1],
          [12, -2],
          [8, -5],
          [3.4, -5.6],
          [1.6, 0],
          [3, 5.4],
        ],
        k = u * 7,
        j = Math.floor(k),
        f = k - j,
        x = lerp(Q[j][0], Q[j + 1][0], f) * d,
        z = lerp(Q[j][1], Q[j + 1][1], f);
      p.vx = clamp((x - p.x) / Math.max(dt, 0.001), -5, 5);
      p.vz = clamp((z - p.z) / Math.max(dt, 0.001), -5, 5);
      p.x = x;
      p.z = z;
      const a = Math.atan2(p.vx, p.vz);
      p.ang += Math.atan2(Math.sin(a - p.ang), Math.cos(a - p.ang)) * Math.min(1, dt * 7);
    });
  },
  introTick(dt) {
    const I = this.intro;
    const m = this.match;
    const S = this.sim.S;
    const A = m.arena;
    if (I.i === -1) {
      I.i = 0;
      I.k = -1;
      const styles = ['spotlight', 'broadcast', 'quick'];
      I.style = this.opt.introStyle === 'variety' ? styles[Math.floor(Math.random() * 3)] : this.opt.introStyle;
      I.gap = I.style === 'quick' ? 0.42 : this.opt.intro === 'full' ? 2.5 : 1.55;
      if (I.style === 'spotlight') A.spots(1);
      A.boardLock = m.boardLock = 1;
      A.board({ big: 'STARTING FIVE', line: teams[m.clubs[0]][1] });
      this.audio.loop('hype', 112);
      // The full version meets the visitors first, standing in line across the floor.
      I.vis = this.opt.intro === 'full' && I.style !== 'quick' ? 3.6 : 0;
      I.t = -I.vis;
      if (I.vis) {
        this.comms.say(`Good evening, everybody! First, the visitors. ${teams[m.clubs[1]][1]}.`, 'pa', 3, 4);
        this.ui.big('The visitors', teams[m.clubs[1]][1], 2600);
      }
      S.pl.forEach((p, i) => {
        if (i > 4) {
          p.x = 5.5 + (i - 5) * 1.1;
          p.z = -6.6;
          p.ang = 0;
        } else {
          p.x = -9;
          p.z = 60;
        }
      });
      m.hideBall = true;
    }
    I.t += dt;
    if (I.t < 0) {
      const u = 1 + I.t / I.vis,
        x = lerp(5.2, 10.2, u);
      S.pl.forEach((p, i) => {
        if (i > 4 && u > (i - 5) * 0.17 + 0.05) m.over[i] ??= { a: ['wave', 'fistpump', 'clap', 'armsout', 'chest'][i - 5] };
      });
      m.camera(this.stage.camera, dt, this.sim, { mode: 'Custom', cut: u < 0.02, pose: [[x + 0.5, 1.5, -2.9], [x, 1.35, -6.6], 40, 5] });
      return;
    }
    if (!I.said) {
      I.said = 1;
      I.t = Math.max(I.t, 0);
      I.first = 1;
      for (let i = 5; i < 10; i++) delete m.over[i];
      this.comms.say(`And now... your starting five... for ${teams[m.clubs[0]][1]}!`, 'pa', 3, 3);
    }
    const D = I.gap;
    const k = Math.min(5, Math.floor(I.t / D));
    const fresh = k !== I.k && k < 5;
    if (fresh) {
      I.k = k;
      const p = this.rosters[this.sel.mine][k];
      if (I.style === 'quick') {
        if (!k) this.ui.big('Starting five', teams[m.clubs[0]][1], 2600);
      } else this.third(p.number, p.name, `${p.pos}${p.style ? '  ·  ' + p.style.toLowerCase() : ''}`, m.kits[0].court, D * 960);
      A.cheer(0.9, 1.4);
      if (this.opt.intro === 'full' && I.style !== 'quick')
        this.comms.say(
          `${{ PG: 'At point guard', SG: 'At shooting guard', SF: 'At small forward', PF: 'At power forward', C: 'And at center' }[p.pos] || 'Next'}, number ${p.number}... ${p.name}!`,
          'pa',
          1,
          2.6,
        );
      this.audio.boom();
    }
    S.pl.forEach((p, i) => {
      if (i > k || i > 4 || I.t > 90) return;
      const u = clamp((I.t - i * D) / 1.05);
      const nx = lerp(-13.5, -2.6 + i * 1.3, 1 - Math.pow(1 - u, 1.6));
      p.vx = (nx - p.x) / Math.max(dt, 0.001);
      p.vz = 0;
      if (Math.abs(p.vx) > 9) p.vx = 0;
      p.x = nx;
      p.z = lerp(0, 1.6, u);
      p.ang = u < 1 ? Math.PI / 2 - 0.1 : 0;
      if (u >= 1) {
        p.vx = 0;
        m.over[i] ??= { a: ['flex', 'fistpump', 'armsout', 'chest', 'clap'][i] };
      }
    });
    const a = clamp(k, 0, 4);
    const fx = -2.6 + a * 1.3;
    const first = I.first;
    I.first = 0;
    let pose = [[fx + 1.7 + Math.sin(I.t) * 0.3, 1.45, 6.1], [fx, 1.25, 1.6], 40, 3.4];
    let cut = first;
    if (I.style === 'broadcast') {
      // Courtside portrait, tracking the player in, with a hard cut between players.
      const p = S.pl[a];
      const x = Math.min(p.x, fx);
      pose = [[x + 1.05 + (I.t % D) * 0.12, 1.62, p.z + 2.7], [x, 1.5, p.z], 34, 9];
      cut = first || fresh;
    } else if (I.style === 'quick') pose = [[Math.sin(I.t * 0.5) * 2, 2.1, 9.4], [0, 1.2, 1], innerHeight > innerWidth ? 62 : 40, 3];
    m.camera(this.stage.camera, dt, this.sim, { mode: 'Custom', cut, pose });
    if (I.t > 5 * D + (I.style === 'quick' ? 1.2 : 0.5)) {
      this.intro = null;
      A.spots(0);
      A.boardLock = m.boardLock = 0;
      m.over = {};
      m.hideBall = false;
      m.cutTo = 1;
      this.th?.remove();
      this.audio.stopLoop();
      S.pl.forEach(p => (p.vx = p.vz = 0));
      this.tip();
    }
  },
  call(e) {
    // sound, captions and replays for match events
    const S = this.sim.S,
      A = this.audio,
      near = !this.venue,
      H = this.match.homeT,
      P = e.p != null && S.pl[e.p] ? this.sim.info(S.pl[e.p]) : null,
      msg =
        this.opt.messages &&
        near &&
        ![
          'gm',
          'operations',
          'security',
          'tickets',
          'cfo',
          'maintenance',
          'marketing',
          'vendor',
          'bartender',
          'logistics',
          'custodian',
          'scout',
        ].includes(this.shift?.role);
    this.feelEvent(e);
    if (near) {
      if (e.k === 'pass') A.whoosh();
      if (e.k === 'catch') A.catch();
      if (e.k === 'steal') A.snatch();
      if (e.k === 'streak' && Math.abs(e.run) <= 3) e.run >= 2 ? A.warm(e.run > 2) : e.run <= -2 && A.cold();
      const ear = this.match.ear(this.match.ball.position);
      if (e.k === 'bounce') A.bounce(e.v ?? 0.5, ear);
      if (e.k === 'swish') e.dunk ? A.jam(1, ear) : A.swish(e.clean ?? 1, ear);
      if (e.k === 'rim') e.v >= 1 ? A.jam(0.7, ear) : A.rim(e.v ?? 0.6, ear);
      if (e.k === 'board') A.board(e.v ?? 0.6, ear);
      if (e.k === 'move') A.squeak(0.8, ear);
      if (!this.sim.pick) {
        if (e.k === 'shot' && e.team !== 1 - H && e.three && e.T > 0.8) A.hush(S.clock < 30 ? 1.3 : 0.8);
        if (e.k === 'ankle' || e.k === 'poster') A.gasp(1);
      }
      if (['foul', 'violation', 'timeout'].includes(e.k)) A.whistle();
      if (e.k === 'block') {
        A.boom();
        if (e.chase && !this.sim.pick) A.gasp(0.8);
      }
      if (e.k === 'score') {
        const hm = e.team === H,
          big = e.kind === 'dunk' || e.pts === 3;
        if (!this.sim.pick) hm ? A.roar(big ? 1 : 0.55) : A.aww();
      }
    }
    if (e.k === 'score' && msg) {
      const st = this.sim.st(S.pl[e.p]),
        a = e.ast != null && e.ast >= 0 && S.pl[e.ast] ? `, assist ${this.sim.info(S.pl[e.ast]).name.split(' ').pop()}` : '';
      if (e.kind !== 'ft')
        this.third(
          P.number,
          P.name,
          `${e.kind === 'dunk' ? 'Dunk' : e.pts === 3 ? 'Three-pointer' : this.sim.pick && e.pts === 2 ? 'Two-pointer' : e.kind === 'layup' ? 'Layup' : 'Jumper'}  ·  ${st.pts} pts${a}`,
          this.match.kits[e.team].court,
        );
      const big = e.poster >= 0 || e.late,
        now = this.time;
      if (
        this.opt.replay &&
        !this.cine.on?.long &&
        this.shift &&
        ['player', 'team', 'watch', 'coach'].includes(this.shift.role) &&
        // Not every time down the floor: the special ones, and now and then a good one.
        (big || (now - (this.repAt ?? -99) > 40 && ((e.kind === 'dunk' && Math.random() < 0.7) || (e.pts === 3 && S.clock < 12))))
      )
        setTimeout(() => {
          if (!this.ui.modal && this.day.live && S.phase !== 'live' && !this.match.rep && S === this.sim.S && !this.venue && this.match.replay(3.6))
            this.repAt = this.time;
        }, 1000);
    }
    if (near && this.day.live && !this.sim.pick) this.comms.event(e);
    if (!msg) {
      if (e.k === 'final') this.finalHorn();
      return;
    }
    if (e.k === 'streak') {
      // Everyone hears about a hot hand; cold spells are only called for your own side.
      const L = HEAT[heat(e.run)];
      const last = P.name.split(' ').pop();
      const mine = S.pl[e.p].t === 0;
      if (L && Math.abs(e.run) <= 3 && (e.run > 0 || mine))
        this.ui.toast(`${L.icon} ${last}: ${L.name.toLowerCase()}`, e.run > 0 && mine ? 'good' : '');
      if (e.was >= 3 && e.run < 0 && mine) this.ui.toast(`${last} cools off`);
    }
    if (e.k === 'foul') this.ui.toast(`Foul on ${P ? P.name.split(' ').pop() : 'the defense'}`);
    if (e.k === 'fouledout') this.ui.toast(`${P?.name || 'Player'} has fouled out`, 'bad');
    if (e.k === 'violation')
      this.ui.toast(
        {
          travel: 'Traveling',
          '3sec': 'Three seconds',
          shot: 'Shot-clock violation',
          shotclock: 'Shot-clock violation',
          backcourt: 'Backcourt violation',
          oob: 'Out of bounds',
        }[e.type] || 'Violation',
      );
    if (e.k === 'takeback') this.ui.toast('Take it back past the arc first');
    if (e.k === 'block') this.ui.toast(`Blocked by ${P.name.split(' ').pop()}`, S.pl[e.p].t === 0 ? 'good' : '');
    if (e.k === 'steal') this.ui.toast(`Steal, ${P.name.split(' ').pop()}`, S.pl[e.p].t === 0 ? 'good' : '');
    if (e.k === 'timeout' && this.shift?.role !== 'coach') this.ui.toast('Timeout');
    if (e.k === 'sub' && e.team === 0) this.ui.toast(`Sub: ${this.match.rosters[0][e.in].name.split(' ').pop()} in`);
    if (e.k === 'period') {
      A.horn();
      this.ui.big(
        e.half ? 'Halftime' : `End of ${this.match.per(this.sim).toLowerCase()}`,
        `${abbr(this.match.clubs[H])} ${S.score[H]}, ${abbr(this.match.clubs[1 - H])} ${S.score[1 - H]}`,
        2600,
      );
    }
    if (e.k === 'final') this.finalHorn();
  },
  // Big moments you can feel. On the court it is your own hands; elsewhere only the building shakes.
  feelEvent(e) {
    const S = this.sim.S,
      I = this.input,
      R = this.shift?.role,
      mine = hoops(R) && !this.roving;
    if (e.k === 'period' || e.k === 'final') return I.feel('horn');
    if (this.venue) return;
    if (!mine) {
      if (e.k === 'score' && e.kind === 'dunk' && ['fan', 'coach', 'referee', 'mascot', 'cheer', 'hype'].includes(R)) I.feel('bump');
      if (e.k === 'foul' && R === 'referee') I.feel('whistle');
      return;
    }
    // Which person on this couch the player belongs to, if any.
    const who = p => (p == null || !S.pl[p] ? null : this.sim.humans.find(u => S.pl[S[u.k]] === S.pl[p]));
    const at = (p, name) => {
      const u = who(p);
      if (u) I.feel(name, u.n);
      return u;
    };
    if (e.k === 'score') at(e.p, e.kind === 'dunk' ? 'dunk' : e.pts === 3 ? 'three' : 'swish') || (e.ast >= 0 && at(e.ast, 'good'));
    else if (e.k === 'catch' || e.k === 'rebound') at(e.p, e.k === 'catch' ? 'catch' : 'bump');
    else if (e.k === 'steal' || e.k === 'block') {
      at(e.p, e.k);
      if (e.on != null) at(e.on, 'bad');
    } else if (e.k === 'foul') at(e.p, 'whistle');
    else if (e.k === 'miss') at(e.p, 'rim');
    else if (e.k === 'streak' && Math.abs(e.run) <= 3) at(e.p, e.run > 2 ? 'fire' : e.run === 2 ? 'warm' : e.run <= -2 ? 'nope' : '');
  },
  // The last seconds: the shot clock ticks, and a close finish has a heartbeat.
  pulseTick(dt) {
    const S = this.sim.S,
      mine = hoops(this.shift?.role) && !this.roving;
    if (!mine || S.phase !== 'live' || this.match.rep) return;
    const s = Math.ceil(Math.min(this.opt.shotClock ? S.shot : 99, S.clock));
    if (s !== this.lastS && s <= 5 && s > 0) this.audio.tick();
    this.lastS = s;
    this.beatT = (this.beatT || 0) - dt;
    if (S.q >= (this.sim.o.format === 'halves' ? 2 : 4) && S.clock < 20 && Math.abs(S.score[0] - S.score[1]) <= 4 && this.beatT <= 0) {
      this.beatT = 0.55 + S.clock * 0.02;
      this.audio.thump();
      this.input.feel('beat');
    }
  },
  finalHorn() {
    const S = this.sim.S,
      m = this.match,
      w = S.score[0] > S.score[1] ? 0 : 1;
    this.audio.horn();
    this.ui.big('Final', `${teams[m.clubs[w]][1]} win ${S.score[w]}–${S.score[1 - w]}`, 2600);
    this.comms.say(`That is the game! ${teams[m.clubs[w]][1]} win it, ${S.score[w]} to ${S.score[1 - w]}.`, 'pbp', 3, 5);
    this.comms.say(`Thank you for coming. Please drive home safely.`, 'pa', 0, 14);
    S.pl.forEach(
      (p, i) =>
        (m.over[i] = {
          a: p.t === w ? ['jumpjoy', 'handsup', 'fistpump', 'chest', 'clap'][i % 5] : ['dejected', 'hips', 'dejected', 'clap', 'fold'][i % 5],
        }),
    );
    if (w === m.homeT) {
      m.arena.cheer(1.1, 6);
      this.party();
    }
  },
  party() {
    if (this.confetti) return;
    const n = this.q === 'low' ? 160 : 520,
      g = new T.InstancedMesh(new T.PlaneGeometry(0.09, 0.06), new T.MeshBasicMaterial({ side: T.DoubleSide }), n),
      P = [...Array(n)].map(() => [
        (Math.random() - 0.5) * 26,
        9 + Math.random() * 9,
        (Math.random() - 0.5) * 15,
        Math.random() * 6,
        1 + Math.random() * 1.6,
      ]),
      M = new T.Matrix4(),
      E = new T.Euler(),
      Q = new T.Quaternion(),
      col = [0xffffff, 0xffd34d, this.match.arena.color];
    P.forEach((_, i) => g.setColorAt(i, new T.Color(col[i % 3])));
    g.frustumCulled = false;
    const grp = this.match.group;
    grp.add(g);
    let t = 0;
    this.confetti = dt => {
      t += dt;
      P.forEach((p, i) => {
        if (p[1] > 0.02) {
          p[1] -= p[4] * dt;
          p[0] += Math.sin(t * 2 + p[3]) * dt * 0.6;
        }
        E.set(p[1] > 0.03 ? t * 3 + p[3] : Math.PI / 2, p[3] + (p[1] > 0.03 ? t * 2 : 0), 0);
        Q.setFromEuler(E);
        M.compose(V.set(p[0], Math.max(0.02, p[1]), p[2]), Q, new T.Vector3(1, 1, 1));
        g.setMatrixAt(i, M);
      });
      g.instanceMatrix.needsUpdate = true;
      if (t > 26 || this.match?.group !== grp) {
        g.removeFromParent();
        g.geometry.dispose();
        this.confetti = null;
      }
    };
  },
};
