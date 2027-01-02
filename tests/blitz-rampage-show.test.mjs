// Pregame show timing, anthem length, celebrations and team data. Run: node tests/blitz-rampage-show.test.mjs
import assert from 'node:assert/strict';
import { teams, honours } from '../blitz-rampage/data.js';
import { Sim, PARTY } from '../blitz-rampage/sim.js';
import { RAW } from '../blitz-rampage/mocap.js';
import { optionGuide, ICON } from '../blitz-rampage/cards.js';
import { signTexts } from '../blitz-rampage/stands.js';
import { OFF, DEF } from '../blitz-rampage/data.js';
const test = (n, f) => { f(); console.log('ok   ' + n); };
test('every celebration uses a pose or clip that exists', () => { for (const p of Object.values(PARTY)) assert.ok(!p.lead.startsWith('mc_') || RAW[p.lead.slice(3)], p.lead); });
test('clips hold 51 values a frame', () => { for (const c of Object.values(RAW)) assert.equal(Buffer.from(c.b, 'base64').length, c.n * 51 * 2); });
test('both sides can celebrate, mates arrive, and play goes on', () => {
  for (const mode of [7, 11]) for (const side of [0, 1]) for (const kind of Object.keys(PARTY)) {
    const s = new Sim({ mode, home: 5, away: 37, seed: 4, kickoffs: false, minutes: 2, style: 'normal' }); s.start(); let i = 0; while (s.phase !== 'live' && i++ < 5000) s.step(1 / 60); const c = (side === s.g.pos ? s.off : s.def)[1]; c.x = 5; c.z = side === s.g.pos ? 102 : -3; for (const p of [...s.off, ...s.def]) if (p.side === side && p !== c) { p.x = c.x + (p.x % 6); p.z = c.z + (c.z > 50 ? -6 : 6); p.anim = 'run'; p.ad = 0; }
    const o = s.pick.bind(s); s.pick = a => a.includes(kind) ? kind : o(a); s.touchdown(c); delete s.pick; let went = 0, joined = 0; i = 0; while (s.phase === 'dead' && i++ < 900) { s.step(1 / 60); if (c.anim === PARTY[kind].lead) went++; joined = Math.max(joined, [...s.off, ...s.def].filter(p => p !== c && p.side === side && Math.hypot(p.x - c.x, p.z - c.z) < 5.5).length); for (const p of [...s.off, ...s.def]) assert.ok(Number.isFinite(p.x + p.z + p.face)); }
    assert.ok(went > 20, kind + ' plays'); assert.ok(joined >= 3, kind + ' has company'); assert.notEqual(s.phase, 'dead'); assert.equal(s.party, null);
  }
});
test('invented rosters and prestige', () => { const real = /Elway|Montana|Brady|Mahomes|Manning|Favre|Lamar Jackson|Josh Allen|Kelce|Watt|Sanders|Payton/; for (const t of teams) { assert.ok(t.prestige.stars >= 1 && t.prestige.stars <= 5); assert.ok(honours(t)); for (const p of t.roster) assert.ok(!real.test(p.name), p.name); } assert.ok(Math.max(...teams.map(t => t.prestige.titles)) >= 6); });
test('every option play explains its controls before the snap', () => { for (const mode of [7, 11]) OFF.forEach((p, i) => { const s = new Sim({ mode, home: 5, away: 37, seed: 3, kickoffs: false }); s.setUsers([{ id: 'p1', team: 0 }]); s.start(); s.choose(0, i, false); assert.equal(s.phase, 'pre'); const g = optionGuide(s); if (p.type !== 'option') { assert.equal(g, null); return; } const b = g.rows.flatMap(r => r[0] || []); if (p.mesh) assert.ok(b.includes('A')); if (p.pitch) assert.ok(b.includes('L')); if (p.rpo || p.hbpass) assert.ok(b.length >= 2, p.n); s.snap(); let n = 0; while (!s.meshOpen() && n++ < 60) s.step(1 / 60); if (p.mesh) { const q = s.buttons({ p: s.qb, team: 0 }); assert.equal(q.A, 'GIVE'); if (!p.rpo) assert.equal(q.B, 'KEEP'); } assert.equal(optionGuide(s), null); }); });
test('play pictures and fan signs', () => { assert.equal(new Set([...ICON.off, ...ICON.def]).size, OFF.length + DEF.length); for (let i = 0; i < 50; i++) { const t = signTexts(teams[i], teams[(i + 7) % 50]); assert.equal(t.length, 32); assert.ok(t.every(x => x && !/UNDEFINED|NULL/.test(x))); } });
