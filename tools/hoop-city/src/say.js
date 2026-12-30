// Say anything: type a line and it appears in a bubble over your own head. Whoever is near may
// answer. In a lobby the friends playing with you see it too; otherwise it stays on this device.
import { h } from './ui.js';
import { load, save } from './store.js';
import { pickOne, wrap } from './shift.js';

const KEY = 'k2-hoopcity-said',
  QUICK = ['Let’s go!', 'De-fense!', 'Hello!', 'Great shot!', 'Thank you!', 'Who has the last shot?'];
export const MAX_SAY = 80;
export const tidy = s =>
  String(s ?? '')
    .replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SAY);
// What people say back, by what they heard.
const REPLY = [
  [/\b(hi|hey|hello|yo|howdy|sup|hola)\b/i, ['Hey!', 'Hi there', 'Good to see you', 'Hey, how’s it going?']],
  [/\b(thanks|thank you|thx|cheers)\b/i, ['Any time', 'No problem', 'You got it']],
  [/de-?fen[sc]e|d-?up/i, ['DE-FENSE!', 'Louder!', '👏 👏'], 'd'],
  [/let.?s go|\bgo\b|woo+|yes+!|come on/i, ['LET’S GO!', 'Yeah!', 'That’s it!'], 'go'],
  [/\b(sorry|my bad|excuse me)\b/i, ['All good', 'No worries']],
  [/\b(bye|later|good ?night)\b/i, ['See you!', 'Take care', 'Get home safe']],
  [/\b(boo+|ref)\b/i, ['You tell them', 'Right? Terrible call', 'He was all ball!']],
  [/\b(hungry|food|nachos|hot ?dog|burger|popcorn)\b/i, ['Try the burgers', 'Nachos. Always nachos', 'The line is shorter upstairs']],
  [/\?\s*$/, ['Good question', 'Could go either way', 'I was about to ask you', 'Ask the usher']],
  [/./, ['Ha! Good one', 'Totally', 'You said it', 'For real', 'I heard that']],
];

export const sayMixin = {
  get canSay() {
    return !!this.shift && !!this.act && !this.ui.modal && !this.intro && !this.photo && this.mode !== 'home' && !this.match?.rep;
  },
  openSay() {
    if (this.sayBar) return this.closeSay();
    if (!this.canSay) return;
    this.input.clear();
    const old = load(KEY, []),
      i = h('input', {
        type: 'text',
        maxlength: String(MAX_SAY),
        placeholder: 'Say something',
        'aria-label': 'Say something',
        autocomplete: 'off',
        enterkeyhint: 'send',
      });
    let at = -1;
    i.addEventListener('keydown', e => {
      // Typing must not walk, shoot or pause.
      e.stopPropagation();
      if (e.key === 'Escape') this.closeSay();
      else if (e.key === 'ArrowUp' && old.length) i.value = old[(at = Math.min(old.length - 1, at + 1))];
    });
    const chip = t => h('button', { type: 'button', onclick: () => (this.speak(t), this.closeSay()) }, t);
    this.sayBar = h(
      'form.saybar',
      {
        onsubmit: e => {
          e.preventDefault();
          const t = tidy(i.value);
          if (t) {
            this.speak(t);
            save(KEY, [t, ...old.filter(q => q !== t)].slice(0, 6));
          }
          this.closeSay();
        },
      },
      h('div.say-q', {}, [...old.slice(0, 3), ...QUICK.filter(q => !old.slice(0, 3).includes(q))].slice(0, 7).map(chip)),
      h(
        'div.say-l',
        {},
        i,
        h('button.cta', { type: 'submit' }, 'Say it'),
        h('button', { type: 'button', 'aria-label': 'Close', onclick: () => this.closeSay() }, '×'),
      ),
    );
    this.ui.root.append(this.sayBar);
    i.focus({ preventScroll: true });
  },
  closeSay() {
    this.sayBar?.remove();
    this.sayBar = null;
    this.input.clear();
  },
  // Whose head it goes over: you on foot, your player on court, or nobody in a job seen up close.
  mouth(second) {
    const S = this.sim.S,
      me = this.act?.me;
    if (me?.root.parent) return me;
    const m = !this.venue && this.shift?.ring ? this.match.on[second ? S.active2 : S.active] : null;
    return m ? { root: m.h.root, a: m.a } : null;
  },
  speak(text, second = false) {
    const t = tidy(text);
    if (!t || !this.canSay) return false;
    const who = this.mouth(second);
    this.chat.mine(who, t, second);
    this.room?.say(t);
    this.audio.tone(520, 0.05, { v: 0.05 });
    if (who && who === this.act?.me && !this.act.sub && !this.act.work) this.act.act('talk', Math.min(2.4, 0.9 + t.length * 0.03));
    // Somebody close by turns round and answers.
    const [, L, chant] = REPLY.find(r => r[0].test(t));
    const P = who?.root.position,
      near = this.chat
        .near()
        .map(a => [P ? Math.hypot(a.root.position.x - P.x, a.root.position.z - P.z) : Math.random() * 6, a])
        .filter(q => q[0] < 7)
        .sort((a, b) => a[0] - b[0]);
    clearTimeout(this.replyT);
    this.replyT = setTimeout(() => {
      if (!this.canSay) return;
      const a = near[0]?.[1];
      if (a?.root.parent) {
        this.chat.say(a, null, pickOne(L));
        if (P && !a.path?.length && !a.a.seated) {
          const y = Math.atan2(P.x - a.root.position.x, P.z - a.root.position.z);
          a.yaw = a.root.rotation.y + wrap(y - a.root.rotation.y);
          if (!a.a.action) a.play?.('wave');
        }
      }
      // A good chant catches on in the seats.
      if (chant && !this.venue) {
        this.chat.chant(chant, 3);
        this.match.arena.cheer(0.5, 1.4);
      }
    }, 900);
    return true;
  },
};
