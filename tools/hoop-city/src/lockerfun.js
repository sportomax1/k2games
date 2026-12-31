// Quick games in the locker room, played wherever you find them: walk up and start.
import * as T from 'three';
import { yard } from './amenities.js';
import { pickOne } from './shift.js';
import { add, rbox, cyl, M } from './venues.js';

const CART = { x: -2.6, z: 2, tz: -1.75 };
const cart = w => {
  const v = w.v;
  if (v.cart) return;
  const g = (v.cart = new T.Group());
  const side = M(0x2b4f86, 0.95);
  for (const s of [-1, 1]) {
    add(g, rbox(1, 0.6, 0.04, 0.02), side, 0, 0.42, s * 0.36);
    add(g, rbox(0.04, 0.6, 0.72, 0.02), side, s * 0.5, 0.42, 0);
    for (const q of [-1, 1]) add(g, cyl(0.05, 0.05, 0.04, 16), M(0x14171c, 0.6), s * 0.42, 0.05, q * 0.3, Math.PI / 2);
  }
  add(g, rbox(0.96, 0.03, 0.7, 0.01), side, 0, 0.14, 0);
  g.position.set(CART.x, 0, CART.tz);
  v.group.add(g);
};
const won = (w, big, sub) => {
  w.ui.big(big, sub, 1500);
  w.fun = (w.fun || 0) + 1;
};
export const LOCKER_FUN = [
  { x: CART.x, z: 1.7, r: 0.95, label: 'Toss towels into the laundry cart', do: w => (cart(w), yard(w, { ...CART, kind: 'towels' })) },
  {
    x: 4.6,
    z: -1.5,
    r: 1.1,
    label: 'Straighten your teammate’s poster',
    do(w) {
      const p = w.v.art?.[2],
        P = w.m.posters;
      w.ask(
        {
          k: 'steer',
          title: 'Keep the poster level',
          hold: 2.4,
          t: 14,
          move: x => p && (p.rotation.z = -x * 0.35),
        },
        ok => {
          if (p) p.rotation.z = ok ? 0 : 0.12;
          ok ? won(w, 'Dead level', `${P?.names[2] || 'Your teammate'} approves`) : w.ui.toast('It will do. Sort of', 'bad');
        },
      );
    },
  },
  {
    x: 1.7,
    z: 1.7,
    r: 0.95,
    label: 'Sign a stack of posters',
    do: w =>
      w.ask({ k: 'time', title: 'Sign as each poster slides past', label: 'Sign', n: 4, t: 12, pose: 'serve' }, ok =>
        ok ? won(w, 'All signed', 'Four fans are going to be very happy') : w.ui.toast('That one says “J”. Just “J”', 'bad'),
      ),
  },
  {
    x: 3.4,
    z: -0.2,
    r: 0.9,
    label: 'Race a teammate: lace up',
    do: w =>
      w.ask(
        {
          k: 'seq',
          title: 'Lace up before they do',
          moves: ['Loop', 'Cross', 'Pull', 'Knot'],
          poses: ['crouchwork', 'crouchwork', 'crouchwork', 'crouchwork'],
          // They want a rematch, and they have been practicing.
          n: 6 + Math.min(4, w.app.day.lace || 0),
          t: 6 + Math.min(4, w.app.day.lace || 0) * 0.7,
        },
        ok =>
          ok
            ? ((w.app.day.lace = (w.app.day.lace || 0) + 1), won(w, 'First!', pickOne(['Double knots', 'They are still on the left shoe'])))
            : w.ui.toast('They beat you by a knot', 'bad'),
      ),
  },
];
