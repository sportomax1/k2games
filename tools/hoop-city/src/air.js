// Everything in the air: light shafts and haze, dust drifting through them, sweat, floor dust,
// chalk, and the confetti at the end.
import * as T from 'three';

const PI = Math.PI,
  ADD = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
const SMOKE = `float hs(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

// A cone of lit haze. Soft at its sides, thinner toward the floor, with smoke moving through it.
export function shaftMat(color, t, wide = 0) {
  return new T.ShaderMaterial({
    ...ADD,
    side: T.DoubleSide,
    uniforms: { c: { value: new T.Color(color) }, k: { value: 0 }, t },
    vertexShader:
      'varying float h;varying vec3 n,v,w;void main(){h=uv.y;vec4 q=vec4(position,1.);vec3 m=normal;\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;m=mat3(instanceMatrix)*m;\n#endif\nw=(modelMatrix*q).xyz;vec4 p=viewMatrix*vec4(w,1.);n=normalize(normalMatrix*m);v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: `varying float h;varying vec3 n,v,w;uniform vec3 c;uniform float k,t;${SMOKE}
void main(){float d=length(v);float f=pow(abs(dot(normalize(n),v/d)),${wide ? '2.6' : '2.'});
float s=.45+.75*ns(w*vec3(.45,.3,.45)+vec3(t*.1,t*-.05,t*.07))+.3*(ns(w*1.6+vec3(0.,t*.16,0.))-.5);
gl_FragColor=vec4(c*k*f*s*(.05+.5*h*h)*smoothstep(.0,.05,h)*smoothstep(1.,.93,h)*smoothstep(.5,5.,d),1.);}`,
  });
}

export class Air {
  constructor(ar) {
    this.t = { value: 0 };
    this.k = 0;
    const g = (this.g = new T.Group()),
      q = ar.q;
    ar.group.add(g);
    // Shafts under the lighting grid.
    const cone = new T.CylinderGeometry(0.35, 2.7, 19, 20, 1, true).translate(0, -9.5, 0),
      L = [];
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) L.push([i * 6.4, s]);
    this.mat = shaftMat(0xfff3dc, this.t, 1);
    this.shafts = new T.InstancedMesh(cone, this.mat, L.length);
    const M = new T.Matrix4(),
      Q = new T.Quaternion();
    L.forEach(([x, s], i) => {
      Q.setFromEuler(new T.Euler(s * 0.3, 0, x * -0.008));
      this.shafts.setMatrixAt(i, M.compose(new T.Vector3(x, 21.4, s * 10.5), Q, new T.Vector3(1, 1, 1)));
    });
    this.shafts.frustumCulled = false;
    this.shafts.visible = q !== 'low';
    g.add(this.shafts);
    // Dust, hanging in the light. Each speck wraps round inside a box over the court.
    const n = { high: 700, med: 320, low: 0 }[q],
      P = new Float32Array(n * 3),
      S = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      P.set([Math.random(), Math.random(), Math.random()], i * 3);
      S[i] = Math.random();
    }
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.BufferAttribute(P, 3));
    pg.setAttribute('s', new T.BufferAttribute(S, 1));
    this.dm = new T.ShaderMaterial({
      ...ADD,
      uniforms: { t: this.t, k: { value: 0 }, h: { value: 800 } },
      vertexShader: `attribute float s;uniform float t,k,h;varying float a;
