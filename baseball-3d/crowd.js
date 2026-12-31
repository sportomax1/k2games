// The crowd: thousands of seated agents that sit, chat, clap, stand, wave and follow the ball on their own clocks,
// react by allegiance, and do the wave; plus a few dozen who walk the aisles and wait when the ball is live.
import * as T from 'three';
import { merge, part, boxg, cap, ball, cyl } from './geo.js';
import { rng } from './teams.js';
const PI = Math.PI;
// Vertex colors are part codes: red channel says which part, green which side, blue how far along the limb.
const code = (part, side = 0, k = 0) => new T.Color().setRGB(part / 10, side, k, T.LinearSRGBColorSpace);
function limb(g, id, side, p, r, s) { const o = part(g, 0, p, r, s); o.color = code(id, side); return o; }
const P = { torso: 1, legs: 2, head: 3, hair: 4, arm: 5, hand: 6, prop: 7, brim: 8, shoe: 9 };
export function crowdGeo(hi) {
  const L = []; const add = (g, id, side, p, r = [0, 0, 0], s = [1, 1, 1]) => L.push(limb(g, id, side, p, r, s));
  if (hi) {
    add(cap(0.15, 0.27, 3, 10), P.torso, 0, [0, 0.31, 0], [0, 0, 0], [1.12, 1, 0.74]); add(cap(0.07, 0.24, 2, 7), P.torso, 0, [0, 0.49, 0], [0, 0, PI / 2], [1, 1, 0.95]); add(cyl(0.045, 0.055, 0.1, 7), P.head, 0, [0, 0.6, 0]);
    add(ball(0.105, 12, 9), P.head, 0, [0, 0.725, 0.01], [0, 0, 0], [0.88, 1.14, 1]); add(ball(0.018, 5, 4), P.head, 0, [0, 0.712, 0.113]); for (const x of [-1, 1]) { add(ball(0.0125, 6, 5), P.shoe + 1, 0, [x * 0.036, 0.738, 0.1]); add(boxg(0.032, 0.006, 0.012), P.shoe + 1, 0, [x * 0.036, 0.76, 0.1], [-0.2, 0, x * 0.06]); add(ball(0.02, 6, 5), P.head, 0, [x * 0.095, 0.725, 0.0], [0, 0, 0], [0.5, 1.2, 0.8]); } add(boxg(0.042, 0.009, 0.012), P.shoe + 1, 1, [0, 0.668, 0.099]); add(new T.SphereGeometry(0.114, 14, 7, 0, PI * 2, 0, PI * 0.52), P.hair, 0, [0, 0.757, -0.014], [-0.34, 0, 0], [0.93, 1.0, 1.02]); add(new T.CylinderGeometry(0.075, 0.08, 0.012, 9, 1, false, -1.3, 2.6), P.brim, 0, [0, 0.79, 0.072], [0.12, 0, 0], [1, 1, 1.2]);
    for (const s of [0, 1]) { const x = s ? -1 : 1; add(cap(0.075, 0.3, 2, 7), P.legs, s, [x * 0.09, 0.05, 0.19], [PI / 2, 0, 0]); add(cap(0.055, 0.3, 2, 7), P.legs, s, [x * 0.09, -0.19, 0.38]); add(boxg(0.09, 0.07, 0.22), P.shoe, s, [x * 0.09, -0.38, 0.43]); add(cap(0.045, 0.2, 2, 6), P.arm, s, [x * 0.225, 0.37, 0.01], [-0.12, 0, x * 0.1]); add(cap(0.036, 0.2, 2, 6), P.hand, s, [x * 0.2, 0.2, 0.13], [-1.15, 0, x * -0.25]); add(ball(0.045, 6, 5), P.hand, s, [x * 0.165, 0.15, 0.26]); }
    add(boxg(0.3, 0.42, 0.02), P.prop, 0, [0, 0.42, 0.3]); // a sign, a foam finger or a scarf, by person
  } else { add(new T.CylinderGeometry(0.17, 0.2, 0.52, 6, 1), P.torso, 0, [0, 0.3, 0], [0, 0, 0], [1.15, 1, 0.72]); add(boxg(0.36, 0.14, 0.42), P.legs, 0, [0, 0.05, 0.2]); add(new T.IcosahedronGeometry(0.115, 1), P.head, 0, [0, 0.72, 0.02], [0, 0, 0], [0.9, 1.15, 1]); add(new T.SphereGeometry(0.128, 7, 4, 0, PI * 2, 0, PI * 0.52), P.hair, 0, [0, 0.745, 0], [0, 0, 0], [0.95, 1, 1.05]); for (const s of [0, 1]) add(boxg(0.09, 0.42, 0.1), P.arm, s, [s ? -0.25 : 0.25, 0.28, 0.07], [-0.5, 0, s ? -0.12 : 0.12]); }
  return merge(L);
}
const VERT = `
  float id=floor(color.r*10.+.5),sd=color.g>.5?-1.:1.;vK=id;vP=aP;vQ=aQ;
  float side=aQ.x,cheer=side>=0.?uE.x:uE.y,rn=aP.y;                                      // each side has its own mood
  float hot=smoothstep(aP.x-.1,aP.x+.1,cheer);                                            // some are easier to please
  float wv=exp(-pow((aP.w-uW)*7.,2.));                                                    // the wave passing this seat
  float per=5.+rn*6.,ck=uT/per+rn*17.,sl=floor(ck),fr=fract(ck),h=fract(sin(sl*12.7+rn*311.)*4375.5),h2=fract(h*57.3); // this person's own clock
  float ease=smoothstep(0.,.12,fr)*(1.-smoothstep(.88,1.,fr));
  float clap=step(h,.13+cheer*.5)*ease*(1.-hot),talk=step(.8,h)*ease*(1.-uL),phone=step(.62,h)*step(h,.72)*ease*(1.-uL),drink=step(.72,h)*step(h,.8)*ease*(1.-uL);
  float stand=max(max(hot,wv),step(aP.z*.999,uS)*step(.25,rn));vF=phone;
  vec3 p=position;float beat=sin(uT*(8.+rn*3.)+rn*30.);
  // head: follow the ball, or the neighbor, or the phone
  vec3 seat=vec3(instanceMatrix[3]),lb=uB-seat;vec3 ax=normalize(vec3(instanceMatrix[0])),az=normalize(vec3(instanceMatrix[2]));
  float yaw=clamp(atan(dot(lb,ax),dot(lb,az)),-1.15,1.15)*.85;yaw=mix(yaw,(h2>.5?1.:-1.)*.9,talk)*(1.-phone);float pit=mix(clamp(-(lb.y-1.)/max(8.,length(lb.xz)),-.6,.35),.5,phone);
  if(id==3.||id==4.||id==8.||id==10.){vec3 q=p-vec3(0.,.62,0.);float c=cos(pit),s=sin(pit);q.yz=vec2(q.y*c-q.z*s,q.y*s+q.z*c);c=cos(yaw);s=sin(yaw);q.xz=vec2(q.x*c+q.z*s,-q.x*s+q.z*c);p=q+vec3(0.,.62,0.);}
  // arms: resting, clapping, up in the air, or lifting a drink
  if(id==5.||id==6.){vec3 sh=vec3(sd*.21,.49,0.),q=p-sh;float up=max(hot,wv),w=.25*sin(uT*7.+rn*20.+sd);float rise=up*(2.7+w)+clap*.75+(drink*step(sd,0.)+phone)*.9;float c=cos(rise),s=sin(rise);q.yz=vec2(q.y*c+q.z*s,-q.y*s+q.z*c);float in1=clap*(.5+.5*beat)*(id==6.?1.:.35)+phone*.5;p=q+sh;p.x-=sd*in1*.15;p.x+=sd*up*.1*clamp(q.y*3.,0.,1.);}
  if(id==7.){float own=step(.955,fract(rn*77.7));float up=max(hot,.35*step(.5,h));p=(p-vec3(0.,.42,.3))*vec3(1.+.9*step(.98,fract(rn*77.7)),1.,1.)*own+vec3(0.,.35+up*.75+hot*.06*beat,.22*own);if(own<.5)p=vec3(0.,.3,0.);}
  // legs unfold when they stand
  if((id==2.||id==9.)&&stand>0.){float zz=p.z;p.z=mix(p.z,.02+(p.z-.2)*.25,stand);p.y=mix(p.y,p.y-zz*.95+.02,stand);}
  float bounce=abs(sin(uT*(5.+rn*2.5)+rn*30.))*hot;
  p.y+=stand*.3+bounce*.12+wv*.12;p.xz+=vec2(sin(uT*.7+rn*40.)*.02*(p.y+.3),sin(uT*.43+rn*70.)*.015*(p.y+.3));p.z+=.05*talk*0.+.04*uL*(1.-stand)*clamp(p.y*2.,0.,1.);
  #ifndef FINE
  if(distance(seat,uC.xyz)<uC.w)p=vec3(0.);
  #endif
  vec3 transformed=p;vL=p;`;
