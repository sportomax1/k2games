// The broadcast booth: a play-by-play voice, a colour analyst and the building's PA announcer.
// It uses the most natural voices the browser offers, varies its wording, and never talks over itself.
const store = (k, d) => localStorage.getItem('k2-hockey-' + k) ?? d;
const L = {
  start: ['We are under way in {city}.', 'The puck is down, and here we go.', 'And we have hockey in {city}.'],
  period: ['Back at it for the {ord} period.', 'The {ord} period is on.'],
  draw: ['{t} win the draw.', '{p} gets it back.', 'Clean win for {p}.'],
  carry: ['{p}.', '{p}, across the line.', 'Here is {p}.', '{p} with some room.', '{p} brings it up.', '{p}, looking for help.', 'Now {p}.'],
  pass: ['Over to {p}.', 'Finds {p}.', '{p} takes the feed.', 'Nice pass, {p}.'],
  poke: ['Knocked away by {p}.', '{p} breaks it up.', 'Good stick from {p}.', 'Stolen by {p}!'],
  shot: ['{p} shoots!', '{p} lets it go!', 'Shot by {p}!', '{p}, from the slot!', '{p} fires!'],
  slap: ['{p} winds up. Big shot!', 'A blast from {p}!', '{p} steps into one!'],
  glove: ['Oh, what a glove save by {p}!', 'Snagged by {p}! How did that stay out?', '{p} flashes the leather!', 'Robbed! {p} takes it right out of the air!'],
  pad: ['Kicked out by {p}.', 'Pad save, {p}!', '{p} gets a leg on it!', '{p} says no!'],
  blocker: ['Turned aside by {p}!', 'Off the blocker of {p}.'],
  post: ['Off the iron! Oh, so close!', 'It hits the post! Inches away!', 'Rings it off the pipe!'],
  hit: ['Good body from {p}.', '{p} finishes the check.', '{v} gets bumped off it by {p}.'],
  big: ['Oh! {p} levels {v}!', 'A huge hit by {p}! {v} is down!', '{v} just got absolutely rocked by {p}!'],
  block: ['Blocked by {p}!', '{p} gets in front of it. Brave.'],
  tip: ['Tipped in front!', 'Deflected by {p}!'],
  brk: ['{p} is in behind them! It is a breakaway!', 'Here comes {p}, all alone!', '{p} is in the clear!'],
  goal: ['He scores! {p}! What a finish!', 'Scores! {p} finds the back of the net!', 'It is in! {p} for {city}!', 'He shoots, he scores! {p}!'],
  tie: ['And we are all tied up!', 'Just like that, it is a tie game!'], ot: ['It is over! {p} wins it in overtime! Unbelievable!', 'Overtime winner! {p}! Listen to this place!'],
  change: ['Fresh legs coming on for {t}.', '{t} make the change.'], pull: ['The goalie is on his way to the bench. Six attackers for {t}.'],
  late: ['Under a minute to go, and there is only one goal in it.'],
  cHit: ['That is the kind of hit that wakes up a bench.', 'You can hear that one in the cheap seats.', 'He will feel that tomorrow. Actually, he will feel that now.'],
  cSave: ['You cannot teach that. Well, you can, but he was not listening.', 'He read it the whole way.', 'That glove deserves its own contract.'],
  cGoal: ['Look at the release. The goalie never had a chance.', 'That is what happens when you give a shooter that much ice.', 'Great patience. He waited until the lane opened.', 'You put pucks on net, good things happen.'],
  cPost: ['A coat of paint. That is all it was.', 'The goalie should buy that post dinner.'], cPen: ['He will want that one back.', 'Lazy stick. You sit for that every time.'],
};
export class Booth {
  constructor(on) { this.enabled = store('pbp', 'true') !== 'false'; this.audible = on; this.last = {}; this.q = []; this.cur = null; this.quiet = 0; const S = window.speechSynthesis; if (S) { const f = () => this.pick(); f(); S.addEventListener?.('voiceschanged', f); } }
  pick() {
    const v = (speechSynthesis.getVoices() || []).filter((q) => /^en/i.test(q.lang)), rank = (q) => (/natural|neural|premium|enhanced|siri/i.test(q.name) ? 6 : 0) + (/google/i.test(q.name) ? 3 : 0) + (/online/i.test(q.name) ? 1 : 0) + (/en[-_]US/i.test(q.lang) ? 1 : 0) + (/guy|davis|andrew|brian|christopher|eric|alex|aaron|evan|nathan|tom|daniel|male/i.test(q.name) && !/female/i.test(q.name) ? 2 : 0) - (/espeak|compact|albert|zarvox|bells|bad news|whisper|trinoids|fred|ralph|junior|cellos|organ|boing|bubbles|jester|superstar|wobble/i.test(q.name) ? 9 : 0);
    const good = v.filter((q) => rank(q) > -4), s = (good.length ? good : v).sort((a, b) => rank(b) - rank(a)); this.v = { pbp: s[0], color: s[1] || s[0], pa: s[2] || s[0] };
  }
  /** pri: 0 filler, 1 play, 2 big moment, 3 announcement. Bigger moments interrupt smaller ones. */
  say(role, text, pri = 1, heat = .4, delay = 0) {
    const S = window.speechSynthesis; if (!S || !this.audible(role) || !text) return; const now = performance.now(), it = { role, text, pri, heat, at: now + delay * 1000, dead: now + delay * 1000 + (pri < 2 ? 900 : pri < 3 ? 2600 : 6000) };
    if (this.cur && pri < 2 && !delay) return; if (this.cur && !delay && pri > this.cur.pri) { S.cancel(); this.cur = null; this.q = this.q.filter((q) => q.pri >= 3 || q.at > now); } this.q.push(it); this.q.sort((a, b) => b.pri - a.pri); this.pump();
  }
  pump() {
    const S = window.speechSynthesis, now = performance.now(); if (!S) return; if (this.cur && now > this.cur.end) this.cur = null; if (this.cur) return; this.q = this.q.filter((q) => q.dead > now); const i = this.q.findIndex((q) => q.at <= now); if (i < 0) return; const it = this.cur = this.q.splice(i, 1)[0], u = new SpeechSynthesisUtterance(it.text), j = () => (Math.random() - .5) * .05;
    u.voice = this.v?.[it.role] || null; u.lang = u.voice?.lang || 'en-US'; if (it.role === 'pa') { u.rate = .9; u.pitch = .82; u.volume = .9; } else if (it.role === 'color') { u.rate = 1.02 + j(); u.pitch = .92 + j(); u.volume = .85; } else { u.rate = 1.06 + it.heat * .26 + j(); u.pitch = .98 + it.heat * .24 + j(); u.volume = .85 + it.heat * .15; }
    it.end = now + 1500 + it.text.length * 95; u.onend = u.onerror = () => { if (this.cur === it) { this.cur = null; this.quiet = 0; } }; S.speak(u);
  }
  hush() { this.q = []; this.cur = null; window.speechSynthesis?.cancel(); }
  line(k, d = {}) { const a = L[k]; let i; do i = Math.floor(Math.random() * a.length); while (a.length > 1 && i === this.last[k]); this.last[k] = i; return a[i].replace(/\{(\w+)\}/g, (_, n) => d[n] ?? ''); }
  call(k, d, pri, heat, delay) { this.say('pbp', this.line(k, d), pri, heat, delay); } color(k, delay = 1.8, p = .6) { if (Math.random() < p) this.say('color', this.line(k), 1, .3, delay); }
  reset() { this.hush(); this.started = this.minute = this.closeCall = false; this.period = 0; }
  /** Turn simulation events into talk. */
  watch(e, sim) {
    const n = (p) => p?.info?.last, T = sim.teams, d = (p, v) => ({ p: n(p), v: n(v), t: p && T[p.team].nick, city: p && T[p.team].city });
    switch (e.type) {
      case 'drop': if (this.period !== sim.period) { this.period = sim.period; this.minute = false; if (sim.period === 1) this.call('start', { city: T[0].city }, 2, .5); else this.call('period', { ord: ['', '', 'second', 'third', 'overtime'][sim.period] || 'next' }, 2, .5); } break;
      case 'pickup': if (!e.p.role) break; if (this.quiet > 1.1 && Math.random() < .5) this.call(sim.puck.last === e.p && this.passed ? 'pass' : 'carry', d(e.p), 0, Math.max(0, e.p.z * e.p.dir) / 40); this.passed = false; break;
      case 'pass': this.passed = true; break; case 'poke': if (Math.random() < .3) this.call('poke', d(e.p), 1, .4); break;
      case 'shot': if (!e.p.role) break; this.call(e.power > .55 ? 'slap' : 'shot', d(e.p), 1, .6 + e.power * .3); break;
      case 'tip': this.call('tip', d(e.p), 1, .8); break; case 'block': if (Math.random() < .6) this.call('block', d(e.p), 1, .5); break;
      case 'save': this.call(e.kind || 'pad', d(e.p), 2, e.kind === 'glove' ? 1 : .65); if (e.kind === 'glove') this.color('cSave', 2.8, .5); break;
      case 'post': this.call('post', {}, 2, 1); this.color('cPost', 2.2, .5); break;
      case 'hit': this.call(e.big ? 'big' : 'hit', d(e.p, e.victim), e.big ? 2 : 1, e.big ? 1 : .4); if (e.big) this.color('cHit', 2.4, .5); break;
      case 'breakaway': this.call('brk', d(e.p), 2, .9); break; case 'change': if (this.quiet > 2 && Math.random() < .3) this.call('change', { t: T[e.team].nick }, 0, .1); break;
      case 'pull': if (e.on) this.call('pull', { t: T[e.team].nick }, 2, .6); break; case 'penalty': this.color('cPen', 4.5, .6); break;
      case 'goal': { const p = { info: e.by.info, team: e.team }, ot = sim.period > 3; this.call(ot ? 'ot' : 'goal', d(p), 3, 1); if (!ot && sim.score[0] === sim.score[1]) this.call('tie', {}, 2, .8, 2.6); if (!ot) this.color('cGoal', 5.4, .9); this.say('pa', `${T[e.team].city} ${e.pp ? 'power play ' : ''}goal. Scored by number ${e.by.info.num}, ${e.by.info.first} ${n(e.by)}.${e.assists.length ? ` Assisted by ${e.assists.map((a) => n(a)).join(' and ')}.` : ' Unassisted.'}`, 3, .3, 8); break; }
    }
  }
  update(dt, sim) {
    this.quiet += dt; this.pump(); if (sim.phase !== 'play' || sim.so) return;
    if (!this.minute && sim.periodSeconds > 60 && sim.period < 4 && sim.clock < 60 && sim.clock > 40) { this.minute = true; this.say('pa', `One minute remaining in the ${['', 'first', 'second', 'third'][sim.period]} period.`, 3, .3); if (sim.period === 3 && Math.abs(sim.score[0] - sim.score[1]) === 1) this.call('late', {}, 2, .7, 3.4); }
  }
  toggle() { this.enabled = !this.enabled; localStorage.setItem('k2-hockey-pbp', this.enabled); if (!this.enabled) this.hush(); }
}
