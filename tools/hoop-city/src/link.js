// Phones as controllers. Each linked phone shows up as one more gamepad, so menus, jobs, the
// court and two-player games all work with it unchanged. The page it runs is in pad/.
//
// Phone to game: s (sticks, view drag, held buttons), c (numbered choice), go / nudge (a menu
// item), say (a speech bubble), m (mute), rest, bye, hb. Game to phone: ui (what everything does
// right now), v (vibration), hb, bye, full.
import { Peer, newCode, clean, idOf, netOpts, LEN } from './net.js';
import { pattern } from './haptics.js';
import { SLOTS } from './input.js';

const MAX = 4,
  LOST = 9000,
  CODE = 'k2-hoopcity-link';
const FIXED = { ok: 0, no: 1, u: 12, d: 13, l: 14, r: 15 };
const num = v => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
// Kept for this tab only, so reloading the game does not orphan the phones already in hand.
const kept = v => {
  try {
    if (v === undefined) return JSON.parse(sessionStorage.getItem(CODE)) || {};
    sessionStorage.setItem(CODE, JSON.stringify(v));
  } catch {}
  return {};
};

class PhonePad {
  constructor(link, conn, n, who) {
    Object.assign(this, { link, conn, n, who, index: 90 + n, id: 'Phone', phone: true, connected: true, axes: [0, 0, 0, 0] });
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
  // The second player's phone in a two-player game.
  get second() {
    const I = this.link.app.input,
      L = I.pads();
    return !!this.link.app.day?.two && I.second === 'pad' && L[L.length > 1 ? 1 : 0] === this;
  }
  take(d) {
    this.seen = performance.now();
    if (!d || typeof d !== 'object') return;
    const app = this.link.app,
      ui = app.ui;
    if (d.k === 's') {
      if (Array.isArray(d.a)) this.axes = [num(d.a[0]), num(d.a[1]), 0, 0];
      if (Array.isArray(d.t) && !ui.modal && !this.second) {
        // A drag on the phone turns the view by as much as the thumb moved.
        const [x, y] = d.t.map(v => (Number.isFinite(v) ? Math.max(-300, Math.min(300, v)) : 0));
        app.input.setDev('pad');
        app.addTurn?.(-x * (app.free ? 0.0095 : 0.0062) * app.opt.look, (y || 0) * 0.0045 * app.opt.look);
      }
      if (Array.isArray(d.b)) {
        const now = new Set(d.b.filter(s => typeof s === 'string' && (Object.hasOwn(FIXED, s) || SLOTS.includes(s))).slice(0, 12));
        for (const s of now) if (!this.held.has(s)) this.hit.add(s);
        this.held = now;
      }
    } else if (d.k === 'c' && Number.isInteger(d.n) && d.n >= 0 && d.n < 9) {
      app.input.setDev('pad');
      app.choice(d.n);
    } else if ((d.k === 'go' || d.k === 'nudge') && Number.isInteger(d.n)) {
      app.input.setDev('pad');
      ui.pickItem(d.n, d.l, d.k === 'nudge' ? Math.sign(d.d) || 0 : 0);
      this.link.t = 0;
    } else if (d.k === 'say') app.speak(typeof d.t === 'string' ? d.t.slice(0, 200) : '', this.second);
    else if (d.k === 'm') app.toggleMute();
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
    this.seat = new Map();
    // On its own clock: a hidden tab stops drawing, and the phones must not think it is gone.
    setInterval(() => this.beat(), 2000);
    addEventListener('pagehide', () => this.pads.forEach(q => q.send({ k: 'hold' })));
    // Reloaded with phones in use: take them straight back.
    if (kept().on) setTimeout(() => this.start(), 0);
  }
  // Called when the player asks for a phone; the matchmaking server is not contacted before that.
  start(tries = 0) {
    if (this.peer && !this.peer.destroyed) {
      if (this.peer.disconnected) this.peer.reconnect();
      return;
    }
    const old = clean(kept().code);
    // The server can hold on to a code for a moment after a reload, so ask for it again first.
    this.code = old.length === LEN && tries < 4 ? old : newCode();
    this.set('wait');
    const p = (this.peer = new Peer(idOf(this.code), netOpts()));
    p.on('open', () => {
      if (p !== this.peer) return;
      kept({ ...kept(), code: this.code });
      this.set('ready');
    });
    p.on('connection', c => this.join(c));
    // Losing the server does not touch phones that are in, but new ones could not find us.
    p.on('disconnected', () => {
      if (p !== this.peer || p.destroyed) return;
      setTimeout(() => p === this.peer && !p.destroyed && p.disconnected && p.reconnect(), 2500);
    });
    p.on('error', e => {
      if (p !== this.peer) return;
      if (e.type === 'unavailable-id' && tries < 7) {
        p.destroy();
        this.peer = null;
        setTimeout(() => !this.peer && this.state === 'wait' && this.start(tries + 1), 700);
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
    kept({});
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
      // The same phone coming back takes its old place, even if we had not noticed it was gone.
      const who = typeof c.metadata?.id === 'string' ? c.metadata.id.slice(0, 40) : '',
        was = who && this.pads.find(p => p.who === who);
      if (was) this.drop(was, true);
      const free = [0, 1, 2, 3].filter(i => !this.pads.some(p => p.n === i)),
        n = free.includes(this.seat.get(who)) ? this.seat.get(who) : free[0];
      if (this.pads.length >= MAX || n == null) {
        c.send({ k: 'full' });
        setTimeout(() => c.close(), 400);
        return;
      }
      if (who) this.seat.set(who, n);
      const q = new PhonePad(this, c, n, who);
      this.pads.push(q);
      this.pads.sort((a, b) => a.n - b.n);
      kept({ ...kept(), on: 1 });
      c.on('data', d => this.pads.includes(q) && q.take(d));
      c.on('close', () => this.drop(q));
      c.on('error', () => this.drop(q));
      this.feel(q, [[0.6, 60]]);
      this.t = 0;
      if (!was) {
        this.app.audio.join();
        this.app.ui.toast('Phone connected', 'good');
      }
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
  beat() {
    const now = performance.now();
    for (const q of [...this.pads]) now - q.seen > LOST ? this.drop(q) : q.send({ k: 'hb' });
  }
  // After the frame has read the buttons.
  flush() {
    for (const q of this.pads) q.hit.clear();
  }
  // Tell each phone what its buttons do right now.
  tick(dt) {
    if (!this.pads.length || (this.t -= dt) > 0) return;
    this.t = 0.08;
    const app = this.app,
      ui = app.ui,
      c = ui.cur || {},
      S = app.sim?.S,
      modal = ui.modal,
      two = !!app.day?.two,
      menu = modal ? ui.menuList() : null,
      score = S && app.mode !== 'home' ? app.scoreLine() : '',
      busy = !app.shift || modal;
    for (const q of this.pads) {
      const o = {
          k: 'ui',
          m: modal ? 1 : 0,
          l: menu?.L || [],
          y: menu?.title || '',
          s: modal ? {} : c.slots || {},
          c: modal ? [] : (c.choices || []).map(x => ({ i: x.icon || '', l: x.label || '', x: x.off ? 1 : 0, o: x.on ? 1 : 0 })),
          b: score,
          h: busy ? '' : app.act?.title || '',
          q: app.opt.sound ? 0 : 1,
          n: q.second ? 2 : 1,
          w: two ? 1 : 0,
          r: busy ? 0 : 1,
        },
        key = JSON.stringify(o);
      if (key !== q.key) {
        q.key = key;
        q.send(o);
      }
    }
  }
}