const FRAG = `
  vec3 sk=vP.z<.35?vec3(.62,.38,.26):vP.z<.62?vec3(.42,.235,.14):vP.z<.82?vec3(.22,.115,.066):vec3(.72,.47,.34);float r1=fract(vP.z*37.),r2=fract(vP.z*91.),r3=fract(vP.z*13.),r4=fract(vP.z*151.);
  vec3 cloth=vColor;if(r4<.16)cloth=mix(cloth,vec3(.8),step(.5,fract(vL.y*14.)));else if(r4<.3)cloth=mix(cloth,cloth*.35,step(.42,vL.y));
  vec3 c=cloth;if(vK<1.5)c=cloth;else if(vK<2.5)c=mix(vec3(.05,.07,.13),vec3(.3,.26,.19),step(.62,r2));else if(vK<3.5)c=sk;else if(vK<4.5)c=r1<.5?vQ.yzw:vec3(.06,.04,.03)*(1.+r2*2.);else if(vK<5.5)c=r3>.55?sk:cloth;else if(vK<6.5)c=r3>.25?sk:cloth;else if(vK<7.5)c=mix(vec3(.9),vQ.yzw,step(.5,r1)*step(.12,abs(vL.x)+abs(fract(vL.y*4.)-.5)*.3));else if(vK<8.5){if(r1>=.5)discard;c=vQ.yzw*.8;}else if(vK<9.5)c=vec3(.35);else c=vL.y<.7?sk*vec3(.62,.36,.34):vec3(.035,.025,.02);
  diffuseColor.rgb*=c;`;
