// The front of the game: an opening reel through the building, then the home screen with a
// line-up of the people you could be. Drawn in the real arena with the real characters.
import * as T from 'three';
import { h } from './ui.js';
import { roles, FAMILIES, abbr, nick } from './data.js';
import { castOf } from './cast.js';
import { eats } from './eats.js';
import { place } from './world.js';
import { clamp, lerp } from './anim.js';
import { letter } from './shift.js';
import { daily, dailyJob } from './quick.js';

const PI = Math.PI;
const Z0 = 8.75; // where the line-up stands: on the apron, the near stands behind them
const HELLO = ['mascot', 'concessions', 'player', 'dj', 'referee'];
const P = new T.Vector3(),
  L = new T.Vector3();
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

// The reel. who: a job, standing at [x, z, yaw]; p: the camera's path; l: what it looks at.
const REEL = [
  {
    s: 3.4,
    p: [
      [17, 12.5, 19],
      [8, 5.2, 13],
    ],
    l: [0, 1.6, 0],
    f: 48,
    logo: 1,
  },
  { s: 3, text: 'Play the game', ball: 1, f: 40 },
  {
    s: 2.7,
    who: 'dj',
    at: [-7.4, 9.3, PI],
    p: [
      [-5.6, 1.05, 6.2],
      [-6.9, 1.25, 6.7],
    ],
    l: [-7.4, 1.35, 9.3],
    f: 34,
    text: 'Drop the beat',
  },
  {
    s: 2.9,
    stand: 0,
    p: [
      [2.6, 1.75, -4.4],
      [0.6, 1.6, -3.6],
    ],
    l: [0.4, 1.25, 1],
    f: 46,
    text: 'Feed the crowd',
  },
  {
    s: 2.7,
    who: 'mascot',
    at: [6.6, 9.3, PI],
    p: [
      [8.4, 0.8, 5.9],
      [7.1, 1, 6],
    ],
    l: [6.6, 1.35, 9.3],
    f: 38,
    text: 'Fire them up',
  },
  {
    s: 2.7,
    who: 'referee',
    at: [2.4, 8.9, PI + 0.4],
    p: [
      [0.4, 1.5, 5.6],
      [1.2, 1.5, 6.3],
    ],
    l: [2.4, 1.45, 8.9],
    f: 34,
    text: 'Make the call',
  },
  {
    s: 2.7,
    who: 'photographer',
    at: [-1.4, 9.4, PI - 0.3],
    p: [
      [-3.4, 1.3, 6],
      [-2.4, 1.4, 6.5],
    ],
    l: [-1.4, 1.35, 9.4],
    f: 34,
    text: 'Catch the moment',
  },
  { s: 3, who: 'gm', deck: 1, f: 44, text: 'Run the building' },
];
const TILE = f => f.jobs.map(k => roles[k].short || roles[k].name).slice(0, 2);

