// The mood of the building. Energy follows the game (how close, how late, who is on a run, what
// the entertainers do) and drives how loud the place is. When a result looks settled, people beat
// the traffic: more of them, and sooner, when the home side is losing and has had a poor year.
import * as T from 'three';
import { clamp, lerp } from './anim.js';
import { nick } from './data.js';
import { pickOne } from './shift.js';
import { record, CAPACITY } from './records.js';
import { ringAt, ringLen, off, near, SECTIONS, PORTS, TIERS, TOP, HALL, SKY } from './ring.js';

export const moodWord = e => (e > 0.78 ? 'Electric' : e > 0.58 ? 'Loud' : e > 0.4 ? 'Into it' : e > 0.24 ? 'Restless' : 'Flat');
const FULL = 48;

// How settled the result looks: 1 means the lead is about what a side can still make up.
export const settled = (margin, secs) => Math.abs(margin) / (3.5 + 3.4 * Math.sqrt(Math.max(0, secs) / 60));
// Share of the crowd that will have gone by this point if nothing changes.
export function gone(margin, secs, part, pct) {
  const L = settled(margin, secs),
    late = clamp((part - 0.5) / 0.45),
    poor = clamp(1 + (0.5 - pct) * 1.7, 0.6, 1.6);
  return clamp(clamp((L - 0.85) / 1.1) * (margin < 0 ? 0.48 * poor : 0.3) * late, 0, 0.65);
}

