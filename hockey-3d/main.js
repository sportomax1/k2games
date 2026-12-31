import * as THREE from 'three';
import { RectAreaLightUniformsLib } from './RectAreaLightUniformsLib.js';
import { TEAMS, teamByAbbr } from './teams.js';
import { Sim, DIFFICULTY, RINK } from './sim.js';
import { Arena } from './arena.js';
import { Athlete, ANIM_KEYS, SCALE, animate, buildBody, crestCanvas, crestTexture, newAnim } from './athlete.js';
import { Particles, Post, Sound } from './fx.js';

const $ = (id) => document.getElementById(id), clamp = THREE.MathUtils.clamp, body = document.body, touch = matchMedia('(pointer:coarse)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('k2-hockey-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('k2-hockey-' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

/* ---------- quality ---------- */
const QUALITY = {
  ultra: { hi: .85, lo: 2.3, reflect: 1024, shadow: 4096, area: true, ice: 96, marks: 1024, bloom: true, msaa: 4, crowd: 1, px: 2 },
  high: { hi: 1.12, lo: 2.5, reflect: 1024, shadow: 2048, area: true, ice: 72, marks: 1024, bloom: true, msaa: 4, crowd: 1, px: 1.75 },
  medium: { hi: 1.6, lo: 2.8, reflect: 512, shadow: 1024, area: false, ice: 52, marks: 512, bloom: true, msaa: 4, crowd: .6, px: 1.5 },
  low: { hi: 2.4, lo: 3, reflect: 0, shadow: 1024, area: false, ice: 36, marks: 512, bloom: false, msaa: 0, crowd: .35, px: 1 },
};
const qName = QUALITY[new URLSearchParams(location.search).get('q')] ? new URLSearchParams(location.search).get('q') : store.get('quality', touch ? 'medium' : 'high'), Q = QUALITY[qName] || QUALITY.high;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: !Q.bloom, powerPreference: 'high-performance' }); } catch (e) { $('load').innerHTML = '<h1>50 States Hockey</h1><p>This browser could not start WebGL 2. Turn on hardware acceleration, then reload.</p>'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.shadowMap.enabled = Q.shadow > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
if (Q.area) RectAreaLightUniformsLib.init();
const scene = new THREE.Scene(); scene.background = new THREE.Color('#05080e'); scene.fog = new THREE.Fog('#070c15', 45, 120);
const camera = new THREE.PerspectiveCamera(40, 1, .15, 220), post = Q.bloom ? new Post(renderer, Q) : null, sound = new Sound();
let ratio = Math.min(devicePixelRatio || 1, Q.px), minRatio = Math.min(ratio, .75);
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; post?.size(Math.floor(innerWidth * ratio), Math.floor(innerHeight * ratio)); fx && (fx.u.h.value = innerHeight * ratio * 1.3); }
let fx; addEventListener('resize', resize);

/* ---------- build ---------- */
const tick = () => new Promise((r) => setTimeout(r)); const progress = (v, t) => { $('load').querySelector('i').style.width = v * 100 + '%'; if (t) $('load').querySelector('p').textContent = t; };
let arena, bodies, puck, trail, ringMe, ringPass, blobs;
const cfg = { you: teamByAbbr(store.get('you', 'NY')) || TEAMS[31], opp: teamByAbbr(store.get('opp', 'CA')) || TEAMS[4], diff: store.get('diff', 1), len: store.get('len', 120) };

async function build() {
  progress(.05); await tick(); fx = new Particles(scene); arena = new Arena(renderer, scene, Q); progress(.3, 'Lacing up'); await tick();
  const hi = buildBody(false, Q.hi); progress(.55, 'Taping sticks'); await tick(); const gHi = buildBody(true, Q.hi, 1); progress(.78, 'Suiting up the goalies'); await tick(); bodies = [{ hi, lo: buildBody(false, Q.lo) }, { hi: gHi, lo: buildBody(true, Q.lo, 1) }]; progress(.92, 'Filling the building'); await tick();
  puck = new THREE.Mesh(new THREE.CylinderGeometry(.125, .125, .062, 40), new THREE.MeshStandardMaterial({ color: '#07080a', roughness: .5 })); puck.castShadow = true; puck.layers.enable(1); scene.add(puck);
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 6), 3)); tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(20 * 8), 4)); const ti = []; for (let i = 0; i < 19; i++) ti.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(ti); trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); trail.frustumCulled = false; trail.pts = []; scene.add(trail);
  const ring = (a, b, c, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.position.y = .012; m.renderOrder = 2; m.visible = false; scene.add(m); return m; }; ringMe = ring(.62, .74, '#ffcf4a', .95); ringPass = ring(.5, .56, '#ffffff', .7);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(10,25,45,.5)'); g.addColorStop(1, 'rgba(10,25,45,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), 12); blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
  resize(); $('menu').hidden = false; buildMenu(); await showMenu(); requestAnimationFrame(frame); $('load').classList.add('out'); setTimeout(() => $('load').remove(), 600);
}

