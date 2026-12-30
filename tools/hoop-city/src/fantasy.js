// Fantasy basketball on the phone: five players from tonight's two clubs under a salary cap,
// against four friends. Points count from the moment you draft them. Credits have no real value.
import { h } from './ui.js';
import { abbr } from './data.js';

const CAP = 100,
  RIVAL = ['Jules', 'Dee', 'Marco', 'Tasha'],
  PRIZE = [60, 30, 10, 0, 0];
const worth = s => s.pts + s.reb * 1.2 + s.ast * 1.5 + s.stl * 3 + s.blk * 3 - s.to;
export const fantasy = {
  pool(app) {
    return [0, 1]
      .flatMap(t =>
        app.sim
          .box(t)
          .map(b => ({ b, i: app.sim.teams[t].roster.indexOf(b.p) }))
          .filter(q => q.i < 8)
          .map(({ b, i }) => ({ id: t * 20 + i, t, i, b, p: b.p, cost: Math.max(9, Math.round((b.p.ovr - 58) * 0.62 + (i < 5 ? 5 : 0))) })),
      )
      .sort((a, b) => b.cost - a.cost);
  },
  state(app) {
    const d = app.day;
    if (d.fan?.v) return d.fan;
    const P = this.pool(app);
    // Friends fill their teams from the same pool.
    const team = () => {
      const L = [];
      let c = CAP;
      for (const q of [...P].sort(() => Math.random() - 0.5))
        if (L.length < 5 && q.cost <= c - (4 - L.length) * 9) (L.push([q.id, worth(q.b)]), (c -= q.cost));
      return L;
    };
    return (d.fan = { v: 1, mine: [], bank: 0, rivals: RIVAL.map(name => ({ name, L: team() })) });
  },
  // [id, points they had when drafted] pairs to a score.
  score(app, L, P = this.pool(app)) {
    return L.reduce((a, [id, from]) => a + worth(P.find(q => q.id === id)?.b || { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0 }) - from, 0);
  },
  mine(app) {
    const f = this.state(app);
    return f.bank + this.score(app, f.mine);
  },
  table(app) {
    const f = this.state(app),
      P = this.pool(app);
    return [
      { name: 'You', me: 1, s: f.bank + this.score(app, f.mine, P) },
      ...f.rivals.map(r => ({ name: r.name, s: this.score(app, r.L, P) })),
    ].sort((a, b) => b.s - a.s);
  },
  toggle(app, id) {
    const f = this.state(app),
      P = this.pool(app),
      k = f.mine.findIndex(q => q[0] === id),
      q = P.find(q => q.id === id);
    if (k >= 0) {
      // What they earned for you stays earned.
      f.bank += this.score(app, [f.mine[k]], P);
      f.mine.splice(k, 1);
      return;
    }
    if (f.mine.length > 4) return app.ui.toast('Your five are set: drop someone first');
    if (q.cost > this.left(app)) return app.ui.toast('Over the salary cap');
    f.mine.push([id, worth(q.b)]);
    app.audio.ok();
  },
  left(app) {
    const P = this.pool(app);
    return CAP - this.state(app).mine.reduce((a, [id]) => a + (P.find(q => q.id === id)?.cost || 0), 0);
  },
  // Paid out once, with the final whistle.
  settle(app) {
    const f = app.day.fan;
    if (!f?.v || f.paid || (!f.mine.length && !f.bank)) return;
    f.paid = 1;
    const n = this.table(app).findIndex(q => q.me);
    f.place = n + 1;
    if (PRIZE[n]) app.setCredits(app.credits() + PRIZE[n]);
    app.ui.toast(
      `Fantasy: you finished ${['first', 'second', 'third', 'fourth', 'last'][n]}${PRIZE[n] ? `, ${PRIZE[n]} credits` : ''}`,
      n < 2 ? 'good' : '',
    );
  },
  view(phone) {
    const app = phone.app,
      f = this.state(app),
      P = this.pool(app),
      done = app.sim.S.phase === 'final',
      has = id => f.mine.some(q => q[0] === id),
      left = this.left(app);
    return [
      h(
        'div.ph-f',
        {},
        ...this.table(app).map((r, i) => h('div' + (r.me ? '.me' : ''), {}, h('span', {}, `${i + 1}. ${r.name}`), h('b', {}, r.s.toFixed(1)))),
      ),
      h(
        'p',
        {},
        done
          ? 'Final standings.'
          : f.mine.length > 4
            ? 'Your five are set. Tap one to drop them.'
            : `Pick ${5 - f.mine.length} more. ${left} left under the cap.`,
      ),
      ...(done
        ? []
        : [...P.filter(q => has(q.id)), ...P.filter(q => !has(q.id))].map(q => {
            const e = phone.line(
              `${has(q.id) ? '✓ ' : ''}${q.p.name.split(' ').pop()}, ${abbr(app.match.clubs[q.t])}`,
              has(q.id) ? `${(worth(q.b) - f.mine.find(m => m[0] === q.id)[1]).toFixed(1)} pts` : `$${q.cost}`,
              () => this.toggle(app, q.id),
              !has(q.id) && (q.cost > left || f.mine.length > 4),
            );
            if (has(q.id)) e.classList.add('mine');
            return e;
          })),
      h('p', {}, 'Point 1, rebound 1.2, assist 1.5, steal or block 3, turnover −1. Prizes are virtual credits with no real value.'),
    ];
  },
};
