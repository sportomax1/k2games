// The front door for everybody. People turn up wanting different things: a real game, two spare
// minutes, a laugh, something calm, something hard. Pick a mood and you are playing, with no
// briefing to read first. Also today's challenge, and sharing how it went.
import { h } from './ui.js';
import { roles } from './data.js';
import { letter, pickOne } from './shift.js';
import { load, save } from './store.js';
import { CLUTCH } from './content.js';

const DAILY = 'k2-hoopcity-daily';
const EASY = { level: 0, quick: true };
// Jobs you understand at a glance, by what they feel like.
const SHORT = ['mascot', 'concessions', 'bartender', 'dj', 'tickets', 'hype', 'usher', 'photographer', 'custodian'];
const FUNNY = ['mascot', 'hype', 'dizzy', 'chairs', 'dance'];
const CALM = ['couch', 'fan', 'usher', 'store'];
const BOSS = ['coach', 'gm', 'cfo'];
const DAY1 = [
  'bartender',
  'mascot',
  'referee',
  'dj',
  'security',
  'concessions',
  'hype',
  'usher',
  'marketing',
  'assistant',
  'vendor',
  'broadcaster',
  'cheer',
  'maintenance',
];

// Anything but what you just did.
const other = (L, was) => pickOne(L.filter(q => q !== was));
const today = (n = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Days since a fixed date, so the jobs come round in order and never repeat two days running.
const dayNo = () => {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
};
export const dailyJob = () => DAY1[(dayNo() * 5) % DAY1.length];
export const daily = () => {
  const d = load(DAILY, {});
  // A missed day ends the run.
  return { best: d.on === today() ? d.best : null, run: d.on === today() || d.on === today(-1) ? d.run || 0 : 0 };
};

export const quickMixin = {
  // Settings a mood borrows for one sitting. What you chose yourself is what gets saved.
  borrow(o) {
    this.giveBack();
    if (!o) return;
    this.lent = {};
    for (const k in o) {
      this.lent[k] = this.opt[k];
      this.opt[k] = o[k];
    }
    if (!Object.hasOwn(this.opt, 'toJSON')) Object.defineProperty(this.opt, 'toJSON', { value: () => ({ ...this.opt, ...this.lent }) });
  },
  giveBack() {
    if (this.lent) Object.assign(this.opt, this.lent);
    this.lent = null;
  },
  // Straight into a job, or a contest: no briefing, no walk to work, no intros.
  jump(k, o = {}, extra = {}) {
    this.lastJump = k;
    if (!roles[k]) return this.startContest('fan', k);
    return this.beginDay(k, 'live1', { jump: 1, borrow: { shift: 60, period: 60, format: 'halves', ...o }, ...extra });
  },
  moods() {
    const go = (L, o) => () => this.jump(other(L, this.lastJump), o);
    const M = [
      [
        '🏀',
        'Just let me play',
        'The whole team, tip-off now',
        () => this.beginDay('team', 'live1', { quick: 1, jump: 1, borrow: { period: 60, format: 'quarters' } }),
      ],
      ['⏱️', 'I have two minutes', 'One quick job', go(SHORT, { shift: 40 })],
      ['😂', 'Make me laugh', 'Mascots, dizzy bats, dance-offs', go(FUNNY)],
      ['🛋️', 'Nothing stressful', 'Slow pace, easy setting', go(CALM, { ...EASY, shift: 90 })],
      ['🥵', 'Test me', 'Legend level, clutch time', () => this.startClutch(pickOne(CLUTCH), { level: 2 })],
      ['🧭', 'Let me wander', 'Go anywhere, try any job', () => this.jump('intern')],
      ['📋', 'Put me in charge', 'Run the team or the building', go(BOSS, { shift: 90, period: 90 })],
      ['👯', 'I brought a friend', 'Two players, one screen', () => this.twoPlayer()],
      ['🧸', 'Playing with a kid', 'Be the mascot, nothing to read', () => this.jump('mascot', { ...EASY, shift: 90 })],
      [
        '🎲',
        'Surprise me',
        'Any job in the building',
        () =>
          this.jump(
            other(
              Object.keys(roles).filter(r => roles[r].phases.live1 && r !== 'practice'),
              this.lastJump,
            ),
          ),
      ],
    ];
    this.panel(
      'What are you in the mood for?',
      'One tap and you are playing',
      h(
        'div.moods',
        {},
        M.map(([icon, name, text, fn], i) =>
          h('button', { type: 'button', autofocus: i === 0, onclick: fn }, h('i', {}, icon), h('b', {}, name), h('small', {}, text)),
        ),
      ),
      null,
      { cls: 'wide' },
    );
  },
  // The same job for everyone today. Best try counts.
  today() {
    this.jump(dailyJob(), { level: 1, shift: 60 }, { daily: 1 });
  },
  dailyDone(grade) {
    const d = daily(),
      first = d.best == null;
    const run = first ? d.run + 1 : d.run;
    save(DAILY, { on: today(), best: Math.max(grade, d.best ?? 0), run });
    return { first, run, best: Math.max(grade, d.best ?? 0), pb: !first && grade > d.best };
  },
  // Only when asked, and only what is on the card: the job, the grade and a link to the game.
  async share(role, grade, q) {
    const n = Math.round(grade / 20),
      text = [
        q ? `Hoop City, today’s challenge: ${roles[role].icon} ${roles[role].name}` : `Hoop City: ${roles[role].icon} ${roles[role].name}`,
        `${letter(grade)}  ${'🟧'.repeat(n)}${'⬛'.repeat(5 - n)}${q?.run > 1 ? `  ${q.run} days running` : ''}`,
        q ? 'Beat that.' : 'Your turn.',
      ].join('\n'),
      url = location.protocol.startsWith('http') ? location.origin + location.pathname : undefined;
    try {
      if (this.input.dev === 'touch' && navigator.share) return await navigator.share({ text, url });
      await navigator.clipboard.writeText(url ? `${text}\n${url}` : text);
      this.ui.toast('Copied. Paste it to a friend', 'good');
    } catch (e) {
      if (e?.name !== 'AbortError') this.ui.toast('This browser would not share it');
    }
  },
};
