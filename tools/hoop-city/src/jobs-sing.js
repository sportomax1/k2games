// Singing: the national anthem before the game and the halftime show. Follow the
// melody line with your voice; between phrases of the show, move to the next mark.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { M, add, cyl } from './venues.js';
import { cv, ctex } from './arena.js';
import { Floor } from './walk.js';
import { clamp, lerp } from './anim.js';

// Notes are [semitones from middle C, beats], one syllable each; ~ holds the last one.
// The anthem: words by F. S. Key (1814), tune by J. S. Smith (about 1773), both public domain.
const N = s =>
  s.split(' ').map(x => {
    const m = /^([A-G]#?)(\d)(?::([\d.]+))?$/.exec(x);
    return [{ C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }[m[1]] + (m[2] - 4) * 12, +(m[3] || 1)];
  });
const ANTHEM = {
  bpm: 100,
  gap: 1,
  phrases: [
    ['O ~ say can you see', 'G4:0.75 E4:0.25 C4 E4 G4 C5:2'],
    ['By the dawn’s ear- ly light', 'E5:0.75 D5:0.25 C5 E4 F#4 G4:2'],
    ['What so proud- ly we hailed', 'G4:0.5 G4:0.5 E5:1.5 D5:0.5 C5 B4:2'],
    ['At the twi- light’s last gleam- ing', 'A4:0.5 B4:0.5 C5 C5 G4 E4 C4'],
    ['And the rock- ets’ red glare', 'E5:0.5 E5:0.5 E5 F5 G5 G5:2'],
    ['The bombs burst- ing in air', 'F5:0.5 E5:0.5 D5 E5 F5 F5:2'],
    ['Gave proof through the night', 'F5 E5:1.5 D5:0.5 C5 B4:2'],
    ['That our flag was still there', 'A4:0.5 B4:0.5 C5 E4 F#4 G4:2'],
    ['O say does that star- span- gled', 'G4 C5 C5 C5:0.5 B4:0.5 A4 A4'],
    ['Ban- ner yet ~ ~ ~ wave ~', 'A4 D5 F5:0.5 E5:0.5 D5:0.5 C5:0.5 C5 B4:2'],
    ['O’er the land ~ of the free', 'G4:0.5 G4:0.5 C5:1.5 D5:0.5 E5:0.5 F5:0.5 G5:3'],
    ['And the home of the brave', 'C5:0.5 D5:0.5 E5:2 F5 D5:1.5 C5:4'],
  ],
};
// Our own halftime song.
const SHOW = {
  bpm: 112,
  gap: 4,
  style: 'house',
  phrases: [
    ['Lights up o- ver Hoop Ci- ty', 'A3 C4 D4 E4 E4:0.5 D4:0.5 C4:2', 0],
    ['Eve- ry- bo- dy on your feet', 'A3 C4 D4:0.5 E4:0.5 G4 G4 E4:2', -1],
    ['Feel the floor be- gin to shake', 'G4 G4 E4 D4 E4 D4 C4:2', 1],
    ['Eve- ry heart keeps the beat', 'A3 C4 D4 E4 D4 A3:2', 0],
    ['So sing it loud', 'E4 G4 A4:2 A4:2', -1],
    ['Sing it proud', 'G4 A4 C5:3', 1],
    ['We are one big crowd to- night', 'C5 A4 G4 E4 D4 E4 G4:2', 0],
    ['Hoop Ci- ty, shine ~ so bright', 'A4 A4 C5 A4 G4 E4 A4:4', 0],
  ],
};

export class Sing extends Floor {
  // The song keeps its own time once you have the mic, whatever the fast-forward says.
  get clocked() {
    return !!this.on;
  }
  get dur() {
    return 0;
  }
  setup() {
    const half = (this.half = this.key === 'half'),
      A = this.m.arena,
      s = (this.song = half ? SHOW : ANTHEM);
    this.title = half ? 'Halftime show' : 'National anthem';
    this.goal = half ? 'Hit your marks, hit the notes, bring the house down.' : 'Walk out, take a breath, and follow the melody.';
    this.look = 1;
    this.floor(
      new Actor(
        half
          ? { ...npcSpec(5), cache: 'singer2', outfit: 'casual', top: 0xd9b23c, bottom: 0x14181f }
          : { ...npcSpec(5), cache: 'singer', outfit: 'casual', top: 0x1f3f8f, bottom: 0x14181f },
      ),
      {
        x: half ? -9 : 9,
        z: 5,
        speed: 3.6,
        cam: half
          ? { h: 3, d: 6.4, f: 48, sx: 0.8, k: 1, ahead: 1, lim: [-7, 7] }
          : { h: 2.6, d: 5.2, f: 46, sx: 1, k: 1, ahead: 1.5, lim: [-12, 12] },
      },
    );
    A.spots(1);
    A.boardLock = this.m.boardLock = 1;
    A.board({ big: half ? 'HALFTIME SHOW' : 'NATIONAL ANTHEM', line: half ? 'LIVE FROM CENTER COURT' : 'PLEASE RISE' });
    this.fillWas = 1;
    this.L = s.phrases.map(([words, n, mark = 0]) => ({ syl: words.split(' '), words: words.replace(/ ~/g, '').replace(/- /g, ''), n: N(n), mark }));
    const all = this.L.flatMap(p => p.n.map(q => q[0]));
    this.lo = Math.min(...all) - 3;
    this.hi = Math.max(...all) + 3;
    // Lay the phrases out in time.
    let b = 0;
    for (const p of this.L) {
      p.b = b;
      for (const q of p.n) {
        q.b = b;
        b += q[1];
        q.e = b;
      }
      p.e = b;
      p.ok = p.all = 0;
      b += s.gap;
    }
    this.i = 0;
    this.beat = -3;
    this.u = 0.35;
    this.trail3 = [];
    this.marks = (half ? [-1, 0, 1] : [0]).map(k => {
      const x = k * 5.2,
        z = half ? (k ? 2.4 : 0.6) : 0.4;
      const r = this.prop(
        new T.Mesh(new T.RingGeometry(0.55, 0.7, 50), new T.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.8 })),
        x,
        z,
        0.02,
      );
      r.rotation.x = -Math.PI / 2;
      return { k, x, z, r, s: this.spot({ x, z, r: 1, y: 2.3, label: () => (!half && !this.on ? 'Take the mic' : null), tap: () => this.begin() }) };
    });
    if (half) {
      const K = this.m.kits[this.m.homeT];
      this.troupe = [-3.4, -1.7, 1.7, 3.4].map((x, i) => {
        const a = npc(100 + i, { ...npcSpec([4, 1, 5, 7][i]), outfit: 'sport', top: K.court, bottom: 0x15171c, cache: null });
        a.at(x, -2.6 - (i % 2) * 0.8, 0);
        this.m.group.add(a.root);
        return a;
      });
    } else this.guard();
    const mic = new T.Group();
    add(mic, cyl(0.02, 0.017, 0.16, 18), M(0x15181d, 0.4));
    add(mic, new T.SphereGeometry(0.032, 20, 16), M(0x9aa2ad, 0.35, 0.8), 0, 0.1, 0);
    this.mic = mic;
    this.m.group.add(mic);
    this.cv = h('canvas.lane.sing');
    this.ui.hud.append(this.cv);
    this.fit();
    if (half) this.begin();
  }
  // Two color guards hold flags behind the singer.
  guard() {
    const [c, x] = cv(380, 200);
    for (let i = 0; i < 13; i++) {
      x.fillStyle = i % 2 ? '#fff' : '#b22234';
      x.fillRect(0, (i * 200) / 13, 380, 200 / 13 + 1);
    }
    x.fillStyle = '#3c3b6e';
    x.fillRect(0, 0, 152, (200 * 7) / 13);
    x.fillStyle = '#fff';
    for (let r = 0; r < 9; r++)
      for (let k = 0; k < (r % 2 ? 5 : 6); k++) {
        x.beginPath();
        const cx = (r % 2 ? 25.3 : 12.7) + k * 25.3,
          cy = 10.7 + r * 10.7;
        for (let a = 0; a < 10; a++) {
          const q = a % 2 ? 1.9 : 4.8;
          x.lineTo(cx + Math.sin((a * Math.PI) / 5) * q, cy - Math.cos((a * Math.PI) / 5) * q);
        }
        x.fill();
      }
    const map = ctex(c);
    this.flags = [-3, 3].map((px, i) => {
      const a = this.person(20 + i, px, -1.4, 0, { top: 0x14213d, bottom: 0x14213d });
      a.play('carry', {}, true);
      const g = new T.Group();
      add(g, cyl(0.02, 0.02, 3, 14), M(0xc9a04a, 0.3, 0.7), 0, 1.75, 0);
      const f = new T.Mesh(
        new T.PlaneGeometry(1.5, 0.8, 16, 4).translate(0.76, 0, 0),
        new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.8 }),
      );
      f.position.y = 2.8;
      g.add(f);
      this.prop(g, px, -1.12);
      return f;
    });
  }
  fit() {
    const wide = this.app.input.dev === 'touch' && innerWidth > innerHeight,
      w = Math.min(760, wide ? innerWidth - 330 : innerWidth * 0.94),
      hh = Math.min(210, innerHeight * 0.34),
      d = Math.min(2, devicePixelRatio);
    Object.assign(this.cv, { width: w * d, height: hh * d });
    this.cv.style.width = w + 'px';
    this.cv.style.height = hh + 'px';
  }
  begin() {
    if (this.on) return;
    this.on = true;
    this.beat = this.half ? -5 : -3;
    this.au.loop(this.song.style || 'chill', this.song.bpm);
    if (!this.song.style) this.au.stopLoop();
    if (!this.half) {
      this.x = 0;
      this.z = 0.4;
    }
  }
  get ph() {
    return this.L[this.i];
  }
  controls() {
    if (!this.on) return super.controls();
    const s = this.singing;
    return { stick: true, slots: s ? { shoot: 'Hold to belt it' } : {} };
  }
  down(s) {
    if (!this.on) return super.down(s);
    if (s === 'shoot') this.belt = true;
  }
  up(s) {
    if (s === 'shoot') this.belt = false;
    super.up(s);
  }
  roam(a, o) {
    super.roam(a, o);
    // Dragging up and down moves your voice while you sing.
    const H = this.hands,
      dn = H.down,
      mv = H.move,
      up = H.up;
    let y0 = null;
    H.down = (x, y) => {
      y0 = y;
      return this.singing ? true : dn(x, y);
    };
    H.move = (x, y) => {
      if (!this.singing) return mv(x, y);
      if (y0 != null) this.u = clamp(this.u - ((y - y0) / Math.min(innerHeight, 700)) * 2.2);
      y0 = y;
    };
    H.up = () => {
      y0 = null;
      up();
    };
  }
  tick(dt) {
    const p = this.ph,
      au = this.au;
    this.troupe?.forEach((a, i) => {
      const b = au.beat;
      a.play(['dance1', 'dance3', 'dance2'][Math.floor(b / 16) % 3], { b: b + (i % 2) }, true);
      a.a.opt.b = b;
      a.update(dt);
    });
    this.flags?.forEach((f, k) => {
      const q = f.geometry.attributes.position;
      for (let i = 0; i < q.count; i++) q.setZ(i, Math.sin(this.t * 2.4 + k - q.getX(i) * 3) * 0.05 * q.getX(i));
      q.needsUpdate = true;
    });
    // The mic stays in the right hand.
    this.me.h.b.handR.getWorldPosition(this.mic.position);
    this.mic.position.y += 0.05;
    this.marks.forEach(m => (m.r.material.opacity = p && m.k === p.mark ? 0.5 + Math.sin(this.t * 6) * 0.4 : 0.12));
    this.cv.style.display = this.on && !this.end1 ? '' : 'none';
    if (!this.on) {
      this.aim = this.marks[0].s;
      // The show starts on time, with or without you walking up.
      if (this.t > 22) this.begin();
      return this.task('Walk out to center court', 'The building is on its feet');
    }
    if (this.end1) {
      au.sing(220, 0);
      this.me.play(this.t - this.end1 < 2.4 ? 'handsup' : 'bow', {}, true);
      if (this.t - this.end1 > 4.6) this.fin = true;
      return;
    }
    this.beat += (dt * this.song.bpm) / 60;
    const b = this.beat,
      mark = this.marks.find(m => m.k === p.mark),
      there = Math.hypot(mark.x - this.x, mark.z - this.z) < 1.15,
      due = b > p.b - (this.half ? 0.6 : 2) && b < p.e;
    if (due && there) this.singing = true;
    if (b > p.e) this.singing = false;
    this.frozen = this.singing || !this.half;
    this.aim = this.singing ? null : mark.s;
    this.disc.visible = false;
    if (this.frozen) this.me.yaw = 0;
    if (this.singing) {
      this.u = clamp(this.u - this.app.input.move.y * dt * 1.05);
      this.me.play('mic', {}, true);
    }
    const n = p.n.find(q => b >= q.b && b < q.e),
      R = this.hi - this.lo;
    let my = this.lo + this.u * R;
    if (n) {
      // Two great lines in a row and the crowd carries the tune with you.
      const tol = [2.4, 1.8, 1.3][this.app.opt.level] + (this.along ? 0.5 : 0),
        d = my - n[0];
      // A trained voice settles onto a note it is close to.
      if (this.singing && Math.abs(d) < tol) {
        this.u -= (d / R) * Math.min(1, dt * 5);
        my = this.lo + this.u * R;
      }
      const ok = this.singing && Math.abs(d) < tol;
      p.all += dt;
      if (ok) p.ok += dt * (n[1] >= 2 && this.belt ? 1.15 : 1);
      this.good1 = ok;
      this.trail3.push([b, my, ok]);
    } else this.good1 = false;
    if (this.trail3.length > 260) this.trail3.shift();
    au.sing(261.63 * Math.pow(2, my / 12), this.singing && n ? (this.belt ? 1.25 : 0.9) : 0);
    if (this.along && this.singing && n) this.m.arena.cheer(0.45, 0.4);
    if (n && n !== this.ln) {
      // Soft organ chords under the melody.
      if (!this.half && (n === p.n[0] || n[1] >= 1.5))
        for (const q of [-12, -5]) au.tone(261.63 * Math.pow(2, (n[0] + q) / 12), n[1] * 0.75, { type: 'triangle', v: 0.05, a: 0.08, rev: 1 });
      this.ln = n;
    }
    if (n && n[1] >= 2 && this.belt && this.good1) this.m.arena.cheer(0.75, 1);
    if (b > p.e + 0.1) this.phraseOver(p);
    this.draw(b);
    this.task(
      this.singing ? p.words : this.half ? (there ? 'Ready…' : 'Get to the lit mark') : p.words,
      this.singing ? 'Up and down move your voice' : this.half ? `“${p.words}”` : 'Breathe',
    );
    const k = Math.floor(b);
    if (k !== this.bk) {
      this.bk = k;
      this.m.arena.board({ big: this.half ? 'HALFTIME SHOW' : 'NATIONAL ANTHEM', line: p.words.toUpperCase() });
    }
  }
  phraseOver(p) {
    const q = p.all ? Math.min(1, p.ok / p.all) : 0;
    p.q = q;
    if (q > 0.72) this.hit(q > 0.92 ? 'Pitch perfect' : 'Beautiful', 10 + Math.round(q * 12));
    else if (q < 0.4) this.miss(q < 0.05 ? 'You missed your line' : 'Off the melody');
    else this.ui.toast('A little shaky');
    if (q > 0.72) this.m.arena.cheer(0.5 + this.streak * 0.06, 1.6);
    const with1 = q > 0.72 && this.streak > 1;
    if (with1 && !this.along) this.ui.big('They are singing with you', '', 1400);
    this.along = with1;
    this.i++;
    if (this.i >= this.L.length) {
      this.end1 = this.t;
      this.singing = false;
      this.i--;
      this.au.stopLoop();
      const g = this.score1();
      this.m.arena.cheer(g > 60 ? 1.15 : 0.6, 5);
      this.au.roar(g > 60 ? 1.2 : 0.5);
      this.task('Take a bow');
      this.ui.big(g > 84 ? 'Showstopper' : g > 60 ? 'Big applause' : 'Polite applause', '', 2600);
    }
  }
  score1() {
    const d = this.L.filter(p => p.q != null);
    return d.length ? (100 * d.reduce((a, p) => a + p.q, 0)) / this.L.length : 0;
  }
  draw(b) {
    const x = this.cv.getContext('2d'),
      W = this.cv.width,
      H = this.cv.height,
      k = W / 7,
      X = q => W * 0.24 + (q - b) * k,
      Y = m => H * 0.86 - ((m - this.lo) / (this.hi - this.lo)) * H * 0.72;
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(6,10,18,.74)';
    x.beginPath();
    x.roundRect(0, 0, W, H, H * 0.05);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,.12)';
    x.fillRect(W * 0.24 - 1, 0, 2, H);
    const hh = H * 0.085;
    for (const p of this.L) {
      if (X(p.b) > W || X(p.e) < 0) continue;
      p.n.forEach((q, i) => {
        const x0 = X(q.b),
          on = b >= q.b && b < q.e;
        x.fillStyle = on ? (this.good1 ? '#7dffb0' : '#ff9a6b') : q.e < b ? 'rgba(255,211,77,.3)' : '#ffd34d';
        x.beginPath();
        x.roundRect(x0 + 2, Y(q[0]) - hh / 2, q[1] * k - 4, hh, hh / 2);
        x.fill();
        if (p.syl[i] !== '~') {
          x.fillStyle = q.e < b ? 'rgba(255,255,255,.4)' : '#fff';
          x.font = `800 ${H * 0.085}px system-ui`;
          x.textAlign = 'left';
          x.textBaseline = 'middle';
          x.fillText(p.syl[i], x0 + 3, Y(q[0]) - hh * 1.15);
        }
      });
    }
    // Your voice: where it has been, and where it is.
    x.lineWidth = H * 0.022;
    x.lineCap = 'round';
    for (let i = 1; i < this.trail3.length; i++) {
      const [b0, m0] = this.trail3[i - 1],
        [b1, m1, ok] = this.trail3[i];
      if (b1 - b0 > 0.3 || X(b1) < 0) continue;
      x.strokeStyle = ok ? '#7dffb0' : '#ff7a6b';
      x.beginPath();
      x.moveTo(X(b0), Y(m0));
      x.lineTo(X(b1), Y(m1));
      x.stroke();
    }
    const y = Y(this.lo + this.u * (this.hi - this.lo));
    x.fillStyle = this.good1 ? '#7dffb0' : '#fff';
    x.beginPath();
    x.arc(W * 0.24, y, H * (this.belt ? 0.06 : 0.045), 0, 7);
    x.fill();
  }
  camera(dt) {
    if (this.half || !this.on) return super.camera(dt);
    const a = Math.sin(this.t * 0.12) * 0.5,
      k = this.end1 ? 1.5 : 1;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[Math.sin(a) * 4.6 * k, 1.9 + this.beat * 0.008, 0.4 + Math.cos(a) * 4.6 * k], [0, lerp(1.35, 1.6, 0.4), 0], 42, 2.4],
    });
  }
  close() {
    super.close();
    this.au.singOff();
    this.au.stopLoop();
    this.cv.remove();
    this.mic.removeFromParent();
    this.troupe?.forEach(a => a.dispose());
    this.m.arena.spots(0);
    this.m.arena.boardLock = this.m.boardLock = 0;
    this.app.day.crowd = (this.app.day.crowd || 0) + this.score1() * 0.002;
  }
  status() {
    return `Line ${this.i + 1} of ${this.L.length}`;
  }
  result() {
    const d = this.L.filter(p => p.q != null);
    return {
      grade: Math.round(clamp((this.score1() / 100) * 1.08) * 100),
      lines: [
        ['In tune', Math.round(this.score1()) + '%'],
        ['Lines landed', `${d.filter(p => p.q > 0.72).length} of ${this.L.length}`],
        ['Best streak', this.best],
      ],
    };
  }
}
