// The business office: four departments, each with a desk, a price board and a pile of stock.
import * as T from 'three';
import { Venue, M, rbox, add, sign, room, glow } from './venues.js';
import { panel } from './station.js';
import { nick } from './data.js';

export const DEPT = [
  {
    k: 'tickets',
    n: 'Tickets',
    i: '🎟️',
    fair: 48,
    cost: 6,
    step: 4,
    cap: 400,
    unit: 'seats',
    c: 0x2b4f86,
    w: { pre: 1.3, live1: 0.8, half: 0.5, live2: 0.6, post: 0.7 },
  },
  {
    k: 'food',
    n: 'Food',
    i: '🍔',
    fair: 10,
    cost: 3,
    step: 1,
    cap: 260,
    unit: 'meals',
    c: 0xb9382c,
    w: { pre: 0.9, live1: 1, half: 1.6, live2: 0.9, post: 0.7 },
  },
  {
    k: 'parking',
    n: 'Parking',
    i: '🅿️',
    fair: 24,
    cost: 2,
    step: 2,
    cap: 300,
    unit: 'bays',
    c: 0x4a5563,
    w: { pre: 1.3, live1: 0.7, half: 0.5, live2: 0.6, post: 1.2 },
  },
  {
    k: 'merch',
    n: 'Merch',
    i: '👕',
    fair: 40,
    cost: 14,
    step: 3,
    cap: 160,
    unit: 'items',
    c: 0x8a2f86,
    w: { pre: 0.9, live1: 0.8, half: 1.3, live2: 0.9, post: 1.5 },
  },
];
export class Office extends Venue {
  constructor(club, color, tv) {
    super(club);
    const g = this.group;
    room(g, 14, 10, 3.8, M(0x3b4049, 0.8), M(0x29303a, 0.9), -1.4);
    add(g, rbox(14, 0.5, 0.05, 0.02), M(color, 0.6), 0, 3.3, -6.35);
    const s = sign([nick(club) + ' BUSINESS OFFICE'], 4.6, 0.5, '#' + color.toString(16).padStart(6, '0'));
    s.position.set(0, 3.3, -6.3);
    g.add(s);
    for (const x of [-3.6, 0, 3.6]) add(g, rbox(1.6, 0.05, 0.4, 0.02), glow(0xfff1d6, 2), x, 3.75, -2);
    this.desks = DEPT.map((d, i) => {
      const x = -4.5 + i * 3,
        q = new T.Group();
      q.position.set(x, 0, -3.6);
      add(q, rbox(2.2, 0.08, 0.8, 0.02), M(0x8a6238, 0.5), 0, 0.78, 0);
      for (const lx of [-0.95, 0.95]) add(q, rbox(0.08, 0.76, 0.7, 0.02), M(0x23282f, 0.5), lx, 0.38, 0);
      const p = panel(2, 1.35, 260);
      add(q, rbox(2.1, 1.45, 0.08, 0.02), M(0x14181f, 0.4, 0.4), 0, 1.75, -0.36);
      p.m.position.set(0, 1.75, -0.31);
      q.add(p.m);
      add(q, rbox(2.2, 0.03, 0.82, 0.01), M(d.c, 0.5), 0, 0.735, 0);
      // stock, as crates on the floor beside the desk
      const st = [];
      for (let c = 0; c < 6; c++)
        st.push(
          add(q, rbox(0.34, 0.26, 0.34, 0.02), M(0xb98a55, 0.8), 1.32 + (c % 2) * 0.02, 0.13 + (c % 3) * 0.27, -0.2 + Math.floor(c / 3) * 0.38),
        );
      g.add(q);
      return { x, p, st };
    });
    const t = tv(1.9);
    t.position.set(0, 1.9, -6.2);
    t.visible = false;
    g.add(t);
    this.tvM = tv(1.5);
    this.tvM.position.set(-6.8, 2.2, -0.6);
    this.tvM.rotation.y = Math.PI / 2;
    g.add(this.tvM);
  }
}
