// Synthesised sound: lake, wind, crickets, engines and small effects. No audio files.
let ctx = null,
  master,
  lake,
  wind,
  engine,
  engineGain,
  engineFilter,
  cricketAt = 0,
  muted = false;

function noise(seconds) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate),
    d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) d[i] = last = last * 0.97 + (Math.random() * 2 - 1) * 0.12;
  // Crossfade the ends so the loop has no click
  const n = 4000;
  for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
  return b;
}
function bed(freq, lfoRate, depth) {
  const s = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain(),
    l = ctx.createOscillator(),
    lg = ctx.createGain(),
    out = ctx.createGain();
  s.buffer = noise(5);
  s.loop = true;
  s.loopEnd = 5 - 4000 / ctx.sampleRate;
  f.type = 'lowpass';
  f.frequency.value = freq;
  l.frequency.value = lfoRate;
  lg.gain.value = depth;
  g.gain.value = 1 - depth;
  l.connect(lg).connect(g.gain);
  s.connect(f).connect(g).connect(out).connect(master);
  out.gain.value = 0;
  s.start();
  l.start();
  return out;
}
export function unlock() {
  if (ctx) return ctx.state === 'suspended' && ctx.resume();
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  ctx = new A();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.6;
  master.connect(ctx.destination);
  lake = bed(700, 0.23, 0.45);
  wind = bed(320, 0.07, 0.6);
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 260;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engine.connect(engineFilter).connect(engineGain).connect(master);
  engine.start();
}
export function setMuted(m) {
  muted = m;
  if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.05);
}
export function suspend(hidden) {
  if (ctx) hidden ? ctx.suspend() : ctx.resume();
}
function tone(freq, { type = 'sine', at = 0, length = 0.4, volume = 0.14, slide = 1 } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + length + 0.02);
}
function burst(freq, length, volume, type = 'bandpass') {
  if (!ctx) return;
  const s = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain(),
    t = ctx.currentTime;
  burst.buffer ||= noise(1.5);
  s.buffer = burst.buffer;
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(freq * 0.35, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.3, length);
}
const PENTA = [0, 2, 4, 7, 9];
export const sfx = {
  chime: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.09, length: 0.7, volume: 0.09 })),
  pluck: (n) => tone(220 * 2 ** ((PENTA[n % 5] + 12 * Math.floor(n / 5)) / 12), { type: 'triangle', length: 0.8, volume: 0.16 }),
  note: (hz, at = 0) => {
    tone(hz, { type: 'triangle', at, length: 1.5, volume: 0.13 });
    tone(hz * 2, { at, length: 0.6, volume: 0.04 });
  },
  click: () => tone(1500, { type: 'square', length: 0.03, volume: 0.02 }),
  good: () => [660, 880].forEach((f, i) => tone(f, { at: i * 0.07, length: 0.25, volume: 0.1 })),
  bad: () => tone(190, { type: 'triangle', length: 0.4, volume: 0.16, slide: 0.6 }),
  splash: (p = 1) => burst(1800, 0.35 + p * 0.3, Math.min(1, 0.35 + p * 0.35)),
  whoosh: () => burst(900, 0.35, 0.35),
  sizzle: () => burst(5200, 0.4, 0.4, 'highpass'),
  shutter: () => {
    burst(4200, 0.05, 0.9, 'highpass');
    setTimeout(() => burst(3000, 0.05, 0.7, 'highpass'), 80);
  },
};
export function ambience({ water, night, speed, motor, outdoors }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  lake.gain.setTargetAtTime(water ? 0.32 + Math.min(0.5, speed * 0.03) : 0, t, 0.4);
  wind.gain.setTargetAtTime(outdoors ? 0.16 : 0, t, 0.8);
  engineGain.gain.setTargetAtTime(motor ? 0.035 + Math.min(0.05, speed * 0.004) : 0, t, 0.15);
  engine.frequency.setTargetAtTime(motor * (1 + speed * 0.055), t, 0.12);
  engineFilter.frequency.setTargetAtTime(220 + speed * 22, t, 0.12);
  if (night > 0.6 && outdoors && t > cricketAt) {
    cricketAt = t + 0.7 + Math.random() * 1.3;
    for (let i = 0; i < 3; i++) tone(4100 + Math.random() * 120, { at: i * 0.055, length: 0.045, volume: 0.012 });
  }
}
