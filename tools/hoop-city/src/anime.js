// Big plays, drawn like an anime: the arena dissolves into a painted backdrop, time stretches and
// the camera goes where no real one could. If you are playing, it happens around you as you do it.
// If you are doing any other job, the same shot runs live on the jumbotron and on the TV sets.
import * as T from 'three';
import { C } from './sim.js';
import { clamp, lerp } from './anim.js';
import { FX, NOISE, WHITE } from './animefx.js';
import { nick } from './data.js';

const V = new T.Vector3(),
  W = new T.Vector3(),
  L = new T.Vector3(),
  P = new T.Vector3(),
  H = new T.Vector3(),
  M4 = new T.Matrix4(),
  Q = new T.Quaternion(),
  Q2 = new T.Quaternion(),
  FWD = new T.Vector3(0, 0, 1);
const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a || 1e-6));
  return x * x * (3 - 2 * x);
};
// Keyframes: [[u, {a, r, y, ly, h, f, roll}], ...], eased between.
const keys = (K, u) => {
  let i = 0;
  while (i < K.length - 2 && u > K[i + 1][0]) i++;
  const [ua, A] = K[i],
    [ub, B] = K[Math.min(i + 1, K.length - 1)],
    k = ss(ua, ub, u),
    o = {};
  for (const n in A) o[n] = lerp(A[n], B[n], k);
  return o;
};
// Backdrops.
const SPEED = 0,
  BLAZE = 1,
  BRUSH = 2,
  COMIC = 3,
  DARK = 4,
  VORTEX = 5,
  TUNNEL = 6;

// Angles are measured from the line to the hoop: 0 is in front of the player looking back at them.
// r is the distance, y the height of the lens, ly what it looks at, h how far it has turned to the
// hoop, f the field of view, roll in radians. `rate` is how fast time runs.
const PLAYS = {
  dunk: {
    word: 'SLAM!',
    bg: SPEED,
    pre: 0.74, // sim seconds from the start of the move to the play itself
    tail: 1.15, // real seconds after it
    rate: u => (u < 0.26 ? 0.62 : u < 0.9 ? 0.27 : 0.4),
    cam: [
      [0, { a: 0.5, r: 3, y: 0.3, ly: 1.15, h: 0, f: 66, roll: 0.06 }],
      [0.28, { a: 0.3, r: 2.3, y: 0.32, ly: 1.5, h: 0, f: 74, roll: 0.12 }],
      [0.72, { a: 1.9, r: 2.7, y: 1.5, ly: 1.75, h: 0.15, f: 58, roll: -0.1 }],
      [1, { a: 2.35, r: 2.5, y: 2.9, ly: 1.9, h: 0.72, f: 46, roll: -0.05 }],
    ],
    after: [
      [0, { a: 2.35, r: 2.5, y: 2.9, ly: 1.9, h: 0.75, f: 46, roll: -0.05 }],
      [0.35, { a: 1.6, r: 3.6, y: 1.5, ly: 1.7, h: 0.45, f: 62, roll: 0.08 }],
      [1, { a: 1.1, r: 5.4, y: 1.2, ly: 1.4, h: 0.3, f: 52, roll: 0 }],
    ],
  },
  oop: {
    word: 'ALLEY-OOP!',
    bg: VORTEX,
    pre: 0.5,
    tail: 1.3,
    rate: u => (u < 0.8 ? 0.24 : 0.36),
    cam: [
      [0, { a: 1.5, r: 3, y: 1.5, ly: 1.9, h: 0.1, f: 62, roll: 0.16 }],
      [0.6, { a: 3.9, r: 2.8, y: 2.5, ly: 1.9, h: 0.2, f: 58, roll: -0.14 }],
      [1, { a: 4.6, r: 2.6, y: 2.6, ly: 1.9, h: 0.65, f: 50, roll: 0 }],
    ],
    after: [
      [0, { a: 4.6, r: 2.6, y: 2.6, ly: 1.9, h: 0.65, f: 50, roll: 0 }],
      [0.4, { a: 5.3, r: 2.7, y: 0.28, ly: 1.2, h: 0.25, f: 74, roll: 0.1 }],
      [1, { a: 5.7, r: 3.2, y: 0.4, ly: 1.1, h: 0, f: 60, roll: 0 }],
    ],
  },
  buzzer: { word: 'AT THE BUZZER!', bg: DARK, tail: 2.4, flight: 1 },
  three: { word: 'SPLASH!', bg: SPEED, tail: 0.9, flight: 1 },
  fade: { word: 'TOUGH SHOT!', bg: BRUSH, tail: 0.8, flight: 1 },
  block: {
    word: 'DENIED!',
    bg: TUNNEL,
    pre: 0,
    tail: 1.35,
    hold: 0.2,
    after: [
      [0, { a: 3.3, r: 2.1, y: 1.7, ly: 2.2, h: 0, f: 78, roll: 0.14 }],
      [0.3, { a: 3.7, r: 2.4, y: 1.5, ly: 2.2, h: 0, f: 66, roll: 0.05 }],
      [1, { a: 4.5, r: 3.6, y: 1.5, ly: 1.5, h: 0, f: 56, roll: 0 }],
    ],
  },
  chase: {
    word: 'CHASED DOWN!',
    bg: TUNNEL,
    pre: 0.68,
    tail: 1.3,
    hold: 0.24,
    rate: u => (u < 0.42 ? 0.6 : 0.24),
    cam: [
      [0, { a: 3.14, r: 2.5, y: 0.75, ly: 1.3, h: 0, f: 88, roll: 0.05 }],
      [0.42, { a: 3.3, r: 1.9, y: 0.9, ly: 1.5, h: 0.05, f: 96, roll: -0.06 }],
      [0.62, { a: 4.6, r: 4, y: 1.7, ly: 1.7, h: 0.25, f: 52, roll: 0 }],
      [1, { a: 4.75, r: 3.4, y: 2.5, ly: 1.9, h: 0.55, f: 48, roll: 0 }],
    ],
    after: [
      [0, { a: 4.75, r: 3, y: 2.6, ly: 1.9, h: 0.75, f: 42, roll: 0 }],
      [0.4, { a: 4.7, r: 3.6, y: 2, ly: 1.7, h: 0.5, f: 56, roll: 0.08 }],
      [1, { a: 4.6, r: 4.6, y: 1.6, ly: 1.4, h: 0.2, f: 52, roll: 0 }],
    ],
  },
  ankle: { word: 'ANKLES!', bg: COMIC, pre: 0, tail: 1.75 },
  fire: {
    word: 'ON FIRE!',
    bg: BLAZE,
    pre: 0,
    tail: 2.1,
    after: [
      [0, { a: 0.4, r: 2.3, y: 0.5, ly: 1.2, h: 0, f: 62, roll: 0.08 }],
      [0.42, { a: 3.6, r: 2.3, y: 1.5, ly: 1.35, h: 0, f: 54, roll: -0.05 }],
      [0.72, { a: 6.1, r: 0.95, y: 1.74, ly: 1.73, h: 0, f: 36, roll: 0 }],
      [0.84, { a: 6.2, r: 0.95, y: 1.74, ly: 1.73, h: 0, f: 36, roll: 0 }],
      [1, { a: 6.5, r: 4.2, y: 1.2, ly: 1.2, h: 0, f: 60, roll: 0 }],
    ],
  },
  board: {
    word: 'MINE!',
    bg: SPEED,
    pre: 0,
    tail: 1.2,
    after: [
      [0, { a: 2.7, r: 1.2, y: 4.9, ly: 1.6, h: 0, f: 66, roll: 0.3 }],
      [0.35, { a: 2.2, r: 1.9, y: 3.4, ly: 1.7, h: 0, f: 60, roll: 0.1 }],
      [0.62, { a: 1.2, r: 2.4, y: 0.35, ly: 1.1, h: 0, f: 74, roll: -0.08 }],
      [1, { a: 0.8, r: 3.2, y: 0.9, ly: 1.1, h: 0, f: 58, roll: 0 }],
    ],
  },
};

