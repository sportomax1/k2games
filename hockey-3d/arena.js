// The building: ice with planar reflections and live skate marks, boards, glass, nets, stands, lights.
import * as THREE from 'three';
import { RINK, FACEOFF_SPOTS } from './sim.js';
import { crestCanvas } from './athlete.js';
import { Venue } from './venue.js';
import { SPONSORS, sponsorCanvas } from './sponsors.js';
const { hx, hz, corner, goalZ, gw, gh, gd, blue } = RINK;
const std = (o) => new THREE.MeshStandardMaterial(o);
const canvasTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/** Closed rounded-rectangle path, offset outwards, as [x, z, nx, nz, distance]. */
const SHAKE = { value: new THREE.Vector4() };
/** Discard fragments where a world-space test holds and the uniform is on. */
function cut(m, u, test, key) {
  const f = (s) => { s.uniforms.uCut = u; s.uniforms.uSh = SHAKE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut; uniform vec4 uSh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 cw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\ncw=instanceMatrix*cw;\n#endif\nvCut=(modelMatrix*cw).xyz;\n#ifndef USE_INSTANCING\n{ float sd=distance(vCut.xz,uSh.xy); transformed.xz+=uSh.zw*exp(-sd*sd*.09)*smoothstep(.9,2.8,vCut.y); }\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut; uniform float uCut;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif(uCut>.5 && ${test}) discard;`); };
  f.cut = true; m.onBeforeCompile = f; m.customProgramCacheKey = () => 'k2-cut-' + key;
}
function rinkPath(off, seg = 14) {
  const r = corner + off, cx = hx - corner, cz = hz - corner, pts = [];
  for (let q = 0; q < 4; q++) { const sx = [1, -1, -1, 1][q], sz = [1, 1, -1, -1][q]; for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); pts.push([sx * cx + nx * r, sz * cz + nz * r, nx, nz]); } }
  pts.push([...pts[0]]); let d = 0; pts.forEach((p, i) => { if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); p.push(d); }); return pts;
}
/** Sweep a profile [[offset, y], ...] round the rink. Faces point along profile order x up. */
function sweep(profile, { uvLen = 4, seg = 14 } = {}) {
  const pos = [], uv = [], idx = []; let vtx = 0;
  for (let s = 0; s < profile.length - 1; s++) {
    const [o0, y0] = profile[s], [o1, y1] = profile[s + 1], a = rinkPath(o0, seg), b = rinkPath(o1, seg);
    for (let i = 0; i < a.length; i++) { pos.push(a[i][0], y0, a[i][1], b[i][0], y1, b[i][1]); const u = a[i][4] / uvLen; uv.push(u, 0, u, 1); if (i) { const k = vtx + i * 2; idx.push(k - 2, k, k - 1, k, k + 1, k - 1); } }
    vtx += a.length * 2;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

function paintIce(home, res) {
  const s = res, [c, x] = mk(Math.round(hx * 2 * s), Math.round(hz * 2 * s)), W = c.width, H = c.height, X = (v) => (v + hx) * s, Z = (v) => (v + hz) * s, RED = '#c4202f', BLUE = '#1c4fa8';
  x.fillStyle = '#eef4f8'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const r = (1 + Math.random() * 4) * s, a = Math.random() * W, b = Math.random() * H, g = x.createRadialGradient(a, b, 0, a, b, r), t = Math.random() < .5 ? '200,219,232' : '255,255,255'; g.addColorStop(0, `rgba(${t},.16)`); g.addColorStop(1, `rgba(${t},0)`); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); }
  const line = (z, w, col) => { x.fillStyle = col; x.fillRect(0, Z(z - w / 2), W, w * s); };
  line(goalZ, .06, RED); line(-goalZ, .06, RED); line(blue, .32, BLUE); line(-blue, .32, BLUE); line(0, .32, RED); x.fillStyle = '#fff'; for (let i = 0; i < 26; i++) x.fillRect((i + .3) * s, Z(-.05), .4 * s, .1 * s);
  SPONSORS.slice(0, 4).forEach((q, i) => { const c2 = sponsorCanvas(q, 640, 200, true); x.save(); x.globalAlpha = .85; x.drawImage(c2, X(i % 2 ? 5.9 : -11.1), Z(i < 2 ? -5.9 : 4.4), 5.2 * s, 1.6 * s); x.restore(); });
  const circle = (a, b, r, w, col, fill) => { x.beginPath(); x.arc(X(a), Z(b), r * s, 0, 7); if (fill) { x.fillStyle = col; x.fill(); } else { x.strokeStyle = col; x.lineWidth = w * s; x.stroke(); } };
  const crest = crestCanvas(home, 1024); x.save(); x.globalAlpha = .93; x.drawImage(crest, X(-3.7), Z(-3.7), 7.4 * s, 7.4 * s); x.restore();
  circle(0, 0, 4.5, .07, BLUE); x.fillStyle = BLUE;
  x.font = `900 ${1.25 * s}px "Arial Black",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const [z, r, t] of [[13.6, 0, home.nick], [-13.6, 0, home.city]]) { x.save(); x.translate(X(0), Z(z)); x.rotate(r); x.globalAlpha = .8; x.fillStyle = home.c1; x.fillText(t.toUpperCase(), 0, 0, 13 * s); x.restore(); }
  FACEOFF_SPOTS.forEach(([a, b], i) => { if (!i) { circle(0, 0, .16, 0, '#fff', true); circle(0, 0, .12, 0, BLUE, true); return; } if (i < 5) { circle(a, b, 4.3, .06, RED); x.fillStyle = RED; for (const u of [-1, 1]) for (const w of [-1, 1]) { x.fillRect(X(a + u * .55 - (u < 0 ? 1.0 : 0)), Z(b + w * .28 - .03), 1.0 * s, .06 * s); x.fillRect(X(a + u * .55 - .03), Z(b + w * .28 + (w < 0 ? -.8 : 0)), .06 * s, .8 * s); } for (const u of [-1, 1]) for (const w of [-.4, .4]) x.fillRect(X(a + u * 4.3 + (u < 0 ? -.6 : 0)), Z(b + w), .6 * s, .06 * s); } circle(a, b, .32, 0, RED, true); x.fillStyle = '#eef4f8'; x.fillRect(X(a - .3), Z(b - .07), .6 * s, .14 * s); });
  for (const q of [-1, 1]) { x.beginPath(); const z = Z(q * goalZ), r = 2.05 * s; x.moveTo(X(-gw - .35), z); x.lineTo(X(-gw - .35), Z(q * (goalZ - 1.3))); x.quadraticCurveTo(X(0), Z(q * (goalZ - 2.35)), X(gw + .35), Z(q * (goalZ - 1.3))); x.lineTo(X(gw + .35), z); x.closePath(); x.fillStyle = 'rgba(92,165,226,.62)'; x.fill(); x.strokeStyle = RED; x.lineWidth = .06 * s; x.stroke();
    x.beginPath(); x.moveTo(X(-3.3), z); x.lineTo(X(-4.2), q > 0 ? H : 0); x.moveTo(X(3.3), z); x.lineTo(X(4.2), q > 0 ? H : 0); x.stroke(); }
  return c;
}

export class Arena {
  constructor(renderer, scene, quality) {
    this.renderer = renderer; this.scene = scene; this.q = quality; this.time = { value: 0 }; this.excite = { value: 0 }; this.exciteA = { value: 0 }; this.wave = { value: -9 }; this.waveT = -1; this.dim = { value: 1 }; this.group = new THREE.Group(); scene.add(this.group);
    this.buildLights(); this.buildIce(); this.buildBoards(); this.buildGate(this.gateFrom); this.buildNets(); this.buildBowl(); this.buildRoof(); this.sunDir = [7, 24, 9]; this.base = { key: 1.9, hemi: .5, env: .62, area: 2.6 }; this.cold = .35; this.venue = new Venue(renderer, scene, quality, this); this.scoreCv = mk(512, 288);
  }
  add(geo, mat, x = 0, y = 0, z = 0, { cast = false, recv = false, reflect = true } = {}) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; if (reflect) m.layers.enable(1); this.group.add(m); return m; }

  buildLights() {
    // Image-based light from a miniature arena: rows of planar softboxes over white ice.
    const env = new THREE.Scene(), glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
    env.add(new THREE.Mesh(new THREE.BoxGeometry(60, 30, 90), new THREE.MeshBasicMaterial({ color: '#0d131d', side: THREE.BackSide })));
    for (const x of [-9, 0, 9]) for (const z of [-24, -8, 8, 24]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 9), glow('#f4f9ff', 9)); m.rotation.x = Math.PI / 2; m.position.set(x, 13, z); env.add(m); }
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(26, 60), glow('#cfe0ee', .75)); ice.rotation.x = -Math.PI / 2; ice.position.y = -3; env.add(ice);
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(env, .02).texture; this.scene.environmentIntensity = .62; pm.dispose();
    this.scene.add(this.hemi = new THREE.HemisphereLight('#e8f2ff', '#a9bccd', .5)); this.areas = []; this.moodV = this.moodT = 1;
    this.spot = new THREE.SpotLight('#fff6e4', 0, 60, .13, .45, 1.2); this.spot.position.set(-6, 22, 6); this.scene.add(this.spot, this.spot.target);
    const k = this.key = new THREE.DirectionalLight('#fffaf0', 1.9); k.position.set(7, 24, 9); k.castShadow = this.q.shadow > 0;
    if (this.q.shadow) { k.shadow.mapSize.set(this.q.shadow, this.q.shadow); const c = k.shadow.camera; c.left = -19; c.right = 19; c.top = 19; c.bottom = -19; c.near = 5; c.far = 60; k.shadow.bias = -.0004; k.shadow.normalBias = .025; k.shadow.radius = 5; k.shadow.camera.layers.enable(1); }
    this.scene.add(k, k.target);
    if (this.q.area) for (const s of [-1, 1]) { const r = new THREE.RectAreaLight('#dcebff', 2.6, 5, 44); r.position.set(s * 11, 15, 0); r.lookAt(0, 0, 0); this.scene.add(r); this.areas.push(r); }
  }
  /** House lights: 1 = game, near 0 = show with a follow spot. */
  mood(v, spot = 0) { const day = this.outdoor && this.venue.key !== 'night'; this.moodT = day ? Math.max(v, .85) : this.outdoor ? Math.max(v, .3) : v; this.spotT = day ? 0 : spot; }
  aimSpot(x, z) { this.spot.target.position.set(x, .8, z); this.spot.target.updateMatrixWorld(); }
  lightStep(dt) {
    const m = this.moodV += (this.moodT - this.moodV) * (1 - Math.exp(-dt * 3.2)); const b = this.base; this.key.intensity = b.key * m; this.hemi.intensity = b.hemi * (.12 + .88 * m); this.scene.environmentIntensity = b.env * (.12 + .88 * m); for (const a of this.areas) a.intensity = b.area * m; this.lampM.color.set('#f3f8ff').multiplyScalar(.08 + 4.42 * m); this.spot.intensity += ((this.spotT || 0) - this.spot.intensity) * (1 - Math.exp(-dt * 5));
  }
  /** Resurface a strip under a machine or shovel. */
  erase(x, z, rot, w, d) {
    const r = this.renderer; if (!this.eq) { this.eq = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#000', depthTest: false, transparent: true, opacity: .55 })); this.eScene = new THREE.Scene(); this.eScene.add(this.eq); }
    this.eq.position.set(x, -z, 0); this.eq.rotation.z = rot; this.eq.scale.set(w, d, 1); const a = r.autoClear, sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.autoClear = false; r.setRenderTarget(this.marks); r.render(this.eScene, this.mCam); r.setRenderTarget(null); r.autoClear = a; r.shadowMap.needsUpdate = sh;
  }
  /** Live camera on two faces of the centre-hung board. */
  feed(cam, on) {
    if (!this.q.feed) return; if (!this.fRT) { this.fRT = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, samples: 2 }); }
    const want = on ? this.fRT.texture : this.jTex; if (this.feedMat.map !== want) { this.feedMat.map = want; this.feedMat.color.setScalar(on ? 1.15 : 1); } if (!on) return; const r = this.renderer, sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; this.jumboG.visible = false; r.setRenderTarget(this.fRT); r.clear(); r.render(this.scene, cam); r.setRenderTarget(null); this.jumboG.visible = true; r.shadowMap.needsUpdate = sh;
  }
  focus(x, z) { const k = this.key, s = 1; const a = Math.round(x * s) / s, b = Math.round(z * s) / s; k.target.position.set(a, 0, b); k.position.set(a + this.sunDir[0], this.sunDir[1], b + this.sunDir[2]); }

  buildIce() {
    const q = this.q; this.iceTex = null; this.refl = { value: null }; this.reflM = { value: new THREE.Matrix4() }; this.reflOn = { value: q.reflect ? 1 : 0 };
    if (q.reflect) { this.rt = new THREE.WebGLRenderTarget(q.reflect, q.reflect, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.refl.value = this.rt.texture; this.rcam = new THREE.PerspectiveCamera(); this.rcam.layers.set(1); }
    // Persistent skate-mark buffer: every edge drawn stays until the ice is resurfaced.
    this.marks = new THREE.WebGLRenderTarget(q.marks, q.marks * 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.marks.texture.anisotropy = 8;
    this.mScene = new THREE.Scene(); this.mCam = new THREE.OrthographicCamera(-hx, hx, hz, -hz, -1, 1); this.mPos = new Float32Array(24 * 6 * 3); this.mAl = new Float32Array(24 * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.mPos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('al', new THREE.BufferAttribute(this.mAl, 1).setUsage(THREE.DynamicDrawUsage));
    const mm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute float al; varying float a; void main(){a=al;gl_Position=projectionMatrix*vec4(position,1.);}', fragmentShader: 'varying float a; void main(){gl_FragColor=vec4(vec3(a),1.);}' });
    const mesh = new THREE.Mesh(g, mm); mesh.frustumCulled = false; this.mScene.add(mesh); this.mN = 0; this.prevFeet = new Map(); this.resurface();
    const m = this.iceMat = std({ color: '#d3dbe2', roughness: .3, metalness: 0, envMapIntensity: .3 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tRefl: this.refl, mRefl: this.reflM, tMarks: { value: this.marks.texture }, uRefl: this.reflOn });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mRefl; varying vec4 vR; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wp=modelMatrix*vec4(position,1.); vW=wp.xyz; vR=mRefl*wp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRefl,tMarks; uniform float uRefl; varying vec4 vR; varying vec3 vW; float mk0; float hh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}')
        .replace('#include <color_fragment>', '#include <color_fragment>\nmk0=min(1.,texture2D(tMarks,vec2(vW.x/26.+.5,.5-vW.z/60.)).r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.97,.985,1.),mk0*.55); diffuseColor.rgb*=1.-mk0*.07;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.2+.12*ns(vW.xz*1.7),.75,mk0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float nearF=1.-smoothstep(9.,26.,length(vViewPosition)); vec2 px=vec2(1./26.,-1./60.)*.03; vec2 u0=vec2(vW.x/26.+.5,.5-vW.z/60.); float gx=texture2D(tMarks,u0+vec2(px.x,0.)).r-texture2D(tMarks,u0-vec2(px.x,0.)).r, gz=texture2D(tMarks,u0+vec2(0.,px.y)).r-texture2D(tMarks,u0-vec2(0.,px.y)).r; vec2 pb=vec2(ns(vW.xz*31.)-ns(vW.xz*31.+vec2(.4,0.)),ns(vW.xz*31.+7.)-ns(vW.xz*31.+vec2(7.,7.4))); vec3 wn=normalize(vec3(-(gx*.55+pb.x*.05)*nearF,1.,-(gz*.55+pb.y*.05)*nearF)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`)
        .replace('#include <opaque_fragment>', `{ vec2 c=floor(vW.xz*46.); float g=hh(c),d=length(vViewPosition); vec3 V=normalize(vViewPosition); float tw=pow(max(0.,sin(g*6283.+dot(V,vec3(37.,51.,29.)))),24.); outgoingLight+=vec3(.8,.9,1.)*step(.985,g)*tw*(.25+mk0)*(1.-smoothstep(5.,16.,d)); }
        if(uRefl>.5){ vec2 uv=vR.xy/vR.w; float w1=ns(vW.xz*9.)-.5,w2=ns(vW.zx*9.+31.)-.5; uv+=vec2(w1,w2)*.006*(1.+mk0*3.); vec3 r=vec3(0.); float bl=1.2+mk0*2.5; for(int i=0;i<5;i++){float o=float(i)-2.; r+=min(texture2D(tRefl,uv+vec2(o*.0012,o*.0035),bl).rgb,vec3(3.));} r*=.2; float fr=.1+.75*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5); outgoingLight=mix(outgoingLight,r,fr*(1.-mk0*.55)); }\n#include <opaque_fragment>`);
    };
    const shape = new THREE.Shape(); rinkPath(.06).forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z))); const ig = new THREE.ShapeGeometry(shape); const p = ig.attributes.position, u = ig.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (hx * 2) + .5, p.getY(i) / (hz * 2) + .5); ig.rotateX(-Math.PI / 2);
    this.ice = this.add(ig, m, 0, 0, 0, { recv: true, reflect: false });
  }
  dress(home, away) { // paint a venue for the two clubs
    this.iceTex?.dispose(); this.iceTex = canvasTex(paintIce(home, this.q.ice)); this.iceMat.map = this.iceTex; this.iceMat.needsUpdate = true;
    this.home = home; this.away = away; this.paintBoards(home); this.paintCrowd(home, away); this.paintBanners(home, away);
  }
  resurface() { const r = this.renderer, t = r.getRenderTarget(), c = new THREE.Color(); r.getClearColor(c); const a = r.getClearAlpha(); r.setRenderTarget(this.marks); r.setClearColor(0, 1); r.clear(); r.setRenderTarget(t); r.setClearColor(c, a); this.prevFeet.clear(); }
  mark(id, x, z, strength) {
    const o = this.prevFeet.get(id); this.prevFeet.set(id, [x, z]); if (!o || strength <= 0 || this.mN >= 24) return; const dx = x - o[0], dz = z - o[1], L = Math.hypot(dx, dz); if (L < .008 || L > 1.2) return;
    const w = .024, px = -dz / L * w, pz = dx / L * w, k = this.mN++ * 18, v = [x + px, z + pz, x - px, z - pz, o[0] + px, o[1] + pz, o[0] + px, o[1] + pz, x - px, z - pz, o[0] - px, o[1] - pz]; for (let i = 0; i < 6; i++) { this.mPos[k + i * 3] = v[i * 2]; this.mPos[k + i * 3 + 1] = -v[i * 2 + 1]; this.mAl[k / 3 + i] = strength; }
  }
  flushMarks() { if (!this.mN) return; const r = this.renderer, g = this.mScene.children[0].geometry; g.attributes.position.needsUpdate = g.attributes.al.needsUpdate = true; g.setDrawRange(0, this.mN * 6); this.mN = 0; const a = r.autoClear, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(this.marks); r.render(this.mScene, this.mCam); r.setRenderTarget(null); r.autoClear = a; r.shadowMap.autoUpdate = sh; }
  /** Render the mirrored scene for the ice. Shadow maps are refreshed here and reused by the main pass. */
  reflect(cam) {
    const r = this.renderer; r.shadowMap.needsUpdate = true; if (!this.rt) return; const c = this.rcam, d = new THREE.Vector3(); cam.getWorldDirection(d); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); c.position.copy(cam.position); c.position.y *= -1; c.up.set(up.x, -up.y, up.z); c.fov = cam.fov; c.aspect = cam.aspect; c.near = .1; c.far = 120; c.updateProjectionMatrix(); c.lookAt(d.x + c.position.x, -d.y + c.position.y, d.z + c.position.z); c.updateMatrixWorld();
    this.reflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); this.ice.visible = false; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); r.setRenderTarget(null); this.ice.visible = true;
  }

  buildBoards() {
    this.gateU = { value: 0 }; this.gateT = 0; this.gateFrom = this.group.children.length;
    this.boardMat = std({ color: '#ffffff', roughness: .32 }); this.add(sweep([[0, .22], [0, 1.02]], { uvLen: 44 }), this.boardMat, 0, 0, 0, { recv: true });
    const kick = sweep([[0, 0], [-.015, .2], [0, .24]]); this.add(kick, std({ color: '#f0c21c', roughness: .4 }), 0, 0, 0, { recv: true });
    const cap = sweep([[-.03, 1.02], [-.03, 1.1], [.18, 1.1], [.18, 0]]); this.capMat = std({ color: '#1d3f8a', roughness: .35 }); this.add(cap, this.capMat);
    const glass = new THREE.MeshStandardMaterial({ color: '#bfe0ee', transparent: true, opacity: .075, roughness: .03, metalness: .1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.3, userData: { pane: 1 } }); const gm = this.add(sweep([[.05, 1.1], [.05, 2.85]]), glass, 0, 0, 0, { reflect: false }); gm.renderOrder = 5;
    this.add(sweep([[.03, 2.83], [.03, 2.87], [.08, 2.87]]), std({ color: '#d5e6ee', roughness: .2, emissive: '#25323a', userData: { pane: 1 } }));
    const path = rinkPath(.07, 40), total = path[path.length - 1][4], n = 74, posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, 1.76, .06), std({ color: '#b9c3ca', metalness: .8, roughness: .3, userData: { pane: 1 } }), n), o = new THREE.Object3D(); let k = 1;
    for (let i = 0; i < n; i++) { const d = i / n * total; while (path[k][4] < d) k++; const a = path[k - 1], b = path[k], t = (d - a[4]) / (b[4] - a[4] || 1); o.position.set(a[0] + (b[0] - a[0]) * t, 1.97, a[1] + (b[1] - a[1]) * t); o.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2; o.updateMatrix(); posts.setMatrixAt(i, o.matrix); } posts.layers.enable(1); this.group.add(posts);
    // Benches with waiting team-mates are suggested by a recessed box on each side.
    for (const s of [-1, 1]) for (const z of [-7, 7]) { this.add(new THREE.BoxGeometry(1.5, .5, 9), std({ color: '#20262f', roughness: .7 }), s * (hx + 1.25), .25, z); this.add(new THREE.BoxGeometry(.12, .5, 9), std({ color: '#39424e' }), s * (hx + 1.8), .8, z); }
  }
  paintBoards(home) {
    const [c, x] = mk(4096, 76); x.fillStyle = '#f5f7f8'; x.fillRect(0, 0, 4096, 76); const club = { name: `GO ${home.nick}`, bg: home.c1, fg: '#ffffff' }; [SPONSORS[0], club, SPONSORS[1], SPONSORS[2], SPONSORS[3], SPONSORS[4], SPONSORS[5], SPONSORS[6], SPONSORS[7], SPONSORS[8]].forEach((q, i, a) => { const w = 4096 / a.length; x.drawImage(sponsorCanvas(q, w - 10, 70), i * w + 5, 3); });
    for (let i = 0; i < 900; i++) { const a = Math.random() * 4096, b = 20 + Math.random() * 54; x.strokeStyle = `rgba(${Math.random() < .75 ? '14,16,20' : '200,206,212'},${.05 + Math.random() * .2})`; x.lineWidth = .6 + Math.random() * 1.6; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 9, b + Math.random() * 6 - 3, a + 6 + Math.random() * 34, b + Math.random() * 10 - 5); x.stroke(); } // puck and skate scuffs
    this.boardTex?.dispose(); const t = this.boardTex = canvasTex(c); t.wrapS = THREE.RepeatWrapping; this.boardMat.map = t; this.boardMat.needsUpdate = true; this.capMat.color.set(home.c1);this.doorCap.color.set(home.c1);
  }

  /** Cut a doorway in the bench-side boards, plus the door leaf that swings into the tunnel. */
  buildGate(from) {
    for (const m of new Set(this.group.children.slice(from).map((o) => o.material))) if (!m.onBeforeCompile.cut) { const w = m.userData.pane ? 11.45 : .95; cut(m, m.userData.pane ? { value: 1 } : this.gateU, `abs(vCut.z)<${w} && vCut.x<-${(hx - .5).toFixed(1)}`, 'gate' + w); } // no glass in front of the benches
    const d = this.door = new THREE.Group(), w = 1.9, M = (h, y, mat, t = .05) => { const o = new THREE.Mesh(new THREE.BoxGeometry(t, h, w), mat); o.position.set(-.03, y, w / 2); o.layers.enable(1); d.add(o); }; M(.8, .63, std({ color: '#eef1f4', roughness: .35 })); M(.22, .12, std({ color: '#f0c21c', roughness: .4 })); M(.08, 1.07, this.doorCap = std({ color: '#1d3f8a', roughness: .35 }), .16); const g = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.74).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#bfe0ee', transparent: true, opacity: .12, roughness: .05, side: THREE.DoubleSide, depthWrite: false })); g.position.set(-.04, 1.98, w / 2); d.add(g); d.position.set(-hx, 0, -.95); d.visible = false; this.group.add(d);
  }
  gate(open) { this.gateT = open ? 1 : 0; }
  gateStep(dt) { const g = this.gateA = (this.gateA || 0) + Math.sign(this.gateT - (this.gateA || 0)) * Math.min(Math.abs(this.gateT - (this.gateA || 0)), dt * 1.6), e = g * g * (3 - 2 * g); this.gateU.value = g > .01 ? 1 : 0; this.door.visible = g > .01; this.door.rotation.y = -e * 1.75; }
  buildNets() {
    const [c, x] = mk(64, 64); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.moveTo(32, 0); x.lineTo(64, 32); x.lineTo(32, 64); x.lineTo(0, 32); x.closePath(); x.stroke(); const tex = canvasTex(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(12, 12);
    const net0 = std({ map: tex, alphaMap: null, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: .9, color: '#ffffff' }), red = std({ color: '#d3141f', roughness: .22, metalness: .1 }), wht = std({ color: '#e8ecef', roughness: .4 }); this.lamps = [];
    for (const s of [-1, 1]) {
      const net = net0.clone(), uH = { value: new THREE.Vector4(0, .7, 0, 0) }; net.onBeforeCompile = (q) => { q.uniforms.uH = uH; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uH;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float d=distance(position.xy,uH.xy); transformed.z+=(uH.z*exp(-d*d*4.)+uH.w*sin(d*9.)*exp(-d*1.6))*smoothstep(.02,.4,position.z); }'); };
      const g = new THREE.Group(), add = (geo, m, n = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = m !== net; if (n) o.layers.enable(1); g.add(o); return o; };
      const line = (pts, r, m) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', .05), 40, r, 12), m);
      line([[-gw, 0, 0], [-gw, gh - .1, 0], [-gw + .03, gh - .03, 0], [-gw + .1, gh, 0], [gw - .1, gh, 0], [gw - .03, gh - .03, 0], [gw, gh - .1, 0], [gw, 0, 0]], .052, red);
      const bk = [[-gw, 0], [-gw - .06, gd * .55], [-gw * .72, gd * .95], [0, gd], [gw * .72, gd * .95], [gw + .06, gd * .55], [gw, 0]], cv = new THREE.CatmullRomCurve3(bk.map((p) => new THREE.Vector3(p[0], .04, p[1]))); add(new THREE.TubeGeometry(cv, 40, .035, 8), wht); const top = new THREE.CatmullRomCurve3(bk.map((p) => new THREE.Vector3(p[0] * .97, gh, p[1] * .55))); add(new THREE.TubeGeometry(top, 40, .022, 8), red);
      const n = 36, v = 8, P = [], U = [], I = []; for (let j = 0; j <= v; j++) for (let i = 0; i <= n; i++) { const a = cv.getPoint(i / n), b = top.getPoint(i / n), t = j / v; a.lerp(b, t); a.z += Math.sin(t * Math.PI) * .07 * Math.sin(i / n * Math.PI); P.push(a.x, .03 + (gh - .03) * t, a.z); U.push(i / n * 1.6, t * .8); if (i < n && j < v) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } } const b0 = P.length / 3; for (let i = 0; i <= n; i++) { const b = top.getPoint(i / n); P.push(b.x, gh, b.z, b.x, gh, 0); U.push(b.x * .55, b.z * .55, b.x * .55, 0); if (i < n) { const k = b0 + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); ng.setIndex(I); ng.computeVertexNormals(); const nm = add(ng, net); nm.renderOrder = 3; g.userData.net = nm;
      g.position.z = s * goalZ; g.rotation.y = s < 0 ? Math.PI : 0; this.group.add(g);
      const lm = new THREE.MeshStandardMaterial({ color: '#5a0a0a', emissive: '#ff1408', emissiveIntensity: .15 }); this.add(new THREE.CylinderGeometry(.16, .18, .3, 20), lm, 0, 3.05, s * (hz + .25)); const pl = new THREE.PointLight('#ff2a18', 0, 26, 1.6); pl.position.set(0, 3, s * (hz - .6)); this.scene.add(pl); this.lamps.push({ mat: lm, light: pl, on: 0, net: g, uH, a: 0, v: 0, s });
    }
  }
  /** The puck stretches the twine where it lands; it springs back and ripples. */
  netHit(e) { const l = this.lamps[e.side < 0 ? 0 : 1]; l.uH.value.x = e.x * e.side; l.uH.value.y = e.y; l.v += Math.min(9, e.speed * .34); }
  shakeGlass(x, z, nx, nz, k) { this.sh = { x, z, nx, nz, k, t: 0 }; }
  lamp(side) { this.lamps[side < 0 ? 0 : 1].on = 1; }

  buildBowl() {
    const steps = (o0, y0, rows, tread, rise) => { const p = [[o0, 0], [o0, y0]]; for (let i = 0; i < rows; i++) { const o = o0 + i * tread, y = y0 + i * rise; p.push([o + tread, y], [o + tread, y + rise]); } return p; };
    const conc = this.conc = std({ color: '#1a212c', roughness: .95, side: THREE.DoubleSide, envMapIntensity: .12 }); cut(conc, { value: 1 }, `((abs(vCut.z)<1.45 && vCut.y<2.8 && vCut.x<-${(hx + 2).toFixed(1)}) || (vCut.x<-24.8 && vCut.x>-36.3 && abs(vCut.z)<5.2 && vCut.y<3.4))`, 'bowl'); this.add(sweep(steps(2.6, .9, 15, .92, .46), { seg: 8 }), conc, 0, 0, 0, { reflect: false }); this.add(sweep(steps(17.6, 11.2, 12, .9, .62), { seg: 8 }), conc, 0, 0, 0, { reflect: false });
    this.add(sweep([[.18, 0], [2.6, 0]]), std({ color: '#12161d', roughness: .9, side: THREE.DoubleSide }), 0, .01, 0, { reflect: false }); this.add(sweep([[16.6, 7.8], [16.6, 8.1], [17.4, 8.1], [17.4, 10.0]]), std({ color: '#0d1118', roughness: .5, side: THREE.DoubleSide, envMapIntensity: .3 }), 0, 0, 0, { reflect: false });
    const [c, x] = this.ribCv = mk(2048, 64); x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 64); this.ribTex = canvasTex(c); this.ribTex.wrapS = THREE.RepeatWrapping; const rib = new THREE.MeshBasicMaterial({ map: this.ribTex, side: THREE.DoubleSide, toneMapped: false }); this.add(sweep([[17.35, 10.1], [17.35, 11.2]], { uvLen: 40 }), rib);
    // Crowd: instanced seated fans, animated on the GPU.
    const fan = (k) => { const pos = [], nor = [], tint = [], idx = [], join = (g, t) => { const b = pos.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); tint.push(t); } for (const i of g.index.array) idx.push(b + i); };
    join(new THREE.CapsuleGeometry(.19, .34, 2 * k, 7 * k).scale(1.12, 1, .75).translate(0, .42, 0), 0); join(new THREE.SphereGeometry(.115, 7 * k, 6 * k).translate(0, .9, .01), 1); join(new THREE.SphereGeometry(.124, 7 * k, 3 * k, 0, 7, 0, 1.5).translate(0, .925, -.01), 2); for (const s of [-1, 1]) join(new THREE.CapsuleGeometry(.055, .34, k, 5 * k).rotateX(-.8).translate(s * .23, .45, .16), 3); join(new THREE.BoxGeometry(.38, .14, .42).translate(0, .12, .16), 4);
    const base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); base.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); base.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1)); base.setIndex(idx); return base; }, coarse = fan(1), fine = this.q.crowd >= 1 ? fan(2) : null;
    const seats = []; const row = (off, y, gap) => { const p = rinkPath(off, 10), T = p[p.length - 1][4]; let k = 1; for (let d = Math.random() * gap; d < T; d += gap) { while (p[k][4] < d) k++; const a = p[k - 1], b = p[k], t = (d - a[4]) / (b[4] - a[4] || 1); if (Math.random() < .1) continue; const nx = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t; seats.push([a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t, Math.atan2(-nx, -nz)]); } };
    for (let i = 0; i < 15; i++) row(2.6 + i * .92 + .45, .9 + i * .46, .58 / this.q.crowd); for (let i = 0; i < 12; i++) row(17.6 + i * .9 + .45, 11.2 + i * .62, .62 / this.q.crowd);
    const mat = new THREE.MeshLambertMaterial(); mat.onBeforeCompile = (s) => { s.uniforms.uT = this.time; s.uniforms.uE = this.excite; s.uniforms.uEa = this.exciteA; s.uniforms.uWv = this.wave; s.uniforms.uDim = this.dim; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tint; attribute vec3 iSkin; attribute vec3 iRnd; uniform float uT,uE,uEa,uWv,uDim; varying float vF; varying float vT; varying vec3 vS; varying float vH;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float E=iRnd.z>.5?uEa:uE; float ang=atan(instanceMatrix[3].z*.5,instanceMatrix[3].x); float wd=abs(ang-uWv); float wv=smoothstep(.42,.0,min(wd,6.2832-wd))*step(-4.,uWv); E=max(E,wv*1.05); vF=E>.55&&wv<.05&&tint>.5&&tint<1.5?step(.985,fract(sin(iRnd.x*917.+floor(uT*11.+iRnd.y*9.)*3.7)*4375.)):0.; vT=tint; vS=iSkin; vH=iRnd.y; float ph=iRnd.x*6.283, up=smoothstep(iRnd.x*.7*(1.-wv),iRnd.x*.7*(1.-wv)+.3,E); if(uDim<.55&&iRnd.y>.86&&tint>2.5&&tint<3.5&&position.x>0.) vF=.55*(.7+.3*sin(uT*2.+ph)); float clap=step(.45,iRnd.x)*smoothstep(.3,.5,E)*(1.-up); if(tint>2.5&&tint<3.5) transformed.x+=-sign(position.x)*clap*(.09+.07*sin(uT*13.+ph)); transformed.z+=sin(uT*.5+ph)*.03*position.y; transformed.x+=sin(uT*1.3+ph)*.02*position.y; transformed.y+=up*(.3+.14*abs(sin(uT*(7.+iRnd.x*3.)+ph))); if(tint>2.5&&tint<3.5){ float r=up*(1.6+sin(uT*9.+ph)*.3); vec2 q=transformed.yz-vec2(.62+up*.3,.02); q=vec2(q.x*cos(r)+q.y*sin(r),-q.x*sin(r)+q.y*cos(r)); transformed.yz=q+vec2(.62+up*.3,.02);}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF; varying float vT; varying vec3 vS; varying float vH;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(5.)*vF;').replace('#include <color_fragment>', '#include <color_fragment>\nif(vT>.5&&vT<1.5)diffuseColor.rgb=vS; else if(vT>1.5&&vT<2.5)diffuseColor.rgb=vH>.5?diffuseColor.rgb*.8:vec3(.05,.035,.025); else if(vT>3.5)diffuseColor.rgb=vec3(.03,.035,.06); diffuseColor.rgb*=.6;'); };
    const stairs = Venue.aisles().map(([x, z, r]) => [x, z, -Math.sin(r), -Math.cos(r)]); for (let i = seats.length; i--;) { const [a, y, b] = seats[i]; if (y < 8 && stairs.some(([x, z, dx, dz]) => (a - x) * dx + (b - z) * dz > 0 && Math.abs((a - x) * dz - (b - z) * dx) < .78)) seats.splice(i, 1); }
    for (let i = seats.length; i--;) if (seats[i][0] < 0 ? Math.abs(seats[i][2]) < 2.1 && seats[i][1] < 4 : Math.abs(seats[i][2]) < 2.9 && seats[i][1] < 4.4) seats.splice(i, 1); // the tunnel, and the mascot's landing across from it
    const secs = Array.from({ length: 20 }, () => []); for (const s of seats) secs[(fine && s[1] < 4.2 ? 10 : 0) + Math.floor((Math.atan2(s[2] / 2, s[0]) / (Math.PI * 2) + .5) * 9.999)].push(s); const o = new THREE.Object3D(); this.crowd = [];
    for (const [k, list] of secs.entries()) { if (!list.length) continue; const g = (k > 9 ? fine : coarse).clone(), n = list.length, sk = new Float32Array(n * 3), rn = new Float32Array(n * 3), m = new THREE.InstancedMesh(g, mat, n), sc = new THREE.Color(); list.forEach((s, i) => { o.position.set(s[0], s[1], s[2]); o.rotation.y = s[3] + (Math.random() - .5) * .3; o.scale.setScalar(.92 + Math.random() * .2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); sc.set(['#f0c4a4', '#e2ac86', '#c98d63', '#8a5a3a', '#543222'][Math.floor(Math.random() * 5)]).toArray(sk, i * 3); rn[i * 3] = Math.random(); rn[i * 3 + 1] = Math.random(); rn[i * 3 + 2] = this.isAway(s[0], s[2]) || Math.random() < .05 ? 1 : 0; }); m.userData.rn = rn; g.setAttribute('iSkin', new THREE.InstancedBufferAttribute(sk, 3)); g.setAttribute('iRnd', new THREE.InstancedBufferAttribute(rn, 3)); m.computeBoundingSphere(); this.group.add(m); this.crowd.push(m); }
  }
  /** Visiting fans fill the corner by their bench. */
  isAway(x, z) { return x < 0 && z < -21; }
  /** Banners and foam fingers go up when their side has something to shout about. */
  paintSigns(home, away) {
    const [c, x] = mk(1024, 512), W = [`GO ${home.nick}`, 'LET\'S GO', 'D-FENSE', 'MY FIRST GAME', `${home.city}`, 'HIT SOMEBODY', 'HAT TRICK?', `GO ${away.nick}`]; W.forEach((w, i) => { const X = i % 2 * 512, Y = Math.floor(i / 2) * 128, T = i === 7 ? away : home, d = i % 3 === 0; x.fillStyle = d ? T.c1 : '#f4f2ea'; x.fillRect(X, Y, 512, 128); x.fillStyle = d ? '#fff' : T.c1; x.font = '900 84px "Arial Narrow",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(w.toUpperCase(), X + 256, Y + 68, 480); x.fillStyle = T.c2; x.fillRect(X, Y + 116, 512, 12); }); this.signT?.dispose(); this.signT = canvasTex(c);
    if (!this.signs) {
      const n = 46, g = new THREE.PlaneGeometry(1.15, .44), id = new Float32Array(n), m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), n), o = new THREE.Object3D(); m.material.onBeforeCompile = (s) => { s.uniforms.uT = this.time; s.uniforms.uE = this.excite; s.uniforms.uEa = this.exciteA; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iId; uniform float uT,uE,uEa;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=(uv+vec2(mod(iId,2.),3.-floor(iId/2.)))/vec2(2.,4.);').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat E=iId>6.5?uEa:uE; float u=smoothstep(.12,.5,E); transformed.y+=u*.75-.35+sin(uT*4.+iId*2.+instanceMatrix[3].x)*.05*u; transformed.x+=sin(uT*2.3+instanceMatrix[3].z)*.12*u; transformed.xy*=.35+.65*u;'); };
      for (let i = 0, k = 0; i < n && k < 4000; k++) { const l = this.crowd[Math.floor(Math.random() * this.crowd.length)], q = Math.floor(Math.random() * l.count), a = l.userData.rn[q * 3 + 2] > .5; l.getMatrixAt(q, o.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); if (o.position.y > 8 || Math.hypot(o.position.x, o.position.z) < 5) continue; o.position.y += 1.25; o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); id[i++] = a ? 7 : Math.floor(Math.random() * 7); } g.setAttribute('iId', new THREE.InstancedBufferAttribute(id, 1)); m.frustumCulled = false; this.group.add(m); this.signs = m;
    } this.signs.material.map = this.signT; this.signs.material.needsUpdate = true;
  }
  paintCrowd(home, away) { this.paintSigns(home, away); const c = new THREE.Color(), pal = ['#e8e8ea', '#22262e', '#5a6472', '#8a5a3a', '#2d4a72']; for (const m of this.crowd) { for (let i = 0; i < m.count; i++) { const r = Math.random(), T = m.userData.rn[i * 3 + 2] > .5 ? away : home; c.set(r < .54 ? T.c1 : r < .72 ? T.c2 : pal[Math.floor(Math.random() * 5)]); m.setColorAt(i, c); } m.instanceColor.needsUpdate = true; } }

  buildRoof() {
    const from = this.group.children.length; this.add(new THREE.BoxGeometry(120, .5, 150), new THREE.MeshBasicMaterial({ color: '#04060a' }), 0, 31, 0, { reflect: false }); const steel = std({ color: '#2a313c', roughness: .6, metalness: .6 }), lampM = this.lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f3f8ff').multiplyScalar(4.5) });
    for (const x of [-9, 0, 9]) { for (const o of [-.5, .5]) this.add(new THREE.BoxGeometry(.12, .12, 62), steel, x + o, 24.2, 0); for (let i = -3; i <= 3; i++) if (x || Math.abs(i) > 1) { this.add(new THREE.BoxGeometry(2.3, .16, 4.4), steel, x, 23.6, i * 8.4); const p = this.add(new THREE.PlaneGeometry(2, 4), lampM, x, 23.5, i * 8.4); p.rotation.x = Math.PI / 2; } }
    for (let z = -30; z <= 30; z += 10) this.add(new THREE.BoxGeometry(44, .16, .16), steel, 0, 24.5, z);
    this.roofParts = this.group.children.slice(from);
    // Centre-hung scoreboard
    const [c] = this.jumbo = mk(1024, 576); this.jTex = canvasTex(c); const scr = new THREE.MeshBasicMaterial({ map: this.jTex, toneMapped: false }), feedM = this.feedMat = scr.clone(), g = this.jumboG = new THREE.Group(); g.position.y = 17.2; const box = new THREE.Mesh(new THREE.BoxGeometry(6.6, 4.4, 6.6), std({ color: '#0c1017', roughness: .4, metalness: .5 })); g.add(box);
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.5), i % 2 ? feedM : scr); s.position.set(Math.sin(i * Math.PI / 2) * 3.32, .2, Math.cos(i * Math.PI / 2) * 3.32); s.rotation.y = i * Math.PI / 2; g.add(s); } const ring = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, .7, 48, 1, true), new THREE.MeshBasicMaterial({ map: this.ribTex, side: THREE.FrontSide, toneMapped: false })); ring.position.y = -2.7; g.add(ring); for (const s of [-2, 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.08, 6, .08), steel); b.position.set(s, 5, 0); g.add(b); } g.traverse((m) => m.layers.enable(1)); this.group.add(g);
    this.banners = [-1, 1].map((s) => { const m = this.add(new THREE.PlaneGeometry(5, 7.5), std({ side: THREE.DoubleSide, roughness: .9, envMapIntensity: .3 }), s * 5, 19, -34, { reflect: false }); return m; });
  }
  paintBanners(home, away) { [home, away].forEach((t, i) => { const [c, x] = mk(400, 600); x.fillStyle = t.c1; x.fillRect(0, 0, 400, 600); x.fillStyle = t.c2; x.fillRect(0, 0, 400, 26); x.fillRect(0, 500, 400, 14); x.drawImage(crestCanvas(t, 380), 10, 70); x.fillStyle = '#fff'; x.font = '900 46px "Arial Narrow",Arial'; x.textAlign = 'center'; x.fillText(t.nick.toUpperCase(), 200, 565, 370); const m = this.banners[i].material; m.map?.dispose(); m.map = canvasTex(c); m.needsUpdate = true; }); this.ribText = ''; }
  screens(d) { // jumbotron + ribbon boards
    const key = JSON.stringify(d); if (key === this.jKey) return; this.jKey = key; const [c, x] = this.jumbo, H = this.home, A2 = this.away; x.fillStyle = '#05080e'; x.fillRect(0, 0, 1024, 576); x.textAlign = 'center'; x.textBaseline = 'middle';
    if (d.big) { x.fillStyle = d.color; x.fillRect(0, 0, 1024, 576); x.fillStyle = '#fff'; x.font = 'italic 900 230px "Arial Black",Impact,Arial'; x.fillText(d.big, 512, 250, 960); x.font = '900 70px Arial'; x.fillText(d.sub || '', 512, 460, 960); } else {
      [[H, 0, d.score[0]], [A2, 1, d.score[1]]].forEach(([t, i, s]) => { x.fillStyle = t.c1; x.fillRect(i * 640, 0, 384, 576); x.fillStyle = t.c2; x.fillRect(i * 640, 556, 384, 20); x.fillStyle = '#fff'; x.font = '900 100px "Arial Narrow",Arial'; x.fillText(t.abbr, 192 + i * 640, 100); x.font = '900 330px "Arial Black",Impact,Arial'; x.fillText(s, 192 + i * 640, 345, 360); }); x.font = '900 82px "Arial Narrow",Arial'; x.fillText(d.clock, 512, 240, 240); x.fillStyle = '#ffd24a'; x.font = '900 56px Arial'; x.fillText(d.per, 512, 350, 240);
    } this.jTex.needsUpdate = true; const rt = d.ribbon ? d.ribbon : d.big ? `${d.big}   ` : `${H.city} ${H.nick}  •  50 STATES HOCKEY  •  `; if (rt !== this.ribText) { this.ribText = rt; const [rc, r] = this.ribCv; r.fillStyle = d.big ? d.color : '#070b14'; r.fillRect(0, 0, 2048, 64); r.fillStyle = '#fff'; r.font = 'italic 900 44px Arial'; r.textBaseline = 'middle'; const u = rt.trim().toUpperCase(), n = Math.max(1, Math.floor(2048 / (r.measureText(u).width + 50))); for (let q = 0; q < n; q++) r.fillText(u, q * 2048 / n + 20, 34, 2048 / n - 30); this.ribTex.needsUpdate = true; }
  }
  update(dt, excite, away = 0, cam = null) {
    this.time.value += dt; this.lightStep(dt); this.gateStep(dt); this.excite.value += (excite - this.excite.value) * (1 - Math.exp(-dt * 3)); this.exciteA.value += (away - this.exciteA.value) * (1 - Math.exp(-dt * 3)); if (this.waveT >= 0 && (this.waveT += dt) > 13) this.waveT = -1; this.wave.value = this.waveT < 0 ? -9 : this.waveT * .97 - Math.PI; this.dim.value = this.moodV; if (cam) this.venue.update(dt, cam, this.home); this.ribTex.offset.x += dt * .03;
    for (const l of this.lamps) { if (l.on > 0) l.on = Math.max(0, l.on - dt * .28); const b = l.on > 0 ? .5 + .5 * Math.sin(this.time.value * 13) : 0; l.mat.emissiveIntensity = .15 + b * 9; l.light.intensity = b * 90; for (let i = 0; i < 3; i++) { l.v += (-l.a * 260 - l.v * 7) * dt / 3; l.a += l.v * dt / 3; } l.uH.value.z = Math.max(-.12, Math.min(.55, l.a)); l.uH.value.w = l.a * .22; }
    const q = this.sh; if (q) { q.t += dt; const a = q.k * Math.sin(q.t * 48) * Math.exp(-q.t * 5.5); SHAKE.value.set(q.x, q.z, q.nx * a, q.nz * a); if (q.t > 1.2) { this.sh = null; SHAKE.value.set(0, 0, 0, 0); } }
  }
}
