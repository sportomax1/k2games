// What there is to do on the way round the building: the counters on both concourses, the
// doors in the outer walls, the elevators, and the famous faces at courtside.
import { STANDS, KIOSKS, PLACES } from './concourse.js';
import { SKY, LIFTS } from './ring.js';
import { FLOORS } from './places.js';
import { Ask, Fitting, YardToss, holdable, facePaint } from './fun.js';
import { CourtGame, COURT } from './courtgames.js';
import { STARS } from './stars.js';
import { pickOne } from './shift.js';

const pay = (w, n) => {
  if (w.app.credits() < n) return (w.ui.toast(`That costs ${n} credits`, 'bad'), false);
  w.app.setCredits(w.app.credits() - n);
  w.au.cash();
  return true;
};
const TINT = [
  ['Red', 0xd23a2e],
  ['Gold', 0xf2b53a],
  ['White', 0xf4f4f4],
];
// name, price, the thing you carry
const MERCH = [
  ['Foam finger', 15, 'finger'],
  ['Pennant', 10, 'pennant'],
  ['Basketball', 25, 'ball'],
];
const WORDS = ['DE-FENSE', 'WE ARE #1', 'HI MOM'];
const COUNTER = {
  merch: (w, s) =>
    w.ask(
      {
        k: 'pick',
        title: 'Merch cart',
        card: MERCH.map(([a, b]) => [a, b + ' cr']),
        opts: [...MERCH.map(m => m[0]), 'Not today'],
      },
      (_, i) => {
        const m = MERCH[i];
        if (!m || !pay(w, m[1])) return;
        w.carry(holdable[m[2]](w.m.arena.color), 0.02);
        w.after(30, () => w.load && w.carry(null));
        w.happy(m[0] + ': looking the part');
      },
    ),
  bar(w) {
    const d = w.app.day,
      go = () =>
        w.ask(
          {
            k: 'pick',
            title: 'What can I get you?',
            card: [
              ['Wristband', d.band === 1 ? 'Over 21' : 'Soft drinks only'],
              ['Drinks so far', String(d.drinks || 0)],
            ],
            opts: d.band === 1 ? ['Draft', 'Cider', 'Soda', 'Water'] : ['Soda', 'Lemonade', 'Water'],
          },
          (_, i) => {
            if (i == null) return;
            const hard = d.band === 1 && i < 2;
            if (hard && (d.drinks || 0) >= 2) return (w.ui.toast('“That is two. Here is a water instead, on the house”'), w.eat('soda'));
            if (!pay(w, 8)) return;
            if (hard) d.drinks = (d.drinks || 0) + 1;
            w.eat('soda');
          },
        );
    if (d.band) return go();
    w.ask(
      {
        k: 'pick',
        title: '“Can I see some ID?”',
        card: [
          ['House rule', '21 and over for the taps'],
          ['Everyone else', 'Soda and lemonade'],
        ],
        opts: ['Show ID', 'Just a soda'],
      },
      (_, i) => {
        if (i == null) return;
        d.band = i ? 2 : 1;
        w.act('ticket', 0.8);
        w.ui.toast(i ? '“Soft drinks it is”' : '“All good. Wristband on”', 'good');
        w.after(0.9, go);
      },
    );
  },
  paint: w =>
    w.ask(
      { k: 'pick', title: 'Which colors?', card: [['Face paint', 'Free on game night']], opts: ['Team colors', ...TINT.map(q => q[0])] },
      (_, i) => {
        if (i == null) return;
        facePaint(w.me.h, i ? TINT[i - 1][1] : w.m.arena.color);
        w.app.day.paint = i ? TINT[i - 1][1] : w.m.arena.color;
        w.happy('Game face: on');
      },
    ),
  signs: w =>
    w.ask({ k: 'pick', title: 'What does it say?', card: [['Then', 'Hold it up in the stands']], opts: WORDS }, (_, i) => {
      if (i == null) return;
      w.carry(holdable.sign(w.m.arena.color, WORDS[i]), 0.05);
      w.sign1 = WORDS[i];
      w.ui.toast('Take it into the stands and wave it when play stops', 'good');
    }),
  info: w =>
    w.ask(
      {
        k: 'pick',
        title: 'Guest services',
        card: [
          ['Restaurant, gym', 'Upper concourse'],
          ['Suites, rooftop', 'Any elevator'],
          ['Band', 'Event plaza, before tip'],
        ],
        opts: ['It is my first game', 'Put my name up', 'Just looking'],
      },
      (_, i) => {
        if (i === 0) w.happy('First-game certificate, signed and stamped');
        if (i === 1) {
          w.m.arena.board({ big: 'WELCOME', line: 'SECTION ' + (101 + Math.floor(Math.random() * 24)) });
          w.happy('Look up at the big screen');
        }
      },
    ),
  kids: w =>
    w.ask(
      {
        k: 'seq',
        title: 'Beat the coach: copy the moves',
        moves: ['Left', 'Right', 'Jump', 'Spin'],
        poses: ['point', 'pointdir', 'jumpjoy', 'spin'],
        n: 6,
        t: 9,
      },
      ok => {
        if (!ok) return w.ui.toast('The kids are laughing. Nicely');
        w.app.setCredits(w.app.credits() + 5);
        w.happy('Coach beaten: 5 credits');
      },
    ),
  wc(w) {
    // Straight in and straight out again: a fade, and you feel better.
    w.busy = 1;
    w.app.fade(() => w.after(0.1, () => {}));
    setTimeout(() => {
      if (w.gone) return;
      w.busy = 0;
      w.happy('Much better. Hands washed');
    }, 900);
  },
  pop: w => w.buy('popcorn'),
  grill: w => w.buy(),
  scoops: w => w.buy('icecream'),
};
const LABEL = {
  merch: 'Look at the merch',
  bar: 'Order a drink',
  paint: 'Get your face painted',
  signs: 'Make a sign',
  info: 'Ask a question',
  kids: 'Play beat the coach',
  wc: 'Use the restroom',
  pop: 'Buy popcorn',
  grill: 'Buy a snack',
  scoops: 'Buy ice cream',
};
export const isCounter = k => !!COUNTER[k];

