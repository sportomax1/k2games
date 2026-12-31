// All sound is synthesised: crowd bed, ball, rim, net, whistle, horn, organ and DJ loops.
export class Audio {
  constructor() {
    this.on = true;
    this.vol = 0.8;
    this.voice = true;
    this.crowdK = 0.2;
    this.crowdV = this.musicK = 1;
  }
  start() {
    if (this.c) {
      if (this.c.state === 'suspended') this.c.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = (this.c = new C());
    this.out = c.createGain();
    this.out.gain.value = this.on ? this.vol : 0;
    const cmp = c.createDynamicsCompressor();
    this.out.connect(cmp);
    cmp.connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = 0.55 * this.musicK;
    this.music.connect(this.out);
    const n = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)),
      d = n.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.96 + w * 0.04;
      d[i] = w * 0.35 + b * 3;
    }
    const imp = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const q = imp.getChannelData(ch);
      for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 2.6);
    }
    this.rev = c.createConvolver();
    this.rev.buffer = imp;
    const rg = c.createGain();
    rg.gain.value = 0.28;
    this.rev.connect(rg);
    rg.connect(this.out);
    const bed = (f, q, g, rate) => {
      const s = c.createBufferSource();
      s.buffer = n;
      s.loop = true;
      s.playbackRate.value = rate;
      const fl = c.createBiquadFilter();
      fl.type = 'bandpass';
      fl.frequency.value = f;
      fl.Q.value = q;
      const a = c.createGain();
      a.gain.value = 0;
      s.connect(fl);
      fl.connect(a);
      a.connect(this.out);
      s.start(0, Math.random() * 2);
      return { a, fl, g };
    };
    this.bed = [bed(420, 0.6, 0.22, 0.7), bed(950, 0.8, 0.2, 1), bed(2100, 1, 0.07, 1.15)];
  }
  // Crowd and music against everything else.
  mix(crowd = 1, music = 1) {
    this.crowdV = crowd;
    this.musicK = music;
    this.music?.gain.setTargetAtTime(0.55 * music, this.c.currentTime, 0.05);
  }
  set(on, vol) {
    if (this.on && !on) window.speechSynthesis?.cancel();
    this.on = on;
    if (vol != null) this.vol = vol;
    if (this.out) this.out.gain.setTargetAtTime(on ? this.vol : 0, this.c.currentTime, 0.05);
  }
  crowd(k, dt) {
    if (!this.c) return;
    this.crowdK += (k - this.crowdK) * Math.min(1, dt * 4);
    const t = this.c.currentTime,
      v = this.crowdK;
    this.bed.forEach((b, i) => b.a.gain.setTargetAtTime(this.crowdV * b.g * (i ? Math.pow(v, 1.4) : 0.12 + v * 0.8), t, 0.12));
    this.bed[1].fl.frequency.setTargetAtTime(800 + v * 500, t, 0.2);
  }
  // Where a sound goes: o.at3 = [left to right, how loud] places it on the court.
  to(o) {
    const out = o.bus || this.out;
    if (!o.at3 || !this.c.createStereoPanner) return out;
    const p = this.c.createStereoPanner(),
      g = this.c.createGain();
    p.pan.value = o.at3[0];
    g.gain.value = o.at3[1];
    p.connect(g);
    g.connect(out);
    return p;
  }
  tone(f, d, o = {}) {
    if (!this.c) return;
    const c = this.c,
      t = c.currentTime + (o.at || 0),
      s = c.createOscillator(),
      g = c.createGain();
    s.type = o.type || 'sine';
    s.frequency.setValueAtTime(f, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.v ?? 0.2, t + (o.a ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    s.connect(g);
    g.connect(this.to(o));
    if (o.rev) g.connect(this.rev);
    s.start(t);
    s.stop(t + d + 0.02);
  }
  burst(f, q, d, v, o = {}) {
    if (!this.c) return;
    const c = this.c,
      t = c.currentTime + (o.at || 0),
      s = c.createBufferSource(),
      fl = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    s.playbackRate.value = o.rate || 1.6;
    fl.type = o.type || 'bandpass';
    fl.frequency.setValueAtTime(f, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + d);
    fl.Q.value = q;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + (o.a ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    s.connect(fl);
    fl.connect(g);
    g.connect(this.to(o));
    if (o.rev) g.connect(this.rev);
    s.start(t, Math.random() * 2);
    s.stop(t + d + 0.02);
  }
  // Leather on hardwood: the slap, the hollow air inside, and the floor answering.
  bounce(v = 0.6, at3) {
    const k = 0.94 + Math.random() * 0.12;
    this.tone(112 * k, 0.12, { to: 60, v: 0.36 * v, rev: 1, at3 });
    this.tone(232 * k, 0.07, { to: 170, v: 0.09 * v, at3 });
    this.tone(905 * k, 0.045, { v: 0.018 * v, type: 'triangle', rev: 1, at3 });
    this.burst(760 + 500 * v, 0.8, 0.028, 0.17 * v, { rev: 1, at3 });
  }
  // Nothing but net is a crisp snap; one that touched iron first drops through softer.
  swish(clean = 1, at3) {
    const k = clean ? 1 : 0.55;
    this.burst(5200, 0.8, 0.07, 0.42 * k, { to: 3000, a: 0.004, rev: 1, at3 });
    this.burst(3300, 0.9, 0.24, 0.46 * k, { to: 1200, a: 0.03, at: 0.03, rev: 1, at3 });
    for (let i = 0; i < 3; i++) this.burst(2600 + Math.random() * 1800, 2, 0.03, 0.12 * k, { at: 0.09 + i * 0.035, at3 });
  }
  // The ring: partials of a steel hoop, ringing longer the harder it is hit, and the bolts rattling after.
  rim(v = 0.7, at3) {
    const k = 0.97 + Math.random() * 0.06,
      d = 0.22 + v * 0.42;
    for (const [f, g] of [
      [418, 0.17],
      [742, 0.08],
      [1135, 0.1],
      [1893, 0.055],
      [2710, 0.03],
    ])
      this.tone(f * k, d * (f > 1000 ? 0.7 : 1), { v: g * (0.3 + v), type: 'triangle', a: 0.002, rev: 1, at3 });
    this.tone(128, 0.09, { v: 0.24 * v, to: 90, at3 });
    this.burst(2200, 1.2, 0.03, 0.2 * v, { at3 });
    if (v > 0.45)
      for (let i = 1; i < 5; i++)
        this.burst(1500 + Math.random() * 900, 4, 0.025, 0.11 * v * (1 - i / 6), { at: i * 0.042 + Math.random() * 0.012, at3 });
  }
  // The glass: a dull, heavy knock.
  board(v = 0.6, at3) {
    this.tone(152, 0.16, { to: 104, v: 0.4 * v, rev: 1, at3 });
    this.tone(318, 0.1, { v: 0.11 * v, type: 'triangle', at3 });
    this.burst(620, 0.9, 0.05, 0.24 * v, { rev: 1, at3 });
  }
  // The whole basket taking a dunk.
  jam(v = 1, at3) {
    this.rim(1, at3);
    this.board(0.9 * v, at3);
    this.tone(62, 0.34, { to: 40, v: 0.5 * v });
    for (let i = 1; i < 8; i++) this.burst(1100 + Math.random() * 1500, 3, 0.03, 0.16 * v * (1 - i / 9), { at: i * 0.055, at3 });
  }
  whistle(n = 1) {
    for (let i = 0; i < n; i++)
      for (const f of [2350, 2480])
        for (let k = 0; k < 6; k++) this.tone(f + (k % 2) * 90, 0.06, { type: 'square', v: 0.035, at: i * 0.42 + k * 0.05, rev: 1 });
  }
  horn() {
    for (const f of [185, 233, 277]) this.tone(f, 1.25, { type: 'sawtooth', v: 0.12, a: 0.02, rev: 1 });
  }
  // Rubber gripping and letting go of polished maple: a fast chirp that is never the same twice.
  squeak(v = 0.6, at3) {
    const f = 1750 + Math.random() * 1500,
      d = 0.045 + Math.random() * 0.075,
      up = Math.random() < 0.6 ? 1.28 : 0.8,
      g = 0.03 * (0.5 + v);
    this.tone(f, d, { to: f * up, v: g, a: 0.008, rev: 1, at3 });
    this.tone(f * 2.02, d * 0.8, { to: f * 2.02 * up, v: g * 0.4, a: 0.006, at3 });
    this.burst(f * 1.5, 7, d, g * 2.2, { to: f * 1.5 * up, a: 0.006, at3 });
    // A second, shorter chirp from the other foot.
    if (v > 0.6 && Math.random() < 0.5) this.tone(f * 1.12, 0.04, { to: f * 1.3, v: g * 0.7, at: d + 0.05, a: 0.006, rev: 1, at3 });
  }
  foot(v, at3, left) {
    this.burst((230 + Math.random() * 90) * (left ? 0.9 : 1.06), 1, 0.04, 0.05 + 0.07 * v, { rate: 1.1, at3 });
  }
  land(at3, v = 0.8) {
    this.tone(84, 0.12, { to: 52, v: 0.2 * v, at3 });
    this.burst(300, 0.8, 0.07, 0.2 * v, { rev: 1, at3 });
  }
  // The building holding its breath, and thousands of people seeing the same thing at once.
  hush(v = 1) {
    this.burst(520, 1.6, 1.15, 0.16 * v, { a: 0.7, to: 900, rate: 0.8 });
  }
  // The bench losing it: a handful of voices, close together, each shouting its own thing.
  bench(v = 1, at3) {
    for (let i = 0; i < 5; i++) {
      const f = 150 + Math.random() * 130,
        at = 0.08 + Math.random() * 0.3,
        d = 0.3 + Math.random() * 0.4;
      this.tone(f, d, { to: f * (0.75 + Math.random() * 0.2), type: 'sawtooth', v: 0.014 * v, a: 0.05, at, rev: 1, at3 });
      this.burst(f * 4.2, 5, d, 0.12 * v, { to: f * 3.2, a: 0.05, at, rev: 1, at3 });
    }
    for (let i = 0; i < 9; i++) this.burst(1300 + Math.random() * 900, 1.4, 0.03, 0.09 * v, { at: 0.35 + i * 0.11 + Math.random() * 0.05, at3 });
  }
  gasp(v = 1) {
    for (const [f, q, g] of [
      [560, 2.4, 0.5],
      [1050, 3, 0.36],
      [2500, 3, 0.1],
    ])
      this.burst(f, q, 1.3, g * v, { a: 0.09, to: f * 0.72, rate: 0.85, rev: 1 });
  }
  click() {
    this.tone(720, 0.05, { type: 'triangle', v: 0.09 });
  }
  // ---- menus
  press() {
    this.tone(520, 0.05, { type: 'triangle', v: 0.1, to: 640 });
  }
  go() {
    this.tone(440, 0.07, { type: 'triangle', v: 0.13 });
    this.tone(660, 0.14, { type: 'triangle', v: 0.13, at: 0.06 });
  }
  close() {
    this.tone(480, 0.07, { type: 'triangle', v: 0.09, to: 330 });
  }
  join() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', v: 0.13, at: i * 0.08 }));
  }
  // ---- walking around and handling things
  // hard: a bare floor (court, concourse), else carpet or grass.
  // Left and right foot do not sound the same.
  step(run, hard = 1, left = 0) {
    this.burst((hard ? 420 + Math.random() * 160 : 240) * (left ? 0.86 : 1.06), 1.1, 0.055, run ? 0.13 : 0.075, { rate: 1.2 });
    if (hard) this.burst(2600, 1.5, 0.018, 0.03);
  }
  door() {
    this.burst(700, 0.8, 0.24, 0.12, { to: 260, a: 0.05 });
    this.tone(150, 0.09, { v: 0.16, to: 90, at: 0.2 });
  }
  ding() {
    this.tone(1319, 0.5, { v: 0.12, rev: 1 });
    this.tone(1047, 0.7, { v: 0.12, at: 0.22, rev: 1 });
  }
  grab() {
    this.burst(1500, 1, 0.05, 0.1, { to: 2600 });
  }
  drop() {
    this.tone(170, 0.08, { to: 90, v: 0.2 });
    this.burst(800, 0.9, 0.05, 0.1);
  }
  // ---- on the ball
  whoosh() {
    this.burst(900, 1.2, 0.14, 0.12, { to: 2400, a: 0.03 });
  }
  catch() {
    this.burst(650, 0.9, 0.05, 0.2);
    this.tone(180, 0.05, { v: 0.12, to: 120 });
  }
  snatch() {
    this.burst(1300, 0.9, 0.07, 0.28);
    this.tone(330, 0.09, { type: 'triangle', v: 0.12, to: 520, at: 0.03 });
  }
  warm(fire) {
    this.burst(500, 0.6, fire ? 0.9 : 0.5, fire ? 0.35 : 0.18, { to: 2600, a: 0.15, rev: 1 });
    if (fire) this.tone(110, 0.6, { type: 'sawtooth', v: 0.12, to: 330 });
  }
  cold() {
    [1760, 1480, 1175].forEach((f, i) => this.tone(f, 0.3, { v: 0.05, at: i * 0.09, rev: 1 }));
  }
  tick() {
    this.tone(1250, 0.045, { type: 'square', v: 0.045 });
  }
  thump(v = 1) {
    this.tone(64, 0.14, { to: 42, v: 0.3 * v });
    this.tone(58, 0.16, { to: 38, v: 0.22 * v, at: 0.17 });
  }
  ok() {
    this.tone(660, 0.09, { v: 0.14, type: 'triangle' });
    this.tone(990, 0.16, { v: 0.14, type: 'triangle', at: 0.08 });
  }
  bad() {
    this.tone(210, 0.22, { to: 130, v: 0.16, type: 'sawtooth' });
  }
  cash() {
    this.tone(1568, 0.08, { v: 0.1, type: 'square' });
    this.tone(2093, 0.2, { v: 0.1, type: 'square', at: 0.07 });
  }
  roar(v = 1) {
    this.burst(1000, 0.5, 2.2, 0.5 * v, { a: 0.16, rate: 1, rev: 1 });
  }
  // A low, long complaint from the stands.
  boo(v = 0.5) {
    const t = this.c?.currentTime;
    if (t == null || t < (this.booT || 0)) return;
    this.booT = t + 5;
    this.burst(260, 2.2, 1.6, 0.5 * v, { a: 0.25, to: 190, rate: 0.7 });
  }
  aww() {
    this.burst(480, 1.4, 1.1, 0.4, { a: 0.1, to: 260, rate: 0.8 });
  }
  sizzle() {
    this.burst(5200, 0.7, 0.5, 0.1, { a: 0.05 });
  }
  pour() {
    this.burst(1700, 2, 0.2, 0.1, { a: 0.03 });
  }
  // Air drawn in before a big move, and the crack when it lands.
  rise(big) {
    this.burst(260, 0.8, big ? 0.7 : 0.35, big ? 0.3 : 0.18, { to: 3200, a: big ? 0.5 : 0.22, rev: 1 });
    this.tone(70, big ? 0.8 : 0.4, { type: 'sawtooth', v: 0.07, to: 260 });
  }
  slam() {
    this.tone(46, 0.9, { to: 28, v: 0.55 });
    this.burst(2600, 0.5, 0.18, 0.5);
    this.burst(700, 0.4, 0.9, 0.35, { to: 120, rev: 1 });
    this.tone(1900, 0.5, { v: 0.05, to: 900, rev: 1 });
  }
  boom() {
    this.tone(90, 0.35, { to: 35, v: 0.5 });
    this.burst(300, 0.5, 0.3, 0.5);
  }
  // A held singing voice: two detuned reeds through vowel-shaped filters.
  sing(f, v = 1) {
    if (!this.c) return;
    const c = this.c,
      t = c.currentTime;
    if (!this.vox) {
      const g = c.createGain(),
        o = [0, 1].map(i => {
          const s = c.createOscillator();
          s.type = 'sawtooth';
          s.detune.value = i ? 7 : -7;
          s.start();
          return s;
        }),
        lfo = c.createOscillator(),
        lg = c.createGain();
      g.gain.value = 0;
      lfo.frequency.value = 5.4;
      lg.gain.value = 16;
      lfo.connect(lg);
      lfo.start();
      for (const s of o) lg.connect(s.detune);
      for (const [fr, q, k] of [
        [720, 5, 1],
        [1180, 7, 0.6],
        [2700, 8, 0.25],
      ]) {
        const b = c.createBiquadFilter(),
          bg = c.createGain();
        b.type = 'bandpass';
        b.frequency.value = fr;
        b.Q.value = q;
        bg.gain.value = k;
        for (const s of o) s.connect(b);
        b.connect(bg);
        bg.connect(g);
      }
      g.connect(this.out);
      g.connect(this.rev);
      this.vox = { g, o, lfo };
    }
    for (const s of this.vox.o) s.frequency.setTargetAtTime(f, t, 0.03);
    this.vox.g.gain.setTargetAtTime(0.42 * v, t, 0.05);
  }
  singOff() {
    if (!this.vox) return;
    const { g, o, lfo } = this.vox;
    this.vox = null;
    g.gain.setTargetAtTime(0, this.c.currentTime, 0.05);
    for (const s of [...o, lfo]) s.stop(this.c.currentTime + 0.4);
  }
  // ---- step-sequenced loops for DJ, mascot and shows; beat = quarter notes since start
  loop(style = 'hype', bpm = 112) {
    this.stopLoop();
    if (!this.c) {
      this.lp = { t0: performance.now() / 1000, bpm, style, perf: 1 };
      return;
    }
    this.lp = { style, bpm, t0: this.c.currentTime + 0.08, n: 0 };
  }
  stopLoop() {
    this.lp = null;
  }
  get beat() {
    const l = this.lp;
    if (!l) return (performance.now() / 1000) * 1.9;
    const now = l.perf ? performance.now() / 1000 : this.c.currentTime;
    return Math.max(0, ((now - l.t0) * l.bpm) / 60);
  }
  update() {
    const l = this.lp;
    if (!l || l.perf || this.c.state !== 'running') return;
    const st = 60 / l.bpm / 4;
    while (l.t0 + l.n * st < this.c.currentTime + 0.14) {
      const at = Math.max(0, l.t0 + l.n * st - this.c.currentTime),
        s = l.n % 16,
        bar = Math.floor(l.n / 16) % 4,
        B = this.music,
        kick = () => this.tone(150, 0.22, { to: 42, v: 0.7, at, bus: B }),
        sn = v => this.burst(1900, 0.6, 0.16, 0.5 * v, { at, bus: B }),
        hat = v => this.burst(8500, 1.2, 0.045, 0.22 * v, { at, bus: B }),
        bass = (f, d = 0.2) => this.tone(f, d, { type: 'sawtooth', v: 0.17, at, bus: B }),
        org = f => {
          this.tone(f, 0.26, { type: 'square', v: 0.07, at, bus: B });
          this.tone(f * 2, 0.26, { v: 0.06, at, bus: B });
        };
      if (l.style === 'hype') {
        if (s % 4 === 0 || s === 10) kick();
        if (s === 4 || s === 12) sn(1);
        if (s % 2 === 0) hat(s % 4 ? 1 : 0.5);
        if ([0, 3, 6, 8, 11, 14].includes(s)) bass([55, 55, 65.4, 49][bar]);
        if (bar > 1 && s % 4 === 2) org([440, 523, 392, 349][bar]);
      } else if (l.style === 'defense') {
        if ([0, 4, 8, 10, 12].includes(s)) {
          kick();
          sn(0.6);
        }
        if (s === 0 || s === 4) org(262);
        if (s === 8) org(330);
      } else if (l.style === 'band') {
        // Pep band: l.mix says who is playing, from 0 to 1 each.
        const m = l.mix || { drums: 1, brass: 1, low: 1, cym: 1 },
          T = [523, 523, 659, 784, 659, 523, 587, 698][s >> 1] * [1, 1, 0.89, 1][bar];
        if (m.drums > 0.05) {
          if (s % 8 === 0) this.tone(130, 0.24, { to: 46, v: 0.7 * m.drums, at, bus: B });
          if (s % 2 === 0 || s === 11 || s === 15) this.burst(2300, 0.7, 0.09, (s % 8 === 4 ? 0.6 : 0.26) * m.drums, { at, bus: B });
        }
        if (m.brass > 0.05 && [0, 3, 4, 6, 8, 10, 12].includes(s))
          for (const [q, v] of [
            [1, 0.075],
            [0.75, 0.05],
            [0.5, 0.045],
          ])
            this.tone(T * q, s % 8 === 4 ? 0.3 : 0.16, { type: 'sawtooth', v: v * m.brass, at, a: 0.015, bus: B });
        if (m.low > 0.05 && s % 4 === 0)
          this.tone([65.4, 98, 65.4, 73.4][s >> 2] * [1, 1, 0.89, 1][bar], 0.3, { type: 'square', v: 0.13 * m.low, at, a: 0.02, bus: B });
        if (m.cym > 0.05 && s % 8 === 0) this.burst(6500, 0.4, 0.7, 0.3 * m.cym, { at, bus: B });
      } else if (l.style === 'organ') {
        const m = [262, 330, 392, 523, 392, 330, 392, 523];
        if (s % 2 === 0) org(m[s / 2] * [1, 1, 1.125, 1.335][bar]);
        if (s % 4 === 0) kick();
      } else if (l.style === 'chill') {
        if (s === 0 || s === 7) kick();
        if (s === 4 || s === 12) sn(0.5);
        if (s % 2) hat(0.4);
        if (s % 8 === 0)
          for (const f of [
            [220, 262, 330],
            [196, 247, 294],
            [175, 220, 262],
            [196, 247, 330],
          ][bar])
            this.tone(f, 1.2, { type: 'triangle', v: 0.06, at, a: 0.03, bus: B });
        if (s === 0 || s === 10) bass([55, 49, 43.6, 49][bar], 0.35);
      } else {
        if (s % 4 === 0) kick();
        if (s % 4 === 2) hat(1);
        if (s === 4 || s === 12) sn(0.9);
        if (s % 2 === 0)
          this.tone([220, 262, 330, 392, 330, 262, 294, 330][s / 2] * [1, 1, 0.89, 1.12][bar], 0.12, { type: 'sawtooth', v: 0.07, at, bus: B });
        if (s % 4 === 2) bass([110, 110, 98, 123][bar] / 2, 0.16);
      }
      l.n++;
    }
  }
  pad(i) {
    [
      () => {
        this.boom();
      },
      () => {
        for (let k = 0; k < 4; k++) this.burst(1500, 0.7, 0.12, 0.5, { at: k * 0.09 });
      },
      () => {
        for (const f of [392, 494, 587, 784]) this.tone(f, 0.5, { type: 'sawtooth', v: 0.07 });
      },
      () => this.tone(300, 0.6, { to: 1400, type: 'sawtooth', v: 0.12 }),
      () => this.horn(),
    ][i % 5]();
  }
  say(t, o = {}) {
    if (!this.voice || !this.on || !window.speechSynthesis) return;
    try {
      if (o.cut !== false) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t);
      u.rate = o.rate || 1.04;
      u.pitch = o.pitch || 0.85;
      u.volume = Math.min(1, this.vol);
      speechSynthesis.speak(u);
    } catch {}
  }
}
