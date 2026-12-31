// The club's own artwork: portraits of the starting five and a team picture, shot with the
// real players in a small photo studio, then hung all over the building.
import { PLACES, STANDS } from './concourse.js';
import * as T from 'three';
import { Actor } from './people.js';
import { look, abbr, city, nick, logo, teams } from './data.js';
import { cv, ctex, css, makeBall, FONT } from './arena.js';
import { shade } from './human.js';
import { M, rbox, add, Gate, Shop, Press, Kitchen, Gym } from './venues.js';
import { Locker, Tunnel, BoardRoom } from './sets.js';
import { Office } from './office.js';
import { Restaurant, Dock } from './places.js';
import { Club, Suite } from './suites.js';
import { Meeting } from './film.js';
import { ringAt, ringLen, SECTIONS, PORTS, FRONTS, HALL, SKY, LIFTS } from './ring.js';
import { rest } from './crew.js';
import { wrap } from './shift.js';
import { Ads } from './sponsors.js';

const POSE = ['carry', 'fold', 'flex', 'hips', 'triple'];
const LINE = ['RUNS THE SHOW', 'CAN’T MISS', 'ALL HEART', 'OWNS THE GLASS', 'NOTHING EASY'];
const W1 = 0.667; // width of a poster for a height of 1
const TW = 2;

