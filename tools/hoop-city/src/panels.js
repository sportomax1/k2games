// Larger in-game panels: predictions, box score with shot chart, tactics with
// matchups, and the team studio with a live 3D player preview. Mixed into App.
import { h, css, seg, row, toggle, range, pick } from './ui.js';
import { teams, rosters, abbr, city, custom, look } from './data.js';
import { userLook } from './roles.js';
import { Actor } from './people.js';
import { Gym } from './venues.js';
import { clamp } from './anim.js';

const last = p => p.name.split(' ').pop();
const btn = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
const kv = (a, b, cls = '') => h('div.kv' + cls, {}, h('span', {}, a), h('span', {}, String(b)));
const STATS = [
  ['pts', 'Points'],
  ['reb', 'Rebounds'],
  ['ast', 'Assists'],
  ['stl', 'Steals'],
  ['blk', 'Blocks'],
];
const EVENTS = { basket: 'field goal', rebound: 'rebound', steal: 'steal', block: 'block' };

export const panels = {
  // ---- predictions -----------------------------------------------------------------
  predictions(tab = 'game') {
    if (!this.opt.picks) return this.ui.toast('Predictions are off in Settings');
    const S = this.sim.S;
    const d = this.day;
    d.picks ??= [];
    if (d.settled || S.phase === 'final') return this.ui.toast('Picks are closed');
    const n = this.match.clubs.map(abbr);
    const o = this.sim.o;
    const total = S.score[0] + S.score[1];
    const played = S.q * o.period - S.clock;
    const full = this.sim.periods * o.period;
    const line = Math.max(10, Math.round((total + Math.max(0, full - played) * 0.085) / 5) * 5) + 0.5;
    let stake = 10;
    let who = 0;
    let stat = 'pts';
    let over = null;
    const body = h('div');
    const same = p => q => !q.done && ['type', 'v', 't', 'i', 'kind', 'stat', 'line', 'over'].every(k => q[k] === p[k]);
    const place = p => {
      if (this.credits() < stake) return;
      this.setCredits(this.credits() - stake);
      d.picks.push({ ...p, stake });
      this.savePicks();
      this.audio.cash();
      draw();
    };
    const offer = p =>
      h('button.role', { type: 'button', disabled: this.credits() < stake || d.picks.some(same(p)), onclick: () => place(p) }, h('b', {}, p.label));
    const games = () =>
      [
        { type: 'winner', v: 0, label: `${n[0]} win` },
        { type: 'winner', v: 1, label: `${n[1]} win` },
        { type: 'margin', v: 0, label: `${n[0]} by 6 or more` },
        { type: 'margin', v: 1, label: `${n[1]} by 6 or more` },
        { type: 'total', v: line, label: `Over ${line} points` },
        { type: 'total', v: -line, label: `Under ${line} points` },
        ...(d.first == null ? [0, 1].map(t => ({ type: 'first', v: t, label: `${n[t]} score first` })) : []),
      ].map(offer);
    const props = () => {
      const p = S.pl[who];
      const P = this.sim.info(p);
      const now = this.sim.st(p)[stat];
      const guess = { pts: 0.22, reb: 0.1, ast: 0.06, stl: 0.025, blk: 0.02 }[stat] * total;
      const base =
        Math.max(
          now,
          Math.round(now + (total ? guess * 0.3 : 0) + (full - played) * { pts: 0.012, reb: 0.004, ast: 0.003, stl: 0.001, blk: 0.001 }[stat]),
        ) + 0.5;
      const at = over ?? base;
      const box = h('div.roles');
      const word = STATS.find(s => s[0] === stat)[1].toLowerCase();
      const paint = v =>
        box.replaceChildren(
          ...[true, false].map(up =>
            offer({ type: 'prop', t: p.t, i: p.r, stat, line: v, over: up, label: `${last(P)} ${up ? 'over' : 'under'} ${v} ${word}` }),
          ),
        );
      paint(at);
      return [
        row(
          'Player',
          pick(
            S.pl.map((q, i) => [i, `${this.sim.info(q).name}, ${n[q.t]}`]),
            who,
            v => ((who = +v), (over = null), draw()),
          ),
        ),
        row(
          'Stat',
          seg(STATS, stat, v => ((stat = v), (over = null), draw())),
        ),
        row(
          'Line',
          range(
            now + 0.5,
            now + 30.5,
            1,
            at,
            v => ((over = v), paint(v)),
            v => v.toFixed(1),
          ),
          `Has ${now} now`,
        ),
        box,
      ];
    };
    const next = () => [
      h(
        'div.roles',
        {},
        Object.entries(EVENTS).flatMap(([kind, name]) => [0, 1].map(t => offer({ type: 'event', kind, t, label: `${n[t]} next ${name}` }))),
      ),
      row(
        'Next field goal by',
        pick(
          S.pl.map((q, i) => [i, `${this.sim.info(q).name}, ${n[q.t]}`]),
          who,
          v => ((who = +v), draw()),
        ),
      ),
      h(
        'div.roles',
        {},
        offer({ type: 'event', kind: 'basket', t: S.pl[who].t, i: S.pl[who].r, label: `${last(this.sim.info(S.pl[who]))} scores next` }),
      ),
    ];
    const draw = () => {
      const open = d.picks.filter(p => !p.done);
      body.replaceChildren(
        seg(
          [
            ['game', 'Game'],
            ['props', 'Players'],
            ['next', 'Next play'],
          ],
          tab,
          v => ((tab = v), draw()),
        ),
        row(
          'Stake',
          range(
            5,
            100,
            5,
            stake,
            v => (stake = v),
            v => `${v} cr`,
          ),
        ),
        ...(tab === 'game' ? [h('div.roles', {}, games())] : tab === 'props' ? props() : next()).filter(Boolean),
        h('h3', {}, `Your picks`),
        ...d.picks
          .slice(-8)
          .reverse()
          .map(p => kv(p.label, p.done ? (p.hit ? `+${p.stake * 2}` : 'Missed') : p.stake, p.done ? (p.hit ? '.hit' : '.lost') : '')),
        h('p', {}, `${open.length} open. You have ${this.credits()} virtual credits. A correct pick returns double. No real value.`),
      );
    };
    draw();
    this.panel('Predictions', '', body, [btn('Back to my seat', () => this.ui.close(), '.cta')]);
  },
  // "Next play" picks settle the moment the play happens.
  pickEvent(e) {
    const P = this.day?.picks;
    if (!P?.length || e.p == null || e.p < 0) return;
    const kind = { score: e.kind === 'ft' ? null : 'basket', rebound: 'rebound', steal: 'steal', block: 'block' }[e.k];
    if (!kind) return;
    const p = this.sim.S.pl[e.p];
    for (const x of P) {
      if (x.done || x.type !== 'event' || x.kind !== kind) continue;
      x.done = 1;
      if (x.t === p.t && (x.i == null || x.i === p.r)) {
        x.hit = 1;
        this.setCredits(this.credits() + x.stake * 2);
        this.ui.toast(`${x.label}: +${x.stake * 2}`, 'good');
        this.audio.cash();
      }
      this.savePicks();
    }
  },
  settlePicks() {
    const S = this.sim.S;
    const total = S.score[0] + S.score[1];
    const w = S.score[0] > S.score[1] ? 0 : 1;
    let won = 0;
    for (const p of this.day.picks || []) {
      if (p.done) continue;
      p.done = 1;
      if (p.type === 'event') {
        won += p.stake;
        p.label += ' (returned)';
        p.void = 1;
        continue;
      }
      const n = p.type === 'prop' ? this.sim.bench[p.t][p.i].st[p.stat] : 0;
      const ok = {
        winner: () => w === p.v,
        first: () => this.day.first === p.v,
        margin: () => w === p.v && Math.abs(S.score[0] - S.score[1]) >= 6,
        total: () => (p.v > 0 ? total > p.v : total < -p.v),
        prop: () => (p.over ? n > p.line : n < p.line),
      }[p.type]();
      if (ok) {
        won += p.stake * 2;
        p.hit = 1;
      }
    }
    if ((this.day.picks || []).filter(p => p.hit).length >= 3) this.trophy('picks3');
    if (won) {
      this.setCredits(this.credits() + won);
      this.ui.toast(`Picks paid ${won} credits`, 'good');
    }
  },

  // ---- box score, team stats, shot chart, play by play ---------------------------------
  boxScore(tab = 'box') {
    const H = this.match.homeT;
    const T = [H, 1 - H];
    const S = this.sim.S;
    const name = t => teams[this.match.clubs[t]][1];
    const col = t => css(this.match.kits[t].court);
    const body = h('div');
    let who = -1;
    let team = H;
    const F = ['min', 'pts', 'reb', 'ast', 'stl', 'blk', 'to', 'fg', '3p', 'ft', 'pf', '+/−'];
    const players = t =>
      h(
        'div.tw',
        {},
        h(
          'table',
          {},
          h(
            'tr',
            {},
            h('th', {}, name(t)),
            F.map(f => h('th', {}, f.toUpperCase())),
          ),
          this.sim
            .box(t)
            .filter(b => b.min > 0 || b.on)
            .map(b =>
              h(
                'tr' + (b.on ? '.on' : ''),
                {},
                h('td', {}, `${b.p.number} ${b.p.name}`),
                [
                  Math.round(b.min),
                  b.pts,
                  b.reb,
                  b.ast,
                  b.stl,
                  b.blk,
                  b.to,
                  `${b.fgm}/${b.fga}`,
                  `${b.tpm}/${b.tpa}`,
                  `${b.ftm}/${b.fta}`,
                  b.fouls,
                  (b.pm > 0 ? '+' : '') + b.pm,
                ].map(x => h('td', {}, String(x))),
              ),
            ),
        ),
      );
    const compare = () => {
      const sum = T.map(t =>
        this.sim.box(t).reduce((a, b) => (Object.keys(b).forEach(k => typeof b[k] === 'number' && (a[k] = (a[k] || 0) + b[k])), a), {}),
      );
      const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
      const paint = T.map(t => S.shots.filter(s => s[0] === t && s[4] && s[2] < 5.8 && Math.abs(s[3]) < 2.44).length * 2);
      const rows = [
        ['Field goals', ...sum.map(s => [pct(s.fgm, s.fga), `${s.fgm}/${s.fga}`])],
        ['Three-pointers', ...sum.map(s => [pct(s.tpm, s.tpa), `${s.tpm}/${s.tpa}`])],
        ['Free throws', ...sum.map(s => [pct(s.ftm, s.fta), `${s.ftm}/${s.fta}`])],
        ['Points in the paint', ...paint.map(x => [x, x])],
        ...[
          ['reb', 'Rebounds'],
          ['ast', 'Assists'],
          ['stl', 'Steals'],
          ['blk', 'Blocks'],
          ['to', 'Turnovers'],
          ['fouls', 'Fouls'],
        ].map(([k, l]) => [l, ...sum.map(s => [s[k], s[k]])]),
      ];
      return h(
        'div.versus',
        {},
        h(
          'div.head',
          {},
          T.map(t => h('b', { style: `--c:${col(t)}` }, abbr(this.match.clubs[t]))),
        ),
        rows.map(([l, a, b]) =>
          h(
            'div',
            {},
            h('b', {}, String(a[1])),
            h('span', {}, l),
            h('b', {}, String(b[1])),
            h(
              'u',
              {},
              h('i', { style: `width:${(100 * a[0]) / Math.max(1, a[0] + b[0])}%;background:${col(H)}` }),
              h('i', { style: `width:${(100 * b[0]) / Math.max(1, a[0] + b[0])}%;background:${col(1 - H)}` }),
            ),
          ),
        ),
      );
    };
    const chart = () => {
      const shots = S.shots.filter(s => s[0] === team && (who < 0 || s[1] === who));
      const X = v => (7.62 + v).toFixed(2);
      const Y = u => (u + 1.6).toFixed(2);
      const marks = shots
        .map(([, , u, v, ok]) =>
          ok ? `<circle cx="${X(v)}" cy="${Y(u)}" r=".2" class="in"/>` : `<path d="M${X(v - 0.15)} ${Y(u - 0.15)}l.3 .3m0-.3l-.3 .3" class="out"/>`,
        )
        .join('');
      const court = `<path d="M0 0H15.24V14.33H0ZM5.18 0V5.8H10.06V0M5.18 5.8A1.8 1.8 0 0 0 10.06 5.8M.91 0V4.3A7.24 7.24 0 0 0 14.33 4.3V0M6.7 1.2H8.54"/><circle cx="7.62" cy="1.6" r=".23"/>`;
      const zones = [
        ['At the rim', s => s[2] < 2.4 && Math.abs(s[3]) < 2.4],
        ['Mid-range', s => s[5] === 2 && !(s[2] < 2.4 && Math.abs(s[3]) < 2.4)],
        ['Threes', s => s[5] === 3],
      ].map(([l, f]) => {
        const z = shots.filter(f);
        const m = z.filter(s => s[4]).length;
        return kv(l, z.length ? `${m}/${z.length}, ${Math.round((100 * m) / z.length)}%` : 'None yet');
      });
      const roster = this.match.rosters[team];
      const taken = [...new Set(S.shots.filter(s => s[0] === team).map(s => s[1]))].sort((a, b) => a - b);
      return h(
        'div.chart',
        {},
        h('div.court', {
          style: `--c:${col(team)}`,
          html: `<svg viewBox="-.2 -.2 15.64 14.73" role="img" aria-label="Shot chart, ${shots.length} attempts">${court}${marks}</svg>`,
        }),
        h(
          'div',
          {},
          seg(
            T.map(t => [t, abbr(this.match.clubs[t])]),
            team,
            v => ((team = v), (who = -1), draw()),
          ),
          row(
            'Player',
            pick([[-1, 'Whole team'], ...taken.map(i => [i, roster[i].name])], who, v => ((who = +v), draw())),
          ),
          zones,
          h('p.key', {}, h('i.in'), 'Made', h('i.out', {}, '×'), 'Missed'),
        ),
      );
    };
    const plays = () => {
      const t = c => `${Math.floor(c / 60)}:${String(Math.floor(c % 60)).padStart(2, '0')}`;
      const P = e => (e.r != null && e.t != null ? last(this.match.rosters[e.t][e.r]) : '');
      const say = e => {
        const team_ = e.t != null ? abbr(this.match.clubs[e.t]) : '';
        switch (e.k) {
          case 'score':
            return `${P(e)} ${{ dunk: 'dunks it', layup: 'lays it in', hook: 'hits the hook' }[e.kind] || (e.n === 3 ? 'hits a three' : 'hits the jumper')}${e.a >= 0 ? `, from ${last(this.match.rosters[e.t][e.a])}` : ''}`;
          case 'ft':
            return `${P(e)} ${e.made ? 'makes' : 'misses'} the free throw`;
          case 'steal':
            return `${P(e)} steals it`;
          case 'block':
            return `${P(e)} with the block`;
          case 'rebound':
            return `${P(e)} rebound`;
          case 'foul':
            return `Foul, ${P(e)}`;
          case 'fouledout':
            return `${P(e)} fouls out`;
          case 'violation':
            return `${{ travel: 'Travelling', '3sec': 'Three seconds', shotclock: 'Shot clock', backcourt: 'Backcourt', oob: 'Out of bounds' }[e.type] || 'Violation'}, ${team_}`;
          case 'timeout':
            return `Timeout, ${team_}`;
          case 'sub':
            return `${P(e)} in for ${last(this.match.rosters[e.t][e.out])}`;
          case 'period':
            return 'End of period';
          default:
            return 'Final';
        }
      };
      const log = S.log
        .filter(e => e.k !== 'rebound' && e.k !== 'sub')
        .slice(-60)
        .reverse();
      return log.length
        ? h(
            'div.log',
            {},
            log.map(e =>
              h(
                'div' + (e.k === 'score' ? '.s' : ''),
                { style: e.t != null ? `--c:${col(e.t)}` : '' },
                h('span', {}, `${this.periodName(e.q)} ${t(e.c)}`),
                h('b', {}, say(e)),
                h('span', {}, e.k === 'score' || e.k === 'ft' ? `${e.s[H]}–${e.s[1 - H]}` : ''),
              ),
            ),
          )
        : h('p', {}, 'Nothing has happened yet.');
    };
    const draw = () =>
      body.replaceChildren(
        seg(
          [
            ['box', 'Players'],
            ['team', 'Team stats'],
            ['shots', 'Shot chart'],
            ['log', 'Play by play'],
          ],
          tab,
          v => ((tab = v), draw()),
        ),
        ...(tab === 'box'
          ? [this.lineScore(), h('br'), players(H), h('br'), players(1 - H)]
          : [tab === 'team' ? compare() : tab === 'shots' ? chart() : plays()]),
      );
    draw();
    this.panel('Box score', '', body, [btn('Back', () => this.ui.close(), '.cta')], { cls: 'wide' });
  },
  periodName(q) {
    const n = this.sim.periods;
    return q > n ? `OT${q - n > 1 ? q - n : ''}` : (n === 2 ? 'H' : 'Q') + q;
  },

  // ---- tactics -----------------------------------------------------------------------------
  tactics(tab = 'plan') {
    const sim = this.sim;
    const o = sim.o;
    const S = sim.S;
    const body = h('div');
    let t = tab === 'subs' ? 'subs' : 'plan';
    let slot = null;
    const moved = () => {
      if (this.shift?.moves != null) this.shift.moves++;
    };
    const set = k => v => {
      o[k] = v;
      moved();
    };
    const card = (b, onclick, on, disabled) =>
      h(
        'button.pl' + (on ? '.on' : ''),
        { type: 'button', disabled, onclick },
        h('b', {}, String(b.p.number)),
        h('span', {}, b.p.name, h('small', {}, `  ${b.p.pos}`)),
        h('small', {}, b.out ? 'Fouled out' : `${b.pts} pts ${b.fouls} pf`),
        h('u', {}, h('i' + (b.energy < 0.45 ? '.low' : ''), { style: `width:${b.energy * 100}%` })),
      );
    const plan = () => [
      row(
        'Defence',
        seg(
          [
            ['man', 'Man'],
            ['2-3', '2-3'],
            ['3-2', '3-2'],
            ['1-3-1', '1-3-1'],
          ],
          o.defense,
          set('defense'),
        ),
      ),
      row(
        'Pressure',
        seg(
          [
            ['gap', 'Gap'],
            ['normal', 'Normal'],
            ['tight', 'Tight'],
          ],
          o.pressure,
          set('pressure'),
        ),
      ),
      row(
        'Offence',
        seg(
          [
            ['normal', 'Balanced'],
            ['spread', 'Spread'],
            ['cut', 'Cutting'],
          ],
          o.play,
          set('play'),
        ),
      ),
      row(
        'Tempo',
        seg(
          [
            [0.8, 'Slow'],
            [1, 'Normal'],
            [1.2, 'Push'],
          ],
          o.tempo,
          set('tempo'),
        ),
      ),
      row(
        'Automatic substitutions',
        toggle(this.opt.autoSubs, v => this.set('autoSubs', v)),
      ),
    ];
    const match = () => {
      o.press ??= [null, null, null, null, null];
      const names = { man: 'man to man', '2-3': 'a 2-3 zone', '3-2': 'a 3-2 zone', '1-3-1': 'a 1-3-1' };
      return [
        h('p', {}, `They are playing ${names[o.oppDefense]}. Set how closely to guard each of their players. Works in man-to-man.`),
        ...S.lineup[1].map((r, i) => {
          const p = this.match.rosters[1][r];
          const b = sim.bench[1][r].st;
          return row(
            `#${p.number} ${p.name}`,
            seg(
              [
                [null, 'Team'],
                ['gap', 'Gap'],
                ['normal', 'Normal'],
                ['tight', 'Tight'],
              ],
              o.press[i],
              v => ((o.press[i] = v), moved()),
            ),
            `${p.pos}, three-point ${p.r.threePointer}, ${b.pts} pts, guarded by ${last(this.match.rosters[0][S.lineup[0][i]])}`,
          );
        }),
      ];
    };
    const subs = () => {
      const B = sim.box(0);
      const send = b => {
        if (slot == null) return this.ui.toast('Pick who comes out first');
        const q = sim.sub(0, slot, b.i);
        if (!q) return this.ui.toast('Not available');
        if (this.opt.autoSubs) this.set('autoSubs', false);
        this.ui.toast(q === 'queued' ? `${last(b.p)} checks in at the next whistle` : `${last(b.p)} is in`, 'good');
        moved();
        slot = null;
        draw();
      };
      const waiting = sim.queue.filter(q => q.t === 0);
      return [
        waiting.length
          ? h(
              'div',
              {},
              h('h3', {}, 'At the scorer’s table'),
              waiting.map(q =>
                row(
                  `${last(B[q.r].p)} for ${last(B[S.lineup[0][q.slot]].p)}`,
                  btn('Cancel', () => ((sim.queue = sim.queue.filter(x => x !== q)), draw())),
                ),
              ),
            )
          : null,
        h(
          'div.sub',
          {},
          h(
            'div',
            {},
            h('h3', {}, 'On the floor'),
            S.lineup[0].map((r, i) => card(B[r], () => ((slot = slot === i ? null : i), draw()), slot === i)),
          ),
          h(
            'div',
            {},
            h('h3', {}, slot == null ? 'Bench (pick who comes out first)' : 'Send in'),
            B.filter(b => !b.on).map(b => card(b, () => send(b), false, b.out)),
          ),
        ),
      ].filter(Boolean);
    };
    const draw = () =>
      body.replaceChildren(
        seg(
          [
            ['plan', 'Scheme'],
            ['match', 'Matchups'],
            ['subs', 'Substitutions'],
          ],
          t,
          v => ((t = v), draw()),
        ),
        ...{ plan, match, subs }[t](),
      );
    draw();
    const close = p => {
      this.ui.close(p);
      if (S.phase === 'timeout') sim.resume();
    };
    const call = () => {
      if (!sim.timeout(0)) return this.ui.toast('Timeout only at a stoppage or with the ball');
      this.audio.whistle(2);
      this.ui.toast('Timeout. Legs recover.', 'good');
    };
    this.panel(
      tab === 'huddle' ? 'Timeout' : 'Tactics',
      S.phase === 'timeout' ? 'Players recover while you talk' : '',
      body,
      [S.phase !== 'timeout' ? btn(`Timeout (${S.to[0]} left)`, call) : null, btn('Back to the game', () => close(), '.cta')],
      { back: close },
    );
  },

  // ---- team studio ----------------------------------------------------------------------------
  studio() {
    let t = this.sel.mine;
    let tab = 'club';
    let who = 0;
    const body = h('div');
    const venue = new Gym(t, teams[t][2], 0xf4f4f4, 'med');
    this.showVenue(venue);
    let actor = null;
    const dress = () => {
      actor?.dispose();
      const L = userLook(this, who, t);
      actor = new Actor(L);
      actor.at(0, 0, 0.12);
      actor.play(['hips', 'fold', 'triple'][who % 3]);
      venue.group.add(actor.root);
      this.preview = actor;
    };
    venue.ball.visible = false;
    const own = () => ((custom[t] ??= {})[who] ??= {});
    const edit = (k, v, wait) => {
      own()[k] = v;
      clearTimeout(this._dress);
      this._dress = setTimeout(dress, wait ? 220 : 0);
    };
    const swatches = (list, val, fn) => {
      const e = h('div.sw', { role: 'group' });
      const d = v =>
        e.replaceChildren(
          ...list.map(([k, c, l]) =>
            h('button' + (k === v ? '.on' : ''), {
              type: 'button',
              'aria-label': l,
              title: l,
              style: `background:${c}`,
              onclick: () => (d(k), fn(k)),
            }),
          ),
        );
      d(val);
      return e;
    };
    const club = () => {
      const nm = h('input', {
        type: 'text',
        maxlength: '40',
        'aria-label': 'Club name',
        onchange: () => {
          if (nm.value.trim().split(' ').length < 2) {
            this.ui.toast('Use a city and a nickname');
            nm.value = teams[t][1];
          } else teams[t][1] = nm.value.trim();
        },
      });
      const cl = h('input', {
        type: 'color',
        'aria-label': 'Club colour',
        onchange: () => ((teams[t][2] = parseInt(cl.value.slice(1), 16)), dress()),
      });
      nm.value = teams[t][1];
      cl.value = css(teams[t][2]);
      return [
        row('Name', nm),
        row('Colour', cl),
        h('h3', {}, 'Roster'),
        ...rosters[t].map((p, i) => {
          const e = h('input', {
            type: 'text',
            maxlength: '32',
            'aria-label': `Player ${p.number}`,
            onfocus: () => who !== i && ((who = i), dress()),
            onchange: () => e.value.trim() && ((p.name = e.value.trim()), dress()),
          });
          e.value = p.name;
          return row(`#${p.number} ${p.pos}`, e, p.style ? p.style.toLowerCase() : '');
        }),
      ];
    };
    const player = () => {
      const p = rosters[t][who];
      const L = look(t, who, p.pos);
      const num = h('input', {
        type: 'text',
        inputmode: 'numeric',
        maxlength: '2',
        'aria-label': 'Shirt number',
        onchange: () => {
          const v = parseInt(num.value, 10);
          if (!(v >= 0 && v <= 99) || rosters[t].some((q, i) => i !== who && q.number === v)) {
            this.ui.toast('Pick a free number from 0 to 99');
            num.value = p.number;
          } else {
            p.number = v;
            edit('num', v);
          }
        },
      });
      num.value = p.number;
      const build = (L.morphs.heavy || 0) - (L.morphs.lean || 0);
      return [
        row(
          'Player',
          pick(
            rosters[t].map((q, i) => [i, `#${q.number} ${q.name}`]),
            who,
            v => ((who = +v), draw(), dress()),
          ),
        ),
        row('Number', num),
        row(
          'Height',
          range(
            1.75,
            2.24,
            0.01,
            L.scale * 2.14,
            v => edit('scale', v / 2.14, 1),
            v => `${(+v).toFixed(2)} m`,
          ),
        ),
        row(
          'Build',
          range(
            -0.8,
            1,
            0.1,
            clamp(build, -0.8, 1),
            v => edit('build', v, 1),
            v => (v < -0.25 ? 'Lean' : v > 0.25 ? 'Heavy' : 'Even'),
          ),
        ),
        row(
          'Skin',
          swatches(
            [
              ['ma', '#4a2c1c', 'Deep'],
              ['mb', '#7d4f33', 'Brown'],
              ['ms', '#c99a72', 'Tan'],
              ['mc', '#e3b79a', 'Light'],
            ],
            L.skin,
            v => edit('skin', v),
          ),
        ),
        row(
          'Hair',
          seg(
            [
              ['none', 'Shaved'],
              ['crop', 'Crop'],
              ['short', 'Short'],
              ['afro', 'Afro'],
            ],
            L.hair || 'none',
            v => edit('hair', v),
          ),
        ),
        row(
          'Hair colour',
          swatches(
            [
              [0x17110e, '#17110e', 'Black'],
              [0x2a1a10, '#3a2416', 'Dark brown'],
              [0x5a3a1e, '#6d4726', 'Brown'],
              [0x8a6236, '#a87a45', 'Fair'],
              [0xb8b2a8, '#c9c4bb', 'Silver'],
              [0xa33a1c, '#b2441f', 'Red'],
            ],
            L.hairColor,
            v => edit('hairColor', v),
          ),
        ),
        row(
          'Beard',
          range(
            0,
            1,
            0.1,
            L.beard,
            v => edit('beard', v, 1),
            v => (v < 0.05 ? 'None' : Math.round(v * 100) + '%'),
          ),
        ),
        row(
          'Headband',
          toggle(!!L.headband, v => edit('headband', v ? 1 : null)),
        ),
        row(
          'Arm sleeve',
          seg(
            [
              [0, 'None'],
              [1, 'Left'],
              [-1, 'Right'],
            ],
            L.sleeveSide,
            v => edit('sleeveSide', v),
          ),
        ),
        row(
          'Shoes',
          swatches(
            [
              [0xffffff, '#f4f4f4', 'White'],
              [0x3a3d45, '#3a3d45', 'Black'],
              [teams[t][2], css(teams[t][2]), 'Club colour'],
            ],
            L.shoeBase,
            v => edit('shoeBase', v),
          ),
        ),
        custom[t]?.[who] ? btn('Undo changes to this player', () => (delete custom[t][who], draw(), dress())) : null,
      ].filter(Boolean);
    };
    const draw = () =>
      body.replaceChildren(
        row(
          'Club',
          pick(
            teams.map((q, i) => [i, q[1]]),
            t,
            v => ((t = +v), (who = 0), draw(), dress()),
          ),
        ),
        seg(
          [
            ['club', 'Club and names'],
            ['player', 'Player looks'],
          ],
          tab,
          v => ((tab = v), draw()),
        ),
        ...(tab === 'club' ? club() : player()),
      );
    draw();
    dress();
    const done = async () => {
      clearTimeout(this._dress);
      this.saveStudio();
      this.ui.clear();
      await this.fade(async () => {
        actor.dispose();
        this.preview = null;
        this.showVenue(null);
        await this.newMatch();
      });
      this.home();
    };
    const reset = () =>
      this.confirm('Reset every club?', 'All names, colours and player looks go back to the originals.', 'Reset all clubs', () => {
        try {
          localStorage.removeItem('k2-studio');
        } catch {
          /* nothing stored */
        }
        location.reload();
      });
    this.panel('Team studio', `${city(t)} and 49 others`, body, [btn('Reset all clubs', reset), btn('Save and build', done, '.cta')], {
      back: done,
      cls: 'side',
    });
  },
};