export class Crowd {
  constructor(q) {
    this.q = q; this.u = { uT: { value: 0 }, uE: { value: new T.Vector2(0.1, 0.1) }, uW: { value: -9 }, uB: { value: new T.Vector3(0, 1, 0) }, uL: { value: 0 }, uS: { value: 0 }, uNight: { value: 0 }, uC: { value: new T.Vector4(0, 0, 0, 0) } }; // uC: lens position and how far the detailed people reach
    this.cap = { high: 260, med: 90, low: 0 }[q]; this.at = new T.Vector3(1e9, 0, 0); this.dir = new T.Vector3();
    this.lo = crowdGeo(false); this.hi = q === 'low' ? this.lo : crowdGeo(true); const u = this.u, m = (this.m = new T.MeshLambertMaterial({ vertexColors: true })); this.sets = [];
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP,aQ;uniform vec4 uC;uniform float uT,uW,uL,uS;uniform vec2 uE;uniform vec3 uB;varying float vK,vF;varying vec4 vP,vQ;varying vec3 vL;').replace('#include <begin_vertex>', VERT).replace('#include <color_vertex>', 'vColor=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\nvColor=instanceColor;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;varying float vK,vF;varying vec4 vP,vQ;varying vec3 vL;').replace('#include <color_fragment>', FRAG).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vK>5.5&&vK<6.5)totalEmissiveRadiance+=vec3(.5,.7,1.)*vF*uNight*smoothstep(.2,.3,vL.z);'); };
    m.customProgramCacheKey = () => 'crowd3'; if (this.cap) { const f = m.clone(); f.onBeforeCompile = m.onBeforeCompile; f.defines = { FINE: 1 }; f.customProgramCacheKey = () => 'crowd3f'; const n = this.cap, h = (this.near = new T.InstancedMesh(this.hi, f, n)); h.setColorAt(0, new T.Color()); for (const k of ['aP', 'aQ']) this.hi.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); h.frustumCulled = false; h.count = 0; } this.group = new T.Group(); this.walk = []; if (this.near) this.group.add(this.near);
  }
  fill(list, fans, r) { // list: [x, y, z, yaw, wave]; fans: {home, away, homeC, awayC, share}
    const n = list.length; if (!n) return; const im = new T.InstancedMesh(this.lo.clone(), this.m, n), A = new Float32Array(n * 4), B = new Float32Array(n * 4), o = new T.Object3D(), c = new T.Color(), hc = new T.Color(fans.homeC), ac = new T.Color(fans.awayC); const mid = new T.Vector3();
    list.forEach(([x, y, z, yaw, w], i) => { const s = 0.92 + r() * 0.2, away = r() < (fans.share ?? 0.1), C = away ? fans.away : fans.home; o.position.set(x, y, z); o.rotation.y = yaw + (r() - 0.5) * 0.3; o.scale.set(s * (0.92 + r() * 0.2), s, s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.set(C[(r() * C.length) | 0]).multiplyScalar(0.6 + r() * 0.4); im.setColorAt(i, c); A.set([0.12 + r() * 0.95, r(), r(), w], i * 4); const t = away ? ac : hc; B.set([away ? -1 : 1, t.r, t.g, t.b], i * 4); mid.x += x / n; mid.y += y / n; mid.z += z / n; });
    const a = new T.InstancedBufferAttribute(A, 4), b = new T.InstancedBufferAttribute(B, 4); im.geometry.setAttribute('aP', a); im.geometry.setAttribute('aQ', b); im.computeBoundingSphere(); im.boundingSphere.radius += 1; this.group.add(im); this.sets.push({ im, A, B, c: im.boundingSphere.center, r: im.boundingSphere.radius });
  }
  // Walkers go up and down their aisle between a seat row and the concourse. aisles: [{a:[x,y,z], b:[x,y,z]}]
  walkers(aisles, n, colors, r) {
    if (!aisles.length || !n) return; const g = merge([limb(cap(0.14, 0.3, 2, 8), P.torso, 0, [0, 1.12, 0], [0, 0, 0], [1.1, 1, 0.75]), limb(ball(0.105, 9, 7), P.head, 0, [0, 1.56, 0.01], [0, 0, 0], [0.88, 1.12, 1]), limb(new T.SphereGeometry(0.115, 9, 5, 0, PI * 2, 0, PI * 0.5), P.hair, 0, [0, 1.58, 0]), ...[0, 1].flatMap(s => [limb(cap(0.07, 0.62, 2, 6), P.legs, s, [s ? -0.09 : 0.09, 0.42, 0]), limb(cap(0.045, 0.42, 2, 6), P.arm, s, [s ? -0.22 : 0.22, 1.06, 0])])]);
    const im = (this.wm = new T.InstancedMesh(g, new T.MeshLambertMaterial({ vertexColors: true }), n)), A = new Float32Array(n * 4), D = (this.wd = new T.InstancedBufferAttribute(new Float32Array(n), 1)), c = new T.Color(); im.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP;attribute float aW;varying float vK,vF;varying vec4 vP,vQ;varying vec3 vL;').replace('#include <begin_vertex>', 'float id=floor(color.r*10.+.5),sd=color.g>.5?-1.:1.;vK=id;vP=aP;vQ=vec4(1.,.1,.12,.16);vF=0.;vec3 transformed=position;float sw=sin(aW)*.55;if(id==2.){float d=.76-position.y;transformed.z+=sin(sd*sw)*d;}if(id==5.){float d=1.3-position.y;transformed.z-=sin(sd*sw)*d;}vL=transformed;').replace('#include <color_vertex>', 'vColor=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\nvColor=instanceColor;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK,vF;varying vec4 vP,vQ;varying vec3 vL;').replace('#include <color_fragment>', FRAG); }; im.material.customProgramCacheKey = () => 'walk1';
    for (let i = 0; i < n; i++) { const a = aisles[(r() * aisles.length) | 0]; this.walk.push({ a, u: r(), to: r(), v: 0.5 + r() * 0.35, w: r() * 6, wait: r() * 9 }); A.set([0, r(), r(), 0], i * 4); im.setColorAt(i, c.set(colors[(r() * colors.length) | 0]).multiplyScalar(0.8)); } g.setAttribute('aP', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('aW', D); im.frustumCulled = false; this.group.add(im); this.o = new T.Object3D(); this.r = r; this.aisles = aisles;
  }
  update(dt, cam, live) {
    this.u.uL.value += ((live ? 1 : 0) - this.u.uL.value) * Math.min(1, dt * 4); if (this.near && cam) this.pick(cam);
    if (!this.wm) return; const o = this.o; this.walk.forEach((w, i) => { const { a, b } = w.a, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (w.wait > 0) { if (!live) w.wait -= dt; } else { const d = w.to - w.u, s = (w.v * dt) / L; if (Math.abs(d) <= s) { w.u = w.to; w.wait = 2 + this.r() * 14; if (w.u > 0.97 && this.r() < 0.6) { w.a = this.aisles[(this.r() * this.aisles.length) | 0]; w.to = this.r() * 0.9; } else w.to = this.r() < 0.5 ? 1 : this.r() * 0.9; } else { w.u += Math.sign(d) * s; w.w += dt * 6.4 * w.v / 0.6; w.f = Math.sign(d); } } o.position.set(a[0] + (b[0] - a[0]) * w.u, a[1] + (b[1] - a[1]) * w.u, a[2] + (b[2] - a[2]) * w.u); const y = Math.atan2(b[0] - a[0], b[2] - a[2]); o.rotation.y = w.wait > 0 ? y + PI : w.f < 0 ? y + PI : y; o.updateMatrix(); this.wm.setMatrixAt(i, o.matrix); this.wd.array[i] = w.wait > 0 ? 0 : w.w; }); this.wm.instanceMatrix.needsUpdate = true; this.wd.needsUpdate = true;
  }
  // Detailed bodies go to the nearest people in view, whoever they are; the simple ones there step aside.
  pick(cam) {
    const D = cam.getWorldDirection(this.d2 ??= new T.Vector3()), P = cam.position; if (P.distanceTo(this.at) < 0.4 && D.dot(this.dir) > 0.995) return; this.at.copy(P); this.dir.copy(D); const L = [], far = 24;
    for (const s of this.sets) { if (P.distanceTo(s.c) - s.r > far) continue; const M = s.im.instanceMatrix.array; for (let i = 0; i < s.im.count; i++) { const x = M[i * 16 + 12] - P.x, y = M[i * 16 + 13] - P.y, z = M[i * 16 + 14] - P.z, d = Math.hypot(x, y, z); if (d < far && (d < 2 || x * D.x + y * D.y + z * D.z > d * 0.35)) L.push([d, s, i]); } }
    L.sort((a, b) => a[0] - b[0]); const n = Math.min(this.cap, L.length), h = this.near, M = h.instanceMatrix.array, C = h.instanceColor.array, A = this.hi.attributes.aP.array, B = this.hi.attributes.aQ.array; for (let k = 0; k < n; k++) { const [, s, i] = L[k]; M.set(s.im.instanceMatrix.array.subarray(i * 16, i * 16 + 16), k * 16); C.set(s.im.instanceColor.array.subarray(i * 3, i * 3 + 3), k * 3); A.set(s.A.subarray(i * 4, i * 4 + 4), k * 4); B.set(s.B.subarray(i * 4, i * 4 + 4), k * 4); }
    h.count = n; h.visible = n > 0; h.instanceMatrix.needsUpdate = h.instanceColor.needsUpdate = this.hi.attributes.aP.needsUpdate = this.hi.attributes.aQ.needsUpdate = true; this.u.uC.value.set(P.x, P.y, P.z, n < L.length ? L[n - 1][0] + 1e-3 : n ? far : 0);
  }
  dispose() { for (const s of this.sets) { s.im.geometry.dispose(); s.im.dispose(); } this.near?.dispose(); }
}
