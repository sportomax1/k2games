// The big food stands: open kitchens standing on the concourse. Walk past and you see everything
// going on; work there and the concourse, the shoppers and the building stay around you.
import * as T from 'three';
import { Actor, npcSpec } from './people.js';
import { Kitchen } from './venues.js';
import { SHOPS, spotAt } from './concourse.js';
import { FRONTS, HALL, EATS } from './ring.js';

const Y = new T.Vector3(0, 1, 0);
// Where a stand is in the building. In its own coordinates +z is into the wall and +x along it.
export const eatsAt = n => {
  const p = spotAt(EATS.o, FRONTS[n], EATS.d);
  return new T.Matrix4().compose(new T.Vector3(p.x, HALL.y + 0.012, p.z), new T.Quaternion().setFromAxisAngle(Y, p.a), new T.Vector3(1, 1, 1));
};
export function stand(club, color, n = 0) {
  const s = SHOPS[n],
    v = new Kitchen(club, color, s);
  v.site = eatsAt(n);
  v.n = n;
  // Seen from behind and above: no roof in the picture, and the floor carries on under the camera.
  v.roof.visible = false;
  v.back = new T.Mesh(new T.PlaneGeometry(40, 16).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x5b626b, roughness: 0.6 }));
  v.back.position.set(0, -0.004, 11.9);
  v.group.add(v.back);
  return v;
}
// The same stand as part of the building, for everybody walking by.
export function eats(m, club, n) {
  const L = (m.eats ??= {});
  if (L[n]) return L[n];
  const v = (L[n] = stand(club, m.arena.color, n));
  v.site.decompose(v.group.position, v.group.quaternion, v.group.scale);
  v.roof.visible = true;
  v.back.visible = false;
  m.group.add(v.group);
  // Two cooks at it, whoever comes by.
  const top = m.arena.color,
    cook = (seed, x, z, yaw, act) => {
      const a = v.actor(
        new Actor({ ...npcSpec(seed), cache: 'cook' + seed, outfit: 'casual', top, bottom: 0x20242c, cap: seed % 2 ? 0xffffff : top }),
      );
      a.at(x, z, yaw).play(act);
    };
  cook(4 + n, -0.6, 2.82, Math.PI, 'serve');
  cook(7 + n, -3.5, 1.9, -Math.PI / 2, 'desk');
  return v;
}
// Somebody works at stand n: leave out the copy that belongs to the building.
export const eatsOff = (m, n) => {
  for (const k in m.eats) m.eats[k].group.visible = +k !== n;
};
// From behind the counter you look out over the stand: the seats and suites between the camera
// and the cooks step aside. The game on television still shows all of it.
export function shell(m, on) {
  const A = m.arena;
  if (on === !A.off) return;
  if (on) A.off.forEach(o => (o.visible = true));
  else
    (A.off = [A.inner, ...A.steps, ...A.group.children.filter(o => o !== A.hall && o !== A.glass)].filter(o => o.visible)).forEach(
      o => (o.visible = false),
    );
  if (on) A.off = null;
}
// A room that is really a corner of the building: move the building so that corner is at the middle.
export function around(m, v) {
  const g = m.group;
  if (v?.site) {
    new T.Matrix4().copy(v.site).invert().decompose(g.position, g.quaternion, g.scale);
    shell(m, false);
  } else if (g.position.lengthSq() || g.quaternion.w !== 1) {
    g.position.set(0, 0, 0);
    g.quaternion.identity();
    shell(m, true);
  }
  eatsOff(m, v?.site ? v.n : -1);
  g.updateMatrixWorld(true);
}
