// Particles, post-processing and synthesised arena sound.
import { Booth } from './commentary.js';
import * as THREE from 'three';

export class Particles {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.s = new Float32Array(n * 2); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.drag = new Float32Array(n); this.fall = new Float32Array(n).fill(8); this.grow = new Float32Array(n); this.max = new Float32Array(n).fill(.9); this.full = new Float32Array(n).fill(1);
    const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', this.p, 3], ['color', this.c, 3], ['sz', this.s, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, z).setUsage(THREE.DynamicDrawUsage)); this.g = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u = { h: { value: 800 } }, vertexShader: 'attribute vec3 color; attribute vec2 sz; varying vec3 c; varying float a; uniform float h; void main(){c=color;a=sz.y;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=min(280.,sz.x*h/-q.z);}', fragmentShader: 'varying vec3 c; varying float a; void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,a*smoothstep(1.,.25,d));}' });
    this.o = new THREE.Points(g, m); this.o.frustumCulled = false; this.o.renderOrder = 6; scene.add(this.o);
  }
  emit(x, y, z, vx, vy, vz, col, size, life, drag = .6, fall = 8, grow = 0, max = .9) { const i = this.i = (this.i + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([col.r, col.g, col.b], i * 3); this.s[i * 2] = size; this.life[i] = this.full[i] = life; this.drag[i] = drag; this.fall[i] = fall; this.grow[i] = grow; this.max[i] = max; }
  /** Breath in cold air: a soft puff that drifts, spreads and fades. */
  breath(x, y, z, vx, vz, k) { for (let i = 0; i < 3; i++) this.emit(x, y, z, vx + (Math.random() - .5) * .25, .12 + Math.random() * .15, vz + (Math.random() - .5) * .25, Particles.mist, .06 + i * .02, .8 + Math.random() * .5, 1.8, -.12, .2, .085 * k); }
  /** A column of cold gas, for entrances and goals. */
  jet(x, y, z, k = 1) { for (let i = 0; i < 5; i++) this.emit(x + (Math.random() - .5) * .15, y, z + (Math.random() - .5) * .15, (Math.random() - .5) * 1.1, (7 + Math.random() * 5) * k, (Math.random() - .5) * 1.1, Particles.mist, .25, .9 + Math.random() * .5, 2.2, .6, 1.5, .055); }
  sparks(x, y, z, n, k = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = Math.random() * 2.2 * k; this.emit(x, y, z, Math.cos(a) * s, (3 + Math.random() * 4.5) * k, Math.sin(a) * s, i % 3 ? Particles.fire : Particles.hot, .035 + Math.random() * .03, .5 + Math.random() * .7, .5, 9, 0, 1); } }
  mist(x, y, z, vx, vz, n = 2) { for (let i = 0; i < n; i++) this.emit(x + (Math.random() - .5) * 1.6, y, z + (Math.random() - .5) * 1.2, vx + (Math.random() - .5) * .4, .1 + Math.random() * .2, vz + (Math.random() - .5) * .4, Particles.mist, .4, 1.6 + Math.random(), 1, -.05, .7, .07); }
  spray(x, z, dx, dz, n, k = 1) { for (let i = 0; i < n; i++) this.emit(x + (Math.random() - .5) * .2, .04, z + (Math.random() - .5) * .2, dx * k + (Math.random() - .5) * 2.2 * k, .5 + Math.random() * 2.1 * k, dz * k + (Math.random() - .5) * 2.2 * k, Particles.snow, .03 + Math.random() * .09, .3 + Math.random() * .45); }
  confetti(x, y, z, cols, n) { for (let i = 0; i < n; i++) this.emit(x + (Math.random() - .5) * 9, y + Math.random() * 3, z + (Math.random() - .5) * 9, (Math.random() - .5) * 5, Math.random() * 3, (Math.random() - .5) * 5, cols[i % cols.length], .13, 3 + Math.random() * 2, 2.6); }
  update(dt) { for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { this.s[i * 2 + 1] = 0; continue; } this.life[i] -= dt; const k = i * 3, d = Math.exp(-dt * this.drag[i]); this.v[k] *= d; this.v[k + 1] = this.v[k + 1] * d - this.fall[i] * dt; this.v[k + 2] *= d; for (let a = 0; a < 3; a++) this.p[k + a] += this.v[k + a] * dt; if (this.p[k + 1] < .01) this.p[k + 1] = .01; if (this.grow[i]) this.s[i * 2] += this.grow[i] * dt; this.s[i * 2 + 1] = this.grow[i] ? this.max[i] * Math.min(1, this.life[i] / this.full[i] * 1.6) * Math.min(1, (this.full[i] - this.life[i]) * 9) : Math.min(this.max[i], this.life[i] * 2.5); } for (const k of ['position', 'color', 'sz']) this.g.attributes[k].needsUpdate = true; }
}
Particles.snow = new THREE.Color(1.1, 1.18, 1.25); Particles.mist = new THREE.Color(.86, .92, 1); Particles.fire = new THREE.Color(7, 3.1, .7); Particles.hot = new THREE.Color(9, 7.5, 4.5);

