// People with somewhere to be: visitors milling about a room, and lines that move up.
import { npc } from './people.js';
import { detour } from './walk.js';
import { pickOne } from './shift.js';

const LOOK = ['phone', 'talk', 'hips', 'drink', 'wave', 'clap', 'fold'];
// How many extra bodies this device can take, on a night this busy.
export const few = (app, hi) =>
  Math.max(1, Math.round(hi * ({ high: 1.1, med: 0.8, low: 0.35 }[app.q] ?? 0.8) * (0.5 + (app.day?.fill ?? 0.9) * 0.65)));

// Visitors who wander a room: walk somewhere, stop, look about, walk on.
export function mill(v, n, { box, blocks = [], seed = 300, over = () => ({}), acts = LOOK, v0 = 1.2 }) {
  const free = (x, z) => !blocks.some(([bx, bz, w, d]) => Math.abs(x - bx) < w / 2 + 0.45 && Math.abs(z - bz) < d / 2 + 0.45),
    any = () => {
      for (let i = 0; i < 20; i++) {
        const x = box[0] + 0.5 + Math.random() * (box[2] - box[0] - 1),
          z = box[1] + 0.5 + Math.random() * (box[3] - box[1] - 1);
        if (free(x, z)) return [x, z];
      }
      return [(box[0] + box[2]) / 2, box[3] - 0.6];
    },
    walk = (a, q, k = 0) => {
      const p = a.root.position,
        w = detour(blocks, p.x, p.z, ...q, box);
      a.a.stop();
      a.go([w], a.pace, () => ((w[0] === q[0] && w[1] === q[1]) || k > 7 ? rest(a) : walk(a, q, k + 1)));
    },
    rest = a => {
      a.wait = 1.5 + Math.random() * 5;
      a.play(pickOne(acts), {}, true);
    };
  const L = [...Array(n)].map((_, i) => {
    const a = v.actor(npc(seed + i * 7, over(i)));
    a.pace = v0 + Math.random() * 0.5;
    a.at(...any(), Math.random() * 6);
    a.wait = Math.random() * 2;
    return a;
  });
  (v.mills ??= []).push(dt => {
    for (const a of L) if (!a.path.length && (a.wait -= dt) < 0) ((a.wait = 99), walk(a, any()));
  });
  return L;
}

// The same line, living inside a room.
export function queue(v, n, at, off, o) {
  const L = new Line(v.group, n, at, off, o);
  (v.mills ??= []).push(dt => L.update(dt));
  (v.ends ??= []).push(() => L.end());
  return L;
}

// A line. at(i) says where the i-th person stands: { x, z, y, yaw }. off() is where they
// go once they have been served; they come round again at the back.
export class Line {
  constructor(group, n, at, off, { every = 3.4, seed = 500, over, act = 'phone' } = {}) {
    Object.assign(this, { at, off, every, act, t: every });
    this.L = [...Array(n)].map((_, i) => {
      const a = npc(seed + i * 11, over?.(i)),
        p = at(i);
      a.at(p.x, p.z, p.yaw, p.y || 0);
      group.add(a.root);
      a.k = i;
      return a;
    });
  }
  get n() {
    return this.L.filter(a => !a.left).length;
  }
  update(dt) {
    if ((this.t -= dt) < 0 && this.L.length) {
      this.t = this.every * (0.7 + Math.random() * 0.6);
      const a = this.L.shift(),
        q = this.off();
      this.L.push(a);
      a.left = 1;
      a.play('serve');
      a.go([[q.x, q.z]], 1.5, () => {
        a.left = 0;
        const p = this.at(this.L.length);
        a.root.position.set(p.x, p.y || 0, p.z);
        a.k = -1;
      });
    }
    let i = 0;
    for (const a of this.L) {
      if (!a.left) {
        const p = this.at(i);
        if (a.k !== i) {
          a.k = i;
          a.a.stop();
          a.go([[p.x, p.z]], 1.3, () => (a.yaw = p.yaw));
        } else if (!a.path.length) {
          a.yaw = p.yaw;
          a.play(i % 3 === 1 ? 'fold' : i ? this.act : 'talk', {}, true);
        }
        i++;
      }
      a.update(dt);
    }
  }
  end() {
    this.L.forEach(a => a.dispose());
    this.L = [];
  }
}
