// Getting better at a job. Every shift earns experience for that job alone; ranks pay a little
// more each step, and the report says what to work on next.
import { clamp } from './anim.js';

export const RANKS = [
  ['Rookie', 0],
  ['Regular', 130],
  ['Pro', 380],
  ['Star', 850],
  ['Legend', 1700],
];
export function rankOf(c) {
  // Careers from before ranks existed keep credit for the shifts already worked.
  const xp = c ? (c.xp ?? Math.round((c.shifts || 0) * (c.best || 0) * 0.7)) : 0;
  let n = 0;
  while (n < RANKS.length - 1 && xp >= RANKS[n + 1][1]) n++;
  const a = RANKS[n][1],
    b = RANKS[n + 1]?.[1];
  return { n, name: RANKS[n][0], xp, next: RANKS[n + 1]?.[0], left: b ? b - xp : 0, k: b ? clamp((xp - a) / (b - a)) : 1, pay: 1 + n * 0.15 };
}
// Add one shift. Returns the rank after it, and whether it went up.
export function earn(c, grade, goals) {
  const was = rankOf(c);
  c.xp = was.xp + Math.round(grade * 0.8) + goals * 10;
  const now = rankOf(c);
  return { ...now, up: now.n > was.n, got: c.xp - was.xp };
}
// One honest line from whoever runs the department.
export function advice(r, s, goals) {
  const g = s.good || 0,
    b = s.bad || 0,
    miss = goals.find(q => !q.ok);
  if (r.grade >= 92) return s.best >= 8 ? `“${s.best} in a row. Teach the others how you do that.”` : '“That is as good as this job gets.”';
  // The easy setting is for enjoying it: nobody stands over you with a stopwatch.
  if (s.app?.opt.level === 0 && g > b) return `“${g} done, and people are smiling. That is the job.”`;
  if (g + b > 0 && s.target) {
    if (b >= 2 && b > g * 0.35) return `“${b} mistakes in ${g + b}. Slow down and check first.”`;
    if (g < s.target * 0.75)
      return s.mates
        ? `“${g} done, and I hoped for about ${s.target}. Ask your coworker when it piles up.”`
        : `“Clean work. Now faster: ${g} done, and I hoped for about ${s.target}.”`;
  }
  if (miss) return `“Next time: ${miss.t.charAt(0).toLowerCase() + miss.t.slice(1)}.”`;
  return r.grade >= 76 ? '“Solid shift. A longer streak gets you the top grade.”' : '“Keep at it. Follow the arrow and the card at the top.”';
}
