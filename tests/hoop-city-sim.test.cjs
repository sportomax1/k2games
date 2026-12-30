// Headless checks of the Hoop City match simulation.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const src = name => import(pathToFileURL(path.join(__dirname, '../tools/hoop-city/src', name)));
const RUNNING = ['live', 'dead', 'ft', 'inbound', 'tip', 'timeout'];

async function make(options = {}, seed = 7, second) {
  const { Sim } = await src('sim.js');
  const { rosters } = await src('data.js');
  const sim = new Sim([{ roster: rosters[4] }, { roster: rosters[1] }], { period: 60, ...options }, seed);
  if (second) sim.joinSecond(second);
  return sim;
}

function finite(sim) {
  for (const p of sim.S.pl) assert.ok([p.x, p.y, p.z, p.ang].every(Number.isFinite), 'player position is finite');
  assert.ok([sim.S.ball.x, sim.S.ball.y, sim.S.ball.z].every(Number.isFinite), 'ball position is finite');
}

test('CPU games finish with a winner and consistent totals', async () => {
  for (const seed of [1, 2, 3, 4]) {
    const sim = await make({}, seed);
    sim.start();
    sim.skip(() => false);
    const { S } = sim;
    assert.equal(S.phase, 'final');
    assert.notEqual(S.score[0], S.score[1]);
    finite(sim);
    for (const t of [0, 1]) {
      const box = sim.box(t);
      const sum = k => box.reduce((a, b) => a + b[k], 0);
      assert.equal(sum('pts'), S.score[t]);
      assert.equal(
        S.line[t].reduce((a, b) => a + (b || 0), 0),
        S.score[t],
      );
      assert.equal(S.shots.filter(s => s[0] === t).length, sum('fga'));
      assert.equal(S.shots.filter(s => s[0] === t && s[4]).length, sum('fgm'));
    }
  }
});

test('two people can share the court, against each other or together', async () => {
  for (const mode of ['versus', 'coop'])
    for (const seed of [5, 6]) {
      const sim = await make({ period: 40 }, seed, mode);
      sim.user.on = true;
      sim.start();
      let n = 0;
      const keys = ['shoot', 'pass', 'steal', 'skill', 'switch'];
      while (sim.S.phase !== 'final' && n++ < 60 * 1200) {
        if (sim.S.phase === 'break') sim.nextPeriod();
        if (n % 23 === 0)
          for (const u of [0, 1]) {
            const inp = u ? sim.inp2 : sim.inp;
            inp.x = sim.rnd() * 2 - 1;
            inp.z = sim.rnd() * 2 - 1;
            sim.cmd(keys[Math.floor(sim.rnd() * keys.length)], undefined, u);
          }
        if (n % 23 === 12) for (const u of [0, 1]) sim.cmd('release', undefined, u);
        sim.step(1 / 60);
        sim.events.length = 0;
        const [a, b] = [sim.S.active, sim.S.active2];
        assert.notEqual(a, b, 'two people never share one player');
        assert.equal(sim.S.pl[a].t, 0);
        assert.equal(sim.S.pl[b].t, mode === 'coop' ? 0 : 1);
      }
      assert.equal(sim.S.phase, 'final', `${mode} game reaches the final`);
      finite(sim);
    }
});

