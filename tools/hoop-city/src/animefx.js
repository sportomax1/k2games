// The drawn-on energy of the big moments: auras, ghosts, shockwaves, sparks, ribbons, lightning,
// and fire or ice on the rim. Everything is pooled and lives in the match group.
import * as T from 'three';
import { C } from './sim.js';
import { clamp, lerp } from './anim.js';

const NOISE = `float H(float n){return fract(sin(n*127.1)*43758.5453);}float H2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H2(i),H2(i+vec2(1,0)),f.x),mix(H2(i+vec2(0,1)),H2(i+vec2(1,1)),f.x),f.y);}
float F(vec2 p){return N(p)*.55+N(p*2.1+7.)*.3+N(p*4.3+3.)*.15;}`;
export { NOISE };
const V = new T.Vector3(),
  W = new T.Vector3(),
  Q = new T.Vector3(),
  ADD = { transparent: true, depthWrite: false, blending: T.AdditiveBlending },
  MAX = 420,
  SEG = 44;

// A shell a little outside the body, bright at the edges and licking upward.
const shellMat = () =>
  new T.ShaderMaterial({
    ...ADD,
    uniforms: { c: { value: new T.Color() }, d: { value: new T.Color() }, k: { value: 0 }, t: { value: 0 }, w: { value: 0.03 }, ice: { value: 0 } },
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
uniform float w,t,ice;varying vec3 vn,vv,vp;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position;
#include <skinning_vertex>
vp=transformed;vec3 n=normalize(objectNormal);
transformed+=n*(w+(1.-ice)*w*.35*sin(transformed.y*17.-t*11.+transformed.x*9.));
vec4 mv=modelViewMatrix*vec4(transformed,1.);vv=-mv.xyz;vn=normalize(normalMatrix*n);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 c,d;uniform float k,t,ice;varying vec3 vn,vv,vp;${NOISE}
void main(){float f=1.-abs(dot(normalize(vv),normalize(vn)));float e=pow(f,2.2);
float n=F(vec2(vp.x*5.+vp.z*4.,vp.y*3.4-t*mix(2.6,.12,ice)));float s=mix(smoothstep(.25,.7,n),step(.52,n)*.7+.3,ice);
gl_FragColor=vec4(mix(d,c,e)*(e*1.5+.1)*s*k*1.7*smoothstep(.7,2.4,length(vv)),1.);}`,
  });
const flatMat = () => {
  const m = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: 6,
    polygonOffsetUnits: 400,
  });
  m.toneMapped = false;
  return m;
};

export class FX {
  constructor(match) {
    this.m = match;
    this.g = new T.Group();
    this.g.name = 'anime';
    match.group.add(this.g);
    this.t = 0;
    this.auras = new Map();
    this.jobs = [];
    this._sparks();
    this._ribbon();
    this.rings = [];
    this.ghosts = [];
    this.puff = {};
  }
  // ---- sparks ----
  _sparks() {
    const g = (this.sg = new T.BufferGeometry());
    this.sp = new Float32Array(MAX * 3);
    this.sc = new Float32Array(MAX * 3);
    this.ss = new Float32Array(MAX);
    g.setAttribute('position', new T.BufferAttribute(this.sp, 3));
    g.setAttribute('tint', new T.BufferAttribute(this.sc, 3));
    g.setAttribute('size', new T.BufferAttribute(this.ss, 1));
    this.sm = new T.ShaderMaterial({
      ...ADD,
      uniforms: { h: { value: 800 } },
      vertexShader: `attribute float size;attribute vec3 tint;varying vec3 c;uniform float h;void main(){vec4 m=modelViewMatrix*vec4(position,1.);c=tint*smoothstep(.35,1.6,-m.z);gl_Position=projectionMatrix*m;gl_PointSize=size*h*projectionMatrix[1][1]*.5/max(.3,-m.z);}`,
      fragmentShader: `varying vec3 c;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);float a=smoothstep(1.,0.,r);a=a*a*.7+smoothstep(.34,.26,r);if(a<.01)discard;gl_FragColor=vec4(c*a,1.);}`,
    });
    this.sparks = new T.Points(g, this.sm);
    this.sparks.frustumCulled = false;
    this.sparks.visible = false;
    this.g.add(this.sparks);
    this.parts = Array.from({ length: MAX }, () => ({ t: 1, life: 0 }));
    this.pi = 0;
  }
  spark(x, y, z, vx, vy, vz, col, o = {}) {
    const q = this.parts[this.pi];
    this.pi = (this.pi + 1) % MAX;
    Object.assign(q, {
      t: 0,
      life: o.life || 0.6,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      r: col.r,
      g: col.g,
      b: col.b,
      s: o.size || 0.1,
      g0: o.g ?? 5,
      drag: o.drag ?? 1.4,
    });
  }
  burst(p, col, n = 60, sp = 7, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        y = o.flat ? (Math.random() - 0.5) * 0.3 : Math.random() * 2 - 1,
        s = Math.sqrt(1 - y * y),
        v = sp * (0.35 + Math.random() * 0.8);
      this.spark(p.x, p.y, p.z, Math.cos(a) * s * v, y * v + (o.up || 0), Math.sin(a) * s * v, Math.random() < 0.3 ? WHITE : col, {
        size: 0.05 + Math.random() * 0.11,
        life: 0.35 + Math.random() * 0.5,
        ...o,
      });
    }
  }
  // ---- shockwaves: normal 'y' lies flat, 'x' stands facing the length of the court ----
  ring(p, col, { r = 2.4, life = 0.6, n = 'y', w = 0.16, delay = 0 } = {}) {
    let q = this.rings.find(q => q.t >= q.life);
    if (!q) {
      if (this.rings.length > 9) return;
      const m = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          ...ADD,
          side: T.DoubleSide,
          uniforms: { c: { value: new T.Color() }, u: { value: 0 }, w: { value: 0.1 } },
          vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader: `uniform vec3 c;uniform float u,w;varying vec2 q;${NOISE}
