// Finding the way round the building. Every exit, stairwell, escalator, elevator, tunnel and gate in venue.js is one edge
// of a graph, and each kind of worker weighs them their own way: interns take the stairs, carts wait for the lift,
// a bear costume stays off the escalator and guests keep out of the press box. Rules only, so it runs in Node.
import * as V from './venue.js';
const { abs, hypot, min, round } = Math, wrap = v => v - round(v);
const RUN = 9.5, SEAT = 9.5 / 6; // yards a second on the flat, and how much slower it is up and down the rows

// How each kind of worker rates a way up or down (a multiplier on the seconds it takes), and the seconds it costs
// them to go somewhere that is not really theirs: the service lift, the press box, the locker room.
export const PROFILES = {
  staff: { name: 'Staff', stairs: 1.25, escalator: 1, elevator: 1.1, service: 2, press: 3, locker: 3 },
  intern: { name: 'Intern', stairs: .9, escalator: 1, elevator: 1.45, service: 0, press: 0, locker: 0 }, // the badge opens every door, and interns take the stairs
  cart: { name: 'Pushing a cart', stairs: 6, escalator: 6, elevator: .85, service: 0, press: 3, locker: 2 }, // carts, trolleys, mop buckets: lifts only
  costume: { name: 'In costume', stairs: 1.35, escalator: 6, elevator: .9, service: 0, press: 6, locker: 0 }, // a bear head does not fit on an escalator
  media: { name: 'Media', stairs: 1.2, escalator: 1, elevator: 1, service: 2, press: 0, locker: 4 },
  field: { name: 'Team and officials', stairs: 1.2, escalator: 1, elevator: 1.1, service: 0, press: 3, locker: 0 },
  office: { name: 'Front office', stairs: 1.4, escalator: .95, elevator: .9, service: 2, press: 1, locker: 2 },
  guest: { name: 'Guest', stairs: 1.4, escalator: .85, elevator: 1.2, service: 25, press: 30, locker: 30 },
};
const ROLE = { intern: 'intern', equipment: 'cart', logistics: 'cart', custodian: 'cart', maintenance: 'cart', concessions: 'cart', drinks: 'cart', store: 'cart', mascot: 'costume', director: 'media', broadcaster: 'media', replay: 'media', stats: 'media', jumbotron: 'media', photo: 'media', reporter: 'media', player: 'field', kicker: 'field', coach: 'field', assistant: 'field', referee: 'field', chains: 'field', ballkid: 'field', trainer: 'field', clock: 'field', cheer: 'field', band: 'field', grounds: 'field', singer: 'field', gm: 'office', scout: 'office', marketing: 'office', operations: 'office', fan: 'guest' };
export const kindOf = who => ROLE[who] || (PROFILES[who] ? who : 'staff');
export const profileKey = (who, hands) => kindOf(who) + (hands ? '+' : ''); // + : hands full, so the stairs are a little slower

const PORTAL = { field: 1, intern: 2, guest: 1.5 }; // a section exit means getting through the crowd in the aisle
const zone = l => l.kind === 'elevator' && l.shaft === 1 ? 'service' : l.b === 'press' ? 'press' : l.b === 'locker' ? 'locker' : null;
export function cost(l, key) { // seconds this link costs this kind of worker, preferences included
  const P = PROFILES[key.replace('+', '')] || PROFILES.staff, z = zone(l); let c = l.kind === 'portal' ? PORTAL[key.replace('+', '')] ?? 2.5 : l.dur * (P[l.kind] ?? 1); if (l.kind === 'stairs' && key.endsWith('+')) c *= 1.2; return c + (z ? P[z] : 0);
}

