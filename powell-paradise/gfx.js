// Rendering: sky with moving sun and moon, lake water, canyon rock, sand, and time-of-day lighting.
import { T, V, PI, clamp, mix, smooth, world } from './world.js';

const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a*n2(p); p = p*2.03 + 17.1; a *= .5; } return s; }
`;

// ---- Sky ----
export const skyU = {
  top: { value: new T.Color() },
  horizon: { value: new T.Color() },
  glow: { value: new T.Color() },
  sun: { value: V(0, 1, 0) },
  moon: { value: V(0, 1, 0) },
  day: { value: 1 },
  night: { value: 0 },
  time: { value: 0 },
  milky: { value: V(0, 1, 0) }, // galactic pole in world space
  core: { value: V(0, 0, 1) }, // galactic centre in world space
};
const skyMat = new T.ShaderMaterial({
  side: T.BackSide,
  depthWrite: false,
  uniforms: skyU,
  vertexShader:
    'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 v; uniform vec3 top, horizon, glow, sun, moon, milky, core; uniform float time, day, night;
    ${NOISE}
    void main(){
      vec3 d = normalize(v); float y = max(d.y, 0.);
      vec3 c = mix(horizon, top, pow(y, .48));
      float s = max(dot(d, sun), 0.);
      vec2 flat2 = normalize(d.xz + 1e-4), sunFlat = normalize(sun.xz + 1e-4);
      float toward = .5 + .5 * dot(flat2, sunFlat);
      c += glow * pow(toward, 3.) * exp(-y * 4.2);
      c += vec3(1., .75, .42) * (pow(s, 90.) * .22 + pow(s, 900.) * .8 + smoothstep(.99955, .9998, s) * 9.) * smoothstep(-.09, .02, sun.y);
      // Milky Way: a noisy band around the galactic equator, brighter towards its centre
      if (night > .01) {
        float b = dot(d, milky), band = exp(-b*b*26.), cen = .35 + .65 * pow(.5 + .5 * dot(d, core), 2.);
        vec2 q = vec2(atan(dot(d, cross(milky, core)), dot(d, core)) * 5., b * 9.);
        float dust = smoothstep(.36, .68, fbm(q * 1.4 + 3.)) * exp(-b*b*160.);
        float cloud = .35 + 1.1 * fbm(q * 1.1);
        c += (vec3(.13,.15,.24) + vec3(.2,.11,.07) * cen) * band * cen * cloud * (1. - .8 * dust) * night * smoothstep(0., .16, y);
      }
      // Crescent moon
      float m = dot(d, moon);
      if (m > .985) {
        vec3 rt = normalize(cross(moon, vec3(0,1,0))), up = cross(rt, moon);
        vec2 p = vec2(dot(d, rt), dot(d, up)) / .021; float r = length(p);
        float disc = smoothstep(1., .93, r), lit = smoothstep(-.05, .12, length(p - vec2(-.62, .28)) - .98);
        float vis = max(night, .25) * smoothstep(-.02, .06, moon.y);
        c = mix(c, vec3(1.05, 1., .88) * (.75 + .3 * n2(p * 3.)) * 1.7 + 0., disc * lit * vis);
        c += vec3(.16, .18, .22) * exp(-r * .55) * vis * .5;
      }
      vec2 p = d.xz / (.18 + y) * 1.6 + vec2(time * .0025, time * .0008);
      float cl = fbm(p + fbm(p * 1.7) * .6), cover = smoothstep(.52, .8, cl) * smoothstep(.02, .22, y);
      vec3 lit = mix(vec3(.018,.022,.034), vec3(1., .97, .93), day) + glow * (.5 + toward) * .9;
      lit *= .78 + .35 * smoothstep(.85, .5, cl);
      c = mix(c, lit, cover * mix(.8, .3, night));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
export const sky = new T.Mesh(new T.SphereGeometry(1000, 48, 24), skyMat);
sky.renderOrder = -10;

// ---- Water ----
export const waterU = {
  time: { value: 0 },
  light: { value: V(0, 1, 0) },
  lightColor: { value: new T.Color() },
  skyTop: skyU.top,
  horizon: skyU.horizon,
  glow: skyU.glow,
  sun: skyU.sun,
  day: skyU.day,
  wake: { value: V() },
  wakeDir: { value: V(0, 0, -1) },
  wakePower: { value: 0 },
  wakeWidth: { value: 1 },
  shores: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4(), new T.Vector4()] }, // x, z, half width, half depth
  ripple: { value: new T.Vector4(0, 0, -99, 0) }, // x, z, start time, strength
  reflection: { value: null },
  reflectionVP: { value: new T.Matrix4() },
  reflectStrength: { value: 0 },
};
export const waterMat = new T.ShaderMaterial({
  uniforms: waterU,
  vertexShader: `uniform float time; varying vec3 q; void main(){ vec4 p = modelMatrix * vec4(position, 1.);
    p.y += sin(p.x*.38 + p.z*.25 + time*1.3)*.05 + sin(p.x*.9 - p.z*.4 + time*1.9)*.024; q = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `uniform float time, wakePower, wakeWidth, reflectStrength, day; uniform sampler2D reflection; uniform mat4 reflectionVP;
    uniform vec3 light, lightColor, skyTop, horizon, glow, sun, wake, wakeDir; uniform vec4 shores[4], ripple; varying vec3 q;
    ${NOISE}
    vec2 wave(vec2 p, vec2 d, float f, float s, float a){ return d * cos(dot(p, d) * f + time * s) * a; }
    vec2 bump(vec2 p){ float e = .12, a = n2(p); return vec2(n2(p + vec2(e, 0.)) - a, n2(p + vec2(0., e)) - a) / e; }
    void main(){
      vec2 p = q.xz; float dist = length(cameraPosition - q), fine = exp(-dist * .022);
      vec2 g = wave(p, vec2(.8,.6), .55, 1.1, .05) + wave(p, vec2(-.5,.86), .9, 1.5, .04) + wave(p, vec2(.98,-.2), 1.7, 2.1, .03);
      g += bump(p * .9 + time * vec2(.35, .2)) * .085 + bump(p * 2.6 - time * vec2(.4, .55)) * (.02 + .07 * fine);
      g += bump(p * 7. + time * vec2(.9, -.6)) * .035 * fine;
      float age = time - ripple.z, rr = length(p - ripple.xy);
      if (age < 6.) g += normalize(p - ripple.xy + 1e-4) * sin(rr * 7. - age * 9.) * exp(-abs(rr - age * 1.3) * 1.5 - age * .7) * ripple.w;
      vec2 wd = p - wake.xz; float back = -dot(wd, wakeDir.xz), side = abs(wd.x*wakeDir.z - wd.y*wakeDir.x);
      float arm = exp(-pow((side - (.5*wakeWidth + back*.3)) * 1.1, 2.)) * smoothstep(-1., 2., back) * (1. - smoothstep(16., 52., back)) * wakePower;
      float churn = exp(-pow(side / (.55*wakeWidth + back*.03), 2.)) * smoothstep(-.5, 1., back) * (1. - smoothstep(6., 34., back)) * wakePower;
      g += vec2(sin(back*2.3), cos(side*2.)) * arm * .16;
      vec3 n = normalize(vec3(-g.x, 1., -g.y)), v = normalize(cameraPosition - q);
      float f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.);
      vec3 r = reflect(-v, n); r.y = abs(r.y);
      vec3 sk = mix(horizon, skyTop, pow(r.y, .48));
      sk += glow * pow(.5 + .5 * dot(normalize(r.xz + 1e-4), normalize(sun.xz + 1e-4)), 3.) * exp(-r.y * 4.2);
      vec4 pr = reflectionVP * vec4(q.x, 0., q.z, 1.); vec2 uv = pr.xy / max(.001, pr.w) * .5 + .5 + n.xz * .06;
      vec2 ed = smoothstep(vec2(0.), vec2(.06), uv) * (1. - smoothstep(vec2(.94), vec2(1.), uv));
      sk = mix(sk, texture2D(reflection, clamp(uv, .002, .998)).rgb, ed.x * ed.y * step(0., pr.w) * reflectStrength);
      float shore = 99.;
      for (int i = 0; i < 4; i++) { if (shores[i].z <= 0.) continue; vec2 b = abs(p - shores[i].xy) - shores[i].zw;
        shore = min(shore, length(max(b, 0.)) + min(max(b.x, b.y), 0.)); }
      shore += (n2(p * .35) - .5) * 1.6;
      float lum = .035 + .965 * day;
      vec3 deep = mix(vec3(.008,.085,.115), vec3(.02,.19,.2), n2(p * .06 + time * .01));
      deep = mix(deep, vec3(.09,.4,.37), exp(-max(shore, 0.) * .28));
      deep = mix(deep, vec3(.42,.42,.3), exp(-max(shore, 0.) * 1.1) * .7);
      deep += vec3(.03,.13,.11) * churn;
      vec3 c = mix(deep * lum, sk, clamp(f * 1.05 + .05, 0., 1.));
      float sp = max(dot(n, normalize(v + light)), 0.);
      c += lightColor * (pow(sp, 380.) * 1.6 + pow(sp, 60.) * .09);
      float edge = smoothstep(.55, .0, abs(shore - .25 - .35 * sin(time * .7 + n2(p * .2) * 6.))) * (.35 + .65 * n2(p * 5. + time * .3));
      float bubbles = .35 + .8 * n2(p * 3.2 - time * .4) * n2(p * 7.);
      float foam = clamp(edge * .75 + (arm * .75 + churn) * bubbles * 1.5, 0., .92);
      c = mix(c, vec3(.88,.95,.94) * (.06 + .94 * day), foam);
      c = mix(c, horizon, (1. - exp(-dist * .0021)) * .75);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
waterMat.userData.shared = true;
export function setShores(list) {
  waterU.shores.value.forEach((v, i) => (list[i] ? v.set(...list[i]) : v.set(0, 0, 0, 0)));
}
export function ripple(x, z, strength = 0.35) {
  waterU.ripple.value.set(x, z, waterU.time.value, strength);
}

// ---- Procedural surface detail on standard, lit materials ----
function detail(mat, key, color, height, amount) {
  mat.userData.shared = true;
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}\nfloat relief(vec3 w){ ${height} }`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n{ vec3 w = vW; vec3 c = diffuseColor.rgb; ${color} diffuseColor.rgb = c; }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float h = relief(vW), fade = exp(-length(vViewPosition) * .035);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          normal = normalize(abs(det) * normal + gr * ${amount.toFixed(3)} * fade); }`,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
const strata = `
  float t = w.y + (n2(w.xz * .035) - .5) * 4. + (n2(w.xz * .16) - .5) * .8;
  float a = n2(vec2(t * .2, 3.)), b = n2(vec2(t * .75, 9.)), l = n2(vec2(t * 3.4, w.x * .015 + w.z * .015));
  c = mix(vec3(.46,.165,.075), vec3(.66,.3,.145), a);
  c = mix(c, vec3(.77,.47,.27), smoothstep(.58, .85, b) * .8);
  c = mix(c, vec3(.33,.105,.055), smoothstep(.7, .9, l) * .45);
  c *= .84 + .3 * fbm(w.xz * .7 + w.y * .45);`;
// Navajo sandstone: warm strata, dark desert varnish, and the pale mineral band left by the old waterline
export const cliffMat = detail(
  new T.MeshStandardMaterial({ roughness: 0.95 }),
  'cliff',
  `${strata}
  float k = w.x * .55 + w.z * .55, wall = 1. - smoothstep(.55, .85, abs(normalize(cross(dFdx(w), dFdy(w))).y));
  float streak = smoothstep(.56, .8, fbm(vec2(k * .9, w.y * .035))) * smoothstep(6., 14., w.y);
  c = mix(c, vec3(.12,.06,.05), streak * .62 * wall);
  float ring = 1. - smoothstep(6.2, 7.6, w.y + (n2(w.xz * .3) - .5) * 1.1);
  c = mix(c, vec3(.74,.65,.53) * (.86 + .24 * n2(vec2(t * 2.2, 1.))), ring * .8);
  c *= 1. - .55 * (1. - smoothstep(.0, .7, w.y));`,
  'return fbm(vec2(w.x + w.z, w.y * 1.6) * .55) * 1.6 + n2(vec2(w.y * 2.4, (w.x + w.z) * .1)) * .5;',
  0.8,
);
export const rockMat = detail(
  new T.MeshStandardMaterial({ roughness: 0.95 }),
  'rock',
  `${strata} c = mix(c, vec3(.72,.44,.27), .42);`,
  'return fbm(w.xz * 1.6 + w.y) * .35 + n2(vec2(w.y * 5., w.x * .3)) * .12;',
  0.9,
);
export const sandMat = detail(
  new T.MeshStandardMaterial({ roughness: 1 }),
  'sand',
  `c = mix(vec3(.60,.36,.2), vec3(.76,.51,.31), fbm(w.xz * .22)); c *= .94 + .12 * n2(w.xz * 17.);
   c = mix(c * vec3(.5,.47,.46), c, smoothstep(.02, .17, w.y));`,
  'return n2(vec2(w.x * 1.1 + n2(w.xz * .5) * 3., w.z * 4.2)) * .05 + n2(w.xz * 19.) * .012;',
  1,
);

// ---- Lighting driven by the trip clock ----
export const SUNRISE = 6,
  SUNSET = 20;
const C = (h) => new T.Color(h);
const pal = {
  topDay: C(0x2f73b8),
  topDusk: C(0x34477e),
  topNight: C(0x040915),
  horDay: C(0xb7d3e2),
  horDusk: C(0xe59a6b),
  horNight: C(0x0d1728),
};
const glowDusk = C(0xff6a2b);
export function daylight(minutes) {
  const hour = (minutes % 1440) / 60,
    ang = ((hour - SUNRISE) / (SUNSET - SUNRISE)) * PI,
    e = Math.sin(clamp(ang, -PI * 0.36, PI * 1.36));
  return {
    hour,
    elevation: e,
    day: smooth(-0.1, 0.32, e),
    night: 1 - smooth(-0.42, -0.05, e),
    dusk: Math.exp(-(((e - 0.05) / 0.17) ** 2)),
    sun: V(Math.cos(ang), e * 1.05, 0.42).normalize(),
  };
}
export function makeLighting(scene) {
  const hemi = new T.HemisphereLight(0xdcebf5, 0xb28c69, 1),
    sun = new T.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 150 });
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target, sky);

  // The sky itself lights glossy and shaded surfaces through a prefiltered environment
  const envScene = new T.Scene(),
    envSky = new T.Mesh(new T.SphereGeometry(50, 24, 16), skyMat),
    envFloor = new T.Mesh(new T.CircleGeometry(49, 24).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0x7a5238 }));
  envFloor.position.y = -3;
  envScene.add(envSky, envFloor);
  let pmrem = null,
    envTarget = null,
    envAt = -999;
  const offset = V();
  const bounce = C(0x7a5238);

  return {
    sun,
    hemi,
    update(renderer, minutes, time, focus, indoors = false) {
      const L = daylight(minutes);
      world.night = L.night;
      skyU.time.value = waterU.time.value = time;
      skyU.day.value = L.day;
      skyU.night.value = L.night;
      skyU.sun.value.copy(L.sun);
      skyU.moon.value.set(Math.cos(((L.hour + 3) / 24) * PI * 2) * 0.55 - 0.3, 0.5, -0.62).normalize();
      skyU.top.value
        .copy(pal.topNight)
        .lerp(pal.topDay, L.day)
        .lerp(pal.topDusk, L.dusk * 0.55);
      skyU.horizon.value
        .copy(pal.horNight)
        .lerp(pal.horDay, L.day)
        .lerp(pal.horDusk, L.dusk * 0.62);
      skyU.glow.value.copy(glowDusk).multiplyScalar(L.dusk * 0.75);
      const up = smooth(0.0, 0.2, L.elevation),
        moonUp = smooth(-0.12, -0.35, L.elevation);
      const dir = up > 0.001 ? L.sun : skyU.moon.value;
      sun.intensity = up > 0.001 ? up * 3.6 : moonUp * 1.15;
      if (up > 0.001) sun.color.set(0xff9a55).lerp(C(0xfff0da), smooth(0.05, 0.6, L.elevation));
      else sun.color.set(0x9db8ea);
      hemi.intensity = 0.62 + L.day * 0.2 + L.dusk * 0.2;
      hemi.color.set(0x5570a8).lerp(C(0xd6e8f7), L.day);
      hemi.groundColor.set(0x2a2230).lerp(C(0xb87f55), L.day);
      if (indoors) {
        hemi.intensity = Math.max(hemi.intensity, 1.5);
        hemi.color.lerp(C(0xffeed2), 0.7);
        hemi.groundColor.set(0x9a7a5a);
      }
      waterU.light.value.copy(dir);
      waterU.lightColor.value.copy(sun.color).multiplyScalar(sun.intensity * 0.9);
      offset.copy(dir);
      offset.y = Math.max(offset.y, 0.2);
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(offset.normalize(), 75);
      if (scene.fog) {
        scene.fog.color.copy(skyU.horizon.value).lerp(skyU.top.value, 0.15);
        scene.fog.density = 0.0021;
      }
      const away = Math.abs(minutes - envAt);
      if (away > 25 || (away > 6 && L.dusk > 0.2)) {
        envAt = minutes;
        envFloor.material.color.copy(bounce).multiplyScalar(0.03 + 0.75 * L.day);
        pmrem ||= new T.PMREMGenerator(renderer);
        const next = pmrem.fromScene(envScene, 0.03, 0.5, 100);
        envTarget?.dispose();
        envTarget = next;
        scene.environment = next.texture;
        scene.environmentIntensity = 0.75;
      }
      return L;
    },
  };
}
