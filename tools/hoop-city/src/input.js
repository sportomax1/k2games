import { FEEL, buzz, rumblePad } from './haptics.js';
// One set of action slots for every role, fed by keyboard, gamepad and touch.
export const SLOTS = [
  'shoot',
  'pass',
  'steal',
  'skill',
  'switch',
  'sprint',
  'timeout',
  'camera',
  'pause',
  'roam',
  'ahead',
  'mute',
  'mouse',
  'say',
  'auto',
  'fast',
  'guard',
];
export const SLOT_NAMES = {
  shoot: 'Shoot / main action',
  pass: 'Pass / second action',
  steal: 'Steal, pump fake / third action',
  skill: 'Dribble move, contest / fourth action',
  switch: 'Switch player',
  sprint: 'Sprint',
  timeout: 'Timeout / tactics',
  camera: 'Change camera',
  pause: 'Pause',
  roam: 'Leave or return to your post',
  ahead: 'Look straight ahead',
  mute: 'Sound on or off',
  mouse: 'Mouse look on or off',
  say: 'Say something',
  up: 'Move up',
  down: 'Move down',
  left: 'Move left',
  right: 'Move right',
  lookl: 'Look left',
  lookr: 'Look right',
  looku: 'Look up',
  lookd: 'Look down',
  auto: 'Autopilot',
  fast: 'Fast-forward',
  guard: 'Auto-defense',
};
const base = {
  shoot: ['Space'],
  pass: ['KeyE'],
  steal: ['KeyQ'],
  skill: ['KeyF'],
  switch: ['Tab', 'KeyR'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  timeout: ['KeyT'],
  camera: ['KeyC'],
  pause: ['Escape', 'KeyP'],
  roam: ['KeyG'],
  ahead: ['KeyV'],
  mute: ['KeyM'],
  mouse: ['KeyB'],
  say: ['Enter', 'KeyN'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  lookl: ['KeyJ', 'Numpad4'],
  lookr: ['KeyL', 'Numpad6'],
  looku: ['KeyI', 'Numpad8'],
  lookd: ['KeyK', 'Numpad2'],
  auto: ['KeyZ'],
  fast: ['KeyX'],
  guard: ['KeyH'],
};
export const PRESETS = {
  WASD: base,
  'Arrow keys': {
    ...base,
    shoot: ['KeyD', 'Space'],
    pass: ['KeyS'],
    steal: ['KeyA'],
    skill: ['KeyW'],
    sprint: ['ShiftLeft', 'ShiftRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
  },
  'Left-handed': {
    ...base,
    shoot: ['Space', 'KeyF'],
    pass: ['KeyD'],
    steal: ['KeyS'],
    skill: ['KeyA'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
  },
};
export const PADMAPS = { 'Pro (X shoot)': { shoot: 2, pass: 0, steal: 1, skill: 3 }, 'Simple (A shoot)': { shoot: 0, pass: 1, steal: 2, skill: 3 } };
const PADREST = { switch: 4, sprint: 7, timeout: 6, camera: 8, pause: 9, roam: 10, ahead: 11 };
export const keyName = c =>
  c
    .replace(/^Key|^Digit/, '')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'Shift')
    .replace('Escape', 'Esc');
// Second keyboard player: the right-hand side of the board.
const KB2 = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'shoot',
  NumpadEnter: 'shoot',
  Slash: 'pass',
  Period: 'steal',
  Comma: 'skill',
  ShiftRight: 'sprint',
  Quote: 'switch',
};
const XB = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3'],
  PS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'];

export class Input {
  // h: {down(slot), up(slot), choice(n), nav(dx,dy), accept(), back(), modal()}
  constructor(h, saved = {}) {
    this.h = h;
    this.keys = { ...structuredClone(base), ...saved.keys };
    this.padMap = saved.padMap || 'Pro (X shoot)';
    this.dead = saved.dead ?? 0.18;
    this.dev = matchMedia('(pointer:coarse)').matches ? 'touch' : 'kb';
    this.held = new Set();
    this.codes = new Set();
    this.stick = { x: 0, y: 0 };
    this.touch = { x: 0, y: 0, run: false };
    // What the autopilot is doing with the stick.
    this.auto = { x: 0, y: 0, run: false };
    // The second stick: where you look. Right stick or look keys; on touch the right half of the screen drags.
    this.look = [0, 0];
    // What each controller held last frame, by its index.
    this.pbs = {};
    this.move = { x: 0, y: 0 };
    this.capture = null;
    this.padOn = saved.padOn ?? true;
    this.force = saved.force || 'auto';
    if (this.force !== 'auto') this.dev = this.force;
    this.second = null;
    this.p2 = { held: new Set(), move: { x: 0, y: 0 }, sprint: false, pb: [] };
    addEventListener('keydown', e => {
      if (e.repeat && !this.h.modal()) {
        if (this.slot(e.code) || (this.second === 'kb' && KB2[e.code])) e.preventDefault();
        return;
      }
      if (this.capture) {
        e.preventDefault();
        const c = this.capture;
        this.capture = null;
        c(e.code);
        return;
      }
      if (this.second === 'kb' && !this.h.modal() && KB2[e.code]) {
        e.preventDefault();
        const k = KB2[e.code];
        if (!this.p2.held.has(k)) {
          this.p2.held.add(k);
          this.h.down2(k);
        }
        return;
      }
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.code !== 'Escape') return;
      this.setDev('kb');
      const s = this.slot(e.code);
      if (s === 'mute') {
        e.preventDefault();
        return e.repeat ? null : this.h.mute();
      }
      if (this.h.modal()) {
        const d = {
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          KeyW: [0, -1],
          KeyS: [0, 1],
          KeyA: [-1, 0],
          KeyD: [1, 0],
        }[e.code];
        if (d) {
          e.preventDefault();
          this.h.nav(...d);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          if (!e.repeat) {
            e.preventDefault();
            this.h.accept();
          }
        } else if (e.code === 'Escape') this.h.back();
        return;
      }
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (n && !(s && e.code[0] === 'N')) {
        this.h.choice(+n[1] - 1);
        return;
      }
      if (s) {
        e.preventDefault();
        this.codes.add(e.code);
        if (!this.held.has(s)) {
          this.held.add(s);
          this.h.down(s);
        }
      }
    });
    addEventListener('keyup', e => {
      if (this.second === 'kb' && KB2[e.code] && this.p2.held.delete(KB2[e.code])) {
        this.h.up2(KB2[e.code]);
        return;
      }
      const s = this.slot(e.code);
      this.codes.delete(e.code);
      // Two keys can do the same thing: let go only when the last one is up.
      if (s && !this.keys[s].some(c => this.codes.has(c)) && this.held.delete(s)) this.h.up(s);
    });
    addEventListener('blur', () => this.clear());
    addEventListener('gamepadconnected', e => {
      this.h.pad?.(true, e.gamepad.id);
    });
    addEventListener('gamepaddisconnected', () => this.h.pad?.(false));
    addEventListener(
      'pointerdown',
      e => {
        if (e.pointerType === 'touch') this.setDev('touch');
        else if (e.pointerType === 'mouse' && this.dev === 'touch') this.setDev('kb');
      },
      true,
    );
  }
  // Connected controllers in play order, then linked phones (link.js).
  pads() {
    return [...(this.padOn ? [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected) : []), ...(this.link?.pads || [])];
  }
  // The one being used right now: whoever presses something takes over, otherwise nothing changes.
  active(L) {
    const busy = g => g.buttons.some(b => b.pressed || b.value > 0.45) || g.axes.some(v => Math.abs(v) > 0.5),
      now = L.find(g => g.index === this.padIdx);
    return (now && busy(now) && now) || L.find(busy) || now || L[0];
  }
  stickOf(g) {
    const x = g.axes[0] || 0,
      y = g.axes[1] || 0,
      m = Math.hypot(x, y);
    if (m <= this.dead) return [0, 0];
    const k = Math.min(1, (m - this.dead) / (0.92 - this.dead)) / m;
    return [x * k, y * k];
  }
  setDev(d) {
    if (this.force !== 'auto' && d !== 'pad') d = this.force;
    if (this.dev !== d) {
      this.dev = d;
      this.h.dev?.(d);
    }
  }
  slot(c) {
    for (const k in this.keys) if (this.keys[k].includes(c)) return k;
    return null;
  }
  clear() {
    for (const s of this.held) this.h.up(s);
    this.held.clear();
    this.codes.clear();
    for (const s of this.p2.held) this.h.up2(s);
    this.p2.held.clear();
    this.touch.x = this.touch.y = 0;
    this.touch.run = false;
  }
  isDown(s) {
    return this.held.has(s) || this.held.has('t:' + s);
  }
  press(s) {
    this.held.add(s);
    this.h.down(s);
  }
  release(s) {
    if (this.held.delete(s)) this.h.up(s);
  }
  padIndex(s) {
    return PADMAPS[this.padMap][s] ?? PADREST[s];
  }
  hint(s) {
    if (this.dev === 'touch') return '';
    if (this.dev === 'pad') return (this.ps ? PS : XB)[this.padIndex(s)] ?? '';
    return keyName(this.keys[s]?.[0] || '');
  }
  update(dt) {
    const pads = this.pads(),
      p2 = this.p2,
      pad2 = this.second === 'pad' ? pads[pads.length > 1 ? 1 : 0] : null,
      gp = this.active(this.h.modal() ? pads : pads.filter(g => g !== pad2));
    this.poll2(pad2);
    let gx = 0,
      gy = 0,
      rx = 0,
      ry = 0;
    if (gp) {
      if (gp.index !== this.padIdx) {
        // Let go of whatever the last controller was holding.
        const old = this.pbs[this.padIdx];
        for (const s of SLOTS) if (old?.[this.padIndex(s)] && this.held.delete(s)) this.h.up(s);
        this.padIdx = gp.index;
      }
      const pb = this.pbs[gp.index] || [];
      this.ps = /playstation|dualshock|dualsense|054c/i.test(gp.id);
      const B = gp.buttons.map(b => b.pressed || b.value > 0.45),
        pr = i => B[i] && !pb[i],
        rl = i => !B[i] && pb[i];
      let x = gp.axes[0] || 0,
        y = gp.axes[1] || 0;
      const m = Math.hypot(x, y);
      if (m > this.dead) {
        const k = Math.min(1, (m - this.dead) / (0.92 - this.dead)) / m;
        gx = x * k;
        gy = y * k;
      }
      [rx, ry] = [gp.axes[2] || 0, gp.axes[3] || 0].map(v => (Math.abs(v) < 0.2 ? 0 : v));
      if (B.some(Boolean) || m > 0.5 || rx || ry) this.setDev('pad');
      if (this.h.modal()) {
        this.rep = (this.rep || 0) - dt;
        const dx = (B[15] ? 1 : 0) - (B[14] ? 1 : 0) || (Math.abs(gx) > 0.6 ? Math.sign(gx) : 0),
          dy = (B[13] ? 1 : 0) - (B[12] ? 1 : 0) || (Math.abs(gy) > 0.6 ? Math.sign(gy) : 0);
        if (dx || dy) {
          if (this.rep <= 0) {
            this.h.nav(dx, dy);
            this.rep = this.first ? 0.14 : 0.34;
            this.first = 1;
          }
        } else {
          this.rep = 0;
          this.first = 0;
        }
        if (pr(0)) this.h.accept();
        if (pr(1) || pr(9)) this.h.back();
      } else {
        for (const s of SLOTS) {
          const i = this.padIndex(s);
          if (pr(i)) {
            this.held.add(s);
            this.h.down(s);
          }
          if (rl(i) && this.held.delete(s)) this.h.up(s);
        }
        [
          [12, 0],
          [15, 1],
          [13, 2],
          [14, 3],
          [5, 4],
        ].forEach(([b, n]) => {
          if (pr(b)) this.h.choice(n, true);
        });
      }
    }
    for (const g of pads) this.pbs[g.index] = g.buttons.map(b => b.pressed || b.value > 0.45);
    this.link?.flush();
    const k = s => (this.held.has(s) ? 1 : 0);
    let x = k('right') - k('left') + gx + this.touch.x,
      y = k('down') - k('up') + gy + this.touch.y;
    if (Math.hypot(x, y) > 0.3 || gp?.buttons.some(b => b.pressed)) this.h.busy?.();
    x += this.auto.x;
    y += this.auto.y;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    this.move.x = x;
    this.move.y = y;
    this.look = [rx + k('lookr') - k('lookl'), ry + k('lookd') - k('looku')].map(v => Math.max(-1, Math.min(1, v)));
    this.sprint = this.held.has('sprint') || this.touch.run || this.auto.run;
  }
  poll2(g) {
    const p = this.p2;
    let x = 0,
      y = 0;
    if (g && !this.h.modal()) {
      const B = g.buttons.map(b => b.pressed || b.value > 0.45);
      for (const s of SLOTS) {
        const i = this.padIndex(s);
        if (B[i] && !p.pb[i]) {
          if (s === 'pause') this.h.down('pause');
          else {
            p.held.add(s);
            this.h.down2(s);
          }
        }
        if (!B[i] && p.pb[i] && p.held.delete(s)) this.h.up2(s);
      }
      p.pb = B;
      [x, y] = this.stickOf(g);
    }
    const k = s => (p.held.has(s) ? 1 : 0);
    if (this.second === 'kb') {
      x += k('right') - k('left');
      y += k('down') - k('up');
    }
    const m = Math.hypot(x, y);
    p.move.x = m > 1 ? x / m : x;
    p.move.y = m > 1 ? y / m : y;
    p.sprint = p.held.has('sprint');
  }
  // Play a feel (haptics.js) in player n's hands.
  feel(name, n = 0) {
    this.pulse(FEEL[name], n);
  }
  rumble(a = 0.5, ms = 120, n = 0) {
    this.pulse([[a, ms]], n);
  }
  pulse(L, n = 0) {
    if (!this.haptics || !L) return;
    const k = this.haptics === 'light' ? 0.5 : 1,
      P = this.pads(),
      two = this.second === 'pad' ? P[P.length > 1 ? 1 : 0] : null,
      g = n ? two : this.dev === 'pad' ? P.find(q => q.index === this.padIdx && q !== two) || P.find(q => q !== two) : null;
    if (g?.phone) this.link.feel(g, L, k);
    else if (g) rumblePad(g, L, k);
    else if (!n && this.dev === 'touch') buzz(L, k);
  }
  save() {
    return { keys: this.keys, padMap: this.padMap, dead: this.dead, padOn: this.padOn, force: this.force };
  }
}
