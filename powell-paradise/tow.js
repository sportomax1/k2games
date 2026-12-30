// Towed water sports: a friend drives a loop around the bay while you carve, jump and spin behind the boat.
import { T, V, PI, clamp, mix, world, splash, emit } from './world.js';
import { mats, cylinder, sphere, G, box, tube, pose } from './props.js';

const CENTRE = { x: 0, z: 74 },
  A = 34,
  B = 25,
  ROPE = 11,
  BUOYS = 10,
  WIDE = 4.4;
const point = (a) => V(CENTRE.x + Math.sin(a) * A, 0, CENTRE.z - Math.cos(a) * B);
const normal = (a) => V(Math.sin(a) / A, 0, -Math.cos(a) / B).normalize();
const angleOf = (p) => Math.atan2((p.x - CENTRE.x) / A, -(p.z - CENTRE.z) / B);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function buildCourse() {
  const list = [];
  for (let i = 0; i < BUOYS; i++) {
    const a = (i / BUOYS) * PI * 2 + 0.45,
      side = i % 2 ? 1 : -1,
      p = point(a).addScaledVector(normal(a), side * WIDE);
    const g = G(world.root, p.x, 0.1, p.z);
    sphere(0.32, 0.32, 0.32, i % 2 ? mats.kayak : mats.gold, 0, 0.1, 0, g);
    cylinder(0.03, 0.03, 0.8, mats.white, 0, 0.6, 0, g, 8);
    world.animated.push((t) => {
      g.position.y = 0.06 + 0.07 * Math.sin(t * 2 + i);
      g.rotation.z = 0.12 * Math.sin(t * 1.6 + i);
    });
    list.push({ a, side, g, flash: 0 });
  }
  return list;
}