/** HDR scene buffer -> bloom -> filmic composite with a light broadcast grade. */
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; const o = { type: THREE.HalfFloatType }; this.main = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: q.msaa }); this.a = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false }); this.b = this.a.clone();
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.quad.frustumCulled = false; this.scene.add(this.quad); const vs = 'varying vec2 u; void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', M = (f, uni) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: `varying vec2 u; uniform sampler2D t; ${f}`, uniforms: { t: { value: null }, ...uni }, depthTest: false, depthWrite: false });
    this.bright = M('uniform vec2 px; void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*2.*px;c+=min(texture2D(t,u+o).rgb,vec3(12.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.9,4.,l),1.);}', { px: { value: new THREE.Vector2() } });
    this.blur = M('uniform vec2 d; void main(){vec3 c=texture2D(t,u).rgb*.2;float w[5];w[0]=.17;w[1]=.12;w[2]=.065;w[3]=.03;w[4]=.015;for(int i=0;i<5;i++){vec2 o=d*(float(i)*1.6+1.2);c+=(texture2D(t,u+o).rgb+texture2D(t,u-o).rgb)*w[i];}gl_FragColor=vec4(c,1.);}', { d: { value: new THREE.Vector2() } });
    this.comp = M('uniform sampler2D b; uniform float k; void main(){vec3 c=texture2D(t,u).rgb+texture2D(b,u).rgb*k;vec2 q=u-.5;c*=1.-dot(q,q)*.62;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', { b: { value: null }, k: { value: .5 } });
  }
  size(w, h) { this.main.setSize(w, h); this.a.setSize(w >> 2, h >> 2); this.b.setSize(w >> 2, h >> 2); this.bright.uniforms.px.value.set(1 / w, 1 / h); }
  pass(m, src, dst) { m.uniforms.t.value = src.texture; this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); const s = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    this.pass(this.bright, this.main, this.a); for (let i = 1; i < 3; i++) { this.blur.uniforms.d.value.set(i * 1.3 / this.a.width, 0); this.pass(this.blur, this.a, this.b); this.blur.uniforms.d.value.set(0, i * 1.3 / this.a.height); this.pass(this.blur, this.b, this.a); }
    this.comp.uniforms.b.value = this.a.texture; this.pass(this.comp, this.main, null); r.shadowMap.needsUpdate = s;
  }
}

