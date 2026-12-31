// The breaks belong to the crowd. A home three sends T-shirts into the seats, and at a timeout
// the jumbotron turns on the fans: dance cam, flex cam, look-alike cam or the noise meter.
import * as T from 'three';
import { npc, npcSpec } from './people.js';
import { Mini } from './mini.js';
import { M, rbox } from './venues.js';
import { cv, ctex, css, FONT } from './arena.js';
import { shade } from './human.js';
import { clamp, lerp } from './anim.js';
import { pickOne } from './shift.js';
import { legacy } from './rafters.js';
import { city, nick } from './data.js';

export const CAMS = {
  dance: { name: 'DANCE CAM', acts: ['dance1', 'dance2', 'dance3'], sub: 'Show us what you’ve got' },
  flex: { name: 'FLEX CAM', acts: ['flex'], sub: 'Sleeves up, section 112' },
  twin: { name: 'LOOK-ALIKE CAM', acts: ['wave', 'flex', 'point'], sub: 'Separated at birth?' },
  noise: { name: 'NOISE METER', acts: ['handsup', 'jumpjoy'], sub: 'How loud can you get?' },
};
const ORDER = ['dance', 'noise', 'flex', 'twin'],
  ME = 3, // a layer only the fan cam sees: you, from the outside
  V = new T.Vector3();

