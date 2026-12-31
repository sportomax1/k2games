// The voices of the game: play-by-play, color commentary and the public address announcer.
// They are the voices built into the browser or phone, so how human they sound depends on the device.
import { teams } from './data.js';

const V = {
  // {n} scorer, {a} passer, {d} defender, {t} team
  rise: ['{n} pulls up from deep...', '{n}, for three...', 'Open look for {n}...', '{n} lets it fly...', 'Here is {n}, from way out...'],
  step: ['{n}, stepback...', '{n} steps back, fires...', 'Creates the space, {n}...'],
  three: [
    'Got it! {n}, from three!',
    '{n} buries the three!',
    'Bang! {n}, from downtown!',
    'It is good! Three for {n}!',
    '{n} knocks it down!',
    'Splash! {n}!',
  ],
  deep: ['From the parking lot! {n}!', 'Oh my! {n}, from way downtown!', 'Are you kidding me? {n}, from the logo!'],
  dunk: ['{n} throws it down!', '{n}, with authority!', 'Slammed home by {n}!', '{n}, all the way... oh, what a finish!', '{n} hammers it home!'],
  fancy: ['Oh! A {s} by {n}!', '{n}, with the {s}!', 'Look at that! The {s}, from {n}!'],
  oop: ['Lob it up... {n} slams it down!', 'Alley-oop! {a} to {n}!', '{a}, up high... {n} finishes!'],
  poster: ['Oh! {n}, right on top of {d}!', '{n} puts {d} on a poster!', '{d} went up, and {n} went right through!', 'Look out below! {n} over {d}!'],
  ankle: ['{d} is on the floor! {n} broke those ankles!', 'Oh! {n} just dropped {d}!', '{d} slips! {n} with the handle!'],
  chase: ['{n}, from behind! What a block!', 'Chased it down! {n}, off the glass!', 'Out of nowhere! {n} with the chase-down!'],
  block: ['Blocked by {n}!', 'Rejected! {n}!', '{n} sends it back!', 'Not in here! {n}!'],
  steal: ['Stolen by {n}!', 'Picked off, {n}!', '{n} takes it away!'],
  layup: ['{n}, lays it in.', 'Good, by {n}.', '{n} gets to the rim, and scores.', 'Nice finish, {n}.', '{n} with two.'],
  euro: ['Euro step, {n}, good!', '{n}, side to side, and in!'],
  floater: ['The floater, by {n}, drops!', '{n} floats it up, and in.'],
  reverse: ['{n}, on the reverse!', 'Up and under, {n}!'],
  jump: ['{n}, from mid-range. Good.', '{n} hits the jumper.', 'That one falls, for {n}.', '{n}, pulls up... yes.'],
  fade: ['Fading away... {n}! Got it!', '{n}, falling back, and in!'],
  miss: ['Off the mark.', 'No good.', 'It rims out.', 'Will not go.', 'Short, off the iron.'],
  air: ['Air ball!', 'Did not touch a thing.'],
  buzzer: ['At the buzzer... yes! {n}! At the horn!', 'It is good! {n}, at the buzzer! Unbelievable!'],
  hot: ['{n} is heating up!'],
  fire: ['{n} is on fire!', '{n} cannot miss tonight!'],
  foul: ['Foul called on {n}.', 'Whistle. {n} gets the foul.'],
  shotclock: ['Shot clock violation!'],
  tie: ['We are all tied up, at {x}.'],
  lead: ['{t} take the lead, {x} to {y}.'],
  // the analyst, after the play
  cThree: ['You cannot give a shooter that much room.', 'Feet set, hand high, pure.', 'Great rhythm on that shot.', 'That is what spacing gets you.'],
  cDunk: [
    'That will wake up the building.',
    'Nobody rotated. You have to help there.',
    'You can feel that one up here.',
    'That is a grown-up finish.',
  ],
  cPoster: [
    'I would not want to see that replay, if I were {d}.',
    'Good for {d} for trying. That is going to be on every phone tonight.',
    'Oh my goodness. Show me that again.',
  ],
  cAnkle: ['That is just mean.', 'Sold it with the shoulders, and it was over.', 'Somebody check on {d}.'],
  cBlock: ['Great timing. Never gave up on the play.', 'That is all heart, right there.', 'That was read all the way.'],
  cSteal: ['Lazy pass, and they made them pay.', 'Active hands. You love to see it.'],
  cLay: ['Great body control.', 'Got the defender leaning.', 'Too easy, down the lane.'],
  cJump: ['Good balance on that one.', 'You have to respect that jumper.', 'Got to that spot and rose up.'],
  // the arena
  pThree: ['{n}! For three!', 'Three points! {n}!'],
  pDunk: ['{n}!', 'Slam dunk! {n}!'],
  pFoul: ['Personal foul. {n}.'],
  pTime: ['Timeout on the floor.'],
  pSub: ['Now entering the game for {t}. {n}.'],
};
const STYLE = {
  windmill: 'windmill',
  tomahawk: 'tomahawk',
  360: 'three sixty',
  reverse: 'reverse slam',
  cradle: 'rock the cradle',
  legs: 'between the legs slam',
};
const WHO = {
  pbp: { rate: 1.14, pitch: 1.0, v: 1 },
  color: { rate: 1.02, pitch: 0.86, v: 0.92 },
  pa: { rate: 0.88, pitch: 0.72, v: 0.85 },
};