// Everything on the outer walls, added to World.doors().
export function outside(w) {
  for (const [L, lv] of [
    [KIOSKS, 'hall'],
    [STANDS.filter(s => COUNTER[s.k]), 'up'],
  ])
    for (const s of L) {
      const n = () => w.stalls.ahead(s),
        ok = () => !w.busy && !w.sub && !(w.load && ['pop', 'grill', 'scoops', 'merch', 'signs'].includes(s.k));
      w.put(lv, lv === 'hall' ? 22.7 : SKY.lim - 0.2, s.i, 0, {
        r: 1.6,
        y: 2,
        stall: s,
        label: () => (!ok() ? null : n() ? `Hold to wait in line: ${n()} ahead` : LABEL[s.k]),
        tap: () => COUNTER[s.k](w, s),
        // Lines move. Stand in this one and you get your turn.
        hold: () => (n() ? { t: 0.9 + n() * 0.8, pose: 'phone', done: () => COUNTER[s.k](w, s) } : null),
      });
    }
  for (const p of PLACES) {
    const hall = p.lv === 'hall';
    w.put(p.lv, hall ? 23.5 : SKY.lim - 0.2, p.i, 0, { r: 1.6, y: 2.1, to: p.to, ...w.men.door(p.to, 20 + PLACES.indexOf(p)) });
  }
  for (const i of LIFTS)
    for (const lv of ['hall', 'up'])
      w.put(lv, lv === 'hall' ? 23.3 : SKY.lim - 0.2, i, 0, {
        r: 1.4,
        y: 2.3,
        lift: 1,
        label: () => (w.busy ? null : 'Take the elevator'),
        tap: () => w.lift(i),
      });
  // Courtside. They will pose with you when the ball is dead.
  w.m.life?.stars.forEach((q, k) =>
    w.spot({
      lv: 'bowl',
      x: q.x + Math.sin(q.yaw) * 0.75,
      z: q.z + Math.cos(q.yaw) * 0.75,
      gy: 0,
      r: 1.15,
      y: 1.9,
      star: k,
      label: () => (w.busy || w.sub || w.empty ? null : w.app.day['met' + q.i] ? `${q.name} waves` : `Ask ${q.name} for a selfie`),
      tap: () => {
        q.a.play('wave');
        q.say = 1.4;
      },
      hold: () => {
        if (w.app.day['met' + q.i]) return null;
        if (w.live && w.S.phase === 'live') return (void w.ui.toast(`${q.name}: “After this play”`), { t: 0.3, done() {} });
        return {
          t: 1.1,
          green: 1,
          at: 0.78,
          w: 0.12,
          pose: 'phone',
          done: (p, ok) => {
            if (!ok) return w.ui.toast('Blurry. Try again', 'bad');
            w.app.day['met' + q.i] = 1;
            q.a.play('wave');
            q.say = 2;
            w.au.tone(1200, 0.05, { v: 0.2 });
            w.happy(STARS[q.i][3]);
          },
        };
      },
    }),
  );
}

// ---- inside the rooms ------------------------------------------------------------------
const MENU = [
  ['Burger and fries', 20, 'burger'],
  ['Nachos to share', 15, 'nachos'],
  ['Pretzel bites', 12, 'pretzel'],
];
export const orderFood = w =>
  w.ask(
    { k: 'pick', title: 'Tonight at The Baseline', card: MENU.map(([a, b]) => [a, b + ' cr']), opts: [...MENU.map(m => m[0]), 'Just the bill'] },
    (_, i) => {
      const m = MENU[i];
      if (!m || !pay(w, m[1])) return;
      w.ui.toast('“Coming right up”');
      w.after(2.4, () => w.v && w.eat(m[2]));
    },
  );
export const drink = w => COUNTER.bar(w);
export const tryOn = w => {
  if (w.me.h.o.outfit !== 'casual') return w.ui.toast('Not over the work clothes: come back when you are off');
  w.play1(new Fitting(w, [-8.6, -7.4]));
};
export const yard = (w, o) =>
  w.play1(
    new YardToss(w, o, (t, won) => {
      w.act(won ? 'fistpump' : 'clap', 1);
      w.ui.big(won ? 'Winner' : 'Good game', t, 1900);
      if (won) w.app.setCredits(w.app.credits() + 5);
      w.fun = (w.fun || 0) + 1;
    }),
  );
