// Mini-games for the game day jobs: rules only, no drawing, so they run in Node. minidraw.js paints them.
// Every one takes the same input ({mx, mz, press, down}), lasts under 20 seconds and ends with a score from 0 to 1.
const { PI, sin, cos, abs, min, max, floor, hypot, sign } = Math, clamp = (v, a, b) => max(a, min(b, v)), K = ['X', 'A', 'B', 'Y'];

class Mini {
  constructor(o = {}) { this.o = o; this.rnd = o.rnd || Math.random; this.hard = o.hard || 0; this.t = 0; this.i = 0; this.sum = 0; this.n = 4; this.end = 0; this.say = ''; this.sayT = 0; this.ev = []; this.init(); }
  r(a = 1, b) { const v = this.rnd(); return b === undefined ? v * a : a + v * (b - a); } pick(l) { return l[floor(this.rnd() * l.length)]; }
  mix(l) { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = floor(this.rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  tell(w, good) { this.say = w; this.sayT = .8; this.good = good; this.ev.push(good ? 'ok' : 'no'); }
  hit(q = 1, w) { this.i++; this.sum += q; this.tell(w || (q > .85 ? 'Perfect' : q > .5 ? 'Good' : 'Close'), q > .3); if (this.i >= this.n) this.end = .75; }
  miss(w = 'Missed') { this.i++; this.tell(w, false); if (this.i >= this.n) this.end = .75; }
  get score() { return clamp(this.sum / this.n, 0, 1); }
  get done() { return this.over; }
  edge(i) { const x = abs(i.mx) > .5 ? sign(i.mx) : 0, z = abs(i.mz) > .5 ? sign(i.mz) : 0, e = { x: x && x !== this.ex ? x : 0, z: z && z !== this.ez ? z : 0 }; this.ex = x; this.ez = z; return e; } // stick flicks
  step(dt, i) { this.sayT = max(0, this.sayT - dt); if (this.end > 0) { if ((this.end -= dt) <= 0) this.over = true; return; } if (this.over) return; this.t += dt; this.tick(dt, i); }
  init() {} tick() {} buttons() { return { A: 'PRESS' }; } hint() { return ''; }
}
// stop the needle in the green
class Stop extends Mini {
  init() { this.n = 5; this.zone(); } zone() { this.c = this.r(.18, .82); this.w = .1 - this.i * .012 - this.hard * .01; this.v = 1.9 + this.i * .35 + this.hard * .5; this.t = this.r(6); }
  get x() { return .5 - .5 * cos(this.t * this.v); }
  tick(dt, i) { if ((this.idle = (this.idle || 0) + dt) > 6) { this.idle = 0; this.miss('Too slow'); return; } if (i.press.A) { this.idle = 0; const d = abs(this.x - this.c); if (d < this.w) this.hit(d < this.w * .45 ? 1 : .7); else this.miss(this.x < this.c ? 'Too soon' : 'Too far'); if (!this.end) this.zone(); } }
  buttons() { return { A: 'STOP' }; } hint() { return 'Stop it in the green'; }
}
// hold to fill, let go at the line
class Fill extends Mini {
  init() { this.n = 4; this.next(); } next() { this.lv = 0; this.z = this.r(.62, .9); this.w = .07 - this.i * .008; this.v = this.r(.42, .62) + this.i * .05 + this.hard * .1; this.on = false; }
  tick(dt, i) { if (!i.down.A && (this.idle = (this.idle || 0) + dt) > 6) { this.idle = 0; this.miss('Too slow'); this.next(); return; } if (i.down.A) { this.idle = 0; this.on = true; this.lv += this.v * dt * (.7 + .6 * this.lv); if (this.lv > 1.04) { this.miss('Overflow'); this.next(); this.wait = true; } } else { if (this.on && !this.wait) { const d = abs(this.lv - this.z); if (d < this.w) this.hit(d < this.w * .5 ? 1 : .7); else this.miss(this.lv < this.z ? 'Short' : 'Too much'); this.next(); } this.wait = false; this.on = false; } if (this.wait) this.lv = 0; }
  buttons() { return { A: 'HOLD TO FILL' }; } hint() { return 'Let go at the line'; }
}
// four lanes on the beat
class Rhythm extends Mini {
  init() { const b = 60 / (this.o.bpm || 112), P = [[0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, .5, 1, 2, 3]]; this.beat = b; this.notes = []; let last = -1; for (let bar = 1; bar < 6; bar++) for (const q of P[min(2, floor(this.r(1 + bar * .5)))]) { let k; do k = floor(this.r(4)); while (k === last && this.rnd() < .7); last = k; this.notes.push({ t: (bar * 4 + q) * b - 1.2, k: K[k] }); } this.n = this.notes.length; this.run = 0; }
  tick(dt, i) { for (const k of K) if (i.press[k]) { const n = this.notes.find(n => !n.d && n.k === k && abs(n.t - this.t) < .2); if (n) { n.d = 1; this.run++; this.ev.push('beat' + this.i); this.sum += abs(n.t - this.t) < .08 ? 1 : .75; this.i++; this.say = abs(n.t - this.t) < .08 ? 'Perfect' : 'Good'; this.sayT = .4; this.good = true; } else if (this.notes.some(n => !n.d && abs(n.t - this.t) < .5)) { this.sum = max(0, this.sum - .3); this.run = 0; } } for (const n of this.notes) if (!n.d && this.t - n.t > .2) { n.d = 2; this.i++; this.run = 0; this.say = 'Miss'; this.sayT = .4; this.good = false; } if (this.i >= this.n && !this.end) this.end = .5; }
  buttons() { return { X: 'X', A: 'A', B: 'B', Y: 'Y' }; } hint() { return 'Hit them in the ring'; }
}
// watch the order, then repeat it
class Order extends Mini {
  init() { this.n = 3; this.next(); } next() { this.seq = Array.from({ length: 3 + this.i + (this.hard > .6 ? 1 : 0) }, () => this.pick(K)); this.p = 0; this.show = .5 + this.seq.length * .55; this.lim = 3.5 + this.seq.length * .8; this.lit = null; }
  get now() { if (this.show <= 0) return null; const e = .5 + this.seq.length * .55 - this.show - .4, j = floor(e / .55); return e >= 0 && e % .55 < .4 ? this.seq[j] : null; }
  tick(dt, i) { if (this.show > 0) { this.show -= dt; return; } this.lim -= dt; for (const k of K) if (i.press[k]) { if (k === this.seq[this.p]) { this.p++; this.ev.push('beat' + this.p); if (this.p === this.seq.length) { this.hit(1, 'Got it'); this.next(); } } else { this.miss('Wrong order'); this.next(); } return; } if (this.lim < 0) { this.miss('Too slow'); this.next(); } }
  buttons() { return { X: 'X', A: 'A', B: 'B', Y: 'Y' }; } hint() { return this.show > 0 ? 'Watch' : 'Now repeat it'; }
}
// hand over what they ask for
class Match extends Mini {
  init() { this.n = 7; this.next(); } next() { const l = this.mix(this.o.items || [['🏈', 'Ball'], ['🧢', 'Cap'], ['👕', 'Shirt'], ['🧤', 'Gloves'], ['🥤', 'Drink'], ['🧻', 'Towel']]).slice(0, 4); this.opt = l; this.q = floor(this.r(4)); this.lim = this.all = 4.2 - this.i * .25 - this.hard * .5; }
  tick(dt, i) { this.lim -= dt; for (const k of K) if (i.press[k]) { if (K[this.q] === k) this.hit(.6 + .4 * clamp(this.lim / this.all * 1.5, 0, 1), this.opt[this.q][1]); else this.miss('They wanted ' + this.opt[this.q][1].toLowerCase()); this.next(); return; } if (this.lim < 0) { this.miss('Too slow'); this.next(); } }
  buttons() { return Object.fromEntries(K.map((k, j) => [k, this.opt[j][1].toUpperCase()])); } hint() { return ''; }
}
// move the sight on to the target
class Aim extends Mini {
  init() { this.n = 6; this.x = this.y = 0; this.next(); } next() { this.a = this.r(6.28); this.cx = this.r(-.6, .6); this.cy = this.r(-.4, .4); this.v = 1 + this.i * .16 + this.hard * .4; this.lim = this.all = 4.6; this.tt = 0; }
  get tx() { return clamp(this.cx + cos(this.a + this.tt * this.v) * .3, -.92, .92); } get ty() { return clamp(this.cy + sin(this.a * 2 + this.tt * this.v * .8) * .28, -.82, .82); }
  tick(dt, i) { this.tt += dt; this.lim -= dt; this.x = clamp(this.x + i.mx * dt * 1.5, -1, 1); this.y = clamp(this.y + i.mz * dt * 1.5, -1, 1); const d = hypot((this.x - this.tx) * 1.7, this.y - this.ty); this.near = d < .24; if (i.press.A) { if (d < .24) { this.hit(d < .12 ? 1 : .75, d < .12 ? 'Bullseye' : 'Got it'); this.next(); } else { this.lim -= .8; this.tell('Off target', false); } } if (this.lim < 0) { this.miss('Gone'); this.next(); } }
  buttons() { return { A: this.o.verb || 'FIRE' }; } hint() { return 'Line it up'; }
}
// sweep the whole patch clean
class Scrub extends Mini {
  init() { this.n = 1; this.W = 18; this.H = 8; this.g = Array.from({ length: this.W * this.H }, (_, j) => this.rnd() < .8 ? 1 : 0); this.all = this.g.reduce((a, b) => a + b); this.x = 1; this.y = 1; this.lim = this.max = 15 - this.hard * 2; }
  get left() { return this.g.reduce((a, b) => a + b) / this.all; }
  tick(dt, i) { this.lim -= dt; this.x = clamp(this.x + i.mx * dt * 17, .5, this.W - .5); this.y = clamp(this.y - i.mz * dt * 13, .5, this.H - .5); for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (this.g[y * this.W + x] && hypot(x + .5 - this.x, y + .5 - this.y) < 1.75) { this.g[y * this.W + x] = 0; this.w = (this.w || 0) + 1; if (this.w % 14 === 0) this.ev.push('swish'); } const l = this.left; if (l < .03) { this.sum = .7 + .3 * clamp(this.lim / this.max * 2.2, 0, 1); this.i = 1; this.tell('Spotless', true); this.end = .8; } else if (this.lim < 0) { this.sum = (1 - l) * .75; this.i = 1; this.tell(l < .25 ? 'Nearly' : 'Time', l < .25); this.end = .8; } }
  buttons() { return {}; } hint() { return 'Cover all of it'; }
}
// keep it level
class Balance extends Mini {
  init() { this.n = 1; this.x = 0; this.v = 0; this.w = this.r(6); this.all = 11; this.ok = 0; this.drop = 0; }
  tick(dt, i) { const h = 1 + this.hard * .5; this.v += (this.x * 2.3 * h + sin(this.t * 1.7 + this.w) * 1.5 * h + sin(this.t * 3.9 + this.w) * .7 + i.mx * 5.2) * dt; this.v *= 1 - dt * 1.1; this.x += this.v * dt; if (abs(this.x) < .36) this.ok += dt; if (abs(this.x) > 1) { this.drop++; this.x = 0; this.v = 0; this.tell('Whoa!', false); this.ok = max(0, this.ok - 1.5); } if (this.t > this.all) { this.i = 1; this.sum = clamp(this.ok / this.all * 1.15, 0, 1); this.tell(this.drop ? 'Made it' : 'Rock steady', true); this.end = .8; } }
  buttons() { return {}; } hint() { return 'Lean against it'; }
}
// hammer the button
class Mash extends Mini {
  init() { this.n = 1; this.f = 0; this.lim = this.all = 8; }
  tick(dt, i) { this.lim -= dt; this.f = max(0, this.f - dt * (.1 + this.hard * .05)); if (i.press.A) { this.f += .042; this.bump = .12; this.ev.push('tap'); } this.bump = max(0, (this.bump || 0) - dt); if (this.f >= 1) { this.f = 1; this.i = 1; this.sum = .7 + .3 * clamp(this.lim / this.all * 2, 0, 1); this.tell('Done', true); this.end = .8; } else if (this.lim < 0) { this.i = 1; this.sum = this.f * .7; this.tell('Out of time', false); this.end = .8; } }
  buttons() { return { A: this.o.verb || 'GO GO GO' }; } hint() { return 'As fast as you can'; }
}
// weave through the crowd
class Dodge extends Mini {
  init() { this.n = 1; this.lane = 1; this.lx = 1; this.rows = []; this.at = 1; this.all = 13; this.got = this.hits = 0; let l = 1; for (let t = 1.2; t < 12.4; t += .78 - this.hard * .1) { const free = clamp(l + floor(this.r(3)) - 1, 0, 2); l = free; const row = [0, 1, 2].map(q => q === free ? this.rnd() < .5 ? 2 : 0 : this.rnd() < .68 ? 1 : 0); this.rows.push({ t, row }); } this.bonus = this.rows.reduce((a, r) => a + r.row.filter(q => q === 2).length, 0); }
  tick(dt, i) { const e = this.edge(i); if (e.x) { this.lane = clamp(this.lane + e.x, 0, 2); } this.lx += (this.lane - this.lx) * min(1, dt * 16); for (const r of this.rows) if (!r.d && this.t >= r.t) { r.d = true; const q = r.row[clamp(Math.round(this.lx), 0, 2)]; if (q === 1) { this.hits++; this.tell('Bump!', false); } else if (q === 2) { this.got++; r.row[Math.round(this.lx)] = 0; this.tell('+1', true); } } if (this.t > this.all) { this.i = 1; this.sum = clamp(1 - this.hits * .13 - (this.bonus - this.got) * .05, 0, 1); this.tell(this.hits ? 'There' : 'Clean run', true); this.end = .8; } }
  buttons() { return {}; } hint() { return 'Left and right'; }
}
// how many were there?
class Count extends Mini {
  init() { this.n = 4; this.next(); } next() { const [a, b, c] = this.o.icons || ['🏈', '🧢', '🥤']; this.ask = a; this.k = floor(this.r(3, 7)) + this.i; const list = [...Array(this.k).fill(a), ...Array(floor(this.r(2, 5))).fill(b), ...Array(floor(this.r(1, 4))).fill(c)], cells = this.mix(Array.from({ length: 24 }, (_, i) => i)); this.things = list.map((e, i) => ({ e, x: (cells[i] % 8 + .5 + this.r(-.2, .2)) / 8, y: (floor(cells[i] / 8) + .5 + this.r(-.18, .18)) / 3 })); const o = new Set([this.k]); while (o.size < 4) o.add(max(1, this.k + floor(this.r(-3, 4)))); this.opt = [...o].sort((a, b) => a - b); this.show = 2.2 - this.hard * .4; this.lim = 4.5; }
  tick(dt, i) { if (this.show > 0) { this.show -= dt; return; } this.lim -= dt; for (const [j, k] of K.entries()) if (i.press[k]) { if (this.opt[j] === this.k) this.hit(1, this.k + ' it is'); else this.miss('It was ' + this.k); this.next(); return; } if (this.lim < 0) { this.miss('It was ' + this.k); this.next(); } }
  buttons() { return Object.fromEntries(K.map((k, j) => [k, this.show > 0 ? '?' : String(this.opt[j])])); } hint() { return this.show > 0 ? 'Count the ' + this.ask : 'How many ' + this.ask + '?'; }
}
// find the odd one out
class Spot extends Mini {
  init() { this.n = 4; this.c = 7; this.next(); } next() { const [a, b] = this.pick(this.o.pairs || [['🏈', '🏉'], ['🧢', '🎩'], ['👕', '🎽']]); this.odd = floor(this.r(18)); this.cells = Array.from({ length: 18 }, (_, i) => i === this.odd ? b : a); this.find = b; this.lim = this.all = 6.5 - this.i * .4 - this.hard * .8; }
  tick(dt, i) { this.lim -= dt; const e = this.edge(i); if (e.x || e.z) { let x = this.c % 6, y = floor(this.c / 6); x = clamp(x + e.x, 0, 5); y = clamp(y - e.z, 0, 2); this.c = y * 6 + x; this.ev.push('tick'); } if (i.press.A) { if (this.c === this.odd) { this.hit(.65 + .35 * clamp(this.lim / this.all * 1.6, 0, 1), 'Found it'); this.next(); } else { this.lim -= 1.5; this.tell('Not that one', false); } } if (this.lim < 0) { this.miss('Slipped by'); this.next(); } }
  buttons() { return { A: 'PICK' }; } hint() { return 'Find ' + this.find; }
}
// follow the line
class Trace extends Mini {
  init() { this.n = 1; this.a = this.r(6); this.b = this.r(6); this.y = this.at(0); this.all = 11; this.ok = 0; this.log = []; } at(t) { return sin(t * 1.15 + this.a) * .55 + sin(t * 2.3 + this.b) * .24 * (1 + this.hard * .4); }
  tick(dt, i) { this.y = clamp(this.y + i.mz * dt * 1.9, -1, 1); const d = abs(this.y - this.at(this.t)); this.near = d < .14; if (this.near) this.ok += dt; this.log.push([this.t, this.y]); if (this.log.length > 400) this.log.shift(); if (this.t > this.all) { this.i = 1; this.sum = clamp((this.ok / this.all - .25) / .65, 0, 1); this.tell(this.sum > .85 ? 'Beautiful' : 'Good enough', this.sum > .4); this.end = .8; } }
  buttons() { return {}; } hint() { return 'Up and down, stay on the line'; }
}
// say the right thing
class Talk extends Mini {
  init() { this.n = 3; this.list = this.mix(this.o.lines || [['Who do you like today?', 'The home team, always', 'Either one', 'No comment']]); this.next(); } next() { const q = this.list[this.i % this.list.length]; this.q = q[0]; this.opt = this.mix([[q[1], 1], [q[2], .5], [q[3], 0]]); this.lim = this.all = 11; }
  tick(dt, i) { this.lim -= dt; for (const [j, k] of ['X', 'A', 'B'].entries()) if (i.press[k]) { const v = this.opt[j][1]; if (v) this.hit(v, v === 1 ? this.pick(['They love it', 'Nailed it', 'Big smile']) : 'That will do'); else this.miss('Yikes'); if (!this.end) this.next(); return; } if (this.lim < 0) { this.miss('Awkward silence'); if (!this.end) this.next(); } }
  buttons() { return { X: 'FIRST', A: 'SECOND', B: 'THIRD' }; } hint() { return 'What do you say?'; }
}
// wave it through or turn it back
class Judge extends Mini {
  init() { this.n = 7; this.next(); } next() { const o = this.o.rule || { ask: 'Nothing sharp, nothing glass', ok: ['🧢', '📱', '🧥', '🥨', '🎒'], bad: ['🔪', '🍾'] }; this.ask = o.ask; this.bad = this.rnd() < .45; this.card = this.mix(o.ok).slice(0, 3); if (this.bad) this.card[floor(this.r(3))] = this.pick(o.bad); this.lim = this.all = 3.6 - this.i * .15 - this.hard * .5; }
  tick(dt, i) { this.lim -= dt; const a = i.press.A, b = i.press.B; if (a || b) { if (!!b === this.bad) this.hit(.65 + .35 * clamp(this.lim / this.all * 1.5, 0, 1), this.bad ? 'Good catch' : 'Enjoy the game'); else this.miss(this.bad ? 'That was not allowed' : 'That was fine'); this.next(); return; } if (this.lim < 0) { this.miss('The line backs up'); this.next(); } }
  buttons() { return { A: (this.o.rule?.yes || 'Let it in').toUpperCase(), B: (this.o.rule?.no || 'Stop it').toUpperCase() }; } hint() { return this.ask; }
}
// three bins, one belt
class Sort extends Mini {
  init() { this.n = 10; this.bins = this.o.bins || [['♻️', 'Recycle', ['🥤', '📰', '🥫']], ['🗑️', 'Trash', ['🍗', '🧻', '🦴']], ['🧳', 'Lost', ['📱', '🧢', '🔑']]]; this.next(); } next() { this.b = floor(this.r(3)); this.item = this.pick(this.bins[this.b][2]); this.p = 0; this.v = .34 + this.i * .03 + this.hard * .08; }
  tick(dt, i) { this.p += dt * this.v; for (const [j, k] of ['X', 'A', 'B'].entries()) if (i.press[k]) { if (j === this.b) this.hit(1, this.bins[j][1]); else this.miss('Wrong one'); this.next(); return; } if (this.p > 1) { this.miss('Fell off'); this.next(); } }
  buttons() { return Object.fromEntries(['X', 'A', 'B'].map((k, j) => [k, this.bins[j][1].toUpperCase()])); } hint() { return 'Send it the right way'; }
}
// get under it
class Catch extends Mini {
  init() { this.n = 9; this.x = 0; this.v = 0; this.list = []; for (let i = 0; i < 9; i++) this.list.push({ t: .5 + i * (1.15 - this.hard * .15), x: this.r(-.85, .85), d: this.r(-.35, .35), e: this.pick(this.o.icons || ['🏈']) }); }
  at(f) { const k = clamp((this.t - f.t) / 1.7, 0, 1); return { x: clamp(f.x + f.d * k, -.95, .95), y: 1 - k * k * .35 - k * .65 }; }
  tick(dt, i) { this.v += (i.mx * 1.9 - this.v) * min(1, dt * 14); this.x = clamp(this.x + this.v * dt, -1, 1); for (const f of this.list) if (!f.d2 && this.t - f.t > 1.7) { f.d2 = true; const d = abs(this.at(f).x - this.x); if (d < .2) this.hit(d < .1 ? 1 : .8, 'Got it'); else this.miss('Dropped'); } }
  buttons() { return {}; } hint() { return 'Left and right, get under it'; }
}
export const MINIS = { stop: Stop, fill: Fill, rhythm: Rhythm, order: Order, match: Match, aim: Aim, scrub: Scrub, balance: Balance, mash: Mash, dodge: Dodge, count: Count, spot: Spot, trace: Trace, talk: Talk, judge: Judge, sort: Sort, catch: Catch };
export const makeMini = (k, o) => Object.assign(new MINIS[k](o), { key: k });