/* ---------- match objects ---------- */
let state = 'load', sim = null, squad = [], anims = [], crests = [], now = 0, stateT = 0, paused = false, cup = store.get('cup', null), inCup = false, replayT = 0, mvpShown = false;
function clearSquad() { squad.forEach((s) => s.dispose()); squad = []; anims = []; crests.forEach((t) => t.dispose()); crests = []; }
function makeSquad(teams, roles) {
  clearSquad(); crests = [crestTexture(teams[0]), crestTexture(teams[1], true)];
  for (let t = 0; t < 2; t++) for (const i of roles) { const a = new Athlete(bodies[i ? 0 : 1], teams[t], teams[t].roster[i], { white: t === 1, goalie: !i, crest: crests[t], detail: Q.hi < 2 }); scene.add(a.root); squad.push(a); anims.push(newAnim()); }
}
const CAMS = ['ice', 'tv', 'close'], CAMNAME = { ice: 'Ice level', tv: 'Broadcast', close: 'Chase' }; let camMode = store.get('cam', 'ice'); if (!CAMS.includes(camMode)) camMode = 'ice';

/* ---------- menu ---------- */
let slot = 0; const NS = 'http://www.w3.org/2000/svg';
function buildMenu() {
  const map = $('map'); for (const t of TEAMS) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', t.path); p.setAttribute('fill', t.c1); p.setAttribute('tabindex', '0'); p.setAttribute('role', 'button'); p.setAttribute('aria-label', `${t.state}: ${t.city} ${t.nick}`); p.dataset.a = t.abbr; const n = document.createElementNS(NS, 'title'); n.textContent = `${t.city} ${t.nick}`; p.append(n); const pick = () => { sound.start(); sound.play('ui'); choose(slot, t); }; p.onclick = pick; p.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }; map.append(p); }
  for (const t of TEAMS) { const b = map.querySelector(`[data-a=${t.abbr}]`).getBBox(); if (b.width < 34 || b.height < 24) continue; const x = document.createElementNS(NS, 'text'); const off = { FL: [16, 0], LA: [-10, 4], MI: [14, 22], ID: [0, 22], CA: [-8, 4], AK: [-4, -4], MD: [0, 0], HI: [0, 0] }[t.abbr] || [0, 0]; if (t.abbr === 'HI' || t.abbr === 'MD') continue; x.setAttribute('x', b.x + b.width / 2 + off[0]); x.setAttribute('y', b.y + b.height / 2 + 5 + off[1]); x.textContent = t.abbr; map.append(x); }
  document.querySelectorAll('.who-tabs button').forEach((b) => { b.onclick = () => { slot = +b.dataset.s; paintMenu(); }; }); $('diff').value = cfg.diff; $('len').value = cfg.len; $('diff').onchange = (e) => { cfg.diff = +e.target.value; store.set('diff', cfg.diff); }; $('len').onchange = (e) => { cfg.len = +e.target.value; store.set('len', cfg.len); };
  $('play').onclick = () => { inCup = false; startMatch(cfg.you, cfg.opp); }; $('cup').onclick = cupSheet; $('help').onclick = () => settings(true);
  for (const s of [0, 1]) $('s' + s).onclick = (e) => { if (e.target.tagName !== 'SELECT') { slot = s; paintMenu(); } };
}
function choose(s, t) { const k = s ? 'opp' : 'you', o = s ? 'you' : 'opp'; if (cfg[o] === t) { cfg[o] = cfg[k]; store.set(o, cfg[o].abbr); } cfg[k] = t; store.set(k, t.abbr); if (!s) slot = 1; paintMenu(); stage(); }
function colors(a, b) { const s = document.documentElement.style; s.setProperty('--c1', a.c1); s.setProperty('--c2', a.c2); s.setProperty('--o1', b.c1); s.setProperty('--o2', b.c2); }
function paintMenu() {
  colors(cfg.you, cfg.opp); document.querySelectorAll('#map path').forEach((p) => { p.classList.toggle('p0', p.dataset.a === cfg.you.abbr); p.classList.toggle('p1', p.dataset.a === cfg.opp.abbr); }); document.querySelectorAll('.who-tabs button').forEach((b) => b.setAttribute('aria-selected', +b.dataset.s === slot));
  [cfg.you, cfg.opp].forEach((t, s) => { const el = $('s' + s); el.classList.toggle('act', slot === s); el.style.setProperty('--t', t.c1); el.style.setProperty('--u', t.c2); el.innerHTML = `<select aria-label="${s ? 'Opponent' : 'Your team'}">${TEAMS.map((q) => `<option value="${q.abbr}"${q === t ? ' selected' : ''}>${q.state}</option>`).join('')}</select><div class="cr"><h2><small>${t.city}</small>${t.nick}</h2></div><dl>${[['Speed', t.speed], ['Shooting', t.shot], ['Defense', t.defense], ['Goalie', t.goalie]].map(([n, v]) => `<dt>${n}</dt><div class="bar"><i style="width:${(v - 60) * 2.6}%"></i></div><dd>${v}</dd>`).join('')}</dl>`; el.querySelector('.cr').prepend(crestCanvas(t, 160)); el.querySelector('select').onchange = (e) => { choose(s, teamByAbbr(e.target.value)); }; });
  $('cup').textContent = cup ? `States Cup: round ${cup.round + 1}` : 'States Cup';
}
let stageJob = 0;
function stage() { // two captains at centre ice
  clearTimeout(stageJob); stageJob = setTimeout(() => { if (state !== 'menu') return; makeSquad([cfg.you, cfg.opp], [1]); arena.dress(cfg.you, cfg.opp); arena.jKey = ''; arena.screens({ score: [0, 0], clock: '50', per: 'STATES' }); placeStage(); }, 30);
}
function placeStage() { [[-.95, .42], [.95, -.42]].forEach(([x, r], i) => Object.assign(anims[i], { x, z: 1.3, rot: r, down: 0, look: r * -.5, speed: 0, dangle: 0 })); }
async function showMenu() { state = 'menu'; sim = null; paused = false; body.className = touch ? 'tch' : ''; $('hud').hidden = $('who').hidden = $('third').hidden = $('replay').hidden = true; $('sheet').hidden = true; $('call').classList.remove('on'); ringMe.visible = ringPass.visible = false; trail.visible = false; puck.position.set(0, .032, 2.3); $('menu').hidden = false; paintMenu(); arena.resurface(); stage(); await new Promise((r) => setTimeout(r, 60)); }

