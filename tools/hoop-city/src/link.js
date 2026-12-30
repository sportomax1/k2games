// Phones as controllers. Each linked phone shows up as one more gamepad, so menus, jobs, the
// court and two-player games all work with it unchanged. The page it runs is in pad/.
import { Peer, newCode, idOf, netOpts } from './net.js';
import { pattern } from './haptics.js';
import { SLOTS } from './input.js';

const MAX = 4,
  LOST = 9000;
const FIXED = { ok: 0, no: 1, u: 12, d: 13, l: 14, r: 15 };
const num = v => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

class PhonePad {
  constructor(link, conn, n) {
    Object.assign(this, { link, conn, n, index: 90 + n, id: 'Phone', phone: true, connected: true, axes: [0, 0, 0, 0] });
    this.held = new Set();
    // Quick taps can go down and up between two frames; they still count as one press.
    this.hit = new Set();
    this.seen = performance.now();
    this.vibrationActuator = {};
  }
  get buttons() {
    const B = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    for (const s of [...this.held, ...this.hit]) {
      const i = FIXED[s] ?? this.link.app.input.padIndex(s);
      if (B[i]) B[i] = { pressed: true, value: 1 };
    }
    return B;
  }
  rest() {
    this.held.clear();
    this.axes = [0, 0, 0, 0];
  }
  take(d) {
    this.seen = performance.now();
    if (!d || typeof d !== 'object') return;
    const app = this.link.app;
    if (d.k === 's') {
      if (Array.isArray(d.a)) this.axes = [0, 1, 2, 3].map(i => num(d.a[i]));
      if (Array.isArray(d.b)) {
        const now = new Set(d.b.filter(s => typeof s === 'string' && (Object.hasOwn(FIXED, s) || SLOTS.includes(s))).slice(0, 12));
        for (const s of now) if (!this.held.has(s)) this.hit.add(s);
        this.held = now;
      }
    } else if (d.k === 'c' && Number.isInteger(d.n) && d.n >= 0 && d.n < 9) {
      app.input.setDev('pad');
      app.choice(d.n);
    } else if (d.k === 'm') app.toggleMute();
    else if (d.k === 'rest') this.rest();
    else if (d.k === 'bye') this.link.drop(this);
  }
  send(o) {
    try {
      if (this.conn.open) this.conn.send(o);
    } catch {}
  }
}

export class Link {
  constructor(app) {
    this.app = app;
    this.pads = [];
    this.state = 'off';
    this.t = 0;
  }
  // Called when the player asks for a phone; the matchmaking server is not contacted before that.
  start(tries = 0) {
    if (this.peer && !this.peer.destroyed) {
      if (this.peer.disconnected) this.peer.reconnect();
      return;
    }
    this.code = newCode();
    this.set('wait');
    const p = (this.peer = new Peer(idOf(this.code), netOpts()));
    p.on('open', () => this.set('ready'));
    p.on('connection', c => this.join(c));
    p.on('error', e => {
      if (p !== this.peer) return;
      if (e.type === 'unavailable-id' && tries < 3) {
        p.destroy();
        this.start(tries + 1);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible', 'unavailable-id'].includes(e.type)) {
        // Phones that are already in keep working without the server.
        if (!this.pads.length) {
          p.destroy();
          this.set('error');
        }
      }
    });
  }
  stop() {
    for (const q of [...this.pads]) {
      q.send({ k: 'bye' });
      this.drop(q, true);
    }
    const p = this.peer;
    this.peer = null;
    setTimeout(() => p?.destroy(), 200);
    this.set('off');
  }
  set(s) {
    this.state = s;
    this.onchange?.();
  }
  // Where the phone goes. The code sits after the #, so it never reaches a web server.
  get url() {
    return new URL('controller/hoop-city.html', location.href.split(/[?#]/)[0]).href + '#' + this.code;
  }
  // A phone can only open the page if the game itself came from somewhere it can reach.
  get local() {
    return location.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(location.hostname);
  }
  join(c) {
    c.on('open', () => {
      const n = [0, 1, 2, 3].find(i => !this.pads.some(p => p.n === i));
      if (this.pads.length >= MAX || n == null) {
        c.send({ k: 'full' });
        setTimeout(() => c.close(), 400);
        return;
      }
      const q = new PhonePad(this, c, n);
      this.pads.push(q);
      this.pads.sort((a, b) => a.n - b.n);
      c.on('data', d => this.pads.includes(q) && q.take(d));
      c.on('close', () => this.drop(q));
      c.on('error', () => this.drop(q));
      this.app.audio.join();
      this.feel(q, [[0.6, 60]]);
      this.app.ui.toast('Phone connected', 'good');
      this.onchange?.();
    });
  }
  drop(q, quiet) {
    const i = this.pads.indexOf(q);
    if (i < 0) return;
    this.pads.splice(i, 1);
    q.connected = false;
    setTimeout(() => q.conn.close(), 100);
    if (!quiet) {
      this.app.ui.toast('Phone disconnected');
      // Nobody should lose the ball because a phone went to sleep.
      if (this.app.input.padIdx === q.index) this.app.autopause();
    }
    this.onchange?.();
  }
  feel(q, L, k = 1) {
    q.send({ k: 'v', p: pattern(L, k) });
  }
  // After the frame has read the buttons.
  flush() {
    for (const q of this.pads) q.hit.clear();
  }
  // Tell each phone what its buttons do right now.
  tick(dt) {
    if (!this.pads.length || (this.t -= dt) > 0) return;
    this.t = 0.09;
    const now = performance.now(),
      app = this.app,
      I = app.input,
      ui = app.ui,
      c = ui.cur || {},
      S = app.sim?.S,
      modal = ui.modal,
      f = modal && ui.layer.contains(document.activeElement) ? document.activeElement : null,
      two = !!app.day?.two,
      L = I.pads(),
      score = S && app.mode !== 'home' ? app.scoreLine() : '';
    for (const q of [...this.pads]) {
      if (now - q.seen > LOST) {
        this.drop(q);
        continue;
      }
      const second = two && I.second === 'pad' && L[L.length > 1 ? 1 : 0] === q,
        o = {
          k: 'ui',
          m: modal ? 1 : 0,
          t: f
            ? (f.ariaLabel || f.querySelector('b')?.textContent || f.closest('.row')?.querySelector('span')?.textContent || f.textContent)
                .trim()
                .slice(0, 48)
            : '',
          s: modal ? {} : c.slots || {},
          c: modal ? [] : (c.choices || []).map(x => ({ i: x.icon || '', l: x.label || '', x: x.off ? 1 : 0, o: x.on ? 1 : 0 })),
          b: score,
          h: app.shift && !modal ? app.act?.title || '' : '',
          q: app.opt.sound ? 0 : 1,
          n: second ? 2 : 1,
          w: two ? 1 : 0,
          r: app.shift && !modal ? 1 : 0,
        },
        key = JSON.stringify(o);
      if (key !== q.key || now - q.sent > 2500) {
        q.key = key;
        q.sent = now;
        q.send(o);
      }
    }
  }
}
