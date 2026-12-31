// Security at the front door: lanes with real lines. Everybody arriving joins the shortest one,
// and so do you: one press walks you to the back of it, up to the scanner and through.
import * as T from 'three';
import { npc } from './people.js';
import { few } from './crowd.js';
import { cv, ctex } from './arena.js';
import { pickOne } from './shift.js';

export const LANE = [-3.4, 0, 3.4];
const SCAN = -1.6,
  FRONT = -2.45,
  GAP = 0.82,
  PACE = 3.1; // seconds a person takes at the scanner
const slot = i => FRONT - i * GAP;
const SAY = ['“Bag on the table, please”', '“Phone and keys in the tray”', '“Arms out for me”'];

export class Lanes {
  // staff: which lane is kept for people who work here, if any.
  constructor(app, v, staff = -1) {
    Object.assign(this, { app, v, staff, seed: 700 + Math.floor(Math.random() * 40), next: 1 });
    const pre = ['pre', 'setup'].includes(app.day.phase || app.phase),
      n = pre ? [5, 2, 3] : [1, 0, 1],
      k = few(app, 10) / 10;
    // Never the same lane that is quickest.
    const r = Math.floor(Math.random() * 3);
    this.max = pre ? 6 : 2;
    this.L = LANE.map((x, i) => {
      const l = { x, i, q: [], t: 1 + Math.random() * PACE };
      this.board(l);
      if (i !== staff) for (let j = 0; j < Math.max(pre ? 1 : 0, Math.round(n[(i + r) % 3] * Math.max(0.5, k))); j++) this.add(l, slot(j));
      return l;
    });
    const m = new T.MeshBasicMaterial({ color: 0x3cff8a, transparent: true, opacity: 0.85 });
    this.mark = new T.Mesh(new T.RingGeometry(0.36, 0.48, 40).rotateX(-Math.PI / 2), m);
    this.mark.position.y = 0.02;
    v.group.add(this.mark);
    this.draw();
  }
  add(l, z = -9.9) {
    const a = npc(this.seed++);
    a.at(z < -9 ? 0 : l.x, z, 0);
    this.v.group.add(a.root);
    l.q.push(a);
    a.play('phone', {}, true);
    a.on = z > -9 ? l.q.length - 1 : -1;
  }
  // Fewest people first; the nearest of those if there is a tie.
  shortest(from = 0, open = 1) {
    return this.L.filter(l => l.i !== this.staff || !open).sort((a, b) => a.q.length - b.q.length || Math.abs(a.x - from) - Math.abs(b.x - from))[0];
  }
  board(l) {
    const [c, x] = cv(512, 150);
    l.c = x;
    l.tex = ctex(c);
    // Readable from both sides of the scanner.
    const mat = new T.MeshBasicMaterial({ map: l.tex });
    for (const s of [0, 1]) {
      const m = new T.Mesh(new T.PlaneGeometry(2.05, 0.6).rotateY(s * Math.PI), mat);
      m.position.set(l.x, 2.72, SCAN + (s ? -0.24 : 0.24));
      this.v.group.add(m);
    }
  }
  draw() {
    const s = this.shortest(this.me ? this.me.w.x : 0);
    for (const l of this.L) {
      const n = l.q.length,
        me = this.me?.l === l,
        staff = l.i === this.staff,
        best = l === s && !this.me,
        k = [n, me, best].join();
      if (l.k === k) continue;
      l.k = k;
      const x = l.c;
      x.fillStyle = staff ? '#2b4f86' : best || me ? '#157a42' : '#1a1f28';
      x.fillRect(0, 0, 512, 150);
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = '900 62px system-ui';
      x.fillText(staff ? 'STAFF ONLY' : me ? 'YOUR LINE' : best ? 'SHORTEST LINE' : `LANE ${l.i + 1}`, 256, 50, 490);
      x.font = '700 42px system-ui';
      x.fillStyle = '#ffe08a';
      x.fillText(staff ? 'BADGE READY' : n ? `${n} in line  ·  about ${Math.max(5, Math.round((n * PACE) / 5) * 5)} s` : 'No wait', 256, 113, 490);
      l.tex.needsUpdate = true;
    }
  }
  // ---- you
  // Where the back of the shortest line is right now.
  get tail() {
    const l = this.shortest(this.w?.x || 0);
    return { l, x: l.x, z: Math.max(-9.4, slot(l.q.length)) };
  }
  join(w) {
    if (this.me || w.cleared) return;
    const l = this.shortest(w.x);
    this.me = { l, w, ahead: [...l.q] };
    w.slow = 0.5;
    w.au.click();
    w.ui.toast(l.q.length ? `Shortest line: ${l.q.length} ahead of you` : 'No line here: straight to the scanner', 'good');
  }
  leave() {
    if (!this.me) return;
    this.me.w.slow = 0;
    this.me.w.goal2 = null;
    this.me = null;
  }
  get ahead() {
    const m = this.me;
    return m ? m.ahead.filter(a => m.l.q.includes(a)).length : 0;
  }
  // The lane this person is walking up to is taken, and they did not wait.
  stops(w) {
    const l = this.L.reduce((a, b) => (Math.abs(b.x - w.x) < Math.abs(a.x - w.x) ? b : a));
    return !w.cleared && w.role === 'fan' && !this.me && l.q.length > 0;
  }
  step(dt) {
    const m = this.me,
      w = m.w,
      I = this.app.input.move,
      ahead = this.ahead,
      z = m.go ? 1 : slot(ahead),
      side = Math.abs(m.l.x - w.x) > 0.3 && !m.go;
    // Changed your mind? Walk off.
    m.push = Math.hypot(I.x, I.y) > 0.4 ? (m.push || 0) + dt : 0;
    if (m.push > 0.45 && !m.go) {
      this.leave();
      return w.ui.toast('You left the line');
    }
    // Along the back wall first, so nobody walks through the ropes or the people waiting.
    const to = side ? [m.l.x, w.z > -8.5 ? w.z - 1 : -9] : [m.l.x, z],
      d = Math.hypot(m.l.x - w.x, z - w.z);
    if (side && w.z > -8.5) to[0] = w.x;
    if (d > 0.13) w.goal2 = { x: to[0], z: to[1], t: 0 };
    else {
      w.goal2 = null;
      w.me.yaw = 0;
      if (ahead && w.actT <= 0) w.act(pickOne(['phone', 'fold', 'hips']), 4);
    }
    if (!m.go && !ahead && d < 0.2) {
      if (!m.t) {
        w.ui.toast(pickOne(SAY));
        w.act('armsout', 1.5);
      }
      m.t = (m.t || 0) + dt;
      this.v.light?.(m.l.i, 1);
      if (m.t > 1.5) {
        m.go = 1;
        this.v.light?.(m.l.i, 0);
      }
    }
    if (m.go && w.z > 0.5) this.leave();
  }
  update(dt) {
    const m = this.me;
    if (m) this.step(dt);
    for (const l of this.L) {
      // One at a time through the scanner; you take your turn like everybody else.
      const a = l.q[0],
        mine = m?.l === l && !m.ahead.some(q => l.q.includes(q));
      if (a && !mine && a.on === 0 && !a.path.length && (l.t -= dt) < 0) {
        l.t = PACE * (0.75 + Math.random() * 0.5);
        l.q.shift();
        a.a.stop();
        this.v.light?.(l.i, 0);
        (this.out ??= []).push(a);
        a.go(
          [
            [l.x, 0.2],
            [l.x * 0.35, 3.6],
          ],
          1.7,
          () => (a.off = 1),
        );
      } else if (a && a.on === 0 && !a.path.length) a.play(l.t < 1.4 ? 'armsout' : 'talk', {}, true);
      l.q.forEach((q, i) => {
        // Anybody who joined after you waits behind you.
        const j = i + (m?.l === l && !m.go && !m.ahead.includes(q) ? 1 : 0);
        if (q.on !== j) {
          q.on = j;
          q.a.stop();
          const z = slot(j),
            p = q.root.position;
          q.go(
            Math.abs(p.x - l.x) > 0.3
              ? [
                  [l.x, -8.9],
                  [l.x, z],
                ]
              : [[l.x, z]],
            1.6,
            () => (q.yaw = 0),
          );
        } else if (!q.path.length && i) {
          q.yaw = 0;
          q.play(['phone', 'fold', 'talk', 'hips'][(i + l.i) % 4], {}, true);
        }
        q.update(dt);
      });
    }
    this.out = this.out?.filter(a => {
      a.update(dt);
      if (a.off) a.dispose();
      return !a.off;
    });
    if ((this.next -= dt) < 0) {
      this.next = 2.2 + Math.random() * 2.4;
      const l = this.shortest();
      if (l && l.q.length < this.max && this.L.reduce((n, q) => n + q.q.length, 0) < this.cap) this.add(l);
    }
    const t = this.tail;
    this.mark.position.set(t.x, 0.02, t.z);
    this.mark.visible = !m && !!this.w && !this.w.cleared && this.w.role === 'fan';
    this.mark.scale.setScalar(1 + Math.sin(performance.now() / 180) * 0.08);
    this.draw();
  }
  get cap() {
    return { high: 12, med: 10, low: 6 }[this.app.q] || 10;
  }
  end() {
    this.leave();
    for (const l of this.L) {
      l.q.forEach(a => a.dispose());
      l.tex.dispose();
    }
    this.out?.forEach(a => a.dispose());
  }
}