/* ---------- sheets ---------- */
function sheet(html, acts = {}) { const c = $('sheet').firstElementChild; c.innerHTML = html; $('sheet').hidden = false; for (const k in acts) c.querySelector(`[data-x=${k}]`)?.addEventListener('click', () => { sound.start(); sound.play('ui'); acts[k](); }); c.querySelector('button')?.focus({ preventScroll: true }); }
const closeSheet = () => { $('sheet').hidden = true; };
function settings(fromMenu) {
  const rows = [['Skate', 'WASD or arrows', 'Left thumb'], ['Shoot (hold for power, steer to aim)', 'Space', 'Shoot'], ['Body check, without the puck', 'Space', 'Check'], ['Pass, or win a faceoff on the drop', 'P or E', 'Pass'], ['Switch player, without the puck', 'P, E or Q', 'Switch'], ['Sprint', 'Shift', 'Sprint'], ['Camera, sound, pause', 'V, M, Esc', '']];
  sheet(`<h2>${fromMenu ? 'Controls' : 'Paused'}</h2><div class="row"><button class="go" data-x="ok">${fromMenu ? 'Done' : 'Resume'}</button>${fromMenu ? '' : '<button data-x="re">Restart game</button><button data-x="quit">Quit to menu</button>'}</div>
  <div class="row"><label>Graphics <select id="ql">${Object.keys(QUALITY).map((k) => `<option${k === qName ? ' selected' : ''}>${k}</option>`).join('')}</select></label><button data-x="mute">Sound: ${sound.on ? 'on' : 'off'}</button></div><p id="qn"></p><table><tr><th>Move</th><th>Keyboard</th><th>Touch</th></tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table><p>A gamepad works too: left stick, A to pass, X to shoot, right trigger to sprint.</p>`,
  { ok: () => { closeSheet(); paused = false; }, mute: () => { sound.toggle(); settings(fromMenu); }, re: () => { closeSheet(); startMatch(...sim.teams); }, quit: () => showMenu() });
  $('ql').onchange = (e) => { store.set('quality', e.target.value); if (fromMenu) location.href = location.pathname; else $('qn').textContent = 'Saved. The new graphics level applies next time the game loads.'; };
}
function pause(v = !paused) { if (!sim || $('menu').hidden === false || state === 'over' || state === 'break') return; paused = v; if (v) settings(false); else closeSheet(); }
function newCup() { const pool = TEAMS.filter((t) => t !== cfg.you).sort(() => Math.random() - .5).slice(0, 5).sort((a, b) => a.ovr - b.ovr); cup = { you: cfg.you.abbr, round: 0, opps: pool.map((t) => t.abbr), res: [] }; store.set('cup', cup); }
const ROUNDS = ['First round', 'Second round', 'Quarterfinal', 'Semifinal', 'Cup final'];
function cupSheet() {
  if (!cup) newCup(); const me = teamByAbbr(cup.you); sheet(`<h2>States Cup</h2><p>${me.city} ${me.nick} must win five straight to lift the cup. Opponents get stronger every round.</p><table>${cup.opps.map((a, i) => { const t = teamByAbbr(a); return `<tr><th>${ROUNDS[i]}</th><td>${t.city} ${t.nick}</td><td>${cup.res[i] || (i === cup.round ? 'Up next' : '')}</td></tr>`; }).join('')}</table><div class="row"><button class="go" data-x="go">Play ${ROUNDS[cup.round].toLowerCase()}</button><button data-x="new">New cup with ${cfg.you.nick}</button><button data-x="no">Back</button></div>`, { go: () => { closeSheet(); inCup = true; startMatch(me, teamByAbbr(cup.opps[cup.round])); }, new: () => { cup = null; cupSheet(); paintMenu(); }, no: closeSheet });
}
function statTable() { const [a, b] = sim.stats, tp = a.poss + b.poss || 1, T = sim.teams; return `<table class="num"><tr><th>${T[0].nick}</th><th></th><th>${T[1].nick}</th></tr>${[['Goals', ...sim.score], ['Shots on goal', a.shots, b.shots], ['Saves', a.saves, b.saves], ['Hits', a.hits, b.hits], ['Faceoffs won', a.faceoffs, b.faceoffs], ['Possession', Math.round(a.poss / tp * 100) + '%', Math.round(b.poss / tp * 100) + '%']].map((r) => `<tr><td>${r[1]}</td><td>${r[0]}</td><td>${r[2]}</td></tr>`).join('')}</table>`; }

