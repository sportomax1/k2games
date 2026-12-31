// Run with: node --test tests/baseball-sim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, autoplay } from '../baseball-3d/sim.js';
import { TEAMS, LEAGUES, PITCHES, roster, rng } from '../baseball-3d/teams.js';

const sum = (a, f = x => x) => a.reduce((n, x) => n + (f(x) || 0), 0);
test('fifty distinct clubs with full rosters in every league', () => {
  assert.equal(TEAMS.length, 50);
  for (const k of ['id', 'name', 'state']) assert.equal(new Set(TEAMS.map(t => t[k])).size, 50, k);
  for (const l of Object.keys(LEAGUES)) TEAMS.forEach((_, i) => { const r = roster(i, l); assert.equal(r.order.length, 9); assert.equal(r.arms.length, 4); });
  assert.ok(TEAMS.every(t => t.prestige >= 1 && t.prestige <= 5 && t.ovr >= 60 && t.ovr <= 99));
});
test('complete games always reconcile', () => {
  for (let i = 0; i < 25; i++) {
    const g = new Game([roster(i), roster(49 - i)], { rnd: rng(i + 900), innings: 3 }), need = [0, 0];
    for (const e of autoplay(g, PITCHES, 1.5e6)) if (e.e === 'homer') need[g.side[0].t.order.includes(e.p) ? 0 : 1] += e.n;
    assert.ok(g.over, `game ${i} finished`); assert.notEqual(g.side[0].r, g.side[1].r);
    g.side.forEach((s, t) => {
      const o = g.side[1 - t]; assert.equal(sum(s.runs), s.r, 'line score'); assert.equal(sum(s.bat, b => b.r), s.r, 'runs by batter'); assert.equal(sum(o.arms, a => a.r), s.r, 'runs by pitcher');
      assert.equal(sum(s.bat, b => b.h), s.h, 'hits'); assert.ok(s.r >= need[t], 'every home run scores everyone aboard'); assert.ok(sum(s.bat, b => b.rbi) <= s.r);
    });
    assert.ok(sum(g.side[1].arms, a => a.outs) >= 9);
  }
});
test('home run derby ends at its out limit', () => {
  const g = new Game([roster(1), roster(2)], { rnd: rng(5), innings: 1, user: 0, level: 0, derby: 6, mine: { bat: true, pit: false } });
  for (let n = 0; !g.over && n < 1e6; n++) { if (g.phase === 'ready') g.windup(g.callPitch(), PITCHES); if (g.phase === 'pitch' && !g.swung && g.pt >= g.pitch.T - 0.15 * g.L.time - 0.01) g.swing(g.pitch.tx, g.pitch.ty - 0.03, { power: true }); g.step(1 / 60); g.ev.length = 0; }
  assert.ok(g.over); assert.equal(g.derby.outs, g.derby.max); assert.ok(g.derby.n > 0);
});
test('an umpire decides every pitch that is taken', () => {
  const g = new Game([roster(3), roster(4)], { rnd: rng(8), innings: 1, umpire: true }); let calls = 0;
  for (let n = 0; !g.over && n < 1e6; n++) { if (g.phase === 'ready') g.windup(g.callPitch(), PITCHES); if (g.phase === 'call') { g.callIt(calls++ % 2 === 0); } g.step(1 / 60); g.ev.length = 0; }
  assert.ok(g.over); assert.ok(calls > 5);
});