export class Vibe {
  constructor(app) {
    this.app = app;
    this.run = [0, 0];
    this.hot = {};
    this.lift = 0;
    this.e = 0.4;
    this.told = {};
  }
  get here() {
    return this.app.day.here ?? 1;
  }
  get mood() {
    return moodWord(this.e);
  }
  // 'out' while people stream away, 'hot' while the place is jumping.
  get state() {
    return this.leaving ? 'out' : this.e > 0.74 ? 'hot' : null;
  }
  get margin() {
    const s = this.app.sim.S.score,
      H = this.app.match.homeT;
    return s[H] - s[1 - H];
  }
  read() {
    const { S, periods, o } = this.app.sim,
      P = o.period,
      secs = Math.max(0, (periods - S.q) * P + S.clock);
    return { secs: S.phase === 'final' ? 0 : secs, part: S.q > periods ? 1 : clamp(1 - secs / (P * periods)) };
  }
  // A new part of the day. Whatever happened while you were elsewhere has already emptied seats.
  enter(k) {
    const d = this.app.day;
    this.leaving = false;
    this.run = [0, 0];
    this.hot = {};
    this.told = {};
    this.lift = 0;
    if (k === 'setup' || k === 'pre' || k === 'live1' || d.here == null) d.here = 1;
    if (k === 'post' && !d.quick) d.here = Math.min(d.here, 1 - gone(this.margin, 25, 0.96, this.pct()));
  }
  pct() {
    const r = record(this.app, this.app.sel.home);
    return (r.w + 2) / (r.w + r.l + 4);
  }
  // Good work by the people paid to lift the place.
  boost(n) {
    this.lift = Math.min(0.3, this.lift + n);
  }
  event(e) {
    const a = this.app,
      S = a.sim.S,
      H = a.match.homeT;
    if (e.k === 'score') {
      this.run[e.team] += e.pts || 2;
      this.run[1 - e.team] = 0;
      const id = e.p;
      this.hot = this.hot.id === id ? { id, n: this.hot.n + (e.pts || 2) } : { id, n: e.pts || 2 };
      // Seven straight for one player and the building sings the name.
      if (e.team === H && this.hot.n >= 7 && S.pl[id]) {
        const name = a.sim.info(S.pl[id]).name.split(' ').pop().toUpperCase();
        a.chat.shout(`${name}! ${name}!`, 4);
        a.match.arena.cheer(1.1, 3);
        this.hot.n = 0;
      }
      if (this.run[e.team] >= 8 && this.told.run !== e.team) {
        this.told.run = e.team;
        a.act?.onRun?.(e.team, this.run[e.team]);
        if (e.team === H) this.boost(0.08);
      }
      if (this.told.run === 1 - e.team) {
        this.told.run = null;
        a.act?.onRun?.(null);
      }
    }
    if (e.k === 'foul' && !e.off && S.pl[e.p]?.t === H && !a.venue && a.phase?.startsWith('live')) {
      a.match.arena.cheer(0.5, 1.4, -0.35);
      a.audio.boo?.(0.3 + this.e * 0.5);
    }
  }
  tick(dt) {
    const a = this.app,
      m = a.match,
      A = m.arena,
      d = a.day,
      S = a.sim.S;
    A.leavers?.tick(dt);
    this.lift = Math.max(0, this.lift - dt * 0.006);
    const live = d.live && a.phase?.startsWith('live') && a.mode !== 'practice';
    if (!live) {
      m.mood = 0;
      this.leaving = false;
      return;
    }
    const { secs, part } = this.read(),
      g = this.margin,
      L = settled(g, secs),
      home = a.match.homeT,
      pct = this.pct();
    // ---- energy
    let e = 0.2 + pct * 0.16 + clamp(1 - L) * (0.2 + part * 0.34) + clamp(g / 10, -1, 1) * 0.09;
    e += clamp((this.run[home] - 4) / 8) * 0.24 - clamp((this.run[1 - home] - 5) / 8) * 0.12 + S.mom * (home ? -1 : 1) * 0.08;
    if (L > 1) e -= (g < 0 ? 0.24 : 0.08) * clamp(part * 1.5 - 0.4);
    e = clamp(e + this.lift, 0.06, 1);
    this.e += (e - this.e) * Math.min(1, dt * 0.35);
    m.mood = (this.e - 0.42) * 0.34;
    A.loud = lerp(0.62, 1.12, this.e);
    // A loud building helps its own side a little.
    if (this.e > 0.74 && S.phase === 'live') a.sim.shift(home, 0.006 * dt);
    // ---- people heading home
    const want = 1 - gone(g, secs, part, pct) * (1 - this.lift * 1.4),
      now = this.here;
    const going = want < now - 0.012;
    if (going) d.here = Math.max(want, now - dt * 0.011);
    this.leaving = going;
    if ((this.ft = (this.ft || 0) - dt) < 0) {
      this.ft = 0.35;
      if (going) A.empty(d.fill * this.here, !a.venue);
    }
    if (!going || this.told.out) {
      if (this.told.out && !this.told.stop && !going && L < 0.6 && now < 0.97) {
        this.told.stop = 1;
        a.ui.toast('A game again: people are staying in their seats');
      }
      return;
    }
    if (now < 0.985) {
      this.told.out = 1;
      a.ui.toast(g < 0 ? 'Some fans are leaving early to beat the traffic' : 'It’s in the bag: some fans head for the parking lot');
    }
  }
  // One line for menus and reports.
  line() {
    const d = this.app.day,
      n = Math.round((d.fill * this.here * CAPACITY) / 10) * 10;
    return `Crowd: ${this.mood.toLowerCase()}, ${n.toLocaleString('en-US')} ${this.here < 0.985 ? `here (${Math.round((1 - this.here) * 100)}% have left)` : 'here'}`;
  }
}

// ---- people walking out: up the row, up the aisle, out through the nearest door
const M4 = new T.Matrix4(),
  Q = new T.Quaternion(),
  Y = new T.Vector3(0, 1, 0),
  P = new T.Vector3(),
  ONE = new T.Vector3(1, 1, 1),
  ZERO = new T.Matrix4().makeScale(0, 0, 0);
