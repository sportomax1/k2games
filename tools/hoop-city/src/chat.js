// What people around you are saying. Fans, staff, players and whole sections: short
// bubbles over heads, picked from who is near the camera and what the game is doing.
import { leaveLine } from './vibe.js';
import * as T from 'three';
import { h } from './ui.js';
import { everyone } from './people.js';
import { nick } from './data.js';
import { V, pickOne } from './shift.js';

const FAN = {
  up: ['We cannot lose tonight', 'Start the bus for them', 'Best seats we ever had', 'I told you. I told everybody', 'Book the parade'],
  down: ['Plenty of time left', 'Somebody get a stop', 'My lucky socks are not working', 'I can’t look', 'One stop. That’s all'],
  close: ['My heart can’t take this', 'Who has the last shot?', 'Nobody sit down', 'This is the one', 'I have no voice left'],
  pre: ['Is this our gate?', 'We are so early', 'Did you bring the tickets?', 'First game ever!', 'Smell that popcorn', 'Go %n!'],
  half: ['Who wants nachos?', 'Longest line I ever saw', 'Meet you back at the seats', 'That first half, though'],
  post: ['What a game', 'Where did we park?', 'Same time next week?', 'I’m never missing one again'],
  any: [
    'Go %n!',
    'Two hot dogs, please',
    'Is that Rex Calloway?',
    'Look, we’re on the big screen!',
    'Save my seat',
    'Selfie?',
    'I love this place',
    'Check my fantasy team',
  ],
};
const STAFF = [
  'Right this way',
  'Need a hand?',
  'Busy one tonight',
  'Copy that',
  'Enjoy the game',
  'On my way',
  'Watch your step',
  'Break in ten',
  'Section 112 is covered',
  'Full house. Love it',
];
const FLOOR = ['Switch!', 'Mine!', 'Screen left', 'Help side!', 'Push it!', 'Box out', 'I’m open', 'Good look', 'Talk to me'];
const COACH = ['Hands up!', 'Move the ball', 'Next one!', 'Get back, get back', 'That’s the read'];
const CHANT = {
  d: ['DE-FENSE!', 'DE-FENSE!', '👏 👏', 'DE-FENSE!'],
  go: ['LET’S GO, %n!', '👏👏 👏👏👏', 'LET’S GO, %n!'],
  noise: ['LOUDER!', 'WOOOO!', 'MAKE SOME NOISE!'],
  score: ['YES!', 'LET’S GO!', 'Did you see that?', 'BANG!', 'WOW!'],
  three: ['SPLASH!', 'From way out there!', 'THREEEE!'],
  dunk: ['OHHHH!', 'On the poster!', 'Oh my goodness!'],
  them: ['Come on!', 'Who had that one?', 'Booo!', 'Shake it off'],
  foul: ['What?!', 'Ref! Come on!', 'All ball!'],
};
const CREW = /^(room|stall|mate|maint|mover|vendor|seller|clean|bartender|guard|men|usher|hype)/;
export class Chat {
  constructor(app) {
    this.app = app;
    this.box = h('div.talk', { 'aria-hidden': 'true' });
    app.ui.root.insertBefore(this.box, app.ui.root.firstChild);
    this.L = [];
    this.t = 1;
    this.ct = 9;
    this.P = new T.Vector3();
  }
  get rate() {
    return { lively: 1.5, normal: 0.9, off: 0 }[this.app.opt.thoughts] ?? 0.9;
  }
  // Somebody near the camera, in view, who has not just spoken.
  near() {
    const cam = this.app.stage.camera,
      L = [];
    for (const a of everyone) {
      if (a.hush > this.app.time || a === this.app.act?.me) continue;
      let o = a.root;
      if (!o.parent) continue;
      while (o && o.visible) ((this.top = o), (o = o.parent));
      if (o || this.top !== this.app.stage.scene) continue;
      a.root.getWorldPosition(this.P);
      const d = this.P.distanceTo(cam.position);
      if (d < 2.6 || d > 17 || !this.seen(this.P.setY(this.P.y + 1.8))) continue;
      L.push(a);
    }
    return L;
  }
  seen(p) {
    V.copy(p).project(this.app.stage.camera);
    return V.z < 1 && Math.abs(V.x) < 0.82 && V.y < 0.62 && V.y > -0.55;
  }
  // Seats close enough to read somebody's lips.
  seat() {
    if ((this.app.match.arena.fill ?? 1) < 0.05) return null;
    const m = this.app.match;
    if (this.app.venue || !m?.arena.seats) return null;
    for (let i = 0; i < 26; i++) {
      const s = pickOne(m.arena.seats);
      if (!(s.occupied < m.arena.fill * 0.9)) continue;
      this.P.set(s.x, s.y + 1.05, s.z);
      const d = this.P.distanceTo(this.app.stage.camera.position);
      if (d > 3 && d < 24 && this.seen(this.P)) return this.P.clone();
    }
    return null;
  }
  words(a) {
    const app = this.app,
      S = app.sim.S,
      o = a?.h.o,
      ph = app.phase;
    if (o?.outfit === 'suit') return pickOne(app.venue ? STAFF : COACH);
    if (o?.bottom === 0x15171c) return pickOne(['Five, six, seven, eight!', 'Big finish!', 'Smile!', 'Again, from the top']);
    if (o?.uniform)
      return S.phase === 'live' && !app.venue
        ? pickOne(FLOOR)
        : pickOne(['Loose. Feeling good', 'Let’s get this one', 'Water, please', 'Good look, keep shooting']);
    if (o && (o.stripe || CREW.test(o.cache || ''))) return o.stripe ? pickOne(['Play on', 'Watch the hands', 'Clean']) : pickOne(STAFF);
    if (app.vibe.leaving && Math.random() < 0.6) return leaveLine(app, app.vibe.margin > 0);
    if (Math.random() < 0.35) return pickOne(FAN.any);
    if (FAN[ph]) return pickOne(FAN[ph]);
    const H = app.match.homeT,
      d = S.score[H] - S.score[1 - H];
    return pickOne(FAN[d > 7 ? 'up' : d < -7 ? 'down' : 'close']);
  }
  // Not something somebody else said a moment ago.
  fresh(a) {
    const old = (this.old ??= []);
    let w = this.words(a);
    for (let i = 0; i < 5 && old.includes(w); i++) w = this.words(a);
    old.push(w);
    if (old.length > 8) old.shift();
    return w;
  }
  say(a, p, text, big) {
    if (this.L.length > 4) return;
    const n = h('div' + (big ? '.loud' : ''), {}, text.replace('%n', big ? nick(this.app.sel.home).toUpperCase() : nick(this.app.sel.home)));
    this.box.append(n);
    this.L.push({ a, p, n, t: big ? 1.7 : 2.1 + text.length * 0.045 });
    if (a) a.hush = this.app.time + 12;
  }
  // The same words from several places in the stands.
  shout(text, n = 3) {
    if (!this.rate || this.busy()) return;
    for (let i = 0; i < n; i++) {
      const p = this.seat();
      if (p) setTimeout(() => !this.busy() && this.say(null, p, text, 1), i * 240);
    }
    this.t = 2;
  }
  // Something you typed yourself: always shown, whatever the setting for everyone else.
  mine(a, text, second) {
    this.L = this.L.filter(q => !(q.me && q.me === (second ? 2 : 1)) || (q.n.remove(), false));
    const n = h('div.mine', {}, text);
    this.box.append(n);
    this.L.push({ a, n, me: second ? 2 : 1, t: 2.6 + text.length * 0.07 });
  }
  // A whole section at once.
  chant(k, n = 3) {
    if (!this.rate || this.busy()) return;
    const L = CHANT[k];
    for (let i = 0; i < n; i++) {
      const p = this.seat();
      if (p) setTimeout(() => !this.busy() && this.say(null, p, k === 'd' || k === 'go' ? L[i % L.length] : pickOne(L), 1), i * 260);
    }
    this.t = 2;
  }
  busy() {
    const a = this.app;
    return !a.shift || a.mode === 'home' || a.ui.modal || a.intro || a.photo || a.match?.rep || a.shift.mini || a.shift.qm || a.act?.sub?.m;
  }
  event(e) {
    const a = this.app,
      H = a.match.homeT,
      mine = e.team === H;
    if (e.k === 'score' && e.kind !== 'ft') this.chant(!mine ? 'them' : e.kind === 'dunk' ? 'dunk' : e.pts === 3 ? 'three' : 'score', mine ? 3 : 1);
    if (e.k === 'foul' && a.sim.S.pl[e.p]?.t === H) this.chant('foul', 1);
    if (e.k === 'timeout') this.chant('noise', 2);
  }
  tick(dt) {
    const on = !this.busy(),
      cam = this.app.stage.camera;
    this.box.hidden = !on;
    if (!on) {
      if (this.L.length) this.L.splice(0).forEach(q => q.n.remove());
      return;
    }
    const S = this.app.sim.S;
    if (this.rate && (this.t -= dt) < 0) {
      this.t = (1.6 + Math.random() * 2.4) / this.rate;
      const L = this.near();
      if (L.length && this.L.length < 4) {
        const a = pickOne(L);
        this.say(a, null, this.fresh(a));
      } else {
        const p = this.seat();
        if (p) this.say(null, p, this.fresh());
      }
    }
    // Chants build on defense and when it is close, louder in a full house.
    if (this.rate && (this.ct -= dt * (0.6 + (this.app.match.arena.fill || 0.8) * 0.5)) < 0 && this.app.day.live && S.phase === 'live') {
      this.ct = (15 + Math.random() * 12) * (1.7 - this.app.vibe.e);
      // Nobody chants in a flat building.
      if (this.app.vibe.e < 0.26) return;
      const d = S.poss !== this.app.match.homeT;
      this.chant(d ? 'd' : 'go', 4);
      this.app.match.arena.cheer(0.55, 1.6);
      if (!this.app.venue) [0, 0.26].forEach((t, i) => this.app.audio.tone(i ? 165 : 196, 0.2, { type: 'sawtooth', v: 0.035, at: t }));
    }
    const W = innerWidth,
      Hh = innerHeight,
      up = [];
    this.L = this.L.filter(q => {
      if (q.me && !q.a) this.P.set(0, -0.42, 0.5).unproject(cam);
      else if (q.a) (q.a.root.getWorldPosition(this.P), (this.P.y += q.a.a.seated ? 1.55 : 2.02));
      else this.P.copy(q.p);
      V.copy(this.P).project(cam);
      if (q.me) {
        // Your own words stay on the screen even when your head is off it.
        if ((q.t -= dt) < 0 || (q.a && !q.a.root.parent)) return (q.n.remove(), false);
        const k = V.z > 1 ? -1 : 1;
        V.x = Math.max(-0.8, Math.min(0.8, V.x * k));
        V.y = V.z > 1 ? -0.5 : Math.max(-0.5, Math.min(0.56, V.y));
      } else if ((q.t -= dt) < 0 || V.z > 1 || Math.abs(V.x) > 0.95 || V.y > 0.72 || V.y < -0.7 || (q.a && !q.a.root.parent))
        return (q.n.remove(), false);
      const x = ((V.x + 1) * W) / 2;
      let y = ((1 - V.y) * Hh) / 2;
      // Two people side by side: stack what they say.
      for (const o of up) if (Math.abs(o[0] - x) < 170 && Math.abs(o[1] - y) < 42) y = o[1] - 42;
      up.push([x, y]);
      q.n.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      q.n.classList.toggle('out', q.t < 0.25);
      return true;
    });
  }
}
