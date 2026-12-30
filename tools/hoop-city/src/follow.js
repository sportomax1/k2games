// Followers: people or cars that trail behind whoever is leading them.
import { clamp } from './anim.js';
import { wrap } from './shift.js';

export class Trail {
  constructor(gap = 1) {
    this.gap = gap;
    this.p = [];
    this.list = [];
  }
  // Remember where the leader has been, one point every 10 cm.
  walk(x, z) {
    const a = this.p[0];
    if (!a || Math.hypot(a[0] - x, a[1] - z) > 0.1) {
      this.p.unshift([x, z]);
      if (this.p.length > 400) this.p.pop();
    }
  }
  at(i) {
    return this.p[Math.min(this.p.length - 1, Math.round(((i + 1) * this.gap) / 0.1))] || this.p[0];
  }
  // People: walk to the spot behind the leader.
  people(speed = 4) {
    this.list.forEach((a, i) => {
      const [x, z] = this.at(i),
        p = a.root.position,
        d = Math.hypot(x - p.x, z - p.z);
      if (d > 0.25) a.go([[x, z]], clamp(d * 2.4, 1.2, speed));
      else a.path = [];
    });
  }
  remove(a) {
    this.list = this.list.filter(q => q !== a);
  }
}
// Steer a car body towards a point. Returns the distance left.
export function drive(c, x, z, dt, vmax, park) {
  const p = c.position,
    dx = x - p.x,
    dz = z - p.z,
    d = Math.hypot(dx, dz);
  if (d < 0.08) return d;
  const want = Math.atan2(-dz, dx),
    turn = wrap(want - c.rotation.y),
    v = Math.min(vmax, d * 2.4 + (park ? 0.25 : 0)) * clamp(1.15 - Math.abs(turn) * 0.4, 0.3, 1);
  c.v = (c.v || 0) + (v - (c.v || 0)) * Math.min(1, dt * 4);
  if (d > 0.4) c.rotation.y += clamp(turn, -1, 1) * Math.min(1, dt * (1.2 + c.v * 0.55));
  const m = Math.min(d, c.v * dt),
    k = park || d < 1.2 ? 0 : 0.65;
  // Mostly along the nose of the car, so it turns rather than slides.
  p.x += (Math.cos(c.rotation.y) * k + (dx / d) * (1 - k)) * m;
  p.z += (-Math.sin(c.rotation.y) * k + (dz / d) * (1 - k)) * m;
  c.wheels.forEach(w => (w.rotation.z -= m / 0.35));
  return d;
}
