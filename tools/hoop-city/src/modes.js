// Ways to play beyond a single game day: season, two players, contests, clutch
// moments, saved days, trophies and photo mode. Mixed into App.
import { rankOf } from './rank.js';
import { COURT } from './courtgames.js';
import * as T from 'three';
import { h, css, seg, row, pick } from './ui.js';
import { teams, roles, PHASE_NAME, abbr, nick, city, logo } from './data.js';
import { Season } from './season.js';
import { TROPHIES, CLUTCH } from './content.js';
import { ThreeContest, DunkContest } from './contests.js';
import { PlayerLive, halfShot } from './roles.js';
import { FanShow, FANS, fanWins } from './fancontest.js';
import { hangTitle, legacy } from './rafters.js';
import { letter } from './shift.js';
import { M } from './venues.js';
import { clamp } from './anim.js';
import { load as read, save as write } from './store.js';

const SAVE = 'k2-hoopcity-resume';
const btn = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
const kv = (a, b) => h('div.kv', {}, h('span', {}, a), h('span', {}, String(b)));

export const modes = {
  // ---- saved game days --------------------------------------------------------
  // A day is saved as each phase begins, so closing the tab loses one shift at most.
  saveDay(phase) {
    const d = this.day;
    if (this.mode !== 'day' || d.event || d.two || d.room) return;
    const { home, away, side, venue } = this.cfg;
    write(SAVE, {
      v: 1,
      phase,
      cfg: { home, away, side, venue },
      season: !!d.season,
      S: this.sim.S,
      bench: this.sim.bench,
      o: this.sim.o,
      day: { ...d, live: false },
    });
  },
  savedDay() {
    const s = read(SAVE, null);
    return s?.v === 1 && roles[s.day?.role] && s.S?.pl?.length === 10 ? s : null;
  },
  // Picks move credits straight away, so keep the saved copy in step with them.
  savePicks() {
    const s = this.mode === 'day' && this.savedDay();
    if (!s) return;
    s.day.picks = this.day.picks;
    write(SAVE, s);
  },
  clearSave() {
    write(SAVE, null);
  },
  // Returns stakes held by a day that is being thrown away.
  dropSave() {
    const s = this.savedDay();
    if (s && s.day.picks?.length && !s.day.settled) this.setCredits(this.credits() + s.day.picks.reduce((a, p) => a + (p.done ? 0 : p.stake), 0));
    write(SAVE, null);
  },
  async resumeDay() {
    const s = this.savedDay();
    if (!s) return this.ui.toast('That game day is no longer available');
    this.ui.clear();
    await this.fade(async () => {
      this.fixed = s.cfg;
      if (this.key !== this.keyFor()) await this.newMatch();
      else this.newSim();
      Object.assign(this.sim.o, s.o);
      this.sim.S = { ...this.sim.S, ...s.S };
      this.sim.bench = s.bench;
      this.day = { ...s.day };
      this.borrow(s.day.borrow);
      // Saved before the two court roles were split.
      if (this.day.role === 'player' && this.opt.control === 'team') this.day.role = 'team';
      this.mode = 'day';
      this.ui.root.classList.remove('home');
      this.zoom = this.opt.zoom;
    });
    this.enter(s.phase);
  },

  // ---- season -------------------------------------------------------------------
  get season() {
    return (this._season ??= Season.load());
  },
  set season(s) {
    this._season = s;
  },
  minutes() {
    return ((this.opt.format === 'halves' ? 2 : 4) * this.opt.period) / 60;
  },
  seasonMenu() {
    if (this.season) return this.seasonHub();
    let club = this.opt.side ? this.opt.away : this.opt.home;
    let length = 'short';
    this.panel(
      'New season',
      'Ten clubs, one table, top four make the playoffs',
      [
        h(
          'p.brief',
          {},
          'Work any job on each game day, or simulate the ones you want to skip. Your results, standings and player averages are saved on this device.',
        ),
        row(
          'Your club',
          pick(
            teams.map((t, i) => [i, `${t[1]} (${t[3]})`]),
            club,
            v => (club = +v),
          ),
        ),
        row(
          'Length',
          seg(
            [
              ['short', '9 games'],
              ['full', '18 games'],
            ],
            length,
            v => (length = v),
          ),
          'Full seasons use best-of-three playoffs',
        ),
      ],
      [
        btn(
          'Start season',
          async () => {
            this.season = Season.create(club, length, this.minutes());
            this.ui.clear();
            this.seasonHub();
          },
          '.cta',
        ),
      ],
      { cls: 'slim' },
    );
  },
  seasonHub() {
    const s = this.season;
    const d = s.d;
    const f = s.fixture();
    const me = d.club;
    const rec = s.record;
    const table = h(
      'div.tw',
      {},
      h(
        'table.league',
        {},
        h(
          'tr',
          {},
          ['', 'W', 'L', '+/−', 'Run'].map(t => h('th', {}, t)),
        ),
        s.standings().map((r, i) =>
          h(
            'tr' + (r.i === me ? '.on' : '') + (i === 3 ? '.cut' : ''),
            {},
            h('td', {}, `${i + 1}  ${logo(teams[r.i][0])} ${nick(r.i)}`),
            [r.w, r.l, (r.pf - r.pa > 0 ? '+' : '') + (r.pf - r.pa), r.run ? `${r.run > 0 ? 'W' : 'L'}${Math.abs(r.run)}` : '–'].map(x =>
              h('td', {}, String(x)),
            ),
          ),
        ),
      ),
    );
    const side = i =>
      h(
        'span',
        { style: `--c:${css(teams[i][2])}` },
        h('b', {}, `${logo(teams[i][0])} ${nick(i)}`),
        h('small', {}, `${city(i)}, ${d.table[i].w}–${d.table[i].l}`),
      );
    const series = d.series
      ? h(
          'div',
          {},
          h('h3', {}, d.stage === 'done' ? 'Bracket' : s.label().split(',')[0]),
          (d.stage === 'done' ? d.bracket.flat() : d.series).map(x => kv(`${nick(x.pair[0])} vs ${nick(x.pair[1])}`, `${x.w[0]}–${x.w[1]}`)),
        )
      : null;
    const recent = d.results.slice(-5).reverse();
    const next = f
      ? [h('h3', {}, s.label()), h('div.vs', {}, side(f.home), h('i', {}, 'vs'), side(f.away))]
      : [
          h(
            'div.champ',
            {},
            h('i', {}, d.champion === me ? '👑' : logo(teams[d.champion][0])),
            h(
              'div',
              {},
              h('b', {}, d.champion === me ? 'Champions' : `${teams[d.champion][1]} win the title`),
              h('span', {}, d.champion === me ? `${teams[me][1]}, ${rec.w}–${rec.l}` : `You finished ${rec.w}–${rec.l}`),
            ),
          ),
        ];
    const foot = f
      ? [
          btn('Abandon season', () =>
            this.confirm(
              'Abandon this season?',
              'The table and results will be deleted from this device.',
              'Abandon season',
              () => (Season.clear(), (this.season = null), this.home()),
            ),
          ),
          btn('Simulate game', () => this.seasonSim()),
          btn(`Play: ${roles[this.opt.role].name}`, () => this.seasonPlay(this.opt.role), '.cta'),
        ]
      : [btn('New season', () => (Season.clear(), (this.season = null), this.ui.clear(), this.seasonMenu()), '.cta')];
    this.ui.clear();
    this.panel(
      `${nick(me)} season`,
      `${rec.w} wins, ${rec.l} losses, ${['1st', '2nd', '3rd'][s.place() - 1] || s.place() + 'th'} in the table`,
      h(
        'div.hub',
        {},
        h(
          'div',
          {},
          next,
          f
            ? row(
                'Your job',
                h(
                  'button.btn',
                  { type: 'button', onclick: () => this.rolePicker(k => (this.set('role', k), setTimeout(() => this.seasonHub()))) },
                  `${roles[this.opt.role].icon} ${roles[this.opt.role].name}`,
                  h('small', {}, 'Change'),
                ),
              )
            : null,
          series,
          recent.length
            ? [
                h('h3', {}, 'Recent results'),
                recent.map(r =>
                  kv(
                    `${r.home === me ? 'vs' : 'at'} ${city(r.home === me ? r.away : r.home)}`,
                    `${r.win ? 'W' : 'L'} ${r.home === me ? r.hs : r.as}–${r.home === me ? r.as : r.hs}`,
                  ),
                ),
              ]
            : null,
        ),
        h(
          'div',
          {},
          h('h3', {}, 'Standings'),
          table,
          s.leaders().length ? [h('h3', {}, 'Your leaders'), s.leaders().map(l => kv(`${l.name}: ${l.player}`, l.avg))] : null,
        ),
      ),
      foot,
      { cls: 'wide', back: () => this.home() },
    );
  },
  seasonPlay(role) {
    const f = this.season.fixture();
    if (!f) return this.seasonHub();
    const side = f.home === this.season.d.club ? 0 : 1;
    this.fixed = { home: f.home, away: f.away, side, venue: 'home' };
    this.beginDay(role, 'setup', { season: 1 });
  },
  seasonSim() {
    const o = this.opt;
    const r = this.season.simulate({ format: o.format, period: o.period, level: 1 });
    this.audio.horn();
    this.ui.toast(
      `${r.win ? 'Won' : 'Lost'} ${Math.max(r.hs, r.as)}–${Math.min(r.hs, r.as)} ${r.home === this.season.d.club ? 'vs' : 'at'} ${city(r.home === this.season.d.club ? r.away : r.home)}`,
      r.win ? 'good' : 'bad',
    );
    this.seasonTrophies();
    this.seasonHub();
  },
  // Called once when a season game day is settled.
  seasonResult() {
    const S = this.sim.S;
    const H = this.match.homeT;
    const [home, away] = [this.match.clubs[H], this.match.clubs[1 - H]];
    this.season.finish(home, away, S.score[H], S.score[1 - H], this.sim.box(0));
    this.seasonTrophies();
  },
  seasonTrophies() {
    const d = this.season.d;
    if (d.seeds?.includes(d.club)) this.trophy('playoffs');
    if (d.champion === d.club) {
      this.trophy('champ');
      if (!d.hung) {
        d.hung = 1;
        this.season.save();
        hangTitle(d.club);
        if (this.match.arena.team === d.club) this.match.arena.rafters.draw();
      }
      if (this.mode === 'day') this.raiseTrophy();
    }
  },
  // The cup at center court, with the winners around it.
  raiseTrophy() {
    if (this.cup) return;
    const gold = M(0xffc23a, 0.22, 1);
    const g = (this.cup = new T.Group());
    const add = (geo, y, m = gold) => {
      const o = new T.Mesh(geo, m);
      o.position.y = y;
      o.castShadow = true;
      g.add(o);
    };
    add(new T.CylinderGeometry(0.55, 0.6, 0.9, 48), 0.45, M(0x12161d, 0.35, 0.2));
    add(new T.CylinderGeometry(0.2, 0.25, 0.12, 40), 0.96);
    add(
      new T.LatheGeometry(
        [
          [0.05, 0],
          [0.06, 0.12],
          [0.04, 0.24],
          [0.1, 0.34],
          [0.22, 0.5],
          [0.27, 0.72],
          [0.25, 0.74],
          [0.2, 0.52],
        ].map(p => new T.Vector2(...p)),
        48,
      ),
      1.02,
    );
    add(new T.SphereGeometry(0.17, 40, 28), 1.92);
    for (const s of [-1, 1]) {
      const a = new T.Mesh(new T.TorusGeometry(0.13, 0.018, 12, 30), gold);
      a.position.set(s * 0.3, 1.58, 0);
      g.add(a);
    }
    this.match.group.add(g);
  },
  async confirm(title, text, yes, fn) {
    const p = this.panel(
      title,
      '',
      h('p.brief', {}, text),
      [btn('Cancel', () => this.ui.close(p)), btn(yes, () => (this.ui.close(p), fn()), '.cta')],
      { cls: 'slim', back: () => this.ui.close(p) },
    );
  },

  // ---- two players on one device --------------------------------------------------
  twoPlayer() {
    const pads = () => this.input.pads().length;
    const o = { mode: 'versus', dev: pads() ? 'pad' : 'kb' };
    const info = h('div');
    const draw = () => {
      const n = pads();
      const name = i => (this.input.pads()[i]?.phone ? 'Phone' : n > 1 ? `Controller ${i + 1}` : 'Controller');
      const one = n > 1 ? name(0) : 'Keyboard: W A S D, Space, E, Q, F, left Shift';
      const two =
        o.dev === 'pad'
          ? n
            ? n > 1
              ? name(1)
              : name(0)
            : 'Connect a controller, or link a phone below'
          : 'Keyboard: arrow keys, Enter to shoot, / pass, . steal, , skill, right Shift';
      info.replaceChildren(kv('Player 1', one), kv('Player 2', two));
    };
    draw();
    const timer = setInterval(() => (info.isConnected ? draw() : clearInterval(timer)), 700);
    this.panel(
      'Two players',
      'Same screen, same court',
      [
        row(
          'Mode',
          seg(
            [
              ['versus', 'Head to head'],
              ['coop', 'Same team'],
            ],
            o.mode,
            v => (o.mode = v),
          ),
        ),
        row(
          'Player 2 uses',
          seg(
            [
              ['pad', 'Controller or phone'],
              ['kb', 'Keyboard'],
            ],
            o.dev,
            v => ((o.dev = v), draw()),
          ),
        ),
        info,
        h('p', {}, `${nick(this.opt.side ? this.opt.away : this.opt.home)} against ${nick(this.opt.side ? this.opt.home : this.opt.away)}.`),
      ],
      [
        btn('Change clubs', () => this.clubs(() => (this.home(), this.playMenu(), this.twoPlayer()))),
        btn('Link a phone', () => this.phoneLink()),
        btn(
          'Tip off',
          () => {
            if (o.dev === 'pad' && !pads()) return this.ui.toast('No controller found. Press a button on it first.', 'bad');
            this.input.second = o.dev;
            this.beginDay('team', 'live1', { two: o.mode, quick: 1 });
          },
          '.cta',
        ),
      ],
      { cls: 'slim' },
    );
  },

  // ---- contests and clutch moments ---------------------------------------------------
  contests() {
    const best = read('k2-hoopcity-clutch', {});
    const card = (icon, name, text, fn, tag) =>
      h('button.role', { type: 'button', onclick: fn }, h('i', {}, icon), h('b', {}, name), h('em', {}, tag || ''), h('small', {}, text));
    this.panel(
      'Contests',
      'Short challenges on the main floor',
      [
        h('h3', {}, 'All-star night'),
        h(
          'div.roles',
          {},
          card(
            '👌',
            'Three-point contest',
            'Five racks, a final, three of the best shooters around',
            () => this.contestPick('three'),
            this.trophies_().three ? '🏆' : '',
          ),
          card('🚀', 'Dunk contest', 'Five dunks to choose from, five judges', () => this.contestPick('dunk'), this.trophies_().dunk ? '🏆' : ''),
        ),
        h('h3', {}, 'Fan contests'),
        h(
          'div.roles',
          {},
          FANS.map(f => card(f.icon, f.label, f.sub, () => this.startContest('fan', f.k), fanWins()[f.k] ? '✓' : '')),
        ),
        h('h3', {}, 'Clutch moments'),
        h(
          'div.roles',
          {},
          CLUTCH.map(c => card('🧊', c.name, c.text, () => this.startClutch(c), best[c.id] ? '✓' : '')),
        ),
      ],
      null,
      { cls: 'wide' },
    );
  },
  // The practice gym: drills on one side, playground games on the other.
  gymMenu() {
    const card = (icon, name, text, fn) =>
      h('button.role', { type: 'button', onclick: fn }, h('i', {}, icon), h('b', {}, name), h('em'), h('small', {}, text));
    this.panel(
      'Practice gym',
      'No clock, no crowd. The gym is also open during a game day, upstairs',
      [
        h('h3', {}, 'Playground games'),
        h(
          'div.roles',
          {},
          COURT.map(([k, icon, name, text]) => card(icon, name, text, () => this.practice(k))),
        ),
        h('h3', {}, 'Training'),
        h(
          'div.roles',
          {},
          card('🎯', 'Skills drills', 'Shooting rack, passing, defense, free throws', () => this.practice()),
        ),
      ],
      null,
      { cls: 'wide' },
    );
  },
  contestPick(type) {
    const R = this.rosters[this.sel.mine];
    const skill = type === 'three' ? 'threePointer' : 'drivingDunk';
    const list = R.map((p, i) => ({ p, i, v: p.r[skill] }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 6);
    this.panel(
      type === 'three' ? 'Three-point contest' : 'Dunk contest',
      type === 'three'
        ? 'Release in the green. The last ball on each rack is worth two.'
        : 'Take off in the green, then hit the slam in the green. Harder dunks score more.',
      h(
        'div.roles',
        {},
        list.map(({ p, i, v }) =>
          h(
            'button.role',
            { type: 'button', onclick: () => this.startContest(type, i) },
            h('i', {}, '#' + p.number),
            h('b', {}, p.name),
            h('em', {}, String(v)),
            h('small', {}, `${p.pos}, ${type === 'three' ? 'three-point' : 'dunk'} rating`),
          ),
        ),
      ),
      null,
      { back: () => (this.ui.clear(), this.home(), this.contests()) },
    );
  },
  async startEvent(ev, fn) {
    this.borrow(ev.borrow);
    this.ui.clear();
    this.audio.start();
    await this.fade(async () => {
      this.fixed = null;
      this.input.second = null;
      if (this.key !== this.keyFor()) await this.newMatch();
      else this.newSim();
      this.mode = 'event';
      this.phase = 'live2';
      this.day = { fill: 0.97, role: 'player', reports: [], live: false, event: ev };
      this.match.arena.setFill(0.97);
      this.ui.root.classList.remove('home');
      this.zoom = 1;
      this.lookReset();
      fn();
    });
  },
  startContest(type, i) {
    this.startEvent({ type, i }, () => {
      this.phase = 'pre';
      if (type === 'fan') return this.beginShift(i === 'shot' ? new (halfShot())(this, 'half') : new FanShow(this, 'half', i), 'fan');
      this.beginShift(new (type === 'three' ? ThreeContest : DunkContest)(this, i), 'player');
    });
  },
  startClutch(c, borrow) {
    this.startEvent({ type: 'clutch', c, borrow }, () => {
      this.sim.o.period = 300;
      this.sim.scenario(c);
      this.day.live = true;
      this.match.cutTo = 1;
      const s = new PlayerLive(this, 'live2');
      this.beginShift(s, 'player');
      s.title = c.name;
      this.ui.big(c.name, c.text, 2600);
      this.hold = 1.6;
    });
  },
  // End of a contest or clutch moment.
  eventDone(result) {
    const ev = this.day.event;
    if (!ev || ev.over) return;
    ev.over = 1;
    this.day.live = false;
    const again = () => (ev.type === 'clutch' ? this.startClutch(ev.c, ev.borrow) : this.startContest(ev.type, ev.i));
    const leave = () => this.goHome().then(() => this.contests());
    if (ev.type !== 'clutch') {
      const fan = ev.type === 'fan' && FANS.find(f => f.k === ev.i),
        won = result.place === 1;
      if (won && ev.i === 'shot') write('k2-hoopcity-fan', { ...fanWins(), shot: 1 });
      this.panel(
        won ? (fan ? 'Winner' : 'Champion') : 'Contest over',
        fan ? fan.label : ev.type === 'three' ? 'Three-point contest' : 'Dunk contest',
        result.lines.map(([a, b]) => kv(a, b)),
        [btn('All contests', leave), btn('Go again', again, '.cta')],
        { cls: 'slim', x: false, back: leave },
      );
      return;
    }
    const S = this.sim.S;
    const ok = S.score[0] > S.score[1] || (ev.c.tie && S.score[0] === S.score[1]);
    if (ok) {
      const best = read('k2-hoopcity-clutch', {});
      best[ev.c.id] = 1;
      write('k2-hoopcity-clutch', best);
      this.trophy('clutch');
      if (CLUTCH.every(c => best[c.id])) this.trophy('clutchall');
      this.audio.roar(1);
      this.party();
    } else this.audio.aww();
    this.clearShift();
    const nx = CLUTCH[(CLUTCH.findIndex(c => c.id === ev.c.id) + 1) % CLUTCH.length];
    this.panel(
      ok ? 'Ice cold' : S.score[0] === S.score[1] ? 'Still level' : 'Not this time',
      `${ev.c.name}. Goal: ${ev.c.goal.toLowerCase()}`,
      h(
        'div.final',
        {},
        h('div', { style: `--c:${css(this.match.kits[0].court)}` }, abbr(this.match.clubs[0])),
        h('b', {}, `${S.score[0]}–${S.score[1]}`),
        h('div', { style: `--c:${css(this.match.kits[1].court)}` }, abbr(this.match.clubs[1])),
      ),
      [
        btn('All contests', leave),
        ok ? btn('Replay it', again) : null,
        ok ? btn(`Next: ${nx.name}`, () => this.startClutch(nx), '.cta') : btn('Try again', again, '.cta'),
      ],
      { cls: 'slim', x: false, back: leave },
    );
  },

  // ---- trophies and career ------------------------------------------------------------
  trophies_() {
    return (this._tr ??= read('k2-hoopcity-trophies', {}));
  },
  trophy(id) {
    const all = this.trophies_();
    const t = TROPHIES.find(x => x[0] === id);
    if (!t || all[id]) return;
    all[id] = Date.now();
    write('k2-hoopcity-trophies', all);
    const e = h('div.award', {}, h('i', {}, t[1]), h('div', {}, h('small', {}, 'Trophy earned'), h('b', {}, t[2]), h('span', {}, t[3])));
    this.ui.root.append(e);
    this.audio.pad(2);
    setTimeout(() => e.classList.add('out'), 3600);
    setTimeout(() => e.remove(), 4100);
  },
  totals(add) {
    const t = read('k2-hoopcity-totals', { games: 0, wins: 0, pts: 0, best: 0, objectives: 0 });
    if (add) {
      for (const k in add) t[k] = k === 'best' ? Math.max(t[k] || 0, add[k]) : (t[k] || 0) + add[k];
      write('k2-hoopcity-totals', t);
    }
    return t;
  },
  // Who and what hangs from the roof, for any club.
  hallOfFame(t = this.sel.mine) {
    const L = legacy(t),
      years = a => (a.length ? a.join(', ') : 'Still waiting');
    this.panel(
      'Hall of Fame',
      `${teams[t][1]}. These banners hang in the arena at every home game`,
      [
        h(
          'label.kv',
          {},
          h('span', {}, 'Club'),
          h(
            'select',
            { 'aria-label': 'Club', onchange: e => this.hallOfFame(+e.target.value) },
            teams.map((q, i) => h('option', { value: i, selected: i === t }, `${q[1]}`)),
          ),
        ),
        h('h3', {}, 'Retired numbers'),
        h(
          'div.roles',
          {},
          L.hall.map(p =>
            h('div.role', {}, h('i', {}, '#' + p.n), h('b', {}, p.name), h('em', {}, p.pos), h('small', {}, `${p.from}–${p.to}. ${p.why}`)),
          ),
        ),
        h('h3', {}, 'Banners'),
        kv('World champions', years(L.titles)),
        kv('Conference champions', years(L.conf)),
        L.mine.length ? kv('Won by you', years(L.mine)) : h('p', {}, 'Win the season with this club and your own banner goes up.'),
      ],
      [btn('Done', () => this.ui.close(), '.cta')],
      { cls: 'wide' },
    );
  },
  trophyRoom() {
    const all = this.trophies_();
    const t = this.totals();
    const worked = Object.entries(roles).filter(([k]) => this.career[k]);
    this.panel(
      'Career',
      `${Object.keys(all).length} of ${TROPHIES.length} trophies`,
      [
        h(
          'div.nums',
          {},
          [
            [t.games, 'Game days'],
            [t.wins, 'Wins'],
            [t.best, 'Best team score'],
            [t.objectives, 'Objectives met'],
            [this.credits(), 'Credits'],
          ].map(([n, l]) => h('div', {}, h('b', {}, String(n)), h('span', {}, l))),
        ),
        h('h3', {}, 'Trophies'),
        h(
          'div.roles',
          {},
          TROPHIES.map(([id, icon, name, how]) =>
            h('div.role.troph' + (all[id] ? '' : '.locked'), {}, h('i', {}, all[id] ? icon : '🔒'), h('b', {}, name), h('em'), h('small', {}, how)),
          ),
        ),
        h('h3', {}, 'Rank and best grade by job'),
        worked.length
          ? h(
              'div.depts',
              {},
              worked.map(([k, r]) =>
                kv(
                  `${r.icon} ${r.name}, ${this.career[k].shifts} shift${this.career[k].shifts > 1 ? 's' : ''}`,
                  `${rankOf(this.career[k]).name}  ·  ${letter(this.career[k].best)}`,
                ),
              ),
            )
          : h('p', {}, 'Work a shift to get your first grade.'),
      ],
      [btn('Done', () => this.ui.close(), '.cta')],
      { cls: 'wide' },
    );
  },

  // ---- photo mode -----------------------------------------------------------------------
  photoMode() {
    const cam = this.stage.camera;
    const target = this.venue ? new T.Vector3(0, 1.2, 0) : this.match.ball.position.clone().setY(1.2);
    const off = cam.position.clone().sub(target);
    const P = (this.photo = {
      target,
      r: clamp(off.length(), 2, 26),
      yaw: Math.atan2(off.x, off.z),
      pitch: clamp(Math.asin(off.y / off.length()), -0.05, 1.4),
      fov: cam.fov,
    });
    this.lookReset();
    this.ui.clear();
    this.ui.root.classList.add('photo');
    const exit = () => {
      this.photo = null;
      this.ui.root.classList.remove('photo');
      this.lookReset();
      this.zoom = this.opt.zoom;
      this.match.cutTo = 1;
      this.ui.close(p);
      this.pauseMenu();
    };
    const lens = h('input', { type: 'range', min: '18', max: '80', step: '1', 'aria-label': 'Lens', oninput: () => (P.fov = +lens.value) });
    lens.value = P.fov;
    const p = this.ui.open(
      h(
        'div.photo-bar',
        {},
        h('span', {}, this.input.dev === 'pad' ? 'Right stick orbits' : 'Drag to orbit, pinch or scroll to zoom'),
        h('label', {}, 'Lens', lens),
        btn('Done', exit),
        btn('Save photo', () => this.savePhoto(), '.cta'),
      ),
      { back: exit, dim: false, cls: 'photo-s' },
    );
  },
  photoCamera(dt) {
    const P = this.photo;
    const cam = this.stage.camera;
    const look = this.input.look || [0, 0];
    this.orbit.x -= look[0] * dt * 1.8;
    this.orbit.y += look[1] * dt * 1.2;
    const yaw = P.yaw + this.orbit.x;
    const pitch = clamp(P.pitch + this.orbit.y, -0.06, 1.45);
    const r = P.r * this.zoom;
    cam.position.set(
      P.target.x + Math.sin(yaw) * Math.cos(pitch) * r,
      Math.max(0.15, P.target.y + Math.sin(pitch) * r),
      P.target.z + Math.cos(yaw) * Math.cos(pitch) * r,
    );
    cam.lookAt(P.target);
    cam.fov = P.fov;
    cam.updateProjectionMatrix();
  },
  savePhoto() {
    this.stage.render(this.venue ? null : this.match.arena, 0);
    this.stage.r.domElement.toBlob(async blob => {
      if (!blob) return this.ui.toast('Could not save the photo', 'bad');
      const file = new File([blob], 'hoop-city.png', { type: 'image/png' });
      this.audio.click();
      if (this.input.dev === 'touch' && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
      const a = h('a', { href: URL.createObjectURL(blob), download: 'hoop-city.png' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      this.ui.toast('Photo saved', 'good');
    });
  },
  fullscreen() {
    const d = document;
    if (d.fullscreenElement) d.exitFullscreen();
    else
      d.documentElement
        .requestFullscreen?.()
        .then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
        .catch(() => this.ui.toast('Full screen is not available here'));
  },
  resumeLabel(s) {
    return `${roles[s.day.role].icon} ${PHASE_NAME[s.phase]}, ${abbr(s.cfg.away)} at ${abbr(s.cfg.home)}`;
  },
};