const text = (x, s, px, py, size, color, max, align = 'center') => {
  x.font = `800 ${size}px ${FONT}`;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(s, px, py, max);
};
export class Posters {
  // Which club: the one that owns the building.
  constructor(app, m) {
    const t = app.sel.home,
      roster = app.rosters[t],
      K = m.kits[m.homeT],
      low = app.q === 'low';
    this.color = K.court;
    this.accent = K.accent || K.alt;
    this.club = t;
    this.names = roster.slice(0, 5).map(p => p.name);
    const S = new T.Scene();
    S.environment = app.stage.scene.environment;
    S.environmentIntensity = 0.45;
    const key = new T.DirectionalLight(0xfff1dd, 2.6),
      rim = new T.DirectionalLight(this.accent, 2.2);
    key.position.set(-2, 3.4, 4);
    rim.position.set(2.6, 2.6, -2.4);
    S.add(key, rim, new T.HemisphereLight(0xdfe8ff, 0x39404c, 0.9));
    const cast = roster.slice(0, 5).map((p, i) => {
      const L = look(t, i, p.pos),
        a = new Actor({
          ...L,
          headband: L.headband ? K.alt : null,
          uniform: { ...K, team: abbr(t) },
          name: p.name.split(' ').pop(),
          number: p.number,
          shoeAccent: K.alt,
        });
      a.root.visible = false;
      S.add(a.root);
      return a;
    });
    const ball = makeBall();
    S.add(ball);
    const settle = (a, pose) => {
      a.play(pose, {}, true);
      for (let i = 0; i < 24; i++) a.update(1 / 20);
      a.root.updateMatrixWorld(true);
    };
    const shot = (w, h, cam, back, front) => {
      const rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: low ? 0 : 4 }),
        r = app.stage.r,
        old = r.getRenderTarget();
      rt.texture.generateMipmaps = true;
      rt.texture.minFilter = T.LinearMipmapLinearFilter;
      rt.texture.anisotropy = 4;
      S.add(back, front);
      r.setRenderTarget(rt);
      r.clear();
      r.render(S, cam);
      r.setRenderTarget(old);
      for (const o of [back, front]) {
        o.removeFromParent();
        o.geometry.dispose();
        o.material.map.dispose();
        o.material.dispose();
      }
      return rt;
    };
    // A picture that fills the frame, d in front of the camera.
    const card = (cam, d, c, clear) => {
      const h = 2 * d * Math.tan((cam.fov * Math.PI) / 360),
        q = new T.Mesh(new T.PlaneGeometry(h * cam.aspect, h), new T.MeshBasicMaterial({ map: ctex(c), transparent: !!clear, depthTest: !clear }));
      q.position.copy(cam.position).add(new T.Vector3(0, 0, -d));
      q.renderOrder = clear ? 9 : -1;
      return q;
    };
    const dark = css(shade(this.color, 0.35)),
      mid = css(this.color),
      hot = css(this.accent);
    this.rts = cast.map((a, i) => {
      const w = 512,
        h = 768,
        p = roster[i],
        tall = a.h.o.scale * 2.14,
        cam = new T.PerspectiveCamera(26, w / h, 0.1, 30);
      cam.position.set(0, tall * 0.68, 3.5);
      cam.updateMatrixWorld();
      const [b, x] = cv(w, h),
        g = x.createLinearGradient(0, 0, w * 0.4, h);
      g.addColorStop(0, mid);
      g.addColorStop(1, dark);
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      x.save();
      x.translate(w / 2, h / 2);
      x.rotate(-0.42);
      x.globalAlpha = 0.3;
      x.fillStyle = hot;
      for (let k = 0; k < 3; k++) x.fillRect(-w, -230 + k * 190, w * 2, 34 + k * 22);
      x.restore();
      x.globalAlpha = 0.28;
      text(x, String(p.number), w / 2, 270, 470, '#ffffff', w * 0.95);
      x.globalAlpha = 1;
      const [f, y] = cv(w, h),
        v = y.createLinearGradient(0, h * 0.62, 0, h);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(0.55, dark);
      y.fillStyle = v;
      y.fillRect(0, h * 0.62, w, h * 0.38);
      text(y, `${logo(teams[t][0])} ${nick(t).toUpperCase()}`, 26, 40, 40, '#ffffff', w * 0.7, 'left');
      text(y, '#' + p.number, w - 26, 44, 58, hot, 120, 'right');
      text(y, p.name.split(' ').pop().toUpperCase(), w / 2, h - 104, 116, '#ffffff', w * 0.92);
      text(y, LINE[i], w / 2, h - 34, 38, hot, w * 0.9);
      a.root.visible = true;
      a.at(0, 0, i % 2 ? 0.32 : -0.32);
      settle(a, POSE[i]);
      ball.visible = !i;
      if (!i) rest(a, ball);
      const rt = shot(w, h, cam, card(cam, 6, b), card(cam, 0.5, f, 1));
      a.root.visible = false;
      return rt;
    });
    // Everybody together.
    {
      const w = 1024,
        h = w / TW,
        cam = new T.PerspectiveCamera(24, w / h, 0.1, 40);
      cam.position.set(0, 1.42, 6.6);
      cam.updateMatrixWorld();
      const [b, x] = cv(w, h);
      this.backdrop(x, w, h);
      const [f, y] = cv(w, h);
      this.band(y, w, h);
      cast.forEach((a, i) => {
        a.root.visible = true;
        const k = [0, -1, 1, -2, 2][i];
        a.at(k * 0.86, -Math.abs(k) * 0.24, -k * 0.13);
        settle(a, i ? ['fold', 'hips'][i % 2] : 'carry');
      });
      ball.visible = true;
      rest(cast[0], ball);
      this.rts.push(shot(w, h, cam, card(cam, 9, b), card(cam, 0.5, f, 1)));
    }
    cast.forEach(a => a.dispose());
    ball.geometry.dispose();
    this.mats = this.rts.map(rt => new T.MeshBasicMaterial({ map: rt.texture, color: 0xe4e6ea, side: T.DoubleSide }));
    this.hang(m.arena);
  }
  backdrop(x, w, h) {
    const g = x.createRadialGradient(w / 2, h * 0.4, 40, w / 2, h / 2, w * 0.62);
    g.addColorStop(0, css(this.color));
    g.addColorStop(1, css(shade(this.color, 0.3)));
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.2;
    text(x, nick(this.club).toUpperCase(), w / 2, h * 0.36, h * 0.56, '#ffffff', w * 0.94);
    x.globalAlpha = 1;
  }
  band(x, w, h, line = 'ONE CITY. ONE TEAM.') {
    x.fillStyle = css(shade(this.color, 0.35));
    x.fillRect(0, h * 0.8, w, h * 0.2);
    x.fillStyle = css(this.accent);
    x.fillRect(0, h * 0.79, w, h * 0.014);
    text(x, `${city(this.club).toUpperCase()} ${nick(this.club).toUpperCase()}`, w * 0.03, h * 0.905, h * 0.125, '#ffffff', w * 0.6, 'left');
    text(x, line, w * 0.97, h * 0.905, h * 0.075, css(this.accent), w * 0.33, 'right');
  }
  // A new team picture, from the photo shoot after the game. It replaces the old one everywhere.
  async retake(src) {
    const im = new Image();
    im.src = src;
    await im.decode();
    const [c, x] = cv(1024, 512),
      k = Math.max(1024 / im.width, 512 / im.height);
    x.drawImage(im, (1024 - im.width * k) / 2, (512 - im.height * k) / 2, im.width * k, im.height * k);
    this.band(x, 1024, 512, 'TONIGHT’S TEAM PHOTO');
    if (this.gone) return;
    this.mats[5].map = this.extra = ctex(c);
    if (this.wall5) this.wall5.map = this.extra;
  }
  // One framed picture, h meters tall. k: 0-4 for a player, 5 for the team.
  one(k, h, frame = true) {
    const g = new T.Group(),
      w = h * (k > 4 ? TW : W1),
      p = new T.Mesh(new T.PlaneGeometry(w, h), this.mats[k]);
    p.position.z = 0.035;
    g.add(p);
    if (frame) add(g, rbox(w + 0.08, h + 0.08, 0.05, 0.015), M(0x14181f, 0.45, 0.3), 0, 0, 0);
    return g;
  }
  // Pictures in a room: [wall, along, height of the middle, which, size].
  dress(v) {
    const L = DECOR.find(([C]) => v instanceof C)?.[1],
      R = v.group.userData.walls;
    if (!L || !R || v.dressed || v.club !== this.club) return;
    v.dressed = 1;
    v.art = L.map(([wall, u, y, k, h, off = 0]) => {
      const p = this.one(k, h);
      if (wall === 'B') p.position.set(u, y, R.z - R.d / 2 + 0.05 + off);
      else {
        const s = wall === 'L' ? -1 : 1;
        p.position.set(s * (R.w / 2 - 0.05 - off), y, u);
        p.rotation.y = (-s * Math.PI) / 2;
      }
      v.group.add(p);
      return p;
    });
  }
  // Both concourses: framed posters on the free stretches of wall, and cloth banners overhead.
  hang(ar) {
    const ads = new Ads(this.club),
      paid = [],
      at = [[], [], [], [], [], []],
      put = (k, o, u, y, h, turn) => {
        const [x, z, a] = ringAt(o, u / SECTIONS);
        (at[k] || paid).push([x, y, z, a + (turn ? Math.PI : 0), h]);
      },
      free = (u, L) => L.every(([i, w]) => Math.abs(wrap(((u - i) / SECTIONS) * 2 * Math.PI)) * (SECTIONS / (2 * Math.PI)) > w);
    const low = ringLen(13) / SECTIONS,
      up = ringLen(SKY.o) / SECTIONS;
    // Lower level: on the inner wall between the shops and the next doorway.
    PORTS.forEach((p, n) => {
      const a = FRONTS[n] + 4.4 / low,
        b = p + 3 - 1.7 / low,
        mid = (a + b) / 2,
        room = (b - a) * low;
      if (n % 2 && room > 4.8) put(5, 13.06, mid, HALL.y + 1.75, 2.2, 1);
      else for (const s of [-1, 0, 1]) if (room > 5 || s) put(s ? (n + s + 6) % 5 : 'ad', 13.06, mid + (s * 1.75) / low, HALL.y + 1.75, 2.3, 1);
    });
    // Upper level: wherever the outer wall has nothing against it.
    const busy = [
      ...STANDS.map(s => [s.i, ((s.w || 6.6) / 2 + 1.3) / up]),
      ...PLACES.filter(q => q.lv === 'up').map(q => [q.i, 4.6 / up]),
      ...LIFTS.map(i => [i, 2.6 / up]),
    ];
    let k = 0,
      last = -9;
    for (let u = 0; u < SECTIONS; u += 0.05)
      if (u - last > 1.9 / up && free(u, busy)) {
        put(k++ % 3 === 1 ? 'ad' : k % 5, SKY.o - 0.12, u, SKY.y + 1.7, 2.2);
        last = u;
      }
    // Banners across the lower concourse, one side to each direction you walk.
    for (let i = 0; i < 16; i++) {
      const [x, z, a] = ringAt(18.9, (i + 0.3) / 16);
      for (const s of [0, Math.PI]) (i % 4 === 2 ? paid : at[i % 5]).push([x, HALL.y + 6.1, z, a + Math.PI / 2 + s, 3.3]);
    }
    const Q = new T.Matrix4(),
      R = new T.Quaternion(),
      Y = new T.Vector3(0, 1, 0),
      frames = [];
    this.group = new T.Group();
    at.forEach((L, k) => {
      if (!L.length) return;
      const im = new T.InstancedMesh(new T.PlaneGeometry(k > 4 ? TW : W1, 1), this.mats[k].clone(), L.length);
      im.material.side = T.FrontSide;
      if (k > 4) this.wall5 = im.material;
      L.forEach(([x, y, z, a, h], i) => {
        R.setFromAxisAngle(Y, a);
        const f = [Math.sin(a), Math.cos(a)];
        im.setMatrixAt(i, Q.compose(new T.Vector3(x + f[0] * 0.05, y, z + f[1] * 0.05), R, new T.Vector3(h, h, 1)));
        if (h < 3)
          frames.push(
            new T.Matrix4().compose(new T.Vector3(x + f[0] * 0.02, y, z + f[1] * 0.02), R, new T.Vector3((k > 4 ? TW : W1) * h + 0.1, h + 0.1, 1)),
          );
      });
      im.frustumCulled = false;
      this.group.add(im);
    });
    paid.forEach(([x, y, z, a, h], i) => {
      R.setFromAxisAngle(Y, a);
      const f = [Math.sin(a), Math.cos(a)];
      ads.put(i, Q.compose(new T.Vector3(x + f[0] * 0.05, y, z + f[1] * 0.05), R, new T.Vector3(h, h, 1)));
      if (h < 3) frames.push(new T.Matrix4().compose(new T.Vector3(x + f[0] * 0.02, y, z + f[1] * 0.02), R, new T.Vector3(W1 * h + 0.1, h + 0.1, 1)));
    });
    this.group.add(ads.mesh());
    const fr = new T.InstancedMesh(new T.BoxGeometry(1, 1, 0.05), new T.MeshLambertMaterial({ color: 0x14181f }), frames.length);
    frames.forEach((q, i) => fr.setMatrixAt(i, q));
    fr.frustumCulled = false;
    this.group.add(fr);
    ar.hall.add(this.group);
  }
  dispose() {
    this.gone = 1;
    this.rts.forEach(r => r.dispose());
    this.mats.forEach(m => m.dispose());
    this.extra?.dispose();
  }
}
const pair = (z0, z1, y, h, a = 0) => [
  ['L', z0, y, a % 5, h],
  ['L', z1, y, (a + 1) % 5, h],
  ['R', z0, y, (a + 2) % 5, h],
  ['R', z1, y, (a + 3) % 5, h],
];
const DECOR = [
  [Locker, [...pair(-1.7, 1.9, 1.75, 1.9), ['L', 0.1, 1.9, 5, 1], ['R', 0.1, 1.9, 5, 1]]],
  [Meeting, [...pair(-2.6, 2.4, 1.95, 1.9, 1), ['L', -0.1, 2, 5, 1.3]]],
  [BoardRoom, pair(-3.2, -0.8, 1.9, 1.7)],
  [Tunnel, pair(-4, -1.6, 2, 2)],
  [Press, [...pair(-3.6, 2.8, 1.9, 2.1, 2), ['L', -0.4, 2.1, 5, 1.5], ['R', -0.4, 2.1, 5, 1.5]]],
  [
    Office,
    [
      ['L', -3.6, 2.1, 5, 1.3],
      ['R', -3.6, 2.1, 0, 1.8],
      ['R', -1.6, 2.1, 1, 1.8],
    ],
  ],
  [Shop, [...pair(-6.2, 0.4, 3.3, 1.8, 3), ['L', -2.9, 3.3, 5, 1.7], ['R', -2.9, 3.3, 5, 1.7]]],
  [Gate, [...pair(-6, 1.2, 2.3, 2.6), ['L', -2.4, 2.5, 5, 1.9], ['R', -2.4, 2.5, 5, 1.9]]],
  [
    Kitchen,
    [
      ['L', -1.4, 2.7, 5, 1.1],
      ['R', -1.4, 2.7, 5, 1.1],
    ],
  ],
  [
    Restaurant,
    [
      ['L', -1.6, 2.4, 5, 1.7],
      ['R', -3.4, 2.3, 0, 2],
      ['R', -0.4, 2.3, 2, 2],
    ],
  ],
  [Dock, [['L', -1, 2.7, 5, 1.8]]],
  [
    Club,
    [
      ['L', -0.6, 2, 5, 1.5],
      ['R', -0.6, 2, 5, 1.5],
    ],
  ],
  [
    Suite,
    [
      ['L', 1.4, 1.9, 1, 1.4],
      ['R', 1.6, 1.9, 0, 1.4],
    ],
  ],
  [Gym, [...[0, 1, 2, 3, 4].map(i => ['B', -14.6 + i * 1.75, 3.9, i, 2.3]), ...pair(-6.5, 6.5, 4.2, 2.8), ['B', 11, 3.9, 5, 2.3]]],
];
