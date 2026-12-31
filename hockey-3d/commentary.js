// The broadcast booth: a play-by-play voice, an analyst and the building's PA announcer.
// Every line is a recorded clip (see lines.js and tools/hockey-voice), so it sounds the same on every device.
import { NAME, COMMON } from './lines.js';
const BASE = new URL('./voice/', import.meta.url);
/** Clip packs: loaded once, decoded a clip at a time to keep memory small. */
class Packs {
  constructor() { this.p = new Map(); this.buf = new Map(); }
  load(name) {
    let e = this.p.get(name); if (e) return e.ready; e = {}; this.p.set(name, e);
    return e.ready = fetch(new URL(encodeURIComponent(name) + '.vox', BASE)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => { const n = new DataView(b).getUint32(0, true); e.head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); e.at = 4 + n; e.data = b; }).catch(() => { this.p.delete(name); });
  }
  keep(names) { for (const n of this.p.keys()) if (!names.includes(n)) this.p.delete(n); }
  info(id) { const [n, k] = id.split('/'), e = this.p.get(n), h = e?.head?.[k]; return h && { e, h }; }
  async get(id, ctx) {
    let b = this.buf.get(id); if (b) { this.buf.delete(id); this.buf.set(id, b); return b; } const q = this.info(id); if (!q) return null;
    const a = q.e.at + q.h[0]; b = await new Promise((ok, no) => { const r = ctx.decodeAudioData(q.e.data.slice(a, a + q.h[1]), ok, no); r?.catch?.(no); }).catch(() => null); if (!b) return null;
    this.buf.set(id, b); if (this.buf.size > 24) this.buf.delete(this.buf.keys().next().value); return b;
  }
}
const count = (a) => a.length - (typeof a[1] === 'number' ? 2 : 1);
export class Booth {
  constructor(sound, on) { this.sound = sound; this.enabled = localStorage.getItem('k2-hockey-pbp') !== 'false'; this.audible = on; this.packs = new Packs(); this.last = {}; this.q = []; this.cur = null; this.quiet = 0; this.log = []; }
  /** Fetch the voices for a match: shared lines and teams first, then each player. */
  async cast(teams) {
    const T = [...new Set(teams.flatMap((t) => ['t-' + t.abbr, ...t.roster.map((p) => p.clip.split('/')[0])]))], N = [...new Set(teams.flatMap((t) => t.roster.map((p) => 'n-' + p.last)))], all = ['common', ...T, ...N], id = this.castId = (this.castId || 0) + 1; this.packs.keep(all);
    await Promise.all(['common', ...T].map((n) => this.packs.load(n))); let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < N.length && this.castId === id) await this.packs.load(N[i++]); }));
  }
  pickOf(key, n) { let i; do i = Math.floor(Math.random() * n); while (n > 1 && i === this.last[key]); this.last[key] = i; return i; }
  common(k) { return `common/${k}${this.pickOf(k, count(COMMON[k]))}`; }
  named(k, last) { return `n-${last}/${k}${this.pickOf(k, count(NAME[k]))}`; }
  player(team, info) { return info.clip; }
  /** clips: ids played back to back. pri: 0 filler, 1 play, 2 big moment, 3 announcement; bigger moments interrupt smaller ones. */
  say(role, clips, pri = 1, delay = 0) {
    const wait = pri > 2 && clips.map((c) => this.packs.p.get(c.split('/')[0])).filter((e) => e && !e.head); // an announcement can wait briefly for its pack
    if (wait?.length) { const t = performance.now(), id = this.turn; Promise.all(wait.map((e) => e.ready)).then(() => { if (this.turn === id && performance.now() - t < 3000) this.say(role, clips, pri, Math.max(0, delay - (performance.now() - t) / 1000)); }); return; }
    clips = clips.filter((c) => this.packs.info(c)); if (!this.sound.c || !clips.length || !this.audible(role)) return; const now = performance.now(), it = { role, clips, pri, at: now + delay * 1000, dead: now + delay * 1000 + (pri < 2 ? 700 : pri < 3 ? 2400 : 7000) };
    if (this.cur && pri < 2 && !delay) return; if (this.cur && !delay && pri > this.cur.pri) { this.cut(); this.q = this.q.filter((q) => q.pri >= 3 || q.at > now); } this.q.push(it); this.q.sort((a, b) => b.pri - a.pri); this.pump();
  }
  pump() {
    const now = performance.now(); if (this.cur && now > this.cur.end) { this.cur = null; this.quiet = 0; this.sound.duck(false); } if (this.cur) return; this.q = this.q.filter((q) => q.dead > now); const i = this.q.findIndex((q) => q.at <= now); if (i < 0) return; const it = this.cur = this.q.splice(i, 1)[0]; it.src = []; it.end = now + 9000;
    Promise.all(it.clips.map((c) => this.packs.get(c, this.sound.c))).then((bufs) => { if (this.cur !== it) return; const c = this.sound.c, gap = it.role === 'pa' ? .16 : .05; let t = c.currentTime + .02; this.sound.duck(true); for (const b of bufs) if (b) { const s = c.createBufferSource(); s.buffer = b; s.connect(this.sound.mic(it.role)); s.start(t); it.src.push(s); t += b.duration + gap; } it.end = performance.now() + (t - c.currentTime) * 1000 + 60; this.log.push([it.role, ...it.clips]); if (this.log.length > 60) this.log.shift(); });
  }
  cut() { for (const s of this.cur?.src || []) { try { s.stop(this.sound.c.currentTime + .02); } catch { /* already ended */ } } this.cur = null; this.sound.duck(false); }
  hush() { this.turn = (this.turn || 0) + 1; this.q = []; this.cut(); }
  call(k, info, pri, delay) { this.say('pbp', [info ? this.named(k, info.last) : this.common(k)], pri, delay); }
  hatTrick() { this.call('hat', null, 3); this.color('cHat', 3, 1); }
  hatCrew() { this.say('pa', [this.common('crew')], 3); }
  color(k, delay = 1.8, p = .6) { if (Math.random() < p) this.say('color', [this.common(k)], 1, delay); }
  reset() { this.hush(); this.minute = false; this.period = 0; }
  /** Turn simulation events into talk. */
  watch(e, sim) {
    const T = sim.teams, i = e.p?.info;
    switch (e.type) {
      case 'drop': if (this.period !== sim.period) { this.period = sim.period; this.minute = false; this.call(sim.period === 1 ? 'drop' : 'p' + Math.min(4, sim.period), null, 2); } break;
      case 'pickup': if (!e.p.role) break; if (this.quiet > 1.1 && Math.random() < .5) this.call(sim.puck.last === e.p && this.passed ? 'pass' : 'carry', i, 0); this.passed = false; break;
      case 'pass': this.passed = true; break; case 'poke': if (Math.random() < .3) this.call('poke', i, 1); break;
      case 'shot': if (e.p.role) this.call(e.power > .55 ? 'slap' : 'shot', i, 1); break;
      case 'tip': this.call('tip', i, 1); break; case 'block': if (Math.random() < .6) this.call('block', i, 1); break;
      case 'save': this.call(e.kind || 'pad', i, 2); if (e.kind === 'glove') this.color('cSave', 2.6, .5); break;
      case 'post': this.call('post', null, 2); this.color('cPost', 2.4, .5); break;
      case 'hit': this.call(e.big ? 'big' : 'hit', i, e.big ? 2 : 1); if (e.big) this.color('cHit', 2.4, .5); break;
      case 'breakaway': this.call('brk', i, 2); break; case 'change': if (this.quiet > 2 && Math.random() < .3) this.call('change', null, 0); break;
      case 'pull': if (e.on) this.call('pull', null, 2); break; case 'penalty': this.color('cPen', 6.5, .6); break;
      case 'goal': { const ot = sim.period > 3, t = T[e.team], P = (p) => this.player(t, p.info), as = e.assists.map(P); this.call(ot ? 'ot' : 'goal', e.by.info, 3); if (!ot && sim.score[0] === sim.score[1]) this.call('tie', null, 2, 2.6); if (!ot) this.color('cGoal', 5, .9); this.say('pa', [`t-${t.abbr}/${e.pp ? 'pp' : 'goal'}`, 'common/scored0', P(e.by), ...(as.length ? ['common/assist0', as[0], ...(as[1] ? ['common/and0', as[1]] : [])] : ['common/unassisted0'])], 3, 7.5); break; }
    }
  }
  update(dt, sim) {
    this.quiet += dt; this.pump(); if (sim.phase !== 'play' || sim.so) return;
    if (!this.minute && sim.periodSeconds > 60 && sim.period < 4 && sim.clock < 60 && sim.clock > 40) { this.minute = true; this.say('pa', [`common/min${sim.period}0`], 3); if (sim.period === 3 && Math.abs(sim.score[0] - sim.score[1]) === 1) this.call('late', null, 2, 3.4); }
  }
  toggle() { this.enabled = !this.enabled; localStorage.setItem('k2-hockey-pbp', this.enabled); if (!this.enabled) this.hush(); }
}