export class Sound {
  constructor() { this.on = localStorage.getItem('k2-hockey-mute') !== '1'; this.pa = localStorage.getItem('k2-hockey-pa') !== 'false'; this.live = []; this.hornK = 1; this.booth = new Booth(this, (role) => this.on && (role === 'pa' ? this.pa : this.booth.enabled)); }
  start() {
    if (this.c) { if (this.on && this.c.state === 'suspended') this.c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !this.on) return; const c = this.c = new AC(); this.out = c.createGain(); const cp = c.createDynamicsCompressor(); this.out.connect(cp); cp.connect(c.destination); this.out.gain.value = .7;
    const b = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * .82 + w * .18; d[i] = l * 1.6; }
    const loop = (f, q, type = 'bandpass') => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.out); s.start(0, Math.random() * 2); return g; }; this.crowd = loop(620, .6); this.roar = loop(1150, .8); this.skate = loop(3800, 1.1);
  }
  toggle() { this.on = !this.on; localStorage.setItem('k2-hockey-mute', this.on ? '0' : '1'); if (this.on) this.start(); else this.c?.suspend(); return this.on; }
  /** PA announcement from recorded clip ids (see commentary.js). */
  say(clips, delay = 0) { this.booth.say('pa', clips, 3, delay); }
  /** Voice channels: the booth is close and dry, the PA rings around the building. */
  mic(role) {
    if (this.mics) return role === 'pa' ? this.mics.pa : this.mics.tv; const c = this.c, tv = c.createGain(), pa = c.createBiquadFilter(), dry = c.createGain(), wet = c.createGain(), cv = c.createConvolver(), n = c.sampleRate * 1.7 | 0, ir = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * .35; d[i] = i < c.sampleRate * .03 ? 0 : l * Math.exp(-i / c.sampleRate * 3.6); } }
    cv.buffer = ir; tv.gain.value = 1.15; pa.type = 'highpass'; pa.frequency.value = 210; dry.gain.value = .85; wet.gain.value = .5; tv.connect(c.destination); pa.connect(dry); pa.connect(cv); cv.connect(wet); dry.connect(c.destination); wet.connect(c.destination); this.mics = { tv, pa }; return role === 'pa' ? pa : tv;
  }
  /** Pull the building down a little while someone is talking. */
  duck(on) { if (this.c) this.out.gain.setTargetAtTime(on ? .42 : .7, this.c.currentTime, on ? .08 : .35); }
  hush() { this.booth.hush(); for (const n of this.live) { try { n.stop(); } catch { /* already ended */ } } this.live = []; }
  /** Brass-and-organ arrangement of a melody: [[startSeconds, 'G4 .75,E4 .25'], ...]. */
  anthem(lines, spb) {
    if (!this.c || !this.on) return; const c = this.c, t0 = c.currentTime + .05, N = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }, bus = c.createGain(), lp = c.createBiquadFilter(), dl = c.createDelay(1), fb = c.createGain(); bus.gain.value = .5; lp.type = 'lowpass'; lp.frequency.value = 2100; dl.delayTime.value = .23; fb.gain.value = .3; bus.connect(lp); lp.connect(this.out); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(this.out);
    const v = (m, t, d, g, type, det = 0) => { const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = 440 * 2 ** ((m - 69) / 12); o.detune.value = det; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .05); a.gain.setValueAtTime(g * .8, t + Math.max(.06, d - .09)); a.gain.linearRampToValueAtTime(0, t + d); o.connect(a); a.connect(bus); o.start(t); o.stop(t + d + .02); this.live.push(o); };
    const chord = (m) => { const p = ((m % 12) + 12) % 12; return [0, 4, 7].includes(p) ? [48, 55, 64] : [2, 11].includes(p) ? [43, 50, 59] : [5, 9].includes(p) ? [41, 53, 57] : [50, 54, 57]; };
    for (const [s, notes] of lines) { let t = t0 + s; for (const n of notes.split(',')) { const [a, b] = n.split(' '), m = N[a.slice(0, -1)] + 12 * (+a.slice(-1) + 1), d = b * spb; v(m, t, d, .17, 'sawtooth', -5); v(m, t, d, .17, 'sawtooth', 5); v(m - 12, t, d, .12, 'triangle'); if (+b >= 1) for (const q2 of chord(m)) v(q2, t, d, .075, 'triangle'); t += d; } }
  }
  /** Crowd voices: 'ooh' (near miss), 'cheer', 'boo', 'clap' (rhythm chant). */
  react(kind, k = 1) {
    if (!this.c || !this.on) return; const c = this.c, t = c.currentTime, G = c.createGain(); G.connect(this.out);
    if (kind === 'clap') { [0, .42, .84, 1.05, 1.26, 1.68, 1.89].forEach((w) => { for (let i = 0; i < 5; i++) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), q = t + w + Math.random() * .035; s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 1000 + Math.random() * 900; f.Q.value = 1.4; g.gain.setValueAtTime(.32 * k, q); g.gain.exponentialRampToValueAtTime(.001, q + .09); s.connect(f); f.connect(g); g.connect(G); s.start(q, Math.random() * 2); s.stop(q + .1); } }); return; }
    const boo = kind === 'boo', ooh = kind === 'ooh', d = boo ? 2.6 : ooh ? 1.5 : 3.6; G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(k * (boo ? .16 : ooh ? .22 : .13), t + (ooh ? .16 : .35)); G.gain.setTargetAtTime(0, t + d * .45, d * .2);
    const fs = (boo ? [360, 720] : ooh ? [430, 900] : [760, 1350, 2500]).map((f) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 3.5; b.connect(G); return b; });
    for (let i = 0; i < 16; i++) { const o = c.createOscillator(), b = (boo ? 105 : ooh ? 150 : 175) * (1 + Math.random() * .9) * (i % 3 ? 1 : 1.8), q = t + Math.random() * .16; o.type = 'sawtooth'; o.frequency.setValueAtTime(b * (ooh ? .95 : 1), q); o.frequency.linearRampToValueAtTime(b * (ooh ? 1.16 : boo ? .93 : 1.12), q + d * .2); o.frequency.linearRampToValueAtTime(b * (ooh ? .8 : .95), q + d); const g = c.createGain(); g.gain.value = .3; o.connect(g); fs.forEach((x) => g.connect(x)); o.start(q); o.stop(q + d); }
    if (!boo) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.noise; s.loop = true; g.gain.value = ooh ? .8 : 2; s.connect(g); fs.forEach((x) => g.connect(x)); s.start(t); s.stop(t + d + .4); }
  }
  level(ex, sp) { if (!this.c) return; const t = this.c.currentTime; this.crowd.gain.setTargetAtTime(.13 + ex * .3, t, .3); this.roar.gain.setTargetAtTime(ex * ex * .42, t, .2); this.skate.gain.setTargetAtTime(Math.min(.09, sp * .008), t, .08); }
  hit(f, q, v, d) { if (!this.c || !this.on) return; const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(fl); fl.connect(g); g.connect(this.out); s.start(t, Math.random() * 2); s.stop(t + d); }
  tone(f, v, d, type = 'sine', when = 0, slide = 1) { if (!this.c || !this.on) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.setValueAtTime(v, t + d * .7); g.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + .02); }
  play(n, k = 1) {
    if (n === 'stick') { this.hit(1900, 1.2, .5 * k, .07); this.tone(330, .1 * k, .05, 'triangle'); } else if (n === 'shot') { this.hit(1300, .8, 1.1 * k, .13); this.tone(210, .3 * k, .1, 'triangle', 0, .5); } else if (n === 'boards') { this.hit(260, .8, .9 * k, .22); this.tone(95, .28 * k, .16, 'sine', 0, .6); }
    else if (n === 'body') { this.hit(170, .7, 1.8 * k, .3); this.tone(70, .45 * k, .22, 'sine', 0, .5); } else if (n === 'post') { this.tone(1480, .28, .7); this.tone(2310, .14, .5); } else if (n === 'save') { this.hit(420, .9, 1, .14); } else if (n === 'whistle') { for (let i = 0; i < 9; i++) this.tone(2650 + (i % 2) * 190, .08, .055, 'square', i * .05); }
    else if (n === 'horn') { for (const w of [0, 2.9]) for (const f of [146.8, 185, 220, 293.7]) for (const d of [.995, 1.005]) this.tone(f * d * this.hornK, w ? .06 : .1, w ? 1.4 : 2.6, 'sawtooth', w); } else if (n === 'buzzer') { for (const f of [233, 311]) this.tone(f, .16, 1.3, 'sawtooth'); } else if (n === 'organ') { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => { this.tone(f, .07, i === 5 ? .5 : .14, 'square', i * .16); this.tone(f / 2, .05, i === 5 ? .5 : .14, 'triangle', i * .16); }); } else if (n === 'boom') { this.tone(62, .5, .7, 'sine', 0, .5); this.hit(900, .5, .5, .5); } else if (n === 'scrape') this.hit(4600, .9, .5 * k, .24); else if (n === 'glass') { this.hit(190, .7, 1.7 * k, .4); this.hit(2600, 2.5, .5 * k, .5); this.tone(120, .3 * k, .35, 'sine', 0, .6); } else if (n === 'glove') { this.hit(900, 1.4, 1.5, .09); this.hit(240, 1, 1.2, .16); } else if (n === 'twine') { this.hit(3200, .7, .5, .3); this.hit(500, .8, .6, .15); } else if (n === 'ui') this.tone(620, .06, .06, 'triangle');
  }
}
