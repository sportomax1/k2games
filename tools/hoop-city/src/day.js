// The game-day timeline: pre-game, first half, halftime, second half, post-game.
// Briefs each shift, runs it, grades it, and simulates whatever nobody played.
import { around } from './eats.js';
import { earn, advice } from './rank.js';
import { h, css } from './ui.js';
import { teams, roles, PHASES, PHASE_NAME, abbr, city } from './data.js';
import { CourtShift } from './courtgames.js';
import { makeShift, Watch, press } from './roles.js';
import { letter } from './shift.js';
import { SLOT_NAMES, keyName } from './input.js';
import { objectives, CONTROLS, BRIEF } from './content.js';
import { Arrive, hasArrival } from './arrive.js';
import { conduct, exitOf } from './world.js';
import { clamp } from './anim.js';
import { turnout, crowdWord, CAPACITY } from './records.js';
import { fantasy } from './fantasy.js';
import { save, TIED } from './store.js';

export const dayMixin = {
  async beginDay(role, at = 'pre', extra = {}) {
    if (this.room && !extra.room) this.leaveRoom();
    this.borrow(extra.borrow);
    this.opt.role = role;
    save('k2-hoopcity-prefs', this.opt);
    if (!extra.season) this.fixed = extra.fixed || null;
    if (!extra.two) this.input.second = null;
    this.ui.clear();
    await this.fade(async () => {
      if (!extra.room) this.dropSave();
      this.day = { role, reports: [], picks: [], live: false, crowd: 0, ...extra };
      // Two good records fill the building; two bad ones leave gaps.
      this.day.turnout = turnout(this);
      this.day.fill = this.day.turnout * 0.94;
      if (this.key !== this.keyFor()) {
        this.stage.setQuality(this.q);
        await this.newMatch();
      } else this.newSim();
      this.mode = 'day';
      this.ui.root.classList.remove('home');
      this.zoom = this.opt.zoom;
      const i = PHASES.indexOf(at);
      if (i > 2 && !extra.room) {
        this.day.started = 1;
        this.sim.start();
        this.skipSim('live1');
        if (i > 4) {
          this.sim.nextPeriod();
          this.skipSim('live2');
        }
      }
    });
    this.enter(at);
  },
  skipSim(k) {
    this.poseClear();
    const s = this.sim;
    if (k === 'live1') s.skip(S => S.phase === 'break' && S.half);
    else s.skip(() => false);
    s.events.length = 0;
    Object.assign(this.match, { rec: [], rep: null, held: null, off: null, over: {}, cutTo: 1 });
    this.first();
  },
  first() {
    if (this.day.first == null) {
      const S = this.sim.S;
      if (S.score[0] + S.score[1] > 0) this.day.first = S.score[0] >= S.score[1] ? 0 : 1;
    }
  },
  // Arrive in a phase: brief the shift, or explain the gap and offer something useful.
  enter(k) {
    // Not every job has something to set up.
    if (k === 'setup' && !roles[this.day.role]?.phases.setup) k = 'pre';
    this.clearShift();
    this.phase = k;
    this.day.live = false;
    this.vibe.enter(k);
    this.match.arena.setFill(this.day.fill * (k === 'setup' ? 0 : k === 'pre' ? 0.7 : k === 'post' ? 0.8 * this.day.here : this.day.here));
    this.match.buzz = clamp((this.day.crowd || 0) * 0.3, -0.1, 0.2);
    this.lookReset();
    this.zoom = this.opt.zoom;
    this.saveDay(k);
    // Quick and two-player games go from tip-off to the final with no stops.
    if (this.day.quick) {
      if (k === 'half') return this.enter('live2');
      if (k === 'post') return this.finalReport();
      return this.work(this.day.role);
    }
    if (this.day.jump && !this.day.reports.length) return this.work(this.day.role);
    if (k === 'live1' && this.day.turnout) {
      const n = Math.round((this.day.fill * CAPACITY) / 10) * 10;
      setTimeout(() => this.ui.toast(`Attendance ${n.toLocaleString('en-US')}: ${crowdWord(this.day.fill).toLowerCase()}`), 400);
    }
    if (k === 'pre') this.poseWarmup();
    else if (k === 'half' || k === 'setup') this.poseIdle();
    const R = roles[this.day.role];
    if (k === 'half' && this.opt.halftime === 'off' && R.phases.half && ['player', 'team', 'coach', 'referee'].includes(this.day.role))
      return this.next();
    this.briefing(k);
  },
  timeline(role, now, onPick) {
    const R = roles[role],
      n = PHASES.indexOf(now);
    return h(
      'div.day',
      {},
      PHASES.map((p, i) => {
        const s = R.phases[p];
        return h(
          (onPick && s ? 'button' : 'div') + (s ? '.has' : '.none') + (i === n ? '.now' : now && i < n ? '.done' : ''),
          onPick && s ? { type: 'button', onclick: () => onPick(p) } : {},
          h('small', {}, PHASE_NAME[p]),
          s || 'Off shift',
        );
      }),
    );
  },
  // Key, button or touch label for each control the job uses, on the current device.
  controlHints(role, k) {
    const C = CONTROLS[role];
    const list = C?.[k] || C?.[k.startsWith('live') ? 'live' : 'all'] || C?.all || CONTROLS.any;
    const I = this.input;
    const touch = I.dev === 'touch';
    const pad = I.dev === 'pad';
    const key = s => {
      if (s === 'move') return touch ? 'Left half' : pad ? 'Left stick' : ['up', 'left', 'down', 'right'].map(q => keyName(I.keys[q][0])).join('');
      if (s === 'num') return touch ? 'Tap' : pad ? 'D-pad' : '1–5';
      if (s === 'look') return pad ? 'Right stick' : touch ? 'Right half' : 'Drag mouse';
      if (s === 'drag') return pad ? 'Stick, A' : 'Drag';
      if (s === 'tap') return pad ? 'D-pad' : touch ? 'Tap' : 'Click';
      if (s === 'sprint' && touch) return 'Push past edge';
      return touch ? SLOT_NAMES[s].split(/[ ,/]/)[0] : I.hint(s);
    };
    return h(
      'div.hints',
      {},
      list.map(([s, t]) => h('div', {}, h('kbd', {}, key(s)), h('span', {}, t))),
    );
  },
  briefing(k) {
    const role = this.day.role;
    const R = roles[role];
    const S = this.sim.S;
    const on = R.phases[k];
    const live = k.startsWith('live');
    const next = PHASES.slice(PHASES.indexOf(k) + 1).find(p => R.phases[p]);
    const { home, away } = this.sel;
    const score =
      k === 'pre' || k === 'setup'
        ? `${city(away)} at ${city(home)}`
        : `${abbr(home)} ${S.score[this.match.homeT]} – ${S.score[1 - this.match.homeT]} ${abbr(away)}`;
    const btn = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
    const advance = () => {
      this.ui.clear();
      this.next();
    };
    const press = k === 'pre' && !this.day.pressed ? btn('Talk to the press', () => this.pressCall('pre')) : null;
    const foot = on
      ? [press, btn(live ? 'Simulate this half' : 'Skip', advance), btn('Start shift', () => this.work(role), '.cta')]
      : [
          press,
          live ? btn('Watch the game', () => this.work('watch')) : null,
          btn(next ? `Skip to ${PHASE_NAME[next].toLowerCase()}` : 'Finish the day', advance, '.cta'),
        ];
    const when = {
      setup: 'before the doors open',
      pre: 'before the game',
      live1: 'during the first half',
      half: 'at halftime',
      live2: 'during the second half',
      post: 'after the game',
    }[k];
    let body;
    if (on) {
      const text =
        (k === 'setup' &&
          'Nobody is here yet. The lights are half up and your side of the building is still in boxes. Put it all in place by hand; when you finish, the doors open.') ||
        BRIEF[role]?.[k] ||
        BRIEF[role]?.[live ? 'live' : 'all'] ||
        R.goal;
      const goals = objectives(
        role === 'player' && k === 'half' ? 'interview' : role,
        k,
        this.rosters[this.sel.mine][this.opt.slot]?.pos,
        this.opt.period / 120,
      );
      body = [
        h('p.brief', {}, text),
        h(
          'div.prep',
          {},
          h(
            'div',
            {},
            h('h3', {}, 'Objectives'),
            h(
              'ul.goals',
              {},
              goals.map(g => h('li', {}, g.t)),
            ),
          ),
          h('div', {}, h('h3', {}, 'Controls'), this.controlHints(role, k)),
        ),
        role === 'player' && live ? this.slotRow(this.opt) : null,
      ];
    } else {
      const others = Object.entries(roles).filter(([r, q]) => r !== role && q.phases[k] && (r !== 'practice' || k === 'pre'));
      const after = next ? `Next up: ${R.phases[next].toLowerCase()}, ${PHASE_NAME[next].toLowerCase()}.` : 'That was the last shift of the day.';
      body = [
        h('p.brief', {}, `The ${R.name.toLowerCase()} is off shift ${when}. ${after}`),
        h('h3', {}, 'Cover another station meanwhile'),
        h(
          'div.roles',
          {},
          others.map(([r, q]) =>
            h(
              'button.role',
              { type: 'button', onclick: () => this.work(r) },
              h('i', {}, q.icon),
              h('b', {}, q.name),
              h('span'),
              h('small', {}, q.phases[k]),
            ),
          ),
        ),
      ];
    }
    const tag = this.day.season ? `, ${this.season?.label() || 'season'}` : '';
    this.panel(`${PHASE_NAME[k]}: ${on || 'off shift'}`, `${R.icon} ${R.name}, ${score}${tag}`, [this.timeline(role, k), body], foot, {
      back: () => this.pauseMenu(),
      x: false,
    });
  },
  async pressCall(key) {
    this.ui.clear();
    this.audio.start();
    await this.fade(() => {
      this.poseClear();
      this.day.pressed = key;
      this.beginShift(press(this, key), 'press');
    });
  },
  // First shift of the day: you still have to get to work.
  arrives(role) {
    const d = this.day;
    return (
      this.opt.arrive &&
      !d.jump &&
      this.mode === 'day' &&
      !d.quick &&
      !d.two &&
      !d.event &&
      !d.arrived &&
      hasArrival(role) &&
      role === d.role &&
      this.phase === PHASES.find(p => roles[role].phases[p])
    );
  },
  async work(role) {
    this.ui.clear();
    this.audio.start();
    const k = this.phase,
      live = k.startsWith('live');
    if (this.arrives(role)) {
      return this.fade(() => {
        this.poseClear();
        if (k !== 'half' && k !== 'setup') this.poseWarmup();
        this.beginShift(new Arrive(this, role), role);
      });
    }
    await this[this.day.arrived === 1 ? 'cut' : 'fade'](() => {
      if (this.day.arrived) this.day.arrived = 2;
      this.poseClear();
      if (live) this.kickoff(k, role);
      this.beginShift(role === 'watch' ? new Watch(this, k) : makeShift(this, role, k), role);
    });
  },
  kickoff(k, role) {
    this.day.live = true;
    this.ui.root.classList.toggle('duo', !!this.day.two);
    if (this.day.two) {
      this.sim.joinSecond(this.day.two);
      this.applyOpt();
    }
    if (k === 'live1' && !this.day.started) {
      this.day.started = 1;
      if (this.day.hot) this.sim.S.mom = (this.day.hot - 0.3) * 0.5;
      if (this.opt.intro !== 'off' && !this.day.jump && (TIED.includes(role) || role === 'watch')) this.intro = { t: 0, i: -1 };
      else this.tip();
    } else if (this.sim.S.phase === 'break') this.sim.nextPeriod();
  },
  tip() {
    this.sim.start();
    this.audio.whistle();
    this.ui.big('Tip-off', '', 1100);
  },
  beginShift(s, role) {
    this.clearShift(true);
    this.shift = s;
    s.role = role;
    s.setup();
    exitOf(s);
    this.shift.t = 0;
    if (s.goal && !s.v) this.ui.toast(s.goal);
    else if (s.goal) this.ui.toast(s.goal);
    this.ui.root.classList.toggle('venue', !!s.v);
  },
  clearShift(keep) {
    this.roveEnd();
    const s = this.shift;
    if (s) {
      try {
        s.end();
        s.hands?.dispose();
        s.hands = null;
        s.note?.remove();
        // Stopped in the middle of an intern's stint: the intern goes too.
        s.internOf?.end();
        s.internOf?.note?.remove();
      } catch (e) {
        console.error(e);
      }
    }
    this.shift = null;
    this.showVenue(null);
    this.meter(null);
    this.ui.controls({});
    this.ui.pinSet([]);
    if (!keep) this.intro = null;
    this.audio.stopLoop();
    if (this.match) this.match.rep = null;
    this.shakeOff?.();
  },
  showVenue(v) {
    if (this.venue) {
      this.venue.dispose();
      this.venue = null;
    }
    if (v) {
      this.venue = v;
      this.match?.posters?.dress(v);
      this.stage.scene.add(v.group);
      v.group.traverse(o => {
        if (o.isMesh) o.frustumCulled = !o.isSkinnedMesh;
      });
    }
    if (this.match) {
      this.match.group.visible = !v || !!v.site;
      around(this.match, v);
    }
    this.stage.venue(!!v && !v.site, Math.max(v?.group.userData.walls?.w || 34, v?.group.userData.walls?.d || 0));
    v ? this.tvOn() : this.tvOff();
    this.lookReset();
  },
  finishShift() {
    const s = this.shift;
    if (!s || s.closing) return;
    s.closing = 1;
    if (s.internOf) return s.internOf.back(s);
    if (s instanceof Arrive) {
      this.day.arrived = 1;
      this.day.ready = s.ready;
      return this.work(s.role);
    }
    const r = s.result();
    if (r) conduct(r, s.trouble);
    if (r && s.tipJar) {
      (r.lines ??= []).push(['Tips', `$${s.tipJar}, paid as credits`]);
      this.setCredits(this.credits() + s.tipJar);
    }
    if (r?.lines && s.team) r.lines.push(['Done by coworkers', s.team]);
    if (this.room) return this.room.done(s, r);
    const auto = this.autoShare(s, r);
    const role = s.role;
    const k = this.phase;
    const live = k.startsWith('live');
    const over = !live || this.phaseOver();
    const go = () => {
      this.ui.clear();
      this.next();
    };
    this.clearShift();
    if (this.day.event) return this.eventDone(r);
    if (role === 'press') {
      this.poseWarmup();
      if (r) this.ui.toast(r.grade >= 76 ? 'The papers will like that' : 'That could have gone better', r.grade >= 76 ? 'good' : '');
      return k === 'post' ? this.finalReport() : this.briefing(k);
    }
    if (!r || this.day.two) return live && !over ? null : this.next();
    // Coming in prepared helps the first shift.
    if (this.day.ready) {
      r.grade += this.day.ready;
      (r.lines ??= []).push(['Prepared for work', '+' + this.day.ready]);
      this.day.ready = 0;
    }
    r.grade = Math.round(clamp(r.grade, 0, 100));
    const practice = this.mode === 'practice';
    const rec = { role, key: k, title: s.title, grade: r.grade };
    (this.day.reports ??= []).push(rec);
    const c = (this.career[role] ??= { best: 0, shifts: 0 }),
      // Nobody is good at a job the first time. A rough first go gets advice, not an F.
      learning = c.shifts < 1 && r.grade < 58,
      dly = this.day.daily && role === this.day.role && k === 'live1' && !auto ? this.dailyDone(r.grade) : null;
    const pb = !auto && r.grade > c.best && c.shifts > 0 && r.grade >= 58;
    if (!auto) c.best = Math.max(c.best, r.grade);
    const goals =
      role === 'watch'
        ? []
        : objectives(role === 'player' && ['half', 'post'].includes(k) ? 'interview' : role, k, s.pos, this.opt.period / 120).map(g => ({
            t: g.t,
            ok: !!g.test(r, s),
          }));
    const scored = roles[role] && !practice && role !== 'watch',
      rank = scored ? earn(c, r.grade, goals.filter(g => g.ok).length) : null;
    c.shifts++;
    save('k2-hoopcity-career', this.career);
    // An objective pays once per phase, so repeating a shift earns nothing extra.
    const paid = (this.day.paid ??= {});
    const fresh = goals.filter(g => g.ok && !paid[k + role + g.t]);
    fresh.forEach(g => (paid[k + role + g.t] = 1));
    let paidOut = 0;
    if (fresh.length && !practice) {
      this.setCredits(this.credits() + (paidOut = Math.round(fresh.length * 25 * (rank?.pay || 1) * (auto ? 0.5 : 1))));
      this.totals({ objectives: fresh.length });
    }
    if (rank?.up) {
      this.audio.join();
      this.input.feel('perfect');
    }
    if (r.grade >= 90) this.trophy('ace');
    const jobs = Object.keys(this.career).filter(x => roles[x] && x !== 'practice').length;
    if (jobs >= 5) this.trophy('roles5');
    if (jobs >= Object.keys(roles).length - 1) this.trophy('roles14');
    this.audio.pad(r.grade > 75 ? 2 : 0);
    if (!live && k !== 'pre') this.poseIdle();
    // A building that is ready on time makes the first shift easier.
    if (k === 'setup') this.day.ready = Math.round(r.grade / 20);
    if (k === 'pre') this.day.fill = clamp((this.day.turnout || 0.9) * (0.88 + (r.grade / 100) * 0.16));
    const btn = (label, onclick, cls = '', disabled = false) => h('button.btn' + cls, { type: 'button', onclick, disabled }, label);
    const again = () => {
      this.ui.clear();
      this.work(role);
    };
    const fresh1 = () => this.beginDay(role, 'live1', { jump: 1, borrow: this.day.borrow, ...(dly ? { daily: 1 } : {}) });
    const foot = practice
      ? [btn('Home', () => this.goHome()), btn('Run it again', () => this.practice(this.day.court), '.cta')]
      : [
          roles[role] && r.grade >= 58 ? btn('Share', () => this.share(role, r.grade, dly)) : null,
          r.grade < 58 && this.opt.level > 0 && !dly
            ? btn('Make it easier', () => {
                this.set('level', this.opt.level - 1);
                this.sim.o.level = this.opt.level;
                this.ui.toast(`Difficulty is now ${['Rookie', 'Pro'][this.opt.level]}`);
                live && over ? fresh1() : again();
              })
            : null,
          // Someone who jumped in picks what is next from here; the rest of the day is one choice of three.
          ...(this.day.jump && role === this.day.role
            ? [btn('Rest of the day', go), btn('Something else', () => this.goHome().then(() => this.moods())), btn('Again', fresh1, '.cta')]
            : [
                btn(live ? 'Another round' : 'Redo shift', again, '', (live && over) || this.day.banned === k),
                btn(live && !over ? 'Skip to ' + (k === 'live1' ? 'halftime' : 'the final') : 'Continue', go, '.cta'),
              ]),
        ].filter(Boolean);
    const where = practice ? 'practice gym' : PHASE_NAME[k].toLowerCase();
    this.panel(
      s.title,
      `${roles[role]?.name || ''}, ${where}${pb ? ', new personal best' : ''}`,
      [
        h(
          'div.grade',
          {},
          h(
            'b' + (learning ? '.new' : ''),
            { style: `color:${learning ? '#9fc3ff' : r.grade >= 76 ? 'var(--good)' : r.grade >= 58 ? '#ffd34d' : 'var(--bad)'}` },
            learning ? 'New' : letter(r.grade),
          ),
          h(
            'div',
            {},
            (r.lines || []).map(([a, b]) => h('div.kv', {}, h('span', {}, a), h('span', {}, String(b)))),
          ),
        ),
        auto ? h('p', {}, 'The autopilot did most of this one: B is as high as it goes, objectives pay half, and it is not a personal best.') : null,
        learning ? h('p', {}, 'First time on this job, so no grade yet. Have another go.') : null,
        dly
          ? h(
              'p.daily',
              {},
              `${dly.pb ? 'Your best today' : 'Today’s challenge'}: ${letter(dly.best)}. ${dly.run > 1 ? `${dly.run} days running.` : 'Come back tomorrow for a new job.'}`,
            )
          : null,
        r.art || null,
        goals.length
          ? h(
              'ul.goals',
              {},
              goals.map(g => h('li' + (g.ok ? '.ok' : '.no'), {}, g.t)),
            )
          : null,
        live && !practice && !this.day.event ? h('p', {}, this.vibe.line()) : null,
        fresh.length && !practice ? h('p', {}, `Objectives paid ${paidOut} credits.`) : null,
        rank ? h('p.boss', {}, advice(r, s, goals)) : null,
        rank ? this.rankBar(rank) : null,
      ],
      foot,
      { cls: 'slim', x: false, back: go },
    );
  },
  // Where you stand in this job, and how far to the next step.
  rankBar(q) {
    return h(
      'div.rank' + (q.up ? '.up' : ''),
      {},
      h('b', {}, q.up ? `Promoted: ${q.name}` : q.name),
      h('u', {}, h('i', { style: `width:${Math.round(q.k * 100)}%` })),
      h('span', {}, q.next ? `${q.left} to ${q.next}` : 'Top of the job'),
    );
  },
  phaseOver() {
    const S = this.sim.S;
    return S.phase === 'final' || (S.phase === 'break' && S.half && this.phase === 'live1');
  },
  // Skip button: next drill in the gym, otherwise straight on to the next phase.
  skipAhead() {
    if (this.shift?.skip) this.shift.skip();
    else this.next();
  },
  // Leave the current phase, simulating any part of the game nobody played.
  next() {
    if (this.room) return this.room.done();
    if (this.mode === 'practice') return this.goHome();
    this.clearShift();
    const k = this.phase;
    this.day.live = false;
    if (k.startsWith('live') && !this.phaseOver()) {
      if (!this.day.started) {
        this.day.started = 1;
        this.sim.start();
      } else if (this.sim.S.phase === 'break') this.sim.nextPeriod();
      this.skipSim(k);
    }
    if (k === 'live2' && !this.day.settled) this.settle();
    if (k === 'post') return this.finalReport();
    this.fade(() => this.enter(PHASES[PHASES.indexOf(k) + 1]));
  },
  // The result is final: pay picks, record the season game, count trophies.
  settle() {
    this.day.settled = 1;
    const S = this.sim.S;
    const diff = S.score[0] - S.score[1];
    this.settlePicks();
    fantasy.settle(this);
    if (this.day.season && this.season?.fixture()) this.seasonResult();
    if (this.day.two) this.trophy('duel');
    this.trophy('tip');
    if (diff > 0 && this.day.two !== 'versus') this.trophy('win');
    if (diff >= 15 && this.day.two !== 'versus') this.trophy('blowout');
    if (S.q > this.sim.periods) this.trophy('ot');
    this.totals({ games: 1, wins: diff > 0 ? 1 : 0, best: S.score[0] });
    this.saveDay('post');
  },
  // Every department gets a mark: worked shifts count fully, the rest follow the night.
  grades() {
    const S = this.sim.S;
    const win = S.score[0] > S.score[1];
    const out = {};
    Object.keys(roles).forEach((r, i) => {
      const L = (this.day.reports || []).filter(x => x.role === r);
      if (L.length) {
        out[r] = { g: Math.round(L.reduce((a, x) => a + x.grade, 0) / L.length), mine: 1 };
        return;
      }
      const luck = (this.sim.seed >>> (i % 9)) % 24;
      const bonus = win && ['player', 'team', 'coach', 'gm', 'fan'].includes(r) ? 9 : 0;
      out[r] = { g: Math.round(clamp(64 + luck + bonus + this.day.fill * 6, 40, 96)) };
    });
    return out;
  },
  finalReport() {
    this.clearSave();
    const S = this.sim.S;
    const day = this.day;
    const p = this.sim.potg();
    const G = this.grades();
    const H = this.match.homeT;
    const club = i => h('div', { style: `--c:${css(this.match.kits[i].court)}` }, teams[this.match.clubs[i]][1]);
    const btn = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
    const kv = (a, b) => h('div.kv', {}, h('span', {}, a), h('span', {}, b));
    const won = Object.entries(G)
      .filter(([, g]) => g.mine && g.g >= 84)
      .map(([r]) => roles[r].award);
    this.poseWarmup();
    const picks = day.picks || [];
    const two = day.two;
    const title =
      two === 'versus'
        ? `Player ${S.score[0] > S.score[1] ? 1 : 2} wins`
        : two || day.quick
          ? S.score[0] > S.score[1]
            ? 'You win'
            : 'Final'
          : 'Game-day report';
    const again = () =>
      this.beginDay(day.role, day.quick ? 'live1' : 'pre', {
        ...(two ? { two } : {}),
        ...(day.quick ? { quick: 1, jump: day.jump, borrow: day.borrow } : {}),
      });
    const depts = Object.entries(G).filter(([r]) => r !== 'practice' || G[r].mine);
    this.panel(
      title,
      two ? '' : won.length ? 'Award: ' + won.join(', ') : day.quick ? '' : 'Every department, graded',
      [
        h('div.final', {}, club(H), h('b', {}, `${S.score[H]}–${S.score[1 - H]}`), club(1 - H)),
        this.lineScore(),
        kv('Player of the game', `${p.p.name}, ${p.pts} pts, ${p.reb} reb, ${p.ast} ast`),
        picks.length ? kv('Your picks', `${picks.filter(x => x.hit).length} of ${picks.length} right, ${this.credits()} credits`) : null,
        day.quick
          ? null
          : [
              h('h3', {}, 'Departments'),
              h(
                'div.depts',
                {},
                depts.map(([r, g]) =>
                  h(
                    'div.kv' + (g.mine ? '.mine' : ''),
                    {},
                    h('span', {}, `${roles[r].icon} ${roles[r].name}`, g.mine ? h('em', {}, 'you') : null),
                    h('b', {}, letter(g.g)),
                  ),
                ),
              ),
            ],
      ],
      [
        btn('Box score', () => this.boxScore()),
        !day.quick && day.pressed !== 'post' ? btn('Talk to the press', () => this.pressCall('post')) : null,
        btn('Home', () => this.goHome()),
        day.jump ? btn('Something else', () => this.goHome().then(() => this.moods())) : null,
        ...(day.season
          ? [btn('Season', () => this.goHome().then(() => this.seasonHub()), '.cta')]
          : [
              day.quick ? null : btn('New role', () => this.goHome().then(() => this.setup('day'))),
              btn(two ? 'Rematch' : 'Run it back', again, '.cta'),
            ]),
      ],
      { back: () => this.goHome(), x: false },
    );
  },
  lineScore() {
    const S = this.sim.S,
      n = Math.max(this.sim.periods, S.q),
      H = this.match.homeT;
    return h(
      'div.tw',
      {},
      h(
        'table',
        {},
        h(
          'tr',
          {},
          h('th'),
          [...Array(n).keys()].map(i =>
            h('th', {}, i < this.sim.periods ? (this.sim.periods === 2 ? 'H' : 'Q') + (i + 1) : 'OT' + (i - this.sim.periods + 1)),
          ),
          h('th', {}, 'Total'),
        ),
        [H, 1 - H].map(t =>
          h(
            'tr',
            {},
            h('td', {}, abbr(this.match.clubs[t])),
            [...Array(n).keys()].map(i => h('td', {}, String(S.line[t][i] ?? (i < S.q ? 0 : '–')))),
            h('td', {}, String(S.score[t])),
          ),
        ),
      ),
    );
  },
  // kind: one of the playground games in courtgames.js, or nothing for the drills.
  async practice(kind) {
    this.ui.clear();
    await this.fade(async () => {
      const o = this.opt;
      if (!this.match) await this.newMatch();
      this.newSim();
      this.mode = 'practice';
      this.phase = 'pre';
      this.ui.root.classList.remove('home');
      this.zoom = 1;
      this.day = { fill: 0.9, role: 'practice', reports: [] };
      this.day.court = kind;
      this.beginShift(kind ? new CourtShift(this, 'pre', kind) : makeShift(this, 'practice', 'pre'), 'practice');
    });
  },
};
