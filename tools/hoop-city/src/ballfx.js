// Hot and cold streaks. A run of makes or misses maps to a heat level, and the
// ball shows it: embers, then flames; cold vapour, then a frozen ball shedding ice.
import * as T from 'three';

// Two in a row is warming up or going cold; three or more is on fire or ice cold.
export const heat = run => (run >= 3 ? 2 : run === 2 ? 1 : run <= -3 ? -2 : run === -2 ? -1 : 0);
export const HEAT = {
  2: { name: 'On fire', icon: '🔥', cls: 'fire' },
  1: { name: 'Heating up', icon: '♨️', cls: 'warm' },
  '-1': { name: 'Going cold', icon: '❄️', cls: 'cold' },
  '-2': { name: 'Ice cold', icon: '🧊', cls: 'ice' },
};
// The next run after a make or a miss.
export const nextRun = (run, made) => (made ? Math.max(0, run) + 1 : Math.min(0, run) - 1);

// Per level: glow colour and strength, birth and death colours, particles per
// second, lifetime, start size, rise (m/s), spread (m/s).
const LOOK = {
  2: { glow: 0xff5a10, k: 1.5, a: [2.6, 1.35, 0.3], b: [1.1, 0.12, 0.02], rate: 230, life: 0.7, size: 0.3, rise: 1.5, spread: 0.4 },
  1: { glow: 0xff7a20, k: 0.35, a: [1.7, 0.75, 0.16], b: [0.5, 0.1, 0.02], rate: 60, life: 0.8, size: 0.1, rise: 0.9, spread: 0.5 },
  '-1': { glow: 0x5fb4ff, k: 0.25, a: [0.35, 0.55, 0.75], b: [0.08, 0.16, 0.28], rate: 40, life: 0.8, size: 0.15, rise: -0.35, spread: 0.25 },
  '-2': { glow: 0x2f8fd8, k: 0.45, a: [0.75, 1.3, 1.9], b: [0.1, 0.3, 0.6], rate: 150, life: 1, size: 0.17, rise: -0.8, spread: 0.45 },
};
const MAX = 200;
const VERT = `attribute float size;attribute vec3 tint;varying vec3 c;uniform float h;
void main(){c=tint;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=size*h*projectionMatrix[1][1]*.5/max(.1,-m.z);}`;
const FRAG = `varying vec3 c;uniform float ice;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);float soft=smoothstep(1.,0.,r);
float star=max(0.,1.-abs(p.x)*7.)*(1.-abs(p.y))+max(0.,1.-abs(p.y)*7.)*(1.-abs(p.x));
float a=mix(soft*soft,soft*.35+star,ice);if(a<.01)discard;gl_FragColor=vec4(c*a,1.);}`;

export class BallFX {
  constructor(group) {
    this.group = group;
    const g = (this.geo = new T.BufferGeometry());
    this.pos = new Float32Array(MAX * 3);
    this.tint = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
    g.setAttribute('tint', new T.BufferAttribute(this.tint, 3));
    g.setAttribute('size', new T.BufferAttribute(this.size, 1));
    this.mat = new T.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { h: { value: 800 }, ice: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    this.points = new T.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    group.add(this.points);
    this.parts = Array.from({ length: MAX }, () => ({ t: 1, life: 0 }));
    this.next = 0;
    this.due = 0;
    this.level = 0;
    this.last = new T.Vector3();
  }
  // Glow on the ball itself. Each ball keeps its own material copy.
  paint(ball, level) {
    if (ball.userData.level === level) return;
    ball.userData.level = level;
    ball.userData.own ??= ball.material = ball.material.clone();
    const m = ball.material;
    const L = LOOK[level];
    ball.userData.base ??= { e: m.emissive.getHex(), k: m.emissiveIntensity, map: m.map, c: m.color.getHex(), r: m.roughness };
    const B = ball.userData.base;
    // The glow keeps the leather pattern, so the ball still reads as a ball.
    // Ice covers it: the seams stay as relief only.
    m.map = m.emissiveMap = level === -2 ? null : B.map;
    m.needsUpdate = true;
    m.emissive.setHex(L ? L.glow : B.e);
    m.emissiveIntensity = L ? L.k : B.k;
    m.color.setHex(level === -2 ? 0x8fcdf5 : level === -1 ? 0xc3d8ea : B.c);
    m.roughness = level === -2 ? 0.12 : B.r;
  }
  update(dt, ball, level, visible = true) {
    this.paint(ball, level);
    const L = visible && LOOK[level];
    const p = ball.position;
    if (this.last.distanceTo(p) > 2) this.last.copy(p);
    if (L && dt > 0) {
      this.due += L.rate * dt;
      const n = Math.min(24, Math.floor(this.due));
      this.due -= n;
      for (let i = 0; i < n; i++) {
        const q = this.parts[this.next];
        this.next = (this.next + 1) % MAX;
        const u = Math.random();
        const a = Math.random() * 6.283;
        const y = Math.random() * 2 - 1;
        const s = Math.sqrt(1 - y * y);
        const r = 0.1;
        // Births are spread along this frame's path, so a fast ball leaves a full trail.
        Object.assign(q, {
          t: 0,
          life: L.life * (0.6 + Math.random() * 0.6),
          L,
          x: this.last.x + (p.x - this.last.x) * u + Math.cos(a) * s * r,
          y: this.last.y + (p.y - this.last.y) * u + y * r,
          z: this.last.z + (p.z - this.last.z) * u + Math.sin(a) * s * r,
          vx: Math.cos(a) * L.spread * Math.random(),
          vy: L.rise * (0.5 + Math.random()),
          vz: Math.sin(a) * L.spread * Math.random(),
          k: 0.6 + Math.random() * 0.8,
        });
      }
    }
    this.last.copy(p);
    let alive = 0;
    this.parts.forEach((q, i) => {
      q.t += dt;
      const u = q.life ? q.t / q.life : 1;
      if (u >= 1) {
        this.size[i] = 0;
        return;
      }
      alive++;
      q.x += q.vx * dt;
      q.y = Math.max(0.03, q.y + q.vy * dt);
      q.z += q.vz * dt;
      this.pos.set([q.x, q.y, q.z], i * 3);
      const f = 1 - u;
      for (let j = 0; j < 3; j++) this.tint[i * 3 + j] = (q.L.a[j] * f + q.L.b[j] * u) * f;
      this.size[i] = q.L.size * q.k * (0.45 + 0.55 * f);
    });
    this.points.visible = alive > 0;
    if (!alive) return;
    this.mat.uniforms.h.value = innerHeight * Math.min(2, devicePixelRatio || 1);
    this.mat.uniforms.ice.value = level < 0 ? 1 : 0;
    for (const k of ['position', 'tint', 'size']) this.geo.attributes[k].needsUpdate = true;
  }
  dispose() {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
