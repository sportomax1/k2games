// The night sky: real star positions, a dome that turns with the trip clock, and the stargazing activity.
import { T, V, PI, clamp, mix } from './world.js';
import { skyU } from './gfx.js';

const LATITUDE = (37 * PI) / 180;

// Stars are [right ascension in hours, declination in degrees, magnitude]; lines join star indexes.
export const CONSTELLATIONS = [
  {
    id: 'dipper',
    name: 'Big Dipper',
    latin: 'Ursa Major',
    icon: '🥄',
    fact: 'The two stars at the end of the bowl point straight to Polaris, the North Star.',
    stars: [
      [11.062, 61.75, 1.8],
      [11.031, 56.38, 2.3],
      [11.897, 53.69, 2.4],
      [12.257, 57.03, 3.3],
      [12.9, 55.96, 1.8],
      [13.399, 54.93, 2.2],
      [13.792, 49.31, 1.9],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [3, 4],
      [4, 5],
      [5, 6],
    ],
  },
  {
    id: 'lyra',
    name: 'Lyra',
    latin: 'The Harp',
    icon: '🎵',
    fact: 'Vega is the brightest star of summer and one corner of the Summer Triangle.',
    stars: [
      [18.616, 38.78, 0],
      [18.746, 37.61, 4.1],
      [18.908, 36.9, 4.2],
      [18.982, 32.69, 3.2],
      [18.835, 33.36, 3.5],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  {
    id: 'cygnus',
    name: 'Cygnus',
    latin: 'The Swan',
    icon: '🦢',
    fact: 'The swan flies south along the Milky Way. It is also called the Northern Cross.',
    stars: [
      [20.69, 45.28, 1.3],
      [20.37, 40.26, 2.2],
      [20.77, 33.97, 2.5],
      [19.75, 45.13, 2.9],
      [19.938, 35.08, 3.9],
      [19.512, 27.96, 3.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [1, 3],
      [1, 4],
      [4, 5],
    ],
  },
  {
    id: 'aquila',
    name: 'Aquila',
    latin: 'The Eagle',
    icon: '🦅',
    fact: 'Altair spins so fast, about once every nine hours, that it bulges at the middle.',
    stars: [
      [19.846, 8.87, 0.8],
      [19.771, 10.61, 2.7],
      [19.922, 6.41, 3.7],
      [19.09, 13.86, 3],
      [19.425, 3.11, 3.4],
      [19.104, -4.88, 3.4],
    ],
    lines: [
      [1, 0],
      [0, 2],
      [1, 3],
      [0, 4],
      [4, 5],
    ],
  },
  {
    id: 'scorpius',
    name: 'Scorpius',
    latin: 'The Scorpion',
    icon: '🦂',
    fact: 'Red Antares marks the heart of the scorpion. It is hundreds of times wider than the Sun.',
    stars: [
      [16.091, -19.81, 2.6],
      [16.005, -22.62, 2.3],
      [15.981, -26.11, 2.9],
      [16.49, -26.43, 1],
      [16.598, -28.22, 2.8],
      [16.836, -34.29, 2.3],
      [16.864, -38.05, 3],
      [17.203, -43.24, 3.3],
      [17.622, -43, 1.9],
      [17.708, -39.03, 2.4],
      [17.56, -37.1, 1.6],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
    ],
  },
  {
    id: 'teapot',
    name: 'The Teapot',
    latin: 'Sagittarius',
    icon: '🫖',
    fact: 'The steam from the spout is the centre of our galaxy, the thickest part of the Milky Way.',
    stars: [
      [18.097, -30.42, 3],
      [18.35, -29.83, 2.7],
      [18.403, -34.38, 1.8],
      [18.466, -25.42, 2.8],
      [18.761, -26.99, 3.2],
      [18.921, -26.3, 2],
      [19.116, -27.67, 3.3],
      [19.044, -29.88, 2.6],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
      [1, 3],
      [3, 4],
      [4, 1],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [7, 2],
    ],
  },
  {
    id: 'bootes',
    name: 'Boötes',
    latin: 'The Herdsman',
    icon: '🪁',
    fact: 'Follow the arc of the Big Dipper’s handle and you arrive at orange Arcturus.',
    stars: [
      [14.261, 19.18, 0],
      [14.75, 27.07, 2.4],
      [15.258, 33.31, 3.5],
      [15.032, 40.39, 3.5],
      [14.535, 38.31, 3],
      [14.53, 30.37, 3.6],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
    ],
  },
  {
    id: 'corona',
    name: 'Corona Borealis',
    latin: 'The Northern Crown',
    icon: '👑',
    fact: 'This small half circle is the crown of Ariadne, thrown into the sky as a wedding gift.',
    stars: [
      [15.549, 31.36, 4.1],
      [15.464, 29.11, 3.7],
      [15.578, 26.71, 2.2],
      [15.712, 26.3, 3.8],
      [15.827, 26.07, 4.6],
      [15.96, 26.88, 4.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ],
  },
  {
    id: 'hercules',
    name: 'Hercules',
    latin: 'The Hero',
    icon: '💪',
    fact: 'Four stars form the Keystone. A cluster of several hundred thousand suns hides on its edge.',
    stars: [
      [17.251, 36.81, 3.2],
      [16.715, 38.92, 3.5],
      [16.688, 31.6, 2.8],
      [17.005, 30.93, 3.9],
      [16.504, 21.49, 2.8],
      [17.251, 24.84, 3.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [2, 4],
      [3, 5],
    ],
  },
  {
    id: 'littledipper',
    name: 'Little Dipper',
    latin: 'Ursa Minor',
    icon: '🧭',
    fact: 'Polaris sits almost exactly above the North Pole, so the whole sky turns around it.',
    stars: [
      [2.53, 89.26, 2],
      [17.537, 86.59, 4.3],
      [16.766, 82.04, 4.2],
      [15.734, 77.79, 4.3],
      [16.292, 75.76, 4.9],
      [15.345, 71.83, 3],
      [14.845, 74.16, 2.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  {
    id: 'cassiopeia',
    name: 'Cassiopeia',
    latin: 'The Queen',
    icon: '💺',
    fact: 'A bright W on the opposite side of Polaris from the Big Dipper.',
    stars: [
      [0.153, 59.15, 2.3],
      [0.675, 56.54, 2.2],
      [0.945, 60.72, 2.4],
      [1.43, 60.24, 2.7],
      [1.906, 63.67, 3.4],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    id: 'delphinus',
    name: 'Delphinus',
    latin: 'The Dolphin',
    icon: '🐬',
    fact: 'A tiny leaping dolphin, best seen under skies as dark as these.',
    stars: [
      [20.554, 11.3, 4],
      [20.626, 14.6, 3.6],
      [20.661, 15.91, 3.8],
      [20.777, 16.12, 3.9],
      [20.724, 15.07, 4.4],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
];

// Things to look at through the telescope. The moon is positioned by the sky itself.
export const DEEP_SKY = [
  { id: 'moon', name: 'Crescent Moon', fact: 'Shadows along the edge of night make the craters stand out.' },
  {
    id: 'saturn',
    name: 'Saturn',
    at: [19.3, -20],
    fact: 'The rings are mostly water ice, and in many places only about ten metres thick.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    at: [15.2, -15.5],
    fact: 'Four bright moons line up beside it, just as Galileo saw them in 1610.',
  },
  { id: 'ring', name: 'Ring Nebula', at: [18.893, 33.03], fact: 'A glowing shell of gas shed by a dying star in Lyra.' },
  {
    id: 'm13',
    name: 'Hercules Cluster',
    at: [16.695, 36.46],
    fact: 'Several hundred thousand ancient stars packed into one ball.',
  },
  { id: 'albireo', name: 'Albireo', at: [19.512, 27.96], fact: 'The swan’s beak is really two stars: one gold, one blue.' },
  {
    id: 'lagoon',
    name: 'Lagoon Nebula',
    at: [18.063, -24.38],
    fact: 'A cloud where new stars are being born, faintly visible to the naked eye here.',
  },
];

const equatorial = (ra, dec) => {
  const a = (ra / 12) * PI,
    d = (dec / 180) * PI;
  return V(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d));
};
const GAL_POLE = equatorial(12.857, 27.13),
  GAL_CENTRE = equatorial(17.76, -28.94);

export function createStarDome() {
  const pos = [],
    col = [],
    mag = [];
  const add = (v, m, c) => {
    pos.push(v.x * 940, v.y * 940, v.z * 940);
    col.push(c.r, c.g, c.b);
    mag.push(m);
  };
  const tints = [0xaec6ff, 0xdfe8ff, 0xffffff, 0xfff0d6, 0xffd2a1].map((c) => new T.Color(c));
  const special = { 16.49: 0xff8a5c, 14.261: 0xffb877, 18.616: 0xcfe0ff };
  for (const c of CONSTELLATIONS) {
    c.vectors = c.stars.map((s) => equatorial(s[0], s[1]));
    c.stars.forEach((s, i) => add(c.vectors[i], s[2] - 0.7, new T.Color(special[s[0]] || 0xf2f5ff)));
  }
  let s = 7;
  const r = () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 6500;) {
    const v = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1),
      l = v.length();
    if (l > 1 || l < 0.1) continue;
    v.divideScalar(l);
    const band = Math.exp(-(v.dot(GAL_POLE) ** 2) * 18);
    if (r() > 0.3 + band * 0.7) continue;
    add(v, 3.1 + Math.sqrt(r()) * 2.6, tints[Math.floor(r() * 5)]);
    i++;
  }
  for (const d of DEEP_SKY) {
    if (!d.at) continue;
    d.vector = equatorial(...d.at);
    if (d.id === 'saturn' || d.id === 'jupiter') add(d.vector, d.id === 'jupiter' ? -1.4 : 0.4, new T.Color(0xffe7bd));
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('tint', new T.Float32BufferAttribute(col, 3));
  geo.setAttribute('mag', new T.Float32BufferAttribute(mag, 1));
  const uniforms = { night: { value: 0 }, time: { value: 0 }, px: { value: 1 }, zoom: { value: 1 } };
  const points = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 tint; attribute float mag; uniform float night, time, px, zoom; varying vec4 c;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec3 d = normalize(w.xyz - cameraPosition);
        float f = clamp((5.9 - mag) / 5., 0.12, 1.3), tw = 1. + .28 * sin(time * (2. + fract(position.x) * 5.) + position.y) * (1.2 - max(d.y, 0.));
        c = vec4(tint, night * tw * (.45 + f) * smoothstep(-.01, .14, d.y));
        gl_Position = projectionMatrix * viewMatrix * w; gl_PointSize = (2.1 + f * f * 6.5) * px * zoom; }`,
      fragmentShader: `varying vec4 c; void main(){ float d = length(gl_PointCoord - .5) * 2.;
        float a = smoothstep(1., 0., d); gl_FragColor = vec4(c.rgb, c.a * a * (a * .8 + .45)); }`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = -9;
  const dome = new T.Group();
  dome.add(points);

  // Shooting stars live in world space so they are visible from anywhere at night
  const mGeo = new T.BufferGeometry();
  mGeo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(12 * 3), 3));
  mGeo.setAttribute(
    'color',
    new T.Float32BufferAttribute(Array.from({ length: 12 }, (_, i) => [1 - i / 11, 1 - i / 11, 1 - i / 11]).flat(), 3),
  );
  const streak = new T.Line(
    mGeo,
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
  );
  streak.frustumCulled = false;
  streak.renderOrder = -8;
  const meteor = { alive: 0, from: V(), to: V(), next: 6, head: V(), rate: 22, caught: false };
  const basis = new T.Matrix4();
  const col3 = (H) => V(-Math.sin(H), Math.cos(LATITUDE) * Math.cos(H), Math.sin(LATITUDE) * Math.cos(H));

  return {
    group: dome,
    streak,
    meteor,
    uniforms,
    direction: (v) => v.clone().applyQuaternion(dome.quaternion),
    update(dt, minutes, camera, night, pixelRatio) {
      const lst = (((17.4 + minutes / 60 - 22) % 24) / 12) * PI;
      // Columns: where RA 0h, RA 6h and the celestial pole appear above the local horizon
      basis.makeBasis(col3(lst), col3(lst - PI / 2), V(0, Math.sin(LATITUDE), -Math.cos(LATITUDE)));
      dome.quaternion.setFromRotationMatrix(basis);
      dome.position.copy(camera.position);
      dome.visible = night > 0.02;
      uniforms.night.value = night;
      uniforms.time.value += dt;
      uniforms.px.value = pixelRatio;
      skyU.milky.value.copy(GAL_POLE).applyQuaternion(dome.quaternion);
      skyU.core.value.copy(GAL_CENTRE).applyQuaternion(dome.quaternion);

      meteor.next -= dt;
      if (meteor.next < 0 && night > 0.8 && meteor.alive <= 0) {
        const view = camera.getWorldDirection(V()),
          az = Math.atan2(view.x, view.z) + (Math.random() - 0.5) * 1.3,
          alt = clamp(Math.asin(view.y) + (Math.random() - 0.2) * 0.6, 0.4, 1.35),
          at = (z, l) => V(Math.sin(z) * Math.cos(l), Math.sin(l), Math.cos(z) * Math.cos(l));
        meteor.from.copy(at(az, alt));
        meteor.to.copy(at(az + (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.4), alt - 0.2 - Math.random() * 0.25));
        meteor.alive = 1.7;
        meteor.caught = false;
        meteor.next = meteor.rate * (0.6 + Math.random() * 0.8);
      }
      meteor.alive -= dt;
      streak.visible = meteor.alive > 0;
      if (streak.visible) {
        const f = 1 - meteor.alive / 1.7,
          a = mGeo.attributes.position;
        for (let i = 0; i < 12; i++) {
          const p = meteor.from
            .clone()
            .lerp(meteor.to, clamp(f * 1.25 - i * 0.022, 0, 1))
            .normalize();
          if (!i) meteor.head.copy(p);
          p.multiplyScalar(930).add(camera.position);
          a.setXYZ(i, p.x, p.y, p.z);
        }
        a.needsUpdate = true;
        streak.material.opacity = Math.min(1, meteor.alive * 2) * night;
      }
    },
  };
}

// ---- What the eyepiece shows ----
function drawEyepiece(ctx, id, t) {
  const S = 300;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath();
  ctx.arc(150, 150, 146, 0, PI * 2);
  ctx.clip();
  ctx.fillStyle = '#03060f';
  ctx.fillRect(0, 0, S, S);
  let s = id.length * 977 + id.charCodeAt(0);
  const r = () => (s = Math.imul(s, 48271) & 0x7fffffff || 1) / 0x7fffffff;
  const dot = (x, y, rad, color, a = 1) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad * 2.6);
    g.addColorStop(0, color);
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(x - rad * 3, y - rad * 3, rad * 6, rad * 6);
    ctx.globalAlpha = 1;
  };
  for (let i = 0; i < 60; i++) dot(r() * S, r() * S, 0.6 + r(), '#dfe8ff', 0.3 + r() * 0.5);
  ctx.translate(150 + Math.sin(t * 0.7) * 2.5, 150 + Math.cos(t * 0.9) * 2);
  if (id === 'moon') {
    ctx.beginPath();
    ctx.arc(0, 0, 108, 0, PI * 2);
    ctx.fillStyle = '#11151d';
    ctx.fill();
    ctx.clip();
    for (let i = 0; i < 108; i++) {
      const y = i * 2 - 108,
        half = Math.sqrt(Math.max(0, 108 * 108 - y * y));
      const g = ctx.createLinearGradient(half * 0.15, 0, half, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.25, '#8f8a80');
      g.addColorStop(1, '#f4eedd');
      ctx.fillStyle = g;
      ctx.fillRect(half * 0.15, y, half, 2.4);
    }
    for (let i = 0; i < 46; i++) {
      const y = (r() - 0.5) * 190,
        half = Math.sqrt(108 * 108 - y * y),
        x = half * (0.35 + r() * 0.6),
        R = 2 + r() * r() * 13;
      ctx.fillStyle = '#6a655d66';
      ctx.beginPath();
      ctx.ellipse(x, y, R * 0.8, R, 0, 0, PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffbea88';
      ctx.beginPath();
      ctx.ellipse(x, y, R * 0.8, R, 0, PI * 0.5, PI * 1.5);
      ctx.stroke();
    }
  } else if (id === 'saturn') {
    ctx.rotate(-0.35);
    const ring = (front) => {
      for (const [a, w, c] of [
        [104, 9, '#a08c6a'],
        [90, 14, '#dcc69a'],
        [74, 9, '#8f7a5a'],
      ]) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w * 0.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, a, a * 0.3, 0, front ? 0 : PI, front ? PI : PI * 2);
        ctx.stroke();
      }
    };
    ring(false);
    const g = ctx.createLinearGradient(0, -50, 0, 50);
    ['#b59463', '#ecd6a4', '#cfae78', '#f3e2b8', '#c39f69', '#8b6c45'].forEach((c, i) => g.addColorStop(i / 5, c));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 54, 49, 0, 0, PI * 2);
    ctx.fill();
    ring(true);
  } else if (id === 'jupiter') {
    const g = ctx.createLinearGradient(0, -52, 0, 52);
    ['#a98f74', '#e9d9bf', '#a8693f', '#f0e2cb', '#e4cfae', '#9b5c38', '#e8d6bb', '#9d8469'].forEach((c, i) =>
      g.addColorStop(i / 7, c),
    );
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 55, 52, 0, 0, PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b5522f';
    ctx.beginPath();
    ctx.ellipse(18, 19, 11, 6, 0, 0, PI * 2);
    ctx.fill();
    for (const x of [-118, -84, 78, 126]) dot(x, x * 0.05, 2.6, '#fff3dc');
  } else if (id === 'ring') {
    for (let i = 0; i < 2600; i++) {
      const a = r() * PI * 2,
        q = 46 + (r() + r() - 1) * 20;
      dot(Math.cos(a) * q * 1.25, Math.sin(a) * q, 1.6, q > 50 ? '#e0765c' : q > 40 ? '#79d2a6' : '#4f8fd0', 0.13);
    }
    dot(0, 0, 1.6, '#cfe4ff');
  } else if (id === 'm13') {
    for (let i = 0; i < 1300; i++) {
      const a = r() * PI * 2,
        q = 118 * r() ** 2.3;
      dot(Math.cos(a) * q, Math.sin(a) * q, 0.7 + r() * 0.9, ['#ffe6bd', '#fff', '#cfdcff'][i % 3], 0.55);
    }
  } else if (id === 'albireo') {
    dot(-20, 8, 13, '#ffbf62');
    dot(28, -14, 8, '#7fb2ff');
  } else {
    for (let i = 0; i < 1500; i++) {
      const a = r() * PI * 2,
        q = 96 * Math.sqrt(r()),
        x = Math.cos(a) * q * 1.2,
        y = Math.sin(a) * q * 0.75;
      if (Math.abs(y - x * 0.35 + Math.sin(x * 0.07) * 9) < 8) continue;
      dot(x, y, 7, i % 4 ? '#c04668' : '#7d5bb0', 0.045);
    }
    for (let i = 0; i < 28; i++) dot((r() - 0.5) * 120, (r() - 0.5) * 70, 1.4, '#eaf2ff');
  }
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// ---- Stargazing activity ----
export function createStargazing({ ui, cam, dome, getState, onFind, onExit, sfx }) {
  const canvas = ui.querySelector('canvas.sky'),
    ctx = canvas.getContext('2d'),
    lens = ui.querySelector('canvas.lens'),
    lensCtx = lens.getContext('2d'),
    q = (s) => ui.querySelector(s);
  let active = false,
    yaw = 0,
    pitch = 0.8,
    fov = 62,
    wantFov = 62,
    aim = null,
    hint = null,
    lit = new Set(),
    flash = 0,
    card = null,
    t = 0,
    autoWait = 0,
    eye = V();
  const pointers = new Map();
  let moved = 0,
    pinch = 0;

  const state = () => getState();
  const found = (id) => state().stars.includes(id);
  const seen = (id) => state().scope.includes(id);
  const up = (c) => c.vectors.every((v) => dome.direction(v).y > 0.03);
  const mid = (c) => c.vectors.reduce((a, v) => a.add(dome.direction(v)), V()).normalize();
  const targetDir = (d) => (d.vector ? dome.direction(d.vector) : skyU.moon.value.clone());

  function screen(dir) {
    const p = dir.clone().multiplyScalar(500).add(cam.position).project(cam);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, ok: p.z < 1 && p.z > -1 };
  }
  const face = (dir) => ({ yaw: Math.atan2(-dir.x, -dir.z), pitch: Math.asin(clamp(dir.y, -1, 1)) });
  // Listed from easiest to hardest, so hints start with the brightest patterns
  const next = () => CONSTELLATIONS.find((c) => !found(c.id) && up(c));

  function status(text) {
    q('.sg-status').textContent = text;
  }
  function refresh() {
    q('.sg-count').textContent =
      `${state().stars.length}/${CONSTELLATIONS.length} constellations · ${state().scope.length}/${DEEP_SKY.length} telescope · ${state().wishes} wishes`;
    q('[data-sg=scope]').classList.toggle('on', wantFov < 40);
  }
  function showCard(icon, title, text, drawing = null) {
    card = { until: t + (drawing ? 60 : 7), drawing };
    q('.sg-card').hidden = false;
    q('.sg-card').classList.toggle('low', !drawing);
    lens.hidden = !drawing;
    q('.sg-card b').textContent = `${icon} ${title}`.trim();
    q('.sg-card p').textContent = text;
  }
  function closeCard() {
    card = null;
    q('.sg-card').hidden = true;
  }
  function lightStar(c, i) {
    const key = c.id + i;
    if (lit.has(key)) return;
    lit.add(key);
    const n = c.vectors.filter((_, k) => lit.has(c.id + k)).length;
    sfx.pluck(4 + n);
    if (n === c.vectors.length) {
      flash = 1;
      hint = null;
      sfx.chime();
      state().stars.push(c.id);
      showCard(c.icon, `${c.name} · ${c.latin}`, c.fact);
      onFind('constellation', c);
      status('Beautiful. Drag to look around for another one.');
    } else status(`${n} of ${c.vectors.length} stars joined in ${hint === c || n > 2 ? c.name : 'this pattern'}`);
    refresh();
  }
  function tap(x, y) {
    if (card) return closeCard();
    const m = dome.meteor;
    if (m.alive > 0 && !m.caught) {
      const p = screen(m.head);
      if (Math.hypot(p.x - x, p.y - y) < 95) {
        m.caught = true;
        state().wishes++;
        sfx.chime();
        status('You made a wish on a shooting star.');
        onFind('wish');
        refresh();
        return;
      }
    }
    if (fov < 40) {
      for (const d of DEEP_SKY) {
        const p = screen(targetDir(d));
        if (p.ok && Math.hypot(p.x - x, p.y - y) < 42) {
          if (!seen(d.id)) {
            state().scope.push(d.id);
            onFind('scope', d);
          }
          sfx.chime();
          showCard('🔭', d.name, d.fact, d.id);
          refresh();
          return;
        }
      }
    }
    let best = null,
      near = 30;
    for (const c of CONSTELLATIONS) {
      if (found(c.id)) continue;
      c.vectors.forEach((v, i) => {
        if (lit.has(c.id + i)) return;
        const p = screen(dome.direction(v)),
          d = Math.hypot(p.x - x, p.y - y);
        if (p.ok && d < near) {
          near = d;
          best = [c, i];
        }
      });
    }
    if (best) lightStar(...best);
    else
      status(
        hint ? `Tap the ringed stars to trace ${hint.name}.` : 'Tap the brighter stars to join a pattern, or ask for a hint.',
      );
  }
  function giveHint() {
    hint = next();
    if (!hint) return status('You have found every constellation above the horizon tonight.');
    aim = face(mid(hint));
    wantFov = 62;
    status(`Find ${hint.name}: tap each ringed star.`);
    refresh();
  }
  function toggleScope() {
    wantFov = wantFov < 40 ? 62 : 24;
    if (wantFov < 40) {
      const d = DEEP_SKY.filter((x) => !seen(x.id) && targetDir(x).y > 0.12)[0];
      if (d) {
        aim = face(targetDir(d));
        status(`Telescope out. Tap the circle around ${d.name}.`);
      } else status('Telescope out. Tap any circled object.');
    } else status('Back to the wide sky.');
    refresh();
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) moved = 0;
    pinch = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()],
        d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) wantFov = clamp((wantFov * pinch) / d, 18, 75);
      pinch = d;
      moved = 99;
      return;
    }
    moved += Math.hypot(dx, dy);
    if (moved < 6) return;
    aim = null;
    const k = ((fov / 180) * PI) / innerHeight;
    yaw += (dx * k) / Math.max(0.35, Math.cos(pitch));
    pitch = clamp(pitch + dy * k, 0.02, 1.5);
  });
  const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && moved < 6) tap(e.clientX, e.clientY);
  };
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    wantFov = clamp(wantFov * (1 + e.deltaY * 0.001), 18, 75);
    refresh();
  });
  q('[data-sg=hint]').onclick = giveHint;
  q('[data-sg=scope]').onclick = toggleScope;
  q('[data-sg=done]').onclick = () => api.exit();
  q('.sg-card button').onclick = closeCard;

  function draw() {
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(innerWidth * dpr) || canvas.height !== Math.round(innerHeight * dpr)) {
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.textAlign = 'center';
    for (const c of CONSTELLATIONS) {
      const done = found(c.id),
        pts = c.vectors.map((v) => screen(dome.direction(v)));
      if (!pts.some((p) => p.ok && p.x > -80 && p.x < innerWidth + 80 && p.y > -80 && p.y < innerHeight + 80)) continue;
      ctx.lineWidth = 1.6;
      for (const [a, b] of c.lines) {
        if (!done && !(lit.has(c.id + a) && lit.has(c.id + b))) continue;
        if (!pts[a].ok || !pts[b].ok) continue;
        ctx.strokeStyle = done ? 'rgba(150,196,255,.42)' : 'rgba(255,220,160,.95)';
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }
      pts.forEach((p, i) => {
        if (!p.ok || done) return;
        if (lit.has(c.id + i)) {
          ctx.fillStyle = 'rgba(255,222,160,.95)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4, 0, PI * 2);
          ctx.fill();
        } else if (hint === c) {
          ctx.strokeStyle = 'rgba(255,214,150,.85)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 11 + Math.sin(t * 4 + i) * 2.5, 0, PI * 2);
          ctx.stroke();
        }
      });
      if (done) {
        const m = screen(mid(c));
        if (m.ok) {
          ctx.font = '600 13px system-ui';
          ctx.fillStyle = 'rgba(196,219,255,.85)';
          ctx.fillText(c.name, m.x, Math.max(...pts.map((p) => p.y)) + 24);
        }
      }
    }
    if (fov < 40)
      for (const d of DEEP_SKY) {
        const p = screen(targetDir(d));
        if (!p.ok) continue;
        ctx.strokeStyle = seen(d.id) ? 'rgba(150,196,255,.6)' : 'rgba(255,214,150,.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 24, 0, PI * 2);
        ctx.stroke();
        ctx.font = '600 13px system-ui';
        ctx.fillStyle = '#ffe3b6';
        ctx.fillText(d.name, p.x, p.y + 44);
      }
    // Compass along the bottom
    ctx.font = '700 13px system-ui';
    for (const [n, a] of [
      ['N', 0],
      ['NE', -PI / 4],
      ['E', -PI / 2],
      ['SE', (-3 * PI) / 4],
      ['S', PI],
      ['SW', (3 * PI) / 4],
      ['W', PI / 2],
      ['NW', PI / 4],
    ]) {
      const d = Math.atan2(Math.sin(yaw - a), Math.cos(yaw - a)),
        x = innerWidth / 2 + (d / ((fov * cam.aspect) / 180 / 2) / PI) * innerWidth * 0.5;
      if (x < 20 || x > innerWidth - 20) continue;
      ctx.fillStyle = n.length === 1 ? 'rgba(255,226,180,.9)' : 'rgba(200,214,235,.55)';
      ctx.fillText(n, x, innerHeight - 92);
    }
    if (keyboardUsed) {
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(innerWidth / 2, innerHeight / 2, 13, 0, PI * 2);
      ctx.stroke();
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(190,215,255,${flash * 0.14})`;
      ctx.fillRect(0, 0, innerWidth, innerHeight);
    }
  }
  let keyboardUsed = false;

  function autopilot(dt) {
    autoWait -= dt;
    if (autoWait > 0) return;
    if (card) {
      closeCard();
      autoWait = 0.5;
      if (state().stars.length % 3 === 0) api.exit(true);
      return;
    }
    if (!hint) {
      if (!next()) return api.exit(true);
      giveHint();
      autoWait = 1.4;
      return;
    }
    const i = hint.vectors.findIndex((_, k) => !lit.has(hint.id + k));
    if (i >= 0) lightStar(hint, i);
    autoWait = card ? 4.5 : 0.4;
  }

  const api = {
    get active() {
      return active;
    },
    enter(at) {
      active = true;
      eye.copy(at);
      yaw = 0.35;
      pitch = 0.85;
      fov = wantFov = 62;
      hint = null;
      aim = null;
      lit = new Set();
      keyboardUsed = false;
      autoWait = 1.2;
      dome.meteor.rate = 9;
      dome.meteor.next = 5;
      closeCard();
      ui.hidden = false;
      status('Drag to explore the sky. Tap stars to join them into constellations.');
      refresh();
    },
    exit(quiet = false) {
      if (!active) return;
      active = false;
      ui.hidden = true;
      pointers.clear();
      dome.meteor.rate = 22;
      cam.fov = 58;
      cam.updateProjectionMatrix();
      onExit(quiet);
    },
    press() {
      keyboardUsed = true;
      tap(innerWidth / 2, innerHeight / 2);
    },
    hint: giveHint,
    scope: toggleScope,
    update(dt, x, y, auto) {
      t += dt;
      flash = Math.max(0, flash - dt);
      if (Math.abs(x) + Math.abs(y) > 0.1) {
        keyboardUsed = true;
        aim = null;
        yaw -= (x * dt * fov) / 45 / Math.max(0.35, Math.cos(pitch));
        pitch = clamp(pitch + (y * dt * fov) / 60, 0.02, 1.5);
      }
      if (aim) {
        const k = 1 - Math.exp(-dt * 4),
          d = Math.atan2(Math.sin(aim.yaw - yaw), Math.cos(aim.yaw - yaw));
        yaw += d * k;
        pitch = mix(pitch, aim.pitch, k);
        if (Math.abs(d) < 0.004) aim = null;
      }
      fov = mix(fov, wantFov, 1 - Math.exp(-dt * 6));
      cam.fov = fov;
      cam.updateProjectionMatrix();
      cam.position.copy(eye);
      cam.lookAt(eye.x - Math.sin(yaw) * Math.cos(pitch), eye.y + Math.sin(pitch), eye.z - Math.cos(yaw) * Math.cos(pitch));
      cam.updateMatrixWorld();
      dome.uniforms.zoom.value = clamp(62 / fov, 1, 1.7);
      if (card?.drawing) drawEyepiece(lensCtx, card.drawing, t);
      if (card && t > card.until) closeCard();
      if (auto) autopilot(dt);
      draw();
    },
  };
  return api;
}
