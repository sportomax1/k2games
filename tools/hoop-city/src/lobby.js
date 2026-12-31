// Playing with friends, wherever they are. One device opens a lobby and runs the game; the
// others find it by a code, a link or a QR code and take any job or any player on either side.
//
// The devices talk directly (WebRTC, through PeerJS). A public PeerJS server only introduces
// them, and its relay carries the traffic for the networks that refuse a direct line. Everything
// a guest sends is checked here before it touches the game.
import * as T from 'three';
import { Peer, newCode, clean, lobbyId, netOpts, LEN } from './net.js';
import { h, row, seg, toggle, pick } from './ui.js';
import { teams, roles, FAMILIES, nick, league } from './data.js';
import { castOf } from './cast.js';
import { tidy } from './say.js';
import { letter } from './shift.js';
import { load, save } from './store.js';
import { qr, LEAGUE, LEVELS } from './menus.js';
import { SHARED } from './mirror.js';
import { earn } from './rank.js';
import { clamp } from './anim.js';

const PROTO = 1,
  MAX = 8,
  LOST = 20000,
  NAME = 'k2-hoopcity-name',
  WHO = 'k2-hoopcity-who',
  // One person at a time: these run something the whole game depends on.
  ONE = ['coach', 'referee', 'clock'],
  CMD = ['shoot', 'release', 'pass', 'steal', 'block', 'skill', 'sel'],
  V = new T.Vector3();
const fin = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : 0),
  r2 = x => Math.round(x * 100) / 100,
  js = v => JSON.stringify(v, (k, x) => (typeof x === 'number' ? r2(x) : x)),
  cleanName = s => tidy(s).slice(0, 16),
  live = p => p === 'live1' || p === 'live2';
// 'p:0:3' is a place in a starting five: which side, which spot.
export const seatOf = j => {
  const m = /^p:([01]):([0-4])$/.exec(j || '');
  return m ? +m[1] * 5 + +m[2] : null;
};
const works = j => Object.hasOwn(roles, j) && !['player', 'team', 'practice'].includes(j) && roles[j].phases.live1 && roles[j].phases.live2;
const jobOk = j => typeof j === 'string' && (seatOf(j) != null || works(j));
const btn = (label, onclick, cls = '', o = {}) => h('button.btn' + cls, { type: 'button', onclick, ...o }, label);
const myId = () => {
  try {
    let v = sessionStorage.getItem(WHO);
    if (!v) sessionStorage.setItem(WHO, (v = newCode() + newCode()));
    return v;
  } catch {
    return newCode() + newCode();
  }
};
// Things only the renderer or the computer players need never leave the host.
const SKIP_S = new Set(['pl', 'ball', 'log', 'shots', 'active', 'active2', 'rot', 'infT']),
  SKIP_P = new Set('think tx tz cd react jq jv spot cut scr paint drive dv sp dribbled face stl camp trav mv tt ml ma stepT stepGo'.split(' '));