void main(){vec3 q=fract(position+vec3(t*.004*(s-.5)+sin(t*.13+s*40.)*.006,t*-.0035*(.4+s),sin(t*.1+s*70.)*.008));
vec3 w=(q-vec3(.5,0.,.5))*vec3(28.,8.,17.)+vec3(0.,.3,0.);vec4 m=viewMatrix*vec4(w,1.);
a=k*(.35+.65*sin(t*(.6+s)+s*90.)*.5+.3)*smoothstep(1.2,3.,-m.z)*smoothstep(17.,7.,-m.z)*smoothstep(0.,.12,q.y)*smoothstep(1.,.85,q.y);
gl_Position=projectionMatrix*m;gl_PointSize=clamp((.012+.012*s)*h*projectionMatrix[1][1]*.5/max(.3,-m.z),1.,7.);}`,
      fragmentShader:
        'varying float a;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(vec3(1.,.95,.84)*a*smoothstep(1.,0.,r),1.);}',
    });
    this.dust = new T.Points(pg, this.dm);
    this.dust.frustumCulled = false;
    this.dust.visible = n > 0;
    g.add(this.dust);
    // Where the moving lights land.
    this.pools = ar.beams.map(b => {
      const m = new T.Mesh(
        new T.PlaneGeometry(2, 2).rotateX(-PI / 2),
        new T.ShaderMaterial({
          ...ADD,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -40,
          uniforms: { c: b.material.uniforms.c, k: b.material.uniforms.k },
          vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'varying vec2 q;uniform vec3 c;uniform float k;void main(){float r=length(q);gl_FragColor=vec4(c*k*.34*(smoothstep(1.,.78,r)*.75+smoothstep(.9,0.,r)*.4),1.);}',
        }),
      );
      m.position.y = 0.012;
      m.visible = false;
      g.add(m);
      return m;
    });
    this._bits(q);
  }
  // Where beam i, hung at `from`, meets the floor.
  pool(i, from, x, z, on) {
    const m = this.pools[i];
    m.visible = on;
    if (!on) return;
    const dx = x - from.x,
      dz = z - from.z,
      far = Math.hypot(dx, from.y, dz),
      r = 0.18 + (1.52 * far) / 20;
    m.position.x = x;
    m.position.z = z;
    m.rotation.y = -Math.atan2(dz, dx);
    m.scale.set((r * far) / from.y, 1, r);
  }
  // ---- loose particles: droplets that fall, dust and chalk that hangs and spreads
  _bits(q) {
    const n = (this.max = { high: 320, med: 200, low: 90 }[q]),
      g = (this.bg = new T.BufferGeometry());
    this.L = Array.from({ length: n }, () => ({ t: 1, T: 0 }));
    this.i = 0;
    for (const [k, s] of [
      ['position', 3],
      ['f', 4],
    ])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage));
    this.bm = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { h: this.dm.uniforms.h, l: { value: 1.3 } },
      vertexShader: `attribute vec4 f;uniform float h;varying vec3 q;void main(){vec4 m=modelViewMatrix*vec4(position,1.);q=f.yzw;q.y*=smoothstep(.4,1.4,-m.z);
gl_Position=projectionMatrix*m;gl_PointSize=min(f.x*h*projectionMatrix[1][1]*.5/max(.3,-m.z),260.);}`,
      fragmentShader: `varying vec3 q;uniform float l;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(q.y<=0.||r>1.)discard;
