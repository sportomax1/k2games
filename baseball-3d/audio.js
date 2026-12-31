// All sound is synthesized: crowd, bat, mitt, organ. The announcer uses the browser's own voice.
export class Sound {
  constructor() { this.on = true; this.pa = true; this.level = 0.2; }
  start() {
    if (this.c) { this.c.resume?.(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = (this.c = new A()), m = (this.m = c.createGain()); m.gain.value = this.on ? 0.8 : 0; const k = c.createDynamicsCompressor(); m.connect(k); k.connect(c.destination);
    const n = c.sampleRate * 4, b = (this.noise = c.createBuffer(2, n, c.sampleRate)); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let a = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = a * 0.96 + w * 0.04; d[i] = a * 4 + w * 0.12; } }
    const loop = (f, q, g) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const F = c.createBiquadFilter(); F.type = 'bandpass'; F.frequency.value = f; F.Q.value = q; const G = c.createGain(); G.gain.value = g; s.connect(F); F.connect(G); G.connect(m); s.start(0, Math.random() * 3); return G; };
    this.low = loop(420, 0.5, 0.05); this.high = loop(1150, 0.7, 0.0);
  }
  mute(v) { this.on = !v; if (this.m) this.m.gain.setTargetAtTime(v ? 0 : 0.8, this.c.currentTime, 0.05); if (v) speechSynthesis?.cancel(); }
  crowd(x) { if (!this.c) return; const t = this.c.currentTime; this.low.gain.setTargetAtTime(0.05 + x * 0.26, t, 0.35); this.high.gain.setTargetAtTime(Math.max(0, x - 0.2) * 0.3, t, 0.3); }
  burst(f, q, g, d, type = 'bandpass', at = 0) { const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.noise; const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const G = c.createGain(); G.gain.setValueAtTime(g, t); G.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(F); F.connect(G); G.connect(this.m); s.start(t, Math.random() * 3); s.stop(t + d); }
  tone(f, g, d, type = 'sine', at = 0, f2) { const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), G = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); G.gain.setValueAtTime(0.0001, t); G.gain.linearRampToValueAtTime(g, t + 0.004); G.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(G); G.connect(this.m); o.start(t); o.stop(t + d + 0.02); }
  crack(q) { this.burst(1900 + q * 900, 1.2, 1.6 + q, 0.07); this.tone(1050 + q * 260, 0.5 + q * 0.3, 0.09, 'triangle', 0, 500); this.burst(300, 1, 1.0, 0.12, 'lowpass'); }
  mitt(v = 1) { this.burst(700, 0.8, 1.5 * v, 0.09); this.tone(170, 0.6 * v, 0.1, 'sine', 0, 70); }
  whoosh() { this.burst(900, 0.6, 0.35, 0.2); } step() { this.burst(260, 0.8, 0.12, 0.06, 'lowpass'); }
  click() { this.tone(620, 0.08, 0.05, 'triangle'); } good() { this.tone(660, 0.14, 0.12, 'triangle'); this.tone(990, 0.14, 0.2, 'triangle', 0.08); } bad() { this.tone(220, 0.16, 0.22, 'sawtooth', 0, 150); }
  clap(g = 1) { for (let i = 0; i < 7; i++) this.burst(1300 + Math.random() * 700, 1, 0.22 * g, 0.05, 'bandpass', Math.random() * 0.03); }
  organ(k) { const S = { charge: [[392, 0, .16], [523, .16, .16], [659, .32, .16], [784, .48, .3], [659, .78, .16], [784, .94, .6]], up: [[523, 0, .2], [587, .2, .2], [659, .4, .2], [698, .6, .2], [784, .8, .5]], walk: [[262, 0, .2], [330, .25, .2], [392, .5, .2], [330, .75, .2], [440, 1, .2], [392, 1.25, .4]], sad: [[392, 0, .3], [370, .3, .3], [349, .6, .3], [330, .9, .8]] }[k]; S?.forEach(([f, t, d]) => { for (const [m, g] of [[1, .07], [2, .035], [3, .018], [0.5, .04]]) this.tone(f * m, g, d + 0.12, 'sine', t); }); }
  horn() { for (const f of [116, 146, 174, 233]) this.tone(f, 0.16, 1.8, 'sawtooth'); } boom(at = 0) { this.burst(120, 0.7, 2.2, 0.7, 'lowpass', at); this.burst(2400, 0.6, 0.35, 0.5, 'bandpass', at + 0.05); }
  say(t, o = {}) { if (!this.on || !this.pa || !window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(t); u.rate = o.rate || 0.95; u.pitch = 0.75; u.volume = 0.85; if (o.now) speechSynthesis.cancel(); if (speechSynthesis.pending) return; speechSynthesis.speak(u); }
}
