// Run from the repo root: node apex-daily/test-generation.mjs
import assert from 'node:assert/strict';
import {generate, PRACTICE, botRun, ground, decode, GEN} from './core.js';

assert.equal(GEN, 'g2');
const keys = [...PRACTICE.map(p => p.id), 'd-2027-01-01', 'd-2027-01-02', 'd-2027-01-03',
  ...Array.from({length: 91}, (_, i) => 'c-test' + i)];
for (const key of keys) {
  const a = generate(key, {noProps: true}), b = generate(key, {noProps: true});
  assert.deepEqual(a.main.x, b.main.x, key);
  assert.deepEqual(a.main.y, b.main.y, key);
  assert.deepEqual(a.main.z, b.main.z, key);
  assert.ok(a.roads.length >= 2, key + ': connected inland road');
  for (const R of a.roads) {
    assert.ok(R.y.every(Number.isFinite), key);
    for (let i = 1; i < R.n; i++) {
      const d = R.s[i] - R.s[i - 1];
      assert.ok(d > 0, key + ': duplicate road point');
      if (!R.main) assert.ok(Math.abs(R.y[i] - R.y[i - 1]) / d <= .110001, key + ': side road grade');
    }
  }
  for (let i = 0; i < a.main.n; i += 24) {
    assert.ok(a.shore(a.main.x[i], a.main.z[i]) > 0, key + ': road must be inside the island');
    const o = {};
    assert.ok(Number.isFinite(ground(a, a.main.x[i], a.main.z[i], o)), key);
  }
}
for (const key of keys.slice(0, 9)) {
  const w = generate(key);
  let best = null;
  for (const skill of [.8, .86, .91]) {
    const r = botRun(w, 'apex', skill, 220);
    if (r.done && (!best || r.ms < best.ms)) best = r;
  }
  assert.ok(best, key + ': pace car finished');
  assert.ok(decode(best.data).n > 10, key + ': replay round trip');
}
console.log('Apex Daily: 100 deterministic islands and 9 completed pace-car races verified.');
