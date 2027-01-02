// The people walking the concourse and the top of the upper deck: they queue at the stands, head down to their section,
// ride the escalators, take the stairs and come back out again, so the building always looks like it is going somewhere.
// Rules only, so it runs in Node; halls.js draws them as one instanced mesh per floor.
import * as V from './venue.js';
const { PI, abs, sin, cos, atan2, min, max, round, hypot } = Math, wrap = v => v - round(v), lerp = (a, b, t) => a + (b - a) * t;

export class Crowd {
  constructor(lv, n, rnd = Math.random, stands = []) {
    this.lv = lv; this.rnd = rnd; this.y = V.FLOOR_Y[lv]; this.L = [];
    const up = lv === 'upper', R = lv === 'hall' ? V.HALL : null;
    this.lane = up ? [29.3, 29.6] : [R.a + 1.6, R.b - 3.3]; // where people walk, between the section doors and the escalators
    this.doors = up ? Array.from({ length: V.AISLES }, (_, k) => ({ t: V.aisleT(k), off: 28.6 })) : V.PORTS.map(k => ({ t: V.aisleT(k), off: R.a + .25 })); // down to the seats
    this.stands = up ? [] : stands.map(t => ({ t, off: R.b - 2.35 }));
    this.on = V.RIDES.filter(l => l.a === lv && l.kind !== 'elevator' && l.well !== 4); this.off = V.RIDES.filter(l => l.b === lv && l.kind !== 'elevator' && l.well !== 4); // ways up or down from here, ways in
    for (let i = 0; i < n; i++) { const q = { s: .92 + rnd() * .16, x: 0, y: this.y, z: 0, face: 0, walk: 0, vis: 1 }; this.L.push(q); this.wander(q, rnd(), lerp(...this.lane, rnd())); }
  }
  r(a, b) { return a + this.rnd() * (b - a); }
  pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  put(q, t, off) { q.t = t; q.off = off; const p = V.path(t, off); q.x = p[0]; q.z = p[1]; q.y = this.lv === 'upper' ? V.height('upper', p[0], p[1]) : this.y; }
  wander(q, t, off) { this.put(q, t, off); q.st = 'walk'; q.vis = 1; this.next(q); }
  next(q) { // what this person is doing next
    const r = this.rnd(), up = this.lv === 'upper';
    if (this.stands.length && r < .34) q.go = { ...this.pick(this.stands), act: 'queue' };
    else if (r < (up ? .45 : .62)) q.go = { ...this.pick(this.doors), act: 'seat' };
    else if (r < (up ? .72 : .8) && this.on.length) { const l = this.pick(this.on), u = V.unpath(l.in.x, l.in.z); q.go = { t: u.t, off: u.off, act: 'ride', l }; }
    else q.go = { t: q.t + this.r(-.12, .12), off: lerp(...this.lane, this.rnd()), act: 'walk' };
    q.lane = lerp(...this.lane, this.rnd()); q.v = this.r(1.1, 1.9); q.walk = 1;
  }
  back(q) { // somebody comes out: up from the seats, or off an escalator or out of a stairwell
    if (this.off.length && this.rnd() < .45) { const l = this.pick(this.off); q.st = 'arrive'; q.l = l; q.k = l.dur - l.tB; q.vis = 1; q.walk = l.kind !== 'escalator' ? 1 : 0; return; }
    const d = this.pick(this.doors); this.wander(q, d.t, d.off);
  }
  step(dt) { for (const q of this.L) this.move(q, dt); }
  move(q, dt) {
    if (q.st === 'gone') { if ((q.wait -= dt) <= 0) this.back(q); return; }
    if (q.st === 'queue') { q.walk = 0; if ((q.wait -= dt) <= 0) { q.st = 'walk'; this.next(q); } return; }
    if (q.st === 'ride' || q.st === 'arrive') { // on the escalator or in the stairwell door, the same way a worker goes (venue.along)
      const l = q.l; q.k += dt; const p = V.along(l, q.k); if (q.st === 'ride' ? p.lv !== this.lv || p.hidden || q.k >= l.tA : q.k >= l.dur) { if (q.st === 'ride') { q.st = 'gone'; q.vis = 0; q.wait = this.r(2, 9); } else { const u = V.unpath(l.out.x, l.out.z); this.wander(q, u.t, u.off); } return; }
      q.x = p.x; q.y = p.y; q.z = p.z; if (p.moving) q.face = p.face; q.walk = l.kind !== 'escalator' || p.flat ? 1 : 0; return;
    }
    const g = q.go, around = V.around(q.off), ds = wrap(g.t - q.t) * around, far = abs(ds) > 1.2, want = far ? q.lane : g.off, dOff = want - q.off, step = q.v * dt;
    if (far) { const a = min(step, abs(ds)); q.t += Math.sign(ds) * a / around; q.off += Math.sign(dOff) * min(abs(dOff), step * .5); }
    else { const d = hypot(ds, dOff) || 1, a = min(step, d); q.t += ds / d * a / around; q.off += dOff / d * a; if (d < .35) return this.arrive(q); }
    const x0 = q.x, z0 = q.z; this.put(q, q.t, q.off); if (hypot(q.x - x0, q.z - z0) > 1e-4) q.face = atan2(q.x - x0, q.z - z0);
  }
  arrive(q) {
    const a = q.go.act; if (a === 'queue') { q.st = 'queue'; q.wait = this.r(2.5, 8); const n = V.path(q.t, 20)[2]; q.face = atan2(cos(n), sin(n)); return; }
    if (a === 'seat') { q.st = 'gone'; q.vis = 0; q.wait = this.r(1, 7); return; }
    if (a === 'ride') { q.st = 'ride'; q.l = q.go.l; q.k = 0; return; }
    this.next(q);
  }
}
