// The phone side of link.js: a controller whose buttons say what they do right now.
import { Peer, clean, idOf, netOpts, LEN } from '../net.js';
import { FEEL, buzz, canBuzz } from '../haptics.js';
import { h } from '../ui.js';

const root = document.getElementById('pad');
const ORDER = ['shoot', 'pass', 'steal', 'skill', 'switch', 'sprint', 'timeout'];
const store = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {}
};
let feel = store('k2-pad-feel') !== '0',
  conn = null,
  peer = null,
  code = clean(location.hash.slice(1)),
  ui = null,
  joined = false,
  over = false,
  tries = 0,
  timer = 0;
const held = new Map(),
  axes = [0, 0, 0, 0];
const tap = k => feel && buzz(FEEL[k]);

// ---- link ---------------------------------------------------------------------------
const send = o => {
  try {
    if (conn?.open) conn.send(o);
  } catch {}
};
let queued = 0,
  last = '',
  at = 0;
const push = now => {
  queued = 0;
  const o = { k: 's', a: axes.map(v => Math.round(v * 100) / 100), b: [...new Set(held.values())] },
    key = JSON.stringify(o);
  if (key === last && !now) return;
  last = key;
  at = performance.now();
  send(o);
};
// Buttons go at once; sticks at most 40 times a second.
const soon = () => {
  if (!queued) queued = setTimeout(push, Math.max(0, 25 - (performance.now() - at)));
};
const letGo = () => {
  held.clear();
  axes.fill(0);
  document.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
  push(true);
};
function connect() {
  clearTimeout(timer);
  over = false;
  joined = false;
  const old = peer;
  peer = null;
  old?.destroy();
  page('wait');
  const p = (peer = new Peer(netOpts()));
  const fail = why => {
    if (p !== peer || over) return;
    if (tries++ < 4 && why !== 'missing') {
      clearTimeout(timer);
      timer = setTimeout(connect, 900 * tries);
    } else page('fail', why);
  };
  // Some networks never answer; do not leave the player looking at a spinner.
  timer = setTimeout(() => !joined && fail('slow'), 12000);
  p.on('open', () => {
    if (p !== peer) return;
    const c = p.connect(idOf(code), { reliable: true, serialization: 'json' });
    c.on('open', () => {
      if (p !== peer) return;
      clearTimeout(timer);
      conn = c;
      joined = true;
      tries = 0;
      store('k2-pad-code', code);
      awake();
      page('play');
      push(true);
    });
    c.on('data', d => p === peer && take(d));
    c.on('close', () => {
      if (p !== peer || over) return;
      conn = null;
      joined = false;
      fail('lost');
    });
  });
  p.on('error', e => {
    if (joined) return;
    fail(e.type === 'peer-unavailable' ? 'missing' : 'net');
  });
}
function take(d) {
  if (!d || typeof d !== 'object') return;
  if (d.k === 'v' && Array.isArray(d.p)) {
    if (feel && navigator.vibrate)
      navigator.vibrate(
        d.p
          .map(Number)
          .filter(n => n >= 0 && n < 1000)
          .slice(0, 12),
      );
  } else if (d.k === 'ui') {
    const was = ui;
    ui = d;
    if (was && was.m !== d.m) letGo();
    draw();
  } else if (d.k === 'bye' || d.k === 'full') {
    over = true;
    conn = null;
    page('fail', d.k);
  }
}
setInterval(() => joined && send({ k: 'hb' }), 1500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    letGo();
    send({ k: 'rest' });
  } else if (joined) {
    awake();
    if (!conn?.open) connect();
  }
});
addEventListener('pagehide', () => send({ k: 'bye' }));
addEventListener('hashchange', () => {
  const c = clean(location.hash.slice(1));
  if (c.length === LEN && c !== code) {
    code = c;
    tries = 0;
    connect();
  }
});
let lock;
const awake = async () => {
  try {
    lock = await navigator.wakeLock?.request('screen');
  } catch {}
};

