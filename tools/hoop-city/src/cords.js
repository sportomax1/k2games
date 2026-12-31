// The net: a tube of cord that hangs from the ring, and is pushed about by a ball falling through.
import * as T from 'three';

const COLS = 16,
  ROWS = 7,
  LEN = 0.44,
  H = 1 / 120,
  BALL = 0.131,
  // A net narrows on the way down, so the ball has to squeeze through.
  R = j => [0.2286, 0.2, 0.172, 0.15, 0.134, 0.124, 0.12][j];

export class Net {
  constructor(mat) {
    const n = COLS * ROWS,
      vn = (COLS + 1) * ROWS;
    this.p = new Float32Array(n * 3);
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const a = (i / COLS) * 6.28319,
          k = (j * COLS + i) * 3;
        this.p[k] = Math.cos(a) * R(j);
        this.p[k + 1] = (-j / (ROWS - 1)) * LEN;
        this.p[k + 2] = Math.sin(a) * R(j);
      }
    this.q = this.p.slice();
    this.rest = this.p.slice();
    this.L = [];
    const tie = (a, b) => this.L.push([a * 3, b * 3, Math.hypot(...[0, 1, 2].map(c => this.p[a * 3 + c] - this.p[b * 3 + c]))]);
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const a = j * COLS + i,
          r = j * COLS + ((i + 1) % COLS);
        if (j) tie(a, r);
        if (j < ROWS - 1) {
          // Cord runs on the diagonal, as it is knotted.
          tie(a, r + COLS);
          tie(r, a + COLS);
        }
      }
    const g = (this.geo = new T.BufferGeometry()),
      uv = new Float32Array(vn * 2),
      nm = new Float32Array(vn * 3),
      ix = [];
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i <= COLS; i++) {
        const v = j * (COLS + 1) + i,
          a = (i / COLS) * 6.28319;
        uv.set([i / COLS, 1 - j / (ROWS - 1)], v * 2);
        nm.set([Math.cos(a), 0, Math.sin(a)], v * 3);
        if (j < ROWS - 1 && i < COLS) ix.push(v, v + 1, v + COLS + 1, v + 1, v + COLS + 2, v + COLS + 1);
      }
    this.a = new T.BufferAttribute(new Float32Array(vn * 3), 3);
    this.a.setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.a);
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setAttribute('normal', new T.BufferAttribute(nm, 3));
    g.setIndex(ix);
    this.mesh = new T.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.live = 0;
    this.acc = 0;
    this.write();
  }
  // k: how hard. vx, vz: which way the ball was travelling.
  drop(k = 1, vx = 0, vz = 0) {
    this.b = { x: 0, y: 0.06, z: 0, vx: vx * 0.25, vz: vz * 0.25, v: -3.1 * Math.min(1.9, k), k };
    this.live = 2.6;
  }
  kick(k, ax = 0) {
    this.live = Math.max(this.live, 1.6);
    for (let i = COLS * 3; i < this.p.length; i += 3) {
      const w = -this.p[i + 1] * k * 0.03;
      this.q[i] -= (Math.random() - 0.5) * w + ax * w;
      this.q[i + 1] -= Math.random() * w * 0.5;
      this.q[i + 2] -= (Math.random() - 0.5) * w;
    }
  }
  update(dt) {
    if (this.live <= 0) return;
    this.live -= dt;
    this.acc = Math.min(0.05, this.acc + dt);
    while (this.acc >= H) {
      this.acc -= H;
      this.step();
    }
    if (this.live <= 0) {
      this.p.set(this.rest);
      this.q.set(this.rest);
    }
    this.write();
  }
  step() {
    const { p, q, rest, L } = this,
      b = this.b,
      // Settles back to its hanging shape over the last part of the swing.
      pull = this.live < 0.8 ? 0.06 : 0.018;
    for (let i = COLS * 3; i < p.length; i++) {
      const v = (p[i] - q[i]) * 0.982;
      q[i] = p[i];
      p[i] += v + (rest[i] - p[i]) * pull - (i % 3 === 1 ? 9.81 * H * H * 0.35 : 0);
    }
    if (b) {
      b.v -= 9.81 * H * 0.4;
      b.y += b.v * H;
      b.x += b.vx * H;
      b.z += b.vz * H;
      b.vx *= 0.97;
      b.vz *= 0.97;
      for (let i = COLS * 3; i < p.length; i += 3) {
        const x = p[i] - b.x,
          y = p[i + 1] - b.y,
          z = p[i + 2] - b.z,
          d = Math.hypot(x, y, z);
        if (d < BALL && d > 1e-4) {
          const s = BALL / d - 1;
          p[i] += x * s;
          p[i + 1] += y * s + b.v * H * 0.55;
          p[i + 2] += z * s;
        }
      }
      if (b.y < -LEN - 0.16) {
        // Out of the bottom: the cords snap back up.
        for (let i = COLS * 3; i < p.length; i += 3) q[i + 1] -= (p[i + 1] / -LEN) ** 2 * 0.021 * Math.min(1.7, b.k);
        this.b = null;
      }
    }
    for (let n = 0; n < 3; n++)
      for (const [a, c, r] of L) {
        const x = p[c] - p[a],
          y = p[c + 1] - p[a + 1],
          z = p[c + 2] - p[a + 2],
          d = Math.hypot(x, y, z) || 1;
        // Cord pulls when tight and only just resists being pushed together.
        const s = ((d - r) / d) * (d > r ? 0.5 : 0.08),
          top = a < COLS * 3;
        if (!top) {
          p[a] += x * s;
          p[a + 1] += y * s;
          p[a + 2] += z * s;
        }
        const w = top ? 2 : 1;
        p[c] -= x * s * w;
        p[c + 1] -= y * s * w;
        p[c + 2] -= z * s * w;
      }
  }
  write() {
    const o = this.a.array;
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i <= COLS; i++) {
        const a = (j * COLS + (i % COLS)) * 3,
          v = (j * (COLS + 1) + i) * 3;
        o[v] = this.p[a];
        o[v + 1] = this.p[a + 1];
        o[v + 2] = this.p[a + 2];
      }
    this.a.needsUpdate = true;
  }
}
