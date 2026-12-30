// Sets for the hands-on jobs: locker room, tunnel, tactics board, print shop,
// X-ray lane, control room and front office.
import * as T from 'three';
import { M, rbox, sign, glow, add, cyl, room, tiles, Venue } from './venues.js';
import { npc } from './people.js';
import { css, cv, ctex } from './arena.js';
import { teams, logo, nick, rosters } from './data.js';
import { shade } from './human.js';
import { panel, label, emoji } from './station.js';

const PI = Math.PI;
const std = (c, r = 0.6, m = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });

// ---- props --------------------------------------------------------------------
export const PROP = {
  bottle(color = 0x2f7fd0) {
    const g = new T.Group();
    add(
      g,
      new T.LatheGeometry(
        [
          [0, 0],
          [0.036, 0],
          [0.038, 0.02],
          [0.034, 0.07],
          [0.038, 0.12],
          [0.036, 0.155],
          [0.016, 0.185],
          [0.016, 0.2],
          [0, 0.2],
        ].map(p => new T.Vector2(...p)),
        32,
      ),
      std(0xbfe6ff, 0.12, 0, { transparent: true, opacity: 0.75 }),
    );
    add(g, cyl(0.0385, 0.0385, 0.055, 32, true), std(color, 0.5), 0, 0.095, 0);
    add(g, cyl(0.018, 0.018, 0.026, 20), std(0xffffff, 0.4), 0, 0.212, 0);
    return g;
  },
  ice() {
    const g = new T.Group();
    const b = add(g, new T.SphereGeometry(0.085, 30, 20), std(0x9fd8ff, 0.25, 0, { transparent: true, opacity: 0.9 }), 0, 0.045, 0);
    b.scale.set(1, 0.5, 0.85);
    for (let i = 0; i < 7; i++)
      add(
        g,
        rbox(0.032, 0.032, 0.032, 0.006),
        std(0xf2fbff, 0.1, 0, { transparent: true, opacity: 0.8 }),
        Math.cos(i * 1.9) * 0.045,
        0.055 + (i % 3) * 0.012,
        Math.sin(i * 1.9) * 0.035,
        i,
        i * 2,
        0,
      );
    add(g, cyl(0.022, 0.026, 0.02, 20), std(0x2b6cb0, 0.5), 0, 0.1, 0);
    return g;
  },
  towel(color = 0xffffff) {
    const g = new T.Group();
    for (let k = 0; k < 4; k++) add(g, rbox(0.2, 0.022, 0.15, 0.01), std(k === 1 ? color : 0xf6f6f2, 1), 0, 0.012 + k * 0.023, 0);
    return g;
  },
  tape() {
    const g = new T.Group();
    add(g, new T.TorusGeometry(0.045, 0.022, 14, 34), std(0xf3efe4, 0.9), 0, 0.03, 0, PI / 2).scale.set(1, 1, 1.4);
    add(g, cyl(0.03, 0.03, 0.05, 28, true), std(0xb08b5a, 0.8, 0, { side: T.DoubleSide }), 0, 0.03, 0);
    return g;
  },
  banana() {
    const g = new T.Group();
    const c = new T.CatmullRomCurve3(
      [
        [-0.085, 0.05, 0],
        [-0.045, 0.02, 0],
        [0, 0.012, 0],
        [0.045, 0.02, 0],
        [0.085, 0.055, 0],
      ].map(p => new T.Vector3(...p)),
    );
    add(g, new T.TubeGeometry(c, 30, 0.02, 12), std(0xf4cf3a, 0.6));
    add(g, cyl(0.006, 0.009, 0.03, 8), std(0x5a4a1c, 0.8), 0.092, 0.07, 0, 0, 0, -0.6);
    return g;
  },
};

