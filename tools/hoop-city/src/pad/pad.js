// The phone side of link.js: a controller whose buttons say what they do right now. In play the
// left thumb moves, the right thumb looks and acts; in a menu the phone shows the menu itself.
import { Peer, clean, idOf, netOpts, LEN } from '../net.js';
import { FEEL, buzz, canBuzz } from '../haptics.js';
import { h } from '../ui.js';

const root = document.getElementById('pad');
// The four main buttons keep their places whatever they do; the rest sit in a row above.
const MAIN = ['skill', 'steal', 'pass', 'shoot'],
  MORE = ['switch', 'sprint', 'timeout'],
  QUICK = ['Let’s go!', 'De-fense!', 'Hello!', 'Great shot!', 'Thank you!'];
const store = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {}
};
const me = store('k2-pad-id') || crypto.randomUUID?.() || String(Math.random()).slice(2);
store('k2-pad-id', me);
let feel = store('k2-pad-feel') !== '0',
  left = store('k2-pad-left') === '1',
  speed = +store('k2-pad-speed') || 1;

// ---- link ---------------------------------------------------------------------------
let conn = null,
  peer = null,
  code = clean(location.hash.slice(1)),
  ui = null,
  joined = false,
  over = false,
  once = false,
  tries = 0,
  timer = 0,
  heard = 0;
const held = new Map(),
  axes = [0, 0],
  drag = [0, 0];
const tap = k => feel && buzz(FEEL[k]);
const send = o => {
  try {
    if (conn?.open) conn.send(o);
  } catch {}
};
let queued = 0,
  last = '',
  at = 0;
const push = now => {
  clearTimeout(queued);
  queued = 0;
  const o = { k: 's', a: axes.map(v => Math.round(v * 100) / 100), b: [...new Set(held.values())] },
    key = JSON.stringify(o),
    turn = drag[0] || drag[1];
  if (key === last && !turn && !now) return;
  if (turn) {
    o.t = drag.map(v => Math.round(v * speed * 10) / 10);
    drag.fill(0);
  }
  last = key;
  at = performance.now();
  send(o);
};
// Buttons go at once; sticks and drags at most 60 times a second.
const soon = () => {
  if (!queued) queued = setTimeout(push, Math.max(0, 16 - (performance.now() - at)));
};
const letGo = () => {
  held.clear();
  axes.fill(0);
  drag.fill(0);
  document.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
  push(true);
};
function connect() {
  clearTimeout(timer);
  over = joined = false;
  conn = null;
  const old = peer;
  peer = null;
  old?.destroy();
  if (once) veil(true);
  else page('wait');
  const p = (peer = new Peer(netOpts()));
  const fail = why => {
    if (p !== peer || over) return;
    clearTimeout(timer);
    // A game that was just reloaded, or a phone that just woke up, needs a few goes.
    if (tries++ < (why === 'missing' ? (once ? 6 : 1) : why === 'slow' ? 1 : 4)) {
      peer = null;
      p.destroy();
      timer = setTimeout(connect, Math.min(4000, 700 * tries));
    } else {
      once = false;
      page('fail', why);
    }
  };
  lost = fail;
  // Some networks never answer; do not leave the player looking at a spinner.
  timer = setTimeout(() => !joined && fail('slow'), 12000);
  p.on('open', () => {
    if (p !== peer) return;
    note('Found the service. Joining the game');
    const c = p.connect(idOf(code), { reliable: true, serialization: 'json', metadata: { id: me } });
    c.on('open', () => {
      if (p !== peer) return;
      clearTimeout(timer);
      conn = c;
      joined = true;
      tries = 0;
      heard = performance.now();
      store('k2-pad-code', code);
      awake();
      if (once) veil(false);
      else page('play');
      once = true;
      push(true);
    });
    c.on('data', d => p === peer && take(d));
    c.on('close', () => {
      if (p !== peer || over) return;
      joined = false;
      fail('lost');
    });
    c.on('iceStateChanged', s => s === 'failed' && p === peer && !over && fail(joined ? 'lost' : 'slow'));
  });
  p.on('error', e => {
    if (joined) return;
    fail(e.type === 'peer-unavailable' ? 'missing' : 'net');
  });
}
let lost = () => {};
function take(d) {
  heard = performance.now();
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
    once = false;
    conn = null;
    page('fail', d.k);
  }
}
// The game answers every two seconds even while it is paused or hidden. Silence means it is gone.
setInterval(() => {
  if (!joined) return;
  send({ k: 'hb' });
  if (!document.hidden && performance.now() - heard > 7000) {
    joined = false;
    lost('lost');
  }
}, 1500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    letGo();
    send({ k: 'rest' });
  } else {
    awake();
    // Back from a locked screen: the old line is often dead without saying so.
    if (joined && (!conn?.open || performance.now() - heard > 4500)) {
      tries = 0;
      connect();
    }
  }
});
addEventListener('pagehide', () => send({ k: 'bye' }));
addEventListener('online', () => !joined && !over && once && ((tries = 0), connect()));
addEventListener('hashchange', () => {
  const c = clean(location.hash.slice(1));
  if (c.length === LEN && c !== code) {
    code = c;
    tries = 0;
    once = false;
    connect();
  }
});
const awake = async () => {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {}
};

