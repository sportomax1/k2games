// The fan's smartphone. It sits beside the live game: picks with virtual credits,
// a real camera, the group chat, food to your seat, and live stats.
import { h } from './ui.js';
import { abbr } from './data.js';
import { V, pickOne } from './shift.js';
import { npc } from './people.js';
import { snap, roll } from './photo.js';
import { FOOD } from './venues.js';
import { fantasy } from './fantasy.js';

const APPS = [
  ['picks', '🎯', 'Picks'],
  ['cam', '📷', 'Camera'],
  ['chat', '💬', 'Chat'],
  ['food', '🌭', 'Food'],
  ['stats', '📊', 'Stats'],
  ['fantasy', '🏆', 'Fantasy'],
];
const MENU = [
  ['hotdog', '🌭', 'Hot dog', 12],
  ['popcorn', '🍿', 'Popcorn', 10],
  ['soda', '🥤', 'Soda', 8],
  ['pretzel', '🥨', 'Pretzel', 10],
];
const PALS = ['Jules', 'Dee', 'Marco', 'Tasha', 'Big Al'];
const SAYS = {
  dunk: ['DID YOU SEE THAT', 'my popcorn is on the ceiling', 'POSTER!!'],
  three: ['splash', 'money 💰', 'from the parking lot??'],
  score: ['lets gooo', 'nice bucket', 'keep feeding them'],
  them: ['ugh', 'who was guarding that', 'somebody get back'],
  block: ['GET THAT OUT OF HERE', 'nope 🙅', 'not in our house'],
  steal: ['pickpocket!!', 'took the lunch money', 'thief 😂'],
  foul: ['ref needs glasses', 'that was clean', 'come ON'],
  timeout: ['who wants nachos', 'they need this timeout', 'dance cam dance cam'],
};
// What the group wants to hear back.
const REPLY = [
  ['🔥', 'Let’s go!', ['dunk', 'three', 'score', 'block', 'steal']],
  ['😤', 'Come on, D!', ['them', 'foul']],
  ['😂', 'Snack run', ['timeout']],
];