// Plays out games with control locked to one player, who runs where the CPU would,
// moves the ball on and never shoots. Returns points, calls for the ball and passes that answered one.
async function locked(call) {
  const total = [0, 0];
  let calls = 0,
    fed = 0,
    games = 0;
  for (const slot of [0, 2, 4])
    for (const seed of [11, 12, 13]) {
      const sim = await make({ period: 60, lock: slot }, seed);
      sim.user.on = true;
      sim.seat();
      sim.start();
      let wait = 0,
        own = 0;
      for (let i = 0; i < 60 * 1500 && sim.S.phase !== 'final'; i++) {
        const { S } = sim;
        if (S.phase === 'break') sim.nextPeriod();
        if (S.phase === 'timeout' && S.ph > 3) sim.resume();
        const p = S.pl[slot];
        if (sim.owner === p) {
          if (wait > 0) fed++;
          wait = 0;
          if (++own % 45 === 0) sim.cmd('pass');
        } else {
          own = 0;
          wait--;
          if (call && i % 240 === 0 && S.phase === 'live' && sim.owner?.t === 0) {
            sim.cmd('pass');
            calls++;
            wait = 220;
          }
        }
        if (S.phase === 'ft') (sim.cmd('shoot'), S.ft.held && S.ft.c > 0.75 && sim.cmd('release'));
        const dx = p.tx - p.x,
          dz = p.tz - p.z,
          d = Math.hypot(dx, dz);
        sim.inp.x = d > 0.3 ? dx / d : 0;
        sim.inp.z = d > 0.3 ? dz / d : 0;
        sim.inp.sprint = d > 3;
        sim.step(1 / 60);
        assert.equal(S.active, slot);
      }
      assert.equal(sim.S.phase, 'final');
      finite(sim);
      games++;
      total[0] += sim.S.score[0];
      total[1] += sim.S.score[1];
    }
  return { total, calls, fed, games };
}

test('locked to one player: control never moves and teammates still score', async () => {
  const { total, games } = await locked(false);
  assert.ok(total[0] / games > 6, `four teammates score on their own: ${total} in ${games} games`);
});

test('locked to one player: calling for the ball gets it when open', async () => {
  const { calls, fed } = await locked(true);
  assert.ok(calls > 50 && fed / calls > 0.2, `${fed} of ${calls} calls answered`);
});

test('the same seed always plays the same game', async () => {
  const [a, b] = await Promise.all([make({}, 9), make({}, 9)]);
  for (const s of [a, b]) (s.start(), s.skip(() => false));
  assert.deepEqual(a.S.shots, b.S.shots);
});

test('a scenario starts at the requested moment', async () => {
  const sim = await make({ period: 120 });
  sim.scenario({ clock: 9, score: [88, 90], poss: 0 });
  assert.deepEqual(sim.S.score, [88, 90]);
  assert.equal(sim.S.q, 4);
  assert.equal(
    sim.S.line[0].reduce((a, b) => a + b, 0),
    88,
  );
  for (let i = 0; i < 60 * 40 && RUNNING.includes(sim.S.phase); i++) sim.step(1 / 60);
  assert.ok(['final', 'break'].includes(sim.S.phase));
});

test('undo returns to an earlier possession', async () => {
  const sim = await make();
  sim.start();
  for (let i = 0; i < 60 * 60; i++) sim.step(1 / 60);
  const t = sim.S.t;
  assert.ok(sim.undo());
  assert.ok(sim.S.t < t);
  finite(sim);
});

test('streaks count makes and misses in a row and reset on the opposite', async () => {
  const sim = await make();
  const p = sim.S.pl[0];
  const heats = [];
  for (const made of [true, true, true, true, false, false, false, true]) {
    sim.streak(p, made);
    heats.push(sim.heat(p));
  }
  assert.deepEqual(heats, [0, 1, 2, 2, 0, -1, -2, 0]);
  const base = await make();
  const cool = base.window(base.S.pl[0]);
  [1, 2, 3].forEach(() => base.streak(base.S.pl[0], true));
  assert.ok(base.window(base.S.pl[0]) > cool);
});

test('a season keeps its table straight and always crowns a champion', async () => {
  const store = {};
  globalThis.localStorage ??= { getItem: k => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: k => delete store[k] };
  const { Season } = await src('season.js');
  for (const [club, length] of [
    [4, 'short'],
    [30, 'full'],
  ]) {
    const season = Season.create(club, length, 4);
    let n = 0;
    while (season.fixture() && n++ < 40) season.simulate({ format: 'quarters', period: 30, level: 1 });
    const { table, champion } = season.d;
    const total = k => Object.values(table).reduce((a, r) => a + r[k], 0);
    assert.equal(total('w'), total('l'));
    assert.equal(total('pf'), total('pa'));
    assert.ok(champion != null && !season.fixture());
  }
});
