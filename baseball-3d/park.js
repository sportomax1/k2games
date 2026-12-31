// The ballpark: field, walls, stands, crowd, lights, video board and what lies beyond the outfield.
import * as T from 'three';
import { fenceAt, wallAt, foulGap, BAGS, RUBBER } from './sim.js';
import { hex } from './uniform.js';
import { rng } from './teams.js';
import { merge, part, boxg, cyl, ball, vmat } from './geo.js';
const PI = Math.PI, S2 = Math.SQRT2;
export const MOUND = 0.25;
export const LIGHTS = {
  day: { dir: [-0.55, 1, 0.45], sun: 0xfff3dc, sunK: 4.1, sky: 0xa9cdf5, ground: 0x7a8a58, hemiK: 1.15, fill: 0xbfd6ff, fillK: 0.35, ex: 0.82, envK: 0.5, fog: 0xb9d2e8, top: 0x2f6fc4, hor: 0xbfdcf2, glow: 0xfff6dc, cloud: 0.62, star: 0, lamp: 0.6, win: 0.02 },
  dusk: { dir: [-0.8, 0.62, -0.5], sun: 0xffc58a, sunK: 3.0, sky: 0x9a9fd6, ground: 0x6f6a58, hemiK: 1.15, fill: 0xdfe6ff, fillK: 1.0, ex: 0.92, envK: 0.5, fog: 0xc79a8c, top: 0x2b3f7e, hor: 0xf4a574, glow: 0xffb469, cloud: 0.7, star: 0.15, lamp: 5, win: 0.7 },
  night: { dir: [-0.45, 1, 0.5], sun: 0xf3f6ff, sunK: 3.3, sky: 0xaebfe4, ground: 0x5c6a4c, hemiK: 0.85, fill: 0xeef3ff, fillK: 1.5, ex: 0.92, envK: 0.35, fog: 0x0d1524, top: 0x050a18, hor: 0x1b2844, glow: 0x8fa4d8, cloud: 0.25, star: 1, lamp: 9, win: 1.3 },
};
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, rep) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
let noiseT; const noise = () => (noiseT ??= (() => { const N = 256, r = rng(5), d = new Uint8Array(N * N * 4), G = [8, 16, 32, 64, 128].map(n => ({ n, v: Array.from({ length: n * n }, r) })); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, w = 0.5; const q = [0, 0]; G.forEach(({ n, v }, k) => { const X = x / N * n, Y = y / N * n, i = X | 0, j = Y | 0, f = X - i, g = Y - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), at = (p, o) => v[(p % n) + (o % n) * n]; const h = (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t; a += h * w; if (k < 2) q[0] += h * 0.5; else q[1] += h * 0.33; w *= 0.55; }); const o = (y * N + x) * 4; d[o] = a * 220; d[o + 1] = q[0] * 255; d[o + 2] = q[1] * 255; d[o + 3] = r() * 255; } const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; })());

