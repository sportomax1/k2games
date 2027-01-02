// node tests/blitz-rampage-shifts.test.mjs [minis|data|role]   plays every mini-game, then walks every role through a whole game day
import assert from 'node:assert/strict';
import { Sim, FORMATS } from '../blitz-rampage/sim.js';
import { ROLES, PLACES, POSTS, TRY_SECS } from '../blitz-rampage/roles.js';
import { CREW, GROUPS, SETS, PHASES, parse } from '../blitz-rampage/staff.js';
import { MINIS, makeMini } from '../blitz-rampage/minis.js';
import { Shift, tasks, starsFor, PAY } from '../blitz-rampage/shift.js';
const dt = 1 / 60, K = ['X', 'A', 'B', 'Y'], C = v => Math.max(-1, Math.min(1, v)), seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const BOT = { // what a decent player does; `p` presses, returns the stick
  stop: (m, p) => { if (Math.abs(m.x - m.c) < m.w * .7) p('A'); },
  fill: (m, p, i) => { i.down.A = m.lv < m.z - .008; },
  rhythm: (m, p) => { const n = m.notes.find(n => !n.d); if (n && Math.abs(n.t - m.t) < .05) p(n.k); },
  order: (m, p) => { if (m.show <= 0 && Math.round(m.t * 60) % 20 === 0) p(m.seq[m.p]); },
  match: (m, p) => { if (m.all - m.lim > .8) p(K[m.q]); },
  aim: (m, p) => { if (Math.hypot((m.x - m.tx) * 1.7, m.y - m.ty) < .11) p('A'); return [C((m.tx - m.x) * 6), C((m.ty - m.y) * 6)]; },
  scrub: m => { let b = null, bd = 1e9; m.g.forEach((v, i) => { if (!v) return; const x = i % m.W + .5, y = Math.floor(i / m.W) + .5, d = Math.hypot(x - m.x, y - m.y); if (d < bd) { bd = d; b = [x, y]; } }); return b ? [C(b[0] - m.x), C(m.y - b[1])] : [0, 0]; },
  balance: m => [C(-(m.x * 3 + m.v * 1.5)), 0],
  mash: (m, p) => { if (Math.round(m.t * 60) % 9 === 0) p('A'); },
  dodge: m => { const r = m.rows.find(r => !r.d); if (!r) return; const f = [0, 1, 2].filter(q => r.row[q] !== 1).sort((a, b) => Math.abs(a - m.lane) - Math.abs(b - m.lane))[0]; return [Math.round(m.t * 60) % 10 < 5 ? Math.sign(f - m.lane) : 0, 0]; },
  count: (m, p) => { if (m.show <= 0 && m.lim < 3.6) p(K[m.opt.indexOf(m.k)]); },
  spot: (m, p) => { const x = m.odd % 6 - m.c % 6, y = Math.floor(m.odd / 6) - Math.floor(m.c / 6); if (!x && !y) { if (m.all - m.lim > 1) p('A'); return; } return Math.round(m.t * 60) % 12 < 6 ? x ? [Math.sign(x), 0] : [0, -Math.sign(y)] : [0, 0]; },
  trace: m => [0, C((m.at(m.t + .05) - m.y) * 12)],
  talk: (m, p) => { if (m.all - m.lim > 1.5) p(['X', 'A', 'B'][m.opt.findIndex(o => o[1] === 1)]); },
  judge: (m, p) => { if (m.all - m.lim > .7) p(m.bad ? 'B' : 'A'); },
  sort: (m, p) => { if (m.p > .3) p(['X', 'A', 'B'][m.b]); },
  catch: m => { const f = m.list.find(f => !f.d2 && m.t > f.t); return f ? [C((m.at(f).x - m.x) * 8), 0] : [0, 0]; },
};
function mini(k, o, bot, seed) { const m = makeMini(k, { ...o, rnd: seeded(seed) }), i = { mx: 0, mz: 0, press: {}, down: {} }; let n = 0; while (!m.done && n++ < 60 * 90) { const v = bot ? BOT[k](m, b => { i.press[b] = true; }, i) : null; [i.mx, i.mz] = v || [0, 0]; m.step(dt, i); i.press = {}; m.buttons(); m.hint(); } assert.ok(m.done, k + ' never ends'); return m; }
function day(who, seed, o = {}) {
  const rnd = seeded(seed), sim = new Sim({ format: 'arcade', home: 5, away: 37, seed, minutes: 5, kickoffs: false, auto: true }); sim.setUsers([]); const f = p => sim.g.pos === 1 ? { x: -p.x, z: 100 - p.z } : { x: p.x, z: p.z }, no = () => {}, seen = []; let j, left = 0;
  const a = { sim, rnd, at: f, sc: f, emit: no, sfx: no, note: no, excite: no, drum: no, brass: no, shake: no, puff: no, cut: no, ui: no, shift: { who, length: o.length || 'all' }, phase: p => { seen.push(p); if (p === 'h1' || p === 'h2') sim.nextPlay(); }, help: (k, t) => { assert.equal(t, TRY_SECS); j.helped(k, ROLES[k].par * .8 * t / ROLES[k].secs); }, play: () => j.played(.8) };
  j = new Shift(a); const i = { mx: 0, mz: 0, press: {}, rel: {}, down: {} }; let n = 0, still = 0; while (!j.fin && n++ < 60 * 1500) { i.mx = i.mz = 0; i.down = {}; if (o.final && j.ph === 'h1' && !j.mini) j.final(); if (j.mini) { const v = BOT[j.mini.key](j.mini, b => { i.press[b] = true; }, i); if (v) [i.mx, i.mz] = v; } else if (!(j.wait > 0) && !j.hop && !j.down) { if (j.here(j.goal, 2)) i.press.A = true; else if (!j.auto) i.press.Y = true; still = j.i === left ? still + dt : 0; left = j.i; assert.ok(still < 120, `${who} is stuck on "${j.now.title}" at ${j.lv} ${j.me.x | 0},${j.me.z | 0}`); } j.step(dt, i); i.press = {}; if (j.uses && n % 2) sim.step(dt); for (const e of sim.events.splice(0)) j.event(e); j.buttons(); j.marks(); j.hint(); assert.ok(Number.isFinite(j.pts + j.me.x + j.me.z)); }
  assert.ok(j.fin, who + ' never finishes'); return { j, t: n / 60, seen };
}
const T = {
  minis() { for (const k in MINIS) for (const hard of [0, .5]) { const g = [3, 11, 29].map(s => mini(k, { hard }, 1, s)), z = [5, 9].map(s => mini(k, { hard }, 0, s)), av = l => l.reduce((a, m) => a + m.score, 0) / l.length; console.log('     ', k.padEnd(8), 'hard', hard, 'bot', av(g).toFixed(2), 'idle', av(z).toFixed(2), 'secs', (g.reduce((a, m) => a + m.t, 0) / 3).toFixed(0)); assert.ok(av(g) > .75, k + ' is too hard: ' + av(g)); assert.ok(av(z) < .35, k + ' pays for nothing: ' + av(z)); assert.ok(g.every(m => m.t < 32), k + ' drags on'); } },
  data() { assert.ok(Object.keys(CREW).length >= 40); for (const k in ROLES) assert.ok(CREW[k], k + ' has no game day'); for (const [k, r] of Object.entries(CREW)) { assert.ok(GROUPS[r.group], k); assert.ok(r.name && r.icon && r.goal && r.award && r.place); if (!r.phases) continue; for (const ph of PHASES) assert.ok(r.phases[ph]?.length, k + ' has nothing to do: ' + ph); for (const b of tasks(k)) { assert.ok(b.title, k); if (b.set) assert.ok(SETS[b.set], k + ' ' + b.set); if (b.kind === 'job') assert.ok(POSTS[b.place] && ROLES[b.place]); else if (b.kind === 'play') assert.ok(['h1', 'h2'].includes(b.ph)); else { const p = b.place.split('>'); assert.equal(p.length, b.kind === 'bring' ? 2 : 1); p.forEach(q => assert.ok(PLACES[q], k + ': ' + q)); if (b.kind !== 'bring') assert.ok(MINIS[b.kind], b.kind); } } assert.equal(tasks(k, 'quick').length, 5); } for (const [k, v] of Object.entries(SETS)) { if (v.items) assert.ok(v.items.length >= 4, k); if (v.lines) assert.ok(v.lines.length >= 3 && v.lines.every(l => l.length === 4), k); } assert.equal(parse('a|b|c|d').set, 'd'); assert.equal(starsFor(PAY * 5, 5), 3); assert.equal(Object.keys(FORMATS).length, 7); },
};
for (const k in CREW) if (CREW[k].phases) T[k] = () => { const a = day(k, 7), q = day(k, 21, { length: 'quick' }), one = day(k, 5, { length: 'half' }), cut = day(k, 9, { final: 1 }); console.log('     ', k.padEnd(12), 'tasks', a.j.list.length, 'pts', a.j.pts, 'stars', a.j.stars, 'minutes', (a.t / 60).toFixed(1), 'quick', (q.t / 60).toFixed(1)); assert.deepEqual(a.seen, PHASES); assert.equal(a.j.stars, 3); assert.ok(q.j.list.length === 5 && one.j.list.every(b => b.ph === 'half')); assert.ok(cut.seen.at(-1) === 'post' && !cut.seen.includes('h2')); };
const only = process.argv.slice(2); let bad = 0; for (const [n, f] of Object.entries(T).filter(([n]) => !only.length || only.includes(n))) try { f(); console.log('ok  ', n); } catch (e) { bad++; console.log('FAIL', n, e.message.split('\n')[0], (e.stack.match(/(test\.mjs|\w+\.js):\d+:\d+/) || [''])[0]); } process.exit(bad ? 1 : 0);