/* ---------- match flow ---------- */
function startMatch(you, opp) {
  sound.start(); clearTimeout(stageJob); colors(you, opp); $('menu').hidden = true; closeSheet(); paused = false; body.className = 'play' + (touch ? ' tch' : '');
  sim = new Sim([you, opp], { difficulty: inCup ? Math.min(2, Math.max(cfg.diff, cup.round > 3 ? 1 : 0)) : cfg.diff, periodSeconds: cfg.len }); makeSquad([you, opp], [0, 1, 2, 3, 4, 5]); arena.dress(you, opp); arena.resurface(); sim.players.forEach((p, i) => { anims[i].rot = p.rot; anims[i].stride = i; }); recN = recI = 0;
  [you, opp].forEach((t, i) => { const e = $('b' + i); e.style.setProperty('--t', t.c1); e.style.setProperty('--u', t.c2); e.querySelector('b').textContent = t.abbr; }); hudKey = ''; $('third').hidden = $('replay').hidden = true; $('hud').hidden = true; trail.visible = true; trail.pts = [];
  state = 'intro'; stateT = 0; excite = .55; sound.play('organ'); call(you.nick, `${you.city} hosts the ${opp.city} ${opp.nick}`, 3.4);
}
function beginPlay() { state = 'play'; $('hud').hidden = $('who').hidden = false; camSnap = false; sim.phaseT = 2.4; if (!store.get('seen', 0)) { store.set('seen', 1); call('Faceoff', touch ? 'Tap Pass as the puck lands' : 'Press P as the puck lands', 2.2); } else call('Faceoff', '', 1.3); }
let callT = 0; function call(a, b = '', d = 1.6) { const e = $('call'); e.firstElementChild.textContent = a; e.lastElementChild.textContent = b; e.classList.add('on'); callT = d; }
let excite = .2, shake = 0, camSnap = true, goalInfo = null, goalAt = 0;
function events() {
  for (const e of sim.events) switch (e.type) {
    case 'pass': case 'poke': sound.play('stick'); break; case 'pickup': sound.play('stick', .35); break;
    case 'shot': sound.play('shot', .6 + e.power * .6); fx.spray(e.p.x, e.p.z, Math.sin(e.p.rot) * 2, Math.cos(e.p.rot) * 2, 14); excite = Math.max(excite, .45); break;
    case 'boards': sound.play('boards', Math.min(1, e.speed / 26)); break; case 'post': sound.play('post'); call('Off the post', '', 1.1); excite = Math.max(excite, .7); break;
    case 'save': sound.play('save'); excite = Math.max(excite, .6); fx.spray(e.p.x, e.p.z, 0, e.p.dir * 2, 16); break;
    case 'hit': sound.play('body', e.big ? 1 : .6); shake = e.big ? .22 : .08; fx.spray(e.victim.x, e.victim.z, e.victim.vx * .4, e.victim.vz * .4, e.big ? 34 : 14); if (e.big) excite = Math.max(excite, .65); break;
    case 'whistle': sound.play('whistle'); call(e.reason === 'SAVE' ? 'Great save' : 'Covered up', '', 1.2); break; case 'drop': if (e.timed) call('Clean win', '', .9); break;
    case 'goal': goalInfo = e; goalAt = recTime; state = 'goal'; stateT = 0; excite = e.team ? .55 : 1; arena.lamp(sim.puck.z); sound.play('horn'); $('flash').style.background = sim.teams[e.team].c1; $('flash').style.opacity = .5; setTimeout(() => { $('flash').style.opacity = 0; }, 90); call('Goal', `${sim.teams[e.team].city} ${sim.teams[e.team].nick}`, 2.2); $('who').hidden = true; break;
    case 'periodEnd': sound.play('buzzer'); state = 'break'; stateT = 0; call(e.period > 3 ? 'Still tied' : `End of period ${e.period}`, '', 1.4); break;
    case 'final': sound.play('buzzer'); state = 'over'; stateT = 0; mvpShown = false; excite = e.winner ? .4 : 1; $('who').hidden = $('third').hidden = true; call(e.winner ? 'Final' : 'You win', `${sim.teams[0].abbr} ${sim.score[0]}, ${sim.teams[1].abbr} ${sim.score[1]}`, 2.6); break;
  } sim.events.length = 0;
}
function lowerThird(g) { const t = sim.teams[g.team], n = sim.stats[g.team].goals.filter((q) => q.by === g.by).length, e = $('third'); e.style.setProperty('--t', t.c1); e.style.setProperty('--u', t.c2); const as = g.assists.map((p) => p.info.last).join(' and '); e.innerHTML = `<div class="n">${g.by.info.num}</div><div class="d"><b>${g.by.info.first} ${g.by.info.last}</b><p>${n > 2 ? 'Hat trick' : n > 1 ? 'Second goal of the game' : 'First goal of the game'}${as ? `, assisted by ${as}` : ', unassisted'}</p></div>`; e.hidden = false; }
function startReplay() { state = 'replay'; replayT = Math.max(rec[((recI - recN + RN) % RN) * FR] + .05, goalAt - 3); $('replay').hidden = false; $('third').hidden = true; camSnap = true; }
function endReplay() { $('replay').hidden = $('third').hidden = true; sim.afterGoal(); trail.pts = []; recN = 0; camSnap = true; if (!sim.over) { state = 'play'; $('who').hidden = false; } events(); }
$('replay').querySelector('button').onclick = () => { if (state === 'replay') endReplay(); };
function finalSheet() {
  mvpShown = true; const win = sim.score[0] > sim.score[1], T = sim.teams; let extra = '', lab = 'Play again', next = () => startMatch(...T);
  if (inCup && cup) { cup.res[cup.round] = `${win ? 'Won' : 'Lost'} ${sim.score[0]}-${sim.score[1]}`; if (win && cup.round === 4) { extra = `${T[0].city} ${T[0].nick} are the States Cup champions.`; store.set('titles', store.get('titles', 0) + 1); cup = null; lab = 'Back to menu'; next = showMenu; } else if (win) { cup.round++; extra = `On to the ${ROUNDS[cup.round].toLowerCase()} against ${teamByAbbr(cup.opps[cup.round]).nick}.`; lab = 'Next round'; next = () => startMatch(T[0], teamByAbbr(cup.opps[cup.round])); } else { extra = `Knocked out in the ${ROUNDS[cup.round].toLowerCase()}.`; cup = null; lab = 'Start a new cup'; next = () => { cfg.you = T[0]; showMenu(); cupSheet(); }; } store.set('cup', cup); }
  const all = sim.stats.flatMap((s) => s.goals); const tally = new Map(); all.forEach((g) => { tally.set(g.by, (tally.get(g.by) || 0) + 2); g.assists.forEach((p) => tally.set(p, (tally.get(p) || 0) + 1)); }); const star = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
  sheet(`<h2>${win ? 'You win' : 'You lose'} ${sim.score[0]}-${sim.score[1]}${sim.period > 3 ? ' in overtime' : ''}</h2><p>${extra}${star ? ` First star: ${star.info.first} ${star.info.last}, ${T[star.team].nick}.` : ''}</p>${statTable()}<div class="row"><button class="go" data-x="a">${lab}</button><button data-x="m">Menu</button></div>`, { a: next, m: showMenu });
}

