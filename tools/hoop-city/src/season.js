// Season mode: a ten-club league, standings, playoffs. Pure data, no DOM.
import { teams, rosters } from './data.js';
import { Sim } from './sim.js';

const SIZE = 10;
const KEY = 'k2-hoopcity-season';
const shuffle = list => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// Circle method: every club meets every other club once.
function roundRobin(clubs) {
  const ring = [...clubs];
  const rounds = [];
  for (let r = 0; r < clubs.length - 1; r++) {
    const games = [];
    for (let i = 0; i < clubs.length / 2; i++) {
      const pair = [ring[i], ring[clubs.length - 1 - i]];
      games.push((r + i) % 2 ? pair.reverse() : pair);
    }
    rounds.push(games);
    ring.splice(1, 0, ring.pop());
  }
  return rounds;
}

export class Season {
  static load() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      return data?.v === 1 ? new Season(data) : null;
    } catch {
      return null;
    }
  }

  static create(club, length, minutes = 48) {
    // Rivals are drawn from clubs of a similar standard, plus two of the best.
    const others = [...teams.keys()].filter(i => i !== club);
    const near = shuffle(others.sort((a, b) => Math.abs(teams[a][3] - teams[club][3]) - Math.abs(teams[b][3] - teams[club][3])).slice(0, 16)).slice(
      0,
      SIZE - 3,
    );
    const top = shuffle(
      others
        .filter(i => !near.includes(i))
        .sort((a, b) => teams[b][3] - teams[a][3])
        .slice(0, 5),
    ).slice(0, 2);
    const clubs = shuffle([club, ...near, ...top]);
    const once = roundRobin(clubs);
    const rounds = length === 'full' ? [...once, ...once.map(r => r.map(([h, a]) => [a, h]))] : once;
    const table = Object.fromEntries(clubs.map(i => [i, { w: 0, l: 0, pf: 0, pa: 0, run: 0 }]));
    const season = new Season({
      v: 1,
      club,
      length,
      minutes,
      clubs,
      rounds,
      table,
      round: 0,
      results: [],
      stats: {},
      stage: 'league',
      series: null,
      champion: null,
    });
    season.save();
    return season;
  }

  constructor(data) {
    this.d = data;
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.d));
    } catch {
      /* private browsing: the season lasts for this visit only */
    }
  }

  static clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* nothing stored */
    }
  }

  get over() {
    return this.d.stage === 'done';
  }

  get record() {
    return this.d.table[this.d.club];
  }

  standings() {
    const T = this.d.table;
    return this.d.clubs.map(i => ({ i, ...T[i] })).sort((a, b) => b.w - a.w || b.pf - b.pa - (a.pf - a.pa) || a.i - b.i);
  }

  place(i = this.d.club) {
    return this.standings().findIndex(r => r.i === i) + 1;
  }

  // The next game for the user's club: {home, away} or null when there is none.
  fixture() {
    const d = this.d;
    if (d.stage === 'league') {
      const g = d.rounds[d.round]?.find(p => p.includes(d.club));
      return g ? { home: g[0], away: g[1] } : null;
    }
    const s = d.series?.find(x => x.pair.includes(d.club) && x.w[0] < d.need && x.w[1] < d.need);
    if (!s) return null;
    const flip = (s.w[0] + s.w[1]) % 2;
    return { home: s.pair[flip], away: s.pair[1 - flip] };
  }

  label() {
    const d = this.d;
    if (d.stage === 'league') return `Game ${d.round + 1} of ${d.rounds.length}`;
    if (d.stage === 'done') return 'Season complete';
    const s = d.series.find(x => x.pair.includes(d.club));
    const name = d.stage === 'semi' ? 'Semi-final' : 'Championship';
    return d.need > 1 && s ? `${name}, game ${s.w[0] + s.w[1] + 1}` : name;
  }

  quick(home, away) {
    const edge = (teams[home][3] - teams[away][3]) * 0.55 + 3;
    // Scores match the length of the games the user plays, so tables compare fairly.
    const k = Math.min(1, Math.max(0.08, this.d.minutes / 48));
    const base = (88 + Math.random() * 22) * k;
    const noise = (Math.random() + Math.random() + Math.random() - 1.5) * 26;
    const margin = Math.round((edge + noise) * Math.sqrt(k)) || (Math.random() < 0.5 ? 1 : -1);
    const home_ = Math.max(margin, Math.round(base + margin / 2), 1);
    return [home_, home_ - margin];
  }

  post(home, away, hs, as) {
    const T = this.d.table;
    for (const [i, f, a] of [
      [home, hs, as],
      [away, as, hs],
    ]) {
      const r = T[i];
      const win = f > a;
      r.pf += f;
      r.pa += a;
      win ? r.w++ : r.l++;
      r.run = win ? Math.max(1, r.run + 1) : Math.min(-1, r.run - 1);
    }
  }

  // Record the user's result, then play out everyone else's games.
  finish(home, away, hs, as, box) {
    const d = this.d;
    const mine = d.club === home ? [hs, as] : [as, hs];
    d.results.push({ home, away, hs, as, win: mine[0] > mine[1], label: this.label() });
    for (const b of box) {
      if (!b.min) continue;
      const s = (d.stats[b.i] ??= { g: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0 });
      s.g++;
      for (const k of ['pts', 'reb', 'ast', 'stl', 'blk']) s[k] += b[k];
    }
    if (d.stage === 'league') {
      this.post(home, away, hs, as);
      for (const [h, a] of d.rounds[d.round]) if (h !== home || a !== away) this.post(h, a, ...this.quick(h, a));
      if (++d.round >= d.rounds.length) this.playoffs();
    } else {
      const s = d.series.find(x => x.pair.includes(d.club));
      s.w[s.pair.indexOf(hs > as ? home : away)]++;
      this.advance();
    }
    this.save();
    return mine[0] > mine[1];
  }

  playoffs() {
    const d = this.d;
    const seeds = this.standings()
      .slice(0, 4)
      .map(r => r.i);
    d.need = d.length === 'full' ? 2 : 1;
    d.stage = 'semi';
    d.seeds = seeds;
    d.series = [
      { pair: [seeds[0], seeds[3]], w: [0, 0] },
      { pair: [seeds[1], seeds[2]], w: [0, 0] },
    ];
    this.advance();
  }

  // Play out any series without the user, and move through the bracket.
  advance() {
    const d = this.d;
    const done = s => s.w[0] >= d.need || s.w[1] >= d.need;
    const alive = d.series.some(s => s.pair.includes(d.club) && !done(s));
    if (alive) return;
    for (const s of d.series) {
      while (!done(s)) {
        const [a, b] = this.quick(...s.pair);
        s.w[a > b ? 0 : 1]++;
      }
    }
    const winners = d.series.map(s => s.pair[s.w[0] > s.w[1] ? 0 : 1]);
    (d.bracket ??= []).push(d.series);
    if (d.stage === 'semi') {
      d.stage = 'final';
      d.series = [{ pair: winners.sort((a, b) => d.seeds.indexOf(a) - d.seeds.indexOf(b)), w: [0, 0] }];
      this.advance();
    } else {
      d.stage = 'done';
      d.champion = winners[0];
    }
  }

  // Simulate the user's next game with the real match engine.
  simulate(options) {
    const f = this.fixture();
    if (!f) return null;
    const side = f.home === this.d.club ? 0 : 1;
    const pair = side ? [f.away, f.home] : [f.home, f.away];
    const sim = new Sim(
      pair.map(i => ({ roster: rosters[i] })),
      options,
    );
    sim.start();
    sim.skip(() => false);
    const [mine, theirs] = sim.S.score;
    const [hs, as] = side ? [theirs, mine] : [mine, theirs];
    return { ...f, hs, as, win: this.finish(f.home, f.away, hs, as, sim.box(0)) };
  }

  leaders() {
    const list = Object.entries(this.d.stats).filter(([, s]) => s.g);
    return [
      ['pts', 'Points'],
      ['reb', 'Rebounds'],
      ['ast', 'Assists'],
      ['stl', 'Steals'],
      ['blk', 'Blocks'],
    ]
      .map(([k, name]) => {
        const best = [...list].sort((a, b) => b[1][k] / b[1].g - a[1][k] / a[1].g)[0];
        return best ? { name, player: rosters[this.d.club][best[0]].name, avg: (best[1][k] / best[1].g).toFixed(1) } : null;
      })
      .filter(Boolean);
  }
}
