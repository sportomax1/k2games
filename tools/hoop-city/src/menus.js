// Menus: home, roles, matchup, settings, controls, help and pause.
import { rankOf } from './rank.js';
import { daily, dailyJob } from './quick.js';
import { objectives } from './content.js';
import { recordText, turnout, crowdWord } from './records.js';
import { h, css, seg, row, toggle, range, pick } from './ui.js';
import { teams, roles, hoops, PHASES, PHASE_NAME, nick, logo } from './data.js';
import { letter } from './shift.js';
import qrcode from '../../../vendor/qrcode-2.0.4.mjs';
import { canBuzz } from './haptics.js';
import { SLOT_NAMES, PRESETS, PADMAPS, keyName, SLOTS } from './input.js';
import { CAMS } from './match.js';
import { save } from './store.js';
import { Gym } from './venues.js';
import { castOf } from './cast.js';

const LEVELS = [
  [0, 'Rookie'],
  [1, 'Pro'],
  [2, 'Legend'],
];
const SHIFTS = [
  [40, '40s'],
  [60, '60s'],
  [90, '90s'],
  [150, '150s'],
];
// Who else is on shift with you.
const CREW = {
  player: 'Stay in your lane: call for the ball, take your matchup, fill the box score.',
  team: 'You make every pass, stop and shot. Graded on the result and on how well you share.',
  concessions: 'In the kitchen, a coworker takes orders alongside you.',
  vendor: 'A second vendor works the other side.',
  bartender: 'Another bartender takes orders at the far end.',
  custodian: 'Rosa and Sam clean the other side.',
  scout: 'A rival scout is after the same names.',
  logistics: 'Two more movers run crates while you do.',
  gm: 'Every department has its own people. Listen to them.',
  store: 'A clerk restocks, and covers the register when you step away.',
  marketing: 'An assistant takes the jobs you are not heading for.',
  couch: 'Your friends are on the couch. They want snacks.',
  parking: 'A second marshal covers the lanes you are not in.',
  tickets: 'Another usher takes the next group round.',
  security: 'At the gate and courtside, your partner takes whatever you are not heading for.',
  operations: 'You have a colleague at the desks and a floor crew.',
  cheer: 'Four squad members follow you, eight at halftime.',
  band: 'Seven bandmates follow your lead.',
  assistant: 'A second assistant shares the bench with you.',
  clock: 'Your deputy covers clock and score when you step away.',
  maintenance: 'Radio your partner to take a second call.',
  cfo: 'Each department head is at their desk.',
  intern: 'Everyone you help keeps working around you.',
  stats: 'A second statistician picks up what you miss.',
  hype: 'Two crewmates throw shirts at each end.',
  singer: 'A color guard before the game, dancers at halftime.',
  photographer: 'A second shooter covers the far baseline.',
  usher: 'Down in the bowl, another usher walks groups round with you.',
};
const GROUPS = { game: 'Gameplay', show: 'Game day', picture: 'Picture and camera', screen: 'On screen', sound: 'Sound and feel' };

const mins = v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;

const LEAGUE = (v, fn) =>
  row(
    'Players',
    seg(
      [
        ['coed', 'Coed'],
        ['men', 'Men'],
        ['women', 'Women'],
      ],
      v,
      fn,
    ),
    'Change any one player in the studio',
  );
const YOU = (v, fn) =>
  row(
    'You',
    seg(
      [
        ['any', 'Either'],
        ['f', 'Woman'],
        ['m', 'Man'],
      ],
      v,
      fn,
    ),
  );