/* ---------- recording for replays ---------- */
const NK = ANIM_KEYS.length, FR = NK * 12 + 4, RN = 640, rec = new Float32Array(FR * RN), ROT = ANIM_KEYS.indexOf('rot'); let recN = 0, recI = 0, recTime = 0, recAcc = 0;
function record(dt) { recTime += dt; recAcc += dt; if (recAcc < 1 / 62) return; recAcc = 0; const o = recI * FR; rec[o] = recTime; rec[o + 1] = sim.puck.x; rec[o + 2] = sim.puck.y; rec[o + 3] = sim.puck.z; anims.forEach((a, i) => { for (let k = 0; k < NK; k++) rec[o + 4 + i * NK + k] = a[ANIM_KEYS[k]]; }); recI = (recI + 1) % RN; recN = Math.min(RN, recN + 1); }
const shown = Array.from({ length: 12 }, newAnim), shownPuck = { x: 0, y: 0, z: 0 };
function playback(t) { let j = 1; while (j < recN && rec[((recI - recN + j + RN * 2) % RN) * FR] < t) j++; if (j >= recN) return false; const a = ((recI - recN + j - 1 + RN * 2) % RN) * FR, b = ((recI - recN + j + RN * 2) % RN) * FR, f = clamp((t - rec[a]) / (rec[b] - rec[a] || 1), 0, 1), L = (k) => rec[a + k] + (rec[b + k] - rec[a + k]) * f; shownPuck.x = L(1); shownPuck.y = L(2); shownPuck.z = L(3); for (let i = 0; i < 12; i++) for (let k = 0; k < NK; k++) { const q = 4 + i * NK + k; if (k === ROT) { const d = Math.atan2(Math.sin(rec[b + q] - rec[a + q]), Math.cos(rec[b + q] - rec[a + q])); shown[i].rot = rec[a + q] + d * f; } else shown[i][ANIM_KEYS[k]] = L(q); } return true; }

