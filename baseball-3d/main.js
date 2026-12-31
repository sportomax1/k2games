// Full Count: menus, the game loop, controls and the on-field jobs. Off-field jobs are in jobs.js.
import * as T from 'three';
import { loadAssets } from './assets.js';
import { Stage } from './stage.js';
import { World } from './world.js';
import { Sound } from './audio.js';
import { Game, inZone } from './sim.js';
import { TEAMS, LEAGUES, PITCHES, roster } from './teams.js';
import { badge, hex } from './uniform.js';
import { JOBS, makeJob } from './jobs.js';

const $ = id => document.getElementById(id), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), cap = s => s[0].toUpperCase() + s.slice(1), ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n] || 'th');
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('fullcount.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('fullcount.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const cfg = { you: 'NY', opp: 'CA', league: 'men', role: 'team', mode: 'game', innings: 3, level: 0, tod: 'night', at: 'home', throws: 'auto', field: 'auto', q: matchMedia('(pointer:coarse)').matches ? 'med' : 'high', mute: false, pa: true, ...store.get('cfg', {}) };
const idx = id => Math.max(0, TEAMS.findIndex(t => t.id === id));
let stage, world, sound = new Sound(), g = null, state = 'boot', job = null, side = 1, slot = 0, cup = store.get('cup', null), paused = false, coarse = matchMedia('(pointer:coarse)').matches;
const aim = [0, 0.8], keys = new Set(), ui = { wait: 0, call: 0, fb: 0, slow: 1, replay: 0 };

// ---- little screen helpers
function big(t, s = '', d = 1.7) { const e = $('call'); e.children[0].textContent = t; e.children[1].textContent = s; e.classList.add('on'); ui.call = d; }
function note(t, d = 1.5) { const e = $('fb'); e.textContent = t; e.classList.add('on'); ui.fb = d; }
function tip(t) { const e = $('tip'); e.hidden = !t; ui.tip = t ? 7 : 0; if (t) e.innerHTML = t; }
let panelKey = ''; function panel(key, html, bind) { if (key === panelKey) return; panelKey = key; const e = $('panel'); e.hidden = !html; e.innerHTML = html || ''; if (bind) bind(e); }
const hit = (el, f) => el?.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sound.start(); f(e); });
const click = (el, f) => el?.addEventListener('click', e => { sound.start(); sound.click(); f(e); });

