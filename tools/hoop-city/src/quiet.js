// Quiet moments. Desk jobs wait on the game, sometimes for a long while. When nothing needs you,
// somebody asks for a hand: a question from the booth about tonight's real numbers, a graphic to
// build, a sound check. Take it or leave it: it costs nothing to ignore, and it gets out of the
// way the instant the real job calls.
import { abbr } from './data.js';
import { pickOne, shuffle } from './shift.js';

const last = p => p.name.split(' ').pop();
// Three different whole numbers around the right one, in order, and where the answer sits.
const near = (n, step = 1) => {
  const at = Math.min(Math.floor(Math.random() * 3), Math.floor(n / step)),
    L = [0, 1, 2].map(i => n + (i - at) * step);
  return { opts: L.map(String), ans: at };
};
// Questions with answers taken from the game as it stands.
const ASK = {
  leader: s => {
    const t = Math.random() < 0.5 ? 0 : 1,
      L = shuffle([0, 1, 2, 3, 4].map(i => t * 5 + i)).slice(0, 3),
      pts = L.map(i => s.sim.st(s.S.pl[i]).pts),
      top = Math.max(...pts);
    if (pts.filter(v => v === top).length > 1) return null;
    return {
      title: `The booth asks: who has the most points for ${abbr(s.m.clubs[t])}?`,
      card: [['On the floor', 'Of these three']],
      opts: L.map(i => `#${s.sim.info(s.S.pl[i]).number} ${last(s.sim.info(s.S.pl[i]))}`),
      ans: pts.indexOf(top),
      yes: `Right: ${top} points`,
    };
  },
  gap: s => {
    const [a, b] = s.S.score;
    if (a === b) return null;
    return {
      title: 'Radio wants the lead. How many points?',
      card: [
        [abbr(s.m.clubs[0]), String(a)],
        [abbr(s.m.clubs[1]), String(b)],
      ],
      ...near(Math.abs(a - b)),
      yes: 'On the air, word for word',
    };
  },
  fouls: s => {
    const t = Math.random() < 0.5 ? 0 : 1;
    return {
      title: `The referee asks: team fouls on ${abbr(s.m.clubs[t])}?`,
      card: [['This period', 'Check the scoreboard']],
      ...near(s.S.tf[t]),
      yes: 'The referee nods',
    };
  },
  boards: s => {
    const sum = t => [0, 1, 2, 3, 4].reduce((n, i) => n + (s.sim.st(s.S.pl[t * 5 + i]).reb || 0), 0),
      a = sum(0),
      b = sum(1);
    return {
      title: 'TV graphic: who has more rebounds on the floor?',
      card: [['Counting', 'The ten players out there now']],
      opts: [abbr(s.m.clubs[0]), abbr(s.m.clubs[1]), 'Level'],
      ans: a > b ? 0 : b > a ? 1 : 2,
      yes: `${a} to ${b}. Graphic is up`,
    };
  },
};
const quiz = k => ({ label: 'Answer the call', make: s => (q => q && { k: 'pick', t: 9, ...q })(ASK[k](s)) });
const POOL = {
  stats: [
    quiz('leader'),
    quiz('gap'),
    quiz('boards'),
    quiz('fouls'),
    { label: 'Print the sheet', make: () => ({ k: 'mash', title: 'Paper jam. Clear it', label: 'Pull', n: 11, yes: 'Printer is running again' }) },
  ],
  clock: [
    quiz('fouls'),
    quiz('gap'),
    { label: 'Check the horn', make: () => ({ k: 'time', title: 'Sound check: press in the middle', label: 'Horn', n: 2, yes: 'Horn is ready' }) },
    {
      label: 'Test the backup',
      make: () => ({ k: 'seq', moves: ['Start', 'Stop', '24', '14'], n: 3, title: 'Run the backup console', yes: 'Backup is good to go' }),
    },
  ],
  jumbotron: [
    {
      label: 'Build a graphic',
      make: () => ({
        k: 'seq',
        moves: ['Photo', 'Name', 'Stats', 'Logo'],
        n: 4,
        title: 'Lay out the next player card',
        yes: 'Card saved for later',
        cheer: 0.3,
      }),
    },
    {
      label: 'Crowd trivia',
      make: s =>
        (q => q && { k: 'pick', t: 9, ...q, title: q.title.replace(/^[^:]*asks: |^TV graphic: /, 'Fan trivia: '), cheer: 0.6 })(
          ASK[pickOne(['leader', 'boards'])](s),
        ),
    },
    {
      label: 'Sponsor spin',
      make: () => ({ k: 'time', title: 'Stop the prize wheel on the star', label: 'Stop', n: 2, yes: 'A whole section wins a drink', cheer: 0.8 }),
    },
    {
      label: 'Fix the screen',
      make: () => ({ k: 'mash', title: 'A panel is flickering. Reset it', label: 'Reset', n: 11, yes: 'Picture is clean', cheer: 0.2 }),
    },
  ],
};

export class Quiet {
  constructor(s) {
    this.s = s;
    this.pool = POOL[s.role] || [];
    this.t = this.n = 0;
  }
  // One extra line under the job's own, and one extra button.
  get label() {
    return this.offer && !this.s.qm ? this.offer.label : null;
  }
  tick(dt, calm) {
    const s = this.s;
    if (!calm) {
      if (this.mini && s.qm === this.mini) {
        this.mini.over = 1;
        this.mini.close();
        s.qm = null;
        s.frozen = 0;
        s.ui.toast('Back to it');
      }
      this.mini = this.offer = null;
      this.t = Math.min(this.t, 1.5);
      return;
    }
    if (s.qm) return;
    this.mini = null;
    if ((this.t += dt) > 3.5 && !this.offer && this.pool.length) {
      if (!this.L?.length) this.L = shuffle(this.pool);
      const q = this.L.pop();
      // Some questions have no single right answer yet (nobody has scored). Try another next time.
      if (!q.make(s)) return;
      this.offer = q;
      s.au.tone(660, 0.06, { v: 0.05 });
    }
  }
  take() {
    const s = this.s,
      g = this.offer?.make(s);
    this.offer = null;
    this.t = 0;
    if (!g) return s.ui.toast('Never mind, they worked it out');
    s.quiz(g, ok => {
      this.t = -1.5;
      if (!ok) return s.ui.toast(g.ans != null ? `It was ${g.opts[g.ans]}` : 'Not this time');
      if (g.cheer) s.m.arena.cheer(g.cheer, 1.6);
      // Help counts toward the grade, up to a point: the job itself still comes first.
      if (this.n++ < 5) return s.hit(g.yes, 6);
      s.pts += 6;
      s.ui.toast(g.yes, 'good');
    });
    this.mini = s.qm;
  }
}