// ---- locker room ----------------------------------------------------------------
export class Locker extends Venue {
  constructor(club, color, star) {
    super(club);
    const g = this.group;
    room(g, 11, 9, 3.6, new T.MeshStandardMaterial({ map: tiles('#3b4048', '#373c44', 8), roughness: 0.75 }), M(0x262c35, 0.9), -1);
    g.children[0].material.map.repeat.set(4, 4);
    for (let i = 0; i < 7; i++) {
      const x = -3.9 + i * 1.3;
      add(g, rbox(1.2, 2.4, 0.06, 0.02), M(shade(color, 0.55), 0.6), x, 1.25, -3.2);
      for (const s of [-0.6, 0.6]) add(g, rbox(0.05, 2.5, 0.62, 0.02), M(0x8c6a48, 0.5), x + s, 1.25, -2.95);
      add(g, rbox(1.2, 0.05, 0.62, 0.015), M(0x8c6a48, 0.5), x, 2.05, -2.95);
      add(g, rbox(1.2, 0.08, 0.7, 0.03), M(0x15191f, 0.7), x, 0.46, -2.85);
      const j = sign([String(rosters[club][i].number)], 0.55, 0.62, css(color));
      j.position.set(x, 1.5, -3.13);
      g.add(j);
      add(g, rbox(0.9, 0.03, 0.05, 0.01), glow(0xfff0d8, 2.2), x, 2.38, -2.75);
    }
    const s = sign([logo(teams[club][0]) + ' ' + nick(club)], 3, 0.55, css(color));
    s.position.set(0, 3.02, -5.4 + 2.35);
    g.add(s);
    add(g, rbox(2.4, 0.09, 0.5, 0.03), M(0x9a7550, 0.45), 0, 0.42, -1.1);
    for (const x of [-1, 1]) add(g, rbox(0.08, 0.42, 0.42, 0.02), M(0x20252d, 0.5), x, 0.2, -1.1);
    add(g, rbox(2.3, 0.05, 0.55, 0.02), M(0xe6e8eb, 0.3), 0, 0.74, 0.72);
    add(g, rbox(2.2, 0.05, 0.45, 0.02), M(color, 0.6), 0, 0.69, 0.72);
    for (const x of [-1, 1]) add(g, cyl(0.02, 0.02, 0.7, 12), M(0xc9ced6, 0.2, 0.9), x, 0.35, 0.72);
    this.star = this.actor(star);
    star.at(0, -1.02, 0);
    star.a.seated = true;
    star.a.seat = 0.5;
    star.play('sit');
    this.cam = { p: [0, 1.72, 2.55], l: [0, 0.92, -0.75], f: 50 };
    this.portK = 1.45;
  }
}
// ---- tunnel rail for autographs -----------------------------------------------
export class Tunnel extends Venue {
  constructor(club, color) {
    super(club);
    const g = this.group;
    room(g, 12, 10, 4, M(0x2f343c, 0.6), M(shade(color, 0.42), 0.85), -1.5);
    const s = sign(['PLAYERS ONLY PAST THIS POINT'], 5.4, 0.5, css(color));
    s.position.set(0, 3.2, -6.4);
    g.add(s);
    for (let i = -2; i <= 2; i++) add(g, rbox(1.4, 0.06, 0.3, 0.02), glow(0xfff1da, 2.4), i * 2.4, 3.9, -2.6);
    add(g, rbox(9, 0.09, 0.09, 0.03), M(0xc9ced6, 0.2, 0.9), 0, 1.04, -0.75);
    add(g, rbox(9, 0.86, 0.05, 0.02), M(color, 0.6), 0, 0.52, -0.75);
    this.fans = [];
    for (let i = 0; i < 9; i++) {
      const a = this.actor(npc(140 + i, i % 2 ? { top: color } : {}));
      a.at(-2.8 + (i % 5) * 1.4 + (i > 4 ? 0.7 : 0), -1.35 - (i > 4 ? 0.85 : 0), 0);
      a.play(['wave', 'clap', 'handsup', 'phone', 'clap'][i % 5]);
      this.fans.push(a);
    }
    this.cam = { p: [0, 1.62, 1.75], l: [0, 1.38, -0.8], f: 50 };
    this.portK = 1.55;
  }
}
// ---- tactics board ---------------------------------------------------------------
export class BoardRoom extends Venue {
  constructor(club, color, coach) {
    super(club);
    const g = this.group;
    room(g, 11, 9, 3.6, M(0x363b43, 0.85), M(0x2a313b, 0.9), -1);
    add(g, rbox(11, 0.5, 0.05, 0.02), M(color, 0.6), 0, 3.05, -5.45);
    this.b = panel(3.4, 2.05, 300, { lit: 1, rough: 0.3 });
    this.b.m.position.set(0, 1.58, -1.2);
    g.add(this.b.m);
    this.b.m.receiveShadow = true;
    const al = M(0xc9ced6, 0.25, 0.9);
    for (const y of [-1.05, 1.05]) add(g, rbox(3.52, 0.06, 0.07, 0.02), al, 0, 1.58 + y, -1.2);
    for (const x of [-1.73, 1.73]) add(g, rbox(0.06, 2.14, 0.07, 0.02), al, x, 1.58, -1.2);
    add(g, rbox(2.6, 0.03, 0.12, 0.01), al, 0, 0.5, -1.13);
    for (const x of [-1.5, 1.5]) add(g, cyl(0.025, 0.025, 0.55, 12), al, x, 0.27, -1.22);
    this.star = this.actor(coach);
    coach.at(-2.35, -0.95, 0.75);
    coach.play('talk');
    for (let i = 0; i < 2; i++) {
      const a = this.actor(npc(31 + i, { top: color, outfit: 'sport' }));
      a.at(2.35 + i * 0.6, -1 - i * 0.5, -0.8);
      a.play(i ? 'fold' : 'hips');
    }
    this.cam = { p: [0, 1.62, 1.95], l: [0, 1.56, -1.2], f: 50 };
    this.portK = 1.75;
  }
  // Board coordinates (0-1) to world.
  at(u, v, z = 0.03) {
    return new T.Vector3((u - 0.5) * 3.4, 1.58 + (v - 0.5) * 2.05, -1.2 + z);
  }
}
export function magnet(num, color, ink = '#fff', r = 0.095) {
  const [c, x] = cv(160, 160);
  x.fillStyle = css(color);
  x.fillRect(0, 0, 160, 160);
  x.strokeStyle = ink;
  x.globalAlpha = 0.8;
  x.lineWidth = 7;
  x.beginPath();
  x.arc(80, 80, 68, 0, 7);
  x.stroke();
  x.globalAlpha = 1;
  label(x, String(num), 80, 86, 84, ink);
  const g = new T.Group();
  const d = new T.Mesh(new T.CylinderGeometry(r, r * 1.04, 0.035, 44), [
    std(color, 0.4),
    new T.MeshStandardMaterial({ map: ctex(c), roughness: 0.35 }),
    std(color, 0.4),
  ]);
  d.rotation.set(PI / 2, PI / 2, 0, 'XYZ');
  d.castShadow = true;
  g.add(d);
  return g;
}
export function shirt(color, text, w = 0.86) {
  const p = panel(w, w * 0.98, 420, { lit: 1, clear: 1, rough: 0.95 }),
    { x, c } = p,
    W = c.width,
    H = c.height;
  x.clearRect(0, 0, W, H);
  x.beginPath();
  for (const [i, [a, b]] of [
    [0.3, 0.05],
    [0.42, 0.11],
    [0.58, 0.11],
    [0.7, 0.05],
    [0.98, 0.24],
    [0.87, 0.42],
    [0.76, 0.35],
    [0.76, 0.97],
    [0.24, 0.97],
    [0.24, 0.35],
    [0.13, 0.42],
    [0.02, 0.24],
  ].entries())
    x[i ? 'lineTo' : 'moveTo'](a * W, b * H);
  x.closePath();
  x.fillStyle = css(color);
  x.fill();
  x.strokeStyle = 'rgba(0,0,0,.35)';
  x.lineWidth = 4;
  x.stroke();
  if (text) label(x, text, W / 2, H * 0.72, 44, 'rgba(255,255,255,.5)');
  p.t.needsUpdate = true;
  p.m.rotation.x = -PI / 2;
  return p;
}
// ---- control room -----------------------------------------------------------------
export class ControlRoom extends Venue {
  constructor(club, color) {
    super(club);
    const g = this.group;
    room(g, 11, 9, 3.8, M(0x20262e, 0.8), M(0x1a2029, 0.9), -1);
    this.wall = panel(4.6, 1.35, 220);
    this.wall.m.position.set(0, 2.45, -2.6);
    g.add(this.wall.m);
    add(g, rbox(4.8, 1.5, 0.08, 0.03), M(0x0c0f13, 0.4), 0, 2.45, -2.66);
    // sloped desk
    this.desk = new T.Group();
    this.desk.position.set(0, 1.0, -0.35);
    this.desk.rotation.x = 0.62;
    g.add(this.desk);
    add(this.desk, rbox(3.5, 0.08, 1.5, 0.04), M(0x39414d, 0.5, 0.4), 0, -0.05, 0);
    add(this.desk, rbox(3.56, 0.05, 1.56, 0.03), M(color, 0.5), 0, -0.1, 0);
    add(g, rbox(3.3, 0.9, 0.9, 0.04), M(0x22272f, 0.7), 0, 0.4, -0.5);
    for (const [i, x] of [-2.5, 2.5].entries()) {
      const a = this.actor(npc(51 + i, { outfit: 'casual', top: color }));
      a.at(x, -1.7, i ? -0.5 : 0.5);
      a.play('console');
    }
    this.cam = { p: [0, 2.25, 1.75], l: [0, 1.28, -0.75], f: 50 };
    this.portK = 1.75;
  }
}

// A small standing card with an icon, used for things that get confiscated.
export function panel2(e) {
  const g = new T.Group();
  add(g, rbox(0.34, 0.08, 0.26, 0.02), std(0x8a9099, 0.5), 0, -0.1, 0.06);
  const s = emoji(e, 0.3);
  s.position.set(0, 0.12, 0.06);
  g.add(s);
  return g;
}
