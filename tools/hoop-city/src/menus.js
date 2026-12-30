// Menus: home, roles, matchup, settings, controls, help and pause.
import { h, css, seg, row, toggle, range, pick } from './ui.js';
import { teams, roles, PHASES, PHASE_NAME, nick, city, logo } from './data.js';
import { letter } from './roles.js';
import { SLOTS, SLOT_NAMES, PRESETS, PADMAPS, keyName } from './input.js';
import { CAMS } from './match.js';
import { save } from './store.js';

export const menusMixin = {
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
  home() {
    this.mode = 'home';
    this.phase = null;
    this.zoom = 1;
    this.fixed = null;
    this.ui.clear();
    this.ui.root.classList.add('home');
    const o = this.opt;
    const R = roles[o.role] || roles.player;
    const saved = this.savedDay();
    const club = i =>
      h(
        'span',
        { style: `--c:${css(teams[i][2])}` },
        h('b', {}, `${logo(teams[i][0])} ${nick(i)}`),
        h('small', {}, `${city(i)}${i === this.sel.mine ? ', your club' : ''}`),
      );
    const item = (label, onclick, note) => h('button.btn', { type: 'button', onclick }, label, note ? h('small', {}, note) : null);
    const d = this.season?.d;
    this.ui.open(
      h(
        'div.home-w',
        {},
        h('h1', {}, 'Hoop', ' ', h('br'), 'City'),
        h(
          'button.vs',
          { type: 'button', 'aria-label': 'Change matchup', onclick: () => this.matchup() },
          club(o.home),
          h('i', {}, 'vs'),
          club(o.away),
        ),
        h(
          'div.menu',
          {},
          saved
            ? h(
                'button.btn.cta',
                { type: 'button', autofocus: true, onclick: () => this.resumeDay() },
                'Resume game day',
                h('small', {}, this.resumeLabel(saved)),
              )
            : null,
          h(
            'button.btn' + (saved ? '.wide' : '.cta'),
            { type: 'button', autofocus: !saved, onclick: () => this.beginDay(o.role) },
            saved ? 'New game day' : 'Start game day',
            h('small', {}, `${R.icon} ${R.name}`),
          ),
          item('Choose a role', () => this.rolePicker()),
          item('Season', () => this.seasonMenu(), d ? `${nick(d.club)}, ${d.table[d.club].w}–${d.table[d.club].l}` : null),
          item('Quick game', () => this.beginDay('player', 'live1', { quick: 1 })),
          item('Two players', () => this.twoPlayer()),
          item('Contests', () => this.contests()),
          item('Practice gym', () => this.practice()),
          item('Team studio', () => this.studio()),
          item('Career', () => this.trophyRoom()),
          item('Settings', () => this.settings()),
          item('Help', () => this.help()),
        ),
      ),
      { dim: false, cls: 'home-s' },
    );
  },
  rolePicker() {
    let f = 'all';
    const list = h('div'),
      draw = () => {
        const G = {};
        for (const [k, r] of Object.entries(roles))
          if (f === 'all' || (f === 'live' ? r.phases.live1 || r.phases.live2 : r.phases[f])) (G[r.group] ??= []).push([k, r]);
        list.replaceChildren(
          ...Object.entries(G).flatMap(([g, L]) => [
            h('h3', {}, g),
            h(
              'div.roles',
              {},
              L.map(([k, r]) => {
                const c = this.career[k];
                return h(
                  'button.role',
                  { type: 'button', onclick: () => this.roleDetail(k) },
                  h('i', {}, r.icon),
                  h('b', {}, r.name),
                  h('em', {}, c ? letter(c.best) : ''),
                  h('small', {}, r.place),
                  h(
                    'div.line5',
                    {},
                    PHASES.map(p => h('i' + (r.phases[p] ? '.has' : ''), { title: `${PHASE_NAME[p]}: ${r.phases[p] || 'off shift'}` })),
                  ),
                );
              }),
            ),
          ]),
        );
      };
    draw();
    this.panel(
      'Choose a role',
      'Bars show when each job works: before, first half, halftime, second half, after',
      [
        seg(
          [
            ['all', 'All'],
            ['pre', 'Pre-game'],
            ['live', 'During'],
            ['half', 'Halftime'],
            ['post', 'Post-game'],
          ],
          f,
          v => {
            f = v;
            draw();
          },
          'Filter by phase',
        ),
        list,
      ],
      null,
      { cls: 'wide' },
    );
  },
  roleDetail(k) {
    const r = roles[k],
      P = PHASES.filter(p => r.phases[p]);
    if (k === 'practice') {
      this.panel(
        r.name,
        r.place,
        [h('p.brief', {}, r.goal), h('p.brief', {}, 'Open any time, or before tip-off as part of a game day.')],
        [
          h('button.btn', { type: 'button', onclick: () => this.beginDay(k) }, 'As part of game day'),
          h('button.btn.cta', { type: 'button', onclick: () => this.practice() }, 'Go to the gym'),
        ],
        { cls: 'slim' },
      );
      return;
    }
    this.panel(
      `${r.icon} ${r.name}`,
      `${r.place}. Award: ${r.award}`,
      [h('p.brief', {}, r.goal), h('h3', {}, 'Pick a shift to jump straight in'), this.timeline(k, null, p => this.beginDay(k, p))],
      [h('button.btn.cta', { type: 'button', onclick: () => this.beginDay(k, 'pre') }, 'Work the full day')],
    );
  },
  matchup() {
    const o = { home: this.opt.home, away: this.opt.away, side: this.opt.side, venue: this.opt.venue };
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
            h('small', {}, `Rating ${teams[o[w]][3]}`),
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
    const p = this.panel(
      'Matchup',
      'Tap a side, then a club',
      [
        pair,
        row(
          'You control',
          seg(
            [
              [0, 'Home'],
              [1, 'Away'],
            ],
            o.side,
            v => (o.side = v),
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
            v => (o.venue = v),
          ),
        ),
        h('h3', {}, 'Clubs'),
        grid,
      ],
      [
        h(
          'button.btn',
          {
            type: 'button',
            onclick: () => {
              o.home = Math.floor(Math.random() * 50);
              do o.away = Math.floor(Math.random() * 50);
              while (o.away === o.home);
              draw();
            },
          },
          'Random',
        ),
        h(
          'button.btn.cta',
          {
            type: 'button',
            onclick: async () => {
              Object.assign(this.opt, o);
              save('k2-hoopcity-prefs', this.opt);
              this.ui.clear();
              await this.fade(() => this.newMatch());
              this.home();
            },
          },
          'Set matchup',
        ),
      ],
      { cls: 'wide' },
    );
  },
  settings() {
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
    this.panel(
      'Settings',
      '',
      [
        h('h3', {}, 'Game'),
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
          'Difficulty',
          seg(
            [
              [0, 'Rookie'],
              [1, 'Pro'],
              [2, 'Legend'],
            ],
            o.level,
            S('level'),
          ),
        ),
        row(
          'Job shift length',
          seg(
            [
              [40, '40s'],
              [60, '60s'],
              [90, '90s'],
              [150, '150s'],
            ],
            o.shift,
            S('shift'),
          ),
        ),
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
          'Opponent defence',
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
        tg('shotClock', 'Shot clock'),
        tg('backcourt', 'Backcourt rule'),
        tg('fouls', 'Fouls'),
        tg('autoSubs', 'Automatic substitutions'),
        tg('manualFT', 'Shoot my own free throws'),
        tg('quick', 'Quick shoot', 'One tap shoots, no timing'),
        h('h3', {}, 'Picture'),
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
        tg('replay', 'Automatic replays'),
        tg('refs', 'Show referees'),
        h('h3', {}, 'On screen'),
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
          'First-game tips',
          toggle(!o.tips, v => this.set('tips', !v)),
        ),
        tg('messages', 'Play captions'),
        tg('chips', 'Teammate buttons'),
        row(
          'Fan thoughts',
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
        h('h3', {}, 'Sound and feel'),
        tg('sound', 'Sound'),
        row(
          'Volume',
          range(0, 1, 0.05, o.vol, S('vol'), v => Math.round(v * 100) + '%'),
        ),
        tg('voice', 'Announcer voice'),
        tg('haptics', 'Vibration'),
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
          'Controls',
        ),
        h('button.btn.cta', { type: 'button', onclick: () => this.ui.close() }, 'Done'),
      ],
    );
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
          D(`Shoot${k('shoot')}`, 'Hold to rise, release in the green band. Near the rim it becomes a layup or dunk. On defence it blocks.'),
          D(`Pass${k('pass')}`, 'Aim with the stick, or tap a teammate button to throw it straight there. On defence it switches player.'),
          D(`Steal and fake${k('steal')}`, 'Reach on defence, pump fake with the ball.'),
          D(`Skill${k('skill')}`, 'Crossover with the ball, hands-up contest on defence.'),
          D(`Sprint${k('sprint')}`, 'On touch, push the stick past its edge. Sprinting drains energy.'),
          D(
            'Streaks',
            'Two makes in a row heats you up, three sets the ball on fire and widens the green until you miss. Two misses and you go cold, three and you are ice cold until one drops.',
          ),
          D('Free throws and tip-off', 'Same timing as a jump shot: release or tap in the green.'),
          D('Everyone else', 'Labelled buttons change with the job. Numbers 1 to 5 or the D-pad pick options, and you can tap objects in the scene.'),
          D('Look around', 'Drag or use the right stick to look, pinch or scroll to zoom.'),
          D(
            'Two players',
            'Head to head or on the same team, with a controller each or both on one keyboard: player 2 uses the arrow keys, Enter, slash, full stop and comma.',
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
    const court = s && ['player', 'coach'].includes(s.role) && live;
    const item = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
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
      sub,
      h(
        'div.menu',
        {},
        item('Resume', () => this.ui.close(), '.cta'),
        day || event?.type === 'clutch' ? item('Box score', () => this.boxScore()) : null,
        court ? item('Tactics and subs', () => this.tactics()) : null,
        court && !event && !this.day.two ? item('Undo possession', then(undo)) : null,
        s && live && !this.venue
          ? item(
              'Instant replay',
              then(() => this.replay()),
            )
          : null,
        event
          ? item(
              'Start again',
              then(() => (event.type === 'clutch' ? this.startClutch(event.c) : this.startContest(event.type, event.i))),
            )
          : null,
        item('Photo mode', () => this.photoMode()),
        item('Settings', () => this.settings()),
        item('Controls and help', () => this.help()),
        s && day && !this.day.quick
          ? item(
              'End shift now',
              then(() => this.finishShift()),
            )
          : null,
        s && day
          ? item(
              live ? 'Sim to next phase' : 'Skip to next phase',
              then(() => this.next()),
            )
          : null,
        document.documentElement.requestFullscreen
          ? item(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => this.fullscreen())
          : null,
        item('Quit to home', () => this.goHome()),
      ),
      day && !this.day.two ? [h('p', {}, 'Quitting keeps this day. Resume it from the start of the phase.')] : null,
      { cls: 'slim' },
    );
  },
};