const backMat = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      A: { value: new T.Color() },
      B: { value: new T.Color() },
      E: { value: new T.Color() },
      c: { value: new T.Vector2() },
      asp: { value: 1.7 },
      t: { value: 0 },
      mode: { value: 0 },
      D: { value: 90 },
      k: { value: 1 },
      n: { value: new T.Vector2(0.1, 200) },
    },
    vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform vec3 A,B,E;uniform vec2 c,n;uniform float asp,t,D,k;uniform int mode;varying vec2 v;${NOISE}
float streak(float a,float r,float cells,float sp){float x=a/6.28318*cells,i=floor(x),f=abs(fract(x)-.5)*2.;float h=H(i+3.);
float w=(.25+.6*H(i+9.))*smoothstep(.05,1.1,r);float s=smoothstep(w,w*.35,f)*step(.38,h);return s*smoothstep(.25,.75,N(vec2(i*7.3,r*(1.2+h)-t*sp*(.6+h))));}
void main(){vec2 p=(v-c)*vec2(asp,1.);float r=length(p),a=atan(p.y,p.x);vec3 o;
if(mode==0){o=mix(B*1.15,A*.3,smoothstep(.05,1.5,r));o=mix(o,E*1.25,(streak(a,r,86.,3.4)*.75+streak(a+.03,r,37.,2.)*.5)*smoothstep(.12,.7,r));o+=E*.5*smoothstep(.42,0.,r);}
else if(mode==1){float y=v.y*.5+.5;float f=F(vec2(p.x*2.1,p.y*1.3-t*1.7)+F(vec2(p.x*3.,p.y*2.-t*2.4))*.9);float h=f*1.35-y*.85+.18;
o=mix(A*.16,B*.7,smoothstep(.05,.35,h));o=mix(o,vec3(.95,.2,.02),smoothstep(.24,.42,h));o=mix(o,vec3(1.15,.5,.07),smoothstep(.46,.58,h));o=mix(o,vec3(1.25,.85,.3),smoothstep(.72,.8,h));}
else if(mode==2){float s=sin(.38),q=cos(.38);vec2 m=vec2(p.x*q+p.y*s,p.y*q-p.x*s);float b=F(vec2(m.x*.8-t*.5,m.y*7.));float d=F(vec2(m.x*1.4-t*.9+4.,m.y*13.+2.));
o=mix(A*.35,B,smoothstep(.36,.46,b));o=mix(o,E*.95,smoothstep(.6,.66,d*.65+b*.4));o*=.86+.28*N(m*vec2(30.,160.));o=mix(o,E*1.1,streak(a,r,50.,2.)*.4*smoothstep(.4,1.2,r));}
else if(mode==3){float sp=abs(fract(a/6.28318*11.+t*.05)-.5)*2.;float R=.42+.5*sp*sp+.06*H(floor(a/6.28318*22.));vec2 g=p*13.;g=mat2(.8,.6,-.6,.8)*g;float dots=smoothstep(.06,-.06,length(fract(g)-.5)-(.14+.26*smoothstep(1.7,.3,r)));
o=mix(B*.85,A*.3,dots*.75);o=mix(o,vec3(.02),smoothstep(.07,.05,abs(r-R)));o=mix(o,E*1.15,step(r,R-.04));o=mix(o,B*1.1,step(r,R-.04)*step(.86,H(floor(a*22.)))*.35*smoothstep(.2,.5,r));}
else if(mode==4){float bm=pow(max(0.,1.-abs(v.x-c.x*.6)*(2.2-v.y)),3.);o=A*.03+mix(B,E,k)*bm*(.12+.5*k)*(.55+.45*F(vec2(v.x*3.,v.y*2.+t*.25)));o+=B*k*k*.5*smoothstep(1.7,.2,r)*F(p*1.4+t*.35);o=mix(o,E*1.1,streak(a,r,70.,2.6)*k*k*.6*smoothstep(.3,1.,r));}
else if(mode==5){float s=a+log(r+.05)*1.9-t*1.6;o=mix(A*.22,B*1.05,.5+.5*sin(s*3.));o=mix(o,E*1.2,smoothstep(.55,.95,sin(s*9.+F(p*2.)*3.))*.7);o=mix(o,E*1.4,smoothstep(.5,0.,r)*.8);o*=.55+.6*smoothstep(0.,.9,r);}
else{float z=1./(r+.08);float g=smoothstep(.12,0.,abs(fract(z*.55+t*1.7)-.5)-.02);o=mix(B*.95,A*.3,smoothstep(1.3,.05,r));o=mix(o,E*1.2,streak(a,r,64.,-3.2)*.85);o+=B*g*.35*smoothstep(.1,.8,r);o=mix(o,A*.04,smoothstep(.2,.03,r));}
float e=D*(1.+(F(v*vec2(asp,1.)*3.5+t*.4)-.5)*.42);float nd=(n.y+n.x)/(n.y-n.x)-2.*n.y*n.x/((n.y-n.x)*e);gl_FragDepth=clamp(nd*.5+.5,0.,1.);
gl_FragColor=vec4(o,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
const overMat = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { E: { value: new T.Color() }, c: { value: new T.Vector2() }, asp: { value: 1.7 }, t: { value: 0 }, k: { value: 0 }, w: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform vec3 E;uniform vec2 c;uniform float asp,t,k,w;varying vec2 v;${NOISE}
void main(){vec2 p=(v-c)*vec2(asp,1.);float r=length(p),a=atan(p.y,p.x);float x=a/6.28318*120.,i=floor(x),f=abs(fract(x)-.5)*2.;float h=H(i+3.);
float s=smoothstep(.9,.2,f/(.3+.7*h))*step(.45,h)*smoothstep(.72+h*.4,1.9,r+.35*N(vec2(i*3.1,t*5.)));gl_FragColor=vec4(mix(E,vec3(1.4),.45),max(s*k*.85,w));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });

export class Cine {
  constructor(app) {
    this.app = app;
    this.w = 0;
    this.shake = 0;
    this.last = -99;
    this.small = -99;
    this.seen = {};
    const g = new T.PlaneGeometry(2, 2),
      q = (m, o) => {
        const s = new T.Mesh(g, m);
        s.frustumCulled = false;
        s.renderOrder = o;
        s.visible = false;
        app.stage.scene.add(s);
        return s;
      };
    this.back = q(backMat(), 5);
    this.over = q(overMat(), 99);
    this.cam = new T.PerspectiveCamera(50, 16 / 9, 0.1, 200);
    this.A = new T.Color();
    this.B = new T.Color();
    this.E = new T.Color();
    this.eat = 90;
    this.lines = 0;
    this.time = 0;
    this.on = null;
  }
  get fx() {
    const m = this.app.match;
    if (!m) return null;
    return (m.ink ??= new FX(m));
  }
  // 'full' and 'short' are for people on the floor. Reduced motion turns the camera work off.
  get level() {
    const o = this.app.opt;
    return o.calm ? 'off' : o.cine || 'full';
  }
  // On the floor with a uniform on, and which side.
  get side() {
    const s = this.app.shift;
    return s?.ring && !this.app.roving && !this.app.venue ? (this.app.match.side ?? 0) : null;
  }
  get live() {
    return !!this.app.day.room;
  }
  // Colors come from the club: never a stock neon.
  paint(t) {
    const K = this.app.match.kits[t],
      hsl = {},
      c = this.B.setHex(K.court);
    c.getHSL(hsl);
    const grey = hsl.s < 0.12;
    c.setHSL(hsl.h, grey ? hsl.s : Math.max(0.6, hsl.s), clamp(hsl.l, 0.34, 0.52)).multiplyScalar(1.25);
    this.A.setHSL(hsl.h, grey ? 0.1 : 0.7, 0.12);
    const e = this.E.setHex(K.accent ?? K.alt);
    e.getHSL(hsl);
    hsl.l < 0.45 ? e.setRGB(1, 0.98, 0.94) : e.setHSL(hsl.h, hsl.s, clamp(hsl.l, 0.62, 0.95));
    e.multiplyScalar(1.15);
    return this;
  }
  // ---- what is worth a scene ----
  event(e) {
    const app = this.app,
      S = app.sim.S,
      m = app.match,
      fx = this.fx;
    if (!fx || app.mode === 'home' || e.p == null || !S.pl[e.p]) return;
    const p = S.pl[e.p],
      c = this.on;
    // The rest of the play under way.
    if (c) {
      if (e.k === 'score' && e.p === c.p && c.wait) this.strike();
      else if (e.k === 'block' && c.kind === 'chase' && e.p === c.p) this.strike();
      else if (e.k === 'gather' && c.kind === 'oop' && e.p === c.p) {
        c.stage = 1;
        c.st = 0;
      } else if (
        c.wait &&
        ((e.k === 'miss' && e.p === c.p) || (e.k === 'block' && e.on === c.p) || (['steal', 'foul', 'violation'].includes(e.k) && !c.hit))
      ) {
        if (e.k !== 'foul') this.stop(c.kind === 'buzzer' ? 0.7 : 0.25);
        else if (c.kind !== 'buzzer') c.foul = 1;
      }
    }
    // Always there, whoever is watching.
    const at = i => m.on[i]?.h.root.position;
    if (e.k === 'score' && e.kind !== 'ft') {
      const run = app.sim.rec(p).run || 0,
        d = app.sim.dir(e.team);
      this.paint(p.t);
      if (run >= 3 || (run === 2 && e.kind === 'dunk')) fx.burn(d);
      this.runs(p.t, e.pts);
    }
    if (e.k === 'miss' && (app.sim.rec(p).run || 0) <= -3) fx.freeze(app.sim.dir(p.t));
    if (e.k === 'steal' && at(e.p) && at(e.on)) {
      this.paint(p.t);
      fx.bolt(
        () => m.on[e.on].h.b.chest.getWorldPosition(new T.Vector3()).applyMatrix4(M4.copy(m.group.matrixWorld).invert()),
        () => m.ball.position,
        this.E,
        0.55,
      );
      fx.burst(m.ball.position, this.E, 24, 4);
    }
    if (e.k === 'block' && at(e.p)) {
      this.paint(p.t);
      const r = at(e.p),
        o = at(e.on) || r,
        y = Math.atan2(o.x - r.x, o.z - r.z);
      fx.wall(
        V.set(r.x + Math.sin(y) * 0.45, Math.max(2.3, m.ball.position.y), r.z + Math.cos(y) * 0.45),
        y,
        W2.copy(this.B).lerp(this.E, 0.4).multiplyScalar(1.6),
      );
      fx.burst(m.ball.position, this.E, 40, 6);
    }
    if (e.k === 'move' && at(e.p) && this.level !== 'off') {
      this.paint(p.t);
      const h = m.on[e.p].h;
      [0, 0.09, 0.18].forEach(t => fx.run(t + 0.01, null, () => fx.ghost(h, this.dim(p.t), 0.4)));
    }
    if ((c?.wait || c?.kind === 'fire') && !c.screen) return;
    // Scenes.
    if (e.k === 'gather' && e.kind === 'dunk' && !e.oop && e.doom == null) this.want('dunk', e.p, { big: e.con > 0.3 || this.hot(p) });
    if (e.k === 'pass' && e.kind === 'lob') this.want('oop', e.to, { from: e.p, big: 1 });
    if (e.k === 'chase') this.want('chase', e.p, { foe: e.on, big: 1 });
    if (e.k === 'shot' && e.kind !== 'dunk') {
      const last = S.q >= app.sim.periods && Math.abs(S.score[0] - S.score[1]) <= 3;
      if (e.kind === 'jump' && S.clock > 0 && S.clock <= (e.T || 1) + 0.12 && (last || e.made)) this.want('buzzer', e.p, { big: 1, T: e.T, last });
      else if (e.made && e.three) this.want('three', e.p, { T: e.T, big: this.hot(p) || e.q >= 1 });
      else if (e.made && e.fade) this.want('fade', e.p, { T: e.T, big: e.con > 0.35 });
    }
    if (e.k === 'block' && c?.kind !== 'chase') this.want('block', e.p, { foe: e.on, big: 1 });
    if (e.k === 'ankle') this.want('ankle', e.by, { foe: e.p, big: 1 });
    if (e.k === 'rebound' && e.near >= 2) this.want('board', e.p, { big: 0, rare: 24 });
    if (e.k === 'streak' && e.run === 3) this.want('fire', e.p, { big: 1 });
  }
  hot(p) {
    return this.app.sim.heat(p) >= 2;
  }
  dim(t) {
    this.paint(t);
    return this.B.clone().multiplyScalar(0.9);
  }
  // One side scoring in a burst: the whole five heats up.
  runs(t, pts) {
    const R = (this.run ??= { t, n: 0 });
    if (R.t !== t) Object.assign(R, { t, n: 0, told: 0 });
    R.n += pts;
    if (R.n < 8 || R.told) return;
    R.told = 1;
    const app = this.app,
      n = app.match.clubs[t];
    this.fx.wave(t, app.sim);
    app.audio.warm(true);
    if (!app.venue) app.ui.toast(`🔥 Heat wave! ${nick(n)} on a ${R.n}–0 run`, t === (app.match.side ?? 0) ? 'good' : '');
    app.match.arena.led(`HEAT WAVE   ${R.n}-0 RUN`, app.match.kits[t].court);
  }
  want(kind, p, o = {}) {
    const app = this.app,
      S = app.sim.S,
      mine = this.side === S.pl[p]?.t && this.side != null,
      now = this.time,
      busy = this.on;
    if (!app.match.on[p] || app.photo || app.intro || app.match.rep) return;
    if (!mine) {
      // Everyone else sees it on the big screen.
      if (this.side != null) this.accent(S.pl[p].t);
      if (busy || now - this.last < 9 || o.rare) return;
      return this.start(kind, p, { ...o, screen: 1, long: 1 });
    }
    const lv = this.level;
    if (lv === 'off' || app.ui.modal) return this.accent(S.pl[p].t);
    if (busy && !busy.screen) {
      // A third straight make is announced once the shot itself has had its moment.
      if (kind === 'fire') busy.next = [kind, p, o];
      return;
    }
    if (o.rare && now - this.last < o.rare) return;
    const must = ['buzzer', 'oop', 'chase', 'fire', 'ankle'].includes(kind),
      first = !this.seen[kind],
      long = lv === 'full' && (must || first || (o.big && now - this.last > 14) || now - this.last > 38);
    // Routine ones do not take the camera twice in a row.
    if (!long && now - this.small < 7) return this.accent(S.pl[p].t);
    this.seen[kind] = 1;
    if (long) this.last = now;
    this.small = now;
    this.start(kind, p, { ...o, long });
  }
  // The smallest version: edge lines and a streak behind the ball. The camera stays yours.
  accent(t) {
    if (this.on) return;
    this.paint(t);
    this.fx.trail(this.B.clone().multiplyScalar(1.4), 0.9);
    this.acT = 0.7;
  }
  start(kind, p, o) {
    const app = this.app,
      m = app.match,
      S = app.sim.S,
      G = PLAYS[kind],
      q = S.pl[p],
      // The basket the play is at, which for a defender is the one behind them.
      d = kind === 'board' ? Math.sign(q.x) || 1 : app.sim.dir(['chase', 'block'].includes(kind) ? 1 - q.t : q.t);
    this.stop(0);
    this.paint(q.t);
    const r = m.on[p].h.root.position;
    this.on = {
      kind,
      G,
      p,
      t: 0,
      st: 0,
      stage: 0,
      hit: 0,
      wait: G.flight || G.pre > 0,
      d,
      col: this.B.clone().multiplyScalar(1.5),
      hi: this.E.clone(),
      // Turn toward the middle of the floor, where there is room for a lens.
      sg: r.z * d > 0 ? 1 : -1,
      base: kind === 'fire' ? m.on[p].h.root.rotation.y : Math.atan2(d * C.RX - r.x, -r.z),
      at0: r.clone(),
      ...o,
    };
    const c = this.on;
    c.n = this.live && !o.screen ? 1 : 0;
    // Mid-play the backdrop wipes in; a scene that opens on the contact cuts straight to it.
    this.eat = c.wait ? 70 : 9;
    if (!c.wait && !c.screen && kind !== 'fire' && kind !== 'board') this.w = 1;
    if (!c.screen) {
      app.audio.rise?.(c.long);
      app.input.feel?.('tap');
    } else this.feedOn();
    if (kind !== 'board') this.fx.trail(c.col, 3);
    if (!c.wait) this.strike();
    if (kind === 'fire' && !c.screen) app.audio.warm(true);
  }
  // Contact. One hard frame, then everything flies.
  strike() {
    const c = this.on,
      app = this.app,
      m = app.match,
      b = m.ball.position,
      fx = this.fx;
    if (!c || c.hit) return;
    c.hit = 1e-4;
    c.wait = 0;
    const hoop = H.set(c.d * C.RX, C.RY, 0),
      root = m.on[c.p].h.root.position,
      full = c.long || c.screen;
    if (c.kind === 'fire') {
      for (const k of [0, 0.35, 0.7]) fx.ring(V.copy(root).setY(0.04), c.col, { r: 3 + k * 3, life: 0.9, delay: k });
      return;
    }
    if (c.kind === 'ankle') {
      this.jolt(0.35);
      return;
    }
    const at = ['block', 'chase', 'board'].includes(c.kind) ? P.copy(b) : P.copy(hoop);
    fx.burst(at, c.col, full ? 90 : 45, full ? 8 : 5);
    fx.ring(at, c.hi, { r: full ? 3.4 : 2, n: 'cam', life: 0.55 });
    if (['dunk', 'oop'].includes(c.kind)) {
      fx.ring(V.copy(at).setY(C.RY), c.col, { r: 4.2, n: 'y', life: 0.7, delay: 0.05 });
      fx.ring(V.set(at.x - c.d * 0.6, 0.04, 0), c.col, { r: 4, n: 'y', life: 0.8, delay: 0.12, w: 0.24 });
      m.arena.hoops[c.d > 0 ? 1 : 0].rattle(full ? 1.8 : 0.8);
    } else if (['three', 'fade', 'buzzer'].includes(c.kind)) {
      fx.ring(V.copy(hoop), c.col, { r: 2.2, n: 'y', life: 0.75 });
      m.arena.hoops[c.d > 0 ? 1 : 0].swish(full ? 2.1 : 1.5);
      if (c.kind === 'buzzer')
        for (const k of [0.2, 0.45, 0.7]) fx.ring(V.copy(hoop), k > 0.4 ? c.hi : c.col, { r: 4 + k * 6, n: 'cam', life: 1, delay: k });
    } else if (c.kind === 'board') fx.ring(V.copy(root).setY(0.04), c.col, { r: 2.4, delay: 0.5, life: 0.7 });
    if (!c.screen) {
      this.jolt(full && c.kind !== 'three' && c.kind !== 'fade' ? 0.6 : 0.22);
      if (full && c.kind !== 'board') this.imp = c.G.hold || 0.11;
      app.audio.boom();
      if (full) app.audio.slam?.();
      app.input.feel?.('bump');
      if (full && c.kind !== 'buzzer') this.word(c.G.word);
    }
  }
  word(t) {
    const app = this.app;
    if (app.opt.messages) app.ui.shout?.(t, this.app.match.kits[this.app.sim.S.pl[this.on.p].t].court);
  }
  jolt(k) {
    this.shake = Math.max(this.shake, k);
  }
  stop(fade = 0.3) {
    const c = this.on;
    if (!c) return;
    if (c.screen) this.feedOff(c);
    this.on = null;
    this.fadeT = fade ? 1 / fade : 99;
    this.imp = 0;
    const n = c.next;
    if (n && !c.screen && fade) {
      this.last = -99;
      this.start(n[0], n[1], { ...n[2], long: this.level === 'full' });
    }
  }
  get skippable() {
    const c = this.on;
    return !!c && !c.screen && c.long && c.t > 0.3;
  }
  // How fast time runs this frame.
  rate() {
    const c = this.on;
    if (!c || c.screen || this.live) return 1;
    if (this.imp > 0) return 0.03;
    const { G } = c;
    let k = 1;
    if (!c.hit) {
      if (G.flight) {
        const u = c.st / (c.T || 1);
        k = c.kind === 'buzzer' ? (u < 0.2 ? 0.2 : u < 0.8 ? 0.42 : 0.26) : u < 0.16 ? 0.2 : u < 0.72 ? 0.62 : 0.3;
      } else if (c.kind === 'oop' && !c.stage) k = 0.5;
      else k = G.rate(clamp(c.st / G.pre));
    } else {
      const u = c.hit / G.tail;
      k = c.kind === 'ankle' ? (u < 0.62 ? 0.3 : lerp(0.3, 1, (u - 0.62) / 0.38)) : c.kind === 'fire' ? 0.3 : lerp(0.3, 1, ss(0.1, 0.85, u));
    }
    return c.long ? k : lerp(k, 1, 0.45);
  }
  // Before the players move. Returns the scaled time step.
  before(dt) {
    this.time += dt;
    const k = this.rate();
    this.k = k;
    return dt * k;
  }
  update(dt) {
    const app = this.app,
      m = app.match,
      c = this.on;
    if (!m) return;
    if ((m.ink || app.day.live) && app.mode !== 'home')
      this.fx.update(app.ui.modal && !this.live ? 0 : dt * (this.k ?? 1) ** 0.6, app.sim, app.stage.camera);
    this.imp = Math.max(0, (this.imp || 0) - dt);
    this.shake = Math.max(0, this.shake - dt * 1.1);
    if (!c) return;
    if (m.rep || app.photo || (app.ui.modal && !c.screen && !this.live) || !m.on[c.p]) return this.stop(0);
    c.t += dt;
    c.st += dt * (this.k ?? 1);
    if (c.hit) c.hit += this.imp > 0 ? 0 : dt;
    const { G } = c;
    if (c.hit > G.tail * (c.long || c.screen ? 1 : 0.6)) return this.stop(0.35);
    if (!c.hit && (c.st > (G.flight ? (c.T || 1) + 0.5 : c.kind === 'oop' ? 1.8 : G.pre + 0.6) || c.t > 7)) return this.stop(0.3);
    this.dress(c, dt);
  }
  // The energy around the people in the scene.
  dress(c, dt) {
    const fx = this.fx,
      m = this.app.match,
      h = m.on[c.p].h,
      b = m.ball.position,
      r = h.root.position;
    if (c.kind !== 'fire') fx.aura(h, c.col, c.kind === 'buzzer' ? 0.35 : 0.7, { deep: this.A });
    c.g = (c.g ?? 0) - dt * (this.k ?? 1);
    if (['dunk', 'oop', 'chase', 'ankle'].includes(c.kind) && c.g < 0 && !c.hit) {
      c.g = 0.09;
      fx.ghost(h, this.dim(this.app.sim.S.pl[c.p].t), 0.32);
    }
    const S = (n, f) => {
      c.due = (c.due || 0) + n * dt;
      while (c.due > 1) {
        c.due--;
        f();
      }
    };
    if (c.kind === 'fire')
      S(c.hit > 1.25 && c.hit < 1.85 ? 24 : 80, () => {
        // Flames climbing in a spiral.
        const a = Math.random() * 6.283 + c.t * 4,
          q = 0.6 + Math.random() * 0.5;
        fx.spark(
          r.x + Math.cos(a) * q,
          Math.random() * 0.4,
          r.z + Math.sin(a) * q,
          -Math.sin(a) * 2,
          1.6 + Math.random() * 2,
          Math.cos(a) * 2,
          Math.random() < 0.4 ? c.hi : FLAME,
          {
            life: 0.7,
            size: 0.13,
            g: -1.2,
            drag: 0.8,
          },
        );
      });
    else if (!c.hit && c.t < 6)
      S(['three', 'fade', 'buzzer'].includes(c.kind) ? 90 : 60, () => {
        const a = c.t * 22 + Math.random() * 0.5,
          q = 0.18;
        fx.spark(b.x, b.y + Math.sin(a) * q, b.z + Math.cos(a) * q, 0, Math.sin(a) * 0.8, Math.cos(a) * 0.8, Math.random() < 0.35 ? WHITE : c.col, {
          life: 0.5,
          size: 0.07,
          g: 0,
          drag: 1,
        });
      });
    if (c.kind === 'buzzer' && c.hit && !this.live && !c.screen && c.last) this.rush(c, dt * (this.k ?? 1));
  }
  // The rest of the five run to whoever made it.
  rush(c, dt) {
    const S = this.app.sim.S,
      s = S.pl[c.p];
    if (S.phase !== 'final') return;
    S.pl.forEach((q, i) => {
      if (i === c.p || q.t !== s.t) return;
      const dx = s.x - q.x,
        dz = s.z - q.z,
        D = Math.hypot(dx, dz);
      if (D < 1.05) {
        q.vx = q.vz = 0;
        this.app.match.over[i] ??= { a: ['handsup', 'clap'][i % 2] };
        return;
      }
      q.vx = (dx / D) * 5.4;
      q.vz = (dz / D) * 5.4;
      q.x += q.vx * dt;
      q.z += q.vz * dt;
      q.ang = Math.atan2(dx, dz);
    });
  }
  // ---- the lens ----
  // Everything in match space; the answer goes into this.cam.
  frame(dt) {
    const c = this.on,
      m = this.app.match,
      cam = this.cam,
      b = m.ball.position,
      h = m.on[c.p].h,
      { G } = c,
      root = P.copy(h.root.position);
    H.set(c.d * C.RX, C.RY - 0.1, 0);
    c.look ??= b.clone();
    let o,
      focus = H,
      mode = G.bg,
      near = 1.5;
    if (G.flight && !c.hit) {
      const u = clamp(c.st / (c.T || 1));
      if (c.long || c.screen) {
        // Face, then around, then alongside the ball, then the rim.
        if (u < 0.3) {
          o =
            c.kind === 'fade'
              ? keys(
                  [
                    [0, { a: 1.3, r: 2.4, y: 1.3, ly: 1.7, h: 0, f: 56, roll: 0.32 }],
                    [0.3, { a: 1.9, r: 2.7, y: 1.6, ly: 1.9, h: 0, f: 58, roll: 0.12 }],
                  ],
                  u,
                )
              : keys(
                  [
                    [0, { a: 0.35, r: 1.05, y: 1.72, ly: 1.78, h: 0, f: 40, roll: 0.05 }],
                    [0.12, { a: 0.6, r: 1.25, y: 1.72, ly: 1.85, h: 0, f: 44, roll: 0 }],
                    [0.3, { a: 2.5, r: 2.2, y: 1.6, ly: 2.15, h: 0, f: 60, roll: -0.08 }],
                  ],
                  u,
                );
          // From the side away from the shooting arm.
          this.polar(c, root, o, focus, cam, 1);
          mode = c.kind === 'fade' ? BRUSH : c.kind === 'buzzer' ? DARK : SPEED;
        } else if (u < 0.74) {
          // Beside the ball, slightly behind it.
          const s = c.sg;
          V.subVectors(H, c.at0).setY(0).normalize();
          cam.position.set(b.x - V.x * 1.25 - V.z * s * 0.75, b.y + 0.12, b.z - V.z * 1.25 + V.x * s * 0.75);
          L.lerpVectors(b, H, 0.3);
          cam.fov = 62;
          c.roll = 0.1 * s;
          near = 3.4;
          this.aim(cam, L, c.roll);
        } else this.rim(c, cam, (u - 0.74) / 0.26, dt);
      } else {
        if (u < 0.55) return false;
        this.rim(c, cam, (u - 0.55) / 0.45, dt);
      }
      return this.finish(c, mode, near);
    }
    if (G.flight) {
      const u = c.hit / G.tail;
      if (c.kind === 'buzzer' && u > 0.34) {
        // Back to the shooter as the place comes apart.
        this.polar(
          c,
          root,
          keys(
            [
              [0.34, { a: 0.7, r: 2.6, y: 0.7, ly: 1.4, h: 0, f: 62, roll: 0.08 }],
              [1, { a: 1.6, r: 4.6, y: 1.3, ly: 1.3, h: 0, f: 58, roll: 0 }],
            ],
            u,
          ),
          focus,
          cam,
        );
        mode = SPEED;
      } else this.rim(c, cam, 1 + u, dt);
      return this.finish(c, mode, near);
    }
    if (c.kind === 'oop' && !c.stage) {
      // Along the passer's arm, then with the ball.
      const f = m.on[c.from]?.h;
      if (c.t < 0.35 && f) {
        f.b.handR.getWorldPosition(W);
        m.group.worldToLocal(W);
        V.subVectors(H, f.root.position).setY(0).normalize();
        cam.position.set(W.x - V.x * 1.1 + V.z * 0.45, W.y + 0.35, W.z - V.z * 1.1 - V.x * 0.45);
        L.copy(b);
        cam.fov = 60;
      } else {
        V.subVectors(H, b).setY(0).normalize();
        cam.position.set(b.x - V.x * 1.7, b.y - 0.35, b.z - V.z * 1.7 + 0.5);
        L.copy(root)
          .setY(root.y + 1.8)
          .lerp(b, 0.45);
        cam.fov = 66;
      }
      this.aim(cam, L, 0.1);
      return this.finish(c, TUNNEL, 3.2);
    }
    if (c.kind === 'ankle') {
      const u = c.hit / G.tail,
        foe = m.on[c.foe]?.h.root.position || root;
      if (u < 0.2) this.polar(c, root, { a: 0.7, r: 1.35, y: 0.24, ly: 0.35, h: 0, f: 66, roll: 0.1 }, focus, cam);
      else if (u < 0.4) this.polar(c, foe, { a: 2.7 - u, r: 1.9, y: 0.3, ly: 0.7, h: 0, f: 64, roll: -0.16 }, focus, cam);
      else if (u < 0.55) this.polar(c, root, { a: -0.5, r: 1.2, y: 0.9, ly: 0.8, h: 0, f: 60, roll: 0.08 }, focus, cam);
      else {
        this.polar(c, root, { a: 3 - u * 0.3, r: 2.1 + u, y: 0.8, ly: 1.2, h: 0.12, f: 84, roll: 0 }, focus, cam);
        mode = TUNNEL;
      }
      return this.finish(c, mode, near);
    }
    if (!c.hit) {
      const u = clamp(c.st / G.pre);
      // The short one joins in the air.
      if (!c.long && !c.screen && u < 0.4) return false;
      o = keys(G.cam, u);
      near = c.kind === 'dunk' && u > 0.4 ? 1.9 : 1.5;
    } else o = keys(G.after, clamp(c.hit / G.tail));
    this.polar(c, root, o, focus, cam);
    return this.finish(c, mode, near);
  }
  polar(c, at, o, focus, cam, sg = c.sg) {
    const a = c.base + o.a * sg;
    cam.position.set(at.x + Math.sin(a) * o.r, o.y + at.y * 0.8, at.z + Math.cos(a) * o.r);
    // Never behind the glass or in the front row.
    cam.position.x = clamp(cam.position.x, -C.L - 1.1, C.L + 1.1);
    cam.position.z = clamp(cam.position.z, -C.W - 1.2, C.W + 1.2);
    if (cam.position.x * c.d > C.RX - 0.2 && Math.abs(cam.position.z) < 1.3) cam.position.z = 1.3 * (Math.sign(cam.position.z) || c.sg);
    L.set(at.x, at.y + o.ly, at.z).lerp(focus, o.h);
    // Close in, it is the face that matters, wherever this pose has put it.
    const near = ss(1.7, 1.15, o.r);
    if (near > 0 && o.ly > 1.5) {
      this.app.match.on[c.p].h.b.head.getWorldPosition(W);
      this.app.match.group.worldToLocal(W);
      W.y += 0.07;
      L.lerp(W, near);
      cam.position.y = lerp(cam.position.y, W.y - 0.05, near);
      cam.position.x += (W.x - at.x) * near;
      cam.position.z += (W.z - at.z) * near;
    }
    cam.fov = o.f;
    this.aim(cam, L, o.roll * sg);
  }
  rim(c, cam, u, dt) {
    const a = 0.75 + u * 0.35;
    cam.position.set(H.x - c.d * Math.cos(a) * 1.9, C.RY + 0.75 - u * 0.5, c.sg * Math.sin(a) * 1.9);
    cam.fov = 50 - Math.min(1, u) * 6;
    this.aim(cam, W.set(H.x, C.RY - 0.12, 0), 0.06 * c.sg);
  }
  aim(cam, at, roll) {
    cam.up.set(0, 1, 0);
    cam.lookAt(at);
    if (roll) cam.quaternion.multiply(Q.setFromAxisAngle(FWD, roll));
    this.tgt = (this.tgt || new T.Vector3()).copy(at);
  }
  // How far back the painted world begins, and where its lines run to.
  finish(c, mode, near) {
    const cam = this.cam,
      m = this.app.match,
      far = Math.max(
        cam.position.distanceTo(V.copy(m.on[c.p].h.root.position).setY(m.on[c.p].h.root.position.y + 1)),
        cam.position.distanceTo(this.tgt),
        cam.position.distanceTo(m.ball.position) < 7 ? cam.position.distanceTo(m.ball.position) : 0,
      );
    c.mode = mode;
    c.far = far + near;
    return true;
  }
  setBack(c, cam, asp) {
    const U = this.back.material.uniforms,
      O = this.over.material.uniforms;
    cam.updateMatrixWorld();
    V.copy(c.mode === TUNNEL || c.mode === SPEED ? H.set(c.d * C.RX, C.RY, 0) : this.tgt);
    if (c.mode === SPEED && c.kind !== 'dunk') V.copy(this.tgt);
    this.app.match.group.localToWorld(V).project(cam);
    const beh = V.z > 1 || Math.abs(V.x) > 1.4 || Math.abs(V.y) > 1.4;
    U.c.value.set(beh ? 0 : V.x, beh ? 0.1 : V.y);
    O.c.value.copy(U.c.value);
    U.A.value.copy(this.A);
    U.B.value.copy(this.B);
    U.E.value.copy(this.E);
    U.asp.value = O.asp.value = asp;
    U.t.value = O.t.value = c.t * 0.9;
    U.mode.value = c.mode;
    U.D.value = this.eat;
    U.n.value.set(cam.near, cam.far);
    U.k.value = c.kind === 'buzzer' ? (c.hit ? 1 : 0.25 + 0.6 * clamp(c.st / (c.T || 1))) : 1;
    O.E.value.copy(this.E);
  }
  // After the game camera has been placed: take over from it, or hand back to it.
  camera(dt) {
    const cam = this.app.stage.camera,
      c = this.on,
      stage = this.app.stage,
      asp = cam.aspect,
      u = stage.mOut.uniforms;
    let took = false;
    if (c && c.G) {
      if (!c.screen || this.app.venue) {
        this.cam.near = cam.near;
        this.cam.far = cam.far;
      }
      took = this.frame(dt);
      if (took) {
        this.paintFor(c);
        // Dissolves from the far seats in.
        const to = c.hit && c.hit > c.G.tail * 0.72 ? 70 : c.far;
        this.eat += (to - this.eat) * (1 - Math.exp(-dt * (to > this.eat ? 3 : 13)));
      }
    }
    const full = took && !c.screen;
    if (this.acT > 0) this.acT -= dt;
    this.lines += ((full ? 1 : this.acT > 0 && this.level !== 'off' ? 0.55 : 0) - this.lines) * (1 - Math.exp(-dt * 9));
    this.w = full ? Math.min(1, this.w + dt * 7) : Math.max(0, this.w - dt * (this.fadeT || 4));
    if (full) {
      (this.keep ??= new T.PerspectiveCamera()).position.copy(this.cam.position);
      this.keep.quaternion.copy(this.cam.quaternion);
      this.keep.fov = asp < 1 ? Math.min(96, this.cam.fov * 1.32) : this.cam.fov;
    }
    if (this.w > 0 && this.keep) {
      const w = ss(0, 1, this.w);
      cam.position.lerp(this.keep.position, w);
      cam.quaternion.slerp(Q2.copy(this.keep.quaternion), w);
      cam.fov = lerp(cam.fov, this.keep.fov, w);
      if (this.shake > 0) {
        const s = this.shake * this.shake * 0.35;
        cam.position.x += Math.sin(this.time * 83) * s * 0.5;
        cam.position.y = Math.max(0.12, cam.position.y + Math.sin(this.time * 71) * s);
      }
      cam.updateProjectionMatrix();
    }
    this.back.visible = full && this.w > 0.5;
    this.over.visible = this.lines > 0.02;
    const O = this.over.material.uniforms;
    O.k.value = this.lines * (full ? 0.6 : 1);
    if (full) this.setBack(c, cam, asp);
    else {
      O.asp.value = asp;
      O.t.value = this.time;
      O.E.value.copy(this.E);
    }
    // Impact frame and radial blur, where the picture goes through the finishing pass.
    const hard = this.imp > 0 && full;
    u.imp.value = hard ? 1 : 0;
    u.rad.value = full ? (hard ? 0.5 : 0.03 + this.shake * 0.45) : 0;
    u.fc.value.copy(this.B);
    if (full) {
      this.app.match.group.localToWorld(V.copy(this.tgt)).project(cam);
      u.fp.value.set(clamp(V.x * 0.5 + 0.5), clamp(V.y * 0.5 + 0.5));
    }
    O.w.value = hard && !stage.hdr ? 0.55 : 0;
    if (this.full !== full) this.app.ui.root.classList.toggle('scene', full);
    this.full = full;
    if (this.stageAo !== full) {
      this.stageAo = full;
      stage.aoOff = full;
    }
  }
  paintFor(c) {
    this.paint(this.app.sim.S.pl[c.p].t);
  }
  // Nobody stands between the lens and the scene.
  hide(list) {
    const c = this.on;
    if (!this.full || !c) return false;
    const cam = this.app.stage.camera.position,
      m = this.app.match,
      keep = new Set([c.p, c.foe, c.from]),
      t = this.tgt;
    const look = r => {
      if (!r.visible) return;
      V.subVectors(t, cam);
      const D = V.length(),
        x = r.position,
        k = ((x.x - cam.x) * V.x + (x.z - cam.z) * V.z) / Math.max(0.01, V.x * V.x + V.z * V.z),
        near = Math.hypot(x.x - cam.x, x.z - cam.z);
      if (near > 0.9 && (k < 0 || k > 0.85 || Math.hypot(cam.x + V.x * k - x.x, cam.z + V.z * k - x.z) > 0.55 || D < 0.4)) return;
      r.visible = false;
      list.push(r);
    };
    const alone = c.kind === 'fire' || c.kind === 'ankle';
    for (const [i, o] of Object.entries(m.on))
      if (o && !keep.has(+i)) {
        if (!alone) look(o.h.root);
        else if (o.h.root.visible) {
          o.h.root.visible = false;
          list.push(o.h.root);
        }
      }
    for (const r of m.refs)
      if (r.root.visible) {
        r.root.visible = false;
        list.push(r.root);
      }
    for (const k of ['ring', 'ring2', 'arrow'])
      if (m[k].visible) {
        m[k].visible = false;
        list.push(m[k]);
      }
    return true;
  }
  // ---- the big screen ----
  feedOn() {
    const app = this.app,
      st = app.stage,
      A = app.match.arena,
      q = app.q;
    if (app.venue || A.scr.map !== A.jt || app.match.boardLock) return;
    const [w, h] = { high: [768, 432], med: [512, 288], low: [320, 180] }[q] || [512, 288];
    this.rt ??= new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: q === 'low' ? 0 : 2 });
    this.feed = {
      camera: this.cam,
      target: this.rt,
      every: q === 'high' ? 1 : 2,
      phase: 0,
      before: () => {
        const c = this.on;
        A.scr.map = A.jt;
        this.cam.aspect = 16 / 9;
        this.cam.updateProjectionMatrix();
        if (c?.mode != null) this.setBack(c, this.cam, 16 / 9);
        this.keepV = [this.back.visible, this.over.visible, this.over.material.uniforms.k.value];
        this.back.visible = this.over.visible = c?.mode != null;
        this.over.material.uniforms.k.value = 1;
      },
      after: () => {
        [this.back.visible, this.over.visible, this.over.material.uniforms.k.value] = this.keepV;
        A.scr.map = this.rt.texture;
      },
    };
    st.feeds = [...st.feeds, this.feed];
    this.onA = A;
  }
  feedOff(c) {
    if (!this.feed) return;
    const st = this.app.stage,
      A = this.onA,
      m = this.app.match;
    st.feeds = st.feeds.filter(f => f !== this.feed);
    this.feed = null;
    if (A.scr.map === this.rt?.texture) A.scr.map = A.jt;
    // Then the graphic: the word, the name and the number.
    if (m && m.arena === A && !m.boardLock && c?.hit && this.app.sim.S.pl[c.p]) {
      const p = this.app.sim.info(this.app.sim.S.pl[c.p]);
      this.card = 2.4;
      m.boardLock = 1;
      A.board({ big: c.G.word, line: `#${p.number} ${p.name.toUpperCase()}`, burst: this.app.match.kits[this.app.sim.S.pl[c.p].t].court });
      this.cardOf = m;
    }
  }
  tail(dt) {
    if (this.card > 0 && (this.card -= dt) <= 0 && this.cardOf === this.app.match) this.app.match.boardLock = 0;
  }
  // The set in the break room cuts to the same angle.
  tv(cam) {
    const c = this.on;
    if (!c?.screen || c.mode == null) return false;
    cam.position.copy(this.cam.position);
    cam.quaternion.copy(this.cam.quaternion);
    cam.fov = this.cam.fov;
    cam.updateProjectionMatrix();
    return true;
  }
  tvBack(cam, on) {
    const c = this.on,
      show = on && !!c?.screen && c.mode != null;
    if (show) this.setBack(c, cam, 16 / 9);
    this.back.visible = this.over.visible = show;
    this.over.material.uniforms.k.value = show ? 1 : 0;
  }
  // The match is going away.
  drop() {
    if (this.on) {
      this.on.next = null;
      this.stop(0);
    }
    this.card = 0;
    this.w = 0;
    this.run = null;
    this.app.match?.ink?.dispose();
    if (this.app.match) this.app.match.ink = null;
    this.back.visible = this.over.visible = false;
    this.full = false;
    this.app.ui.root.classList.remove('scene');
  }
}
const W2 = new T.Color(),
  FLAME = new T.Color(2.2, 0.6, 0.08);
