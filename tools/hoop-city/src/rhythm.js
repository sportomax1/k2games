// The pads that fall in time with the music.
import { h } from './ui.js';
import { clamp, lerp } from './anim.js';

// ---- falling-note rhythm lane shared by DJ sets, mascot shows and fan cam ------
export class Rhythm {
  constructor(app, { labels, bpm = 112, style = 'hype', beats = 96, onHit, density = 0.62 }) {
    this.app = app;
    this.labels = labels;
    this.bpm = bpm;
    this.onHit = onHit;
    app.audio.loop(style, bpm);
    this.notes = [];
    let last = -1;
    for (let b = 6; b < beats; b++) {
      if (Math.random() < density + (b % 4 === 0 ? 0.4 : 0)) {
        let l;
        do l = Math.floor(Math.random() * 4);
        while (l === last && Math.random() < 0.7);
        last = l;
        this.notes.push({ b, l });
        if (b > beats * 0.5 && Math.random() < 0.2) this.notes.push({ b: b + 0.5, l: (l + 1 + Math.floor(Math.random() * 3)) % 4 });
      }
    }
    this.cv = h('canvas.lane');
    app.ui.hud.append(this.cv);
    this.combo = 0;
    this.p = 0;
    this.g = 0;
    this.m = 0;
    this.fl = [0, 0, 0, 0];
    this.size();
  }
  size() {
    const w = Math.min(420, innerWidth * 0.86),
      hh = Math.min(300, innerHeight * 0.38),
      d = Math.min(2, devicePixelRatio);
    this.cv.width = w * d;
    this.cv.height = hh * d;
    this.cv.style.width = w + 'px';
    this.cv.style.height = hh + 'px';
  }
  get beat() {
    return this.app.audio.beat;
  }
  press(l) {
    const b = this.beat,
      s = 60 / this.bpm;
    let best = null,
      m = 0.19;
    for (const n of this.notes)
      if (!n.d && n.l === l) {
        const d = Math.abs(n.b - b) * s;
        if (d < m) {
          m = d;
          best = n;
        }
      }
    this.fl[l] = 1;
    if (!best) {
      this.combo = 0;
      this.j = ['Early', '#ff7a6b', 1];
      this.onHit?.(l, 0);
      return;
    }
    best.d = 1;
    const q = m < 0.075 ? 2 : 1;
    q === 2 ? this.p++ : this.g++;
    this.combo++;
    this.max = Math.max(this.max || 0, this.combo);
    this.j = [q === 2 ? 'PERFECT' : 'GOOD', q === 2 ? '#7dffb0' : '#ffd34d', 1];
    this.app.input.rumble(0.25, 50);
    this.onHit?.(l, q);
  }
  update(dt) {
    const b = this.beat,
      x = this.cv.getContext('2d'),
      W = this.cv.width,
      H = this.cv.height,
      s = 60 / this.bpm;
    for (const n of this.notes)
      if (!n.d && (b - n.b) * s > 0.19) {
        n.d = 2;
        this.m++;
        this.combo = 0;
        this.j = ['MISS', '#ff7a6b', 1];
        this.onHit?.(n.l, -1);
      }
    x.clearRect(0, 0, W, H);
    const top = 0.5,
      X = (l, u) => W / 2 + (l - 2) * W * 0.235 * lerp(top, 1, u),
      Y = u => H * (0.04 + 0.8 * u * u * 0.4 + 0.8 * u * 0.6);
    x.beginPath();
    x.moveTo(X(0, 0), Y(0));
    x.lineTo(X(4, 0), Y(0));
    x.lineTo(X(4, 1.12), Y(1.12));
    x.lineTo(X(0, 1.12), Y(1.12));
    x.fillStyle = 'rgba(6,10,18,.72)';
    x.fill();
    const col = ['#ff6a5a', '#ffd34d', '#5ec8ff', '#7dffb0'];
    for (let l = 0; l < 4; l++) {
      this.fl[l] = Math.max(0, this.fl[l] - dt * 5);
      if (this.fl[l]) {
        x.globalAlpha = this.fl[l] * 0.35;
        x.fillStyle = col[l];
        x.beginPath();
        x.moveTo(X(l, 0.1), Y(0.1));
        x.lineTo(X(l + 1, 0.1), Y(0.1));
        x.lineTo(X(l + 1, 1.1), Y(1.1));
        x.lineTo(X(l, 1.1), Y(1.1));
        x.fill();
        x.globalAlpha = 1;
      }
      x.strokeStyle = 'rgba(255,255,255,.18)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(X(l, 0), Y(0));
      x.lineTo(X(l, 1.12), Y(1.12));
      x.stroke();
      x.strokeStyle = col[l];
      x.lineWidth = W * 0.009;
      x.beginPath();
      x.ellipse(X(l + 0.5, 1), Y(1), W * 0.095, H * 0.05, 0, 0, 7);
      x.stroke();
    }
    for (const n of this.notes) {
      const u = 1 - (n.b - b) / 5;
      if (n.d === 1 || u < 0 || u > 1.12) continue;
      const k = lerp(top, 1, u);
      x.globalAlpha = Math.min(1, u * 5) * (n.d ? 0.3 : 1);
      x.fillStyle = col[n.l];
      x.beginPath();
      x.ellipse(X(n.l + 0.5, u), Y(u), W * 0.088 * k, H * 0.046 * k, 0, 0, 7);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,.75)';
      x.beginPath();
      x.ellipse(X(n.l + 0.5, u), Y(u) - H * 0.012 * k, W * 0.05 * k, H * 0.018 * k, 0, 0, 7);
      x.fill();
      x.globalAlpha = 1;
    }
    if (this.j && (this.j[2] -= dt * 1.6) > 0) {
      x.globalAlpha = Math.min(1, this.j[2] * 2);
      x.fillStyle = this.j[1];
      x.textAlign = 'center';
      x.font = `800 ${H * 0.13}px "Barlow Condensed"`;
      x.fillText(this.j[0] + (this.combo > 3 ? '  ×' + this.combo : ''), W / 2, H * 0.5);
      x.globalAlpha = 1;
    }
  }
  acc() {
    const n = this.p + this.g + this.m;
    return n ? (this.p + this.g * 0.7) / n : 0;
  }
  stop() {
    this.cv.remove();
    this.app.audio.stopLoop();
  }
}