export class Front {
  constructor(app) {
    this.app = app;
    this.t = 0;
    this.i = 0;
    this.C = new Map();
    this.line = [];
    this.mode = 'reel';
    this.reset();
  }
  // A new matchup means a new building: start over in it.
  reset() {
    this.C.forEach(c => c.dispose());
    this.C.clear();
    this.m = this.app.match;
    this.up = [];
  }
  who(k) {
    let c = this.C.get(k);
    if (c) return c;
    c = castOf(this.app, k);
    this.m.group.add(c.a.root);
    if (c.prop) this.m.group.add(c.prop);
    this.C.set(k, c);
    // Phones hold a handful of people, computers most of them.
    const max = { high: 20, med: 11 }[this.app.q] || 6;
    for (const [q, o] of this.C) {
      if (this.C.size <= max) break;
      if (q === k || this.line.some(l => l.k === q)) continue;
      o.dispose();
      this.C.delete(q);
    }
    return c;
  }
  // How many people fit beside the menu.
  get room() {
    const port = innerHeight > innerWidth,
      w = innerWidth / innerHeight,
      n = port ? Math.floor(w * 7.4) : Math.floor((w * 0.5 * 3.8) / 0.82);
    return clamp(n, 2, this.app.q === 'low' ? 3 : 5);
  }
  show(jobs) {
    const n = this.room,
      L1 = jobs.slice(0, n),
      key = L1.join();
    if (key === this.key) return;
    this.key = key;
    // Whoever comes first stands in the middle.
    const at = [0, 1, -1, 2, -2];
    this.line = L1.map((k, i) => ({ k, x: (at[i] + (L1.length % 2 ? 0 : -0.5)) * 0.9, z: Math.abs(at[i]) * 0.28, in: -i * 0.07 }));
    this.mode = 'line';
  }
  put(c, x, z, yaw, y = 0) {
    c.a.at(x, z, yaw, y);
    c.a.root.visible = true;
    if (c.prop) c.prop.visible = true;
  }
  tick(dt) {
    const m = this.app.match;
    if (this.m !== m) this.reset();
    if (this.app.hero) return;
    this.t += dt;
    this.C.forEach(c => {
      c.a.root.visible = false;
      if (c.prop) c.prop.visible = false;
    });
    const live = this.mode === 'reel';
    // The floor belongs to the line-up: the players wait in the tunnel.
    for (const q of m.men.values()) q.h.root.visible = live;
    m.refs.forEach(r => (r.root.visible = live && this.app.opt.refs));
    m.ball.visible = live;
    if (!live) {
      let made = 0;
      for (const l of this.line) {
        // One new face per frame keeps the menu quick.
        if (!this.C.has(l.k) && made++) continue;
        const c = this.who(l.k);
        l.in = Math.min(1, l.in + dt * 3.2);
        const u = 1 - (1 - clamp(l.in)) ** 3;
        this.put(c, l.x, Z0 + l.z + (1 - u) * 0.9, PI + l.x * 0.1);
        c.update(dt);
      }
      return;
    }
    const s = REEL[this.i];
    this.at = (this.at || 0) + dt;
    if (this.at > s.s) this.cut((this.i + 1) % REEL.length);
    this.shot(dt);
  }
  cut(i) {
    this.i = i;
    this.at = 0;
    this.app.match.cutTo = 1;
    this.on?.(REEL[i], i);
  }
  shot(dt) {
    const s = REEL[this.i];
    if (s.who) {
      const c = this.who(s.who);
      if (s.deck) {
        const p = place('up', 15.2, 1.4);
        this.put(c, p.x, p.z, Math.atan2(-p.x, -p.z) + 0.35, p.y);
        this.dk = p;
      } else this.put(c, ...s.at);
      c.update(dt);
      return;
    }
    if (s.stand != null) eats(this.m, this.app.sel.home, s.stand).update(dt);
  }
  camera(cam) {
    const W = innerWidth,
      H = innerHeight,
      port = H > W,
      calm = this.app.opt.calm;
    if (this.mode === 'line') {
      // The lens is shifted, not turned, so people stand straight beside the menu.
      const D = port ? 9.6 : 6.3,
        w = calm ? 0 : Math.sin(this.t * 0.35) * 0.35;
      cam.position.set(w + this.app.orbit.x * 2, 1.35 + this.app.orbit.y, Z0 - D * this.app.zoom);
      cam.fov = port ? 40 : 33;
      cam.lookAt(0, 1.22, Z0);
      cam.setViewOffset(W, H, port ? 0 : -W * 0.235, port ? H * 0.328 : 0, W, H);
      return;
    }
    if (cam.view?.enabled) cam.clearViewOffset();
    const s = REEL[this.i],
      u = calm ? 0.6 : clamp(this.at / s.s);
    cam.fov = port ? Math.min(74, s.f * 1.45) : s.f;
    if (s.ball) {
      const b = this.m.ball.position;
      this.bx = this.at < 0.05 ? b.x : lerp(this.bx ?? b.x, b.x, 0.08);
      P.set(clamp(this.bx, -9, 9) * 0.8, 1.15, 9.6);
      L.set(this.bx, 1.4, b.z * 0.3);
    } else if (s.deck) {
      const p = this.dk || place('up', 15.2, 1.4),
        c = place('up', 17 - u * 0.3, 1.27);
      P.set(c.x, p.y + 1.95, c.z);
      L.set(p.x * 0.72, p.y + 0.75, p.z * 0.72);
    } else {
      P.fromArray(mix(s.p[0], s.p[1], u));
      L.fromArray(s.l);
      if (s.stand != null) {
        const at = eats(this.m, this.app.sel.home, s.stand).at;
        P.applyMatrix4(at);
        L.applyMatrix4(at);
      }
    }
    cam.position.copy(P);
    cam.lookAt(L);
    cam.updateProjectionMatrix();
  }
  // Up on the concourse the shiny floor and the shadows are the ones up there.
  get hall() {
    const s = this.mode === 'reel' && REEL[this.i];
    return s && s.stand != null;
  }
  dispose() {
    const cam = this.app.stage.camera;
    if (cam.view?.enabled) cam.clearViewOffset();
    this.C.forEach(c => c.dispose());
    this.C.clear();
    if (this.m === this.app.match) {
      for (const q of this.m.men.values()) q.h.root.visible = true;
      this.m.ball.visible = true;
    }
  }
}