// ---------- how far on one floor, in seconds ----------
const inSeats = u => u.off > -.6;
const hole = p => p.z < V.TUNNEL.z + .9 && abs(p.x - V.TUNNEL.x) < V.TUNNEL.w / 2;
const MOUTH = { x: V.TUNNEL.x, z: V.TUNNEL.z + 1.5 };
function field(a, b) { // at field level: straight, unless that means crossing the playing surface, then round it
  if (V.onField(a) || V.onField(b) || !V.crossesField(a, b)) return hypot(a.x - b.x, a.z - b.z); const u = V.unpath(a.x, a.z), v = V.unpath(b.x, b.z); return abs(wrap(u.t - v.t)) * V.around(-5) + abs(u.off + 5) + abs(v.off + 5);
}
function bowl(a, b) { // the field is open; the stands are climbed by the aisles, and an aisle with no steps over the wall only leads up and out
  if (hole(a) || hole(b)) { if (hole(a) && hole(b)) return hypot(a.x - b.x, a.z - b.z); const [h, o] = hole(a) ? [a, b] : [b, a]; return hypot(h.x - MOUTH.x, h.z - MOUTH.z) + bowl(MOUTH, o); }
  const u = V.unpath(a.x, a.z), v = V.unpath(b.x, b.z), ku = V.aisleOf(u.t), kv = V.aisleOf(v.t);
  if (inSeats(u) && inSeats(v) && ku === kv) return abs(u.off - v.off) * SEAT + hypot(a.x - b.x, a.z - b.z) * .2;
  const leg = (p, q, k) => { if (!inSeats(q)) return [p, 0]; if (!V.GATES.includes(k)) return [null, Infinity]; const [x, z] = V.path(V.aisleT(k), -1.8); return [{ x, z }, (q.off + 1.8) * SEAT]; };
  const [pa, ca] = leg(a, u, ku), [pb, cb] = leg(b, v, kv); if (!pa || !pb) return Infinity; return ca + cb + field(pa, pb);
}
function upper(a, b) { // the top walkway behind the last row, and the aisles down from it
  const u = V.unpath(a.x, a.z), v = V.unpath(b.x, b.z), ku = V.aisleOf(u.t), kv = V.aisleOf(v.t), top = o => o.off >= 29;
  if (!top(u) && !top(v) && ku === kv) return abs(u.off - v.off) * SEAT;
  const up = (o, k) => top(o) ? [o.t, 0] : [V.aisleT(k), (29.3 - o.off) * SEAT + abs(wrap(o.t - V.aisleT(k))) * V.around(o.off)];
  const [ta, ca] = up(u, ku), [tb, cb] = up(v, kv); return ca + cb + abs(wrap(ta - tb)) * V.around(29.5);
}
function ring(lv, a, b) { const u = V.unpath(a.x, a.z), v = V.unpath(b.x, b.z), m = lv === 'hall' ? 21.9 : 18.9, d = abs(wrap(u.t - v.t)) * V.around(m); return d < 7 ? hypot(a.x - b.x, a.z - b.z) : d + abs(u.off - m) + abs(v.off - m); }
export function far(lv, a, b) { // a rough walking time from a to b, both on floor lv
  const y = lv === 'bowl' ? bowl(a, b) : lv === 'upper' ? upper(a, b) : lv === 'hall' || lv === 'suite' ? ring(lv, a, b) : lv === 'lot' ? abs(a.x - b.x) + abs(a.z - b.z) * 1.1 : hypot(a.x - b.x, a.z - b.z); return y / RUN;
}