// ---- menu
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
function card(s) {
  const t = TEAMS[idx(s ? cfg.opp : cfg.you)];
  return `<section class="club${slot === s ? ' act' : ''}" data-s="${s}" style="--t:${hex(t.main)}"><div class="hd"><canvas width="108" height="108"></canvas><div><span>${s ? 'Opponent' : 'Your club'}</span><h3>${t.city} ${t.name}</h3></div></div>
  <select aria-label="${s ? 'Opponent' : 'Your club'}">${TEAMS.map(q => `<option value="${q.id}"${q === t ? ' selected' : ''}>${q.state}: ${q.name} (${q.ovr})</option>`).join('')}</select>
  <div class="rt">${[['Overall', t.ovr], ['Bats', t.bat], ['Arms', t.pit], ['Gloves', t.fld]].map(([k, v]) => `<span>${k}</span><i style="--v:${(v - 55) * 2.3}%"></i><b>${v}</b>`).join('')}</div>
  <p>${stars(t.prestige)} Since ${t.est}. ${t.titles ? `${t.titles} title${t.titles > 1 ? 's' : ''}.` : 'Still chasing a first title.'}<br>${t.park.name}</p></section>`;
}
const opt = (k, label, o) => `<label>${label} <select data-k="${k}">${Object.entries(o).map(([v, n]) => `<option value="${v}"${String(cfg[k]) === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
function menu() {
  state = 'menu'; document.body.classList.remove('play'); $('hud').hidden = $('card').hidden = true; panel('', ''); tip(''); $('sheet').hidden = true; const m = $('menu'), top = m.scrollTop; m.hidden = false; const derby = cfg.mode === 'derby';
  m.innerHTML = `<div class="in"><header><h1>Full Count</h1><a href="index.html">K2 Games</a></header>
  <div class="row"><div class="seg" role="group" aria-label="Mode">${Object.entries({ game: 'Single game', cup: 'Pennant run', derby: 'Home run derby' }).map(([k, n]) => `<button data-mode="${k}" class="${cfg.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="seg" role="group" aria-label="League">${Object.entries(LEAGUES).map(([k, n]) => `<button data-lg="${k}" class="${cfg.league === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <div class="vs">${card(0)}${card(1)}</div>
  <div class="row"><button class="go" id="go">${derby ? 'Step up' : cfg.mode === 'cup' && cup?.you === cfg.you ? `Play round ${cup.round + 1}` : 'Play ball'}</button>${opt('innings', 'Innings', { 1: 1, 3: 3, 6: 6, 9: 9 })}${opt('level', 'Skill', { 0: 'Rookie', 1: 'Pro', 2: 'All-Star' })}</div>
  ${cfg.mode === 'cup' ? `<p>${cup?.you === cfg.you ? `Round ${cup.round + 1} of 4 against ${TEAMS[idx(cup.opps[cup.round])].city}.` : 'Win four straight against stronger and stronger clubs to take the pennant.'}</p>` : ''}
  ${derby ? '' : `<h2>Your job today</h2><div class="roles">${Object.entries(JOBS).map(([k, j]) => `<button data-r="${k}" class="${cfg.role === k ? 'on' : ''}"><b>${j.n}</b><span>${j.d}</span></button>`).join('')}</div>`}
  <div class="opts">${opt('tod', 'Time', { day: 'Day', dusk: 'Dusk', night: 'Night' })}${opt('at', 'You are', { home: 'Home', away: 'Away' })}${opt('throws', 'Throws', { auto: 'Automatic', manual: 'You choose' })}${opt('field', 'Fielding', { auto: 'Automatic', manual: 'You run' })}${opt('q', 'Graphics', { high: 'High', med: 'Medium', low: 'Low' })}</div>
  <h2>Pick from the map</h2><svg id="map" viewBox="42 0 905 600" role="group" aria-label="Pick a state">${TEAMS.map(t => `<path d="${t.path}" data-t="${t.id}" tabindex="0" role="button" aria-label="${t.state}: ${t.name}" fill="${hex(t.main)}" class="${t.id === cfg.you ? 'p0' : t.id === cfg.opp ? 'p1' : ''}"><title>${t.city} ${t.name}</title></path>`).join('')}</svg>
  <div class="row"><button id="help">How to play</button><button id="snd">Sound: ${cfg.mute ? 'off' : 'on'}</button><button id="pa">Announcer: ${cfg.pa ? 'on' : 'off'}</button></div></div>`;
  m.scrollTop = top; m.querySelectorAll('.club').forEach(e => { const s = +e.dataset.s, t = TEAMS[idx(s ? cfg.opp : cfg.you)]; e.querySelector('canvas').getContext('2d').drawImage(badge(t, 108), 0, 0); e.addEventListener('click', q => { if (q.target.tagName !== 'SELECT' && slot !== s) { slot = s; menu(); } }); e.querySelector('select').onchange = q => pickTeam(s, q.target.value); });
  const save = () => { store.set('cfg', cfg); menu(); }; m.querySelectorAll('[data-mode]').forEach(e => click(e, () => { cfg.mode = e.dataset.mode; save(); })); m.querySelectorAll('[data-lg]').forEach(e => click(e, () => { cfg.league = e.dataset.lg; save(); })); m.querySelectorAll('[data-r]').forEach(e => click(e, () => { cfg.role = e.dataset.r; save(); }));
  m.querySelectorAll('[data-k]').forEach(e => (e.onchange = () => { cfg[e.dataset.k] = /innings|level/.test(e.dataset.k) ? +e.value : e.value; if (e.dataset.k === 'q') stage.quality(cfg.q); save(); backdrop(); })); m.querySelectorAll('#map path').forEach(e => { const f = () => pickTeam(slot, e.dataset.t); e.onclick = f; e.onkeydown = q => { if (q.key === 'Enter' || q.key === ' ') { q.preventDefault(); f(); } }; });
  click($('go'), play); click($('help'), help); click($('snd'), () => { cfg.mute = !cfg.mute; sound.mute(cfg.mute); save(); }); click($('pa'), () => { cfg.pa = sound.pa = !cfg.pa; save(); });
}
function pickTeam(s, id) { const o = s ? 'you' : 'opp', me = s ? 'opp' : 'you'; if (cfg[o] === id) cfg[o] = cfg[me]; cfg[me] = id; store.set('cfg', cfg); menu(); backdrop(); }
let bj; function backdrop() { clearTimeout(bj); bj = setTimeout(() => { if (state !== 'menu') return; const [a, h] = sides(); world.setPark(h, a, cfg.tod, cfg.q); boardIdle(h); }, 350); }
const sides = () => { const y = TEAMS[idx(cfg.you)], o = TEAMS[idx(oppId())]; return cfg.at === 'home' || cfg.mode === 'derby' ? [o, y] : [y, o]; };
const oppId = () => (cfg.mode === 'cup' && cup?.you === cfg.you ? cup.opps[cup.round] : cfg.opp);
function boardIdle(h) { world.park.board((x, W, H) => { x.fillStyle = hex(h.main); x.fillRect(0, 0, W, H); x.drawImage(badge(h, 256), W / 2 - 128, 20); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 92px "Barlow Condensed"'; x.fillText(`${h.city} ${h.name}`.toUpperCase(), W / 2, 372, 960); }); }
function sheet(html, cls) { const s = $('sheet'); s.hidden = false; s.firstElementChild.innerHTML = html; s.firstElementChild.className = 'box ' + (cls || ''); return s.firstElementChild; }
function help() {
  const b = sheet(`<h2>How to play</h2><p><b>Batting.</b> Move the gold ring over the pitch with the mouse, stick, arrow keys or a drag, and swing as the ball reaches the plate. Swing early to pull it, late to go the other way. Hit under the ball to lift it. <kbd>Space</kbd> or click swings, <kbd>X</kbd> or right click swings for power, <kbd>B</kbd> bunts, <kbd>S</kbd> sends a runner.</p>
  <p><b>Running.</b> Runners look after themselves. <kbd>E</kbd> sends them for one more base, <kbd>Q</kbd> calls them back.</p><p><b>Pitching.</b> Choose a pitch with <kbd>1</kbd> to <kbd>4</kbd>, aim, press to start, then press again when the closing ring meets the circle. The closer you are, the truer the pitch.</p>
  <p><b>Fielding.</b> <kbd>1</kbd> first, <kbd>2</kbd> second, <kbd>3</kbd> third, <kbd>4</kbd> home chooses the throw. Turn on "You run" to chase the ball yourself with the arrow keys or a drag.</p><p>Gamepads work too: left stick aims, A swings or pitches, X is power, B bunts, bumpers move the runners. <kbd>Esc</kbd> pauses.</p><div class="row"><button class="go" id="ok">Got it</button></div>`); click(b.querySelector('#ok'), () => ($('sheet').hidden = true));
}

// ---- starting and ending a game
async function play() {
  sound.start(); sound.mute(cfg.mute); sound.pa = cfg.pa; const derby = cfg.mode === 'derby';
  if (cfg.mode === 'cup' && cup?.you !== cfg.you) { const me = idx(cfg.you), pool = TEAMS.filter((t, i) => i !== me).sort((a, b) => a.ovr - b.ovr), pick = (a, b) => pool[Math.floor(pool.length * (a + Math.random() * (b - a)))].id; cup = { you: cfg.you, round: 0, opps: [pick(0, 0.3), pick(0.35, 0.6), pick(0.65, 0.85), pick(0.9, 1)] }; store.set('cup', cup); }
  state = 'load'; $('menu').hidden = true; const L = $('load'); L.classList.remove('off'); L.querySelector('p').textContent = 'Teams are taking the field'; const bar = v => (L.querySelector('i').style.width = v * 100 + '%'); bar(0.02); await new Promise(r => setTimeout(r, 30));
  const [a, h] = sides(), R = [a, h].map(t => roster(TEAMS.indexOf(t), cfg.league)); world.setPark(h, a, cfg.tod, cfg.q); bar(0.2); await world.build(R, v => bar(0.2 + v * 0.8)); side = cfg.at === 'home' ? 1 : 0;
  const J = JOBS[derby ? 'team' : cfg.role]; if (derby) side = 0;
  g = new Game(derby ? [R[1], R[0]] : R, { innings: cfg.innings, user: J.watch ? -1 : side, level: cfg.level, park: h.park, throws: cfg.throws, field: cfg.field, mine: derby ? { bat: true, pit: false } : J.mine ? J.mine(R[side]) : { bat: false, pit: false }, orders: J.orders ? { bat: 'normal', pit: 'normal' } : null, umpire: !!J.umpire, derby: derby ? [6, 9, 12][cfg.level] : 0 });
  if (derby) { const s = world.squads; world.squads = [s[1], s[0]]; const b = R[1].order.slice().sort((p, q) => q.pow - p.pow)[0]; g.side[0].up = R[1].order.indexOf(b); }
  job = makeJob(derby ? 'team' : cfg.role, api); state = 'play'; document.body.classList.add('play'); $('hud').hidden = false; ui.wait = 1.2; ui.half = -1; world.reset(); world.hype = 0.2; hud(); board(); L.classList.add('off'); paused = false; job.start?.(); intro(derby, h);
  if (cfg.q !== 'low') fpsWatch.reset();
}
function intro(derby, h) { sound.organ('charge'); if (derby) big('Home Run Derby', `Ten outs. Beat ${g.derby.goal}.`, 2.4); else { big(h.park.name, `${TEAMS[idx(cfg.you)].name} vs ${TEAMS[idx(oppId())].name}`, 2.2); sound.say(`Welcome to ${h.park.name}. Play ball!`); } world.shot([-9, 13, 19], [-6, 3, -50], 46, 3, true); ui.intro = 2.4; }
const line = () => { const n = Math.max(g.innings, g.inn), S = g.side; return `<div class="tw"><table><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr>${S.map(s => `<tr><td>${s.t.team.city}</td>${Array.from({ length: n }, (_, i) => `<td>${s.runs[i] ?? ''}</td>`).join('')}<td class="h">${s.r}</td><td class="h">${s.h}</td><td>${s.e}</td></tr>`).join('')}</table></div>`; };
function finish() {
  state = 'over'; panel('', ''); $('card').hidden = true; tip(''); let html, win;
  if (g.derby) { const d = g.derby; win = d.n > d.goal; const best = Math.max(store.get('derby', 0), d.n); store.set('derby', best); html = `<h2>${win ? 'Derby champion' : 'Out of outs'}</h2><div class="grade"><b>${d.n}</b><div>home runs against a mark of ${d.goal}<br>Longest ${Math.round(d.best * 3.2808)} ft<br>Your record ${best}</div></div>`; }
  else {
    const [a, h] = g.side, w = h.r > a.r ? 1 : 0; win = w === side; const all = g.side.flatMap((s, t) => s.bat.map(b => ({ b, t }))).sort((p, q) => val(q.b) - val(p.b)).slice(0, 5), rep = job.report?.(win);
    html = `<h2>${g.side[w].t.team.city} win${/s$/.test(g.side[w].t.team.city) ? '' : 's'} ${Math.max(a.r, h.r)}-${Math.min(a.r, h.r)}</h2>${rep ? `<div class="grade"><b>${rep.g}</b><div>${rep.t}</div></div>` : ''}${line()}<div class="tw"><table><tr><th>Top bats</th><th>AB</th><th>H</th><th>HR</th><th>RBI</th><th>BB</th></tr>${all.map(({ b, t }) => `<tr><td>${b.p.name}, ${g.side[t].t.team.id}</td><td>${b.ab}</td><td>${b.h}</td><td>${b.hr}</td><td>${b.rbi}</td><td>${b.bb}</td></tr>`).join('')}<tr><th>Pitching</th><th>IP</th><th>H</th><th>R</th><th>K</th><th>BB</th></tr>${g.side.map(s => s.arms.map(p => `<tr><td>${p.p.name}, ${s.t.team.id}</td><td>${Math.floor(p.outs / 3)}.${p.outs % 3}</td><td>${p.h}</td><td>${p.r}</td><td>${p.k}</td><td>${p.bb}</td></tr>`).join('')).join('')}</table></div>`;
    if (cfg.mode === 'cup' && cup) { if (win) { cup.round++; if (cup.round >= 4) { html = `<h2>Pennant winners</h2><p>${TEAMS[idx(cfg.you)].city} went four for four. Hang the banner.</p>` + html; world.fireworks(20); world.fx.confetti(20, [world.park.p.main, 0xf4f3ee, 0xf4c34a]); cup = null; } } else { html += `<p>The run ends in round ${cup.round + 1}. A new one starts whenever you are ready.</p>`; cup = null; } store.set('cup', cup); }
  }
  if (win) { world.fireworks(9); world.fx.confetti(9, [world.park.p.main, 0xf4f3ee, 0xf4c34a]); sound.organ('charge'); } const next = cfg.mode === 'cup' && cup && win; setTimeout(() => { if (state !== 'over') return; const b = sheet(html + `<div class="row"><button class="go" id="again">${next ? 'Next round' : 'Play again'}</button><button id="home">Main menu</button></div>`); click(b.querySelector('#again'), () => { $('sheet').hidden = true; play(); }); click(b.querySelector('#home'), quit); }, 2600);
}
const val = b => b.h + b.hr * 3 + b.rbi * 1.5 + b.d2 + b.d3 * 2 + b.bb * 0.5;
function quit() { job?.end?.(); $('sheet').hidden = true; g = null; job = null; world.clearSquads(); world.ball.visible = false; world.zone.visible = world.pci.visible = world.pciDot.visible = world.mark.visible = world.meter.visible = world.spot.visible = false; paused = false; menu(); backdrop(); }
function pause() {
  if (state !== 'play') return; paused = true; const mine = g.user === 1 - g.half && (g.mine.pit || g.orders); const b = sheet(`<h2>Time out</h2>${g.derby ? '' : line()}<div class="row"><button class="go" id="res">Resume</button><button id="h2">How to play</button><button id="q2">Graphics: ${cap(cfg.q)}</button><button id="m2">Sound: ${cfg.mute ? 'off' : 'on'}</button><button id="out">Leave game</button></div>${mine ? `<p>Bullpen</p><div class="row">${g.def.t.arms.map((p, i) => `<button data-arm="${i}"${i === g.def.arm || g.def.used?.includes(i) || g.phase !== 'ready' ? ' disabled' : ''}>${p.name} (${p.velo} speed, ${p.ctl} control)</button>`).join('')}</div>` : ''}`);
  const res = () => { $('sheet').hidden = true; paused = false; }; click(b.querySelector('#res'), res); click(b.querySelector('#out'), quit); click(b.querySelector('#m2'), () => { cfg.mute = !cfg.mute; sound.mute(cfg.mute); store.set('cfg', cfg); pause(); }); click(b.querySelector('#q2'), () => { cfg.q = { high: 'med', med: 'low', low: 'high' }[cfg.q]; stage.quality(cfg.q); store.set('cfg', cfg); pause(); }); click(b.querySelector('#h2'), () => { help(); click($('ok'), () => pause()); }); b.querySelectorAll('[data-arm]').forEach(e => click(e, () => { g.bringIn(+e.dataset.arm); res(); }));
}

// ---- scorebug, player card, video board
const plain = v => ['outs', 'bases'].forEach(i => $(i).toggleAttribute('hidden', v));
function hud() {
  if (!g) return; if (g.derby) { const d = g.derby, t = g.side[0].t.team; $('t0').innerHTML = `<i></i><b>${t.id}</b><span>${d.n}</span>`; $('t0').style.setProperty('--t', hex(t.main)); $('t1').innerHTML = `<i></i><b>MARK</b><span>${d.goal}</span>`; $('cnt').textContent = d.max - d.outs; $('inn').textContent = 'HR'; $('arrow').textContent = ''; plain(true); return; } plain(false);
  g.side.forEach((s, i) => { const e = $('t' + i), t = s.t.team; if (!e.children[1]) e.innerHTML = '<i></i><b></b><span></span>'; e.style.setProperty('--t', hex(t.main)); e.children[1].textContent = t.id; e.children[2].textContent = s.r; e.classList.toggle('up', i === g.half); }); $('inn').textContent = g.inn; $('arrow').textContent = g.half ? '▼' : '▲'; $('cnt').textContent = `${g.balls}-${g.strikes}`; [...$('outs').children].forEach((e, i) => e.classList.toggle('on', i < g.outs));
  const on = [0, 0, 0]; if (g.phase === 'play') { for (const r of g.runners) if (!r.out && !r.home && r.s >= 0.95) on[Math.min(2, Math.round(r.s) - 1)] = 1; } else g.on.forEach((r, i) => (on[i] = r ? 1 : 0)); const b = $('bases').children; b[0].classList.toggle('on', !!on[1]); b[1].classList.toggle('on', !!on[2]); b[2].classList.toggle('on', !!on[0]);
}
function showCard(p, team, sub, bar) { const e = $('card'); e.hidden = false; e.style.setProperty('--t', hex(team.main)); e.innerHTML = `<b>${p.no} ${p.name}</b><span>${sub}</span>${bar != null ? `<div class="bar" title="Energy"><i style="width:${bar * 100}%"></i></div>` : ''}`; }
function board(msg, sub) {
  if (!g || !world.park) return; const A = g.side[0].t.team, H = g.side[1].t.team, bt = g.bat.t.team, p = g.batter, st = g.bat.bat[g.bat.up];
  world.park.board((x, W, Ht) => {
    const txt = (s, X, Y, z, al = 'left', c = '#fff', w = 900) => { x.font = `800 ${z}px "Barlow Condensed"`; x.textAlign = al; x.fillStyle = c; x.fillText(s, X, Y, w); }; x.fillStyle = '#0a111c'; x.fillRect(0, 0, W, Ht);
    if (msg) { x.fillStyle = hex(bt.main); x.fillRect(0, 0, W, Ht); x.globalAlpha = 0.16; x.drawImage(badge(bt, 400, false), 330, 8); x.globalAlpha = 1; txt(msg.toUpperCase(), W / 2, 230, 176, 'center', '#fff', 980); if (sub) txt(sub, W / 2, 340, 78, 'center', '#ffe9b0', 960); return; }
    [A, H].forEach((t, i) => { x.fillStyle = hex(t.main); x.fillRect(0, i * 96, 600, 92); txt(t.city.toUpperCase(), 22, i * 96 + 70, 68, 'left', '#fff', 440); txt(g.derby ? '' : g.side[i].r, 556, i * 96 + 73, 82, 'center'); }); x.fillStyle = '#152238'; x.fillRect(612, 0, 412, 188); txt(g.derby ? `HR ${g.derby.n}` : `${g.half ? 'BOT' : 'TOP'} ${g.inn}`, 636, 78, 74); if (!g.derby) { txt(`${g.balls}-${g.strikes}`, 636, 164, 80, 'left', '#f4c34a'); txt(`${g.outs} OUT`, 1000, 162, 66, 'right'); }
    x.fillStyle = hex(bt.main); x.fillRect(0, 200, W, 216); x.globalAlpha = 0.9; x.drawImage(badge(bt, 200), 20, 208); x.globalAlpha = 1; txt(`${p.no}  ${p.name}`.toUpperCase(), 250, 300, 92, 'left', '#fff', 740); txt(`${p.pos}   Contact ${p.con}   Power ${p.pow}   Today ${st.h} for ${st.ab}`, 252, 376, 54, 'left', '#ffe9b0', 740);
  });
}

// ---- what happens on the field, told in sound, words and motion
const verb = { single: 'Single', double: 'Double', triple: 'Triple', inside: 'Inside the park!', error: 'Error', fc: "Fielder's choice", sacfly: 'Sacrifice fly' };
const ownSide = t => (JOBS[cfg.role].watch && !g.derby ? t === 1 : t === side);
function cheer(t, k) { const good = t === 1; world.hype = Math.max(world.hype, good ? k : k * 0.3); world.away = Math.max(world.away || 0, good ? 0.08 : k); }
function onEvent(e) {
  const W = world, half = g.half, bat = W.who(half, g.batter);
  switch (e.e) {
    case 'windup': { const p = W.who(1 - half, g.pitcher); p.play('pitch'); W.mark.visible = false; board(); break; }
    case 'release': ui.mph = e.mph; ui.kind = e.kind; break;
    case 'swing': bat.play(e.bunt ? 'bunt' : 'swing', { mirror: g.batter.bats === 'L', h: clamp(e.h || 0.8, 0.35, 1.3) / bat.h.scale }); if (!e.bunt) sound.whoosh(); break;
    case 'contact': sound.crack(clamp((e.ev - 60) / 50)); W.hist.length = 0; W.shake = e.ev > 95 ? 0.12 : 0.03; if (e.ev > 95 && !e.foul) cheer(half, 0.75); speed(`<b>${Math.round(e.ev)}</b> mph off the bat${e.la > 8 ? `, <b>${Math.round(e.la)}°</b>` : ''}`); if (g.userBats || g.derby) timing(e.late); ui.deep = e.ev > 97 && e.la > 18 && e.la < 42; break;
    case 'strike': sound.mitt(1); speed(); if (e.swinging && e.last && g.userBats) timing(e.last.late, true); if (e.n < 3) { note(e.swinging ? 'Swing and a miss' : 'Strike', 1); cheer(1 - half, 0.3); } W.umps[0].play('strikecall', { mirror: false }); break;
    case 'ball': sound.mitt(0.8); speed(); note('Ball', 0.9); break;
    case 'foul': note('Foul', 1); break;
    case 'strikeout': big('Strikeout', `${e.p.name} ${e.swinging ? 'goes down swinging' : 'caught looking'}`); cheer(1 - half, 0.8); W.who(1 - half, g.pitcher).play('pump'); W.hold = e.p; W.who(half, e.p).play('batdown', { mirror: e.p.bats === 'L' }); board('Strikeout'); break;
    case 'walk': big('Walk', `${e.p.name} takes first`, 1.3); break; case 'hbp': big('Hit by pitch', `${e.p.name} takes first`, 1.4); break;
    case 'dive': e.F.act = W.t + 1.25; e.F.actor?.play('dive', {}); e.F.actor?.face(g.ball.x, g.ball.z); W.puff(e.F.x, e.F.z, 16); e.F.actor?.h.soil(0.35, 0.6); break;
    case 'throw': e.F.act = W.t + 0.8; e.F.actor?.play('throwb'); e.F.actor?.face(g.ball.to[0], g.ball.to[1]); break;
    case 'receive': sound.mitt(0.9); break; case 'field': sound.mitt(0.4); break; case 'bounce': if (Math.hypot(e.x, e.z) < 48) W.puff(e.x, e.z, 7); sound.step(); break; case 'wall': sound.burst(180, 0.8, 1.4, 0.25, 'lowpass'); cheer(half, 0.7); break;
    case 'catch': sound.mitt(1.1); big(e.dive ? 'What a catch' : 'Out', `${e.p.name}${e.foul ? ' in foul ground' : ''}`, 1.2); cheer(1 - half, e.dive ? 1 : 0.5); break;
    case 'error': note(`Bobbled by ${e.p.last}`, 1.6); break;
    case 'out': if (e.how !== 'fly') { big(e.dp >= 2 ? (e.dp > 2 ? 'Triple play' : 'Double play') : 'Out', e.how === 'tag' ? `${e.p.last} is tagged` : e.how === 'double' ? `${e.p.last} doubled off` : '', 1.1); cheer(1 - half, e.dp >= 2 ? 1 : 0.5); W.umps[1].play('outcall', { mirror: false }); } break;
    case 'safe': if (e.close) { W.umps[1].play('safecall', { mirror: false }); note('Safe', 0.9); } cheer(half, 0.55); break;
    case 'run': note(`${e.p.last} scores`, 1.5); cheer(half, 0.9); hud(); board(); break; case 'stolen': big('Stolen base', e.p.name, 1.4); break; case 'lead': note(`${e.r.p.last} will run`, 1.2); break;
    case 'homer': { const ft = Math.round(e.dist * 3.2808); big(e.n === 4 ? 'Grand slam' : 'Home run', `${e.p.name}, ${ft} feet`, 3.2); cheer(half, half === 1 || g.derby ? 1.2 : 0.6); board(e.n === 4 ? 'Grand slam' : 'Home run', `${ft} FT   ${Math.round(e.ev)} MPH`); if (half === 1 || g.derby) { W.fireworks(4.5); sound.horn(); } ui.hr = 3.4; sound.say(e.n === 4 ? 'Grand slam!' : 'It is gone! Home run!', { rate: 1.1, now: true }); break; }
    case 'double': big('Ground rule double', e.p.name, 1.5); break;
    case 'result': if (verb[e.res]) { big(verb[e.res], e.p.name + (e.runs ? `, ${e.runs} in` : ''), 1.4); board(verb[e.res], e.runs ? `${e.runs} RUN${e.runs > 1 ? 'S' : ''} SCORE` : ''); } break;
    case 'half': big(`${e.half ? 'Bottom' : 'Top'} of the ${ord(e.inn)}`, `${g.bat.t.team.city} batting`, 1.9); sound.organ(e.inn === 7 && e.half ? 'charge' : 'up'); ui.wait = 2.1; ui.intro = 2; W.reset(); W.shot([-9, 12, 19], [-4, 3, -50], 44, 2.5, true); break;
    case 'reliever': { const a = W.squads[1 - half].get('P'); if (a) { a.p = e.p; a.lefty = a.a.lefty = e.p.throws === 'L'; a.h.relabel(e.p.last, e.p.no); const s = a.lefty ? 'R' : 'L'; a.h.b['hand' + s].add(a.glove); a.glove.scale.x = (a.lefty ? -1 : 1) * 1.12; a.glove.rotation.y = (a.lefty ? 1 : -1) * Math.PI / 2; } big('Pitching change', e.p.name, 1.8); sound.say(`Now pitching, number ${e.p.no}, ${e.p.last}`); ui.wait = 1.8; break; }
    case 'derbyout': note(`${g.derby.max - g.derby.outs} outs left`, 1.1); break;
    case 'final': big(g.derby ? 'That is the derby' : e.walkoff ? 'Walk-off!' : 'Ball game', '', 2.4); world.hype = 1; finish(); break;
  }
  job?.event?.(e); if (state === 'play') hud();
}
function speed(t) { const e = $('spd'); e.hidden = false; e.innerHTML = t || `<b>${Math.round(ui.mph)}</b> mph ${ui.kind}`; ui.spd = 2.4; }
function timing(l, miss) { const w = Math.abs(l); note(w < 0.014 ? (miss ? 'On time, wrong spot' : 'Perfect timing') : `${w > 0.045 ? 'Way too ' : w > 0.026 ? 'Too ' : 'A little '}${l < 0 ? 'early' : 'late'}`, 1.4); }

// ---- your controls while the ball is live
function mode() { if (!g || state !== 'play') return ''; if (job?.own) return 'job'; if (g.userBats || g.derby) return 'bat'; if (g.userPitches) return 'pit'; return 'watch'; }
const pick = { k: 0 }; let call = null;
function swing(o = {}) { if (mode() !== 'bat' || paused) return; const P = g.pitch; if (g.phase !== 'pitch' || !P) return; let [x, y] = aim; const as = [0.45, 0.22, 0.08][g.level] + (coarse ? 0.12 : 0); x += (P.tx - x) * as; y += (P.ty - y) * as; g.swing(x, y, o); }
function pitchKey() {
  if (mode() !== 'pit' || paused) return; if (g.phase === 'ready' && ui.wait <= 0) { const kinds = g.pitcher.kinds; call = { kind: kinds[pick.k % kinds.length], tx: clamp(aim[0], -0.7, 0.7), ty: clamp(aim[1], 0.1, 1.6), acc: 0.42 }; ui.met = null; g.windup(call, PITCHES); }
  else if (g.phase === 'windup' && call && ui.met == null) { const d = Math.abs(g.pt - 0.95); ui.met = g.pt; call.acc = clamp(1 - d / 0.3); note(call.acc > 0.88 ? 'Perfect release' : call.acc > 0.6 ? 'Good release' : g.pt < 0.95 ? 'Released early' : 'Released late', 1); }
}
function throwKey(b) { if (g?.userPitches && g.phase === 'play') { g.want = b; if (g.holder) g.throwTo(b); } }
function runKey(d) { if (g?.userBats || (g && g.user === g.half && g.phase === 'play')) { g.adv = d; for (const r of g.runners || []) r.pushed = 0; note(d > 0 ? 'Go, go, go' : 'Get back', 0.8); } }
function stealKey() { if (mode() === 'bat' && g.phase !== 'play') { if (g.on.some(Boolean)) { if (!g.steal()) note('Holding the runner', 1); } } }
function controls() {
  const m = mode(), live = g.phase === 'play'; if (m === 'job') return;
  if (m === 'bat') { if (live) panel('run', '<button data-a="back">Back <small>Q</small></button><button data-a="go">Next base <small>E</small></button>', e => { hit(e.querySelector('[data-a=back]'), () => runKey(-1)); hit(e.querySelector('[data-a=go]'), () => runKey(1)); }); else { const st = g.on.some(Boolean) && !g.derby; panel('bat' + st, `${st ? '<button data-a="st">Steal <small>S</small></button>' : ''}${g.derby ? '' : '<button data-a="bu">Bunt <small>B</small></button>'}<button class="mid" data-a="pw">Power</button><button class="big" data-a="sw">Swing</button>`, e => { hit(e.querySelector('[data-a=sw]'), () => swing()); hit(e.querySelector('[data-a=pw]'), () => swing({ power: true })); hit(e.querySelector('[data-a=bu]'), () => swing({ bunt: true })); hit(e.querySelector('[data-a=st]'), stealKey); }); } }
  else if (m === 'pit') { if (live) panel('fld', '<div class="dia"><button class="b2" data-b="2">2nd</button><button class="b3" data-b="3">3rd</button><button class="b1" data-b="1">1st</button><button class="b0" data-b="0">Home</button></div>', e => e.querySelectorAll('[data-b]').forEach(q => hit(q, () => throwKey(+q.dataset.b)))); else { const K = g.pitcher.kinds; panel('pit' + pick.k + g.pitcher.id, `${K.map((k, i) => `<button data-p="${i}" class="${i === pick.k % K.length ? 'on' : ''}">${PITCHES[k].n}<small>${i + 1}</small></button>`).join('')}<button class="big" data-a="go">Pitch</button>`, e => { e.querySelectorAll('[data-p]').forEach(q => hit(q, () => (pick.k = +q.dataset.p))); hit(e.querySelector('[data-a=go]'), pitchKey); }); } }
  else panel('', '');
}
const press = () => { const m = mode(); if (m === 'bat') swing(); else if (m === 'pit') pitchKey(); else if (m === 'job') job.press?.(); };
let drag = null; function pointers() {
  const el = $('touch'), at = e => [e.clientX / innerWidth, e.clientY / innerHeight];
  el.addEventListener('pointerdown', e => { sound.start(); if (state !== 'play' || paused) return; const p = at(e); coarse = e.pointerType !== 'mouse'; if (job?.own && job.down?.(p, e)) return; if (e.pointerType === 'mouse') { world.aimAt(...p, aim); if (e.button === 2) swing({ power: true }); else press(); } else { drag = { id: e.pointerId, p, a: [...aim], t: performance.now(), m: 0 }; el.setPointerCapture?.(e.pointerId); } });
  addEventListener('pointermove', e => { if (state !== 'play' || paused) return; const p = at(e); job?.move?.(p); if (e.pointerType === 'mouse') { if (!job?.own) world.aimAt(...p, aim); } else if (drag?.id === e.pointerId) { const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1], a = [0, 0], b = [0, 0]; drag.m = Math.max(drag.m, Math.hypot(dx * innerWidth, dy * innerHeight)); drag.d = [dx, dy]; world.aimAt(0.5, 0.5, a); world.aimAt(0.5 + dx * 1.15, 0.5 + dy * 1.15, b); aim[0] = drag.a[0] + b[0] - a[0]; aim[1] = drag.a[1] + b[1] - a[1]; } });
  const up = e => { if (drag?.id === e.pointerId) drag = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', e => { if (/^(INPUT|SELECT)$/.test(e.target.tagName) || state !== 'play') return; if (e.key === 'Escape' || e.key === 'p') { if (paused) { $('sheet').hidden = true; paused = false; } else pause(); return; } if (paused) return; if (/^Arrow|^ $/.test(e.key)) e.preventDefault(); if (e.repeat) return; keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key); const k = e.key.toLowerCase(), m = mode(), live = g.phase === 'play'; if (job?.own && job.key?.(k)) return;
    if (k === ' ' || k === 'enter') { e.preventDefault(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); press(); } else if (k === 'x') swing({ power: true }); else if (k === 'b') swing({ bunt: true }); else if (k === 's') { if (m === 'bat') stealKey(); } else if (k === 'e') runKey(1); else if (k === 'q') runKey(-1); else if (/[1-4]/.test(k)) { if (live) throwKey(+k % 4); else pick.k = +k - 1; } });
  addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !paused) pause(); }); click($('pauseBtn'), pause);
}
let padWas = []; function pad(dt) {
  const p = [...(navigator.getGamepads?.() || [])].find(q => q?.connected), ax = [0, 0]; if (p) { const now = p.buttons.map(b => b.pressed), hitB = i => now[i] && !padWas[i]; ax[0] = Math.abs(p.axes[0]) > 0.14 ? p.axes[0] : 0; ax[1] = Math.abs(p.axes[1]) > 0.14 ? p.axes[1] : 0; if (state === 'play' && !paused) { const live = g.phase === 'play', m = mode(); if (live && m === 'pit') { [[1, 1], [3, 2], [2, 3], [0, 0]].forEach(([i, b]) => hitB(i) && throwKey(b)); } else { if (hitB(0)) press(); if (hitB(2)) { if (m === 'pit') pick.k = (pick.k + 1) % 4; else swing({ power: true }); } if (hitB(1)) swing({ bunt: true }); if (hitB(3)) stealKey(); } if (hitB(5)) runKey(1); if (hitB(4)) runKey(-1); } if (hitB(9)) { if (paused) { $('sheet').hidden = true; paused = false; } else pause(); } padWas = now; }
  if (keys.has('ArrowLeft') || keys.has('a')) ax[0] -= 1; if (keys.has('ArrowRight') || keys.has('d')) ax[0] += 1; if (keys.has('ArrowUp') || keys.has('w')) ax[1] -= 1; if (keys.has('ArrowDown')) ax[1] += 1;
  const m = mode(); if ((ax[0] || ax[1]) && (m === 'bat' || m === 'pit')) { const s = m === 'pit' ? -1 : 1; aim[0] += ax[0] * s * dt * 0.85; aim[1] -= ax[1] * dt * 0.85; } aim[0] = clamp(aim[0], -0.75, 0.75); aim[1] = clamp(aim[1], 0.1, 1.55);
  if (g) g.stick = drag?.d && m === 'pit' ? [clamp(drag.d[0] * 9, -1, 1), clamp(drag.d[1] * 9, -1, 1)] : ax;
}

// ---- cameras
function shots(dt) {
  const W = world, k = g.ball, ph = g.phase, m = mode(); ui.hr = Math.max(0, (ui.hr || 0) - dt); if (ui.intro > 0) { ui.intro -= dt; W.cam.tp.x += dt * 5; return false; }
  if (job?.camera?.(dt, W)) return false; const lefty = g.batter.bats === 'L', close = ph === 'ready' || ph === 'windup' || ph === 'pitch' || ph === 'call' || (ph === 'dead' && !g.trotters && !ui.hr), cut = ui.view !== (close ? 'c' + m + g.half : 'w');
  if (close) { ui.view = 'c' + m + g.half; if (m === 'bat') W.shot([lefty ? -0.14 : 0.14, 1.42, 3.75], [lefty ? 0.05 : -0.05, 1.0, -12], 33, 7, cut); else if (m === 'pit') W.shot([g.pitcher.throws === 'L' ? -0.95 : 0.95, 2.62, -24.6], [0, 0.98, -0.4], 23, 7, cut); else W.shot([7, 6.4, -62], [0, 1.25, -6], 13, 5, cut); return m === 'bat'; }
  ui.view = 'w'; if (ui.hr > 0 && ui.hr < 2.1 && !g.derby && g.trotters) { const r = g.trotters.find(q => q.hr && q.base === 0), a = r && W.who(g.half, r.p); if (a?.on) { const p = a.pos; W.shot([p.x + (p.x > 0 ? -4 : 4), 1.9, p.z + (p.z < -19 ? 5 : -5.5)], [p.x, 1.25, p.z], 34, 9, ui.hrc !== 1); ui.hrc = 1; return false; } } if (!(ui.hr > 0)) ui.hrc = 0;
  const x = k.x, y = Math.max(0, k.y), z = k.z, d = Math.hypot(x, z), air = k.s === 'air' || k.s === 'gone'; const deep = clamp((d - 30) / 70);
  if (air && d < 7 && g.play?.t < 0.18) return false; // hold on the swing for a beat
  W.shot([x * 0.16, 12 + deep * 7, 21 - deep * 34], [x * (0.55 + deep * 0.35), air ? y * 0.55 + 1 : 1, Math.min(-12, z * (0.6 + deep * 0.35) - 7)], 36 - deep * 5, air ? 3.2 : 2.4, cut && W.cam.p.z < -15); return false;
}

// ---- the loop
const fpsWatch = { t: 0, n: 0, reset() { this.t = this.n = 0; }, add(dt) { if (document.hidden || dt > 0.3) return; this.t += dt; this.n++; if (this.t > 4) { const f = this.n / this.t; this.reset(); const s = stage.scale; if (f < 34 && s > 0.6) stage.scale = Math.max(0.6, s * 0.85); else if (f < 26 && cfg.q !== 'low') { cfg.q = cfg.q === 'high' ? 'med' : 'low'; stage.quality(cfg.q); return; } else return; stage.resize(); } } };
let last = 0; function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(0.1, (now - last) / 1000 || 0.016), dt = Math.min(0.05, raw); last = now; pad(dt); if (paused) { return; } fpsWatch.add(raw); tick(dt); stage.render();
}
function tick(dt) {
  const W = world; ui.call -= dt; if (ui.call < 0) $('call').classList.remove('on'); ui.fb -= dt; if (ui.fb < 0) $('fb').classList.remove('on'); if (ui.tip > 0 && state === 'play' && (ui.tip -= dt) <= 0) tip(''); ui.spd -= dt; if (ui.spd < 0) $('spd').hidden = true;
  if (state === 'menu' || state === 'boot' || state === 'load') { ui.mt = (ui.mt || 0) + dt; const a = Math.sin(ui.mt * 0.06) * 0.5 + 0.25; W.shot([Math.sin(a) * 40, 17, Math.cos(a) * 34 - 6], [Math.sin(a) * -34 - 8, 5, -52], 46, 2, !ui.mt0); ui.mt0 = 1; W.ball.visible = W.blob.visible = W.zone.visible = false; W.park?.update(dt, 0.2); W.camera(dt); stage.focus(0, -24, 46); if (W.sky) W.sky.material.uniforms.tm.value += dt; return; }
  if (!g) return; const m = mode(); ui.mt0 = 0;
  // Who acts next?
  if (state === 'play' && g.phase === 'ready') {
    if (ui.wait > 0) ui.wait -= dt; const key = g.inn + '-' + g.half + '-' + g.bat.up + g.pitcher.id; if (ui.up !== key && !(job?.skip?.())) { ui.up = key; const p = g.batter, st = g.bat.bat[g.bat.up], T = g.bat.t.team; board(); if (m === 'pit') showCard(g.pitcher, g.def.t.team, `Facing ${p.name}, ${p.bats === 'L' ? 'left' : 'right'}-handed`, g.energy); else showCard(p, T, g.derby ? `Clear the wall ${g.derby.goal + 1} times to win` : `${p.pos}, ${st.h} for ${st.ab}${st.hr ? `, ${st.hr} HR` : ''}`); if (!g.derby) sound.say(`Now batting, number ${p.no}, ${p.last}`); ui.wait = Math.max(ui.wait, 0.7); if (g.on.filter(Boolean).length >= 2 && g.half === 1) sound.organ('charge'); }
    if (ui.wait <= 0 && m !== 'pit' && !(job?.hold?.()) && (ui.gap = (ui.gap || 0) + dt) > (g.derby ? 0.35 : m === 'bat' ? 0.9 : 0.7)) { ui.gap = 0; call = null; g.windup(g.callPitch(), PITCHES); }
  } else ui.gap = 0;
  const slow = g.phase === 'pitch' && (m === 'bat' || JOBS[cfg.role].umpire) ? g.L.time : 1, n = Math.max(1, Math.ceil(dt * 120)); for (let i = 0; i < n && g; i++) { g.step(dt * slow / n); if (g.ev.length) for (const e of g.ev.splice(0)) onEvent(e); } if (!g) return; if (g.phase === 'play') hud();
  const close = shots(dt), umpV = job?.ump, bt = g.phase !== 'play'; W.sync(g, dt, { hide: a => (close || umpV) && a.r === 'catch' && bt, noUmp: (close || umpV) && bt });
  // the plate: zone, ring, meter, last pitch
  const pre = ['ready', 'windup', 'pitch'].includes(g.phase), act = pre && (m === 'bat' || m === 'pit'); W.zone.visible = act || (g.phase === 'dead' && !g.trotters && !ui.hr && !g.derby && ui.view !== 'w') || !!job?.zone; W.zone.material.opacity = m === 'bat' && g.phase === 'pitch' ? 0.4 : 0.75;
  W.pci.visible = W.pciDot.visible = act; if (act) { const b = g.batter, r = m === 'bat' ? 0.15 * (0.78 + b.con / 240) * g.L.ease : 0.075; W.pci.scale.set(m === 'bat' ? Math.min(r * 1.5, 0.3) : r, Math.min(r, 0.2), 1); const q = m === 'pit' && g.phase !== 'ready' && call ? [call.tx, call.ty] : aim; W.pci.position.x = W.pciDot.position.x = q[0]; W.pci.position.y = W.pciDot.position.y = q[1]; }
  W.meter.visible = m === 'pit' && g.phase === 'windup' && ui.met == null; if (W.meter.visible) { const s = 0.075 + Math.abs(0.95 - g.pt) * 0.42; W.meter.scale.set(s, s, 1); W.meter.position.x = call.tx; W.meter.position.y = call.ty; W.meter.material.color.setHex(Math.abs(g.pt - 0.95) < 0.05 ? 0x6cf08a : 0xffffff); }
  if (g.phase === 'dead' && g.spot && !g.play?.used) { W.mark.visible = W.zone.visible; W.mark.position.x = g.spot.x; W.mark.position.y = g.spot.y; W.mark.material.color.setHex(inZone(g.spot.x, g.spot.y) ? 0xff5a3c : 0x5db4ff); } else if (g.phase !== 'call') W.mark.visible = false;
  const P = g.play?.plan; W.spot.visible = g.phase === 'play' && g.ball.s === 'air' && !!P && P.i / 60 - g.play.t > 0.25; if (W.spot.visible) { W.spot.position.x = P.x; W.spot.position.z = P.z; W.spot.scale.setScalar(1 + clamp(P.i / 60 - g.play.t, 0, 4) * 0.8); }
  controls(); job?.update?.(dt); W.hype += ((0.13 + (g.phase === 'play' ? 0.12 : 0) + (g.strikes === 2 || g.on.filter(Boolean).length > 1 ? 0.1 : 0)) - W.hype) * Math.min(1, dt * 0.55); sound.crowd(clamp(W.hype)); W.park.update(dt, clamp(W.hype * 0.95), W.mood(g, dt)); W.sky.material.uniforms.tm.value += dt; W.camera(dt); W.light(g, ui.view !== 'w' && !job?.own);
}
const api = { pitches: PITCHES, get g() { return g; }, get world() { return world; }, get side() { return side; }, get stage() { return stage; }, get paused() { return paused; }, sound, cfg, ui, panel, tip, note, big, hit, showCard, hud, coarse: () => coarse, onEvent, $, onOther: () => ownSide(g.half) };

(async () => {
  const bar = v => ($('load').querySelector('i').style.width = v * 100 + '%');
  try { stage = new Stage($('c')); world = new World(stage); stage.quality(cfg.q); await Promise.all([loadAssets(v => bar(v * 0.8)), document.fonts.load('800 20px "Barlow Condensed"'), document.fonts.load('600 20px "Barlow Condensed"')]); }
  catch (e) { console.error(e); $('load').querySelector('p').textContent = /webgl/i.test(e.message) ? 'This browser cannot start 3D graphics. Try turning on hardware acceleration.' : 'The players could not be loaded. Check your connection and reload.'; return; }
  world.onBoom = () => sound.boom(); pointers(); addEventListener('resize', () => stage.resize()); $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); }); const [a, h] = sides(); world.setPark(h, a, cfg.tod, cfg.q); boardIdle(h); bar(1); menu(); $('load').classList.add('off'); requestAnimationFrame(frame);
  if (/^(localhost|127)/.test(location.hostname)) Object.assign(window, { READY: 1, FC: { api, cfg, play, tick, stage, aim, swing, pitchKey, quit, menu, T, pause } });
})();
