// The practice gym menus, and pickup games from one on one to five on five. The rules of a
// pickup game are in Sim.pickup. Mixed into App.
import { h, seg, row, pick } from './ui.js';
import { nick } from './data.js';
import { COURT, RULES, rules } from './courtgames.js';
import { PlayerLive } from './roles.js';
import { load as read, save as write } from './store.js';

const KEY = 'k2-hoopcity-gym';
const btn = (label, onclick, cls = '') => h('button.btn' + cls, { type: 'button', onclick }, label);
const kv = (a, b) => h('div.kv', {}, h('span', {}, a), h('span', {}, String(b)));
const card = (icon, name, text, fn) =>
  h('button.role', { type: 'button', onclick: fn }, h('i', {}, icon), h('b', {}, name), h('em'), h('small', {}, text));
const SIZES = [
  ['1️⃣', 'One on one. Nobody to pass to, nowhere to hide'],
  ['2️⃣', 'Two on two. Screens, cuts and give-and-go'],
  ['3️⃣', 'Three on three. The classic half-court game'],
  ['4️⃣', 'Four on four. Room to run'],
  ['5️⃣', 'Five on five. A full practice game'],
];

export const gymMixin = {
  gymMenu() {
    const game = k => COURT.find(c => c[0] === k),
      cards = L =>
        h(
          'div.roles',
          {},
          L.map(game).map(([k, icon, name, text]) => card(icon, name, text, () => this.practice(k))),
        );
    this.panel(
      'Practice gym',
      'No clock, no crowd. The gym is also open during a game day, upstairs',
      [
        h('h3', {}, 'PIG and HORSE'),
        row(
          'Shots you can call',
          seg(RULES, rules(), v => write(KEY, { ...read(KEY, {}), shots: v }), 'Shots you can call'),
        ),
        cards(['pig', 'horse']),
        h('h3', {}, 'Pickup games'),
        h(
          'div.roles',
          {},
          SIZES.map(([icon, text], i) => card(icon, `${i + 1} on ${i + 1}`, text, () => this.pickupMenu(i + 1))),
        ),
        h('h3', {}, 'More games'),
        cards(['world', 'knock', '21']),
        h('h3', {}, 'Training'),
        h(
          'div.roles',
          {},
          card('🎯', 'Skills drills', 'Shooting rack, passing, defense, free throws', () => this.practice()),
          card(...game('shoot').slice(1), () => this.practice('shoot')),
        ),
      ],
      null,
      { cls: 'wide' },
    );
  },
  pickupMenu(size) {
    const c = (this.pk = { n: 1, court: 'half', target: 11, me: 0, foe: 0, control: 'one', who: 'solo', ...read(KEY, {}).pick });
    if (size) {
      c.n = size;
      c.court = size > 4 ? 'full' : 'half';
    }
    const body = h('div'),
      mine = this.rosters[this.sel.mine],
      them = this.rosters[this.sel.opp],
      names = L => L.map((p, i) => [i, `${p.name}, ${p.pos}`]),
      pads = () => this.input.pads().length;
    const draw = () =>
      body.replaceChildren(
        row(
          'Players a side',
          seg(
            [1, 2, 3, 4, 5].map(n => [n, `${n}v${n}`]),
            c.n,
            n => {
              c.n = n;
              if (n < 4) c.court = 'half';
              if (n < 2 && c.who === 'with') c.who = 'solo';
              draw();
            },
            'Players a side',
          ),
        ),
        c.n > 3
          ? row(
              'Court',
              seg(
                [
                  ['half', 'Half court'],
                  ['full', 'Full court'],
                ],
                c.court,
                v => (c.court = v),
              ),
            )
          : '',
        row(
          'First to',
          seg(
            [7, 11, 21].map(n => [n, String(n)]),
            c.target,
            v => (c.target = v),
          ),
        ),
        row(
          'You play as',
          pick(names(mine), c.me, v => (c.me = +v)),
        ),
        row(
          c.n > 1 ? 'Their best player' : 'Against',
          pick(names(them), c.foe, v => (c.foe = +v)),
        ),
        c.n > 1 && c.who === 'solo'
          ? row(
              'You control',
              seg(
                [
                  ['one', 'Just you'],
                  ['team', 'Whoever has the ball'],
                ],
                c.control,
                v => (c.control = v),
              ),
            )
          : '',
        row(
          'Second player',
          seg([['solo', 'Nobody'], ['versus', 'Against me'], ...(c.n > 1 ? [['with', 'On my team']] : [])], c.who, v => ((c.who = v), draw())),
        ),
        h(
          'p',
          {},
          c.who === 'solo'
            ? `${nick(this.sel.mine)} against ${nick(this.sel.opp)}. Ones and twos, call your own fouls${c.court === 'half' ? ', and clear it past the arc when you win the ball' : ''}.`
            : pads()
              ? 'Player two uses the controller or linked phone.'
              : 'Player two uses the arrow keys, Enter to shoot, / to pass. A controller or a linked phone works too.',
        ),
      );
    draw();
    this.panel(
      'Pickup game',
      'Empty arena, one ball, first to the number',
      body,
      [
        btn('Change clubs', () => this.clubs(() => (this.home(), this.playMenu(), this.pickupMenu()))),
        btn('Link a phone', () => this.phoneLink()),
        btn('Check ball', () => this.startPickup(), '.cta'),
      ],
      { cls: 'slim' },
    );
  },
  startPickup() {
    const c = this.pk;
    write(KEY, { ...read(KEY, {}), pick: c });
    this.startEvent({ type: 'pickup' }, () => {
      const s = this.sim,
        two = { versus: 'versus', with: 'coop' }[c.who];
      // Morning light, empty seats, no officials.
      this.day.fill = 0;
      this.match.arena.setFill(0);
      this.match.showRefs = false;
      this.day.live = true;
      this.day.two = two;
      this.ui.root.classList.toggle('duo', !!two);
      if (two) {
        this.input.second = this.input.pads().length ? 'pad' : 'kb';
        s.joinSecond(two);
      }
      s.o.lock = !two && (c.control === 'one' || c.n === 1) ? 0 : null;
      s.pickup({ n: c.n, half: c.court === 'half', target: c.target, me: c.me, foe: c.foe });
      this.match.cutTo = 1;
      this.beginShift(new PlayerLive(this, 'live2'), 'player');
      this.ui.big(`${c.n} on ${c.n}`, `First to ${c.target}. ${s.S.poss ? 'Their ball' : 'Your ball'}`, 1900);
    });
  },
  pickupDone() {
    const c = this.pk,
      [a, b] = this.sim.S.score,
      won = a > b,
      B = this.sim.box(0).filter(p => p.fga || p.reb || p.ast || p.stl || p.blk || p.pts),
      last = p => p.p.name.split(' ').pop(),
      leave = () => this.goHome().then(() => this.gymMenu());
    this.clearShift();
    won ? this.audio.ok() : this.audio.aww();
    this.panel(
      c.who === 'versus' ? `Player ${won ? 'one' : 'two'} wins` : won ? 'You win' : 'They win',
      `${c.n} on ${c.n}, first to ${c.target}`,
      [
        h('div.final', {}, h('div', {}, nick(this.sel.mine)), h('b', {}, `${a}–${b}`), h('div', {}, nick(this.sel.opp))),
        ...B.map(p => kv(last(p), `${p.pts} pts, ${p.fgm} of ${p.fga}, ${p.reb} reb, ${p.ast} ast`)),
      ],
      [
        btn('Gym menu', leave),
        btn('Change the game', () => this.goHome().then(() => this.pickupMenu())),
        btn('Run it back', () => this.startPickup(), '.cta'),
      ],
      { cls: 'slim', x: false, back: leave },
    );
  },
};
