// Office Empire mesh kit: bevelled instanced primitives and planar panel lighting.
import * as T from "../vendor/three-r170.module.min.js";

// Shared by every lit surface. The ceiling is a grid of flat light panels; each
// fragment gets a soft pool from the nearest panel plus its mirror reflection.
export const light = {
  panel: { value: 0 },
  tint: { value: new T.Color(0xfff0dc) },
};
export const PANEL = { x: 4.4, z: 3.8, w: 0.95, d: 0.22, y: 3.05 };

// Tileable detail maps: rg = normal, b = roughness offset, a = albedo multiplier.
function detailTexture(kind) {
  const N = 256, h = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (u, v, fx, fy, s) => {
    const x = u * fx, y = v * fy, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, e = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b);
    const q = (m, n) => hash((i + m) % fx, (j + n) % fy, s);
    return (q(0, 0) * (1 - e) + q(1, 0) * e) * (1 - g) + (q(0, 1) * (1 - e) + q(1, 1) * e) * g;
  };
  const f = {
    wood: (u, v) => 0.5 * noise(u, v, 3, 48, 1) + 0.3 * noise(u, v, 6, 110, 2) + 0.2 * noise(u, v, 2, 9, 3),
    fabric: (u, v) => 0.5 + 0.25 * Math.sin(u * 64 * Math.PI) * Math.cos(v * 32 * Math.PI) + 0.25 * Math.sin(v * 64 * Math.PI) * Math.cos(u * 32 * Math.PI) + 0.15 * noise(u, v, 40, 40, 1),
    stone: (u, v) => 0.5 * noise(u, v, 9, 9, 1) + 0.3 * noise(u, v, 30, 30, 2) + 0.2 * noise(u, v, 90, 90, 3),
    brushed: (u, v) => 0.7 * noise(u, v, 4, 128, 1) + 0.3 * noise(u, v, 12, 64, 2),
    rough: (u, v) => 0.35 * noise(u, v, 16, 16, 1) + 0.65 * noise(u, v, 110, 110, 2),
  }[kind];
  const [bump, rv, av] = { wood: [1.6, 0.25, 0.42], fabric: [2.6, 0.1, 0.22], stone: [1.5, 0.35, 0.24], brushed: [0.5, 0.35, 0.1], rough: [3, 0.25, 0.4] }[kind];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = f(i / N, j / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, dx = (h[j * N + ((i + 1) % N)] - h[j * N + ((i + N - 1) % N)]) * bump, dy = (h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i]) * bump, l = Math.hypot(dx, dy, 1);
    out.set([128 - (dx / l) * 127, 128 - (dy / l) * 127, 128 + (h[o] - 0.5) * 255 * rv, 255 * Math.min(1, 1 - av * 0.5 + (h[o] - 0.5) * av)].map((v) => Math.max(0, Math.min(255, v))), o * 4);
  }
  const t = new T.DataTexture(out, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const details = {};

// gloss: mirror strength of the ceiling panels; detail: [texture kind, metres per tile]; person: per-vertex PBR
export function lit(mat, { bevel = false, gloss = 0, detail = null, person = false } = {}) {
  mat.customProgramCacheKey = () => "oe" + bevel + gloss + !!detail + person;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPanel = light.panel;
    s.uniforms.uTint = light.tint;
    if (detail) { s.uniforms.uDetail = { value: (details[detail[0]] ??= detailTexture(detail[0])) }; s.uniforms.uScale = { value: 1 / detail[1] }; }
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;\n" + (bevel ? "attribute vec3 inset;\n" : ""))
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz;`,
      );
    if (bevel) {
      // Bevel width stays constant in metres, however much the unit box is stretched.
      s.vertexShader = s.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `#include <beginnormal_vertex>
          vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          objectNormal *= sc;`,
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ntransformed -= inset * min(0.032, 0.24 * min(sc.x, min(sc.y, sc.z))) / sc;",
        );
    }
    if (person) {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 pbr;\nvarying vec3 vPbr;\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPbr = pbr; vRest = position;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPbr;\nvarying vec3 vRest;")
        .replace("#include <color_fragment>", `#include <color_fragment>
          // Woven threads in rest-pose space, faded out before they alias.
          vec2 th = vec2(atan(vRest.x, vRest.z) * 70.0, vRest.y * 620.0);
          float seen = 1.0 - smoothstep(0.5, 1.6, max(fwidth(th.y), 0.0));
          float weave = sin(th.y + sin(th.x * 3.1)) * 0.5 + 0.5;
          diffuseColor.rgb *= 1.0 - vPbr.z * 0.16 * seen * weave;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vPbr.x;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vPbr.y;")
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          // Cloth and skin edge sheen
          float rim = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * 0.45 * (1.0 - vPbr.y);`);
    }
    if (detail) s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;\nuniform float uScale;\nvec4 dt;\nvec3 dAxis;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 gn = normalize(cross(dFdx(vW), dFdy(vW)));
        dAxis = abs(gn);
        vec2 duv = dAxis.y > max(dAxis.x, dAxis.z) ? vW.xz : dAxis.x > dAxis.z ? vW.zy : vW.xy;
        dt = texture2D(uDetail, duv * uScale);
        diffuseColor.rgb *= dt.a * 1.12;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + dt.b - 0.5, 0.04, 1.0);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 dn = dt.rg * 2.0 - 1.0;
        vec3 wb = dAxis.y > max(dAxis.x, dAxis.z) ? vec3(dn.x, 0.0, dn.y) : dAxis.x > dAxis.z ? vec3(0.0, dn.y, dn.x) : vec3(dn.x, dn.y, 0.0);
        normal = normalize(normal + (viewMatrix * vec4(wb, 0.0)).xyz);`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;\nuniform float uPanel;\nuniform vec3 uTint;")
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        if (uPanel > 0.0 && abs(vW.x) < 22.45 && abs(vW.z) < 17.4 && vW.y > -0.2) {
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          vec2 cellSize = vec2(${PANEL.x.toFixed(2)}, ${PANEL.z.toFixed(2)});
          vec2 halfPanel = vec2(${PANEL.w.toFixed(2)}, ${PANEL.d.toFixed(2)});
          vec2 q = abs(fract(vW.xz / cellSize) - 0.5) * cellSize;
          float pool = 1.0 - smoothstep(0.0, 1.9, length(max(q - halfPanel, 0.0)));
          float facing = 0.34 + 0.66 * max(wn.y, 0.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uTint * uPanel * facing * mix(0.4, 1.0, pool);
          ${
            gloss
              ? `vec3 wv = inverseTransformDirection(geometryViewDir, viewMatrix);
          vec3 r = reflect(-wv, wn);
          if (r.y > 0.08) {
            vec2 h = vW.xz + r.xz * (${PANEL.y.toFixed(2)} - vW.y) / r.y;
            vec2 m = abs(fract(h / cellSize) - 0.5) * cellSize - halfPanel;
            float e = 1.0 - smoothstep(-0.05, 0.34, max(m.x, m.y));
            float fres = 0.05 + 0.95 * pow(1.0 - max(dot(wv, wn), 0.0), 4.0);
            reflectedLight.indirectSpecular += uTint * e * uPanel * fres * ${gloss.toFixed(2)};
          }`
              : ""
          }
        }`,
      );
  };
  return mat;
}

function bevelBox() {
  const pos = [], nor = [], ins = [];
  const face = (corners, n) => {
    // corners: [sign vector, face axis]; axis keeps its full extent, others pull in.
    const P = corners.map(([s, k]) => s.map((v, i) => v * 0.5 - (i === k ? 0 : v * 0.1)));
    const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]);
    const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) corners.reverse();
    const l = Math.hypot(...n);
    for (let t = 1; t < corners.length - 1; t++)
      for (const [s, k] of [corners[0], corners[t], corners[t + 1]]) {
        pos.push(...s.map((v) => v * 0.5));
        ins.push(...s.map((v, i) => (i === k ? 0 : v)));
        nor.push(...n.map((v) => v / l));
      }
  };
  const S = [-1, 1];
  for (let k = 0; k < 3; k++) {
    const a = (k + 1) % 3, b = (k + 2) % 3;
    const mk = (x, y, z) => { const s = []; s[k] = x; s[a] = y; s[b] = z; return s; };
    for (const s of S) {
      const n = [0, 0, 0]; n[k] = s;
      face([[mk(s, -1, -1), k], [mk(s, 1, -1), k], [mk(s, 1, 1), k], [mk(s, -1, 1), k]], n);
    }
    for (const s of S) for (const t of S) {
      const n = [0, 0, 0]; n[a] = s; n[b] = t;
      face([[mk(-1, s, t), a], [mk(1, s, t), a], [mk(1, s, t), b], [mk(-1, s, t), b]], n);
    }
  }
  for (const x of S) for (const y of S) for (const z of S)
    face([[[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]], [x, y, z]);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  g.setAttribute("inset", new T.Float32BufferAttribute(ins, 3));
  return g;
}
const flat = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };

// Shape ids. Add a finish with FINISH * 10, e.g. BOX + METAL.
export const BOX = 0, CYL = 1, BALL = 2, CUP = 3, GEM = 4, CONE = 5, SLAB = 6;
export const METAL = 10, GLOW = 20, GLASS = 30, MIRROR = 40, WOOD = 50, FABRIC = 60, STONE = 70, LEAF = 80;
const shapes = [
  bevelBox(),
  new T.CylinderGeometry(0.5, 0.5, 1, 14),
  flat(new T.IcosahedronGeometry(0.5, 2)),
  flat(new T.CylinderGeometry(0.5, 0.37, 1, 8)),
  flat(new T.IcosahedronGeometry(0.5, 1)),
  flat(new T.ConeGeometry(0.5, 1, 7)),
  new T.BoxGeometry(),
];
const std = (o) => new T.MeshStandardMaterial(o);
const finish = [
  (b) => lit(std({ roughness: 0.55 }), { bevel: b, gloss: 0.5 }),
  (b) => lit(std({ roughness: 0.34, metalness: 1 }), { bevel: b, gloss: 1.2, detail: ["brushed", 0.5] }),
  () => new T.MeshBasicMaterial(),
  () => std({ roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 }),
  () => std({ roughness: 0.06, metalness: 1 }),
  (b) => lit(std({ roughness: 0.5 }), { bevel: b, gloss: 0.9, detail: ["wood", 1.1] }),
  (b) => lit(std({ roughness: 0.92 }), { bevel: b, detail: ["fabric", 0.34] }),
  (b) => lit(std({ roughness: 0.82 }), { bevel: b, gloss: 0.3, detail: ["stone", 1.6] }),
  () => lit(std({ roughness: 0.6, side: T.DoubleSide }), { detail: ["rough", 0.9] }),
  () => std({ roughness: 0.9, flatShading: true }),
];
const cache = {};
const material = (m, b) => (cache[m + (b ? "b" : "")] ??= finish[m](b));
const dummy = new T.Object3D(), tint = new T.Color();

export class Kit {
  lists = {};
  box(x, y, z, w, h, d, c, g = 0, a = 0, rx = 0, rz = 0) {
    (this.lists[g] ??= []).push([x, y, z, w, h, d, c, a, rx, rz]);
  }
  flush(parent, shadows = true) {
    for (const key in this.lists) {
      const list = this.lists[key], s = key % 10, m = Math.floor(key / 10);
      const bevelled = s === BOX && (m < 2 || (m > 4 && m < 8));
      const mesh = new T.InstancedMesh(s === BOX && !bevelled ? shapes[SLAB] : shapes[s], material(m, bevelled), list.length);
      list.forEach(([x, y, z, w, h, d, c, a, rx, rz], i) => {
        dummy.position.set(x, y, z);
        dummy.scale.set(w, h, d);
        dummy.rotation.set(rx, a, rz, "YXZ");
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, tint.set(c));
      });
      mesh.castShadow = shadows && m !== 3 && m !== 2;
      mesh.receiveShadow = m !== 2 && m !== 3;
      if (m === 3) mesh.renderOrder = 3;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
    this.lists = {};
  }
}

// Procedural floor finishes, one per level.
export function floorMaterial(kind) {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const x = c.getContext("2d");
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const col = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
  if (kind === "wood" || kind === "walnut") {
    const dark = kind === "walnut";
    for (let row = 0; row < 8; row++) {
      let u = -r() * 200;
      while (u < 512) {
        const w = 130 + r() * 130;
        x.fillStyle = dark ? col(22 + r() * 6, 38, 25 + r() * 8) : col(31 + r() * 5, 40, 62 + r() * 9);
        x.fillRect(u, row * 64, w, 64);
        x.globalAlpha = 0.1;
        for (let i = 0; i < 9; i++) { x.fillStyle = "#3b2312"; x.fillRect(u, row * 64 + r() * 62, w, 1 + r() * 1.5); }
        x.globalAlpha = 0.5; x.fillStyle = "#2a1a10"; x.fillRect(u, row * 64, 1.5, 64); x.globalAlpha = 1;
        u += w;
      }
      x.fillStyle = "#2a1a1077"; x.fillRect(0, row * 64, 512, 1.5);
    }
  } else if (kind === "concrete") {
    x.fillStyle = "#8d9698"; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { x.fillStyle = r() > 0.5 ? "#ffffff05" : "#20303406"; x.beginPath(); x.arc(r() * 512, r() * 512, 4 + r() * 34, 0, 7); x.fill(); }
    x.strokeStyle = "#59636666"; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512);
  } else {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = col(34, 14, 80 + r() * 6); x.fillRect(i * 128, j * 128, 127, 127); }
    for (let i = 0; i < 1500; i++) { x.fillStyle = ["#8b7f7155", "#b98b6655", "#52686a44", "#ffffff88"][i % 4]; x.fillRect(r() * 512, r() * 512, 2 + r() * 5, 2 + r() * 4); }
  }
  const wrap = (t, srgb) => { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(11, 8.5); t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
  const src = x.getImageData(0, 0, 512, 512).data, n = x.createImageData(512, 512), q = x.createImageData(512, 512);
  const L = (i, j) => src[(((j + 512) % 512) * 512 + ((i + 512) % 512)) * 4 + 1] / 255;
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
    const o = (j * 512 + i) * 4, k = Math.max(0, Math.min(255, 255 * ({ concrete: 0.42, wood: 0.34, walnut: 0.26, tile: 0.2 }[kind] + (0.6 - L(i, j)) * 0.35)));
    n.data.set([128 - (L(i + 1, j) - L(i - 1, j)) * 210, 128 + (L(i, j + 1) - L(i, j - 1)) * 210, 255, 255], o);
    q.data.set([k, k, 0, 255], o);
  }
  const make = (d) => { const e = document.createElement("canvas"); e.width = e.height = 512; e.getContext("2d").putImageData(d, 0, 0); return wrap(new T.CanvasTexture(e)); };
  return lit(new T.MeshStandardMaterial({ map: wrap(new T.CanvasTexture(c), true), normalMap: make(n), roughnessMap: make(q), roughness: 1, metalness: 0 }), { gloss: kind === "concrete" ? 1.1 : 2 });
}