export function tower(w) {
  const v = w.v,
    n = (v.pulled = v.pulled || 0);
  w.ask({ k: 'steer', title: n ? `Block ${n + 1}: easy does it` : 'Slide a block out, slowly', hold: 1.5 + n * 0.35, t: 14 }, ok => {
    v.pull(n, ok);
    if (ok) {
      v.pulled++;
      w.au.ok();
      w.ui.toast(n < 3 ? 'Still standing' : 'How is it still standing?', 'good');
      return;
    }
    v.pulled = 0;
    w.au.boom();
    w.ui.big('Timber!', n ? `${n} block${n > 1 ? 's' : ''} before it went` : 'First block, too', 1700);
    w.after(2.5, () => v.b && v.stack());
  });
}
// Pick a game, any game. The ball rack is for shooting on your own.
export const court = (w, kind) => {
  const go = k =>
    w.play1(
      new CourtGame(w, w.v, k, (won, g) => {
        w.play1(null);
        if (won) w.app.setCredits(w.app.credits() + 10);
        w.fun = (w.fun || 0) + 1;
        if (won != null) w.ui.toast(won ? 'You win 10 credits' : 'Run it back?', won ? 'good' : '');
        else if (g.shots) w.ui.toast(`${g.made} of ${g.shots}`);
      }),
    );
  if (kind) return go(kind);
  w.pickGame = COURT.slice(1).map(([k, icon, label]) => ({ icon, label, go: () => go(k) }));
};
export const pep = w => {
  const L = ['Defense', 'Boards', 'Tempo', 'Together'];
  w.ask(
    { k: 'seq', title: 'Draw up the play', moves: ['Screen', 'Cut', 'Pass', 'Shoot'], poses: ['point', 'pointdir', 'highfive', 'point'], n: 4 },
    ok => (ok ? w.happy(`“${pickOne(L)} on three!”`) : w.ui.toast('“Wait, who sets the screen?”')),
  );
};

// ---- the elevator ---------------------------------------------------------------------
const PASS = 20;
export class Ride {
  constructor(w, from) {
    Object.assign(this, { w, at: from, to: from, t: 0 });
    w.v.open(0);
    w.v.show(FLOORS[from][0], from);
  }
  menu() {
    return this.go
      ? null
      : FLOORS.map(([k, label], i) => ({
          icon: k,
          label,
          on: i === this.at,
          sub:
            i === this.at ? 'You are here' : this.w.floor1() === i ? 'Go here' : this.w.men.stops(FLOORS[i][2]) ? `Pass: ${PASS} credits` : undefined,
        }));
  }
  pick(i) {
    if (this.go || !FLOORS[i]) return;
    const w = this.w,
      room = FLOORS[i][2];
    if (w.men.stops(room)) {
      // The button for the private floor wants a pass. The front desk sells them for the night.
      if (w.app.credits() < PASS) return (w.au.bad(), w.ui.toast(`Level 3 is private. A suite pass is ${PASS} credits`, 'bad'));
      w.app.setCredits(w.app.credits() - PASS);
      w.app.day.suite = 1;
      w.men.pass[room] = 2;
      w.au.cash();
      w.ui.toast('Suite pass for the night. Enjoy level 3', 'good');
    } else w.au.click();
    this.to = i;
    this.go = 1;
    this.t = 0;
    this.T = i === this.at ? 0.3 : 0.9 + Math.abs(i - this.at) * 0.75;
    w.after?.(this.T, () => w.au.ding());
    if (!this.hi && Math.random() < 0.5)
      w.ui.toast(
        pickOne(['“Going up?”', '“Heard the kitchen has new nachos”', '“Is that Vera Valentine down there?”', '“What section are you in?”']),
      );
    this.hi = 1;
  }
  tick(dt) {
    const w = this.w;
    if (this.go) {
      this.t += dt;
      const u = Math.min(1, this.t / this.T),
        f = Math.round(this.at + (this.to - this.at) * u);
      w.v.show(FLOORS[f][0] + (u < 1 && this.to !== this.at ? (this.to > this.at ? ' ▲' : ' ▼') : ''), this.to);
      // You feel it set off, hum along and settle.
      w.lean =
        w.app.opt.calm || this.to === this.at ? 0 : Math.sin(this.t * 22) * 0.004 - Math.sin(u * Math.PI * 2) * 0.07 * Math.sign(this.to - this.at);
      if (u >= 1) {
        this.at = this.to;
        this.go = 0;
        w.lean = 0;
        w.app.input.feel('tick');
        this.k = 0.01;
        w.au.tone(880, 0.14, { v: 0.14 });
        w.ui.toast(FLOORS[this.at][1]);
      }
    }
    if (this.k) w.v.open((this.k = Math.min(1, this.k + dt * 2.2)));
    this.open = this.k >= 0.9;
  }
}
export { Ask };