// ---------- the graph: the spot you step in at and the spot you step off at, for every link ----------
const IN = V.LINKS.map((l, i) => ({ i, l, lv: l.a, x: l.in.x, z: l.in.z, into: true })), OUTS = V.LINKS.map((l, i) => ({ i, l, lv: l.b, x: l.out.x, z: l.out.z })), NODES = [...IN, ...OUTS], N = NODES.length;
let FAR = null; const walkAll = () => { FAR = NODES.map(p => IN.map(q => p.lv === q.lv ? far(p.lv, p, q) : Infinity)); }; // from any spot to any step-in spot on the same floor
const memo = new Map();
function toGoal(g, key) { // seconds from every spot to the goal, the quickest way this kind of worker would go
  const id = key + '|' + g.lv + '|' + round(g.x * 4) + '|' + round(g.z * 4); let d = memo.get(id); if (d) return d; if (!FAR) walkAll();
  d = new Float64Array(N).fill(Infinity); const done = new Uint8Array(N); NODES.forEach((p, n) => { if (!p.into && p.lv === g.lv) d[n] = far(g.lv, p, g); }); // a step-in spot is worth only what its own link leads to
  for (;;) { let n = -1; for (let j = 0; j < N; j++) if (!done[j] && d[j] < Infinity && (n < 0 || d[j] < d[n])) n = j; if (n < 0) break; done[n] = 1; const p = NODES[n];
    if (!p.into) { const j = p.i, c = cost(p.l, key) + d[n]; if (c < d[j]) d[j] = c; } // reached by riding its link
    else for (let j = IN.length; j < N; j++) { if (done[j] || NODES[j].lv !== p.lv) continue; const c = FAR[j][p.i] + d[n]; if (c < d[j]) d[j] = c; } // reached on foot from the same floor
  }
  if (memo.size > 240) memo.clear(); memo.set(id, d); return d;
}
const pack = n => { const l = n.l; return { lv: n.lv, x: n.x, z: n.z, L: l, kind: l.kind, name: l.name, to: l.b, ...(l.kind === 'elevator' ? { lift: 1, i: l.shaft } : l.kind === 'gate' ? { gate: 1 } : l.kind === 'portal' ? { k: l.k } : l.kind === 'tunnel' ? { door: 1 } : { ride: 1 }) }; };
export function door(lv, me, to, key = 'staff', keep) { // where to go next on this floor, heading for `to`: `to` itself, or the way in to the next link. keep: a walker's own Map, so they stick to a choice
  const d = toGoal(to, key), direct = lv === to.lv ? far(lv, me, to) : Infinity; let best = -1, bc = Infinity;
  for (const p of IN) { if (p.lv !== lv) continue; const c = far(lv, me, p) + d[p.i]; if (c < bc) { bc = c; best = p.i; } }
  const k = key + '|' + lv + '|' + round(to.x) + '|' + round(to.z), was = keep?.get(k); if (was !== undefined && was >= 0 && was !== best) { const c = far(lv, me, IN[was]) + d[was]; if (c < bc + 1.2) { bc = c; best = was; } } // no dithering between two nearly equal ways
  if (direct <= bc + .01 || best < 0) { keep?.set(k, -1); return to; } keep?.set(k, best); if (keep?.size > 60) keep.clear(); return pack(IN[best]);
}
export const wayTo = (lv, me, to, key) => V.local(lv, me, door(lv, me, to, key)); // the next spot to walk to
export function route(lv, me, to, key = 'staff') { // the whole trip: the links in order, for hints and tests
  const out = []; let at = { ...me }, l = lv; for (let n = 0; n < 12; n++) { const d = door(l, at, to, key); if (!d.L) break; out.push(d.L); l = d.L.b; at = { ...d.L.out }; } return out;
}
export const eta = (lv, me, to, key = 'staff') => { const d = toGoal(to, key); let c = lv === to.lv ? far(lv, me, to) : Infinity; for (const p of IN) if (p.lv === lv) c = min(c, far(lv, me, p) + d[p.i]); return c; }; // seconds, roughly

// what the marker over the next stop says
export function label(d, lv) {
  const l = d.L; if (!l) return null; if (l.kind === 'escalator') return l.name; if (l.kind === 'stairs') return l.name + (l.dir > 0 ? ' up' : ' down'); if (l.kind === 'elevator') return 'Elevator';
  if (l.kind === 'portal') return lv === 'hall' ? l.name : 'Concourse'; if (l.kind === 'tunnel') return lv === 'bowl' ? 'Locker room' : 'Tunnel'; return lv === 'lot' ? 'Main gate' : 'Parking lot';
}
export function says(d, lv) { // the next step in a few words, for the hint line
  const l = d.L; if (!l) return ''; const f = V.LEVEL[l.b].toLowerCase(); if (l.kind === 'escalator') return `escalator ${l.dir > 0 ? 'up' : 'down'} to ${f}`; if (l.kind === 'stairs') return `${l.name[0].toLowerCase() + l.name.slice(1)} ${l.dir > 0 ? 'up' : 'down'} to ${f}`; if (l.kind === 'elevator') return `elevator to ${f}`;
  if (l.kind === 'portal') return lv === 'hall' ? `down through section ${V.section(l.k)}` : 'up the aisle to the concourse'; if (l.kind === 'tunnel') return lv === 'bowl' ? 'through the tunnel' : 'out to the tunnel'; return lv === 'lot' ? 'in at the main gate' : 'out to the parking lot';
}