/* ---------- input ---------- */
const keys = new Set(), tap = { shoot: 0, up: 0, pass: 0, sw: 0 }, stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 }, padHeld = { sprint: false, shoot: false }, gp = { shoot: false, pass: false, sw: false, start: false };
const MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; if (e.code === 'Escape' && !e.repeat) { if (sim) pause(); else closeSheet(); return; } if (!sim || !$('sheet').hidden) return; if (MOVE[e.code] || e.code === 'Space') e.preventDefault(); if (e.repeat) return; sound.start(); keys.add(e.code);
  if (state === 'intro') { beginPlay(); return; } if (state === 'replay' && (e.code === 'Space' || e.code === 'Enter')) { endReplay(); return; }
  if (e.code === 'Space') tap.shoot = 1; if (e.code === 'KeyP' || e.code === 'KeyE') tap.pass = 1; if (e.code === 'KeyQ') tap.sw = 1; if (e.code === 'KeyV' || e.code === 'KeyC') nextCam(); if (e.code === 'KeyM') call(sound.toggle() ? 'Sound on' : 'Sound off', '', .8);
});
addEventListener('keyup', (e) => { if (e.code === 'Space' && keys.has('Space')) tap.up = 1; keys.delete(e.code); }); addEventListener('blur', () => { keys.clear(); padHeld.sprint = padHeld.shoot = false; if (state === 'play') pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(true); });
function nextCam() { camMode = CAMS[(CAMS.indexOf(camMode) + 1) % 3]; store.set('cam', camMode); camSnap = true; call(CAMNAME[camMode], '', .8); } $('camBtn').onclick = () => { nextCam(); $('camBtn').blur(); }; $('pauseBtn').onclick = () => { $('pauseBtn').blur(); pause(true); };
const cv = $('c'); cv.addEventListener('pointerdown', (e) => { sound.start(); if (state === 'intro') { beginPlay(); return; } if (e.pointerType === 'mouse' || stick.id !== null || e.clientX > innerWidth * .62) return; stick.id = e.pointerId; const r = $('stick').getBoundingClientRect(); stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; cv.setPointerCapture(e.pointerId); moveStick(e); });
function moveStick(e) { if (e.pointerId !== stick.id) return; let x = (e.clientX - stick.cx) / 58, y = (e.clientY - stick.cy) / 58; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = l < .14 ? 0 : x; stick.y = l < .14 ? 0 : y; $('stick').firstElementChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; } cv.addEventListener('pointermove', moveStick);
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } });
document.querySelectorAll('#pad button').forEach((b) => { const k = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); sound.start(); if (k === 'pass') tap.pass = 1; else { padHeld[k] = true; if (k === 'shoot') tap.shoot = 1; } }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { b.classList.remove('on'); if (k !== 'pass') { if (k === 'shoot' && padHeld.shoot) tap.up = 1; padHeld[k] = false; } }); });
function readInput() {
  let x = stick.x, y = stick.y, sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || padHeld.sprint, shoot = keys.has('Space') || padHeld.shoot; for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
  const g = navigator.getGamepads?.().find?.((q) => q?.connected); if (g) { const [a, b] = g.axes; if (Math.hypot(a, b) > .2) { x += a; y += b; } const B = (i) => !!g.buttons[i]?.pressed, s = B(2) || B(1), p = B(0), w = B(3), st = B(9); if (s && !gp.shoot) tap.shoot = 1; if (!s && gp.shoot) tap.up = 1; if (p && !gp.pass) tap.pass = 1; if (w && !gp.sw) tap.sw = 1; if (st && !gp.start) pause(); Object.assign(gp, { shoot: s, pass: p, sw: w, start: st }); shoot ||= s; sprint ||= B(7) || B(5); }
  const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; const tv = camMode === 'tv'; // broadcast view looks across the rink: screen right is up-ice
  const i = { mx: tv ? y : x, mz: tv ? -x : y, sprint, shoot, shootDown: tap.shoot, shootUp: tap.up || (tap.shoot && !shoot), passTap: tap.pass, switchTap: tap.sw }; tap.shoot = tap.up = tap.pass = tap.sw = 0; return i;
}

/* ---------- cameras ---------- */
const cp = new THREE.Vector3(0, 3, 9), ct = new THREE.Vector3(), wp = new THREE.Vector3(), wt = new THREE.Vector3(), foc = new THREE.Vector3(); let fov = 40;
function aim(dt) {
  const port = camera.aspect < .9, k = sim?.puck; let rate = 5, f = 40;
  if (state === 'menu') { const s = Math.sin(now * .25) * .5, narrow = innerWidth <= 820; wp.set(s, 1.55, narrow ? 8.6 : 6.7); wt.set(s * .2, narrow ? -.35 : .62, 0); f = narrow ? 47 : 33; rate = 3; if (narrow && !port) wt.y = 1; }
  else if (state === 'intro') { const t = clamp(stateT / 4.6, 0, 1), e = t * t * (3 - 2 * t), a = -.9 + e * 2.45; wp.set(Math.sin(a) * (21 - e * 13), 10 - e * 7.6, Math.cos(a) * (30 - e * 21) * (t < 1 ? 1 : 1)); wt.set(0, 2.6 - e * 1.6, 0); f = 46; rate = 30; }
  else if (state === 'replay') { const s = Math.sign(shown[0] && goalInfo.team ? 1 : -1), p = shownPuck, a = (replayT - goalAt + 3) * .22; wp.set(8.6 - a * 3 + p.x * .25, 3.5 + a * .6, s * (RINK.goalZ - 6.5) + (p.z - s * RINK.goalZ) * .32); wt.set(p.x * .75, .75, p.z * .75 + s * RINK.goalZ * .25); f = 44; rate = 7; }
  else if (state === 'goal' && stateT > .7) { const h = sim.hero, a = now * .35; wp.set(clamp(h.x + Math.sin(a) * 6.4, -11.5, 11.5), 2.1, clamp(h.z + Math.cos(a) * 6.4 * -h.dir, -28, 28)); wt.set(h.x, 1.55, h.z); f = 42; rate = 4.5; }
  else if (state === 'over') { const a = now * .16; wp.set(Math.sin(a) * 8, 2.6, Math.cos(a) * 9); wt.set(0, 1.4, 0); f = 44; rate = 2.5; }
  else {
    const me = sim.players[sim.ctrl] || sim.players[1]; foc.lerp(wp.set(k.x * .7 + me.x * .3, 0, k.z * .68 + me.z * .32), camSnap ? 1 : 1 - Math.exp(-dt * 5)); const fo = sim.phase === 'faceoff' ? clamp(sim.phaseT / 2.4, 0, 1) : 0, dz = fo * fo;
    if (camMode === 'ice') { const h = port ? 12.5 : 9.2, b = port ? 12.5 : 11.2; wp.set(foc.x * .62, h - dz * 4, foc.z + b - dz * 3); wt.set(foc.x * .8, .5, foc.z - (port ? -.2 : 3.2) + dz * 2); f = port ? 54 : 38; } else if (camMode === 'tv') { const z = clamp(foc.z, -20, 20); wp.set(RINK.hx + (port ? 13 : 9), 10.5, z * .9); wt.set(foc.x * .55 - 1, 0, z); f = port ? 62 : 43; } else { wp.set(me.x * .9, 3.3, me.z + 6.4); wt.set(me.x * .8 + k.x * .2, 1.1, me.z - 5); f = port ? 66 : 54; } rate = 7;
  }
  const s = camSnap ? 1 : 1 - Math.exp(-dt * rate); cp.lerp(wp, s); ct.lerp(wt, s); fov += (f - fov) * s; camSnap = false; shake *= Math.exp(-dt * 7); camera.position.copy(cp); if (shake > .003) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; } camera.lookAt(ct); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