function fieldMaterial(p) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, envMapIntensity: 0.35 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uN: { value: noise() }, uF: { value: p.d }, uC: { value: new T.Color(p.main) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW;uniform sampler2D uN;uniform float uF[5];uniform vec3 uC;float gDirt;
      float bx(vec2 p,vec2 h){vec2 d=abs(p)-h;return max(d.x,d.y);}
      float E(float d){float w=max(fwidth(d),.004);return 1.-smoothstep(-w,w,d);}
      float edge(vec2 q){float r=length(q),a=atan(q.x,-q.y);float t=abs(a)/.7853982;float ln=q.x<0.?uF[0]:uF[4],gp=q.x<0.?uF[1]:uF[3];if(t<=1.)return (t>.5?mix(gp,ln,(t-.5)*2.):mix(uF[2],gp,pow(t*2.,1.4)))-r;
        float s=abs(q.x),al=(s-q.y)/1.41421,of=(s+q.y)/1.41421;if(al<0.)return 17.5-r;return min((al<30.?17.-al*.05:max(2.5,15.5-(al-30.)*.19))-of,ln-al);}`)
      .replace('#include <map_fragment>', `
      vec2 q=vW.xz;float a=(q.x-q.y)/1.41421,b=(-q.x-q.y)/1.41421,r=length(q),B=27.43;
      vec4 n1=texture2D(uN,q*.021),n2=texture2D(uN,q*.13),n3=texture2D(uN,q*.9);
      float wob=(n2.r-.45)*.35;
      float mo=length(q-vec2(0.,-18.44));
      // infield grass: the square inside the base paths, less the cut-outs round the bags, plate and mound
      float g=max(max(1.05-a,a-(B-1.05)),max(1.05-b,b-(B-1.05)));
      g=max(g,3.96-length(vec2(a-B,b)));g=max(g,3.96-length(vec2(a,b-B)));g=max(g,3.96-length(vec2(a-B,b-B)));g=max(g,3.96-r);g=max(g,2.74-mo);
      float skin=max(mo-28.96,max(-1.0-a,-1.0-b));skin=min(skin,r-3.96);
      float ed=edge(q);float track=ed-4.4;
      float dirt=max(skin,-g);dirt=min(dirt,mo-2.74);
      float kD=E(dirt+wob*.35),kT=E(track+wob);
      // grass: mowed bands that catch the light one way, then the other
      vec2 k=vec2(a,b)/5.6;float fw=.5*max(fwidth(k.x),fwidth(k.y))+.02;
      float s1=smoothstep(-fw,fw,sin(k.x*3.14159)*.32),s2=smoothstep(-fw,fw,sin(k.y*3.14159)*.32);float band=mix(s1,s2,.5);
      if(g<0.){float ks=sin((a+b)*3.14159/4.2);band=smoothstep(-.15,.15,ks);}
      vec3 V=normalize(cameraPosition-vW);
      vec3 gr=mix(vec3(.05,.108,.024),vec3(.092,.168,.044),band);gr*=.78+.44*n1.g;gr*=.72+.56*n3.r;gr=mix(gr,gr*vec3(1.22,1.06,.72),smoothstep(.5,.75,n2.g)*.35);
      vec3 dr=mix(vec3(.30,.142,.07),vec3(.40,.205,.108),n2.r);dr*=.82+.36*n3.r;dr*=.92+.16*n1.g;
      vec3 tr=mix(vec3(.27,.145,.082),vec3(.34,.19,.115),n2.r)*(.85+.3*n3.r);
      vec3 col=mix(gr,tr,kT);col=mix(col,dr,kD);gDirt=max(kD,kT);
      // chalk
      float L=1.;float in1=max(-a,a-150.);
      float ln=min(max(abs(b)-.05,max(1.35-a,-ed)),max(abs(a)-.05,max(1.35-b,-ed)));ln=max(ln,-ed);
      vec2 bb=vec2(abs(q.x)-1.03,q.y+.05);float box=abs(bx(bb,vec2(.61,.91)))-.045;ln=min(ln,box);
      ln=min(ln,max(abs(bx(vec2(q.x,q.y-1.9),vec2(.55,1.05)))-.045,.95-q.y));
      ln=min(ln,max(abs(b+.91)-.04,max(B*.5-a,a-B)));
      float chalk=E(ln)*(.62+.5*n3.r)*step(-.2,ed);col=mix(col,vec3(.86,.86,.82),clamp(chalk,0.,1.));
      // on-deck circles
      float od=length(vec2(abs(q.x)-11.5,q.y-3.6));col=mix(col,uC*.6+.02,E(od-.85));col=mix(col,vec3(.8),E(abs(od-.85)-.05));
      diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.86,1.,gDirt);')
      .replace('#include <normal_fragment_maps>', `vec2 nq=vW.xz*(gDirt>.5?1.6:2.4);float h0=texture2D(uN,nq).r,hx=texture2D(uN,nq+vec2(.006,0.)).r,hy=texture2D(uN,nq+vec2(0.,.006)).r;float fd=1.-smoothstep(20.,70.,length(vViewPosition));
        vec3 wn=normalize(vec3((h0-hx)*2.2*fd,1.,(h0-hy)*2.2*fd));normal=normalize(mix(normal,normalize((viewMatrix*vec4(wn,0.)).xyz),.75));`);
  };
  m.customProgramCacheKey = () => 'field1'; return m;
}

// The outline of the playing field, counterclockwise from the right field pole. t: kind of wall.
function outline(p) {
  const L = []; for (let i = 0; i <= 64; i++) { const a = PI / 4 - (i / 64) * (PI / 2), d = fenceAt(p, a); L.push({ h: wallAt(p, a), x: Math.sin(a) * d, z: -Math.cos(a) * d, k: 'of', a }); }
  const foul = (s, al) => { const o = foulGap(al); return { x: s * (al + o) / S2, z: (-al + o) / S2, k: 'fl', al, s }; };
  const D = l => { const o = []; for (let al = l; al > 0; al -= 3) o.push(al); o.push(0); return o; }; for (const al of D(p.d[0])) L.push(foul(-1, al));
  for (let i = 1; i < 16; i++) { const a = -PI * 0.25 + PI + (i / 16) * -0; const t = i / 16, th = -PI * 3 / 4 + 0 - t * PI / 2; L.push({ x: Math.sin(th) * -17.2 * -1, z: -Math.cos(th) * 17.2, k: 'bs' }); void a; }
  for (const al of D(p.d[4]).reverse()) L.push(foul(1, al));
  let u = 0; L.forEach((q, i) => { const n = L[(i + 1) % L.length], o = L[(i - 1 + L.length) % L.length], tx = n.x - o.x, tz = n.z - o.z, l = Math.hypot(tx, tz) || 1; q.nx = tz / l; q.nz = -tx / l; if (q.nx * q.x + q.nz * (q.z + 45) < 0) { q.nx *= -1; q.nz *= -1; } q.u = u; u += Math.hypot(n.x - q.x, n.z - q.z); });
  for (let k = 0; k < 3; k++) { const N = L.map((q, i) => { const a = L[(i + 1) % L.length], b = L[(i - 1 + L.length) % L.length]; return [q.nx * 2 + a.nx + b.nx, q.nz * 2 + a.nz + b.nz]; }); L.forEach((q, i) => { const l = Math.hypot(...N[i]); q.nx = N[i][0] / l; q.nz = N[i][1] / l; }); }
  return L;
}
const strip = (L, prof, uvK = 1, test = () => true) => { // sweeps a profile [[offset, height], ...] along the outline
  const P = [], U = [], I = []; const n = L.length; let v = 0;
  for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n]; if (!test(a) || !test(b)) continue; const du = Math.hypot(b.x - a.x, b.z - a.z); for (let k = 0; k < prof.length - 1; k++) { const [o0, y0] = prof[k], [o1, y1] = prof[k + 1], f = (q, y) => (typeof y === 'function' ? y(q) : y); P.push(a.x + a.nx * o0, f(a, y0), a.z + a.nz * o0, b.x + b.nx * o0, f(b, y0), b.z + b.nz * o0, b.x + b.nx * o1, f(b, y1), b.z + b.nz * o1, a.x + a.nx * o1, f(a, y1), a.z + a.nz * o1); U.push(a.u * uvK, 0, (a.u + du) * uvK, 0, (a.u + du) * uvK, 1, a.u * uvK, 1); I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
};
export const SPONSORS = [['SLIDE & CO.', 0x17324d, 0xf2c14e], ['BIG TOP COLA', 0xb3202c, 0xffffff], ['NORTHWIND TIRE', 0x1d1f24, 0xff8b2b], ['HOT CORNER GRILL', 0x6b1f14, 0xffd9a0], ['LUCKY SEVEN BANK', 0x0d4b3a, 0xe8e4cf], ['OAK & ASH BATS', 0x3a2415, 0xe9c58c], ['PENNANT PAINT', 0xf2f2ee, 0x1c4fa0], ['SKYLARK AIR', 0x2b7fc4, 0xffffff], ['GREEN MILE SEED', 0x2f5d1e, 0xf6f0c8], ['CLUTCH AUTO', 0x101114, 0xe33d3d]];