const clubName = t => teams[t][1];

export class Comms {
  constructor(app) {
    this.app = app;
    this.q = [];
    this.used = {};
    this.t = 0;
    this.last = -9;
    this.lead = null;
  }
  get on() {
    const A = this.app.audio;
    return A.voice && A.on && !!window.speechSynthesis;
  }
  // The most natural English voices on this device, a different one for each job when there are enough.
  cast() {
    const all = speechSynthesis.getVoices();
    if (this.voices && this.n === all.length) return this.voices;
    this.n = all.length;
    const mark = v =>
      (/natural|neural|premium|enhanced/i.test(v.name) ? 8 : 0) +
      (/online|google|siri/i.test(v.name) ? 4 : 0) +
      (/^en[-_]us/i.test(v.lang) ? 2 : 0) -
      (/espeak|compact|novelty|albert|bad news|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy/i.test(
        v.name,
      )
        ? 12
        : 0);
    const L = all.filter(v => /^en/i.test(v.lang)).sort((a, b) => mark(b) - mark(a)),
      good = L.filter(v => mark(v) >= mark(L[0]) - 6);
    return (this.voices = { pbp: good[0], color: good[1] || good[0], pa: good[2] || good[0] });
  }
  line(k, o = {}) {
    const L = V[k];
    let i = Math.floor(Math.random() * L.length);
    if (i === this.used[k]) i = (i + 1) % L.length;
    this.used[k] = i;
    return L[i].replace(/\{(\w)\}/g, (_, c) => o[c] ?? '');
  }
  // pri: 0 filler, 1 a play, 2 a big play, 3 cannot wait. ttl: how long it stays worth saying.
  say(text, who = 'pbp', pri = 1, ttl = 1.4) {
    if (!this.on || !text) return;
    if (this.cur && pri > this.cur.pri) {
      this.cur = null;
      this.gen = (this.gen || 0) + 1;
      speechSynthesis.cancel();
      this.q = this.q.filter(x => x.pri >= pri);
    }
    this.q.push({ text, who, pri, till: this.t + ttl });
    if (this.q.length > 3) this.q.sort((a, b) => b.pri - a.pri).pop();
    this.next();
  }
  next() {
    if (this.cur) return;
    this.q = this.q.filter(x => x.till > this.t);
    const n = this.q.shift();
    if (!n) return;
    const A = this.app.audio,
      w = WHO[n.who],
      gen = (this.gen = (this.gen || 0) + 1);
    try {
      const u = new SpeechSynthesisUtterance(n.text),
        v = this.cast()[n.who];
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      }
      u.rate = w.rate + (n.pri > 1 && n.who === 'pbp' ? 0.1 : 0);
      u.pitch = w.pitch + (n.pri > 1 && n.who === 'pbp' ? 0.18 : 0);
      u.volume = Math.min(1, A.vol * w.v);
      this.cur = { ...n, end: this.t + 1.2 + n.text.length * 0.085 };
      u.onend = u.onerror = () => {
        if (gen !== this.gen) return;
        this.cur = null;
        this.next();
      };
      this.last = this.t;
      this.count = (this.count || 0) + 1;
      speechSynthesis.speak(u);
    } catch {
      this.cur = null;
    }
  }
  tick(dt) {
    this.t += dt;
    // Some browsers never report the end of a line.
    if (this.cur && this.t > this.cur.end) this.cur = null;
    if (!this.cur && this.q.length) this.next();
  }
  stop() {
    this.q = [];
    this.cur = null;
    this.gen = (this.gen || 0) + 1;
    window.speechSynthesis?.cancel();
  }
  event(e) {
    if (!this.on) return;
    const { sim, match: m } = this.app,
      S = sim.S,
      nm = i => (i != null && S.pl[i] ? sim.info(S.pl[i]).name.split(' ').pop() : ''),
      o = { n: nm(e.p), a: nm(e.ast), d: nm(e.poster >= 0 ? e.poster : e.on), s: STYLE[e.style] },
      say = (k, w, p, t, x = o) => this.say(this.line(k, x), w, p, t),
      home = e.team === m.homeT;
    if (e.k === 'shot') {
      this.sh = e;
      if (e.step && e.T > 0.7) say('step', 'pbp', 1, 0.3);
      else if (e.three && e.T > 0.7 && Math.random() < 0.6) say('rise', 'pbp', 1, 0.3);
    } else if (e.k === 'score') {
      if (e.kind === 'ft') return;
      const st = this.sh?.p === e.p ? this.sh : {};
      o.s = STYLE[st.style];
      if (e.late) say('buzzer', 'pbp', 3, 2);
      else if (e.poster >= 0) say('poster', 'pbp', 3, 2);
      else if (e.oop && e.ast >= 0) say('oop', 'pbp', 2);
      else if (e.kind === 'dunk') say(o.s && st.style !== 'tomahawk' ? 'fancy' : 'dunk', 'pbp', 2);
      else if (e.pts === 3) say(st.d > 8.8 ? 'deep' : 'three', 'pbp', 2);
      else if (e.kind === 'layup') say(V[st.style] ? st.style : 'layup', 'pbp', 1);
      else say(st.fade > 0.3 ? 'fade' : 'jump', 'pbp', 1);
      if (home && !e.late && (e.pts === 3 || e.kind === 'dunk') && Math.random() < 0.4) say(e.pts === 3 ? 'pThree' : 'pDunk', 'pa', 1, 4);
      else if (e.poster >= 0) say('cPoster', 'color', 1, 5);
      else if (Math.random() < (e.kind === 'dunk' || e.pts === 3 ? 0.6 : 0.22))
        say(e.kind === 'dunk' ? 'cDunk' : e.pts === 3 ? 'cThree' : e.kind === 'layup' ? 'cLay' : 'cJump', 'color', 0, 4);
      // Where that leaves the score, when it matters.
      const a = S.score[0],
        b = S.score[1],
        L = Math.sign(a - b);
      if (a + b > 8 && L !== this.lead) {
        const t = L > 0 ? 0 : 1;
        if (!L) say('tie', 'pbp', 0, 5, { x: a });
        else if (this.lead != null) say('lead', 'pbp', 0, 5, { t: clubName(m.clubs[t]), x: Math.max(a, b), y: Math.min(a, b) });
      }
      this.lead = L;
    } else if (e.k === 'miss') {
      if (e.air) say('air', 'pbp', 1, 1);
      else if ((e.three || e.late) && Math.random() < 0.7) say('miss', 'pbp', 1, 0.8);
    } else if (e.k === 'ankle') {
      say('ankle', 'pbp', 3, 1.5, { n: nm(e.by), d: nm(e.p) });
      say('cAnkle', 'color', 0, 5, { d: nm(e.p) });
    } else if (e.k === 'block') {
      say(e.chase ? 'chase' : 'block', 'pbp', 2);
      if (Math.random() < 0.5) say('cBlock', 'color', 0, 4);
    } else if (e.k === 'steal') {
      say('steal', 'pbp', 1);
      if (Math.random() < 0.3) say('cSteal', 'color', 0, 3);
    } else if (e.k === 'streak' && Math.abs(e.run) <= 3) {
      if (e.run === 3) say('fire', 'pbp', 1, 4);
      else if (e.run === 2) say('hot', 'pbp', 0, 4);
    } else if (e.k === 'foul') say(Math.random() < 0.5 ? 'pFoul' : 'foul', Math.random() < 0.5 ? 'pa' : 'pbp', 1, 3);
    else if (e.k === 'timeout') say('pTime', 'pa', 1, 3);
    else if (e.k === 'violation' && /shot/.test(e.type)) say('shotclock', 'pbp', 1, 2);
    else if (e.k === 'sub' && e.team === m.homeT) say('pSub', 'pa', 0, 6, { t: clubName(m.clubs[e.team]), n: m.rosters[e.team][e.in].name });
  }
}
