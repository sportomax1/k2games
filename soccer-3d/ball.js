// Ball flight, bounce, roll, woodwork and netting. SI units; x is pitch length, z width, y up.
export const F = { hl: 52.5, hw: 34, gw: 3.66, gh: 2.44, gd: 2.1, boxL: 16.5, boxW: 20.16, sixL: 5.5, sixW: 9.16, spot: 11, r: .11, post: .06 };
const R = F.r, G = 9.81, K = .5 * 1.2 * Math.PI * R * R / .43; // half rho A / m
const { hypot, abs, sign, min, max, sin, exp } = Math;
/** Net depth behind the goal line at height y (the net slopes in towards the top). */
export const netDepth = (y) => F.gd - 1.1 * min(1, max(0, y / F.gh));
export class Ball {
  constructor() { this.x = 0; this.y = R; this.z = 0; this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0; this.t = 0; this.knuckle = 0; this.seed = 0; this.net = 0; this.held = null; this.q = [0, 0, 0, 1]; }
  copy(b) { for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 't', 'knuckle', 'seed', 'net']) this[k] = b[k]; return this; }
  place(x, z, y = R) { this.x = x; this.y = y; this.z = z; this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0; this.knuckle = 0; this.net = 0; }
  kick(vx, vy, vz, wx = 0, wy = 0, wz = 0, knuckle = 0, seed = 0) { this.vx = vx; this.vy = vy; this.vz = vz; this.wx = wx; this.wy = wy; this.wz = wz; this.knuckle = knuckle; this.seed = seed; this.t = 0; this.held = null; this.net = 0; if (vy > .5 && this.y < R + .01) this.y = R + .012; }
  get speed() { return hypot(this.vx, this.vy, this.vz); }
  step(dt, env, on) {
    const s = this.speed; this.t += dt;
    // quadratic drag with the drag crisis: a fast ball slips through the air, then suddenly dies
    const rx = this.vx - env.wx, rz = this.vz - env.wz, a = hypot(rx, this.vy, rz), cd = .19 + .27 / (1 + exp((a - 13.5) * .75));
    const d = K * cd * a; let ax = -d * rx, ay = -d * this.vy, az = -d * rz;
    const w = hypot(this.wx, this.wy, this.wz);
    if (w > 1 && a > 2) { // Magnus lift, perpendicular to spin axis and flight
      const cl = 1 / (2 + a / (R * w)), m = K * cl * a / w;
      ax += m * (this.wy * this.vz - this.wz * this.vy); ay += m * (this.wz * this.vx - this.wx * this.vz); az += m * (this.wx * this.vy - this.wy * this.vx);
    }
    if (this.knuckle && this.y > R * 1.5 && a > 14) { // seam vortices on a spinless ball: irregular sideways and vertical buffeting
      const p = this.seed, q = this.t, n = this.knuckle * min(1, q * 5) * a * a * .0085;
      az += n * (sin(q * 11 + p) + .7 * sin(q * 19.7 + p * 2.3)); ay += n * .75 * (sin(q * 13.3 + p * 1.7) + .5 * sin(q * 23 + p));
    }
    const ground = this.y <= R + .004 && abs(this.vy) < .45;
    if (ground) {
      this.y = R; this.vy = 0;
      // slip at the contact patch drives spin and speed towards pure rolling
      const sx = this.vx + this.wz * R, sz = this.vz - this.wx * R, sl = hypot(sx, sz), mu = env.wet ? .28 : .5;
      if (sl > .02) { const f = min(mu * G, sl / dt * .28); ax -= f * sx / sl; az -= f * sz / sl; this.wz -= f * sx / sl * dt * 1.5 / R; this.wx += f * sz / sl * dt * 1.5 / R; }
      const h = hypot(this.vx, this.vz); if (h > 0) { const f = min(env.roll + h * .055, h / dt); ax -= f * this.vx / h; az -= f * this.vz / h; if (sl < .4) { this.wz = -this.vx / R; this.wx = this.vz / R; } }
      this.wy *= exp(-2.5 * dt);
    } else ay -= G;
    this.vx += ax * dt; this.vy += (ground ? 0 : ay) * dt; this.vz += az * dt;
    const px = this.x, pz = this.z;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    const sp = exp(-.18 * dt); this.wx *= sp; this.wy *= sp; this.wz *= sp;
    if (this.y < R && this.vy < 0) { // bounce, with spin gripping the turf
      const vn = -this.vy; this.y = R; const e = env.wet ? .5 : env.snow ? .36 : .62;
      if (vn > .5) {
        this.vy = vn * e; const sx = this.vx + this.wz * R, sz = this.vz - this.wx * R, sl = hypot(sx, sz) || 1, j = min((env.wet ? .22 : .42) * vn * (1 + e), sl * .29);
        this.vx -= j * sx / sl; this.vz -= j * sz / sl; this.wz -= j * sx / sl * 1.5 / R; this.wx += j * sz / sl * 1.5 / R; this.knuckle *= .3; on?.('bounce', vn);
      } else this.vy = 0;
    }
    this.goals(dt, px, pz, on);
    if (on) this.turn(dt);
    return s;
  }
  turn(dt) { // integrate orientation for the visible panels
    const [x, y, z, w] = this.q, h = dt * .5, a = this.wx, b = this.wy, c = this.wz;
    const X = x + h * (a * w + b * z - c * y), Y = y + h * (b * w + c * x - a * z), Z = z + h * (c * w + a * y - b * x), W = w - h * (a * x + b * y + c * z), l = hypot(X, Y, Z, W); this.q = [X / l, Y / l, Z / l, W / l];
  }
  rod(ax, ay, az, bx, by, bz, on) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, t = max(0, min(1, ((this.x - ax) * dx + (this.y - ay) * dy + (this.z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    const nx = this.x - ax - dx * t, ny = this.y - ay - dy * t, nz = this.z - az - dz * t, l = hypot(nx, ny, nz), q = R + F.post; if (l >= q || l < 1e-6) return;
    const vn = (this.vx * nx + this.vy * ny + this.vz * nz) / l; this.x += nx / l * (q - l); this.y += ny / l * (q - l); this.z += nz / l * (q - l);
    if (vn < 0) { const j = -1.66 * vn / l; this.vx += j * nx; this.vy += j * ny; this.vz += j * nz; this.wx *= .5; this.wy *= .5; this.wz *= .5; this.knuckle = 0; on?.('post', -vn); }
  }
  goals(dt, px, pz, on) {
    if (abs(this.x) < F.hl - .5) return; const s = sign(this.x), X = F.hl * s, P = F.gw + F.post, H = F.gh + F.post;
    if (abs(this.z) < P + .4 && this.y < H + .4) { this.rod(X, 0, P, X, H, P, on); this.rod(X, 0, -P, X, H, -P, on); this.rod(X, H, -P, X, H, P, on); }
    const o = abs(this.x) - F.hl;
    if (!this.net) {
      if (abs(px) <= F.hl && o > 0 && abs(this.z) < F.gw && this.y < F.gh) this.net = s;
      else if (o > .05 && o < netDepth(this.y) && this.y < F.gh + .1 && abs(this.z) < F.gw + .1 && abs(pz) >= F.gw) { this.z = sign(pz) * (F.gw + .1); this.vz = sign(pz) * abs(this.vz) * .15; this.vx *= .6; on?.('side', this.speed); }
      else if (o > 0 && o < 1.2 && abs(this.z) < F.gw && this.y > F.gh && this.y < F.gh + R && this.vy < 0) { this.vy = abs(this.vy) * .2; this.y = F.gh + R; }
      return;
    }
    const D = netDepth(this.y); let hit = 0;
    const pull = (pen, k) => { hit = max(hit, pen); return -pen * k; };
    if (o > D - R) { const q = o - D + R; this.vx += s * pull(q, 260) * dt; this.vy -= q * 20 * dt; if (q > .75) { this.x = s * (F.hl + D - R + .75); this.vx *= .2; } }
    if (abs(this.z) > F.gw - R) { const q = abs(this.z) - F.gw + R; this.vz += sign(this.z) * pull(q, 260) * dt; if (q > .5) this.vz *= .3; }
    if (this.y > F.gh - R && o > .15) { const q = this.y - F.gh + R; this.vy += pull(q, 240) * dt; if (q > .4) this.vy = min(0, this.vy); }
    if (hit > 0) { const k = exp(-dt * 11); this.vx *= k; this.vy *= k; this.vz *= k; this.wx *= k; this.wy *= k; this.wz *= k; if (!this.rippled) { this.rippled = true; on?.('net', this.speed); } } else if (o < .3) this.rippled = false;
    if (o < R && s * this.vx < 0) this.vx *= .9;
  }
}
const T = new Ball();
/** Fly a virtual ball until stop(ball) is true or time runs out. */
export function fly(b, env, tmax, stop, dt = 1 / 90) { T.copy(b); T.t = 0; for (let t = 0; t < tmax; t += dt) { T.step(dt, env); if (stop(T)) return T; } return null; }
const tmp = new Ball();
/** Launch velocity that carries the ball through (tx,ty,tz) at the given speed with the given spin. */
export function aim(b, tx, ty, tz, speed, w, env) {
  const D0 = hypot(tx - b.x, tz - b.z), ux = (tx - b.x) / D0, uz = (tz - b.z) / D0; let yaw = 0, el = Math.atan2(ty - b.y, D0) + min(.6, G * D0 / (speed * speed) * .55), v = [0, 0, 0];
  for (let i = 0; i < 7; i++) {
    const c = Math.cos(el), dx = ux * Math.cos(yaw) - uz * sin(yaw), dz = uz * Math.cos(yaw) + ux * sin(yaw); v = [dx * c * speed, sin(el) * speed, dz * c * speed];
    tmp.copy(b); tmp.kick(...v, ...w); const h = fly(tmp, env, 4, (q) => (q.x - b.x) * ux + (q.z - b.z) * uz >= D0); if (!h) { el += .06; continue; }
    const lat = (h.x - b.x) * -uz + (h.z - b.z) * ux; yaw -= lat / D0; el = max(-.35, min(1.1, el + (ty - h.y) / D0 * .9));
  }
  return v;
}
/** Lofted ball that comes down on (tx,tz) for a chosen elevation. */
export function loft(b, tx, tz, el, w, env) {
  const D0 = max(3, hypot(tx - b.x, tz - b.z)), ux = (tx - b.x) / D0, uz = (tz - b.z) / D0; let sp = Math.sqrt(G * D0 / sin(2 * el)) * 1.12, yaw = 0, v = [0, 0, 0];
  for (let i = 0; i < 7; i++) {
    const dx = ux * Math.cos(yaw) - uz * sin(yaw), dz = uz * Math.cos(yaw) + ux * sin(yaw), c = Math.cos(el) * sp; v = [dx * c, sin(el) * sp, dz * c];
    tmp.copy(b); tmp.kick(...v, ...w); const h = fly(tmp, env, 6, (q) => q.vy < 0 && q.y < .5); if (!h) break;
    const along = (h.x - b.x) * ux + (h.z - b.z) * uz, lat = (h.x - b.x) * -uz + (h.z - b.z) * ux; yaw -= lat / D0; sp = min(36, sp * Math.sqrt(D0 / max(1, along)) ** .9);
  }
  return v;
}
/** Speed a ground pass must leave with to arrive at `arrive` m/s after distance d. */
export function rollSpeed(d, arrive, env) { let v = max(1, arrive); for (let x = 0; x < d; x += .5) v += (env.roll + v * .055 + K * .3 * v * v) * .5 / v; return min(31, v * 1.06); }
