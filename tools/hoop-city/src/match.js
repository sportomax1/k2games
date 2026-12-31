// Presents the simulation: players, officials, benches, ball, cameras, replay.
import { BallFX } from './ballfx.js';
import * as T from 'three';
import { Arena, makeBall, COURT } from './arena.js';
import { Human } from './human.js';
import { Animator, clamp, lerp } from './anim.js';
import { Actor, refSpec, boss, npc } from './people.js';
import { abbr, kit, look, tall } from './data.js';
import { C } from './sim.js';

const UP = new T.Vector3(0, 1, 0),
  V = new T.Vector3(),
  V2 = new T.Vector3(),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const CAMS = ['Broadcast', 'Baseline', 'High', 'Sideline', 'Follow', 'Overhead'];
const CELEB = {
  jump3: ['threes', 'shush', 'fistpump'],
  dunk: ['flex', 'chest', 'fistpump'],
  layup: ['fistpump', 'chest'],
  jump: ['fistpump', 'shush'],
  hook: ['fistpump'],
};

export class Match {
  // cfg: {home, away (club idx), side: 0 home / 1 away (user club), venue, colors:{idx:hex}, rosters, quality}
  constructor(cfg, stage) {
    this.cfg = cfg;
    this.stage = stage;
    this.group = new T.Group();
    this.q = cfg.quality;
    const mine = cfg.side ? cfg.away : cfg.home,
      opp = cfg.side ? cfg.home : cfg.away;
    this.clubs = [mine, opp];
    this.homeT = cfg.side ? 1 : 0;
    const floorTeam = cfg.venue ?? cfg.home;
    const cu = i => cfg.colors?.[i];
    this.kits = [0, 1].map(t => kit(this.clubs[t], t !== this.homeT, cu(this.clubs[t])));
    const fk = kit(floorTeam, false, cu(floorTeam));
    this.arena = new Arena({ team: floorTeam, color: fk.court, accent: fk.accent, quality: cfg.quality });
    this.group.add(this.arena.group);
    this.ball = makeBall();
    this.group.add(this.ball);
    this.fx = new BallFX(this.group);
    this.men = new Map();
    this.on = new Array(10).fill(null);
    this.ringMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { c: { value: new T.Color(0x45d6ff) }, t: { value: 0 }, e: { value: 1 } },
      vertexShader: 'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;uniform vec3 c;uniform float t,e;void main(){float r=length(v)*2.,a=atan(v.y,v.x)/6.2832+.5;float k=smoothstep(.74,.78,r)*(1.-smoothstep(.9,.94,r));float g=smoothstep(.9,.4,abs(r-.84)*4.)*.0;float d=step(a,e);gl_FragColor=vec4(mix(c*.35,c*1.4,d),k*.95+g);}',
    });
    this.ring = new T.Mesh(new T.PlaneGeometry(1.35, 1.35), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.015;
    this.ring.renderOrder = 1;
    this.group.add(this.ring);
    this.ring2 = this.ring.clone();
    this.ring2.material = this.ringMat.clone();
    this.ring2.material.uniforms.c.value.set(0xffa02e);
    this.ring2.visible = false;
    this.group.add(this.ring2);
    this.arrow = new T.Mesh(new T.ConeGeometry(0.12, 0.2, 4), new T.MeshBasicMaterial({ color: 0x45d6ff }));
    this.arrow.rotation.x = Math.PI;
    this.group.add(this.arrow);
    const blobC = document.createElement('canvas');
    blobC.width = blobC.height = 64;
    const bx = blobC.getContext('2d'),
      bg = bx.createRadialGradient(32, 32, 0, 32, 32, 32);
    bg.addColorStop(0, 'rgba(0,0,0,.55)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    bx.fillStyle = bg;
    bx.fillRect(0, 0, 64, 64);
    this.blobM = new T.MeshBasicMaterial({ map: new T.CanvasTexture(blobC), transparent: true, depthWrite: false });
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), this.blobM, 14);
    this.blobs.frustumCulled = false;
    this.blobs.position.y = 0.008;
    this.group.add(this.blobs);
    this.refs = [];
    this.staff = [];
    this.rec = [];
    this.over = {};
    this.camMode = 'Broadcast';
    this.cam = { p: new T.Vector3(0, 9, 24), l: new T.Vector3(0, 1, 0), f: 40 };
    this.zoom = 1;
    this.lift = 1;
    this.t = 0;
    this.ds = new Array(10).fill(1);
  }
  // Characters are built in slices so a loading bar can move.
  *build(rosters) {
    this.rosters = rosters;
    for (let t = 0; t < 2; t++)
      for (let i = 0; i < 5; i++) {
        this.man(t, i);
        yield;
      }
    for (let i = 0; i < 3; i++) {
      const r = new Actor(refSpec(i));
      r.at(-3 + i * 3, i ? 8.3 : -0.2);
      this.refs.push(r);
      this.group.add(r.root);
      yield;
    }
    for (let t = 0; t < 2; t++) {
      const c = new Actor(boss(t, [0x1d2533, 0x3a3f4a][t], this.clubs[t]));
      c.at((t ? 1 : -1) * 6.6, -8.3, 0);
      this.staff.push(c);
      this.group.add(c.root);
      yield;
    }
    const n = { high: 7, med: 4, low: 0 }[this.q];
    for (let t = 0; t < 2; t++)
      for (let i = 0; i < n; i++) {
        this.man(t, 5 + i).h.root.traverse(o => {
          o.layers.disable(1);
          o.castShadow = false;
        });
        yield;
      }
    if (this.q !== 'low')
      for (let i = 0; i < 3; i++) {
        const s = npc(40 + i, { top: 0x20242c });
        s.at(-1.6 + i * 1.6, -9.72);
        s.a.seated = true;
        s.a.seat = 0.5;
        s.play('desk');
        this.staff.push(s);
        this.group.add(s.root);
        yield;
      }
  }
  man(t, r) {
    const k = t * 20 + r;
    let m = this.men.get(k);
    if (m) return m;
    const club = this.clubs[t],
      p = this.rosters[t][r],
      L = look(club, r, p.pos),
      K = this.kits[t],
      h = new Human({
        ...L,
        headband: L.headband ? K.alt : null,
        uniform: { ...K, team: abbr(club) },
        name: p.name.split(' ').pop(),
        number: p.number,
        shoeAccent: K.alt === 0xf4f4f4 ? K.main : K.alt,
      });
    h.root.traverse(o => o.layers.enable(1));
    m = { h, a: new Animator(h), t, r, ang: 0, seat: null };
    m.a.seat = 0.5;
    this.group.add(h.root);
    this.men.set(k, m);
    return m;
  }
  heights(t) {
    return this.rosters[t].map((p, r) => tall(look(this.clubs[t], r, p.pos)));
  }
  // Remember where everybody was before a step of the simulation. The picture is drawn somewhere
  // between two steps, so motion stays even at any refresh rate.
  mark(sim) {
    const S = sim.S,
      b = S.ball;
    this.was = { pl: S.pl.map(p => [p.x, p.y, p.z, p.ang, p.act]), b: [b.x, b.y, b.z, b.mode, b.owner, b.f] };
  }
  between(f, S, u) {
    const w = this.was;
    if (!w || u >= 1 || w.pl.length !== f.pl.length) return;
    f.pl.forEach((p, i) => {
      const [x, y, z, a, act] = w.pl[i];
      if (Math.hypot(p.x - x, p.z - z) > 0.6) return;
      p.x = lerp(x, p.x, u);
      p.y = lerp(y, p.y, u);
      p.z = lerp(z, p.z, u);
      p.a = a + wrap(p.a - a) * u;
      if (act === p.act) p.at -= (1 - u) / 60;
    });
    const [x, y, z, m, o, bf] = w.b,
      b = S.ball;
    if (m !== b.mode || o !== b.owner || Math.hypot(b.x - x, b.y - y, b.z - z) > 0.9) return;
    f.b.x = lerp(x, f.b.x, u);
    f.b.y = lerp(y, f.b.y, u);
    f.b.z = lerp(z, f.b.z, u);
    if (f.b.f > bf) f.b.f = lerp(bf, f.b.f, u);
  }
  capture(sim) {
    const S = sim.S,
      b = S.ball,
      late = b.mode === 'pass' && b.ps?.tm < 0, // still leaving the passer's hands
      own = late ? b.ps.from : b.owner;
    return {
      t: S.t,
      ph: S.phase,
      poss: S.poss,
      b: {
        x: b.x,
        y: b.y,
        z: b.z,
        m: late ? 'held' : b.mode,
        o: own,
        to: b.mode === 'pass' ? b.ps?.to : null,
        lf: b.mode === 'pass' ? b.ps.T - b.ps.tm : 9,
        s: b.side,
        f: b.f,
        lo: b.low ? 1 : 0,
      },
      pl: S.pl.map((p, i) => ({
        t: p.t,
        r: p.r,
        x: p.x,
        y: p.y,
        z: p.z,
        a: p.ang,
        vx: p.vx,
        vz: p.vz,
        act: p.act,
        at: p.at,
        o: p.o.r != null || p.o.c != null ? { ...p.o } : p.o,
        d: S.phase === 'live' && p.t !== S.poss && (p.on || i === S.active) ? 1 : 0,
        ov: this.over[i],
        off: p.off ? 1 : 0,
      })),
    };
  }
  apply(f, dt, snapBall) {
    const seen = new Set();
    f.pl.forEach((p, i) => {
      const m = this.man(p.t, p.r);
      // Not playing this one: they watch from the bench.
      if (p.off) return void (this.on[i] = m);
      seen.add(m);
      if (this.on[i] !== m) {
        this.on[i] = m;
        m.h.root.traverse(o => {
          o.layers.enable(1);
          if (o.isSkinnedMesh && o.name !== 'brow') o.castShadow = true;
        });
        m.seat = null;
        m.a.seated = false;
        m.a.stop(); // a substitute must not run on in the seated pose
      }
      const R = m.h.root;
      R.visible = true;
      R.position.set(p.x, p.y, p.z);
      // Turn the body rather than snapping it round, except after a cut.
      const cut = Math.hypot(p.x - (m.px ?? 99), p.z - (m.pz ?? 99)) > 0.8,
        w = wrap(p.a - R.rotation.y) * (cut ? 1 : 1 - Math.exp(-dt * 16));
      m.px = p.x;
      m.pz = p.z;
      const ya = (R.rotation.y = wrap(R.rotation.y + w));
      const c = Math.cos(ya),
        s = Math.sin(ya),
        a = m.a;
      a.y = p.y;
      a.stance = p.d ? 'def' : f.ph === 'live' || f.ph === 'ft' ? 'ready' : 'idle';
      const mine = f.b.o === i;
      // Hands go out to meet a pass, a rebound or a blocked shot before it arrives.
      const near =
        f.b.to === i
          ? clamp((0.34 - f.b.lf) / 0.16)
          : p.act === 'rebound' || p.act === 'block' || p.act === 'contest' || p.act === 'jumpball'
            ? 0.9
            : 0;
      if (near > 0 && f.b.o < 0 && f.b.m !== 'net' && f.b.m !== 'dead') {
        const dx = f.b.x - p.x,
          dz = f.b.z - p.z,
          D = Math.hypot(dx, dz, f.b.y - p.y - 1.5);
        if (D < (f.b.to === i ? 5 : 1.35)) {
          const q = Math.min(1, 0.82 / Math.max(0.01, D));
          const ry = lerp(1.5, f.b.y - p.y, q < 1 ? q : 1);
          a.reach = { x: (dx * c - dz * s) * q, y: Math.max(0.5, ry), z: Math.max(0.12, (dx * s + dz * c) * q), w: near };
        }
      }
      a.dribble = null;
      if (mine && f.b.m === 'dribble') {
        this.ds[i] += clamp(f.b.s - this.ds[i], -dt * 6, dt * 6);
        a.dribble = { f: f.b.f, side: this.ds[i] >= 0 ? 1 : -1, x: Math.max(0.05, Math.abs(this.ds[i])), low: f.b.lo };
      } else this.ds[i] = f.b.s;
      if (p.act) {
        a.action = p.act;
        a.at = p.at - dt;
        a.opt = p.o;
        m.sim = 1;
      } else if (p.ov) {
        if (a.action !== p.ov.a) a.play(p.ov.a, p.ov.o || {});
        m.sim = 0;
      } else if (mine && f.b.m === 'held') a.play('hold', { side: f.b.s }, true);
      else if (m.sim || a.action === 'hold') {
        a.stop();
        m.sim = 0;
      } else if (a.action && !p.ov && m.ov) a.stop();
      m.ov = !!p.ov;
      V.set(f.b.x - p.x, f.b.y - 1.7, f.b.z - p.z);
      const ly = clamp(wrap(Math.atan2(V.x, V.z) - p.a), -1, 1),
        lp = -clamp(Math.atan2(V.y, Math.hypot(V.x, V.z)), -0.4, 0.6);
      a.look[0] = lerp(a.look[0], mine ? 0 : ly * 0.8, Math.min(1, dt * 6));
      a.look[1] = lerp(a.look[1], mine ? 0 : lp * 0.6, Math.min(1, dt * 6));
      a.update(dt, p.vx * c - p.vz * s, p.vx * s + p.vz * c, dt ? w / dt : 0);
    });
    const n = [0, 0];
    for (const m of this.men.values())
      if (!seen.has(m)) {
        const i = n[m.t]++,
          st = this.arena.benchSeats(m.t ? 1 : -1)[i];
        m.h.root.visible = !!st && !this.noBench && (this.q !== 'low' || (!!this.bench1 && !m.t)) && !(m.t === 0 && m.r === this.gone);
        if (!m.h.root.visible) continue;
        m.h.root.position.set(st[0], 0, st[1] + 0.08);
        m.h.root.rotation.y = 0;
        m.a.seated = true;
        m.a.dribble = null;
        m.a.seat = 0.5;
        m.a.look[0] = lerp(m.a.look[0], clamp(Math.atan2(f.b.x - st[0], f.b.z - st[1]), -1, 1) * 0.8, dt * 3);
        const hy = this.benchHype?.[m.t] > 0;
        if (hy && !m.a.action) m.a.play(i % 3 ? 'clap' : 'handsup');
        else if (!hy && m.a.action) m.a.stop();
        if (!m.a.action) m.a.play('sit', { ph: i }, true);
        m.a.update(dt);
      }
    // ball: from the hands when held, otherwise from the simulation, blended at hand-over
    const b = f.b,
      held = (b.m === 'held' || b.m === 'dribble') && b.o >= 0,
      m = held ? this.on[b.o] : null;
    // Whenever what drives the ball changes (hand to air, dribble to gather, one pose
    // to the next) it keeps its place and the difference fades out quickly.
    let src = b.m;
    if (m) {
      m.h.root.updateMatrixWorld(true);
      if (m.a.ballWorld(V)) {
        if (b.m === 'dribble') V.y = Math.max(0.121, V.y);
      } else V.set(b.x, b.y, b.z);
      src = b.o;
    } else V.set(b.x, b.y, b.z);
    this.off ??= new T.Vector3();
    if (this.src !== src) {
      if (this.src != null && !this.ballLock) this.off.subVectors(this.ball.position, V);
      if (this.off.length() > 2.2) this.off.setScalar(0);
      this.src = src;
    }
    this.off.multiplyScalar(Math.exp(-dt * (m ? 17 : 13)));
    V.add(this.off);
    V.y = Math.max(0.121, V.y);
    // A drill or contest moves the ball itself while it holds the lock.
    if (this.ballLock) V.copy(this.ball.position);
    const mv = V2.subVectors(V, this.ball.position),
      l = mv.length();
    if (l > 0.001 && l < 2) {
      const ax = new T.Vector3(mv.z, 0, -mv.x);
      if (ax.lengthSq() > 1e-8) this.ball.rotateOnWorldAxis(ax.normalize(), (l / 0.121) * 0.5);
    }
    this.ball.position.copy(V);
    if (!this.ballLock) {
      this.ball.visible = f.ph !== 'timeout' && !this.hideBall;
      // In hand it shows the holder's streak; in the air, the shooter's.
      const sim = this.sim;
      const S = sim?.S;
      if (S && !this.rep) {
        const who = S.ball.owner >= 0 ? S.ball.owner : ['shot', 'dunked'].includes(S.ball.mode) ? S.ball.sh?.p : null;
        this.heat = who != null && S.phase !== 'idle' ? sim.heat(S.pl[who]) : 0;
      }
      this.fx.update(dt, this.ball, this.heat || 0, this.ball.visible);
    } else this.fx.points.visible = false;
    const M = new T.Matrix4();
    let k = 0;
    f.pl.forEach(p => {
      const s = 1 - clamp(p.y) * 0.4;
      M.makeScale(s, 1, s).setPosition(p.x, 0, p.z);
      this.blobs.setMatrixAt(k++, M);
    });
    this.refs.forEach(r => {
      M.makeScale(0.9, 1, 0.9).setPosition(r.root.visible ? r.root.position.x : 99, 0, r.root.position.z);
      this.blobs.setMatrixAt(k++, M);
    });
    M.makeScale(0.35, 1, 0.35).setPosition(V.x, 0, V.z);
    this.blobs.setMatrixAt(k++, M);
    this.blobs.instanceMatrix.needsUpdate = true;
  }
  event(e, sim) {
    const S = sim.S,
      A = this.arena,
      home = this.homeT;
    if (e.k === 'score') {
      const h = A.hoops[sim.dir(e.team) > 0 ? 1 : 0];
      if (e.kind === 'dunk') h.rattle(1.6);
      const big = e.kind === 'dunk' || e.pts === 3;
      A.cheer(e.team === home ? (big ? 1.05 : 0.75) : 0.3, big ? 3.2 : 2, e.team === home ? 0.15 : -0.3);
      this.benchHype = this.benchHype || [0, 0];
      this.benchHype[e.team] = big ? 3 : 1.4;
      const L = CELEB[e.kind === 'jump' && e.pts === 3 ? 'jump3' : e.kind];
      if (big || Math.random() < 0.4)
        setTimeout(() => {
          if (S.phase === 'dead' || S.phase === 'inbound') {
            this.over[e.p] = { a: L[Math.floor(Math.random() * L.length)] };
            setTimeout(() => delete this.over[e.p], 1500);
          }
        }, 380);
    } else if (e.k === 'swish') A.hoops[e.d > 0 ? 1 : 0].swish(e.dunk ? 1.6 : 1);
    else if (e.k === 'rim') A.hoops[e.d > 0 ? 1 : 0].rattle(0.6);
    else if (e.k === 'block' || e.k === 'steal') A.cheer(S.pl[e.p].t === home ? 0.8 : 0.3, 1.8);
    else if (e.k === 'foul') this.signal('foulcall', e);
    else if (e.k === 'violation') this.signal(e.type === 'travel' ? 'travelcall' : e.type === 'oob' ? 'pointdir' : 'whistle', e);
    else if (e.k === 'shot' && e.three) this.signal('threeAtt', e, 1);
    else if (e.k === 'tipoff') {
      this.refs[0]?.at(0, -0.75, 0);
      this.refs[0]?.play('tossup');
      this.refs[0].hold = 2.4;
      this.tipAt = this.t;
    } else if (e.k === 'timeout') this.signal('timeoutT', e);
    if (e.k === 'score' && e.pts === 3) this.signal('threeGood', e, 1.2);
  }
  signal(a, e, dur = 1.8) {
    const r = this.refs
      .filter((q, i) => i !== this.userRef)
      .sort((x, y) => x.root.position.distanceTo(this.ball.position) - y.root.position.distanceTo(this.ball.position))[0];
    if (!r) return;
    r.play(a, { side: 1 });
    r.hold = dur;
  }
  people(sim, dt) {
    const S = sim.S,
      d = sim.dir(S.poss),
      b = this.ball.position;
    this.refs.forEach((r, i) => {
      r.root.visible = this.showRefs !== false;
      if (i === this.userRef || r.locked) {
        r.update(dt);
        return;
      }
      r.hold = (r.hold || 0) - dt;
      if (r.hold < 0 && r.a.action) r.a.stop();
      const tg =
        i === 0
          ? [d * (C.L + 0.1), clamp(b.z > 0 ? -4.6 : 4.6, -6, 6)]
          : i === 1
            ? [clamp(b.x - d * 4.5, -11, 11), C.W + 0.35]
            : [d * 7.4, -C.W - 0.15];
      const p = r.root.position,
        D = Math.hypot(tg[0] - p.x, tg[1] - p.z);
      if (S.phase === 'tip' && S.ph < 2 && i === 0) {
        r.update(dt);
        return;
      }
      if (D > 1.1 && r.hold < 0.6) r.go([tg], clamp(D * 0.9, 1.4, 5.8));
      if (!r.path.length || r.hold > 0) {
        if (r.hold > 0) r.path = [];
        r.face(b.x, b.z);
      }
      r.update(dt);
    });
    this.staff.forEach((s, i) => {
      if (s.locked) {
        s.update(dt);
        return;
      }
      if (i < 2) {
        s.tm = (s.tm || 1 + i) - dt;
        if (s.tm < 0) {
          s.tm = 2.5 + Math.random() * 4;
          const lead = S.score[i] - S.score[1 - i],
            act =
              S.phase === 'dead' && S.reason === 'score'
                ? S.poss === i
                  ? 'fold'
                  : 'clap'
                : [null, 'fold', 'hips', 'yell', 'point', 'clap'][Math.floor(Math.random() * 6)];
          if (act) s.play(act);
          else {
            s.a.stop();
            s.go([[(i ? 1 : -1) * (4 + Math.random() * 5.5), -8.25]], 1.2);
          }
        }
        if (!s.path.length) s.face(b.x, b.z);
        if (s.path.length && s.a.action) s.a.stop();
      }
      s.update(dt);
    });
    if (this.benchHype) this.benchHype = this.benchHype.map(x => x - dt);
  }
  update(dt, sim, o = {}) {
    this.sim = sim;
    this.t += dt;
    const f = this.capture(sim);
    if (o.u != null) this.between(f, sim.S, o.u);
    if (!o.frozen && ['live', 'dead', 'ft', 'inbound'].includes(sim.S.phase)) {
      this.rt = (this.rt || 0) + dt;
      if (this.rt > 1 / 32) {
        this.rt = 0;
        this.rec.push(JSON.parse(JSON.stringify(f)));
        if (this.rec.length > 300) this.rec.shift();
      }
    }
    if (this.rep) this.replayStep(dt);
    else this.apply(f, dt);
    this.people(sim, dt);
    const S = sim.S,
      show = o.ring && !this.rep,
      p = f.pl[S.active] || S.pl[S.active];
    this.ring.visible = this.arrow.visible = !!show;
    if (show) {
      this.ring.position.x = p.x;
      this.ring.position.z = p.z;
      this.ringMat.uniforms.e.value = sim.rec(S.pl[S.active]).energy;
      const m = this.on[S.active];
      this.arrow.position.set(p.x, p.y + (m?.h.height || 2) + 0.35 + Math.sin(this.t * 5) * 0.04, p.z);
      this.arrow.rotation.y = this.t * 2;
    }
    const two = show && sim.p2 && S.pl[S.active2];
    this.ring2.visible = !!two;
    if (two) {
      this.ring2.position.set(two.x, 0.015, two.z);
      this.ring2.material.uniforms.e.value = sim.rec(two).energy;
    }
    const clk = this.clock(sim);
    const sh = this.shotOver != null ? String(this.shotOver) : sim.o.shotClock ? String(Math.ceil(Math.max(0, S.shot))) : '';
    for (const h of this.arena.hoops) h.clock(sh, clk, S.clock <= 0 && S.phase !== 'break' && S.phase !== 'idle');
    const H = this.homeT;
    if (!this.boardLock)
      this.arena.board({
        home: this.clubs[H],
        away: this.clubs[1 - H],
        hs: (this.posted || S.score)[H],
        as: (this.posted || S.score)[1 - H],
        clock: clk,
        period: this.per(sim),
        shot: sh,
        line: this.boardLine || '',
      });
    this.arena.base =
      0.2 +
      (this.buzz || 0) +
      (this.mood || 0) +
      Math.abs(S.mom) * 0.16 +
      (S.clock < 30 && S.q >= sim.periods && Math.abs(S.score[0] - S.score[1]) < 6 ? 0.28 : 0);
    this.arena.update(dt);
  }
  clock(sim) {
    if (sim.pick) return (this.clk = `TO ${sim.o.target}`);
    const c = sim.S.clock,
      cs = Math.ceil(c);
    return (this.clk = c < 60 && c > 0 ? c.toFixed(1) : `${Math.floor(cs / 60)}:${String(cs % 60).padStart(2, '0')}`);
  }
  per(sim) {
    if (sim.pick) return `${sim.pick} ON ${sim.pick}`;
    const q = sim.S.q,
      n = sim.periods;
    return q > n ? (q - n > 1 ? q - n : '') + 'OT' : n === 2 ? ['1ST HALF', '2ND HALF'][q - 1] : ['1ST', '2ND', '3RD', '4TH'][q - 1];
  }
  // ---- replay ---------------------------------------------------------------------
  replay(secs = 5.5, done) {
    const L = this.rec;
    if (L.length < 40) {
      done?.();
      return false;
    }
    this.rep = { f: L.slice(-Math.floor(secs * 32)), i: 0, done, ang: Math.random() * 6 };
    this.held = null;
    return true;
  }
  replayStep(dt) {
    const r = this.rep;
    const left = r.f.length - r.i,
      // An operator at the replay desk moves through the tape by hand.
      sp = r.manual ? 0 : left < 55 ? 0.42 : 1;
    if (r.manual) r.i = clamp(r.i, 0, r.f.length - 2.01);
    r.i += dt * 32 * sp;
    const k = Math.floor(r.i);
    if (k >= r.f.length - 1) {
      this.endReplay();
      return;
    }
    const a = r.f[k],
      b = r.f[k + 1],
      u = r.i - k,
      f = {
        ...a,
        b: { ...a.b, x: lerp(a.b.x, b.b.x, u), y: lerp(a.b.y, b.b.y, u), z: lerp(a.b.z, b.b.z, u), f: b.b.f > a.b.f ? lerp(a.b.f, b.b.f, u) : a.b.f },
        pl: a.pl.map((p, i) => ({
          ...p,
          x: lerp(p.x, b.pl[i].x, u),
          y: lerp(p.y, b.pl[i].y, u),
          z: lerp(p.z, b.pl[i].z, u),
          a: p.a + wrap(b.pl[i].a - p.a) * u,
          at: p.at + u / 32,
        })),
      };
    this.apply(f, dt * sp);
    r.b = f.b;
    r.t = (r.t || 0) + dt;
  }
  endReplay() {
    const d = this.rep?.done;
    this.rep = null;
    this.held = null;
    this.rec.length = 0;
    d?.();
  }
  // ---- cameras ----------------------------------------------------------------------
  camera(cam, dt, sim, o = {}) {
    const b = this.ball.position,
      S = sim.S,
      c = this.cam,
      z = this.zoom,
      port = innerHeight > innerWidth ? 1 : 0;
    let p,
      l,
      f = 38,
      k = 3.2;
    const m = this.rep ? 'Replay' : o.mode || this.camMode,
      u = S.pl[S.active];
    if (m === 'Replay') {
      const r = this.rep,
        side = r.b.z > 0 ? 1 : -1,
        a = r.ang + r.t * 0.16,
        tx = b.x,
        hoop = Math.sign(b.x) * C.RX;
      p = V.set(hoop * 0.72 - Math.sign(b.x) * 2.2 + Math.cos(a) * 1.6, 1.5 + Math.sin(r.t * 0.4) * 0.5, side * 6.4);
      l = V2.set(lerp(b.x, hoop, 0.3), Math.max(1.3, b.y * 0.72), b.z * 0.8);
      f = 40;
      k = 6;
    } else if (m === 'Baseline') {
      const dd = o.dir ?? sim.dir(this.side || 0),
        px = o.dir != null ? b.x : clamp(b.x, -13, 13);
      p = V.set(px - dd * 8.6 * z, 4.9 * this.lift * z, b.z * 0.55);
      l = V2.set(px + dd * 3.4, 1.1, b.z * 0.75);
      f = port ? 58 : 46;
    } else if (m === 'High') {
      p = V.set(b.x * 0.55, 15.5 * this.lift * z, 20 * z);
      l = V2.set(b.x * 0.72, 0, -0.5);
      f = port ? 48 : 34;
    } else if (m === 'Sideline') {
      p = V.set(clamp(b.x, -11, 11) * 0.85, 2.1 * this.lift, 10.6 * z);
      l = V2.set(b.x, 1.35, b.z * 0.3 - 1);
      f = port ? 62 : 46;
      k = 4;
    } else if (m === 'Follow') {
      const dd = sim.dir(this.side || 0),
        w = u || { x: b.x, z: b.z },
        a = Math.atan2(dd * C.RX - w.x, -w.z * 0.9),
        aa = S.poss === (this.side || 0) ? a : Math.atan2(dd * C.RX * -1 - w.x, -w.z) + Math.PI;
      this.fa = (this.fa ?? aa) + wrap(aa - (this.fa ?? aa)) * Math.min(1, dt * 2);
      const D = 5.4 * z;
      p = V.set(w.x - Math.sin(this.fa) * D, 2.7 * this.lift * z, w.z - Math.cos(this.fa) * D);
      l = V2.set(w.x + Math.sin(this.fa) * 2.4, 1.45, w.z + Math.cos(this.fa) * 2.4);
      f = port ? 66 : 54;
      k = 7;
    } else if (m === 'Overhead') {
      p = V.set(b.x * 0.6, 19 * z * this.lift, 0.5 + b.z * 0.2);
      l = V2.set(b.x * 0.62, 0, b.z * 0.2);
      f = port ? 64 : 42;
    } else if (m === 'Custom') {
      [p, l, f, k] = o.pose;
      p = V.set(...p);
      l = V2.set(...l);
      f = f || 42;
      k = k || 4;
      if (port) f = Math.min(80, f * 1.35);
    } else {
      p = V.set(b.x * 0.62, 7.3 * this.lift * z, 18.2 * z);
      l = V2.set(b.x * (port ? 0.97 : 0.8), 0.95, b.z * 0.18 - 0.7);
      f = port ? 40 : 31;
      if (this.shotZoom && S.pl.some(q => q.shot)) f *= 0.88;
    }
    // The turn you add goes on after the smoothing, so it answers at once.
    const turn = () => {
      const ob = this.orbit;
      if (ob && (ob.x || ob.y) && m !== 'Replay' && (m !== 'Custom' || o.look)) {
        const q = p.sub(l).applyAxisAngle(UP, clamp(ob.x, -1.1, 1.1)),
          L = q.length();
        q.y = Math.max(0.6 - l.y, q.y + clamp(ob.y, -0.5, 0.9) * L * 0.5);
        p.copy(l).add(q.setLength(L));
      }
    };
    if (o.cut || this.cutTo) {
      c.p.copy(p);
      c.l.copy(l);
      c.f = f;
      this.cutTo = 0;
    } else {
      const e = 1 - Math.exp(-dt * k);
      c.p.lerp(p, e);
      c.l.lerp(l, Math.min(1, e * 1.25));
      c.f += (f - c.f) * e;
    }
    p = cam.position.copy(c.p);
    l = c.l;
    turn();
    if (this.shake > 0) {
      this.shake -= dt;
      if (this.calm) this.shake = 0;
      cam.position.y += Math.sin(this.t * 70) * this.shake * 0.12;
    }
    cam.lookAt(c.l);
    if (Math.abs(cam.fov - c.f) > 0.01) {
      cam.fov = c.f;
      cam.updateProjectionMatrix();
    }
  }
  place(i, x, z, a) {
    const m = this.on[i];
    if (m) {
      m.h.root.position.set(x, 0, z);
      m.h.root.rotation.y = a;
    }
  }
  dispose() {
    this.posters?.dispose();
    this.arena.dispose();
    this.men.forEach(m => m.h.dispose());
    this.refs.concat(this.staff).forEach(s => s.dispose());
    this.group.removeFromParent();
  }
}
export { COURT };