function crowdGeo() {
  const g = merge([part(new T.CylinderGeometry(0.17, 0.2, 0.52, 6, 1), 0xffffff, [0, 0.3, 0], [0, 0, 0], [1.15, 1, 0.72]), part(boxg(0.36, 0.14, 0.42), 0x000000, [0, 0.05, 0.2]), part(new T.IcosahedronGeometry(0.115, 1), 0x00ff00, [0, 0.72, 0.02], [0, 0, 0], [0.9, 1.15, 1]), part(new T.SphereGeometry(0.128, 7, 4, 0, PI * 2, 0, PI * 0.52), 0xff0000, [0, 0.745, 0.0], [0, 0, 0], [0.95, 1, 1.05]), part(boxg(0.09, 0.42, 0.1), 0x0000ff, [0.25, 0.28, 0.07], [-0.5, 0, 0.12]), part(boxg(0.09, 0.42, 0.1), 0x0000ff, [-0.25, 0.28, 0.07], [-0.5, 0, -0.12])]);
  return g;
}
export class Crowd {
  constructor() {
    this.u = { uT: { value: 0 }, uE: { value: 0 }, uW: { value: -9 } }; this.g = crowdGeo(); const u = this.u, m = (this.m = new T.MeshLambertMaterial({ vertexColors: true }));
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP;uniform float uT,uE,uW;varying vec3 vK;varying vec4 vP;').replace('#include <begin_vertex>', `vec3 transformed=position;vK=color;vP=aP;float hot=smoothstep(aP.x-.12,aP.x+.12,uE);float jp=abs(sin(uT*(5.+aP.y*2.5)+aP.y*30.))*hot;float wv=exp(-pow((aP.w-uW)*7.,2.));hot=max(hot,wv);
        if(color.b>.9&&color.r<.1&&color.g<.1){float up=hot;transformed.y=mix(position.y,.62+(.5-position.y)*.95+.1*sin(uT*9.+aP.y*20.),up);transformed.z=mix(position.z,.02,up);}
        transformed.y+=(jp*.16+wv*.4)+step(.999,hot)*.12;transformed.x+=sin(uT*.7+aP.y*40.)*.02;`).replace('#include <color_vertex>', 'vColor=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\nvColor=instanceColor;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;varying vec4 vP;').replace('#include <color_fragment>', `vec3 sk=vP.z<.35?vec3(.62,.38,.26):vP.z<.62?vec3(.42,.235,.14):vP.z<.82?vec3(.22,.115,.066):vec3(.72,.47,.34);vec3 hr=fract(vP.z*37.)<.45?vColor*.75:vec3(.06,.04,.03)*(1.+fract(vP.z*91.)*2.);
        vec3 c=vColor;if(vK.g>.5&&vK.r<.5)c=sk;else if(vK.r>.5&&vK.g<.5)c=hr;else if(vK.b>.5&&vK.g<.5)c=mix(vColor,sk,step(.5,fract(vP.z*13.)));else if(vK.r<.1)c=vec3(.05,.06,.1)*(1.+2.*fract(vP.z*53.));diffuseColor.rgb*=c;`); };
    m.customProgramCacheKey = () => 'crowd1'; this.group = new T.Group();
  }
  fill(list, colors, r) { // list: [x, y, z, yaw, wave]
    const n = list.length; if (!n) return; const g = this.g.clone(), im = new T.InstancedMesh(g, this.m, n), P = new Float32Array(n * 4), o = new T.Object3D(), c = new T.Color(); list.forEach(([x, y, z, yaw, w], i) => { const s = 0.92 + r() * 0.2; o.position.set(x, y, z); o.rotation.y = yaw + (r() - 0.5) * 0.35; o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); c.set(colors[(r() * colors.length) | 0]); c.multiplyScalar(0.55 + r() * 0.4); im.setColorAt(i, c); P.set([0.08 + r() * 0.95, r(), r(), w], i * 4); });
    g.setAttribute('aP', new T.InstancedBufferAttribute(P, 4)); im.computeBoundingSphere(); this.group.add(im);
  }
}

export class Park {
  constructor(team, visitor, tod, q, sky) {
    const p = (this.p = { ...team.park, main: team.main }), g = (this.group = new T.Group()), Lx = LIGHTS[tod], r = rng(77), C = new T.Color(); this.L = Lx; this.q = q; this.t = 0; this.sky = sky;
    const mat = (o) => new T.MeshStandardMaterial({ roughness: 0.85, ...o }), add = (geo, m, sh = 0) => { const o = new T.Mesh(geo, m); o.receiveShadow = true; o.castShadow = !!sh; g.add(o); return o; };
    // field and mound
    const fm = fieldMaterial(p), fg = new T.PlaneGeometry(330, 330, 1, 1); fg.rotateX(-PI / 2); fg.translate(0, 0, -50); add(fg, fm);
    const mg = new T.CircleGeometry(2.9, 56, 0, PI * 2); { const R = new T.RingGeometry(0.001, 2.9, 48, 12); R.rotateX(-PI / 2); const A = R.attributes.position; for (let i = 0; i < A.count; i++) { const d = Math.hypot(A.getX(i), A.getZ(i)); A.setY(i, 0.006 + MOUND * (1 - T.MathUtils.smoothstep(d, 0.75, 2.85))); } R.computeVertexNormals(); R.translate(0, 0, RUBBER); add(R, fm); } mg.dispose();
    const white = mat({ color: 0xf4f3ee, roughness: 0.6 }); for (let b = 1; b < 4; b++) { const o = add(new T.BoxGeometry(0.44, 0.08, 0.44), white, 1), s = b === 1 ? [-0.22, 0] : b === 3 ? [0.22, 0] : [0, 0]; o.position.set(BAGS[b][0] + s[0], 0.04, BAGS[b][1] + s[1]); o.rotation.y = PI / 4; }
    { const h = new T.Shape(); h.moveTo(-0.216, 0.0); h.lineTo(-0.216, 0.216); h.lineTo(0.216, 0.216); h.lineTo(0.216, 0); h.lineTo(0, -0.216); const o = new T.ShapeGeometry(h); o.rotateX(-PI / 2); add(o, white).position.set(0, 0.018, -0.216); const pr = add(new T.BoxGeometry(0.61, 0.05, 0.15), white); pr.position.set(0, MOUND + 0.01, RUBBER); }
    const L = (this.L0 = outline(p)), isOF = q => q.k === 'of', notOF = q => q.k !== 'of', cen = q => isOF(q) && Math.abs(q.a) < 0.15;
    // outfield wall with signs
    const ads = tex(canvas(2048, 128, (x, w, h) => { x.fillStyle = hex(new T.Color(p.main).multiplyScalar(0.45).getHex()); x.fillRect(0, 0, w, h); SPONSORS.forEach(([s, a, b], i) => { const X = i * w / 10; x.fillStyle = hex(a); x.fillRect(X + 3, 6, w / 10 - 6, h - 12); x.fillStyle = hex(b); x.font = '800 58px "Barlow Condensed",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const m = x.measureText(s).width; x.save(); x.translate(X + w / 20, h / 2 + 3); if (m > 172) x.scale(172 / m, 1); x.fillText(s, 0, 0); x.restore(); }); }), true);
    ads.repeat.set(1, 1); const wallM = mat({ map: ads, side: T.DoubleSide, roughness: 0.7 }); add(strip(L, [[0, 0], [0, q => q.h]], -1 / 96, isOF), wallM);
    add(strip(L, [[-0.05, q => q.h], [-0.05, q => q.h + 0.09], [0.5, q => q.h + 0.09]], 1, isOF), mat({ color: 0xf2c521, roughness: 0.5, side: T.DoubleSide }));
    // side walls and backstop
    const pad = tex(canvas(512, 64, (x, w, h) => { x.fillStyle = hex(C.set(p.main).multiplyScalar(0.8).getHex()); x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < w; i += 64) x.fillRect(i, 0, 3, h); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 0, w, 6); }), true);
    add(strip(L, [[0, 0], [0, 1.15], [0.3, 1.15]], 1 / 16, notOF), mat({ map: pad, side: T.DoubleSide }));
    const bk = L.filter(q => q.k === 'bs'), rib = tex(canvas(1024, 64, (x, w, h) => { x.fillStyle = '#0c1118'; x.fillRect(0, 0, w, h); x.font = '800 44px "Barlow Condensed",Impact,sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center'; [team.city.toUpperCase() + ' ' + team.name.toUpperCase(), SPONSORS[7][0], team.park.name.toUpperCase(), SPONSORS[1][0]].forEach((s, i) => { x.fillStyle = ['#ffffff', '#6fc3ff', hex(new T.Color(team.alt).getHex()), '#ffd257'][i]; x.fillText(s, w / 8 + i * w / 4, h / 2 + 2, 240); }); }), true); void bk;
    this.ribM = new T.MeshBasicMaterial({ map: rib, side: T.DoubleSide, color: new T.Color(tod === 'day' ? 0xcccccc : 0xffffff).multiplyScalar(tod === 'day' ? 0.9 : 1.25) });
    // stands
    const concrete = mat({ color: 0x8d9298, side: T.DoubleSide }), dark = mat({ color: 0x2a2f36, side: T.DoubleSide }), seatC = C.set(p.main).lerp(new T.Color(0x3a4350), 0.35).getHex();
    const seat = tex(canvas(256, 64, (x, w, h) => { x.fillStyle = '#7e838a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { x.fillStyle = hex(seatC); x.fillRect(i * 32 + 3, 8, 26, 50); x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(i * 32 + 3, 8, 26, 6); } }), true), seatM = mat({ map: seat, side: T.DoubleSide, roughness: 0.6 });
    const crowd = (this.crowd = new Crowd()); g.add(crowd.group); const N = L.length, cap = { high: 0.86, med: 0.6, low: 0.32 }[q], home = [team.main, team.main, team.alt, 0xf2f2ee, 0xf2f2ee, 0x9aa3ad, 0x23262c, 0x7f2b2b, 0x2f5b8c, visitor.main, 0xc9b28a], total = L[N - 1].u;
    const tier = ({ o0, y0, rows, dep, rise, test, fill = 1, chunk = 9 }) => {
      const prof = [[o0, y0 - 1.0], [o0, y0]], ris = []; for (let k = 0; k < rows; k++) { prof.push([o0 + (k + 1) * dep, y0 + k * rise]); if (k < rows - 1) prof.push([o0 + (k + 1) * dep, y0 + (k + 1) * rise]); ris.push(k); }
      add(strip(L, prof, 1, test), concrete); const sp = []; for (const k of ris) sp.push(strip(L, [[o0 + k * dep + 0.5, y0 + k * rise + 0.02], [o0 + k * dep + 0.62, y0 + k * rise + 0.82]], 1 / 4.4, test)); const all = join(sp); add(all, seatM);
      for (let c = 0; c < N; c += chunk) { const list = []; for (let i = c; i < Math.min(N, c + chunk); i++) { const a = L[i], b = L[(i + 1) % N]; if (!test(a) || !test(b)) continue; for (let k = 0; k < rows; k++) { const o = o0 + k * dep + 0.42, ax = a.x + a.nx * o, az = a.z + a.nz * o, bx = b.x + b.nx * o, bz = b.z + b.nz * o, d = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(d / 0.56)); for (let j = 0; j < m; j++) { const uu = a.u + (j / m) * d; if (uu % 14 < 1.1 || r() > cap * fill) continue; const f = (j + 0.5) / m, x = ax + (bx - ax) * f, z = az + (bz - az) * f; list.push([x, y0 + k * rise + 0.42, z, Math.atan2(-a.nx, -a.nz), a.u / total]); } } } crowd.fill(list, home, r); }
      return [o0 + rows * dep, y0 + rows * rise];
    };
    const [lo, ly] = tier({ o0: 0.5, y0: 1.05, rows: 22, dep: 0.86, rise: 0.4, test: notOF });
    add(strip(L, [[lo, ly - 0.6], [lo, ly + 3.4], [lo - 3, ly + 3.4], [lo - 3, ly + 4.5]], 1, notOF), dark); add(strip(L, [[lo - 3.02, ly + 3.3], [lo - 3.02, ly + 4.4]], -1 / 60, notOF), this.ribM);
    const [uo, uy] = tier({ o0: lo - 2.6, y0: ly + 5, rows: 17, dep: 0.82, rise: 0.6, test: notOF, fill: 0.9 });
    add(strip(L, [[uo, uy - 0.6], [uo, uy + 5.2], [uo - 9, uy + 6.4], [uo - 9, uy + 6.0], [uo, uy + 4.7]], 1, notOF), mat({ color: tod === 'day' ? 0xd7dbe0 : 0x7c848f, side: T.DoubleSide, roughness: 0.6 }), 0); add(strip(L, [[uo + 0.2, 0], [uo + 0.2, uy + 5]], 1, notOF), dark);
    tier({ o0: 1.6, y0: Math.max(3, p.w[1] + 0.6), rows: 15, dep: 0.86, rise: 0.46, test: q => isOF(q) && !cen(q), fill: 0.95 });
    add(strip(L, [[1.5, 0], [1.5, q => Math.max(p.w[1] + 0.8, q.h)]], 1, isOF), dark); add(strip(L, [[1.8, 0], [1.8, 10.5], [15, 10.5]], 1, cen), mat({ color: 0x0c2417, side: T.DoubleSide, roughness: 1 }));
    add(strip(L, [[14.6, 0], [14.6, p.w[1] + 9.4]], 1, q => isOF(q) && !cen(q)), dark);
    // backstop netting
    const netT = tex(canvas(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.strokeStyle = 'rgba(20,20,22,.8)'; x.lineWidth = 3; x.strokeRect(0, 0, 64, 64); }), true); netT.repeat.set(5, 70);
    const net = add(strip(L, [[0.2, 1.1], [0.35, 9]], 1, q => q.k === 'bs' || (q.k === 'fl' && q.al < 22)), new T.MeshBasicMaterial({ map: netT, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false, fog: false })); net.receiveShadow = false; this.net = net;
    // foul poles
    const yel = mat({ color: 0xf5c91d, emissive: 0x6b5200, emissiveIntensity: 0.4 }); for (const s of [-1, 1]) { const o = add(cyl(0.12, 0.12, 19, 10), yel, 1); const ln = p.d[s < 0 ? 0 : 4]; o.position.set(s * ln / S2, 9.5, -ln / S2); const w = add(new T.PlaneGeometry(1.3, 14), new T.MeshBasicMaterial({ color: 0xf5c91d, transparent: true, opacity: 0.4, side: T.DoubleSide })); w.position.set(s * (ln / S2 - 0.5), 11.5, -ln / S2 - 0.5); w.rotation.y = s * PI / 4; }
    // dugouts with the clubs in them
    for (const s of [-1, 1]) { const al = 25, o = foulGap(al) - 1.9, cx = s * (al + o) / S2, cz = (-al + o) / S2, t = s < 0 ? visitor : team, d = new T.Group(); d.position.set(cx, 0, cz); d.rotation.y = s * -PI / 4 + (s < 0 ? 0 : 0) ; d.rotation.y = Math.atan2(-s, -1) ; const roof = new T.Mesh(boxg(17, 0.22, 3.0), mat({ color: t.main })); roof.position.set(0, 2.25, -1.0); const back = new T.Mesh(boxg(17, 2.3, 0.2), mat({ color: 0x20242a })); back.position.set(0, 1.1, -2.3); const rail = new T.Mesh(boxg(17, 0.06, 0.06), mat({ color: 0xb9bec4, metalness: 0.7, roughness: 0.35 })); rail.position.set(0, 1.0, 0.55); const nm = new T.Mesh(new T.PlaneGeometry(9, 0.62), new T.MeshStandardMaterial({ map: tex(canvas(768, 54, (x, w, h) => { x.fillStyle = hex(t.main); x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 46px "Barlow Condensed",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((t.city + ' ' + t.name).toUpperCase(), w / 2, h / 2 + 3); })), roughness: 0.7 })); nm.position.set(0, 2.62, 0.35); nm.rotation.x = -0.25; const sg = new T.Mesh(boxg(17, 0.7, 0.12), mat({ color: t.main })); sg.position.set(0, 2.6, 0.24); sg.rotation.x = -0.25; for (const m of [roof, back, sg]) m.castShadow = true; d.add(roof, back, rail, nm, sg); g.add(d); d.updateMatrixWorld(); const list = [], v = new T.Vector3(); for (let i = 0; i < 13; i++) { v.set(-7.4 + i * 1.2 + r() * 0.4, i % 3 ? 0.3 : 0.72, i % 3 ? -1.4 : 0.05).applyMatrix4(d.matrixWorld); list.push([v.x, v.y, v.z, d.rotation.y, 0]); } crowd.fill(list, s < 0 ? [t.main] : [0xf4f3ee], r); }
    // light towers
    const lampM = new T.MeshBasicMaterial({ color: new T.Color(0xfff8ea).multiplyScalar(Lx.lamp) }), steel = mat({ color: 0x5d656e, metalness: 0.5, roughness: 0.5 }), lg = cyl(0.42, 0.42, 0.2, 10); lg.rotateX(PI / 2); const pts = [[8, 1], [24, 1], [40, 1], [56, 1]].map(([i]) => L[i]).concat(L.filter(q => q.k === 'fl' && (q.al % 45 < 3) && q.al > 8)); const lamps = new T.InstancedMesh(lg, lampM, pts.length * 40), o = new T.Object3D(), glow = []; let n = 0;
    for (const q of pts) { const of = isOF(q), off = of ? 17 : uo - 5, base = of ? 0 : uy + 5, top = of ? 37 : uy + 15, x = q.x + q.nx * off, z = q.z + q.nz * off, yaw = Math.atan2(-x, -(z + 30)); const m = add(cyl(0.35, 0.55, top - base, 8), steel); m.position.set(x, (top + base) / 2, z); const f = add(boxg(9, 5.2, 0.35), steel); f.position.set(x, top + 2, z); f.rotation.y = yaw; f.rotation.order = 'YXZ'; f.rotation.x = 0.22; f.updateMatrixWorld(); for (let i = 0; i < 40; i++) { o.position.set(-4 + (i % 8) * 1.14, -2 + ((i / 8) | 0) * 1, 0.25).applyMatrix4(f.matrixWorld); o.quaternion.copy(f.quaternion); o.updateMatrix(); lamps.setMatrixAt(n++, o.matrix); } glow.push([x - Math.sin(-yaw) * 0, top + 2, z]); }
    g.add(lamps); lamps.frustumCulled = false;
    if (tod !== 'day') { const gt = tex(canvas(128, 128, x => { const k = x.createRadialGradient(64, 64, 2, 64, 64, 64); k.addColorStop(0, 'rgba(255,250,235,.75)'); k.addColorStop(0.25, 'rgba(230,238,255,.22)'); k.addColorStop(1, 'rgba(200,215,255,0)'); x.fillStyle = k; x.fillRect(0, 0, 128, 128); })); for (const [x, y, z] of glow) { const s = new T.Sprite(new T.SpriteMaterial({ map: gt, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: tod === 'night' ? 0.85 : 0.45, fog: false })); s.position.set(x, y, z); s.scale.setScalar(34); g.add(s); } }
    // video board over center field
    this.bc = canvas(1024, 416, () => {}); this.bt = tex(this.bc); const bz = -(p.d[2] + 17), bd = add(boxg(42, 18.5, 1.6), dark); bd.position.set(0, 21.5, bz); const scr = add(new T.PlaneGeometry(40, 16.25), new T.MeshBasicMaterial({ map: this.bt, color: new T.Color(0xffffff).multiplyScalar(tod === 'day' ? 1.15 : 1.35) })); scr.position.set(0, 21.5, bz + 0.85); for (const s of [-15, 15]) { const c = add(boxg(1.6, 13, 1.4), steel); c.position.set(s, 6.4, bz); } const nameB = add(boxg(26, 2.6, 0.5), mat({ color: p.main })); nameB.position.set(0, 32.2, bz); const nt = add(new T.PlaneGeometry(25, 2.3), new T.MeshBasicMaterial({ map: tex(canvas(1024, 94, (x, w, h) => { x.fillStyle = hex(p.main); x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '800 84px "Barlow Condensed",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(p.name.toUpperCase(), w / 2, h / 2 + 5); })) })); nt.position.set(0, 32.2, bz + 0.3);
    this.beyond(p.set, tod, Lx, r); g.traverse(m => { if (m.isMesh && !m.isInstancedMesh) m.matrixAutoUpdate = true; });
  }
  beyond(set, tod, Lx, r) {
    const g = this.group, C = new T.Color(), o = new T.Object3D(), far = new T.Mesh(new T.CircleGeometry(860, 48).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: set === 'desert' ? 0xa5714a : set === 'city' ? 0x4a5150 : 0x44603a, roughness: 1 })); far.position.y = -0.6; g.add(far);
    const ridge = (rad, h, col, seed, snow, flat) => { const P = [], K = [], I = [], n = 220, q = rng(seed), ph = Array.from({ length: 7 }, () => q() * 6.28), c1 = new T.Color(col), c2 = new T.Color(Lx.fog); for (let i = 0; i <= n; i++) { const a = (i / n) * PI * 2; let y = 0; for (let k = 0; k < 7; k++) y += Math.sin(a * (3 + k * k * 1.7) + ph[k]) / (1 + k * 0.9); y = h * (0.55 + 0.22 * y); if (flat) y = h * (y > h * 0.55 ? 0.85 : 0.16) + Math.sin(a * 60) * 1.2; y = Math.max(6, y); for (const [f, t] of [[0, 0.75], [0.6, 0.4], [1, 0.3]]) { P.push(Math.sin(a) * rad * (1 + f * 0.1), y * f - 2, Math.cos(a) * rad * (1 + f * 0.1)); C.copy(c1).lerp(c2, t); if (snow && f === 1 && y > h * 0.62) C.lerp(new T.Color(0xffffff), 0.8); K.push(C.r, C.g, C.b); } if (i) { const v = i * 3; for (const k of [0, 1]) I.push(v - 3 + k, v + k, v + 1 + k, v - 3 + k, v + 1 + k, v - 2 + k); } } const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('color', new T.Float32BufferAttribute(K, 3)); G.setIndex(I); G.computeVertexNormals(); g.add(new T.Mesh(G, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }))); };
    const dim = tod === 'night' ? 0.16 : tod === 'dusk' ? 0.6 : 1, sh = c => C.set(c).multiplyScalar(dim).getHex();
    if (set === 'mountain') { ridge(700, 190, sh(0x6d7f95), 3, tod !== 'night'); ridge(480, 62, sh(0x35523a), 9); } else if (set === 'desert') { ridge(690, 95, sh(0xb0603a), 5, 0, 1); ridge(480, 38, sh(0xa5683f), 12); } else ridge(690, 48, sh(0x4c6b52), 7);
    const city = (n, r0, r1, hMax, arc) => { const wt = tex(canvas(128, 256, (x, w, h) => { x.fillStyle = tod === 'day' ? '#6f7c8a' : '#161b26'; x.fillRect(0, 0, w, h); const q = rng(4); for (let j = 4; j < h; j += 12) for (let i = 4; i < w; i += 12) { const on = q(); x.fillStyle = tod === 'day' ? (on < 0.5 ? '#9fb4c8' : '#4d5b6b') : on < 0.42 ? ['#ffd98f', '#ffeec4', '#bcd6ff'][(q() * 3) | 0] : '#0b0e15'; x.fillRect(i, j, 7, 8); } }), true), bg = boxg(1, 1, 1); bg.translate(0, 0.5, 0); const m = new T.MeshStandardMaterial({ map: wt, roughness: 0.6, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: Lx.win * 0.55 }), im = new T.InstancedMesh(bg, m, n); for (let i = 0; i < n; i++) { const a = (r() - 0.5) * arc, d = r0 + r() * (r1 - r0), h = (18 + Math.pow(r(), 2.2) * hMax) * (0.7 + 0.6 * Math.exp(-a * a * 2)); o.position.set(Math.sin(a) * d, -1, -Math.cos(a) * d); o.rotation.y = r() * 0.6 - a; o.scale.set(14 + r() * 20, h, 14 + r() * 18); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, C.setHSL(0.58 + r() * 0.08, 0.1, 0.55 + r() * 0.35)); } im.frustumCulled = false; g.add(im); };
    if (set === 'city') city(120, 250, 520, 150, 3.6); if (set === 'bay') city(46, 470, 620, 95, 2.4);
    if (set === 'bay') { const w = new T.Mesh(new T.PlaneGeometry(1500, 330).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: tod === 'night' ? 0x0d1a2a : 0x2c5f7d, roughness: 0.12, metalness: 0.5 })); w.position.set(0, -0.3, -325); g.add(w); const br = new T.MeshLambertMaterial({ color: sh(0xb44a34) }); for (const x of [-70, 120]) { const t = new T.Mesh(boxg(6, 88, 8), br); t.position.set(x, 44, -420); g.add(t); } const dk = new T.Mesh(boxg(560, 3, 9), br); dk.position.set(25, 27, -420); g.add(dk); const cb = []; for (let i = 0; i <= 60; i++) { const u = i / 60 * 560 - 255, k = ((u - 25) / 95), y = Math.abs(k) < 1 ? 30 + 58 * k * k : 30 + Math.max(0, 58 - (Math.abs(k) - 1) * 62); cb.push(new T.Vector3(u, y, -424)); } g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(cb), 90, 0.8, 5), br)); }
    if (set !== 'city' && set !== 'desert') { const n = 520, tg = merge(set === 'mountain' ? [part(new T.ConeGeometry(3.4, 9, 7), 0x23452a, [0, 7, 0]), part(new T.ConeGeometry(2.5, 7, 7), 0x2c5533, [0, 11, 0]), part(cyl(0.4, 0.5, 3, 5), 0x4a3524, [0, 1.5, 0])] : [part(new T.IcosahedronGeometry(4, 1), 0x3a6a2c, [0, 8, 0], [0, 0, 0], [1, 1.1, 1]), part(new T.IcosahedronGeometry(2.9, 1), 0x4a7d35, [2, 10.5, 1]), part(new T.IcosahedronGeometry(2.7, 1), 0x2f5925, [-2.3, 9.4, -1]), part(cyl(0.45, 0.6, 5, 6), 0x4a3524, [0, 2.5, 0])]), im = new T.InstancedMesh(tg, new T.MeshLambertMaterial({ vertexColors: true }), n); let k = 0; for (let i = 0; i < n; i++) { const a = (r() - 0.5) * (set === 'bay' ? 2.6 : 4.4), d = (set === 'bay' ? 150 : 158) + r() * r() * (set === 'bay' ? 9 : 190); o.position.set(Math.sin(a) * d, -0.5, -Math.cos(a) * d - 8); o.rotation.set(0, r() * 6, 0); o.scale.setScalar(0.9 + r() * 0.9); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); im.setColorAt(i, C.setScalar(0.65 + r() * 0.5)); } im.frustumCulled = false; g.add(im); }
    if (set === 'desert') { const tg = merge([part(new T.CapsuleGeometry(0.6, 6, 4, 8), 0x4f7a45, [0, 3.4, 0]), part(new T.CapsuleGeometry(0.4, 2, 4, 8), 0x4f7a45, [1.5, 4.6, 0]), part(new T.CapsuleGeometry(0.4, 1.6, 4, 8), 0x4f7a45, [-1.4, 3.8, 0])]), im = new T.InstancedMesh(tg, new T.MeshLambertMaterial({ vertexColors: true }), 150); for (let i = 0; i < 150; i++) { const a = (r() - 0.5) * 4, d = 160 + r() * 200; o.position.set(Math.sin(a) * d, -0.6, -Math.cos(a) * d); o.scale.setScalar(0.8 + r()); o.rotation.set(0, r() * 6, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.frustumCulled = false; g.add(im); }
  }
  board(f) { f(this.bc.getContext('2d'), 1024, 416); this.bt.needsUpdate = true; }
  update(dt, ex) { this.t += dt; const u = this.crowd.u; u.uT.value = this.t; u.uE.value += (ex - u.uE.value) * Math.min(1, dt * 2.4); this.ribM.map.offset.x += dt * 0.012; }
  dispose() { this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); const m = o.material; if (m) for (const k of [].concat(m)) { if (k.map && k.map !== noiseT) k.map.dispose(); k.dispose(); } }); this.group.removeFromParent(); }
}
function join(gs) { let n = 0, m = 0; for (const g of gs) { n += g.attributes.position.count; m += g.index.count; } const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(m); let v = 0, i = 0; for (const g of gs) { P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); U.set(g.attributes.uv.array, v * 2); for (const x of g.index.array) I[i++] = x + v; v += g.attributes.position.count; g.dispose(); } const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('uv', new T.BufferAttribute(U, 2)); o.setIndex(new T.BufferAttribute(I, 1)); return o; }

// Sky dome with drifting clouds, a sun or moon glow and stars; also lights the scene.
export function makeSky(L) {
  const d = new T.Vector3(...L.dir).normalize(), m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: new T.Color(L.top) }, h: { value: new T.Color(L.hor) }, s: { value: new T.Color(L.glow) }, d: { value: d }, n: { value: noise() }, c: { value: L.cloud }, st: { value: L.star }, tm: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 t,h,s,d;uniform sampler2D n;uniform float c,st,tm;void main(){vec3 v=normalize(p);float y=max(v.y,0.);vec3 k=mix(h,t,pow(clamp(y*1.25,0.,1.),.55));float g=max(dot(v,d),0.);k+=s*(pow(g,900.)*7.*(1.-st)+pow(g,14.)*.22+pow(max(dot(normalize(vec3(v.x,v.y*2.2,v.z)),normalize(vec3(d.x,.12,d.z))),0.),5.)*.16*(1.-st));
    vec2 u=v.xz/(y+.16);float a=texture2D(n,u*.045+tm*.0006).r*.62+texture2D(n,u*.13-tm*.0004).r*.38;float q=smoothstep(.62-c*.24,.86-c*.2,a)*smoothstep(.02,.2,y);float lit=texture2D(n,(u+d.xz*.5)*.045+tm*.0006).r;vec3 cl=mix(h*1.12+s*.12,h*.62+t*.12,smoothstep(.3,.7,lit));k=mix(k,cl,q*mix(.85,.35,st));
    if(st>0.){vec2 w=v.xz/(1.+v.y)*180.;vec2 f=floor(w);float z=fract(sin(dot(f,vec2(12.98,78.23)))*43758.5);k+=vec3(.8,.88,1.)*step(.988,z)*smoothstep(.42,.05,length(fract(w)-.5))*st*(1.-q)*smoothstep(.05,.4,y)*1.4;}gl_FragColor=vec4(k,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const o = new T.Mesh(new T.SphereGeometry(850, 40, 24), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