// Named for where it takes you.
const SKIP = {
  pre: 'Skip to tip-off',
  live1: 'Skip to halftime',
  half: 'Skip to the second half',
  live2: 'Skip to the final',
  post: 'Skip to the report',
};
export const menusMixin = {
  // Run the whole team, switching as you go, or live one player's game.
  // Which of the starting five you are.
  slotRow(o, after) {
    const box = h('div.ctl.five');
    const draw = () =>
      box.replaceChildren(
        ...this.rosters[this.sel.mine]
          .slice(0, 5)
          .map((p, i) =>
            h(
              'button' + (i === o.slot ? '.on' : ''),
              { type: 'button', 'aria-pressed': i === o.slot, onclick: () => (this.set('slot', i), draw(), after?.()) },
              h('i', {}, '#' + p.number),
              h('b', {}, p.name.split(' ').pop()),
              h('small', {}, p.pos),
            ),
          ),
      );
    draw();
    return box;
  },
  controlRow(o, after) {
    const box = h('div.ctl');
    const draw = () =>
      box.replaceChildren(
        row(
          'You control',
          seg(
            [
              ['team', 'Whole team'],
              ['one', 'One player'],
            ],
            o.control,
            v => (this.set('control', v), draw(), after?.()),
          ),
          o.control === 'one' ? 'Locked to one player. Call for the ball when you are open' : 'Switches to whoever has the ball or the best matchup',
        ),
        ...(o.control === 'one'
          ? [
              row(
                'Your player',
                seg(
                  this.rosters[this.sel.mine].slice(0, 5).map((p, i) => [i, p.name.split(' ').pop()]),
                  o.slot,
                  v => (this.set('slot', v), draw(), after?.()),
                ),
              ),
            ]
          : []),
      );
    draw();
    return box;
  },
  panel(title, sub, body, foot, { cls = '', back, x = true } = {}) {
    let p;
    const close = () => (back ? back(p) : this.ui.close(p));
    p = this.ui.open(
      h(
        'section.panel' + (cls ? '.' + cls : ''),
        { 'aria-label': title },
        h(
          'header',
          {},
          h('div', { style: 'flex:1' }, h('h2', {}, title), sub ? h('p', {}, sub) : null),
          x ? h('button.x', { type: 'button', 'aria-label': 'Close', onclick: close }, '×') : null,
        ),
        h('div.body', {}, body),
        foot ? h('footer', {}, foot) : null,
      ),
      { back: close },
    );
    return p;
  },
  async goHome() {
    this.giveBack();
    this.ui.clear();
    await this.fade(() => {
      this.day = { fill: 0.92 };
      this.fixed = null;
      this.input.second = null;
      if (this.cup) {
        this.cup.removeFromParent();
        this.cup = null;
      }
      this.newSim();
      this.home();
    });
  },
  // ---- start-up, main menu and its branches ------------------------------------------------
  // First screen of the session: any key, button or tap moves on.
  title() {
    this.toHome();
    let off;
    const go = () => {
      if (off) return;
      off = 1;
      removeEventListener('keydown', key);
      clearInterval(poll);
      // Already playing: the title is long gone, so this press belongs to the game.
      if (this.mode !== 'home') return;
      this.audio.start();
      this.home();
    };
    const key = e => {
      if (this.mode !== 'home') return go();
      if (e.code === 'Tab' || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      go();
    };
    addEventListener('keydown', key);
    const poll = setInterval(() => this.input.pads().some(g => g.buttons.some(b => b.pressed)) && go(), 90);
    this.ui.open(
      h(
        'button.title',
        { type: 'button', autofocus: true, 'aria-label': 'Hoop City. Start', onclick: go },
        h('h1', {}, h('span', {}, 'Hoop'), ' ', h('span', {}, 'City')),
        h('p', {}, 'Every job on game day'),
        h('em', {}, matchMedia('(pointer: coarse)').matches ? 'Tap to start' : 'Press any button to start'),
      ),
      { dim: false, cls: 'title-s' },
    );
  },
  toHome() {
    this.mode = 'home';
    this.phase = null;
    this.zoom = 1;
    this.fixed = null;
    this.ui.clear();
    this.ui.root.classList.add('home');
  },
  // One level of the menu: big choices on the left, the arena behind them.
  // items: [label, note, onclick, { cta, tag }]
  hub(title, items, { sub, back, top, foot } = {}) {
    const note = h('p.hub-n', { 'aria-live': 'polite' });
    const L = items.filter(Boolean);
    const close = back || (() => this.ui.close());
    this.ui.open(
      h(
        'nav.hub' + (top ? '.top' : ''),
        { 'aria-label': title },
        top
          ? h('h1', {}, 'Hoop City')
          : h('header', {}, h('button.hub-b', { type: 'button', onclick: close }, '‹ Back'), h('h2', {}, title), sub ? h('p', {}, sub) : null),
        h(
          'div.hub-l',
          {},
          L.map(([label, text, fn, o = {}], i) =>
            h(
              'button' + (o.cta ? '.cta' : ''),
              {
                type: 'button',
                autofocus: i === 0,
                onclick: fn,
                onfocus: () => (note.textContent = text || ''),
                onpointerenter: () => (note.textContent = text || ''),
              },
              h('b', {}, label),
              o.tag ? h('small', {}, o.tag) : null,
            ),
          ),
        ),
        foot
          ? h(
              'div.hub-f',
              {},
              foot.map(([label, text, fn]) =>
                h(
                  'button',
                  { type: 'button', onclick: fn, onfocus: () => (note.textContent = text), onpointerenter: () => (note.textContent = text) },
                  label,
                ),
              ),
            )
          : null,
        note,
      ),
      { dim: false, cls: 'home-s', back: top ? null : close },
    );
    note.textContent = L[0][1] || '';
  },
  home() {
    this.toHome();
    const t = daily(),
      job = roles[dailyJob()],
      saved = this.savedDay(),
      d = this.season?.d;
    this.hub(
      'Main menu',
      [
        saved && ['Continue', `Pick up where you left off: ${this.resumeLabel(saved)}`, () => this.resumeDay(), { cta: 1 }],
        ['Jump in', 'Tell us what you are in the mood for and be playing in one tap', () => this.moods(), { cta: !saved }],
        [
          'Today’s challenge',
          `Everyone gets the same job today: ${job.name.toLowerCase()}. One minute, best try counts${t.run ? `. ${t.run} ${t.run > 1 ? 'days' : 'day'} running` : ''}`,
          () => this.today(),
          { tag: t.best == null ? `${job.icon} New` : `${job.icon} ${letter(t.best)}` },
        ],
        [
          'Game day',
          `Pick one of ${Object.keys(roles).length} jobs and work it from doors open to the final buzzer`,
          () => this.setup('day'),
          { tag: roles[this.opt.role]?.name },
        ],
        ['Play ball', 'Just basketball: a quick game, two players, contests or the gym', () => this.playMenu()],
        [
          'Season',
          'Ten clubs, one table, playoffs. Work any job on each game day',
          () => this.seasonMenu(),
          { tag: d ? `${nick(d.club)}, ${d.table[d.club].w}–${d.table[d.club].l}` : null },
        ],
        ['My club', 'Edit teams and players, see your trophies, ranks and totals', () => this.clubMenu()],
      ],
      {
        top: 1,
        // Things you set up once rather than play, kept out of the way of the modes.
        foot: [
          ['Settings', 'Gameplay, picture, sound and controls', () => this.settings()],
          ['Phone controller', 'Scan a code and play with a phone, or hand one to a friend', () => this.phoneLink()],
          ['How to play', 'The basics, with the buttons you are using now', () => this.help()],
        ],
      },
    );
  },
  playMenu() {
    this.hub(
      'Play ball',
      [
        ['Quick game', 'Straight to tip-off, as one player or the whole team', () => this.setup('quick')],
        ['Two players', 'Share the screen: against each other or on the same team', () => this.twoPlayer()],
        ['Contests', 'Three-point contest, dunk contest and clutch moments', () => this.contests()],
        ['Practice gym', 'Drills, or PIG, HORSE, 21, Around the World and Knockout', () => this.gymMenu()],
      ],
      { sub: 'No jobs, just hoops' },
    );
  },
  clubMenu() {
    this.hub(
      'My club',
      [
        ['Edit teams', 'Names, colors, faces, hair and shoes, with a live preview', () => this.studio()],
        ['Hall of Fame', 'Retired numbers and championship banners of every club', () => this.hallOfFame()],
        ['Career', 'Trophies, your rank in every job, best grades and totals', () => this.trophyRoom()],
      ],
      { sub: `${this.credits()} credits` },
    );
  },
  // Everything a game needs before it starts, in one place: role, matchup, options.
  // The start button is always there, so a second visit is two presses.
  setup(kind, step) {
    this.picker({ kind, step: step || (kind === 'day' ? 'role' : 'matchup') });
  },
  rolePicker(pick) {
    this.picker({ pick, step: 'role' });
  },

  // ---- role selector ----------------------------------------------------------------------------
  // Jobs on one side, the person in the middle, what they do on the other side.
  // With pick(k) it only chooses a role; otherwise it sets up and starts a game.
  picker({ pick, kind, step }) {
    const day = kind === 'day',
      o = this.opt;
    if (kind === 'quick') o.role = roles[o.role] ? o.role : 'player';
    let k = roles[this.opt.role] ? this.opt.role : 'player',
      f = 'all';
    const list = h('div.pick-l'),
      filter = seg(
        [
          ['all', 'All'],
          ['pre', 'Before'],
          ['live', 'During'],
          ['half', 'Halftime'],
          ['post', 'After'],
        ],
        f,
        q => ((f = q), draw()),
        'Filter by when the job works',
      ),
      info = h('div.pick-i'),
      B = {};
    const works = r => f === 'all' || (f === 'live' ? r.phases.live1 : r.phases[f]);
    const cast = () => {
      this.hero?.who?.dispose();
      const who = castOf(this, kind === 'quick' ? (o.control === 'one' ? 'player' : 'team') : k);
      who.a.at(0, 0, 0.1);
      this.hero.v.group.add(who.a.root);
      if (who.prop) this.hero.v.group.add(who.prop);
      this.hero.who = this.preview = who;
    };
    // Tonight's missions for the two court roles. A player's depend on the position.
    let miss = null;
    const choose1 = () =>
      miss?.replaceChildren(...objectives(k, 'live1', this.rosters[this.sel.mine][o.slot]?.pos, o.period / 120).map(g => h('li', {}, g.t)));
    const choose = q => {
      if (q !== k) miss = null;
      if (q === k && info.firstChild) return;
      B[k]?.classList.remove('on');
      k = q;
      B[k]?.classList.add('on');
      const r = roles[k],
        c = this.career[k];
      info.replaceChildren(
        h('div.pick-h', {}, h('small', {}, r.group), h('h2', {}, r.name), h('p', {}, r.place)),
        YOU(o.you, v => (this.set('you', v), cast())),
        k === 'player' ? this.slotRow(o, () => (choose1(), cast())) : '',
        h('p.brief', {}, r.goal, CREW[k] ? h('span', {}, ' ' + CREW[k]) : null),
        h(
          'div.pick-s',
          {},
          h('span', {}, 'Rank ', h('b', {}, rankOf(c).name)),
          h('span', {}, 'Best grade ', h('b', {}, c ? letter(c.best) : 'None yet')),
          h('span', {}, 'Award ', h('b', {}, r.award)),
        ),
        hoops(k) ? (miss = h('ul.goals')) : '',
        h('h3', {}, pick ? 'Your shifts' : 'Shifts: pick one to jump straight in'),
        this.timeline(k, null, pick || k === 'practice' ? null : p => this.beginDay(k, p)),
      );
      choose1();
      if (!pick) {
        o.role = k;
        save('k2-hoopcity-prefs', o);
      }
      cta.textContent = pick ? `Work as ${r.name}` : 'Start game day';
      clearTimeout(this._cast);
      this._cast = setTimeout(() => this.hero?.p && this.ui.stack.includes(this.hero.p) && cast(), this.hero.who ? 110 : 0);
    };
    const cta = h('button.btn.cta', {
      type: 'button',
      onclick: () => {
        if (pick) return (pick(k), close());
        if (!day) return this.beginDay(o.control === 'one' ? 'player' : 'team', 'live1', { quick: 1 });
        k === 'practice' ? this.practice() : this.beginDay(k, 'pre');
      },
    });
    // A new matchup needs its clubs and arena built before anyone wears the kit.
    let busy = false;
    const fresh = async then => {
      if (busy) return;
      busy = true;
      if (!pick && this.key !== this.keyFor()) await this.fade(() => this.newMatch());
      then();
    };
    const close = () => {
      const p = this.hero?.p;
      if (pick) {
        this.ui.close(p);
        return this.heroOff();
      }
      fresh(() => {
        this.heroOff();
        this.home();
        if (!day) this.playMenu();
      });
    };
    const go = q => {
      if (q === step) return;
      fresh(() => {
        this.heroOff();
        this.home();
        if (!day) this.playMenu();
        this.picker({ kind, step: q });
      });
    };
    const club = (i, w) =>
      h(
        'div.kv',
        { style: `--c:${css(teams[i][2])}` },
        h('span', {}, `${w}${i === this.sel.mine ? ', your club' : ''}`),
        h('b', {}, `${logo(teams[i][0])} ${nick(i)}`),
      );
    // What is set so far, beside the matchup and the options.
    const summary = () => {
      const R = roles[k];
      info.replaceChildren(
        h('div.pick-h', {}, h('small', {}, day ? 'Your game day' : 'Quick game'), h('h2', {}, `${nick(o.home)} vs ${nick(o.away)}`)),
        h(
          'div.sum',
          {},
          day ? h('div.kv', {}, h('span', {}, 'Role'), h('b', {}, `${R.icon} ${R.name}`)) : null,
          club(o.home, 'Home'),
          club(o.away, 'Away'),
          h('div.kv', {}, h('span', {}, 'Expected crowd'), h('b', {}, crowdWord(turnout(this, o.home, o.away)))),
          h('div.kv', {}, h('span', {}, 'Period'), h('b', {}, mins(o.period))),
          h('div.kv', {}, h('span', {}, 'Difficulty'), h('b', {}, LEVELS.find(l => l[0] === o.level)[1])),
        ),
      );
      cta.textContent = day ? 'Start game day' : 'Tip off';
    };
    const set = q => v => (this.set(q, v), summary());
    const forms = {
      matchup: () => this.matchForm(o, () => (save('k2-hoopcity-prefs', o), summary())),
      options: () => [
        row('Period length', range(30, 1200, 30, o.period, set('period'), mins)),
        row('Difficulty', seg(LEVELS, o.level, set('level'))),
        !day ? this.controlRow(o, () => (summary(), cast())) : k === 'player' ? this.slotRow(o, () => (summary(), cast())) : null,
        day ? row('Job shift length', seg(SHIFTS, o.shift, set('shift')), 'For jobs that run on their own clock') : null,
        LEAGUE(o.league, set('league')),
        YOU(o.you, set('you')),
        row(
          'Player intros',
          seg(
            [
              ['off', 'Off'],
              ['short', 'Short'],
              ['spotlight', 'Full show'],
            ],
            o.intro,
            set('intro'),
          ),
        ),
        h('p.brief', {}, 'More rules, picture and sound choices are under Settings.'),
      ],
    };
    const draw = () => {
      const G = {};
      for (const [q, r] of Object.entries(roles)) if (works(r)) (G[r.group] ??= []).push(q);
      if (step !== 'role') return list.replaceChildren(...forms[step]().filter(Boolean));
      const did = Object.keys(roles).filter(q => this.career[q]?.shifts).length;
      list.replaceChildren(
        filter,
        did ? h('p.did', {}, `${did} of ${Object.keys(roles).length} jobs tried`) : '',
        ...Object.entries(G).flatMap(([g, L]) => [
          h('h3', {}, g),
          h(
            'div.tiles',
            {},
            L.map(q => {
              const r = roles[q],
                c = this.career[q];
              return (B[q] = h(
                'button' + (q === k ? '.on' : ''),
                { type: 'button', onclick: () => choose(q), onfocus: () => choose(q), 'aria-label': r.name },
                h('i', {}, r.icon),
                h('b', {}, r.name),
                c ? h('em', {}, letter(c.best)) : null,
                h(
                  'u',
                  {},
                  PHASES.map(p => h('s' + (r.phases[p] ? '.has' : ''))),
                ),
              ));
            }),
          ),
        ]),
      );
    };
    this.heroOff();
    const v = new Gym(this.sel.mine, this.match.kits[0].court, 0xf4f4f4, 'med');
    v.ball.visible = false;
    this.showVenue(v);
    this.hero = { v };
    draw();
    this.hero.p = this.ui.open(
      h(
        'section.pick' + (step === 'role' ? '' : '.form'),
        { 'aria-label': pick ? 'Choose a role' : 'Game setup' },
        h(
          'header',
          {},
          h('button.hub-b', { type: 'button', onclick: close }, '‹ Back'),
          h('h2', {}, pick ? 'Choose a role' : day ? 'Game day' : 'Quick game'),
          pick ? null : seg([day && ['role', 'Role'], ['matchup', 'Matchup'], ['options', 'Options']].filter(Boolean), step, go, 'Game setup steps'),
        ),
        list,
        h('div.pick-r', {}, info, h('footer', {}, cta)),
      ),
      { dim: false, cls: 'pick-s0', back: close },
    );
    if (step !== 'role') {
      summary();
      this._cast = setTimeout(() => this.hero?.p && this.ui.stack.includes(this.hero.p) && cast(), 0);
      return;
    }
    choose(k);
    requestAnimationFrame(() => requestAnimationFrame(() => (B[k]?.focus({ preventScroll: true }), B[k]?.scrollIntoView({ block: 'nearest' }))));
  },
  heroOff() {
    const H = this.hero;
    if (!H) return;
    this.hero = this.preview = null;
    clearTimeout(this._cast);
    H.who?.dispose();
    if (this.venue === H.v) this.showVenue(null);
  },
  // Just the clubs and arena, for modes that have their own setup screen.
  clubs(done) {
    const o = { home: this.opt.home, away: this.opt.away, side: this.opt.side, venue: this.opt.venue };
    const p = this.panel(
      'Clubs and arena',
      '',
      this.matchForm(o, () => {}),
      [
        h(
          'button.btn.cta',
          {
            type: 'button',
            onclick: async () => {
              Object.assign(this.opt, o);
              save('k2-hoopcity-prefs', this.opt);
              this.ui.close(p);
              await this.fade(() => this.newMatch());
              done?.();
            },
          },
          'Use these clubs',
        ),
      ],
    );
  },
  // Both clubs, your side and the arena. o is changed in place; on() runs after each change.
  matchForm(o, on) {
    let which = 'home';
    const pair = h('div.pair'),
      grid = h('div.teams');
    const draw = () => {
      pair.replaceChildren(
        ...['home', 'away'].map(w =>
          h(
            'button' + (w === which ? '.on' : ''),
            {
              type: 'button',
              style: `--c:${css(teams[o[w]][2])}`,
              onclick: () => {
                which = w;
                draw();
              },
            },
            h('small', {}, w === 'home' ? 'Home' : 'Away'),
            h('b', {}, teams[o[w]][1]),
            h('small', {}, `${recordText(this, o[w])}  ·  Rating ${teams[o[w]][3]}`),
          ),
        ),
      );
      grid.replaceChildren(
        ...teams.map((t, i) =>
          h(
            'button.team' + (o[which] === i ? '.on' : ''),
            {
              type: 'button',
              style: `--c:${css(t[2])}`,
              onclick: () => {
                const oth = which === 'home' ? 'away' : 'home';
                if (o[oth] === i) o[oth] = o[which];
                o[which] = i;
                const y = grid.parentElement.scrollTop;
                draw();
                on();
                grid.parentElement.scrollTop = y;
                grid.children[i].focus({ preventScroll: true });
              },
            },
            h('i', {}, logo(t[0])),
            h('b', {}, t[1]),
            h('span', {}, String(t[3])),
          ),
        ),
      );
    };
    draw();
    return [
      pair,
      row(
        'You control',
        seg(
          [
            [0, 'Home'],
            [1, 'Away'],
          ],
          o.side ? 1 : 0,
          v => ((o.side = v), on()),
        ),
      ),
      row(
        'Arena',
        pick(
          [
            ['home', 'Home club'],
            ['away', 'Away club'],
            ['neutral', 'Neutral floor'],
            ['random', 'Surprise me'],
            ...teams.map((t, i) => [i, `${t[1]} arena`]),
          ],
          o.venue,
          v => ((o.venue = v), on()),
        ),
      ),
      h(
        'h3.with',
        {},
        'Clubs',
        h(
          'button.btn',
          {
            type: 'button',
            onclick: () => {
              o.home = Math.floor(Math.random() * 50);
              do o.away = Math.floor(Math.random() * 50);
              while (o.away === o.home);
              draw();
              on();
            },
          },
          'Random',
        ),
      ),
      grid,
    ];
  },
  settings() {
    const go = k => () => this.settingsGroup(k);
    const L = [
      ['Gameplay', 'Difficulty, game length, rules and shooting help', go('game')],
      ['Game day', 'Shift length, arrival, intros, replays and the crowd', go('show')],
      ['Picture and camera', 'Graphics quality, camera, zoom', go('picture')],
      ['On screen', 'Text size, less motion, name tags and tips', go('screen')],
      ['Sound and feel', 'Volume, announcer and vibration', go('sound')],
      ['Controls', 'Keys, controller layout, mouse and touch buttons', () => this.controlsPanel()],
      ['Phone controller', 'Use a phone or tablet as a controller', () => this.phoneLink()],
    ];
    if (this.mode === 'home') return this.hub('Settings', L, { sub: 'Saved on this device' });
    this.panel(
      'Settings',
      'Saved on this device',
      h(
        'div.menu.one',
        {},
        L.map(([a, b, fn]) => h('button.btn', { type: 'button', onclick: fn }, a, h('small', {}, b))),
      ),
      null,
      { cls: 'slim' },
    );
  },
  settingsGroup(key) {
    const o = this.opt,
      S = (k, fn) => v => {
        this.set(k, v);
        fn?.(v);
      },
      tg = (k, l, n) => row(l, toggle(o[k], S(k)), n),
      rebuild = async () => {
        if (this.mode !== 'home') return this.ui.toast('Applies from the next game');
        this.stage.scale = 1;
        this.stage.useReflect = true;
        this.stage.setQuality(this.q);
        await this.newMatch();
      };
    const body = {
      game: () => [
        row('Difficulty', seg(LEVELS, o.level, S('level'))),
        row(
          'Format',
          seg(
            [
              ['quarters', 'Quarters'],
              ['halves', 'Halves'],
            ],
            o.format,
            S('format'),
          ),
          'Next game',
        ),
        row(
          'Period length',
          range(30, 1200, 30, o.period, S('period'), v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`),
          'Next game',
        ),
        row(
          'Opponent defense',
          seg(
            [
              ['vary', 'Vary'],
              ['man', 'Man'],
              ['2-3', '2-3'],
              ['3-2', '3-2'],
              ['1-3-1', '1-3-1'],
            ],
            o.oppDef,
            S('oppDef', v => v !== 'vary' && this.sim && (this.sim.o.oppDefense = v)),
          ),
        ),
        tg('shotClock', 'Shot clock'),
        tg('backcourt', 'Backcourt rule'),
        tg('fouls', 'Fouls'),
        tg('autoSubs', 'Automatic substitutions'),
        h('h3', {}, 'Shooting and control'),
        hoops(this.day?.role) && !this.day.event ? (this.day.role === 'player' ? this.slotRow(o) : null) : this.controlRow(o),
        tg('quick', 'Quick shoot', 'One tap shoots, no timing'),
        tg('manualFT', 'Shoot my own free throws'),
        tg('meter', 'Shot meter'),
        row(
          'Meter position',
          seg(
            [
              ['player', 'By the player'],
              ['fixed', 'Fixed'],
            ],
            o.meterPos,
            S('meterPos'),
          ),
        ),
      ],
      show: () => [
        row('Job shift length', seg(SHIFTS, o.shift, S('shift'))),
        tg('arrive', 'Arrival and prep', 'Start each job by getting to work and getting ready'),
        row(
          'Line-up intros',
          seg(
            [
              ['full', 'Full'],
              ['short', 'Short'],
              ['off', 'Off'],
            ],
            o.intro,
            S('intro'),
          ),
        ),
        row(
          'Introduction style',
          seg(
            [
              ['variety', 'Variety'],
              ['spotlight', 'Spotlight'],
              ['broadcast', 'Broadcast'],
              ['quick', 'Quick'],
            ],
            o.introStyle,
            S('introStyle'),
          ),
        ),
        row(
          'Halftime report',
          seg(
            [
              ['report', 'On'],
              ['off', 'Off'],
            ],
            o.halftime,
            S('halftime'),
          ),
          'For court roles',
        ),
        tg('replay', 'Automatic replays'),
        row(
          'Crowd and staff talk',
          seg(
            [
              ['lively', 'Lively'],
              ['normal', 'Normal'],
              ['off', 'Off'],
            ],
            o.thoughts,
            S('thoughts'),
          ),
        ),
        tg('picks', 'Fan predictions', 'Virtual credits, no real value'),
      ],
      picture: () => [
        row(
          'Graphics',
          seg(
            [
              ['auto', 'Auto'],
              ['high', 'High'],
              ['med', 'Balanced'],
              ['low', 'Battery'],
            ],
            o.gfx,
            S('gfx', () => {
              this.opt.stepDown = 0;
              save('k2-hoopcity-prefs', this.opt);
              rebuild();
            }),
          ),
        ),
        row(
          'Camera',
          pick(
            CAMS.map(c => [c, c]),
            o.cam,
            S('cam'),
          ),
        ),
        row(
          'Zoom',
          range(
            0.7,
            1.4,
            0.05,
            o.zoom,
            S('zoom', v => (this.zoom = v)),
            v => v.toFixed(2) + '×',
          ),
        ),
        row(
          'Camera height',
          range(0.6, 1.6, 0.05, o.lift, S('lift'), v => v.toFixed(2) + '×'),
        ),
        tg('shotZoom', 'Zoom in on shots'),
        tg('refs', 'Show referees'),
      ],
      screen: () => [
        row(
          'Text size',
          seg(
            [
              [1, 'Normal'],
              [1.15, 'Large'],
              [1.3, 'Larger'],
            ],
            o.text,
            S('text'),
          ),
        ),
        tg('calm', 'Reduce motion and flashing', 'No camera shake, strobes or sliding panels'),
        row(
          'Name tags',
          seg(
            [
              ['active', 'Key players'],
              ['all', 'All'],
              ['off', 'Off'],
            ],
            o.tags,
            S('tags'),
          ),
        ),
        tg('ring', 'Player ring'),
        row(
          'First-game tips',
          toggle(!o.tips, v => this.set('tips', !v)),
        ),
        tg('messages', 'Play captions'),
        tg('chips', 'Teammate buttons'),
      ],
      sound: () => [
        tg('sound', 'Sound', 'M on a keyboard, or the speaker button at any time'),
        row(
          'Volume',
          range(0, 1, 0.05, o.vol, S('vol'), v => Math.round(v * 100) + '%'),
        ),
        row(
          'Crowd',
          range(0, 1.5, 0.05, o.crowdVol, S('crowdVol'), v => Math.round(v * 100) + '%'),
        ),
        row(
          'Music',
          range(0, 1.5, 0.05, o.musicVol, S('musicVol'), v => Math.round(v * 100) + '%'),
        ),
        tg('voice', 'Announcer voice'),
        row(
          'Vibration',
          seg(
            [
              [false, 'Off'],
              ['light', 'Light'],
              [true, 'Full'],
            ],
            o.haptics,
            S('haptics', v => v && this.input.feel('perfect')),
          ),
          canBuzz || this.input.pads().length ? 'Phones and controllers that support it' : 'For controllers and linked phones',
        ),
      ],
    }[key]();
    this.panel(GROUPS[key], 'Saved on this device', body, [h('button.btn.cta', { type: 'button', onclick: () => this.ui.close() }, 'Done')]);
  },
  // A code to scan: the phone that opens it becomes a controller.
  phoneLink() {
    const L = this.link,
      body = h('div.plink'),
      foot = h('button.btn', { type: 'button', onclick: () => (L.stop(), this.ui.close()) }, 'Disconnect phones');
    let shown;
    const qr = text => {
      const q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      const n = q.getModuleCount(),
        k = 8,
        c = h('canvas.qr', { width: (n + 8) * k, height: (n + 8) * k, role: 'img', 'aria-label': 'Code to scan with a phone camera' }),
        x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#000';
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * k, (i + 4) * k, k, k);
      return c;
    };
    const draw = () => {
      if (shown && !body.isConnected) return (L.onchange = null);
      shown = 1;
      foot.style.display = L.pads.length ? '' : 'none';
      if (L.state === 'error')
        return body.replaceChildren(
          h('p', {}, 'Could not reach the service that introduces the two devices. Check the internet connection.'),
          h('button.btn.cta', { type: 'button', onclick: () => L.start() }, 'Try again'),
        );
      if (L.state !== 'ready') return body.replaceChildren(h('p', { role: 'status' }, 'Getting a code'));
      const link = h('span.plink-u', {}, L.url.split('#')[0].replace(/^https?:\/\//, ''));
      body.replaceChildren(
        qr(L.url),
        h(
          'div',
          {},
          h('ol', {}, h('li', {}, 'Point the phone’s camera at the code.'), h('li', {}, 'Open the link. It connects by itself.')),
          h('p', {}, 'No camera? Open ', link, ' and type'),
          h('strong.code', {}, L.code),
          h(
            'p.plink-s',
            { role: 'status' },
            L.pads.length ? `Connected: ${L.pads.length} ${L.pads.length > 1 ? 'phones' : 'phone'}` : 'Waiting for a phone',
          ),
          h(
            'p',
            {},
            L.local
              ? 'This copy of the game is running from this computer only, so a phone cannot open the link. Play it from its web address instead.'
              : 'Works best with both on the same Wi-Fi. Up to four phones. In Two players, pick Controller or phone for player 2.',
          ),
        ),
      );
    };
    L.onchange = draw;
    draw();
    this.panel('Phone controller', 'Play with a phone or tablet in your hands', body, [
      foot,
      h('button.btn.cta', { type: 'button', onclick: () => this.ui.close() }, 'Done'),
    ]);
    L.start();
  },
  controlsPanel() {
    const I = this.input,
      body = h('div'),
      sv = () => {
        save('k2-hoopcity-keys', I.save());
        I.clear();
      };
    const draw = () =>
      body.replaceChildren(
        row(
          'On-screen controls',
          seg(
            [
              ['auto', 'Automatic'],
              ['kb', 'Keyboard'],
              ['touch', 'Touch'],
            ],
            I.force,
            v => {
              I.force = v;
              if (v !== 'auto') I.dev = v;
              sv();
            },
          ),
          'Automatic follows whatever you used last',
        ),
        row(
          'Look speed',
          range(
            0.4,
            2,
            0.1,
            this.opt.look,
            v => this.set('look', v),
            v => Math.round(v * 100) + '%',
          ),
          'Mouse, dragging, right stick and look keys',
        ),
        row(
          'Invert up and down',
          toggle(this.opt.invert, v => this.set('invert', v)),
        ),
        row(
          'Mouse look',
          toggle(this.wantLock, v => v !== this.wantLock && this.toggleLock()),
          'The mouse turns the view without holding a button. Click for the main action, right-click for the second',
        ),
        h('h3', {}, 'Keyboard'),
        row(
          'Preset',
          seg(
            Object.keys(PRESETS).map(k => [k, k]),
            Object.keys(PRESETS).find(k => JSON.stringify(PRESETS[k]) === JSON.stringify(I.keys)),
            v => {
              I.keys = structuredClone(PRESETS[v]);
              sv();
              draw();
            },
          ),
        ),
        ...['up', 'down', 'left', 'right', ...SLOTS].map(s => {
          const b = h(
            'button.btn',
            {
              type: 'button',
              onclick: () => {
                b.textContent = 'Press a key';
                I.capture = c => {
                  if (c !== 'Escape' || s === 'pause') {
                    for (const k in I.keys) if (k !== s) I.keys[k] = I.keys[k].filter(x => x !== c);
                    I.keys[s] = [c];
                    sv();
                  }
                  const i = [...body.querySelectorAll('.btn')].indexOf(b);
                  draw();
                  body.querySelectorAll('.btn')[i]?.focus();
                };
              },
            },
            I.keys[s].map(keyName).join(' / ') || 'Unset',
          );
          return row(SLOT_NAMES[s], b);
        }),
        h('h3', {}, 'Controller'),
        row(
          'Use controllers',
          toggle(I.padOn, v => ((I.padOn = v), sv())),
        ),
        row(
          'Layout',
          seg(
            Object.keys(PADMAPS).map(k => [k, k]),
            I.padMap,
            v => {
              I.padMap = v;
              sv();
            },
          ),
        ),
        row(
          'Stick dead zone',
          range(
            0.05,
            0.4,
            0.01,
            I.dead,
            v => {
              I.dead = v;
              sv();
            },
            v => Math.round(v * 100) + '%',
          ),
        ),
        h(
          'p',
          {},
          'Left stick moves, right stick looks around, right trigger sprints, left bumper switches, left trigger opens tactics, View changes camera, Menu pauses. D-pad picks numbered options.',
        ),
      );
    draw();
    this.panel('Controls', 'Tap an action, then press the new key', body, [
      h('button.btn.cta', { type: 'button', onclick: () => this.ui.close() }, 'Done'),
    ]);
  },
  help() {
    const I = this.input,
      k = s => (I.dev === 'touch' ? '' : ` (${I.hint(s) || keyName(I.keys[s][0])})`),
      D = (t, p) => h('div', {}, h('b', {}, t), h('p', {}, p));
    this.panel(
      'How to play',
      '',
      [
        h(
          'div.how',
          {},
          D(
            'A full game day',
            'Every role works a timeline: pre-game, first half, halftime, second half, post-game. When you have no shift, skip ahead, watch, or cover another station.',
          ),
          D(`Shoot${k('shoot')}`, 'Hold to rise, release in the green band. Near the rim it becomes a layup or dunk. On defense it blocks.'),
          D(`Pass${k('pass')}`, 'Aim with the stick, or tap a teammate button to throw it straight there. On defense it switches player.'),
          D(`Steal and fake${k('steal')}`, 'Reach on defense, pump fake with the ball.'),
          D(`Skill${k('skill')}`, 'Crossover with the ball, hands-up contest on defense.'),
          D(`Sprint${k('sprint')}`, 'On touch, push the stick past its edge. Sprinting drains energy.'),
          D(
            'Streaks',
            'Two makes in a row heats you up, three sets the ball on fire and widens the green until you miss. Two misses and you go cold, three and you are ice cold until one drops.',
          ),
          D('Free throws and tip-off', 'Same timing as a jump shot: release or tap in the green.'),
          D(
            'Touch',
            'The left half of the screen moves you: put your thumb down anywhere. The right half is your eyes: drag anywhere to turn and tilt. Tap a person, a door or the floor to go there.',
          ),
          D('Everyone else', 'Labeled buttons change with the job. Numbers 1 to 5 or the D-pad pick options, and you can tap objects in the scene.'),
          D(
            'Look around',
            'Right stick on a controller, J L I K, or a drag with the mouse (right button when a job uses the pointer). B locks the mouse so moving it turns your head, click acts and Esc pauses. V, R3 or the eye button looks straight ahead. Pinch or scroll to zoom. Look speed is under Controls.',
          ),
          D(
            'Two players',
            'Head to head or on the same team, with a controller each or both on one keyboard: player 2 uses the arrow keys, Enter, slash, full stop and comma.',
          ),
          D(
            'Phone as a controller',
            'Phone controller in the main or pause menu shows a code. Scan it with a phone and its buttons follow whatever job you are doing.',
          ),
          D(
            `Sound and vibration${k('mute')}`,
            'The speaker button mutes everything at once, any time. Volume, crowd, music and vibration strength are under Sound and feel.',
          ),
          D(
            `Say something${k('say')}`,
            'Type anything and it shows in a bubble over your head. People nearby may answer, and a good chant can catch on. It stays on this device.',
          ),
          D(
            'Arcade',
            'On the lower concourse: six machines, tickets and a prize counter. Credits have no real value. If one is out of order, tell the staff, or work maintenance and fix it.',
          ),
          D('Season', 'Ten clubs, a table and playoffs. Work any job on game day or simulate the game.'),
          D('Contests', 'Three-point racks, a dunk contest, and clutch moments to rescue.'),
          D('Photo mode', 'In the pause menu. Orbit, zoom, change the lens and save a picture.'),
          D('Saved on this device', 'Settings, team studio edits, the season, trophies, best grades, virtual credits, and the game day in progress.'),
        ),
      ],
      [
        h(
          'button.btn',
          {
            type: 'button',
            onclick: () => {
              this.ui.close();
              this.controlsPanel();
            },
          },
          'Change controls',
        ),
        h('button.btn.cta', { type: 'button', onclick: () => this.ui.close() }, 'Got it'),
      ],
    );
  },
  pauseMenu() {
    if (this.pm && this.ui.stack.includes(this.pm)) return;
    const s = this.shift;
    const day = this.mode === 'day';
    const event = this.day.event;
    const live = this.day.live;
    const court = s && ['player', 'team', 'coach'].includes(s.role) && live;
    const item = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
    const head = (t, L) => (L.some(Boolean) ? [h('h3', {}, t), ...L] : null);
    const then = fn => () => {
      this.ui.clear();
      fn();
    };
    const undo = () => {
      const ok = this.sim.undo();
      if (ok) this.match.rec.length = 0;
      this.ui.toast(ok ? 'Possession rewound' : 'Nothing to undo');
    };
    const sub = day
      ? `${PHASE_NAME[this.phase]}, ${this.day.two ? 'two players' : roles[this.day.role].name}`
      : event
        ? s?.title || 'Contest'
        : 'Practice gym';
    this.pm = this.panel(
      'Paused',
      live && day && !this.day.event ? `${sub}. ${this.vibe.line()}` : sub,
      h(
        'div.menu',
        {},
        item('Resume', () => this.ui.close(), '.cta'),
        head('This game', [
          day || event?.type === 'clutch' ? item('Box score', () => this.boxScore()) : null,
          court ? item('Tactics and subs', () => this.tactics()) : null,
          s && live && !this.venue
            ? item(
                'Instant replay',
                then(() => this.replay()),
              )
            : null,
          court && !event && !this.day.two ? item('Undo possession', then(undo)) : null,
          item('Photo mode', () => this.photoMode()),
        ]),
        head(event ? 'This contest' : 'Your shift', [
          event
            ? item(
                'Start again',
                then(() => (event.type === 'clutch' ? this.startClutch(event.c) : this.startContest(event.type, event.i))),
              )
            : null,
          s && day && !this.day.quick
            ? item(
                'Finish and get graded',
                then(() => this.finishShift()),
              )
            : null,
          s && day
            ? item(
                SKIP[this.phase] || 'Skip ahead',
                then(() => this.next()),
              )
            : null,
        ]),
        head('Options', [
          item('Settings', () => this.settings()),
          item('Controls and help', () => this.help()),
          item('Phone controller', () => this.phoneLink()),
          item(this.opt.sound ? 'Sound: on' : 'Sound: off', e => {
            const b = e.currentTarget;
            this.toggleMute();
            b.textContent = this.opt.sound ? 'Sound: on' : 'Sound: off';
          }),
          document.documentElement.requestFullscreen
            ? item(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => this.fullscreen())
            : null,
        ]),
      ),
      [
        day && !this.day.two && !this.day.quick ? h('p', {}, 'Continue later from the start of this phase.') : null,
        item(day && !this.day.two && !this.day.quick ? 'Save and quit' : 'Quit to home', () => this.goHome()),
      ],
      { cls: 'slim' },
    );
  },
};