export const frontMixin = {
  // First screen of the session: any key, button or tap moves on.
  title() {
    this.toHome();
    this.front.mode = 'reel';
    let off;
    const cap = h('div.reel-c', { 'aria-hidden': 'true' }),
      wipe = h('i.wipe'),
      box = h('div.reel' + (this.opt.calm ? '.calm' : ''));
    this.front.on = (s, i) => {
      if (!this.opt.calm) {
        wipe.classList.remove('go');
        void wipe.offsetWidth;
        wipe.classList.add('go');
      }
      box.classList.toggle('open', !!s.logo);
      const r = roles[s.who || (s.stand != null ? 'concessions' : '')];
      cap.replaceChildren(s.text ? h('b', {}, s.text) : '', s.text ? h('small', {}, r ? r.name : 'Player, or the whole team') : '');
      cap.classList.toggle('alt', i % 2 === 0);
    };
    const go = () => {
      if (off) return;
      off = 1;
      removeEventListener('keydown', key);
      clearInterval(poll);
      // Already playing: the title is long gone, so this press belongs to the game.
      if (this.mode !== 'home') return;
      this.front.on = null;
      this.audio.start();
      this.audio.boom();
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
    box.append(
      wipe,
      cap,
      h(
        'button.title',
        { type: 'button', autofocus: true, 'aria-label': 'Hoop City. Start', onclick: go },
        h('h1', {}, h('span', {}, 'Hoop'), ' ', h('span', {}, 'City')),
        h('p', {}, 'Play the game. Or run the show around it.'),
        h('em', {}, matchMedia('(pointer: coarse)').matches ? 'Tap to start' : 'Press any button to start'),
      ),
    );
    this.ui.open(box, { dim: false, cls: 'title-s' });
    this.front.cut(0);
  },
  toHome() {
    this.mode = 'home';
    this.phase = null;
    this.zoom = 1;
    this.fixed = null;
    this.ui.clear();
    this.ui.root.classList.add('home');
    this.front ??= new Front(this);
  },
  // Everything you can do, on one screen: play, play with friends, or pick a crew to join.
  home() {
    this.toHome();
    const F = this.front,
      t = daily(),
      job = roles[dailyJob()],
      saved = this.savedDay(),
      d = this.season?.d,
      o = this.opt,
      note = h('p.home-n', { 'aria-live': 'polite' }),
      cap = h('div.home-c', { 'aria-hidden': 'true' });
    let held = null;
    const look = (text, jobs, name) => {
      F.show(jobs || HELLO);
      F.idle = 0;
      note.textContent = text || '';
      cap.replaceChildren(
        h('b', {}, name || 'Be anyone in the building'),
        h(
          'small',
          {},
          (jobs || HELLO)
            .slice(0, F.room)
            .map(k => roles[k].name)
            .join(' · '),
        ),
      );
    };
    const on = (text, jobs, name) => {
      const f = () => ((held = name || text), look(text, jobs, name));
      return { onfocus: f, onpointerenter: e => e.pointerType !== 'touch' && f() };
    };
    const vs = `${nick(this.sel.home)} vs ${nick(this.sel.away)}`,
      one = o.control === 'one';
    const big = saved
      ? ['▶', 'Continue', this.resumeLabel(saved), () => this.resumeDay(), 'Pick up right where you left off']
      : [
          '▶',
          'Play now',
          `${abbr(this.sel.home)} vs ${abbr(this.sel.away)}, ${one ? 'one player' : 'whole team'}`,
          () => this.beginDay(one ? 'player' : 'team', 'live1', { quick: 1 }),
          `Straight to tip-off: ${vs}`,
        ];
    const btn = ([icon, name, sub, fn, text], cls = '', jobs) =>
      h('button' + cls, { type: 'button', onclick: fn, ...on(text, jobs) }, h('i', {}, icon), h('span', {}, h('b', {}, name), h('small', {}, sub)));
    const more = [
      ['🎲', 'Not sure? Jump in', 'Pick a mood', () => this.moods(), 'Say what you are in the mood for and be playing in one tap'],
      [
        '📅',
        'Today’s challenge',
        t.best == null ? `${job.name}, one minute` : `${job.name}: best ${letter(t.best)}`,
        () => this.today(),
        `Everyone gets the same job today. Best try counts${t.run ? `. ${t.run} ${t.run > 1 ? 'days' : 'day'} running` : ''}`,
        [dailyJob()],
      ],
      [
        '⛹️',
        'Just hoops',
        'Quick game, contests, gym',
        () => this.playMenu(),
        'No jobs: a quick game, pickup from 1 on 1 to 5 on 5, PIG and HORSE, contests',
      ],
      [
        '🏆',
        'Season',
        d ? `${nick(d.club)}, ${d.table[d.club].w}–${d.table[d.club].l}` : 'Ten clubs and playoffs',
        () => this.seasonMenu(),
        'Ten clubs, one table, playoffs. Work any job on each game day',
      ],
      ['👕', 'My club', 'Teams, players, trophies', () => this.clubMenu(), 'Edit teams and players, see your trophies, ranks and totals'],
    ];
    const n = Object.keys(roles).length;
    this.ui.open(
      h(
        'nav.front',
        { 'aria-label': 'Main menu' },
        h('header', {}, h('h1', {}, 'Hoop City'), h('p', {}, 'Play the game. Or run the show around it.')),
        h(
          'div.front-b',
          {},
          h(
            'div.go2',
            {},
            btn(big, '.cta', saved ? [saved.day.role] : null),
            btn([
              '👥',
              'Play with friends',
              'Open a lobby, or join one',
              () => this.friends(),
              'Friends join by code, link or QR code, from anywhere. Everyone picks a job or a player',
            ]),
          ),
          h(
            'h2',
            {},
            'Work the game',
            h(
              'button.all',
              { type: 'button', onclick: () => this.setup('day', 'role', 'every'), ...on(`The full list, by when each job works`) },
              `All ${n} jobs ›`,
            ),
          ),
          h(
            'div.fam',
            {},
            FAMILIES.map(f =>
              h(
                'button',
                { type: 'button', style: `--f:${f.c}`, onclick: () => this.setup('day', 'role', f.k), ...on(f.text, f.jobs, f.name) },
                h('i', {}, f.icon),
                h('b', {}, f.name),
                h('small', {}, f.jobs.length > 1 ? TILE(f).join(', ') : 'Roam and try every job'),
              ),
            ),
          ),
          h('h2', {}, 'More ways to play'),
          h(
            'div.more',
            {},
            more.map(q => btn(q, '', q[5])),
          ),
        ),
        h(
          'footer',
          {},
          [
            ['Settings', 'Gameplay, picture, sound and controls', () => this.settings()],
            ['Phone controller', 'Play with a phone as your controller, on this screen', () => this.phoneLink()],
            ['How to play', 'The basics, with the buttons you are using now', () => this.help()],
          ].map(([l, x, fn]) => h('button', { type: 'button', onclick: fn, ...on(x) }, l)),
        ),
        cap,
        note,
      ),
      { dim: false, cls: 'front-s' },
    );
    look(big[4]);
    held = null;
    // Left alone, the line-up shows off one crew after another, then the opening plays again.
    F.idle = 0;
    F.calm = this.opt.calm;
    let k = 0,
      quiet = 0;
    F.rest = dt => {
      if (this.ui.stack.length !== 1) return void (quiet = F.idle = 0);
      F.idle += dt;
      quiet += dt;
      if (F.idle > (held ? 9 : 4.5) && !F.calm) {
        const f = FAMILIES[k++ % FAMILIES.length],
          was = note.textContent;
        look(was, f.jobs, f.name);
      }
      if (quiet > 100 && !this.link?.on) this.title();
    };
    this.ui.stack[0]?.w.addEventListener('pointermove', () => (quiet = 0));
    this.ui.stack[0]?.w.addEventListener('focusin', () => (quiet = 0));
  },
};