// ---- pages --------------------------------------------------------------------------
const WHY = {
  missing: ['No game with that code', 'Check that the code is still on the big screen, then try again.'],
  slow: ['Could not reach the game', 'Put this phone on the same Wi-Fi as the game and try again.'],
  net: ['No connection', 'Check that this phone is online and try again.'],
  lost: ['Lost the game', 'It may have been closed. If it is still open, connect again.'],
  bye: ['Controller switched off', 'The game ended the link.'],
  full: ['Four phones are already in', 'Disconnect one of them first.'],
};
function page(k, why) {
  E = null;
  if (k === 'wait')
    root.replaceChildren(h('section.card', {}, h('h1', {}, 'Hoop City'), h('p', { role: 'status' }, 'Connecting to the game'), h('div.spin')));
  else if (k === 'fail' || k === 'code') {
    const [a, b] = WHY[why] || ['Phone controller', 'Open Phone controller in the game and type the code you see there.'];
    const i = h('input', {
      type: 'text',
      maxlength: String(LEN),
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      placeholder: 'CODE',
      'aria-label': 'Game code',
      oninput: () => (i.value = clean(i.value)),
    });
    i.value = code;
    const go = e => {
      e.preventDefault();
      const c = clean(i.value);
      if (c.length !== LEN) return i.focus();
      code = c;
      tries = 0;
      history.replaceState(null, '', '#' + c);
      connect();
    };
    root.replaceChildren(
      h('form.card', { onsubmit: go }, h('h1', {}, a), h('p', { role: 'status' }, b), i, h('button.go', { type: 'submit' }, 'Connect')),
    );
  } else {
    build();
    draw();
  }
}