void main(){float r=length(q),a=atan(q.y,q.x);float e=1.-pow(1.-u,3.);float R=e*.9;float j=(H(floor(a*9.))-.5)*.08*u;
float o=smoothstep(w,0.,abs(r-R-j));o=o*o+.25*smoothstep(R,R*.4,r)*0.+.35*smoothstep(R-w*3.,R,r)*step(r,R);if(o*(1.-u)<.01)discard;gl_FragColor=vec4(mix(c,vec3(1.),o*o*.5)*o*(1.-u)*1.25,1.);}`,
        }),
      );
      m.frustumCulled = false;
      this.g.add(m);
      this.rings.push((q = { m, t: 1, life: 0 }));
    }
    Object.assign(q, { t: -delay, life });
    q.m.position.copy(p);
    q.m.rotation.set(n === 'y' ? -Math.PI / 2 : 0, n === 'x' ? Math.PI / 2 : 0, 0);
    if (n === 'cam') q.m.userData.cam = 1;
    else q.m.userData.cam = 0;
    q.m.scale.setScalar(r);
    q.m.material.uniforms.c.value.copy(col);
    q.m.material.uniforms.w.value = w;
  }
  // ---- the streak the ball leaves ----
  _ribbon() {
    const g = (this.rg = new T.BufferGeometry()),
      n = SEG * 2;
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('u', new T.BufferAttribute(new Float32Array(n * 2), 2));
    const ix = [];
    for (let i = 0; i < SEG - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(ix);
    this.rm = new T.ShaderMaterial({
      ...ADD,
      side: T.DoubleSide,
      uniforms: { c: { value: new T.Color() }, t: { value: 0 }, k: { value: 1 } },
      vertexShader: `attribute vec2 u;varying vec2 v;void main(){v=u;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 c;uniform float t,k;varying vec2 v;${NOISE}
void main(){float e=1.-abs(v.y);float n=F(vec2(v.x*7.+t*7.,v.y*2.+t));float a=smoothstep(.1,.9,e*(.55+n*.7))*(1.-v.x);float s=pow(e,7.)*(1.-v.x);gl_FragColor=vec4((c*a*1.5+vec3(1.)*s)*k,1.);}`,
    });
    this.ribbon = new T.Mesh(g, this.rm);
    this.ribbon.frustumCulled = false;
    this.ribbon.visible = false;
    this.g.add(this.ribbon);
    this.path = [];
    this.rk = 0;
  }
  trail(col, secs = 1.2) {
    this.rm.uniforms.c.value.copy(col);
    this.trailT = secs;
    if (!this.ribbon.visible) this.path.length = 0;
  }
  _ribbonTick(dt, cam) {
    const b = this.m.ball.position;
    this.trailT = Math.max(0, (this.trailT || 0) - dt);
    this.rk = clamp(this.rk + (this.trailT > 0 ? dt * 8 : -dt * 3));
    this.ribbon.visible = this.rk > 0.01;
    if (!this.ribbon.visible) return;
    const L = this.path;
    if (!L.length || L[0].distanceTo(b) > 0.05) {
      if (L.length && L[0].distanceTo(b) > 2.5) L.length = 0;
      L.unshift(b.clone());
      if (L.length > SEG) L.pop();
    }
    const P = this.rg.attributes.position.array,
      U = this.rg.attributes.u.array;
    for (let i = 0; i < SEG; i++) {
      const p = L[Math.min(i, L.length - 1)] || b,
        q = L[Math.min(i + 1, L.length - 1)] || b,
        o = L[Math.max(0, Math.min(i, L.length - 1) - 1)] || b,
        u = i / (SEG - 1);
      V.subVectors(o, q);
      W.subVectors(cam.position, p);
      this.g.parent?.worldToLocal(W.copy(cam.position)).sub(p);
      V.cross(W);
      const l = V.length(),
        w = l > 1e-5 ? (0.17 * (1 - u * 0.75)) / l : 0;
      V.multiplyScalar(w);
      for (const s of [0, 1]) {
        const k = (i * 2 + s) * 3,
          f = s ? 1 : -1;
        Q.set(p.x + V.x * f, p.y + V.y * f, p.z + V.z * f);
        this.g.localToWorld(Q);
        P[k] = Q.x;
        P[k + 1] = Q.y;
        P[k + 2] = Q.z;
        U[(i * 2 + s) * 2] = u;
        U[(i * 2 + s) * 2 + 1] = f;
      }
    }
    this.rg.attributes.position.needsUpdate = this.rg.attributes.u.needsUpdate = true;
    this.rm.uniforms.k.value = this.rk;
  }
  // ---- a body wrapped in light. k eases to 0 when nobody asks for it. ----
  aura(h, col, k, o = {}) {
    let a = this.auras.get(h);
    if (!a) {
      if (k <= 0 || this.auras.size > 5) return;
      const mat = shellMat(),
        L = ['body', 'jersey', 'shorts', 'outfit']
          .map(n => h.meshes[n])
          .filter(Boolean)
          .map(src => {
            const s = new T.SkinnedMesh(src.geometry, mat);
            s.bind(h.skeleton, new T.Matrix4());
            s.frustumCulled = false;
            s.renderOrder = 3;
            h.root.add(s);
            return s;
          });
      this.auras.set(h, (a = { mat, L, k: 0 }));
    }
    a.want = k;
    a.hold = o.hold ?? 0.15;
    const U = a.mat.uniforms;
    U.c.value.copy(col);
    U.d.value.copy(o.deep || col).multiplyScalar(0.5);
    U.ice.value = o.ice ? 1 : 0;
    U.w.value = o.w || 0.026;
  }
  _auraTick(dt) {
    for (const [h, a] of this.auras) {
      if ((a.hold -= dt) < 0) a.want = 0;
      a.k += (a.want - a.k) * Math.min(1, dt * 7);
      a.mat.uniforms.k.value = a.k;
      a.mat.uniforms.t.value = this.t;
      if (a.k < 0.01 && !a.want) {
        a.L.forEach(s => s.removeFromParent());
        a.mat.dispose();
        this.auras.delete(h);
      }
    }
  }
  // ---- where they were a moment ago ----
  ghost(h, col, life = 0.5) {
    let q = this.ghosts.find(q => q.t >= q.life);
    if (!q) {
      if (this.ghosts.length > 7) return;
      this.ghosts.push((q = { m: null, t: 1, life: 0 }));
    }
    q.m?.removeFromParent();
    q.m?.skeleton.dispose();
    const src = h.meshes.jersey || h.meshes.outfit || h.meshes.body,
      all = [h.meshes.body, src];
    const bones = h.bones.map(b => {
      const o = new T.Bone();
      o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false;
      o.matrixWorld.copy(b.matrixWorld);
      return o;
    });
    const sk = new T.Skeleton(bones, h.skeleton.boneInverses),
      mat = (q.mat ??= flatMat()),
      g = new T.Group();
    for (const s of all) {
      const m = new T.SkinnedMesh(s.geometry, mat);
      m.bind(sk, new T.Matrix4());
      m.frustumCulled = false;
      g.add(m);
    }
    g.skeleton = sk;
    mat.color.copy(col);
    Object.assign(q, { m: g, t: 0, life });
    this.g.add(g);
  }
  // ---- lightning from a to b (functions, so it follows them) ----
  bolt(a, b, col, life = 0.4) {
    const n = 14,
      g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 18), 3));
    const mat = flatMat();
    mat.color.copy(col).multiplyScalar(2.2);
    mat.side = T.DoubleSide;
    const m = new T.Mesh(g, mat);
    m.frustumCulled = false;
    this.g.add(m);
    let next = 0;
    this.run(
      life,
      (u, dt, cam) => {
        mat.opacity = 1 - u * u;
        if ((next -= dt) > 0) return;
        next = 0.045;
        const A = a(),
          B = b(),
          P = g.attributes.position.array,
          pts = [];
        for (let i = 0; i <= n; i++) {
          const k = i / n,
            j = Math.sin(k * Math.PI) * 0.32;
          pts.push(
            new T.Vector3(lerp(A.x, B.x, k), lerp(A.y, B.y, k), lerp(A.z, B.z, k)).add(
              V.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(j * 2),
            ),
          );
        }
        this.g.worldToLocal(Q.copy(cam.position));
        for (let i = 0; i < n; i++) {
          const p = pts[i],
            q = pts[i + 1];
          V.subVectors(q, p)
            .cross(W.subVectors(Q, p))
            .setLength(0.022 * (1.4 - i / n));
          P.set(
            [
              p.x - V.x,
              p.y - V.y,
              p.z - V.z,
              p.x + V.x,
              p.y + V.y,
              p.z + V.z,
              q.x + V.x,
              q.y + V.y,
              q.z + V.z,
              p.x - V.x,
              p.y - V.y,
              p.z - V.z,
              q.x + V.x,
              q.y + V.y,
              q.z + V.z,
              q.x - V.x,
              q.y - V.y,
              q.z - V.z,
            ],
            i * 18,
          );
        }
        g.attributes.position.needsUpdate = true;
      },
      () => {
        m.removeFromParent();
        g.dispose();
        mat.dispose();
      },
    );
  }
  // ---- "no": a wall of hexagons in front of the blocker ----
  wall(p, yaw, col) {
    const mat = new T.ShaderMaterial({
        ...ADD,
        side: T.DoubleSide,
        uniforms: { c: { value: col.clone() }, u: { value: 0 } },
        vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform vec3 c;uniform float u;varying vec2 q;
float hx(vec2 p){p=abs(p);return max(dot(p,normalize(vec2(1.,1.732))),p.x);}
void main(){vec2 p=q*vec2(4.6,4.6),r=vec2(1.,1.732),h=r*.5;vec2 a=mod(p,r)-h,b=mod(p-h,r)-h;vec2 g=dot(a,a)<dot(b,b)?a:b;float e=smoothstep(.4,.5,hx(g));
float d=length(q);float w=smoothstep(.22,0.,abs(d-u*1.3));float m=smoothstep(1.,.55,d)*(1.-u);gl_FragColor=vec4(c*((e*.9+.08)*m*1.6+w*e*2.2*(1.-u)),1.);}`,
      }),
      m = new T.Mesh(new T.PlaneGeometry(3, 3), mat);
    m.position.copy(p);
    m.rotation.y = yaw;
    m.frustumCulled = false;
    this.g.add(m);
    this.run(
      0.75,
      u => (mat.uniforms.u.value = u),
      () => {
        m.removeFromParent();
        m.geometry.dispose();
        mat.dispose();
      },
    );
  }
  run(T0, tick, end) {
    this.jobs.push({ t: 0, T: T0, tick, end });
  }
  // ---- the rim ----
  // Fire: the net burns out from the rim. It comes back whole.
  burn(d) {
    const c = new T.Vector3(d * C.RX, C.RY, 0);
    this.run(1.7, (u, dt) => {
      const n = Math.round((1 - u) * dt * 190);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283,
          y = -Math.random() * 0.42,
          r = 0.23 * (1 + y * 0.8);
        this.spark(c.x + Math.cos(a) * r, c.y + y, c.z + Math.sin(a) * r, 0, 1 + Math.random() * 1.2, 0, Math.random() < 0.4 ? GOLD : FIRE, {
          life: 0.3 + Math.random() * 0.35,
          size: 0.1 + Math.random() * 0.12,
          g: -1,
          drag: 0.4,
        });
      }
    });
  }
  freeze(d) {
    const H = this.m.arena.hoops[d > 0 ? 1 : 0],
      c = new T.Vector3(d * C.RX, C.RY, 0),
      mat = new T.MeshPhysicalMaterial({
        color: 0xbfe6ff,
        roughness: 0.08,
        transparent: true,
        opacity: 0.85,
        emissive: 0x2f7fb8,
        emissiveIntensity: 0.35,
      }),
      geo = new T.ConeGeometry(0.02, 1, 6).translate(0, -0.5, 0),
      g = new T.Group(),
      L = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283,
        m = new T.Mesh(geo, mat);
      m.position.set(c.x + Math.cos(a) * 0.236, c.y - 0.008, Math.sin(a) * 0.236);
      m.userData.l = 0.07 + Math.random() * 0.17;
      g.add(m);
      L.push(m);
    }
    const t = new T.Mesh(new T.TorusGeometry(0.236, 0.02, 8, 40).rotateX(Math.PI / 2), mat);
    t.position.copy(c);
    g.add(t);
    this.g.add(g);
    this.burst(c, ICE, 26, 2, { life: 0.9, size: 0.05 });
    this.run(
      4.2,
      u => {
        const k = clamp(u * 7);
        L.forEach(m => m.scale.set(k, m.userData.l * k, k));
        t.scale.setScalar(k > 0.05 ? 1 : 0.001);
        mat.opacity = 0.85 * clamp((1 - u) * 5);
        g.position.y = -(H.sh || 0) * 0.03;
      },
      () => {
        this.burst(c, ICE, 18, 1.4, { life: 0.7, size: 0.05 });
        g.removeFromParent();
        geo.dispose();
        t.geometry.dispose();
        mat.dispose();
      },
    );
  }
  // ---- what hot and cold hands look like while they play ----
  streaks(dt, sim) {
    const S = sim.S;
    if (['idle', 'break', 'final'].includes(S.phase) && !this.always) return;
    S.pl.forEach((p, i) => {
      const n = sim.heat(p),
        m = this.m.on[i],
        run = sim.rec(p).run || 0;
      if (!m || Math.abs(n) < 2 || run > 9) return;
      const root = m.h.root.position;
      if (n > 0) {
        this.aura(m.h, FIRE, 0.75, { deep: RED });
        const sp = Math.hypot(p.vx, p.vz);
        if (sp > 1.5 && Math.random() < dt * 34)
          this.spark(
            root.x + (Math.random() - 0.5) * 0.3,
            0.06,
            root.z + (Math.random() - 0.5) * 0.3,
            0,
            0.8 + Math.random(),
            0,
            Math.random() < 0.4 ? GOLD : FIRE,
            { life: 0.5, size: 0.16, g: -0.6, drag: 1 },
          );
      } else {
        this.aura(m.h, ICE, 0.6, { ice: 1, w: 0.012, deep: DEEP });
        // Breath you can see.
        this.puff[i] = (this.puff[i] ?? 1) - dt;
        if (this.puff[i] < 0) {
          this.puff[i] = 2.1 + Math.random();
          const h = m.h.b.head.getWorldPosition(V);
          this.g.worldToLocal(h);
          const a = m.h.root.rotation.y;
          for (let k = 0; k < 9; k++)
            this.spark(
              h.x + Math.sin(a) * 0.14,
              h.y + 0.02,
              h.z + Math.cos(a) * 0.14,
              Math.sin(a) * (0.5 + Math.random() * 0.5),
              Math.random() * 0.25,
              Math.cos(a) * (0.5 + Math.random() * 0.5),
              HAZE,
              { life: 0.8 + Math.random() * 0.5, size: 0.14, g: -0.2, drag: 1.6 },
            );
        }
      }
    });
  }
  // A whole side on a run: heat rises off all five of them.
  wave(t, sim) {
    this.hot = { t, T: 9 };
    sim.S.pl.forEach((p, i) => p.t === t && this.m.on[i] && this.ring(V.copy(this.m.on[i].h.root.position).setY(0.03), FIRE, { r: 1.6, life: 0.9 }));
  }
  update(dt, sim, cam) {
    this.t += dt;
    if (this.hot) {
      this.hot.T -= dt;
      sim.S.pl.forEach((p, i) => p.t === this.hot.t && this.m.on[i] && this.aura(this.m.on[i].h, GOLD, 0.4, { deep: RED }));
      if (this.hot.T < 0) this.hot = null;
    }
    this.streaks(dt, sim);
    this._auraTick(dt);
    this._ribbonTick(dt, cam);
    this.rm.uniforms.t.value = this.t;
    for (const q of this.rings) {
      q.t += dt;
      q.m.visible = q.t > 0 && q.t < q.life;
      if (!q.m.visible) continue;
      q.m.material.uniforms.u.value = clamp(q.t / q.life);
      if (q.m.userData.cam) q.m.quaternion.copy(cam.quaternion);
    }
    for (const q of this.ghosts) {
      q.t += dt;
      if (q.m) q.m.visible = q.t < q.life;
      if (q.mat) q.mat.opacity = 0.42 * clamp(1 - q.t / q.life);
    }
    this.jobs = this.jobs.filter(j => {
      j.t += dt;
      j.tick?.(clamp(j.t / j.T), dt, cam);
      if (j.t < j.T) return true;
      j.end?.();
      return false;
    });
    let n = 0;
    this.parts.forEach((q, i) => {
      q.t += dt;
      const u = q.life ? q.t / q.life : 1;
      if (u >= 1) return void (this.ss[i] = 0);
      n++;
      const f = Math.exp(-q.drag * dt);
      q.vx *= f;
      q.vz *= f;
      q.vy = q.vy * f - q.g0 * dt;
      q.x += q.vx * dt;
      q.y = Math.max(0.03, q.y + q.vy * dt);
      q.z += q.vz * dt;
      this.sp[i * 3] = q.x;
      this.sp[i * 3 + 1] = q.y;
      this.sp[i * 3 + 2] = q.z;
      const k = (1 - u) * 1.6;
      this.sc[i * 3] = q.r * k;
      this.sc[i * 3 + 1] = q.g * k;
      this.sc[i * 3 + 2] = q.b * k;
      this.ss[i] = q.s * (0.5 + 0.5 * (1 - u));
    });
    this.sparks.visible = n > 0;
    if (n) {
      this.sm.uniforms.h.value = innerHeight * Math.min(2, devicePixelRatio || 1);
      for (const k of ['position', 'tint', 'size']) this.sg.attributes[k].needsUpdate = true;
    }
  }
  dispose() {
    for (const j of this.jobs) j.end?.();
    for (const a of this.auras.values()) {
      a.L.forEach(s => s.removeFromParent());
      a.mat.dispose();
    }
    this.auras.clear();
    this.ghosts.forEach(q => q.m?.skeleton.dispose());
    this.g.removeFromParent();
    this.g.traverse(o => {
      if (!o.isSkinnedMesh) o.geometry?.dispose();
      o.material?.dispose?.();
    });
  }
}
export const FIRE = new T.Color(2.2, 0.62, 0.08),
  GOLD = new T.Color(2.4, 1.5, 0.3),
  RED = new T.Color(1.6, 0.12, 0.02),
  ICE = new T.Color(0.55, 1.35, 2.1),
  DEEP = new T.Color(0.1, 0.35, 0.8),
  HAZE = new T.Color(0.16, 0.2, 0.24),
  WHITE = new T.Color(2, 2, 2);
