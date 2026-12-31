// Lists every clip the game needs as JSON: [pack, key, voice role, heat, text].
import { NAME, COMMON, TEAM, PLAYER } from '../../hockey-3d/lines.js';
import { TEAMS } from '../../hockey-3d/teams.js';
const out = [], names = new Set(TEAMS.flatMap((t) => [...t.squads.men, ...t.squads.women].map((p) => p.last)));
for (const [k, [role, heat, ...a]] of Object.entries(COMMON)) a.forEach((t, i) => out.push(['common', k + i, role, heat, t]));
for (const n of [...names].sort()) for (const [k, [heat, ...a]] of Object.entries(NAME)) a.forEach((t, i) => out.push(['n-' + n, k + i, 'pbp', heat, t.replace('{p}', n)]));
for (const t of TEAMS) for (const [k, [heat, s]] of Object.entries(TEAM(t))) out.push(['t-' + t.abbr, k, 'pa', heat, s]);
for (const t of TEAMS) for (const p of [...t.squads.men, ...t.squads.women]) { const [heat, s] = PLAYER(p); out.push([...p.clip.split('/'), 'pa', heat, s]); }
console.log(JSON.stringify(out));