if(q.x<.5){float s=smoothstep(.45,.05,length(p-vec2(-.25,-.3)));gl_FragColor=vec4(vec3(.62,.68,.74)*l+s*2.2,q.y*(.35+.65*s)*smoothstep(1.,.75,r));}
else{float s=pow(1.-r,1.6);float w=.7+.3*sin(p.x*5.+q.z*30.)*sin(p.y*4.+q.z*17.);gl_FragColor=vec4(mix(vec3(.86,.78,.66),vec3(.96),q.x-1.)*l*.85,q.y*s*w);}}`,
    });
    this.bits = new T.Points(g, this.bm);
    this.bits.frustumCulled = false;
    this.bits.visible = false;
    this.g.add(this.bits);
  }
  _bit(o) {
    Object.assign(this.L[this.i], { t: 0, r: Math.random(), drag: 0, g: 0, grow: 0, ...o });
    this.i = (this.i + 1) % this.max;
    this.live = 1;
  }
  // Sweat thrown off somebody at p, mostly the way they were going (vx, vz).
  sweat(p, n = 16, vx = 0, vz = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        v = 0.6 + Math.random() * 1.7;
      this._bit({
        k: 0,
        x: p.x + Math.cos(a) * 0.12,
        y: p.y + (Math.random() - 0.5) * 0.25,
        z: p.z + Math.sin(a) * 0.12,
        vx: vx * 0.5 + Math.cos(a) * v,
        vy: 0.7 + Math.random() * 1.9,
        vz: vz * 0.5 + Math.sin(a) * v,
        g: 9.8,
        s: 0.009 + Math.random() * 0.013,
        a: 0.9,
        T: 0.9,
      });
    }
  }
  // k: 1 dust off the floor, 2 chalk.
  puff(p, k = 1, n = 6, sp = 0.6, a = 0.16) {
    for (let i = 0; i < n; i++) {
      const d = Math.random() * 6.283,
        v = sp * (0.4 + Math.random());
      this._bit({
        k,
        x: p.x,
        y: p.y + Math.random() * 0.04,
        z: p.z,
        vx: Math.cos(d) * v,
        vy: k > 1 ? 0.5 + Math.random() * 1.1 : 0.12 + Math.random() * 0.2,
        vz: Math.sin(d) * v,
        g: k > 1 ? 0.35 : 0,
        drag: 2.4,
        s: k > 1 ? 0.16 : 0.09,
        grow: k > 1 ? 0.42 : 0.3,
        a: a * (0.6 + Math.random() * 0.7),
        T: k > 1 ? 1.5 + Math.random() : 0.5 + Math.random() * 0.35,
      });
    }
  }
  tick(dt, show) {
    this.t.value += dt;
    // More smoke in the air when the house lights are down for a show.
    this.k += ((show > 0.01 ? 0.12 : 0.05) - this.k) * Math.min(1, dt * 1.5);
    this.mat.uniforms.k.value = this.k;
    this.dm.uniforms.k.value = show > 0.01 ? 1 : 0.5;
    this.dm.uniforms.h.value = innerHeight * Math.min(2, devicePixelRatio || 1);
    if (!this.live) return;
    const P = this.bg.attributes.position,
      F = this.bg.attributes.f;
    let any = 0;
    this.L.forEach((b, i) => {
      if (b.t >= b.T) {
        F.array[i * 4 + 2] = 0;
        return;
      }
      any = 1;
      b.t += dt;
      const d = Math.exp(-b.drag * dt);
      b.vx *= d;
      b.vz *= d;
      b.vy = b.vy * d - b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y < 0.01) {
        b.y = 0.01;
        b.vx = b.vy = b.vz = 0;
      }
      const u = Math.min(1, b.t / b.T);
      P.array.set([b.x, b.y, b.z], i * 3);
      F.array.set([b.s + b.grow * Math.sqrt(u), b.k, b.k ? b.a * Math.min(1, u * 9) * (1 - u) : b.a * (u < 0.75 ? 1 : (1 - u) * 4), b.r], i * 4);
    });
    this.bits.visible = !!any;
    this.live = any;
    P.needsUpdate = F.needsUpdate = true;
  }
}

// Confetti: four cannons in the corners and a slow fall from the roof. The graphics chip works out
// where every piece is from the time alone, so thousands cost nothing on the main thread.
export function confetti(colors, q) {
  const n = { high: 7000, med: 3600, low: 900 }[q],
    g = new T.InstancedBufferGeometry(),
    pl = new T.PlaneGeometry(1, 1, 1, 3),
    A = new Float32Array(n * 4),
    B = new Float32Array(n * 4),
    C = new Float32Array(n * 3),
    col = colors.map(c => new T.Color(c));
  g.index = pl.index;
  g.setAttribute('position', pl.attributes.position);
  for (let i = 0; i < n; i++) {
    const roof = i % 5 < 2,
      sx = i & 1 ? 1 : -1,
      sz = i & 2 ? 1 : -1,
      r = Math.random;
    // Start and delay, then launch speed and a seed.
    if (roof) {
      A.set([(r() - 0.5) * 27, 15 + r() * 5, (r() - 0.5) * 16, 0.4 + r() * 9], i * 4);
      B.set([0, 0, 0, r()], i * 4);
    } else {
      const v = 15 + r() * 21;
      A.set([sx * 15.4, 0.9, sz * 8.8, Math.floor(r() * 3) * 1.6 + r() * 0.16], i * 4);
      B.set([-sx * v * (0.3 + r() * 0.6), v * (0.5 + r() * 0.55), -sz * v * (0.2 + r() * 0.5), r()], i * 4);
    }
    const c = col[Math.floor(r() * col.length)];
    C.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('a', new T.InstancedBufferAttribute(A, 4));
  g.setAttribute('b', new T.InstancedBufferAttribute(B, 4));
  g.setAttribute('c', new T.InstancedBufferAttribute(C, 3));
  g.instanceCount = n;
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { t: { value: 0 }, l: { value: 1.3 } },
    vertexShader: `attribute vec4 a,b;attribute vec3 c;uniform float t;varying vec3 vc;varying vec3 vn;
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
void main(){float s=b.w,vt=1.05+s*.8,g=.012+fract(s*97.)*.012;
// It stops where it lands, so its clock stops then too.
float uL=(a.y+(b.y+vt)/1.9-g)/vt,u=clamp(t-a.w,0.,uL),down=step(uL,t-a.w);float e=(1.-exp(-1.9*u))/1.9;
vec3 p=a.xyz+b.xyz*e;p.y-=vt*(u-e);p.xz+=vec2(sin(u*1.9+s*40.),cos(u*1.5+s*70.))*.34*(1.-exp(-u));
bool lit=t>a.w;float air=1.-down;
vec3 q=position;float lng=step(.93,fract(s*53.));q.xy*=mix(vec2(.13,.09),vec2(.06,.95),lng);q.z+=lng*sin(q.y*9.+u*7.)*.09*air;
mat3 R=down>.5?ry(s*50.)*rx(1.5708):ry(u*(2.+s*4.)+s*60.)*rx(u*(4.+s*6.)+s*30.);
if(down>.5)p.y=g;
q=R*q;vn=normalize(mat3(viewMatrix)*(R*vec3(0.,0.,1.)));vc=c;gl_Position=lit?projectionMatrix*modelViewMatrix*vec4(p+q,1.):vec4(2.,2.,2.,1.);}`,
    fragmentShader:
      'varying vec3 vc,vn;uniform float l;void main(){float d=abs(dot(normalize(vn),normalize(vec3(.25,.75,.6))));gl_FragColor=vec4(vc*l*(.3+.75*d+pow(d,14.)*.9),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const o = new T.Mesh(g, m);
  o.frustumCulled = false;
  return o;
}