export function createTow({ boat, player, kind, course, sfx, say, getState, report }) {
  const rider = G(player),
    rope = new T.Line(
      new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3)),
      new T.LineBasicMaterial({ color: 0xfff1cf }),
    );
  rope.frustumCulled = false;
  world.root.add(rope);
  let ring = null;
  if (kind === 'tubing') {
    ring = tube(world.root);
  } else for (const s of [-1, 1]) box(0.16, 0.035, 1.6, mats.kayak, s * 0.13, 0.02, -0.1, rider);
  let off = 0,
    vel = 0,
    y = 0,
    vy = 0,
    spin = 0,
    down = 0,
    heading = PI,
    speed = 0,
    streak = 0,
    lap = 0,
    lastAngle = angleOf(boat.position),
    airTime = 0,
    spray = 0;
  const pos = V();

  return {
    get heading() {
      return heading;
    },
    get speed() {
      return speed;
    },
    get laps() {
      return lap / (PI * 2);
    },
    position: pos,
    jump() {
      if (y > 0.02 || down > 0 || speed < 6) return;
      const wake = Math.abs(Math.abs(off) - 1.9) < 0.95;
      vy = wake ? 6.2 : 3.4;
      airTime = 0;
      spin = 0;
      if (wake) splash(pos.x, pos.z, 0.6);
      sfx.whoosh();
    },
    update(dt, x) {
      const b = boat.position,
        cruise = kind === 'tubing' ? 11.5 : 13;
      // The boat chases a point ahead of itself on the loop
      const target = point(angleOf(b) + 0.42),
        want = Math.atan2(-(target.x - b.x), -(target.z - b.z));
      heading += clamp(wrap(want - heading), -1, 1) * Math.min(1, dt * 2.4);
      speed = mix(speed, down > 0 ? 3 : cruise, 1 - Math.exp(-dt * 0.8));
      const fwd = V(-Math.sin(heading), 0, -Math.cos(heading)),
        right = V(-fwd.z, 0, fwd.x);
      b.addScaledVector(fwd, speed * dt);
      b.y = 0.05 + 0.05 * Math.sin(b.x * 0.4 + b.z * 0.3);
      boat.rotation.set(0.05 * Math.min(1, speed / 9), heading, clamp(wrap(want - heading), -0.5, 0.5) * 0.35);

      const grip = y > 0.02 ? 0.25 : 1;
      vel += (x * (kind === 'tubing' ? 17 : 25) * grip - off * 1.5 - vel * 1.9) * dt;
      off = clamp(off + vel * dt, -8.6, 8.6);
      vy -= 11 * dt;
      y += vy * dt;
      if (y > 0.02) {
        airTime += dt;
        if (kind !== 'tubing') spin += x * dt * 7.4;
      }
      if (y <= 0) {
        if (airTime > 0.35 && down <= 0) {
          const half = Math.round(Math.abs(spin) / PI),
            miss = Math.abs(Math.abs(spin) - half * PI);
          if (kind !== 'tubing' && miss > 1.05) {
            down = 1.5;
            streak = 0;
            splash(pos.x, pos.z, 2);
            sfx.splash(1.3);
            say('Wipeout! Straighten your spin before you land.');
          } else {
            const name = half ? `${half * 180}` : airTime > 0.9 ? 'Big wake jump' : 'Hop',
              pts = Math.round(airTime * 60 + half * 80);
            streak += pts;
            splash(pos.x, pos.z, 0.7);
            sfx.splash(0.5);
            say(`${name}! +${pts} style`);
            report({ trick: name, spin: half * 180, style: streak });
          }
        }
        y = 0;
        vy = 0;
        airTime = 0;
        spin = mix(spin, Math.round(spin / PI) * PI, Math.min(1, dt * 10));
      }
      // Tubes bounce over the wake by themselves
      if (kind === 'tubing' && y === 0 && Math.abs(Math.abs(off) - 1.9) < 0.3 && Math.abs(vel) > 4.5) {
        vy = 2.6 + Math.abs(vel) * 0.32;
        airTime = 0;
      }
      down = Math.max(0, down - dt);
      pos
        .copy(b)
        .addScaledVector(fwd, -Math.sqrt(ROPE * ROPE - off * off * 0.4))
        .addScaledVector(right, off);
      const sink = down > 0 ? -0.95 : 0,
        chop = 0.04 * Math.sin(world.night + pos.x + pos.z);
      const lean = clamp(vel * 0.075, -0.65, 0.65);
      if (ring) {
        ring.position.set(pos.x, 0.03 + y + chop, pos.z);
        ring.rotation.set(-0.12 - vy * 0.03, heading, -lean * 0.45);
        player.position.set(pos.x, y + chop - 0.32, pos.z).addScaledVector(fwd, -0.18);
        player.rotation.set(0, heading, -lean * 0.45);
        pose(player, { arm: [1.1, 1.1], elbow: [0.5, 0.5], leg: [1.5, 1.5], knee: [0.3, 0.3], lean: -0.35 });
      } else {
        player.position.set(pos.x, 0.05 + y + sink + chop, pos.z);
        player.rotation.order = 'YXZ';
        player.rotation.set(0.12, heading - spin, -lean);
        const c = y > 0.02 ? 0.9 : 0.45;
        pose(player, { arm: [1.35, 1.35], elbow: [0.15, 0.15], leg: [c, c], knee: [c * 1.5, c * 1.5], lean: 0.1, spread: 0.02 });
      }
      const h = V(0, ring ? 0.35 : 1.25 + sink, ring ? -0.6 : -0.5)
        .applyEuler(player.rotation)
        .add(player.position);
      if (ring)
        h.copy(ring.position)
          .add(V(0, 0.2, 0))
          .addScaledVector(fwd, 0.7);
      const stern = b
        .clone()
        .addScaledVector(fwd, -0.2)
        .add(V(0, 2.2, 0));
      rope.geometry.attributes.position.setXYZ(0, stern.x, stern.y, stern.z);
      rope.geometry.attributes.position.setXYZ(1, h.x, h.y, h.z);
      rope.geometry.attributes.position.needsUpdate = true;
      rope.visible = down <= 0;

      spray -= dt;
      if (y === 0 && spray < 0 && speed > 6 && down <= 0) {
        spray = 0.012;
        const s = Math.sign(vel) || 1,
          power = Math.min(1, Math.abs(vel) / 9);
        emit(
          V(pos.x, 0.08, pos.z),
          right
            .clone()
            .multiplyScalar(s * (1 + power * 4))
            .addScaledVector(fwd, 2)
            .add(V(0, 0.6 + power * 3 * Math.random(), 0)),
          {
            life: 0.6,
            size: 0.05 + power * 0.1 * Math.random(),
            color: 0xe9f7f5,
            gravity: 6,
          },
        );
      }

      // Slalom buoys count when you ride around their outside edge
      const a = angleOf(pos),
        before = lastAngle;
      lastAngle = a;
      if (Math.abs(b.z - CENTRE.z) < B + 8) lap += Math.max(0, wrap(a - before));
      for (const o of course) {
        if (o.flash > 0) {
          o.flash -= dt;
          o.g.scale.setScalar(1 + Math.max(0, o.flash) * 0.9);
        }
        if (!(wrap(o.a - before) >= 0 && wrap(o.a - a) < 0 && wrap(a - before) > 0 && wrap(a - before) < 1)) continue;
        const d = pos.clone().sub(point(o.a)).dot(normal(o.a)) * o.side;
        if (d > WIDE - 0.9) {
          streak += 25;
          const s = getState();
          s.buoys = (s.buoys || 0) + 1;
          this.run = (this.run || 0) + 1;
          o.flash = 0.8;
          sfx.pluck(Math.min(14, this.run + 2));
          say(`${this.run} buoy${this.run === 1 ? '' : 's'} in a row`);
          report({ buoys: this.run, style: streak });
        } else this.run = 0;
      }
      const s = getState();
      s.style = Math.max(s.style || 0, streak);
    },
    dispose() {
      world.root?.remove(rope);
      if (ring) world.root?.remove(ring);
      player.remove(rider);
      player.rotation.order = 'XYZ';
      player.rotation.set(0, 0, 0);
      course.forEach((o) => o.g.scale.setScalar(1));
    },
  };
}