export class Phone {
  // only: the apps that make sense where you are; all of them in your seat.
  constructor(shift, only) {
    this.apps = only ? only.map(k => APPS.find(a => a[0] === k)) : APPS;
    this.s = shift;
    this.app = shift.app;
    this.tab = this.apps[0][0];
    this.stake = 10;
    this.sel = 0;
    this.msgs = [['Jules', 'section check 🙋']];
    this.new = 1;
    this.open = false;
    this.title = h('b');
    this.info = h('span');
    this.body = h('div.ph-b');
    this.icons = h(
      'div.ph-i',
      { style: `grid-template-columns:repeat(${this.apps.length},1fr)` },
      this.apps.map(([k, i, n], q) => h('button', { type: 'button', tabindex: '-1', 'aria-label': n, onclick: () => this.go(q) }, i)),
    );
    this.node = h('div.phone', {}, h('header', {}, this.title, this.info), this.body, this.icons);
    this.app.ui.root.insertBefore(this.node, this.app.ui.layer);
  }
  get choices() {
    return this.apps.map(([, icon, label]) => ({ icon, label }));
  }
  get S() {
    return this.app.sim.S;
  }
  toggle(on = !this.open) {
    this.open = on;
    this.node.classList.toggle('in', on);
    this.app.ui.root.classList.toggle('phone', on);
    this.app.audio.click();
    if (on) this.go(this.apps.findIndex(a => a[0] === this.tab));
    else this.lens(false);
  }
  go(i) {
    const k = this.apps[i]?.[0];
    if (!k) return;
    this.tab = k;
    this.sel = 0;
    [...this.icons.children].forEach((e, q) => e.classList.toggle('on', q === i));
    if (k === 'chat') this.new = 0;
    this.app.audio.click();
    this.lens(k === 'cam');
    this.draw();
  }
  // One tappable line. off: greyed out.
  line(label, sub, fn, off) {
    return h(
      'button.ph-l',
      { type: 'button', tabindex: '-1', disabled: !!off, onclick: () => (fn(), this.draw()) },
      h('b', {}, label),
      h('span', {}, sub),
    );
  }
  // ---- picks ---------------------------------------------------------------------------------
  offers() {
    const S = this.S,
      a = this.app,
      n = a.match.clubs.map(abbr),
      o = a.sim.o,
      total = S.score[0] + S.score[1],
      full = a.sim.periods * o.period,
      played = Math.max(0, S.q * o.period - S.clock),
      ln = Math.max(10, Math.round((total + Math.max(0, full - played) * 0.085) / 5) * 5) + 0.5,
      P = S.pl.slice(0, 10).sort((p, q) => a.sim.st(q).pts - a.sim.st(p).pts),
      nm = p => a.sim.info(p).name.split(' ').pop(),
      star = P[0],
      pts = a.sim.st(star).pts + 3.5,
      own = S.pl[S.ball.owner >= 0 ? S.ball.owner : S.poss * 5];
    return [
      { type: 'event', kind: 'basket', t: S.poss, label: `${n[S.poss]} score the next basket` },
      { type: 'event', kind: 'basket', t: own.t, i: own.r, label: `${nm(own)} scores next` },
      { type: 'event', kind: 'rebound', t: 1 - S.poss, label: `${n[1 - S.poss]} next rebound` },
      { type: 'winner', v: 0, label: `${n[0]} win` },
      { type: 'winner', v: 1, label: `${n[1]} win` },
      { type: 'prop', t: star.t, i: star.r, stat: 'pts', line: pts, over: true, label: `${nm(star)} over ${pts} points` },
      { type: 'total', v: ln, label: `Over ${ln} points` },
      { type: 'total', v: -ln, label: `Under ${ln} points` },
    ];
  }
  place(p) {
    const a = this.app,
      d = a.day;
    if (a.credits() < this.stake) return a.ui.toast('Not enough credits');
    a.setCredits(a.credits() - this.stake);
    (d.picks ??= []).push({ ...p, stake: this.stake });
    a.savePicks();
    a.audio.cash();
  }
  picks() {
    const a = this.app,
      d = a.day;
    if (!a.opt.picks) return [h('p', {}, 'Picks are switched off in Settings.')];
    if (d.settled || this.S.phase === 'final') return [h('p', {}, 'Picks are closed.')];
    const L = d.picks || [],
      same = p => L.some(q => !q.done && ['type', 'v', 't', 'i', 'kind', 'line'].every(k => q[k] === p[k]));
    return [
      this.line(`Stake ${this.stake}`, 'Tap to change', () => (this.stake = { 5: 10, 10: 25, 25: 50, 50: 100, 100: 5 }[this.stake])),
      ...this.offers().map(p =>
        this.line(p.label, same(p) ? 'Placed' : `Pays ${this.stake * 2}`, () => this.place(p), same(p) || a.credits() < this.stake),
      ),
      ...L.slice(-4)
        .reverse()
        .map(p =>
          h(
            'div.ph-k' + (p.done ? (p.hit ? '.hit' : '.lost') : ''),
            {},
            h('span', {}, p.label),
            h('b', {}, p.done ? (p.hit ? `+${p.stake * 2}` : 'Missed') : `${p.stake} in`),
          ),
        ),
      h('p', {}, 'Virtual credits with no real value.'),
    ];
  }
  // ---- camera --------------------------------------------------------------------------------
  lens(on) {
    const a = this.app;
    if (on === !!this.cam) return;
    this.cam = on;
    if (on) {
      a.finder();
      const f = a.stage.feeds[0];
      // You are only in your own selfies.
      f.before = () => this.me && (this.me.root.visible = !!this.self);
      f.after = () => this.me && (this.me.root.visible = false);
    } else {
      a.finderOff();
      this.self = 0;
    }
  }
  camera() {
    return [
      this.line(this.self ? 'Take selfie' : 'Take photo', `${roll(this.app).filter(p => p.fan).length} in your roll`, () => this.shoot()),
      this.line(this.self ? 'Flip to the game' : 'Flip for a selfie', 'Front and back camera', () => (this.self = !this.self)),
      h(
        'div.ph-r',
        {},
        roll(this.app)
          .filter(p => p.fan)
          .slice(-3)
          .reverse()
          .map(p => h('figure', {}, h('img', { src: p.src, alt: p.cap }), h('figcaption', {}, `❤️ ${p.likes}`))),
      ),
    ];
  }
  shoot() {
    const a = this.app,
      src = snap(a, 256);
    if (!src || this.cd > 0) return;
    this.cd = 1;
    a.audio.burst(3200, 0.8, 0.05, 0.35);
    // Likes follow the moment: a photo right after something happened travels.
    const hot = this.hot > 0,
      likes = Math.round((hot ? 180 : 20) * (0.7 + Math.random() * 0.6));
    roll(a).push({ src, fan: 1, q: 0, likes, cap: this.self ? 'Selfie' : 'From my seat' });
    if (hot) this.s.hit(`${likes} likes. Perfect timing`, 14);
    else a.ui.toast(`${likes} likes. Wait for a big moment`);
    this.msgs.push(['You', this.self ? '🤳 selfie' : '📷 photo'], [pickOne(PALS), hot ? 'POST THIS' : 'cute']);
  }
  // ---- chat ----------------------------------------------------------------------------------
  hear(k) {
    if (!SAYS[k] || (this.chT > 0 && !['dunk', 'block', 'three'].includes(k))) return;
    this.chT = 5;
    this.topic = k;
    this.topicT = 9;
    this.msgs.push([pickOne(PALS), pickOne(SAYS[k])]);
    this.new = (this.new || 0) + 1;
    this.app.audio.tone(980, 0.06, { v: 0.05 });
    if (this.open && this.tab === 'chat') {
      this.new = 0;
      this.draw();
    }
  }
  chat() {
    return [
      h(
        'div.ph-m',
        {},
        this.msgs.slice(-3).map(([w, t]) => h('div' + (w === 'You' ? '.me' : ''), {}, h('small', {}, w), h('span', {}, t))),
      ),
      ...REPLY.map(([i, t, on]) =>
        this.line(`${i} ${t}`, '', () => {
          this.msgs.push(['You', `${i} ${t}`]);
          if (!this.topic) return;
          if (on.includes(this.topic)) {
            // First to say it gets the laughs.
            const first = this.topicT > 6;
            this.s.hit(first ? 'First to say it. The chat explodes' : `${pickOne(PALS)} loved that`, first ? 14 : 8);
            this.s.noise = Math.min(1, this.s.noise + 0.15);
          } else this.app.ui.toast('Read the room');
          this.topic = null;
        }),
      ),
    ];
  }
  // ---- food ----------------------------------------------------------------------------------
  food() {
    const o = this.ord,
      a = this.app;
    if (o)
      return [
        h(
          'div.ph-o',
          {},
          h('i', {}, o.i),
          h('b', {}, o.n),
          h('span', {}, o.here ? 'It’s here' : 'On its way to your seat'),
          h('u', {}, (this.eta = h('i'))),
        ),
        o.here
          ? this.line(`Enjoy your ${o.n.toLowerCase()}`, 'Energy for the next chant', () => this.eat())
          : h('p', {}, 'The runner is coming along your row.'),
      ];
    return MENU.map(([k, i, n, c]) =>
      this.line(
        `${i} ${n}`,
        `${c} credits`,
        () => {
          a.setCredits(a.credits() - c);
          a.audio.cash();
          this.ord = { k, i, n, t: 0 };
        },
        a.credits() < c,
      ),
    );
  }
  eat() {
    this.s.hit('That hit the spot', 10);
    this.s.noise = 1;
    this.app.audio.sizzle();
    this.away();
  }
  away() {
    this.ord = null;
    this.run?.dispose();
    this.run = null;
  }
  // ---- stats ---------------------------------------------------------------------------------
  stats() {
    const a = this.app,
      S = this.S,
      n = a.match.clubs.map(abbr),
      all = [0, 1].flatMap(t => a.sim.box(t).map(b => ({ ...b, t }))),
      top = k => all.sort((p, q) => q[k] - p[k])[0],
      m = Math.round(50 + S.mom * 50);
    return [
      h('div.ph-s', {}, h('b', {}, `${n[0]} ${S.score[0]}`), h('b', {}, `${S.score[1]} ${n[1]}`)),
      h('div.ph-w', {}, h('i', { style: `width:${m}%` })),
      h('p', {}, S.mom > 0.25 ? `${n[0]} have the momentum` : S.mom < -0.25 ? `${n[1]} have the momentum` : 'Anybody’s game'),
      ...[
        ['pts', 'Points'],
        ['reb', 'Rebounds'],
        ['ast', 'Assists'],
      ].map(([k, l]) => {
        const b = top(k);
        return h('div.ph-k', {}, h('span', {}, `${l}: ${b.p.name.split(' ').pop()}, ${n[b.t]}`), h('b', {}, String(b[k])));
      }),
    ];
  }
  draw() {
    if (!this.open) return;
    const y = this.body.scrollTop;
    const lens = this.cam && this.app.lens;
    if (lens) this.node.insertBefore(lens, this.body);
    this.body.replaceChildren(
      ...{
        picks: () => this.picks(),
        cam: () => this.camera(),
        chat: () => this.chat(),
        food: () => this.food(),
        stats: () => this.stats(),
        fantasy: () => fantasy.view(this),
      }[this.tab](),
    );
    this.body.scrollTop = y;
    this.mark();
  }
  get btns() {
    return [...this.body.querySelectorAll('button:not([disabled])')];
  }
  mark() {
    const B = this.btns;
    this.sel = Math.max(0, Math.min(this.sel, B.length - 1));
    B.forEach((b, i) => b.classList.toggle('on', i === this.sel && this.app.input.dev !== 'touch'));
    B[this.sel]?.scrollIntoView({ block: 'nearest' });
  }
  press() {
    this.btns[this.sel]?.click();
  }
  event(e) {
    const H = this.app.match.homeT;
    if (e.k === 'score' && e.kind !== 'ft') this.hear(e.team !== H ? 'them' : e.kind === 'dunk' ? 'dunk' : e.pts === 3 ? 'three' : 'score');
    if (['block', 'steal'].includes(e.k)) this.hear(this.S.pl[e.p].t === H ? e.k : 'them');
    if (e.k === 'foul' && this.S.pl[e.p].t === H) this.hear('foul');
    if (e.k === 'timeout') this.hear('timeout');
    if ((e.k === 'score' && (e.kind === 'dunk' || e.pts === 3)) || e.k === 'block') this.hot = 2.6;
    if (this.open && ['picks', 'stats', 'fantasy'].includes(this.tab) && ['score', 'rebound', 'steal', 'block', 'period', 'timeout'].includes(e.k))
      this.app.day && setTimeout(() => this.draw(), 60);
  }
  update(dt) {
    this.cd = (this.cd || 0) - dt;
    this.hot = (this.hot || 0) - dt;
    this.chT = (this.chT || 0) - dt;
    if ((this.topicT = (this.topicT || 0) - dt) < 0) this.topic = null;
    const o = this.ord,
      s = this.s;
    if (o) {
      o.t += dt / 14;
      const [x, y, z] = s.pos;
      if (o.t > 0.55 && !this.run) {
        // The runner works along the row in front of you.
        const a = (this.run = npc(33, { top: this.app.match.arena.color, cap: this.app.match.arena.color }));
        this.dy = y - (s.seatPick === 'court' ? 0 : 0.4);
        a.at(x + 7, z - 0.8, Math.PI, this.dy);
        a.play('carry', {}, true);
        this.app.match.group.add(a.root);
        this.item = FOOD[o.k](1.5);
        a.root.add(this.item);
        this.item.position.set(0, 1.12, 0.36);
      }
      if (o.t >= 1 && !o.here) {
        o.here = 1;
        this.app.ui.toast(`Your ${o.n.toLowerCase()} is here`, 'good');
        this.draw();
      }
      if (o.t > 2.2) {
        this.app.ui.toast('It went cold');
        this.away();
        this.draw();
      }
      if (this.eta) this.eta.style.width = Math.min(1, o.t) * 100 + '%';
    }
    if (this.run) {
      const [x, , z] = s.pos,
        p = this.run.root.position,
        d = x + 0.75 - p.x;
      p.x += Math.max(-2.2 * dt, Math.min(2.2 * dt, d));
      this.run.yaw = Math.abs(d) > 0.1 ? (d < 0 ? -Math.PI / 2 : Math.PI / 2) : Math.PI * 2;
      p.z = z - 0.8;
      this.run.update(dt);
    }
    if (!this.open) return;
    const t = this.app.match.clk;
    const k = `${t}|${this.app.credits()}|${this.tab}`;
    if (k !== this.hk) {
      this.hk = k;
      this.title.textContent = APPS.find(a => a[0] === this.tab)[2];
      this.info.textContent = `${t}  ·  ${this.app.credits()} cr`;
    }
    // Stick or keys walk the list.
    const y = this.app.input.move.y;
    if (Math.abs(y) > 0.5) {
      if ((this.rep = (this.rep || 0) - dt) <= 0) {
        this.sel += Math.sign(y);
        this.rep = 0.17;
        this.app.audio.click();
        this.mark();
      }
    } else this.rep = 0;
    if (this.cam) this.aimCam();
  }
  aimCam() {
    const c = this.app.finderCam,
      [x, y, z] = this.s.pos,
      b = this.app.match.ball.position;
    if (this.self) {
      if (!this.me) {
        this.me = npc(83, { top: this.app.match.arena.color });
        this.app.match.group.add(this.me.root);
        this.me.root.visible = false;
      }
      const dy = y - (this.s.seatPick === 'court' ? 0 : 0.4);
      this.me.at(x, z, Math.PI, dy);
      this.me.play(this.hot > 0 ? 'jumpjoy' : 'point', {}, true);
      this.me.update(this.app.dt);
      c.position.set(x + 0.35, dy + 1.95, z - 1.5);
      c.lookAt(x - 0.1, dy + 1.5, z);
      c.fov = 48;
    } else {
      c.position.set(x, y + 1.55, z - 0.4);
      V.set(b.x, Math.max(1.1, b.y * 0.6), b.z);
      c.lookAt(V);
      c.fov = 22;
    }
    c.updateProjectionMatrix();
    this.app.finderNote(this.hot > 0 ? 'NOW!' : this.self ? 'SELFIE' : 'LIVE', this.hot > 0, false);
  }
  dispose() {
    this.lens(false);
    this.away();
    this.me?.dispose();
    this.node.remove();
    this.app.ui.root.classList.remove('phone');
  }
}
