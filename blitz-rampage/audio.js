// All sound is synthesised: crowd bed, hits, whistle, horns.
let A = null, out, crowd, crowdF, nb, on = true, ex = .1;
export function audioOn(v) { on = v; if (out) out.gain.setTargetAtTime(v ? .8 : 0, A.currentTime, .05); }
export function unlock() {
  if (!A) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; A = new C(); out = A.createGain(); out.gain.value = on ? .8 : 0; const cp = A.createDynamicsCompressor(); out.connect(cp); cp.connect(A.destination); nb = A.createBuffer(1, A.sampleRate * 3, A.sampleRate); const d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * .96 + w * .04; d[i] = l * 3 + w * .12; } const s = A.createBufferSource(); s.buffer = nb; s.loop = true; crowdF = A.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 520; crowdF.Q.value = .45; crowd = A.createGain(); crowd.gain.value = 0; s.connect(crowdF); crowdF.connect(crowd); crowd.connect(out); s.start(); }
  if (A.state === 'suspended') A.resume();
}
export function crowdLevel(e, active) { if (!A) return; ex = e; const t = A.currentTime; crowd.gain.setTargetAtTime(active ? .05 + e * .55 : .02, t, .25); crowdF.frequency.setTargetAtTime(430 + e * 700, t, .3); }
const noise = (t, d, f, q, g, type = 'bandpass', f2) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), v = A.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(b); b.connect(v); v.connect(out); s.start(t, Math.random() * 2); s.stop(t + d + .05); };
const osc = (t, d, f, g, type = 'sine', f2, at = .005) => { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); v.gain.setValueAtTime(.0001, t); v.gain.linearRampToValueAtTime(g, t + at); v.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(v); v.connect(out); o.start(t); o.stop(t + d + .05); };
export function sfx(n, k = 1) {
  if (!A || !on) return; const t = A.currentTime;
  switch (n) {
    case 'hit': osc(t, .22, 120 * (1.2 - k * .2), .5 * k, 'sine', 38); noise(t, .1, 1900, .7, .7 * k); noise(t, .2, 320, .8, .9 * k); if (k > 1) { noise(t + .03, .3, 900, .5, .5); osc(t, .4, 70, .5, 'triangle', 28); } break;
    case 'whistle': for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) osc(t + i * .24 + j * .021, .026, 2350 + (j % 2) * 160, .07, 'square'); break;
    case 'snap': noise(t, .06, 700, 1, .5); osc(t, .07, 190, .18, 'triangle', 90); break;
    case 'throw': noise(t, .2, 900, 1.2, .3, 'bandpass', 2600); break;
    case 'catch': noise(t, .07, 1300, 1, .7); osc(t, .08, 240, .25, 'triangle', 110); break;
    case 'kick': osc(t, .16, 170, .6, 'sine', 50); noise(t, .08, 800, .8, .7); break;
    case 'doink': for (const [f, g] of [[410, .4], [663, .28], [1090, .18], [1710, .1]]) osc(t, .9, f, g, 'sine', f * .99); noise(t, .04, 2400, 1, .7); break;
    case 'move': noise(t, .13, 600, .9, .3, 'bandpass', 1500); break;
    case 'ui': osc(t, .05, 620, .06, 'triangle', 760); break; case 'ok': osc(t, .06, 520, .08, 'triangle'); osc(t + .06, .1, 780, .08, 'triangle'); break;
    case 'cheer': noise(t, 1.8 * k, 700, .4, .5 * k, 'bandpass', 1100); break; case 'groan': noise(t, 1.2, 420, .7, .55, 'bandpass', 230); break;
    case 'td': [[0, 196], [0, 247], [0, 294], [.2, 262], [.2, 330], [.2, 392], [.42, 294], [.42, 370], [.42, 440], [.42, 587]].forEach(([d, f]) => { osc(t + d, d > .4 ? 1.1 : .22, f, .075, 'sawtooth', f, .02); osc(t + d, d > .4 ? 1.1 : .22, f * 1.005, .05, 'square', f, .02); }); break;
    case 'fire': noise(t, .7, 260, .6, .8, 'bandpass', 1400); break; case 'int': [392, 311, 233].forEach((f, i) => osc(t + i * .11, .24, f, .1, 'sawtooth')); break;
  }
}