// ---- pages --------------------------------------------------------------------------
const WHY = {
  missing: ['No game with that code', 'Check that the code is still on the big screen, then try again.'],
  slow: ['Could not reach the game', 'Put this phone on the same Wi-Fi as the game, turn off any VPN, and try again.'],
  net: ['No connection', 'Check that this phone is online and try again.'],
  lost: ['Lost the game', 'It may have been closed. If it is still open, connect again.'],
  bye: ['Controller switched off', 'The game ended the link.'],
  full: ['Four phones are already in', 'Disconnect one of them first.'],
};
const note = t => {
  const p = root.querySelector('[role=status]');
  if (p && !joined) p.textContent = t;
};
// Lost for a moment: keep the controller where it is and say so on top.
const veil = on => {
  root.querySelector('.veil')?.remove();
  if (on) letGo();
  if (on) root.append(h('div.veil', {}, h('div.spin'), h('p', { role: 'status' }, 'Reconnecting')));
};
function page(k, why) {
  E = null;
  if (k === 'wait')
    root.replaceChildren(h('section.card', {}, h('h1', {}, 'Hoop City'), h('p', { role: 'status' }, 'Looking for the game'), h('div.spin')));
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
    i.value = code || clean(store('k2-pad-code'));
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
// A held button. With `look`, sliding the thumb off it turns the view while it stays down.
const press = (b, s, { big = 0, look = 0 } = {}) => {
  const P = new Map();
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    try {
      b.setPointerCapture(e.pointerId);
    } catch {}
    held.set(e.pointerId, s);
    P.set(e.pointerId, [e.clientX, e.clientY, 0]);
    b.classList.add('on');
    tap(big ? 'tap' : 'tick');
    push(true);
  });
  if (look)
    b.addEventListener('pointermove', e => {
      const q = P.get(e.pointerId);
      if (!q) return;
      const dx = e.clientX - q[0],
        dy = e.clientY - q[1];
      // A thumb rolls a little as it presses; only a real slide turns the view.
      if (!q[2] && Math.hypot(dx, dy) < 22) return;
      q[2] = 1;
      q[0] = e.clientX;
      q[1] = e.clientY;
      drag[0] += dx;
      drag[1] += dy;
      soon();
    });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
    b.addEventListener(k, e => {
      P.delete(e.pointerId);
      if (!held.delete(e.pointerId)) return;
      b.classList.remove('on');
      push(true);
      draw();
    });
  return b;
};
const btn = (s, label, cls = '', o) => press(h('button' + cls, { type: 'button', 'aria-label': label }, h('b', {}, label)), s, o);
// The move stick starts wherever the thumb lands and follows a thumb that wanders. Pushed past
// its edge it sprints.
function stick(zone) {
  const knob = h('i'),
    base = h('div.base', {}, knob);
  zone.append(base, h('span', {}, 'Move'));
  let id = null,
    ox = 0,
    oy = 0;
  const R = 54;
  const spot = () => {
    const r = zone.getBoundingClientRect();
    base.style.left = ox - r.x + 'px';
    base.style.top = oy - r.y + 'px';
  };
  zone.addEventListener('pointerdown', e => {
    if (id != null) return;
    e.preventDefault();
    id = e.pointerId;
    zone.setPointerCapture(id);
    ox = e.clientX;
    oy = e.clientY;
    spot();
    zone.classList.add('on');
    tap('tick');
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let x = (e.clientX - ox) / R,
      y = (e.clientY - oy) / R;
    const m = Math.hypot(x, y),
      run = m > 1.45;
    if (m > 1) {
      if (m > 1.9) {
        // Drag the whole stick along, so turning back is always one short move away.
        ox += (x / m) * (m - 1.9) * R;
        oy += (y / m) * (m - 1.9) * R;
        spot();
      }
      x /= m;
      y /= m;
    }
    // A small rest in the middle, then all the way out.
    const k = m < 0.12 ? 0 : Math.min(1, (Math.min(m, 1) - 0.12) / 0.8) / Math.max(0.12, Math.min(m, 1));
    axes[0] = x * k;
    axes[1] = y * k;
    knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
    if (run !== held.has('run')) {
      run ? held.set('run', 'sprint') : held.delete('run');
      zone.classList.toggle('run', run);
      if (run) tap('tick');
    }
    soon();
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
    zone.addEventListener(k, e => {
      if (e.pointerId !== id) return;
      id = null;
      axes.fill(0);
      held.delete('run');
      zone.classList.remove('on', 'run');
      knob.style.transform = base.style.left = base.style.top = '';
      push(true);
    });
}
// The look area works like a trackpad. Two quick taps look straight ahead.
function eyes(zone) {
  zone.append(h('span', {}, 'Drag to look'));
  let id = null,
    x = 0,
    y = 0,
    far = 0,
    t0 = 0,
    lastTap = 0;
  zone.addEventListener('pointerdown', e => {
    if (id != null) return;
    e.preventDefault();
    id = e.pointerId;
    zone.setPointerCapture(id);
    x = e.clientX;
    y = e.clientY;
    far = 0;
    t0 = performance.now();
    zone.classList.add('on');
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    drag[0] += e.clientX - x;
    drag[1] += e.clientY - y;
    far += Math.hypot(e.clientX - x, e.clientY - y);
    x = e.clientX;
    y = e.clientY;
    soon();
  });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
    zone.addEventListener(k, e => {
      if (e.pointerId !== id) return;
      id = null;
      zone.classList.remove('on');
      push();
      const now = performance.now();
      if (k !== 'pointerup' || far > 10 || now - t0 > 250) return;
      if (now - lastTap < 380) {
        lastTap = 0;
        tap('tap');
        held.set('ahead', 'ahead');
        push(true);
        held.delete('ahead');
        push(true);
      } else lastTap = now;
    });
}
function sheet(...kids) {
  root.querySelector('.sheet')?.remove();
  letGo();
  const close = () => s.remove(),
    s = h(
      'div.sheet',
      { onclick: e => e.target === s && close() },
      h('div', {}, ...kids, h('button.done', { type: 'button', onclick: close }, 'Close')),
    );
  root.append(s);
  return close;
}
function options() {
  const line = (l, on, f) => {
    const b = h('button.opt', { type: 'button', role: 'switch', onclick: () => (f(), tap('tap'), show()) }, l, h('b')),
      show = () => {
        b.lastChild.textContent = on() ? 'On' : 'Off';
        b.ariaChecked = String(on());
      };
    show();
    return b;
  };
  const sp = h('input', {
    type: 'range',
    min: '0.4',
    max: '2.2',
    step: '0.1',
    'aria-label': 'Look speed',
    oninput: () => store('k2-pad-speed', (speed = +sp.value)),
  });
  sp.value = speed;
  sheet(
    h('h2', {}, 'Controller'),
    canBuzz
      ? line(
          'Vibration',
          () => feel,
          () => {
            feel = !feel;
            store('k2-pad-feel', feel ? '1' : '0');
          },
        )
      : null,
    line(
      'Left-handed: swap sides',
      () => left,
      () => {
        left = !left;
        store('k2-pad-left', left ? '1' : '0');
        draw();
      },
    ),
    document.documentElement.requestFullscreen
      ? line(
          'Full screen',
          () => !!document.fullscreenElement,
          () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})),
        )
      : null,
    h('label.opt', {}, 'Look speed', sp),
  );
}
function talk() {
  const go = t => {
    t = t.trim();
    if (t) (send({ k: 'say', t }), tap('good'));
    close();
  };
  const i = h('input', {
    type: 'text',
    maxlength: '80',
    placeholder: 'Say something',
    'aria-label': 'Say something',
    autocomplete: 'off',
    enterkeyhint: 'send',
  });
  const close = sheet(
    h('h2', {}, 'Say something'),
    h('form.say', { onsubmit: e => (e.preventDefault(), go(i.value)) }, i, h('button.go', { type: 'submit' }, 'Say it')),
    h(
      'div.quick',
      {},
      QUICK.map(t => h('button', { type: 'button', onclick: () => go(t) }, t)),
    ),
  );
  i.focus();
}
function build() {
  const small = (t, l, f) => h('button.t', { type: 'button', 'aria-label': l, title: l, onclick: f }, t);
  E = {};
  E.score = h('strong');
  E.job = h('small');
  E.mute = small('🔊', 'Mute the game', () => (tap('tap'), send({ k: 'm' })));
  E.say = small('💬', 'Say something', talk);
  E.roam = press(h('button.t', { type: 'button', 'aria-label': 'Leave or return to your post' }, '🚶'), 'roam');
  E.pause = press(h('button.t', { type: 'button', 'aria-label': 'Pause' }, 'II'), 'pause');
  E.bar = h('header', {}, h('div.who', {}, E.score, E.job), E.say, E.roam, E.mute, small('⚙', 'Controller options', options), E.pause);
  E.move = h('div.zone.move');
  E.look = h('div.zone.eyes');
  stick(E.move);
  eyes(E.look);
  E.more = h('div.more');
  E.main = h('div.main');
  E.acts = h('div.acts', {}, E.more, E.main);
  E.picks = h('div.picks');
  E.title = h('h2');
  E.list = h('div.list');
  E.menu = h(
    'div.menu',
    {},
    E.title,
    E.list,
    h('div.foot', {}, btn('no', 'Back', '.no'), btn('u', '▲', '.u'), btn('d', '▼', '.d'), btn('ok', 'Select', '.ok', { big: 1 })),
  );
  E.play = h('div.play', {}, E.move, E.look, E.acts);
  root.replaceChildren(E.bar, E.picks, E.play, E.menu);
  E.ks = E.kc = E.kl = null;
}
function draw() {
  if (!E || !ui) return;
  document.body.classList.toggle('menu-on', !!ui.m);
  document.body.classList.toggle('lefty', left);
  E.score.textContent = ui.b || 'Hoop City';
  E.job.textContent = ui.w ? `Player ${ui.n}` : ui.h || '';
  E.mute.textContent = ui.q ? '🔇' : '🔊';
  E.mute.ariaLabel = ui.q ? 'Turn the game sound on' : 'Mute the game';
  E.mute.classList.toggle('off', !!ui.q);
  E.roam.style.display = E.say.style.display = ui.r ? '' : 'none';
  if (ui.m) drawMenu();
  const ks = JSON.stringify(ui.s);
  if (ks !== E.ks) {
    // Keep a button that is being held: replacing it would lose the release.
    const has = s => ui.s?.[s];
    if (!E.acts.querySelector('.on') || !Object.keys(ui.s || {}).length) {
      E.ks = ks;
      const mk = s => btn(s, String(ui.s[s]), '.a.' + s, { big: s === 'shoot', look: 1 });
      E.main.classList.toggle('nopass', !has('pass'));
      E.main.classList.toggle('one', MAIN.filter(has).length === 1);
      E.main.replaceChildren(...MAIN.filter(has).map(mk));
      E.more.replaceChildren(...MORE.filter(has).map(mk));
    } else for (const s in ui.s) E.acts.querySelector('.' + s + ' b')?.replaceChildren(String(ui.s[s]));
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
// The open menu, item by item. Items: [label, value, kind, chosen, focused].
function drawMenu() {
  E.title.textContent = ui.y || '';
  const L = ui.l || [],
    key = JSON.stringify(L.map(q => q.slice(0, 4)));
  if (key !== E.kl) {
    const y = E.list.scrollTop,
      same = E.kt === ui.y;
    E.kl = key;
    E.kt = ui.y;
    E.list.replaceChildren(
      ...L.map(([l, v, k, on], n) => {
        const go = (kind, d) => () => (tap('tap'), send({ k: kind, n, l, d }));
        if (k === 'r')
          return h(
            'div.it.rg',
            {},
            h('span', {}, l),
            h('button', { type: 'button', 'aria-label': 'Less', onclick: go('nudge', -1) }, '◀'),
            h('b', {}, v),
            h('button', { type: 'button', 'aria-label': 'More', onclick: go('nudge', 1) }, '▶'),
          );
        return h('button.it' + (on ? '.sel' : ''), { type: 'button', onclick: go('go') }, h('span', {}, l), v ? h('b', {}, v) : null);
      }),
    );
    E.list.scrollTop = same ? y : 0;
  }
  const f = L.findIndex(q => q[4]);
  if (f !== E.f || key !== E.kf) {
    E.f = f;
    E.kf = key;
    [...E.list.children].forEach((e, i) => e.classList.toggle('foc', i === f));
    E.list.children[f]?.scrollIntoView({ block: 'nearest' });
  }
}
for (const k of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(k, e => e.preventDefault());
if (code.length === LEN) connect();
else page('code');