const height = (ti, o) => {
  const t = TIERS[ti],
    k = clamp((o - t.o) / t.d - 0.5, 0, t.rows - 1);
  return ti === 0 && o >= TOP ? HALL.y : ti && o >= SKY.i ? SKY.y : t.y + k * t.h;
};
export class Leavers {
  constructor(arena, crowds, geo, uniforms, n) {
    this.n = Math.min(FULL, n);
    this.crowds = crowds;
    this.L = [];
    const g = new T.BufferGeometry();
    for (const k of ['aPart', 'normal']) g.setAttribute(k, geo.getAttribute(k));
    g.setAttribute('position', geo.userData.stand);
    g.setIndex(geo.index);
    this.at = {};
    for (const k of ['iShirt', 'iSkin', 'iPants', 'iHair'])
      g.setAttribute(k, (this.at[k] = new T.InstancedBufferAttribute(new Float32Array(this.n * 3), 3)));
    g.setAttribute('iStep', (this.at.iStep = new T.InstancedBufferAttribute(new Float32Array(this.n * 2), 2)));
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = s => {
      s.uniforms.uCL = uniforms.uCL;
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aPart;attribute vec3 iShirt,iSkin,iPants,iHair;attribute vec2 iStep;varying vec3 vCol;',
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed=position;float sd=position.x<0.?-1.:1.;
          float lg=smoothstep(.84,.62,position.y)*step(1.5,aPart)*step(aPart,2.5);float an=sin(iStep.x)*.5*iStep.y*sd;
          transformed.z+=(.8-position.y)*sin(an)*lg;transformed.y+=(.8-position.y)*(1.-cos(an))*lg+abs(cos(iStep.x))*.025*iStep.y;
          float ar=smoothstep(.16,.24,abs(position.x))*step(.8,position.y)*step(aPart,1.5);transformed.z-=(1.25-position.y)*sin(an)*.7*ar;
          vCol=aPart<.5?iSkin:aPart<1.5?iShirt:aPart<2.5?iPants:iHair;`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCol;uniform float uCL;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vCol*uCL;');
    };
    this.mesh = new T.InstancedMesh(g, m, this.n);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.n; i++) this.mesh.setMatrixAt(i, ZERO);
    this.mesh.visible = false;
    arena.group.add(this.mesh);
  }
  // Somebody gets up. seat: where from; i: which spectator, so the clothes match.
  add(ti, i, s, c4 = ti) {
    if (this.L.length >= this.n) return;
    let k = 0;
    const used = new Set(this.L.map(q => q.k));
    while (used.has(k)) k++;
    for (const c of ['iShirt', 'iSkin', 'iPants', 'iHair']) {
      const a = this.crowds[c4].geometry.getAttribute(c);
      this.at[c].setXYZ(k, a.getX(i), a.getY(i), a.getZ(i));
      this.at[c].needsUpdate = true;
    }
    const o = TIERS[ti].o + s.row * TIERS[ti].d + 0.62,
      aisle = Math.round(s.u * SECTIONS),
      port = near(aisle / SECTIONS, PORTS),
      side = (Math.random() - 0.5) * 0.5,
      A = (aisle + side / (ringLen(o) / SECTIONS)) / SECTIONS,
      way = [[o, A]];
    if (ti === 0) {
      way.push([TOP + 0.55, A]);
      way.push([TOP + 0.55, A - off(TOP + 0.55, A, port) / ringLen(TOP + 0.55)], [HALL.i + 1.6, port / SECTIONS]);
    } else way.push([SKY.i + 2.2, A]);
    this.L.push({ k, ti, o, u: s.u, way, v: 0.95 + Math.random() * 0.5, ph: Math.random() * 6, wait: Math.random() * 1.6, a: s.ry });
    this.mesh.visible = true;
  }
  tick(dt) {
    if (!this.L.length) return;
    this.L = this.L.filter(q => {
      let mv = 0;
      if ((q.wait -= dt) < 0) {
        const [o1, u1] = q.way[0],
          len = ringLen(q.o);
        let du = u1 - q.u;
        du -= Math.round(du);
        const a = o1 - q.o,
          b = du * len,
          d = Math.hypot(a, b),
          // Steps are slower than the flat.
          v = q.v * (Math.abs(a) > Math.abs(b) ? 0.82 : 1) * dt;
        mv = 1;
        if (d <= v) {
          q.way.shift();
          if (!q.way.length) {
            this.mesh.setMatrixAt(q.k, ZERO);
            return false;
          }
        } else {
          q.o += (a / d) * v;
          q.u += ((b / d) * v) / len;
        }
      }
      const [x, z] = ringAt(q.o, q.u),
        y = height(q.ti, q.o);
      q.y = q.y == null ? y : lerp(q.y, y, Math.min(1, dt * 9));
      if (mv && q.x != null && Math.hypot(x - q.x, z - q.z) > 1e-4) {
        const t = Math.atan2(x - q.x, z - q.z);
        q.a += Math.atan2(Math.sin(t - q.a), Math.cos(t - q.a)) * Math.min(1, dt * 7);
      }
      q.x = x;
      q.z = z;
      q.ph += dt * q.v * 5.6 * mv;
      q.m = lerp(q.m || 0, mv, Math.min(1, dt * 6));
      this.at.iStep.setXY(q.k, q.ph, q.m);
      this.mesh.setMatrixAt(q.k, M4.compose(P.set(x, q.y, z), Q.setFromAxisAngle(Y, q.a), ONE));
      return true;
    });
    this.at.iStep.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.L.length > 0;
  }
  clear() {
    this.L.forEach(q => this.mesh.setMatrixAt(q.k, ZERO));
    this.L = [];
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }
}

// ---- small lights in the stands: camera flashes on big plays, phones held up for a song
export function twinkles(seats, n) {
  const p = [],
    s = [];
  for (let i = 0; i < n; i++) {
    const q = seats[Math.floor((i / n) * seats.length)];
    p.push(q.x + Math.sin(q.ry) * 0.3, q.y + 1.35, q.z + Math.cos(q.ry) * 0.3);
    s.push(q.occupied ?? 1, Math.random());
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('s', new T.Float32BufferAttribute(s, 2));
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { t: { value: 0 }, fl: { value: 0 }, ph: { value: 0 }, fill: { value: 1 }, h: { value: 700 } },
    vertexShader: `attribute vec2 s;uniform float t,fl,ph,fill,h;varying float k;
      void main(){float c=floor(t*9.+s.y*9.);float f=step(1.-.05*fl,fract(sin(s.y*917.3+c*7.77)*43758.5))*step(.01,fl);
      vec3 q=position;q.x+=sin(t*1.3+s.y*5.)*.12*ph;float on=step(s.x,fill);k=on*max(f*3.4,ph*(1.5+.5*sin(t*2.+s.y*40.))*step(s.y,.75));
      vec4 v=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*v;gl_PointSize=k>0.?clamp((f>0.?.95:.36)*h/-v.z,3.,34.):0.;}`,
    fragmentShader:
      'varying float k;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.2);if(k<=0.)discard;gl_FragColor=vec4(vec3(1.,.97,.9)*a*k,1.);}',
  });
  const o = new T.Points(g, m);
  o.frustumCulled = false;
  o.visible = false;
  return o;
}
export const LEAVE = {
  down: ['Beat the traffic?', 'I’ve seen enough', 'We’ll listen in the car', 'Not our night', 'Same old %n', 'There’s always next game'],
  up: ['This one’s over. Good win!', 'Beat the traffic?', 'Great night, let’s go', 'Early start tomorrow'],
  stay: ['I’m staying till the end', 'You never know!', 'Best seats open up now'],
};
export const leaveLine = (app, up) => pickOne(Math.random() < 0.25 ? LEAVE.stay : LEAVE[up ? 'up' : 'down']).replace('%n', nick(app.sel.home));
