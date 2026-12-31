// Every device ends up as {x, y, turbo, b:{A,B,X,Y,L,R}} on a player seat.
const KEYS = { Space: 'A', KeyJ: 'A', KeyE: 'B', KeyK: 'B', KeyQ: 'X', KeyU: 'X', KeyF: 'Y', KeyI: 'Y', KeyR: 'L', KeyO: 'L', KeyV: 'R', KeyL: 'R' };
export const KEYNAME = { A: 'SPACE', B: 'E', X: 'Q', Y: 'F', L: 'R', R: 'V' };
export const PSNAME = { A: '✕', B: '○', X: '□', Y: '△', L: 'L1', R: 'R1' }, XBNAME = { A: 'A', B: 'B', X: 'X', Y: 'Y', L: 'LB', R: 'RB' };
const blank = () => ({ x: 0, y: 0, turbo: false, b: {}, hit: {} }); // hit: taps not yet seen by a frame
export class Input {
  constructor() {
    this.keys = {}; this.tap = {}; this.touch = blank(); this.pads = new Map(); this.phones = new Map(); this.last = 'key'; this.onMenu = null; this.onPads = null; this.seat = {}; this.prev = {}; this.navT = 0;
    addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (!e.repeat) { this.keys[e.code] = this.tap[e.code] = true; this.last = 'key'; this.onKey?.(e.code); } });
    addEventListener('keyup', e => { delete this.keys[e.code]; }); addEventListener('blur', () => { this.keys = {}; Object.assign(this.touch, blank()); });
    addEventListener('gamepadconnected', () => this.poll()); addEventListener('gamepaddisconnected', e => { this.pads.delete(e.gamepad.index); this.onPads?.(); });
  }
  key() { const k = this.keys, d = (a, b) => (k[a] || k[b] ? 1 : 0), s = blank(); s.x = d('KeyD', 'ArrowRight') - d('KeyA', 'ArrowLeft'); s.y = d('KeyW', 'ArrowUp') - d('KeyS', 'ArrowDown'); s.turbo = !!(k.ShiftLeft || k.ShiftRight); const t = this.tap; this.tap = {}; for (const c in KEYS) if (k[c] || t[c]) s.b[KEYS[c]] = true; (this.digits || []).forEach((b, i) => { if (b && (k['Digit' + (i + 1)] || t['Digit' + (i + 1)])) s.b[b] = true; }); return s; }
  poll() {
    let list = []; try { list = [...(navigator.getGamepads?.() || [])]; } catch { /* blocked by the browser */ } let fresh = false;
    for (const g of list) {
      if (!g || !g.connected) continue; let p = this.pads.get(g.index); if (!p) { p = { id: 'pad' + g.index, ps: /sony|dualsense|dualshock|054c|playstation/i.test(g.id), prev: {}, s: blank() }; this.pads.set(g.index, p); fresh = true; }
      const s = blank(), B = i => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > .5)); let x = g.axes[0] || 0, y = -(g.axes[1] || 0); const m = Math.hypot(x, y); if (m < .17) x = y = 0; else { const k = Math.min(1, (m - .17) / .78) / m; x *= k; y *= k; } if (B(15)) x = 1; if (B(14)) x = -1; if (B(12)) y = 1; if (B(13)) y = -1; s.x = x; s.y = y;
      ['A', 'B', 'X', 'Y', 'L', 'R'].forEach((n, i) => { if (B(i)) s.b[n] = true; }); s.turbo = B(7) || B(6); if (m > .4 || Object.keys(s.b).length) this.last = 'pad' + g.index; p.s = s; p.g = g;
      const nav = { start: B(9), cam: B(8), A: s.b.A, B: s.b.B, X: s.b.X, Y: s.b.Y, L: s.b.L, R: s.b.R, up: y > .6, down: y < -.6, left: x < -.6, right: x > .6 }; const now = performance.now(); for (const k in nav) { const rep = ['up', 'down', 'left', 'right'].includes(k) && nav[k] && p.prev[k] && now > (p.rep || 0); if (nav[k] && !p.prev[k] || rep) { p.rep = now + (rep ? 130 : 380); this.onMenu?.(k, p.id); } } p.prev = nav;
    }
    if (fresh) this.onPads?.();
  }
  rumble(id, strong, ms) { for (const p of this.pads.values()) if (p.id === id) try { p.g.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * .7 })?.catch?.(() => {}); } catch { /* unsupported */ } }
  source(id) { if (id === 'key') return this.key(); if (id === 'touch') return this.touch; if (id.startsWith('pad')) return this.pads.get(+id.slice(3))?.s || blank(); return this.phones.get(id)?.s || blank(); }
  // merge a seat's devices and work out edges
  read(seat, ids, into, right, fwd) {
    let x = 0, y = 0, t = false; const b = {}; for (const id of ids) { const s = this.source(id); if (Math.hypot(s.x, s.y) > Math.hypot(x, y)) { x = s.x; y = s.y; } t = t || s.turbo; for (const k in s.b) if (s.b[k]) b[k] = true; for (const k in s.hit || {}) { b[k] = true; delete s.hit[k]; } } const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; into.mx = right.x * x + fwd.x * y; into.mz = right.z * x + fwd.z * y; into.turbo = t; const p = this.prev[seat] || {}; for (const k of ['A', 'B', 'X', 'Y', 'L', 'R']) { if (b[k] && !p[k]) into.press[k] = true; if (!b[k] && p[k]) into.rel[k] = true; } into.down = b; this.prev[seat] = b;
  }
}