// ---- the controller -------------------------------------------------------------------
let E = null;
const press = (b, s, big) => {
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    try {
      b.setPointerCapture(e.pointerId);
    } catch {}
    held.set(e.pointerId, s);
    b.classList.add('on');
    tap(big ? 'tap' : 'tick');
    push(true);
  });
  for (const k of ['pointerup', 'pointercancel'])
    b.addEventListener(k, e => {
      if (!held.delete(e.pointerId)) return;
      b.classList.remove('on');
      push(true);
      draw();
    });
  return b;
};
const btn = (s, label, cls = '', big = 0) => press(h('button' + cls, { type: 'button', 'aria-label': label }, h('b', {}, label)), s, big);
// A stick that starts wherever the thumb lands. i: first axis. Pushed past its edge, the left one sprints.
function stick(zone, i, name) {
  const knob = h('i'),
    base = h('div.base', {}, knob);
  zone.append(base, h('span', {}, name));
  let id = null,
    ox = 0,
    oy = 0;
  const R = 58;
  zone.addEventListener('pointerdown', e => {
    if (id != null || e.target.closest('button')) return;
    e.preventDefault();
    id = e.pointerId;
    zone.setPointerCapture(id);
    const r = zone.getBoundingClientRect();
    ox = e.clientX;
    oy = e.clientY;
    base.style.left = ox - r.x + 'px';
    base.style.top = oy - r.y + 'px';
    zone.classList.add('on');
    tap('tick');
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let x = (e.clientX - ox) / R,
      y = (e.clientY - oy) / R;
    const m = Math.hypot(x, y),
      run = !i && m > 1.4;
    if (m > 1) {
      x /= m;
      y /= m;
    }
    axes[i] = x;
    axes[i + 1] = y;
    knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
    if (run !== held.has('run')) {
      run ? held.set('run', 'sprint') : held.delete('run');
      zone.classList.toggle('run', run);
      if (run) tap('tick');
    }
    soon();
  });
  for (const k of ['pointerup', 'pointercancel'])
    zone.addEventListener(k, e => {
      if (e.pointerId !== id) return;
      id = null;
      axes[i] = axes[i + 1] = 0;
      if (!i) held.delete('run');
      zone.classList.remove('on', 'run');
      knob.style.transform = base.style.left = base.style.top = '';
      push(true);
    });
}
function build() {
  const small = (t, l, f) => h('button.t', { type: 'button', 'aria-label': l, title: l, onclick: f }, t);
  E = {};
  E.score = h('strong');
  E.job = h('small');
  E.mute = small('🔊', 'Mute the game', () => (tap('tap'), send({ k: 'm' })));
  E.feel = canBuzz
    ? small('', '', () => {
        feel = !feel;
        store('k2-pad-feel', feel ? '1' : '0');
        if (feel) buzz(FEEL.hello);
        draw();
      })
    : null;
  E.full = document.documentElement.requestFullscreen
    ? small('⛶', 'Full screen', () =>
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}),
      )
    : null;
  E.roam = press(h('button.t', { type: 'button', 'aria-label': 'Leave or return to your post' }, '🚶'), 'roam');
  E.pause = press(h('button.t', { type: 'button', 'aria-label': 'Pause' }, 'II'), 'pause');
  E.bar = h('header', {}, h('div.who', {}, E.score, E.job), E.feel, E.mute, E.full, E.roam, E.pause);
  E.move = h('div.zone.move');
  E.look = h('div.zone.eyes');
  stick(E.move, 0, 'Move');
  stick(E.look, 2, 'Look');
  E.acts = h('div.acts');
  E.picks = h('div.picks');
  E.item = h('p.item', { 'aria-live': 'polite' });
  E.menu = h(
    'div.menu',
    {},
    h('div.cross', {}, btn('u', '▲', '.u'), btn('l', '◀', '.l'), btn('r', '▶', '.r'), btn('d', '▼', '.d')),
    E.item,
    h('div.okno', {}, btn('ok', 'Select', '.ok', 1), btn('no', 'Back', '.no')),
  );
  E.play = h('div.play', {}, E.move, E.look, E.acts);
  root.replaceChildren(E.bar, E.picks, E.play, E.menu);
  E.ks = E.kc = null;
}
function draw() {
  if (!E || !ui) return;
  document.body.classList.toggle('menu-on', !!ui.m);
  E.score.textContent = ui.b || 'Hoop City';
  E.job.textContent = ui.w ? `Player ${ui.n}` : ui.h || '';
  E.mute.textContent = ui.q ? '🔇' : '🔊';
  E.mute.ariaLabel = ui.q ? 'Turn the game sound on' : 'Mute the game';
  E.mute.classList.toggle('off', !!ui.q);
  if (E.feel) {
    E.feel.textContent = feel ? '📳' : '📴';
    E.feel.ariaLabel = E.feel.title = feel ? 'Turn vibration off' : 'Turn vibration on';
    E.feel.classList.toggle('off', !feel);
  }
  E.roam.style.display = ui.r ? '' : 'none';
  E.item.textContent = ui.t || 'Use the arrows';
  const ks = JSON.stringify(ui.s);
  if (ks !== E.ks) {
    // Keep a button that is being held: replacing it would lose the release.
    const had = E.acts.querySelector('.on');
    if (!had || !ui.s) {
      E.ks = ks;
      const L = ORDER.filter(s => ui.s?.[s]);
      E.acts.dataset.n = Math.min(4, L.filter(s => ORDER.indexOf(s) < 4).length);
      E.acts.replaceChildren(...L.map(s => btn(s, String(ui.s[s]), '.a.' + s, s === 'shoot')));
    } else for (const s of ORDER) if (ui.s[s]) E.acts.querySelector('.' + s + ' b')?.replaceChildren(String(ui.s[s]));
  }
  const kc = JSON.stringify(ui.c);
  if (kc !== E.kc) {
    E.kc = kc;
    E.picks.replaceChildren(
      ...(ui.c || []).map((c, i) =>
        h(
          'button' + (c.o ? '.sel' : ''),
          { type: 'button', disabled: !!c.x, onclick: () => (tap('tap'), send({ k: 'c', n: i })) },
          c.i ? h('i', {}, c.i) : null,
          h('b', {}, c.l),
        ),
      ),
    );
  }
}
for (const k of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(k, e => e.preventDefault());
if (code.length === LEN) connect();
else page('code');