/* ---------- HUD ---------- */
let hudKey = '', whoKey = ''; const PER = ['', '1st', '2nd', '3rd'];
function hud() {
  const c = Math.max(0, sim.clock), clk = c < 20 ? c.toFixed(1) : `${Math.floor(c / 60)}:${String(Math.floor(c % 60)).padStart(2, '0')}`, per = PER[sim.period] || (sim.period === 4 ? 'OT' : `${sim.period - 3}OT`), k = [clk, per, ...sim.score, sim.stats[0].shots, sim.stats[1].shots].join();
  if (k !== hudKey) { hudKey = k; $('clock').textContent = clk; $('per').textContent = per; $('b0').lastElementChild.textContent = sim.score[0]; $('b1').lastElementChild.textContent = sim.score[1]; $('sog').textContent = `${sim.stats[0].shots} - ${sim.stats[1].shots}`; document.querySelector('.clk').classList.toggle('low', c < 20); }
  const g = state === 'goal' || state === 'replay'; arena.screens(g ? { big: 'GOAL', sub: `#${goalInfo.by.info.num} ${goalInfo.by.info.last.toUpperCase()}`, color: sim.teams[goalInfo.team].c1 } : { score: sim.score, clock: c < 20 ? c.toFixed(0) : clk, per });
  const me = sim.players[sim.ctrl]; if (me) { const wk = me.id + (sim.puck.owner === me ? 'p' : ''); if (wk !== whoKey) { whoKey = wk; $('who').querySelector('b').textContent = `${me.info.num} ${me.info.last}`; $('who').querySelector('span').textContent = ['Goalie', 'Center', 'Left wing', 'Right wing', 'Left defense', 'Right defense'][me.role]; const has = sim.puck.owner === me; document.querySelector('#pad [data-k=shoot]').textContent = has ? 'Shoot' : 'Check'; document.querySelector('#pad [data-k=pass]').textContent = has || sim.phase === 'faceoff' ? 'Pass' : 'Switch'; } $('who').querySelector('.stam i').style.width = me.stamina * 100 + '%'; const s = $('who').querySelector('.shot'); s.classList.toggle('on', me.charge > .05); s.firstElementChild.style.width = me.charge * 100 + '%'; }
}