export class Room {
  constructor(app, host, name) {
    this.app = app;
    this.host = host;
    this.id = 1 + Math.floor(Math.random() * 1e9);
    this.phase = 'lobby';
    this.game = 0;
    this.auto = true;
    this.L = [];
    this.conns = new Map();
    this.state = 'wait';
    this.inp = { x: 0, z: 0, sprint: false };
    this.seat = null;
    this.out = [];
    this.peers = new Map();
    this.t = 0;
    this.sendT = 0;
    this.name = name;
    this.meId = host ? 'host' : myId();
    if (host) this.add('host', name);
    this.hb = setInterval(() => this.beat(), 2000);
  }
  get me() {
    return this.L.find(p => p.id === this.meId);
  }
  get mirror() {
    return !this.host;
  }
  get boss() {
    return this.L[0]?.name || 'The host';
  }
  get url() {
    return location.href.split(/[?#]/)[0] + '#join=' + this.code;
  }
  add(id, name) {
    const p = { id, name, job: null, want: null, on: 1, g: [], seen: performance.now(), inp: { x: 0, z: 0, sprint: false } };
    this.L.push(p);
    return p;
  }
  title(j) {
    const s = seatOf(j);
    if (s == null) return roles[j]?.name || '';
    const c = this.clubs[s > 4 ? 1 : 0];
    return `${this.app.rosters[c][s % 5].name}, ${nick(c)}`;
  }
  icon(j) {
    return seatOf(j) != null ? '🏀' : roles[j]?.icon || '';
  }
  get clubs() {
    const c = this.cfg;
    return c.side ? [c.away, c.home] : [c.home, c.away];
  }
  // ---- the host's side of the line -----------------------------------------------
  open(tries = 0) {
    const a = this.app,
      o = a.opt;
    if (!this.cfg) {
      const { home, away, side } = o;
      this.cfg = { home, away, side: side ? 1 : 0, venue: 0, league: o.league, level: o.level, period: 120 };
      this.cfg.venue = a.hall({ home, away, venue: o.venue });
    }
    this.code = newCode();
    this.state = 'wait';
    const p = (this.peer = new Peer(lobbyId(this.code), netOpts()));
    p.on('open', () => p === this.peer && this.set({ state: 'ready' }));
    p.on('connection', c => this.join(c));
    this.steady(p);
    p.on('error', e => {
      if (p !== this.peer) return;
      if (e.type === 'unavailable-id' && tries < 4) {
        p.destroy();
        return this.open(tries + 1);
      }
      // People who are already in stay in without the introducer.
      if (
        ['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible', 'unavailable-id'].includes(e.type) &&
        this.state !== 'ready'
      ) {
        this.peer = null;
        p.destroy();
        this.set({ state: 'error' });
      }
    });
    this.worker ??= this.clock();
  }
  steady(p) {
    p.on('disconnected', () => setTimeout(() => p === this.peer && !p.destroyed && p.disconnected && p.reconnect(), 2500));
  }
  // Drawing stops when the tab is hidden, but the game must go on for everybody else.
  clock() {
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
      let was = performance.now();
      w.onmessage = () => {
        const now = performance.now(),
          a = this.app;
        let dt = Math.min(0.5, (now - was) / 1000);
        was = now;
        if (!document.hidden || a.building || !a.match || a.mode !== 'day') return;
        a.last = now;
        for (; dt > 0.001; dt -= 0.05) a.tick(Math.min(0.05, dt));
      };
      return w;
    } catch {
      return null;
    }
  }
  join(c) {
    c.on('open', () => {
      const no = why => {
        c.send(js({ k: 'no', why }));
        setTimeout(() => c.close(), 500);
      };
      const m = c.metadata || {},
        id = typeof m.id === 'string' && /^[A-Z0-9]{12}$/.test(m.id) ? m.id : null;
      if (!id || m.v !== PROTO) return no('version');
      if (this.banned?.has(id)) return no('out');
      let p = this.L.find(q => q.id === id);
      const back = !!p;
      if (!p) {
        if (this.L.length >= MAX) return no('full');
        p = this.add(id, this.unique(cleanName(m.n) || 'Guest'));
      }
      this.conns.get(id)?.c.close();
      const q = { c, live: 0, full: 0, n: 0 };
      this.conns.set(id, q);
      Object.assign(p, { on: 1, seen: performance.now() });
      c.on('data', d => {
        if (this.conns.get(id) !== q || typeof d !== 'string' || d.length > 4000 || q.n++ > 160) return;
        p.seen = performance.now();
        let o;
        try {
          o = JSON.parse(d);
        } catch {
          return;
        }
        if (o && typeof o === 'object') this.from(p, o, q);
      });
      const gone = () => this.conns.get(id) === q && this.lose(p);
      c.on('close', gone);
      c.on('error', gone);
      if (!back) this.app.audio.join();
      this.line(back ? `${p.name} is back` : `${p.name} joined`);
      this.push();
    });
  }
  unique(n) {
    let s = n;
    for (let i = 2; this.L.some(p => p.name === s); i++) s = `${n.slice(0, 13)} ${i}`;
    return s;
  }
  // The line dropped: the computer takes over, and the place is kept in case they come back.
  lose(p) {
    this.conns.delete(p.id);
    if (!p.on) return;
    p.on = 0;
    p.at = null;
    p.inp.x = p.inp.z = 0;
    this.line(`${p.name} lost the connection`);
    this.push();
  }
  kick(p, ban = 1) {
    if (ban) (this.banned ??= new Set()).add(p.id);
    const q = this.conns.get(p.id);
    this.conns.delete(p.id);
    this.L = this.L.filter(x => x !== p);
    if (q) {
      if (ban) q.c.send(js({ k: 'no', why: 'out' }));
      setTimeout(() => q.c.close(), 300);
    }
    this.push();
  }
  taken(j, by) {
    return seatOf(j) != null || ONE.includes(j) ? this.L.find(p => p !== by && p.job === j) : null;
  }
  // Everything anyone wants done, the host included, comes through here.
  from(p, d, q) {
    const S = this.app.sim,
      on = this.playing && live(this.phase),
      seat = seatOf(p.job),
      staff = p.job && seat == null;
    switch (d.k) {
      case 'job': {
        if (!jobOk(d.j) || d.j === p.job) return;
        const t = this.taken(d.j, p);
        if (t) return this.tell(p, { k: 'note', t: `${t.name} already has that one` });
        if (this.auto || p.id === 'host') Object.assign(p, { job: d.j, want: null });
        else {
          p.want = d.j;
          this.line(`${p.name} would like: ${this.title(d.j)}. Open the lobby to answer`);
        }
        return this.push();
      }
      case 'bye':
        this.line(`${p.name} left`);
        return this.kick(p, 0);
      case 'need':
        if (q) q.live = q.full = 1;
        return;
      case 'grade':
        if (typeof d.t === 'string') p.g = [...p.g, [tidy(d.t).slice(0, 30), Math.round(fin(d.g, 0, 100))]].slice(-6);
        return this.push();
      case 'say':
      case 'did': {
        const now = performance.now(),
          key = d.k + 'T';
        if (now - (p[key] || 0) < (d.k === 'say' ? 700 : 1800)) return;
        p[key] = now;
        const t = tidy(d.t);
        return t && this.all({ k: d.k, id: p.id, t, up: d.up ? 1 : 0 });
      }
      case 'at':
        p.at =
          d.p && typeof d.p === 'object'
            ? { v: String(d.p.v || '').slice(0, 24), p: [0, 1, 2, 3].map(i => fin(d.p.p?.[i], -400, 400)), a: String(d.p.a || '').slice(0, 20) }
            : null;
        return;
    }
    if (!on || !S || this.mirror) return;
    if (seat != null) {
      if (d.k === 'i') {
        const n = Math.max(1, Math.hypot(fin(d.x, -1, 1), fin(d.z, -1, 1)));
        Object.assign(p.inp, { x: fin(d.x, -1, 1) / n, z: fin(d.z, -1, 1) / n, sprint: !!d.s });
      } else if (d.k === 'c' && CMD.includes(d.c))
        S.cmd(d.c, Number.isInteger(d.a) && d.a >= 0 && d.a < 5 ? d.a : undefined, seat, Number.isFinite(d.v) ? d.v : undefined);
      return;
    }
    if (!staff) return;
    if (d.k === 'mood') S.shift(d.t ? 1 : 0, fin(d.v, 0, 0.15));
    else if (d.k === 'lift' && (d.r == null || S.bench[0][d.r])) S.lift(d.r ?? null, fin(d.v, 0, 0.3));
    else if (d.k === 'stop' && !(performance.now() - (this.stopT || -1e9) < 15000)) {
      this.stopT = performance.now();
      S.interrupt(fin(d.v, 0.5, 6));
    } else if (d.k === 'tech' && !(performance.now() - (this.techT || -1e9) < 15000)) {
      this.techT = performance.now();
      S.technical(0);
    } else if (p.job === 'clock' && d.k === 'held') this.held = !!d.v;
    else if (p.job === 'referee' && d.k === 'ref' && ['travel', 'foul', '3sec'].includes(d.v)) {
      // Trust the eyes of whoever made the call: the picture reaches them a moment late.
      if (d.ok && S.S.inf) S.S.inf.t = Math.max(S.S.inf.t, S.S.t - 1);
      S.refCall(d.v);
    } else if (p.job === 'coach') {
      if (d.k === 'timeout') S.timeout(0);
      else if (d.k === 'resume') S.resume();
      else if (d.k === 'sub' && d.s >= 0 && d.s < 5 && Number.isInteger(d.r)) S.sub(0, d.s, d.r);
      else if (d.k === 'o' && SHARED.includes(d.n)) this.tactic(S, d.n, d.v);
    }
  }
  tactic(S, k, v) {
    const ok = {
      play: x => ['normal', 'spread', 'cut'].includes(x),
      defense: x => ['man', '2-3', '3-2', '1-3-1'].includes(x),
      pressure: x => ['tight', 'normal', 'gap'].includes(x),
      tempo: x => Number.isFinite(x) && x >= 0.5 && x <= 1.5,
      autoSubs: x => typeof x === 'boolean',
      press: x => Array.isArray(x) && x.length <= 5 && x.every(y => y == null || ['tight', 'normal', 'gap'].includes(y)),
    };
    if (ok[k](v)) S.o[k] = v;
  }
  // ---- talking -----------------------------------------------------------------------
  send(o) {
    if (this.host) return this.me && this.from(this.me, o);
    try {
      if (this.conn?.open) this.conn.send(js(o));
    } catch {}
  }
  tell(p, o) {
    if (p.id === 'host') return this.got(o);
    const q = this.conns.get(p.id);
    try {
      if (q?.c.open) q.c.send(js(o));
    } catch {}
  }
  all(o) {
    this.L.forEach(p => this.tell(p, o));
  }
  view() {
    return {
      k: 'room',
      id: this.id,
      phase: this.phase,
      game: this.game,
      auto: this.auto,
      cfg: this.cfg,
      score: this.score || null,
      L: this.L.map(({ id, name, job, want, on, g }) => ({ id, name, job, want, on, g })),
    };
  }
  push() {
    if (this.host) {
      const v = this.view();
      this.L.forEach(p => p.id !== 'host' && this.tell(p, v));
    }
    this.apply();
  }
  set(o) {
    Object.assign(this, o);
    this.push();
  }
  beat() {
    const now = performance.now();
    if (this.host) {
      for (const q of this.conns.values()) q.n = 0;
      for (const p of [...this.L]) {
        if (p.id === 'host') continue;
        if (p.on && now - p.seen > LOST) this.lose(p);
        else if (!p.on && now - p.seen > 180000) this.kick(p, 0);
        else this.tell(p, { k: 'hb' });
      }
    } else if (this.state === 'in') {
      this.send({ k: 'hb' });
      if (now - this.seen > LOST) this.retry();
    }
  }
  // ---- the guest's side ----------------------------------------------------------------
  connect(code, tries = 0) {
    this.code = code;
    this.peer?.destroy();
    const p = (this.peer = new Peer(netOpts())),
      fail = why => {
        if (p !== this.peer) return;
        clearTimeout(this.wait);
        this.peer = null;
        p.destroy();
        // A lobby we were already in gets more patience.
        if (this.L.length && tries < 8) return (this.wait = setTimeout(() => this.connect(code, tries + 1), 2500));
        this.fail(why);
      };
    clearTimeout(this.wait);
    this.wait = setTimeout(() => fail(p.open ? 'blocked' : 'offline'), 18000);
    p.on('open', () => {
      if (p !== this.peer) return;
      const c = (this.conn = p.connect(lobbyId(code), { reliable: true, metadata: { id: this.meId, n: this.name, v: PROTO } }));
      c.on('data', d => {
        if (c !== this.conn || typeof d !== 'string') return;
        this.seen = performance.now();
        let o;
        try {
          o = JSON.parse(d);
        } catch {
          return;
        }
        if (o && typeof o === 'object') this.got(o);
      });
      c.on('open', () => {
        clearTimeout(this.wait);
        this.seen = performance.now();
        const again = this.state === 'lost';
        this.state = 'in';
        if (again) {
          this.line('Back in the game');
          if (this.playing) this.send({ k: 'need' });
        }
      });
      c.on('close', () => c === this.conn && this.state === 'in' && this.retry());
    });
    p.on('error', e =>
      fail(
        e.type === 'peer-unavailable'
          ? 'none'
          : ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)
            ? 'offline'
            : 'blocked',
      ),
    );
  }
  retry() {
    if (this.state !== 'in') return;
    this.state = 'lost';
    this.conn = null;
    this.line('Connection lost. Trying to get back in');
    this.connect(this.code, 1);
  }
  fail(why) {
    const a = this.app;
    a.leaveRoom();
    const T = {
      none: ['No lobby with that code', 'Check the code with your friend, and that their game is still open on the lobby screen.'],
      offline: ['No internet connection', 'Both of you need internet to find each other, even in the same room.'],
      blocked: [
        'Found the lobby, but could not get through',
        'One of the two networks blocks direct connections. This happens on some cellular, office and school networks. Try again with one of you on a different network: switch between Wi-Fi and cellular, or share a hotspot.',
      ],
      full: ['That lobby is full', `Up to ${MAX} people can play together.`],
      version: ['Different versions of the game', 'Reload the page on both devices, then try again.'],
      out: ['You were removed from that lobby', 'Ask the host if that was a mistake.'],
      bye: ['The lobby has closed', 'The host left, and the game runs on their device.'],
    }[why];
    const say = () => a.panel(T[0], '', h('p', {}, T[1]), [btn('Play with friends', () => (a.ui.close(), a.friends()), '.cta')], { cls: 'slim' });
    if (a.mode === 'home') say();
    else a.goHome().then(say);
  }
  got(d) {
    const a = this.app;
    if (d.k === 'room' && this.mirror) {
      if (!Array.isArray(d.L) || !d.cfg) return;
      const c = d.cfg,
        club = n => (Number.isInteger(n) && teams[n] ? n : 0);
      Object.assign(this, {
        id: d.id,
        phase: ['lobby', 'live1', 'half', 'live2', 'final'].includes(d.phase) ? d.phase : 'lobby',
        game: d.game,
        auto: !!d.auto,
        score: Array.isArray(d.score) ? d.score.map(n => fin(n, 0, 999)) : null,
        cfg: {
          home: club(c.home),
          away: club(c.away),
          side: c.side ? 1 : 0,
          venue: club(c.venue),
          league: ['coed', 'men', 'women'].includes(c.league) ? c.league : a.opt.league,
          level: [0, 1, 2].includes(c.level) ? c.level : 1,
          period: fin(c.period, 30, 600),
        },
        L: d.L.slice(0, MAX).map(p => ({
          id: String(p.id),
          name: cleanName(p.name),
          job: jobOk(p.job) ? p.job : null,
          want: jobOk(p.want) ? p.want : null,
          on: p.on ? 1 : 0,
          g: Array.isArray(p.g) ? p.g.map(([t, g]) => [tidy(t), fin(g, 0, 100)]) : [],
          at: this.L.find(q => q.id === p.id)?.at,
        })),
      });
      return this.apply();
    }
    if (d.k === 's') return a.sim?.feed?.(d);
    if (d.k === 'note') return a.ui.toast(tidy(d.t), 'bad');
    if (d.k === 'no') return this.fail(['full', 'version', 'out'].includes(d.why) ? d.why : 'none');
    if (d.k === 'bye') return this.fail('bye');
    if (d.k === 'who' && Array.isArray(d.L)) {
      for (const [id, at] of d.L) {
        const p = this.L.find(q => q.id === id);
        if (p && p.id !== this.meId) p.at = at;
      }
      return;
    }
    const p = this.L.find(q => q.id === d.id);
    if (!p || p.id === this.meId || !this.playing) return;
    if (d.k === 'did') {
      this.line(`${p.name}, ${seatOf(p.job) != null ? 'player' : roles[p.job]?.name.toLowerCase()}: ${tidy(d.t)}`);
      // The people paid to lift the crowd lift it for everybody.
      if (d.up) {
        a.vibe.boost(0.018);
        a.match?.arena.cheer(0.45, 1.2);
      }
    } else if (d.k === 'say') {
      p.said = tidy(d.t);
      p.saidT = 3 + p.said.length * 0.07;
      if (!p.seenAt || performance.now() - p.seenAt > 300) this.line(`${p.name}: ${p.said}`);
    }
  }
  // ---- what the screen should be showing ------------------------------------------------
  apply() {
    const a = this.app,
      me = this.me;
    if (!me) return;
    if (live(this.phase) && me.job) {
      const key = [this.game, this.phase, me.job].join();
      if (this.on !== key) {
        this.on = key;
        this.q = (this.q || Promise.resolve()).then(() => this.on === key && a.room === this && this.enter()).catch(e => console.error(e));
        return;
      }
    } else if (!live(this.phase) && this.playing) {
      clearTimeout(this.force);
      this.force = setTimeout(() => !live(this.phase) && this.playing && this.over(), 4500);
    }
    if (this.pan && a.ui.stack.includes(this.pan)) this.draw1();
    else if (!this.playing && a.mode === 'home' && this.state !== 'wait1') this.screen();
  }
  async enter() {
    const a = this.app,
      seat = seatOf(this.me.job),
      role = seat != null ? 'player' : this.me.job,
      k = this.phase,
      c = this.cfg,
      same = a.mode === 'day' && a.day.room === this.id && a.day.game === this.game;
    this.seat = seat;
    this.pan = null;
    this.force = clearTimeout(this.force);
    a.zoom = 1;
    if (!same) {
      this.playing = 0;
      this.mute();
      await a.beginDay(role, k, {
        quick: 1,
        jump: 1,
        room: this.id,
        game: this.game,
        seat,
        fixed: { home: c.home, away: c.away, side: c.side, venue: c.venue },
        ...(this.host ? {} : { started: 1 }),
        borrow: {
          league: c.league,
          level: c.level,
          period: c.period,
          format: 'halves',
          shift: 0,
          control: 'team',
          replay: false,
          intro: 'off',
          arrive: false,
          quick: false,
          manualFT: true,
          autoSubs: true,
          shotClock: true,
          backcourt: true,
          fouls: true,
          oppDef: 'man',
        },
      });
      if (a.room !== this) return;
      if (this.host && k === 'live1') Object.assign(this, { base: null, waitT: 12, held: false, stopT: 0, techT: 0 });
      this.playing = 1;
      this.send({ k: 'need' });
    } else {
      a.ui.clear();
      Object.assign(a.day, { role, seat });
      a.opt.role = role;
      this.playing = 1;
      if (a.phase !== k) a.enter(k);
      else {
        a.clearShift();
        a.work(role);
      }
    }
  }
  // Called when a shift ends, whatever the reason.
  done(s, r) {
    const a = this.app,
      over = a.phaseOver(),
      role = s?.role;
    a.clearShift();
    if (r && roles[role] && Number.isFinite(r.grade)) {
      const g = Math.round(clamp(r.grade, 0, 100)),
        c = (a.career[role] ??= { best: 0, shifts: 0 });
      c.best = Math.max(c.best, g);
      earn(c, g, 0);
      c.shifts++;
      save('k2-hoopcity-career', a.career);
      this.send({ k: 'grade', g, t: roles[role].name });
      if (!over) a.ui.toast(`${letter(g)} for that round. Here comes the next`, 'good');
    }
    if (!over) return a.work(a.day.role);
    this.over();
  }
  over() {
    const a = this.app;
    a.clearShift();
    a.day.live = false;
    this.playing = 0;
    this.mute();
    a.ui.clear();
    if (this.host && live(this.phase)) {
      this.score = [...a.sim.S.score];
      this.phase = this.phase === 'live1' ? 'half' : 'final';
      this.pack();
      this.push();
    }
    this.screen();
  }
  start() {
    if (!this.me.job) return this.app.roomJobs();
    if (this.phase !== 'half') {
      this.game++;
      this.score = null;
      this.L.forEach(p => (p.g = []));
    }
    this.set({ phase: this.phase === 'half' ? 'live2' : 'live1' });
  }
  // ---- every frame -------------------------------------------------------------------------
  // Hold the tip until everyone's building has loaded, within reason.
  get waits() {
    return this.host && this.waitT > 0 && this.L.some(p => p.on && p.job && p.id !== 'host' && !this.conns.get(p.id)?.live);
  }
  before(dt) {
    const S = this.app.sim;
    if (this.mirror || !this.playing) return;
    this.waitT = Math.max(0, (this.waitT || 0) - dt);
    const L = this.L.filter(p => p.on && seatOf(p.job) != null);
    S.nets = L.map(p => (p.net?.i === seatOf(p.job) ? p.net : (p.net = { i: seatOf(p.job), t: seatOf(p.job) > 4 ? 1 : 0, inp: p.inp, n: 1 })));
    const has = j => this.L.some(p => p.on && p.job === j);
    S.ref = has('referee') && !(this.me.job === 'referee' && this.app.roving);
    S.refT = 3.8;
    S.coach = has('coach');
    if (this.me.job !== 'clock') S.held = has('clock') && !!this.held;
  }
  after(dt, ev) {
    if (!this.playing) return;
    const a = this.app;
    if (this.host) this.out.push(...ev);
    for (const e of ev) {
      const p = e.p >= 0 && ['score', 'steal', 'block'].includes(e.k) && this.L.find(q => q.id !== this.meId && seatOf(q.job) === e.p);
      if (p)
        this.line(
          `${p.name}: ${e.k === 'score' ? (e.kind === 'ft' ? 'free throw' : e.kind === 'dunk' ? 'a dunk!' : `${e.pts} points`) : e.k === 'steal' ? 'a steal!' : 'a block!'}`,
        );
      if (e.k === 'callball' && e.p !== this.seat && a.sim.S.ball.owner === this.seat && this.seat != null) {
        const q = this.L.find(x => seatOf(x.job) === e.p);
        if (q) a.ui.toast(`${q.name} wants the ball`);
      }
    }
    this.sendT += dt;
    if (this.host && this.sendT >= 0.05) {
      this.sendT = 0;
      this.pack();
    }
    if ((this.posT = (this.posT || 0) - dt) < 0) {
      this.posT = 0.125;
      this.send({ k: 'at', p: this.where() });
      if (this.host) {
        const m = js({ k: 'who', L: this.L.map(p => [p.id, p.at || null]) });
        for (const q of this.conns.values()) if (q.live && q.c.open) q.c.send(m);
      }
    }
    this.others(dt);
  }
  // Only what changed since the last frame. Whoever is new gets everything once.
  pack() {
    const Q = [...this.conns.values()].filter(q => q.live && q.c.open);
    if (!Q.length) return void (this.out.length = 0);
    const sim = this.app.sim,
      S = sim.S,
      full = !this.base || Q.some(q => q.full),
      B = full ? (this.base = { s: {}, p: S.pl.map(() => ({})), b: {}, bn: {}, log: 0, shots: 0, n: 0 }) : this.base,
      diff = (o, was, skip) => {
        let d = null;
        for (const k of new Set([...Object.keys(o), ...Object.keys(was)])) {
          if (skip?.has(k)) continue;
          const v = o[k] === undefined || typeof o[k] === 'function' ? null : o[k],
            t = typeof v === 'object' && v ? js(v) : typeof v === 'number' ? r2(v) : v;
          if (was[k] === t) continue;
          was[k] = t;
          (d ??= {})[k] = v;
        }
        return d;
      },
      d = { k: 's', T: S.t };
    if (full) d.full = 1;
    const s = diff(S, B.s, SKIP_S);
    if (s) d.s = s;
    const p = S.pl.map((q, i) => [i, diff(q.act ? q : { ...q, at: 0 }, B.p[i], SKIP_P)]).filter(q => q[1]);
    if (p.length) d.p = p;
    const b = diff(S.ball, B.b);
    if (b) d.b = b;
    for (const k of ['log', 'shots']) {
      if (S[k].length < B[k]) B[k] = 0;
      if (S[k].length > B[k]) d[k] = [B[k], S[k].slice(B[k])];
      B[k] = S[k].length;
    }
    if (full || B.n++ % 5 === 0 || this.phase === 'half' || this.phase === 'final') {
      const bn = [];
      sim.bench.forEach((L, t) =>
        L.forEach((q, i) => {
          const o = diff(q, (B.bn[t + ':' + i] ??= {}));
          if (o) bn.push([t, i, o]);
        }),
      );
      if (bn.length) d.bn = bn;
      const w = js(sim.queue);
      if (w !== B.queue) ((B.queue = w), (d.queue = sim.queue));
    }
    if (this.out.length) d.e = this.out.splice(0);
    const m = js(d);
    for (const q of Q) {
      // Somebody on a slow line: let it drain, then start them afresh.
      if (q.c.dataChannel?.bufferedAmount > 300000) q.stuck = 1;
      else if (q.stuck) ((q.stuck = 0), (q.full = 1));
      else {
        q.c.send(m);
        if (full) q.full = 0;
      }
    }
  }
  steer({ x, z, sprint }) {
    this.inp.x = x;
    this.inp.z = z;
    this.inp.sprint = !!sprint;
    if (this.host) return void (this.me && Object.assign(this.me.inp, this.inp));
    const now = performance.now(),
      k = [Math.round(x * 25), Math.round(z * 25), !!sprint].join();
    if ((k !== this.inK && now - this.inT > 45) || now - (this.inT || -1e9) > 700) {
      this.inK = k;
      this.inT = now;
      this.send({ k: 'i', x, z, s: sprint ? 1 : 0 });
    }
  }
  cmd(c, a, v) {
    if (c === 'pass' || c === 'shoot') this.steer(this.inp);
    if (this.host) this.app.sim.cmd(c, a ?? undefined, this.seat, c === 'release' ? undefined : (v ?? undefined));
    else this.send({ k: 'c', c, a, v });
  }
  did(t, up) {
    if (!this.playing || performance.now() - (this.didAt || 0) < 2000) return;
    this.didAt = performance.now();
    this.send({ k: 'did', t, up });
  }
  say(t) {
    this.send({ k: 'say', t });
  }
  // ---- seeing each other ---------------------------------------------------------------------
  where() {
    const a = this.app,
      f = a.shift?.pos;
    if (a.day.role === 'fan' && !a.roving && !a.venue && f)
      return { v: '', p: [f[0], f[1] - (f[1] ? 0.4 : 0), f[2] - (f[1] ? 0.8 : 0), Math.PI], a: 'sit' };
    const r = (!a.roving && this.npc(a.day.role)) || a.act?.me?.root;
    if (!r?.parent || this.seat != null) return null;
    const v = a.venue;
    V.copy(r.position);
    let y = r.rotation.y,
      key = '';
    if (v?.site) {
      V.applyMatrix4(v.site);
      y += Math.atan2(v.site.elements[8], v.site.elements[10]);
    } else if (v) key = v.constructor.name + (v.n ?? '');
    return { v: key, p: [V.x, V.y, V.z, y], a: a.act?.me?.a.action || '' };
  }
  // Two jobs belong to somebody who is already standing on the floor.
  npc(j) {
    const m = this.app.match;
    return (j === 'referee' ? m.refs[0] : j === 'coach' ? m.staff[0] : null)?.root;
  }
  others(dt) {
    const a = this.app,
      v = a.venue && !a.venue.site ? a.venue.constructor.name + (a.venue.n ?? '') : '',
      home = v ? a.venue.group : a.match.group;
    let made = 0;
    // A friend with the whistle is one of the three officials already out there.
    const whistle = this.L.find(p => p.id !== this.meId && p.on && p.job === 'referee' && p.at && !p.at.v),
      ref = a.match.refs[0];
    if (ref && a.match.userRef !== 0) {
      ref.locked = !!whistle;
      if (whistle) {
        const [x, , z] = whistle.at.p,
          D = Math.hypot(x - ref.root.position.x, z - ref.root.position.z);
        if (D > 0.6) ref.go([[x, z]], clamp(D * 2, 1.4, 6.5));
        else if (!ref.path.length) ref.face(a.match.ball.position.x, a.match.ball.position.z);
      }
    }
    for (const p of this.L) {
      if (p.saidT > 0) p.saidT -= dt;
      const show = p.id !== this.meId && p.on && p.at && p.at.v === v && !this.npc(p.job) && seatOf(p.job) == null && roles[p.job];
      let f = this.peers.get(p.id);
      if (f && (!show || f.job !== p.job)) {
        f.c.a.root.visible = false;
        if (f.c.prop) f.c.prop.visible = false;
        if (f.job !== p.job || !p.on) {
          f.c.dispose();
          this.peers.delete(p.id);
        }
        f = null;
      }
      if (!show) continue;
      f = this.peers.get(p.id);
      const [x, y, z, yaw] = p.at.p;
      if (!f) {
        if (made++) continue;
        // Dressed for the job, but not with your own choice of body.
        const you = league.you;
        league.you = 'any';
        f = { job: p.job, c: castOf(a, p.job, 0) };
        league.you = you;
        f.c.a.at(x, z, yaw, y);
        this.peers.set(p.id, f);
      }
      const { c } = f,
        o = c.a.root,
        q = o.position;
      if (o.parent !== home) {
        home.add(o);
        if (c.prop) home.add(c.prop);
        q.set(x, y, z);
      }
      o.visible = true;
      if (c.prop) c.prop.visible = true;
      const far = Math.hypot(x - q.x, z - q.z) > 4 || Math.abs(y - q.y) > 2.5,
        e = far ? 1 : 1 - Math.exp(-dt * 9),
        dx = (x - q.x) * e,
        dz = (z - q.z) * e,
        turn = Math.atan2(Math.sin(yaw - o.rotation.y), Math.cos(yaw - o.rotation.y)) * e;
      q.x += dx;
      q.z += dz;
      q.y += (y - q.y) * e;
      c.a.yaw = o.rotation.y += turn;
      const vx = far ? 0 : dx / Math.max(dt, 0.001),
        vz = far ? 0 : dz / Math.max(dt, 0.001),
        cs = Math.cos(o.rotation.y),
        sn = Math.sin(o.rotation.y),
        walk = Math.hypot(vx, vz) > 0.35;
      c.a.a.seated = p.at.a === 'sit';
      if (c.a.a.seated) c.a.a.seat = 0.5;
      if (p.at.a && p.at.a !== 'carry' && !c.prop) c.a.play(p.at.a, {}, true);
      else if (c.act === 'carry') c.a.play('carry', {}, true);
      else if (walk || !p.at.a) c.a.a.stop();
      c.a.a.update(dt, vx * cs - vz * sn, vx * sn + vz * cs, turn / Math.max(dt, 0.001));
      c.hold();
    }
    for (const [id, f] of this.peers)
      if (!this.L.some(p => p.id === id)) {
        f.c.dispose();
        this.peers.delete(id);
      }
  }
  // Names over the heads of friends, and what they say.
  draw(cam) {
    const a = this.app,
      hide = !this.playing || a.ui.modal || a.photo || a.building;
    this.tags ??= new Map();
    for (const p of this.L) {
      let t = this.tags.get(p.id);
      const s = seatOf(p.job),
        r =
          p.id === this.meId || !p.on
            ? null
            : s != null
              ? !a.venue || a.venue.site
                ? a.match?.on[s]?.h.root
                : null
              : a.match && this.npc(p.job)
                ? a.venue && !a.venue.site
                  ? null
                  : this.npc(p.job)
                : this.peers.get(p.id)?.c.a.root;
      if (hide || !r?.parent || !r.visible) {
        if (t) t.style.display = 'none';
        continue;
      }
      if (!t) {
        t = h('div.mate', {}, h('b'), h('span'));
        this.tags.set(p.id, t);
        a.ui.root.insertBefore(t, a.ui.root.firstChild);
      }
      r.getWorldPosition(V);
      const d = V.distanceTo(cam.position);
      V.y += 2.35;
      V.project(cam);
      const on = V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1 && d < 70;
      t.style.display = on ? '' : 'none';
      if (!on) continue;
      p.seenAt = performance.now();
      const say = p.saidT > 0 ? p.said : '';
      if (t.firstChild.textContent !== p.name) t.firstChild.textContent = p.name;
      if (t.lastChild.textContent !== say) t.lastChild.textContent = say;
      t.style.transform = `translate(-50%,-100%) translate(${((V.x + 1) / 2) * innerWidth}px,${((1 - V.y) / 2) * innerHeight - (s != null ? 20 : 0)}px)`;
    }
    for (const [id, t] of this.tags)
      if (!this.L.some(p => p.id === id)) {
        t.remove();
        this.tags.delete(id);
      }
  }
  line(t) {
    const a = this.app;
    if (!this.playing) return a.ui.toast(t);
    this.box ??= h('div.news', { role: 'status' });
    if (!this.box.parentNode) a.ui.hud.append(this.box);
    const e = h('div', {}, t);
    this.box.append(e);
    while (this.box.children.length > 3) this.box.firstChild.remove();
    setTimeout(() => e.remove(), 5200);
  }
  mute() {
    if (this.app.match?.refs[0]) this.app.match.refs[0].locked = false;
    this.peers.forEach(f => f.c.dispose());
    this.peers.clear();
    this.tags?.forEach(t => t.remove());
    this.tags = null;
    this.box?.remove();
    this.box = null;
  }
  close() {
    this.mute();
    clearInterval(this.hb);
    clearTimeout(this.wait);
    clearTimeout(this.force);
    this.worker?.terminate();
    if (this.host) this.L.forEach(p => p.id !== 'host' && this.tell(p, { k: 'bye' }));
    else this.send({ k: 'bye' });
    const p = this.peer;
    this.peer = this.conn = null;
    this.playing = 0;
    setTimeout(() => p?.destroy(), 400);
  }
  // ---- the lobby screen ------------------------------------------------------------------------
  screen() {
    const a = this.app;
    if (this.pan && a.ui.stack.includes(this.pan)) return this.draw1();
    this.node = h('div.room');
    this.pan = a.ui.open(this.node, { dim: false, cls: 'room-s', back: () => a.roomLeave() });
    this.draw1();
  }
  draw1() {
    const a = this.app,
      n = this.node,
      at = n.contains(document.activeElement) ? document.activeElement.dataset.k : null,
      me = this.me,
      host = this.host;
    if (!me) return;
    const K = (k, o = {}) => ({ type: 'button', 'data-k': k, ...o }),
      busy = live(this.phase),
      S = this.score,
      N = this.clubs.map(nick),
      head = {
        lobby: host ? 'Your lobby' : `${this.boss}’s lobby`,
        live1: 'First half under way',
        live2: 'Second half under way',
        half: 'Halftime',
        final: S ? (S[0] === S[1] ? 'Final' : `${N[S[0] > S[1] ? 0 : 1]} win`) : 'Final',
      }[this.phase];
    const people = this.L.map(p =>
      h(
        'li' + (p.on ? '' : '.off'),
        {},
        h('i', {}, this.icon(p.want || p.job) || '👤'),
        h(
          'span',
          {},
          h('b', {}, p.name, p === me ? ' (you)' : p === this.L[0] ? ' (host)' : ''),
          h('small', {}, !p.on ? 'Reconnecting' : p.want ? `Asking for: ${this.title(p.want)}` : p.job ? this.title(p.job) : 'Choosing a job'),
        ),
        p.g.length ? h('em', {}, letter(p.g.at(-1)[1])) : null,
        host && p.want
          ? [
              h(
                'button.yes',
                K('y' + p.id, { onclick: () => (Object.assign(p, this.taken(p.want, p) ? {} : { job: p.want }, { want: null }), this.push()) }),
                'Accept',
              ),
              h(
                'button',
                K('n' + p.id, {
                  onclick: () => ((p.want = null), this.tell(p, { k: 'note', t: 'The host said no to that one. Pick another' }), this.push()),
                }),
                'Decline',
              ),
            ]
          : host && p !== me
            ? h('button', K('k' + p.id, { onclick: () => this.kick(p), 'aria-label': `Remove ${p.name}` }), 'Remove')
            : null,
      ),
    );
    const start = host
      ? h(
          'button.go.cta',
          K('go', { onclick: () => this.start() }),
          this.phase === 'half' ? 'Start the second half' : this.phase === 'final' ? 'Play again' : 'Start the game',
        )
      : h(
          'p.wait',
          {},
          me.job
            ? busy
              ? 'Taking you in'
              : `Waiting for ${this.boss} to start`
            : me.want
              ? `Waiting for ${this.boss} to say yes`
              : 'Pick a job to join in',
        );
    const share = h(
      'div.invite',
      {},
      this.state === 'error'
        ? [
            h('p', {}, 'Could not reach the service that lets friends find you. Check your internet connection.'),
            btn('Try again', () => this.open(), '.cta'),
          ]
        : host && this.state !== 'ready'
          ? h('p', {}, 'Getting a code')
          : [
              qr(this.url),
              h(
                'div',
                {},
                h('p', {}, 'Scan, or go to Play with friends and type'),
                h('strong.code', {}, this.code),
                btn(navigator.share && a.input.dev === 'touch' ? 'Send the link' : 'Copy the link', () => a.roomShare(), '', { 'data-k': 'share' }),
                a.link.local
                  ? h('p.warn', {}, 'This copy runs from this computer only. Open the game from its web address to invite someone.')
                  : null,
              ),
            ],
    );
    const set = (k, v) => {
      this.cfg[k] = v;
      if (['home', 'away'].includes(k)) this.cfg.venue = a.hall({ ...this.cfg, venue: 'home' });
      this.push();
    };
    const clubs = k => {
      const e = pick(
        teams.map((t, i) => [i, nick(i)]).filter(([i]) => i !== this.cfg[k === 'home' ? 'away' : 'home']),
        this.cfg[k],
        v => set(k, +v),
      );
      e.dataset.k = k;
      return e;
    };
    const rules = host
      ? h(
          'details',
          { open: this.more, ontoggle: e => (this.more = e.target.open) },
          h('summary', { 'data-k': 'sum' }, `${nick(this.cfg.home)} vs ${nick(this.cfg.away)}. Change the game`),
          busy || this.phase === 'half'
            ? h('p', {}, 'You can change the clubs and rules before the next game.')
            : [
                row('Home club', clubs('home')),
                row('Away club', clubs('away')),
                LEAGUE(this.cfg.league, v => set('league', v)),
                row(
                  'Each half',
                  seg(
                    [
                      [60, '1 min'],
                      [120, '2 min'],
                      [180, '3 min'],
                      [300, '5 min'],
                    ],
                    this.cfg.period,
                    v => set('period', v),
                  ),
                ),
                row(
                  'Level',
                  seg(LEVELS, this.cfg.level, v => set('level', v)),
                ),
              ],
          row(
            'Say yes to every job request',
            toggle(this.auto, v => {
              this.auto = v;
              if (v) this.L.forEach(p => p.want && (Object.assign(p, this.taken(p.want, p) ? {} : { job: p.want }), (p.want = null)));
              this.push();
            }),
            'Off: you accept or decline each one',
          ),
        )
      : h('p.vs', {}, `${nick(this.cfg.home)} vs ${nick(this.cfg.away)}, ${this.cfg.period / 60}-minute halves`);
    n.replaceChildren(
      h('button.hub-b', K('back', { onclick: () => a.roomLeave() }), '‹ Leave'),
      h('h1', {}, head),
      S ? h('div.sc', {}, `${N[0]} ${S[0]} – ${S[1]} ${N[1]}`) : '',
      h(
        'div.room-b',
        {},
        h(
          'div',
          {},
          h(
            'ul.folk',
            {},
            people,
            this.L.length < MAX ? h('li.empty', {}, h('i', {}, '+'), h('span', {}, `Room for ${MAX - this.L.length} more`)) : null,
          ),
          h(
            'button.job',
            K('job', { onclick: () => a.roomJobs() }),
            h('i', {}, this.icon(me.want || me.job) || '❔'),
            h(
              'span',
              {},
              h('b', {}, me.job ? 'Change your job' : 'Pick your job'),
              h('small', {}, me.want ? 'Waiting for the host to accept' : 'Any player on either team, or any job around them'),
            ),
          ),
          rules,
        ),
        share,
      ),
      h('footer', {}, start),
    );
    if (at) n.querySelector(`[data-k="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
    if (a.front)
      a.front.show(
        [...new Set(this.L.map(p => (seatOf(p.job) != null ? 'player' : p.job)).filter(Boolean))].concat(
          this.L.some(p => p.job) ? [] : ['mascot', 'player', 'dj'],
        ),
      );
  }
}

// ---- menus around it, mixed into App ---------------------------------------------------------
export const lobbyMixin = {
  // Opened from an invitation: straight to the door.
  invited() {
    const m = /^#join=([A-Za-z0-9]{4,8})/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, '', location.href.split('#')[0]);
    this.home();
    this.friends(clean(m[1]));
    return true;
  },
  friends(code = '') {
    if (this.room) return this.room.screen();
    const field = (o, max) => {
      const i = h('input', { type: 'text', maxlength: String(max), autocomplete: 'off', spellcheck: 'false', ...o });
      i.addEventListener('keydown', e => e.key !== 'Escape' && e.stopPropagation());
      return i;
    };
    const name = field({ 'aria-label': 'Your name', placeholder: 'Your name', value: load(NAME, '') || '' }, 16),
      c = field({ 'aria-label': 'Lobby code', placeholder: 'Code', value: code, autocapitalize: 'characters' }, LEN),
      note = h('p.warn', { role: 'alert' });
    const who = () => {
      const n = cleanName(name.value);
      if (!n) {
        note.textContent = 'Type a name first, so your friends know who you are.';
        name.focus();
        return null;
      }
      save(NAME, n);
      return n;
    };
    const join = e => {
      e?.preventDefault();
      const n = who(),
        k = clean(c.value);
      if (!n) return;
      if (k.length !== LEN) {
        note.textContent = `A lobby code has ${LEN} letters and numbers.`;
        return c.focus();
      }
      this.joinRoom(k, n);
    };
    const open = () => {
      const n = who();
      if (!n) return;
      this.audio.start();
      this.ui.close();
      const R = (this.room = new Room(this, true, n));
      const last = this.opt.role;
      R.open();
      R.me.job = works(last) ? last : `p:0:${clamp(this.opt.slot | 0, 0, 4)}`;
      R.screen();
    };
    const joinBox = h('form.join', { onsubmit: join }, c, h('button.btn' + (code ? '.cta' : ''), { type: 'submit' }, 'Join'));
    this.panel(
      code ? 'You are invited' : 'Play with friends',
      code ? 'Type your name and step in' : 'Each on your own device, next to each other or states apart',
      h(
        'div.friends',
        {},
        h('label', {}, 'Your name', name),
        code
          ? joinBox
          : [
              h('button.btn.cta', { type: 'button', onclick: open }, 'Open a lobby'),
              h('p', {}, 'You get a code, a link and a QR code to send. Friends pick any player or any job.'),
              h('h3', {}, 'Join a friend'),
              joinBox,
              h('h3', {}, 'On this screen'),
              h(
                'div.two',
                {},
                btn('Two players, one screen', () => (this.ui.close(), this.twoPlayer())),
                btn('Use a phone as a controller', () => this.phoneLink()),
              ),
            ],
        note,
        h(
          'details',
          {},
          h('summary', {}, 'What you need'),
          h('p', {}, 'Internet on every device: Wi-Fi or cellular, the same network or different ones. Bluetooth alone does not work.'),
          h('p', {}, 'The game runs on the device that opened the lobby. If that player leaves or locks their phone, the game stops for everyone.'),
          h('p', {}, 'A few cellular, office and school networks block direct connections. If a friend cannot get in, try another network.'),
        ),
      ),
      null,
      { cls: 'slim' },
    );
    setTimeout(() => (name.value ? null : name.focus()), 60);
  },
  joinRoom(code, name) {
    this.audio.start();
    this.ui.close();
    const R = (this.room = new Room(this, false, name));
    R.state = 'wait1';
    this.panel(
      'Joining',
      `Lobby ${code}`,
      h('p', { role: 'status' }, 'Looking for your friend’s game. This can take a few seconds.'),
      [btn('Cancel', () => (this.leaveRoom(), this.ui.close()))],
      {
        cls: 'slim',
        x: false,
        back: () => (this.leaveRoom(), this.ui.close()),
      },
    );
    const wait = this.ui.stack.at(-1),
      apply = R.apply;
    // The first news from the host opens the door.
    R.apply = function () {
      delete R.apply;
      R.app.ui.close(wait);
      R.state = 'in';
      apply.call(R);
      if (!R.me?.job && !live(R.phase)) R.app.roomJobs();
      else if (!R.me?.job) (R.screen(), R.app.roomJobs());
    };
    R.fail = function (why) {
      R.app.ui.close(wait);
      delete R.fail;
      R.fail(why);
    };
    R.connect(code);
  },
  leaveRoom() {
    const R = this.room;
    if (!R) return;
    this.room = null;
    R.close();
  },
  // Leaving takes a second tap when others would be cut off.
  roomLeave() {
    const R = this.room;
    if (!R) return;
    const alone = R.L.filter(p => p.on).length < 2,
      go = () => {
        this.leaveRoom();
        if (this.mode === 'home') {
          this.ui.clear();
          this.home();
        } else this.goHome();
      };
    if (alone) return go();
    this.panel(
      R.host ? 'Close the lobby?' : 'Leave the lobby?',
      '',
      h('p', {}, R.host ? 'The game runs on your device, so it ends for everyone.' : 'The computer takes over your place.'),
      [btn(R.host ? 'Close it' : 'Leave', go), btn('Stay', () => this.ui.close(), '.cta')],
      { cls: 'slim' },
    );
  },
  async roomShare() {
    const R = this.room,
      text = `Join me in Hoop City. Lobby code ${R.code}`;
    try {
      if (this.input.dev === 'touch' && navigator.share) return await navigator.share({ text, url: R.url });
      await navigator.clipboard.writeText(R.url);
      this.ui.toast('Link copied. Paste it to a friend', 'good');
    } catch (e) {
      if (e?.name !== 'AbortError') this.ui.toast(`Send your friend the code: ${R.code}`);
    }
  },
  // Any player on either side, or any job around them.
  roomJobs() {
    const R = this.room,
      me = R.me;
    const one = (j, name, sub, icon) => {
      const t = R.taken(j, me);
      return h(
        'button' + (me.job === j ? '.on' : ''),
        {
          type: 'button',
          disabled: !!t,
          'aria-pressed': me.job === j,
          onclick: () => {
            this.ui.close();
            R.send({ k: 'job', j });
            if (!R.auto && !R.host) this.ui.toast(`Asked ${R.boss} for that job`);
          },
        },
        icon ? h('i', {}, icon) : null,
        h('b', {}, name),
        h('small', {}, t ? `${t.name} has it` : sub),
      );
    };
    this.panel(
      'Pick your job',
      R.auto || R.host ? 'You can change it at any time, even during the game' : `${R.boss} says yes or no to each request`,
      h(
        'div.rjobs',
        {},
        R.clubs.map((c, t) =>
          h(
            'section',
            {},
            h('h3', {}, `🏀 Play for ${nick(c)}`),
            h(
              'div',
              {},
              [0, 1, 2, 3, 4].map(i => one(`p:${t}:${i}`, this.rosters[c][i].name, this.rosters[c][i].pos)),
            ),
          ),
        ),
        FAMILIES.map(f => [f, f.jobs.filter(works)])
          .filter(q => q[1].length)
          .map(([f, L]) =>
            h(
              'section',
              {},
              h('h3', {}, `${f.icon} ${f.name}`),
              h(
                'div',
                {},
                L.map(j => one(j, roles[j].name, roles[j].place)),
              ),
            ),
          ),
      ),
      null,
      { cls: 'wide' },
    );
  },
  roomPause() {
    if (this.pm && this.ui.stack.includes(this.pm)) return;
    const R = this.room,
      item = (label, fn, cls = '') => btn(label, fn, cls);
    this.pm = this.panel(
      'The game goes on',
      `Lobby ${R.code}. ${R.me?.job ? R.title(R.me.job) : ''}`,
      h(
        'div.menu',
        {},
        item('Back to the game', () => this.ui.close(), '.cta'),
        item('Lobby: friends and invites', () => {
          this.ui.close();
          R.screen();
        }),
        item('Change your job', () => this.roomJobs()),
        item('Box score', () => this.boxScore()),
        item('Settings', () => this.settings()),
        item('Controls and help', () => this.help()),
        item('Phone controller', () => this.phoneLink()),
        item(this.opt.sound ? 'Sound: on' : 'Sound: off', e => {
          const b = e.currentTarget;
          this.toggleMute();
          b.textContent = this.opt.sound ? 'Sound: on' : 'Sound: off';
        }),
      ),
      [item(R.host ? 'Close the lobby' : 'Leave the lobby', () => this.roomLeave())],
      { cls: 'slim' },
    );
  },
};
