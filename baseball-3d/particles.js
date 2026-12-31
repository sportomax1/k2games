// Particle simulation on the CPU, drawn as lit, soft, optionally streaked sprites: dust, smoke, chalk, grass, confetti, fireworks.
import * as T from 'three';
const N = 5, V = new T.Color();
export class Particles {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; this.live = 0; const q = new T.PlaneGeometry(1, 1), g = (this.g = new T.InstancedBufferGeometry()); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (k, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a.array; }; this.P = at('aPos', 3); this.V = at('aVel', 3); this.C = at('aCol', 4); this.S = at('aSh', 4); // size, spin, streak, kind
    this.L = new Float32Array(n * 2); this.D = new Float32Array(n * N); this.cb = new Array(n); this.u = { uLit: { value: new T.Color(1, 1, 1) } }; // D: gravity, drag, growth, alpha, flutter
    this.m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: T.DoubleSide, blending: additive ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: `attribute vec3 aPos,aVel;attribute vec4 aCol,aSh;varying vec4 vC;varying vec2 vU;varying float vK;void main(){vC=aCol;vU=uv-.5;vK=aSh.w;vec4 c=viewMatrix*vec4(aPos,1.);vec3 v=(viewMatrix*vec4(aVel,0.)).xyz;vec2 p=position.xy*aSh.x;
        if(aSh.z>0.){vec2 d=length(v.xy)>.01?normalize(v.xy):vec2(0.,1.);float l=1.+length(v.xy)*aSh.z/max(.02,aSh.x);p=d*p.y*l+vec2(d.y,-d.x)*p.x;}else{float a=aSh.y,s=sin(a),k=cos(a);p=mat2(k,s,-s,k)*p;if(aSh.w>1.5)p.x*=cos(a*2.3);}
        c.xy+=p;gl_Position=projectionMatrix*c;if(aCol.a<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform vec3 uLit;varying vec4 vC;varying vec2 vU;varying float vK;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
        void main(){float d=length(vU)*2.,a=vC.a;vec3 c=vC.rgb;if(vK<.5)a*=smoothstep(1.,.15,d);else if(vK<1.5){float n=ns(vU*4.+vC.r*9.)*.6+ns(vU*9.)*.4;a*=smoothstep(1.,.2,d+n*.45-.12);c*=uLit*(.72+.5*(vU.y+.5)*n*1.3);}else c*=uLit;gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` })); this.m.frustumCulled = false; this.m.renderOrder = additive ? 12 : 11; scene.add(this.m);
  }
  // o: life, size, grav, drag, grow, streak, kind (0 glow, 1 smoke, 2 paper), alpha, flutter, die(x,y,z)
  add(x, y, z, vx, vy, vz, c, o) { const i = (this.i = (this.i + 1) % this.n); this.P.set([x, y, z], i * 3); this.V.set([vx, vy, vz], i * 3); this.C.set([c.r, c.g, c.b, o.alpha ?? 1], i * 4); this.S.set([o.size, Math.random() * 6.28, o.streak || 0, o.kind || 0], i * 4); this.L[i * 2] = this.L[i * 2 + 1] = o.life; this.D.set([o.grav ?? -9.8, o.drag ?? 1, o.grow || 0, o.alpha ?? 1, o.flutter || 0], i * N); this.cb[i] = o.die || null; this.live = 1; }
  step(dt) {
    if (!this.live) { this.m.visible = false; return; } let any = 0; const { P, V, C, S, L, D } = this; for (let i = 0; i < this.n; i++) { if (L[i * 2] <= 0) continue; L[i * 2] -= dt; const j = i * 3, u = L[i * 2] / L[i * 2 + 1]; if (u <= 0) { C[i * 4 + 3] = 0; const f = this.cb[i]; if (f) { this.cb[i] = null; f(P[j], P[j + 1], P[j + 2]); } continue; } any = 1; const g = D[i * N], k = Math.exp(-dt * D[i * N + 1]), fl = D[i * N + 4]; V[j] *= k; V[j + 1] = V[j + 1] * k + g * dt; V[j + 2] *= k; if (fl) { const t = L[i * 2] * 5 + i; V[j] += Math.sin(t) * fl * dt; V[j + 2] += Math.cos(t * 1.3) * fl * dt; S[i * 4 + 1] += dt * 5; } else S[i * 4 + 1] += dt * 0.4; P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; if (P[j + 1] < 0.03 && g < 0) { P[j + 1] = 0.03; V[j] *= 0.4; V[j + 2] *= 0.4; V[j + 1] = 0; } S[i * 4] += D[i * N + 2] * dt; C[i * 4 + 3] = D[i * N + 3] * Math.min(1, u * 1.8) * (S[i * 4 + 3] === 1 ? Math.min(1, (1 - u) * 9) : 1); }
    this.live = any; this.m.visible = !!any; for (const k of ['aPos', 'aVel', 'aCol', 'aSh']) this.g.attributes[k].needsUpdate = true;
  }
}
const r = (a = 1) => (Math.random() - 0.5) * 2 * a;
export class Effects {
  constructor(scene) { this.soft = new Particles(scene, 1100, false); this.glow = new Particles(scene, 2600, true); this.t = 0; this.left = 0; this.rain = 0; }
  light(L) { const n = L.star > 0.5; this.soft.u.uLit.value.setRGB(1, 1, 1).multiplyScalar(n ? 0.75 : L.star > 0 ? 0.85 : 1.15); }
  dust(x, z, n, vx = 0, vz = 0, y = 0.05) { for (let i = 0; i < n; i++) { V.setRGB(0.46, 0.27, 0.15).multiplyScalar(0.8 + Math.random() * 0.4); this.soft.add(x + r(0.35), y, z + r(0.35), vx * Math.random() + r(0.9), 0.3 + Math.random() * 1.1, vz * Math.random() + r(0.9), V, { life: 0.8 + Math.random() * 1.1, size: 0.22 + Math.random() * 0.3, grav: 0.12, drag: 2.6, grow: 0.8, kind: 1, alpha: 0.42 }); if (i % 2) { V.setRGB(0.3, 0.16, 0.08); this.soft.add(x, y, z, vx * 0.7 + r(1.6), 1.2 + Math.random() * 2.2, vz * 0.7 + r(1.6), V, { life: 0.6, size: 0.022 + Math.random() * 0.03, drag: 0.6, kind: 2 }); } } }
  grass(x, z, n = 10) { for (let i = 0; i < n; i++) { V.setRGB(0.1, 0.22, 0.05); this.soft.add(x + r(0.1), 0.04, z + r(0.1), r(1.4), 0.9 + Math.random() * 1.9, r(1.4), V, { life: 0.8, size: 0.03 + Math.random() * 0.03, drag: 1.4, kind: 2, flutter: 3 }); } }
  chalk(x, y, z, n = 14) { for (let i = 0; i < n; i++) { V.setRGB(0.9, 0.9, 0.88); this.soft.add(x + r(0.05), y, z + r(0.05), r(0.6), 0.1 + r(0.35), r(0.6), V, { life: 0.7 + Math.random() * 0.8, size: 0.05 + Math.random() * 0.08, grav: -0.1, drag: 3, grow: 0.35, kind: 1, alpha: 0.35 }); } }
  confetti(sec, colors) { this.rain = sec; this.cols = colors.map(c => new T.Color(c)); }
  shell(x, z, high) { // rises with a spark trail, breaks into a random star, then some crackle and smoke
    const c = new T.Color().setHSL(Math.random(), 0.95, 0.42).multiplyScalar(3.2), c2 = new T.Color().setHSL(Math.random(), 0.95, 0.46).multiplyScalar(3.2), kind = (Math.random() * 5) | 0, up = high ? 84 : 72; this.glow.add(x, 12, z, r(2), up, r(2), V.setRGB(4, 2.6, 1.3), { life: 1.15, size: 0.8, grav: -20, drag: 0.35, streak: 0.05, die: (X, Y, Z) => this.burst(X, Y, Z, c, c2, kind) }); (this.up ??= []).push({ x, z, t: 0, i: this.glow.i });
  }
  burst(x, y, z, c, c2, kind) {
    this.onBoom?.(); const n = 120; for (let i = 0; i < n; i++) { const u = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, s = Math.sqrt(1 - u * u); let v = 50 + Math.random() * 4, X = Math.cos(a) * s, Y = u, Z = Math.sin(a) * s; if (kind === 1) { Y *= 0.12; const l = Math.hypot(X, Y, Z); X /= l; Z /= l; v = 56; } else if (kind === 2) v *= i % 2 ? 0.5 : 1; const w = kind === 3; this.glow.add(x, y, z, X * v, Y * v, Z * v, i % 2 && kind !== 1 ? c2 : c, { life: w ? 2.9 : 1.5 + Math.random() * 0.6, size: w ? 0.62 : 0.85, grav: w ? -5.5 : -3.6, drag: 1.7, streak: w ? 0.13 : 0.05, die: kind === 4 && i % 3 === 0 ? (a, b, d) => { for (let k = 0; k < 5; k++) this.glow.add(a, b, d, r(5), r(5), r(5), V.setRGB(5, 4.4, 3), { life: 0.35 + Math.random() * 0.3, size: 0.3, grav: -3, drag: 2 }); } : null }); }
    this.glow.add(x, y, z, 0, 0, 0, V.copy(c).multiplyScalar(0.5), { life: 0.16, size: 26, grav: 0 }); for (let i = 0; i < 9; i++) this.soft.add(x + r(6), y + r(6), z + r(6), r(2) + 1.5, r(1), r(1), V.setRGB(0.22, 0.22, 0.26), { life: 4, size: 14, grav: 0, drag: 0.4, grow: 3, kind: 1, alpha: 0.13 });
  }
  step(dt, shells) {
    this.t += dt; if (this.left > 0) { this.left -= dt; this.nx = (this.nx || 0) - dt; if (this.nx <= 0) { this.nx = 0.16 + Math.random() * 0.36; this.shell(r(75), -150 - Math.random() * 25, Math.random() < 0.5); } }
    for (const s of this.up || []) { s.t += dt; const g = this.glow, i = s.i; if (g.L[i * 2] > 0) for (let k = 0; k < 2; k++) g.add(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2], r(0.8), -3 + r(1), r(0.8), V.setRGB(3, 1.7, 0.7), { life: 0.45, size: 0.22, grav: -5, drag: 1 }); } if (this.up) this.up = this.up.filter(s => s.t < 1.1); void shells;
    if (this.rain > 0) { this.rain -= dt; for (let k = 0; k < Math.min(14, dt * 260); k++) { const c = this.cols[(Math.random() * this.cols.length) | 0]; this.soft.add(r(40), 16 + Math.random() * 12, -20 + r(34), r(1), -1, r(1), c, { life: 7, size: 0.11 + Math.random() * 0.08, grav: -2.4, drag: 1.4, kind: 2, flutter: 6 }); } }
    this.soft.step(dt); this.glow.step(dt);
  }
}