/* ---------- frame ---------- */
const dummy = new THREE.Object3D(), fA = new THREE.Vector3(), white = [new THREE.Color('#ffffff')]; let last = performance.now(), slow = 0, passT = 0, passTo = null;
function drawPlayers(list, p) {
  for (let i = 0; i < squad.length; i++) { squad[i].pose(list[i], now + i * .7); dummy.position.set(list[i].x, .008, list[i].z); dummy.updateMatrix(); blobs.setMatrixAt(i, dummy.matrix); } blobs.count = squad.length; blobs.instanceMatrix.needsUpdate = true; if (p) { puck.position.set(p.x, p.y + .004, p.z); puck.rotation.y += .1; }
}
function skateFx() { // carve marks and snow from the real blade positions
  sim.players.forEach((p, i) => { const sq = squad[i], sp = Math.hypot(p.vx, p.vz); if (p.down > .2) { arena.prevFeet.delete(i * 2); arena.prevFeet.delete(i * 2 + 1); return; } sq.root.updateMatrixWorld(true); for (const f of [0, 1]) { fA.set(0, -.12, .04).applyMatrix4(sq.bones[f ? 16 : 13].matrixWorld); arena.mark(i * 2 + f, fA.x, fA.z, fA.y < .06 && sp > .7 ? .1 + Math.min(.25, Math.abs(anims[i].roll) * .6) : 0); }
    const o = p.pv || [0, 0], brake = Math.hypot(p.vx - o[0], p.vz - o[1]); p.pv = [p.vx, p.vz]; if (sp > 4.5 && (brake > .28 && Math.random() < .5 || Math.random() < .03)) fx.spray(fA.x, fA.z, p.vx * .28, p.vz * .28, brake > .28 ? 3 : 1, .75); });
}
function drawTrail(p, on) { const T = trail.pts; if (on) T.unshift([p.x, p.y + .02, p.z]); else if (T.length) T.pop(); if (T.length > 20) T.length = 20; const a = trail.geometry.attributes.position, c = trail.geometry.attributes.color; for (let i = 0; i < 20; i++) { const q = T[i] || T[T.length - 1] || [p.x, 0, p.z], n = T[Math.min(i + 1, T.length - 1)] || q, dx = q[0] - n[0], dz = q[2] - n[2], l = Math.hypot(dx, dz) || 1, w = .09 * (1 - i / 20); a.setXYZ(i * 2, q[0] - dz / l * w, q[1], q[2] + dx / l * w); a.setXYZ(i * 2 + 1, q[0] + dz / l * w, q[1], q[2] - dx / l * w); const al = i < T.length ? (1 - i / T.length) * .55 : 0; c.setXYZW(i * 2, .25, .55, 1, al); c.setXYZW(i * 2 + 1, .25, .55, 1, al); } a.needsUpdate = c.needsUpdate = true; }
function advance(dt) {
  now += dt; stateT += dt; if (callT > 0 && (callT -= dt) <= 0) $('call').classList.remove('on');
  if (state === 'menu') { if (squad.length) { anims.forEach((a) => { a.bfly = 0; a.dangle = Math.sin(now * 1.1 + a.x) * .3; a.stride += dt * .2; }); drawPlayers(anims, null); } excite += (.12 - excite) * dt; }
  else if (state === 'replay') { const rel = replayT - goalAt; replayT += dt * (rel > -.55 && rel < .25 ? .3 : .62); if (!playback(replayT) || rel > 1) { endReplay(); drawPlayers(anims, sim.puck); } else { drawPlayers(shown, shownPuck); drawTrail(shownPuck, rel < 0 && rel > -1); } excite = Math.max(.3, excite - dt * .1); hud(); }
  else {
    if (state === 'intro') { if (stateT > 5.2) { beginPlay(); camSnap = true; } } else { const inp = readInput(), n = Math.max(1, Math.ceil(dt * 75)); for (let i = 0; i < n; i++) { sim.step(dt / n, inp); if (i === 0) { inp.passTap = inp.shootDown = inp.shootUp = inp.switchTap = 0; } } }
    events(); sim.players.forEach((p, i) => animate(anims[i], p, sim.puck, dt)); record(dt); drawPlayers(anims, sim.puck); skateFx(); hud(); const sp = Math.hypot(sim.puck.vx, sim.puck.vz); drawTrail(sim.puck, !sim.puck.owner && sp > 15 && state === 'play'); const danger = Math.max(0, 1 - Math.abs(Math.abs(sim.puck.z) - 22) / 12) * .22; excite += ((state === 'over' ? .9 : state === 'goal' ? .95 : .16 + danger) - excite) * (1 - Math.exp(-dt * .7));
    if (state === 'goal') { if (stateT > 1 && $('third').hidden) lowerThird(goalInfo); if (stateT > 4.4) startReplay(); } if (state === 'break' && stateT > 1.6 && $('sheet').hidden) sheet(`<h2>${sim.score[0] === sim.score[1] && sim.period >= 3 ? 'Overtime: next goal wins' : `End of period ${sim.period}`}</h2>${statTable()}<div class="row"><button class="go" data-x="n">${sim.period >= 3 ? 'Start overtime' : `Start period ${sim.period + 1}`}</button></div>`, { n: () => { closeSheet(); arena.resurface(); sim.nextPeriod(); state = 'play'; camSnap = true; sound.play('organ'); $('who').hidden = false; call('Faceoff', '', 1.2); } });
    if (state === 'over') { if (sim.score[0] > sim.score[1] && Math.random() < dt * 9) fx.confetti(0, 8, 0, [new THREE.Color(sim.teams[0].c1), new THREE.Color(sim.teams[0].c2), white[0]], 10); if (stateT > 4 && !mvpShown) finalSheet(); }
    const me = sim.players[sim.ctrl], act = state === 'play' && me; ringMe.visible = !!act; if (act) { ringMe.position.set(me.x, .014, me.z); if ((passT -= dt) < 0) { passT = .12; passTo = sim.puck.owner === me ? sim.bestPass(me, sim.input.mx, sim.input.mz, true)[0] : null; } } ringPass.visible = !!(act && passTo); if (ringPass.visible) ringPass.position.set(passTo.x, .014, passTo.z);
  }
  if (state === 'replay' || state === 'goal') ringMe.visible = ringPass.visible = false; arena.update(dt, excite); fx.update(dt); const me = sim?.players[sim.ctrl]; sound.level(excite, me && state === 'play' ? Math.hypot(me.vx, me.vz) : 0);
}
function render() { arena.focus(ct.x, clamp(ct.z, -22, 22)); arena.flushMarks(); arena.reflect(camera); if (post) post.render(scene, camera); else { renderer.setRenderTarget(null); renderer.render(scene, camera); } }
function frame(ts) {
  requestAnimationFrame(frame); const raw = (ts - last) / 1000, dt = clamp(raw, 0, .05); last = ts; if (window.__manual) return; if (!paused) { advance(dt); aim(dt); } render();
  if (raw < .25 && !paused) { slow += ((raw > 1 / 42 ? 1 : 0) - slow) * .02; if (slow > .75 && ratio > minRatio) { ratio = Math.max(minRatio, ratio * .85); slow = 0; resize(); } } // hold frame rate by trading resolution
}
window.__hockey = { get sim() { return sim; }, get state() { return state; }, get info() { return renderer.info; }, get squad() { return squad; }, get anims() { return anims; }, bodies: () => bodies, scene, camera, startMatch, showMenu, advance, aim, render, TEAMS, cam: (m) => { camMode = m; camSnap = true; }, beginPlay };
build().catch((e) => { console.error(e); const p = $('load')?.querySelector('p'); if (p) p.textContent = `The rink could not be built: ${e.message}`; });