export class FanCam {
  constructor(app) {
    this.app = app;
    this.no = Math.floor(Math.random() * 4);
    this.sh = [];
    this.cam = new T.PerspectiveCamera(24, 16 / 9, 0.1, 120);
    this.cam.layers.enable(ME);
    this.on = null;
    this.cd = 0;
  }
  get arena() {
    return this.app.match?.arena;
  }
  // The person at the board is running it themselves; people indoors never see it.
  get can() {
    const a = this.app;
    return (
      a.opt.fancam !== false && a.mode !== 'home' && !a.venue && a.shift?.role !== 'jumbotron' && !a.match.boardLock && !a.cine.feed && a.day.live
    );
  }
  event(e) {
    const a = this.app,
      m = a.match;
    if (e.k === 'score' && e.pts === 3 && e.kind !== 'ft' && e.team === m.homeT) this.tees();
    if (e.k === 'timeout' || (e.k === 'period' && !e.half)) this.due = e.k === 'timeout' ? 0.8 : 0.4;
    // A fan going wild after a big basket can end up on the board without any game at all.
    const s = a.act;
    if (
      e.k === 'score' &&
      e.team === m.homeT &&
      this.fan === s &&
      s?.noise > 0.75 &&
      this.cd <= 0 &&
      !this.on &&
      this.can &&
      !s.mini &&
      Math.random() < 0.5
    )
      this.start('noise', 1);
  }
  get fan() {
    const s = this.app.act;
    return this.app.shift?.role === 'fan' && !this.app.roving && s?.pals ? s : null;
  }
  // ---- home threes: shirts into the stands ----
  tees() {
    const a = this.app,
      m = a.match,
      A = m.arena;
    if (a.venue) return;
    A.led('THREE!   T-SHIRTS ARE FLYING   THREE!', undefined, '#ffd34d');
    this.ledT = 5;
    const n = a.q === 'low' ? 6 : 12;
    this.geo ??= rbox(0.3, 0.12, 0.22, 0.05);
    for (let i = 0; i < n; i++) {
      const side = i % 4,
        x = (Math.random() - 0.5) * (side < 2 ? 24 : 6) + (side === 2 ? 21 : side === 3 ? -21 : 0),
        z = side < 2 ? (side ? -1 : 1) * (12 + Math.random() * 7) : (Math.random() - 0.5) * 14,
        o = side < 2 ? [clamp(x * 0.8, -12, 12), 1.7, Math.sign(z) * 8.7] : [Math.sign(x) * 15.2, 1.7, z * 0.6],
        g = new T.Mesh(this.geo, M(i % 3 ? A.color : 0xf4f5f7, 0.8));
      g.position.set(...o);
      m.group.add(g);
      const far = side < 2 ? Math.abs(z) - 10.4 : Math.abs(x) - 17;
      this.sh.push({
        g,
        m,
        a: o,
        b: [x, 1.2 + Math.max(0, far) * 0.42 + 1.1, z],
        t: -i * 0.07,
        T: 1.3 + Math.random() * 0.5,
        h: 4 + Math.random() * 3,
        w: 5 + Math.random() * 8,
      });
    }
    a.audio.whoosh();
    setTimeout(() => this.sh.length && a.audio.whoosh(), 160);
    // In the stands, one of them is yours to catch. The crew gets to fire.
    const f = this.fan;
    if (f && !f.shirt && !f.mini) f.toss();
    a.shift?.three?.();
  }
  tick(dt) {
    const a = this.app;
    this.cd -= dt;
    this.sh = this.sh.filter(s => {
      s.t += dt;
      const u = clamp(s.t / s.T);
      s.g.position.set(lerp(s.a[0], s.b[0], u), lerp(s.a[1], s.b[1], u) + Math.sin(u * Math.PI) * s.h, lerp(s.a[2], s.b[2], u));
      s.g.rotation.x += dt * s.w;
      s.g.rotation.y += dt * s.w * 0.7;
      if (u < 1 && s.m === a.match) return true;
      s.g.removeFromParent();
      return false;
    });
    if (this.ledT > 0 && (this.ledT -= dt) <= 0) this.arena?._leds();
    if (this.due > 0 && (this.due -= dt) <= 0 && !this.on && this.can) this.start(ORDER[this.no++ % 4]);
    if (this.on) this.run(dt);
  }
  // ---- one round ----
  start(k, solo) {
    const a = this.app,
      m = a.match,
      A = m.arena,
      G = CAMS[k],
      f = this.fan,
      c = (this.on = { k, G, t: 0, m, A, L: [], solo });
    m.boardLock = 1;
    this.cd = 20;
    A.board({ big: G.name, line: G.sub, burst: A.color });
    a.audio.go?.();
    // Who the lens finds: your row with you in it, or people by the rail.
    const spot = f ? f.pos : [pickOne([-9, -5.4, 5.4, 9]), 0, 9.5];
    c.at = [...spot];
    if (f) {
      // You, as you asked to be: the first ready-made look of that kind.
      let n = 5;
      while (n < 40 && ['m', 'f'].includes(a.opt.you) && npcSpec(n).sex !== a.opt.you) n++;
      c.me = npc(n, { top: A.color });
      // On your feet, in line with your friends.
      c.row = f.seatPick === 'court' ? [0, 0.35] : [0.4, 0.95];
      c.me.at(f.pos[0], f.pos[2] - c.row[1], Math.PI, f.pos[1] - c.row[0]);
      c.me.root.traverse(o => o.layers.set(ME));
      m.group.add(c.me.root);
      c.L.push(c.me);
    } else
      for (let i = 0; i < 3; i++) {
        const p = npc(60 + Math.floor(Math.random() * 60), i === 1 ? { top: A.color } : {});
        p.at(spot[0] + (i - 1) * 0.95, spot[2] + (i === 1 ? -0.1 : 0.15), Math.PI);
        m.group.add(p.root);
        c.L.push(p);
      }
    c.L.forEach((p, i) => p.play(k === 'dance' ? pickOne(G.acts) : f || i === 1 ? G.acts[0] : 'clap', { ph: i }, k === 'dance'));
    c.hero = f ? c.me : c.L[1];
    if (k === 'twin') c.twin = pickOne(legacy(a.sel.home))?.name;
    // Your turn: what you do is what the building sees.
    if (f && !f.mini && !f.shirt && !solo) {
      if (f.ph.open) f.ph.toggle(false);
      const o = {
        dance: {
          k: 'seq',
          n: 5,
          t: 9,
          title: 'You are on the DANCE CAM',
          moves: ['Hips', 'Clap', 'Spin', 'Arms up'],
          poses: ['dance1', 'clap', 'dance3', 'handsup'],
        },
        flex: { k: 'mash', n: 16, t: 6, title: 'FLEX CAM: hold that pose', label: 'Flex', pose: 'flex' },
        twin: { k: 'time', n: 3, t: 9, title: `They think you look like ${c.twin || 'a legend'}. Strike the pose`, pose: 'flex' },
        noise: { k: 'mash', n: 20, t: 6, title: 'NOISE METER: scream', label: 'Scream', pose: 'handsup' },
      }[k];
      f.fcam = c;
      f.mini = new Mini(f, o, ok => {
        f.mini = null;
        c.won = ok;
        c.end = Math.min(c.end ?? 99, c.t + 1.6);
        if (ok) {
          // Win again tonight and the prize grows.
          const pay = 10 + Math.min(3, a.day.joined || 0) * 5;
          a.setCredits(a.credits() + pay);
          f.hit(
            { dance: 'The whole building is dancing with you', flex: 'Gun show', twin: 'The place loses it', noise: 'Off the charts' }[k] +
              `: ${pay} credits`,
            20,
          );
          f.lines.push(['On the jumbotron', G.name.toLowerCase()]);
          a.day.joined = (a.day.joined || 0) + 1;
        } else f.miss('The camera moves on');
      });
    } else if (f && solo) {
      a.ui.big('You’re on the big screen!', 'They saw that cheer', 2200);
      f.hit('Caught on the jumbotron', 10);
    }
    c.len = k === 'noise' ? 7 : 7.5;
  }
  feed(c) {
    const a = this.app,
      st = a.stage,
      A = c.A,
      [w, h] = { high: [768, 432], med: [512, 288], low: [320, 180] }[a.q] || [512, 288];
    a.cine.rt ??= new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: a.q === 'low' ? 0 : 2 });
    // The frame around the picture, drawn once per round.
    const [cc, x] = cv(1024, 576),
      col = css(A.color);
    x.lineWidth = 34;
    x.strokeStyle = col;
    x.strokeRect(17, 17, 990, 542);
    x.lineWidth = 6;
    x.strokeStyle = '#fff';
    x.strokeRect(37, 37, 950, 502);
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(60, 576);
    x.lineTo(110, 452);
    x.lineTo(964, 452);
    x.lineTo(914, 576);
    x.fill();
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `italic 900 96px ${FONT}`;
    x.fillText(c.G.name, 512, 516, 760);
    if (c.twin) {
      x.fillStyle = css(shade(A.color, 0.4));
      x.fillRect(232, 40, 560, 76);
      x.fillStyle = '#ffd34d';
      x.font = `800 48px ${FONT}`;
      x.fillText('IS THAT ' + c.twin.toUpperCase() + '?', 512, 80, 540);
    }
    c.tex = ctex(cc);
    c.frame = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: c.tex, transparent: true, depthTest: false, depthWrite: false }));
    c.frame.renderOrder = 120;
    c.frame.visible = false;
    c.frame.frustumCulled = false;
    c.meter = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xffd34d, depthTest: false }));
    c.meter.renderOrder = 121;
    c.meter.visible = false;
    c.meter.frustumCulled = false;
    c.m.group.add(c.frame, c.meter);
    c.feed = {
      camera: this.cam,
      target: a.cine.rt,
      every: a.q === 'high' ? 2 : 3,
      phase: 0,
      before: () => {
        A.scr.map = A.jt;
        c.frame.visible = true;
        c.meter.visible = c.k === 'noise';
      },
      after: () => {
        c.frame.visible = c.meter.visible = false;
        A.scr.map = a.cine.rt.texture;
      },
    };
    st.feeds = [...st.feeds, c.feed];
  }
  run(dt) {
    const c = this.on,
      a = this.app,
      f = this.fan;
    if (c.m !== a.match || a.venue || (c.me && !f)) return this.stop();
    c.t += dt;
    c.L.forEach(p => p.update(dt));
    if (c.t > 1.3 && !c.feed) this.feed(c);
    if (c.me && f) c.me.root.position.x = f.pos[0];
    if (c.feed) {
      const [x, y, z] = c.me && f ? f.pos : c.at,
        w = Math.sin(c.t * 0.7) * 0.5,
        top = c.me ? 1.2 - c.row[0] : 1.3;
      this.cam.position.set(x + w, y + top + 0.35, z - 5);
      this.cam.fov = c.me ? 25 : 28;
      this.cam.lookAt(x + w * 0.2, y + top - 0.1 + Math.sin(c.t * 1.9) * 0.03, z);
      this.cam.updateProjectionMatrix();
      // Fill the picture exactly, one meter out.
      const hh = 2 * Math.tan((this.cam.fov * Math.PI) / 360);
      this.cam.updateMatrixWorld();
      this.cam.getWorldDirection(V);
      c.frame.position.copy(this.cam.position).add(V);
      c.frame.quaternion.copy(this.cam.quaternion);
      c.frame.scale.set((hh * 16) / 9, hh, 1);
      if (c.k === 'noise') {
        c.lv = lerp(
          c.lv ?? 0.1,
          clamp(f?.mini ? f.mini.p : f && c.solo ? f.noise : 0.35 + c.t * 0.1 + Math.sin(c.t * 6) * 0.07),
          1 - Math.exp(-dt * 5),
        );
        const bh = hh * 0.62 * c.lv;
        c.meter.quaternion.copy(this.cam.quaternion);
        c.meter.scale.set(hh * 0.1, bh, 1);
        c.meter.position.copy(V.set(hh * 0.74, -hh * 0.26 + bh / 2, -1).applyMatrix4(this.cam.matrixWorld));
        c.meter.material.color.setHSL(0.33 - c.lv * 0.33, 0.95, 0.5);
        c.A.cheer(0.4 + c.lv * 0.6, 0.6);
      }
    }
    if (f?.fcam === c && f.mini) c.end = null;
    if (c.t > (c.end ?? (f?.mini && f.fcam === c ? 99 : c.len))) this.finish(c);
  }
  finish(c) {
    const a = this.app,
      A = c.A,
      won = c.won ?? !c.me;
    this.stop(1);
    A.board({
      big:
        c.k === 'noise'
          ? `${Math.round(84 + (c.lv || 0.6) * 34)} dB`
          : won
            ? { dance: 'WHAT MOVES!', flex: 'GUN SHOW!', twin: 'IT’S A MATCH!' }[c.k]
            : 'NICE TRY!',
      line: `${city(a.sel.home)} ${nick(a.sel.home)}`,
      burst: A.color,
    });
    A.cheer(won ? 1 : 0.6, 2.2);
    a.sim.shift(a.match.homeT, won ? 0.02 : 0);
    this.hold = { m: c.m, t: setTimeout(() => c.m === a.match && !this.on && (c.m.boardLock = 0), 2200) };
  }
  stop(keep) {
    const c = this.on,
      st = this.app.stage;
    if (!c) return;
    this.on = null;
    if (c.feed) {
      st.feeds = st.feeds.filter(q => q !== c.feed);
      c.A.scr.map = c.A.jt;
      c.tex.dispose();
      for (const q of [c.frame, c.meter]) {
        q.removeFromParent();
        q.geometry.dispose();
        q.material.dispose();
      }
    }
    c.L.forEach(p => p.dispose());
    if (!keep) c.m.boardLock = 0;
  }
  drop() {
    this.stop();
    this.sh.forEach(s => s.g.removeFromParent());
    this.sh = [];
    this.due = 0;
  }
}
