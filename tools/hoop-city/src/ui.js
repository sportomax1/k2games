// DOM layer: HUD, panels, touch controls. Every panel can be driven by mouse,
// touch, arrow keys or a gamepad through one spatial focus model.
export function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'),
    e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false));
  return e;
}
export const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
export class UI {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('ui');
    this.hud = h('div.hud');
    this.pins = h('div.pins');
    this.touch = h('div.touch');
    this.layer = h('div.layer');
    this.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' });
    this.root.append(this.pins, this.hud, this.touch, this.toasts, this.layer);
    this.stack = [];
    this._touch();
    // Every button in a menu answers with a sound and a tap, however it was pressed.
    this.layer.addEventListener('click', e => {
      const b = e.target.closest('button,input,select');
      if (!b || b.disabled) return;
      app.audio.start();
      if (b.matches('.x,.hub-b')) app.audio.close();
      else if (b.matches('.cta')) app.audio.go();
      else app.audio.press();
      app.input.feel('tap');
    });
  }
  // ---- panels
  open(node, { back, cls = '', dim = true } = {}) {
    const w = h('div.screen' + (dim ? '.dim' : ''), { role: 'dialog' }, node);
    if (cls) w.classList.add(...cls.split(' '));
    this.layer.append(w);
    const p = { w, back };
    this.stack.push(p);
    this.sync();
    requestAnimationFrame(() => {
      w.classList.add('in');
      const f = w.querySelector('[autofocus],.cta') || w.querySelector('.roles button,.body button') || this.focusables(w)[0];
      f?.focus({ preventScroll: true });
    });
    return p;
  }
  close(p = this.stack.at(-1)) {
    if (!p) return;
    const i = this.stack.indexOf(p);
    if (i < 0) return;
    this.stack.splice(i, 1);
    p.w.remove();
    this.sync();
    const t = this.stack.at(-1);
    if (t) (t.last || this.focusables(t.w)[0])?.focus({ preventScroll: true });
  }
  clear() {
    while (this.stack.length) this.close();
  }
  get modal() {
    return this.stack.length > 0;
  }
  sync() {
    this.root.classList.toggle('modal', this.modal);
    // A panel says it all: leftover messages must not sit on top of it.
    if (this.modal && this.toasts) this.toasts.textContent = '';
    this.app.onModal?.(this.modal);
  }
  focusables(w) {
    return [...w.querySelectorAll('button:not([disabled]),select,input,[tabindex="0"]')].filter(e => e.offsetParent);
  }
  nav(dx, dy) {
    const p = this.stack.at(-1);
    if (!p) return;
    const L = this.focusables(p.w),
      a = document.activeElement;
    if (!L.includes(a)) {
      L[0]?.focus();
      return;
    }
    if (a.type === 'range' && dx) {
      a.stepUp(dx);
      a.dispatchEvent(new Event('input', { bubbles: true }));
      a.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (a.tagName === 'SELECT' && dx) {
      a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + dx));
      a.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const r = a.getBoundingClientRect(),
      cx = r.x + r.width / 2,
      cy = r.y + r.height / 2;
    let best = null,
      m = 1e9;
    for (const e of L) {
      if (e === a) continue;
      const q = e.getBoundingClientRect(),
        x = q.x + q.width / 2 - cx,
        y = q.y + q.height / 2 - cy,
        f = dx ? x * dx : y * dy,
        s = dx ? Math.abs(y) : Math.max(0, Math.abs(x) - (q.width + r.width) / 2 + 6);
      if (f < 4) continue;
      const d = f + s * 2.6;
      if (d < m) {
        m = d;
        best = e;
      }
    }
    if (best) {
      best.focus();
      best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      p.last = best;
      this.app.audio.click();
      this.app.input.feel('tick');
    }
  }
  // The open menu as a list, for a linked phone: [label, value, kind, chosen, focused].
  menuList() {
    const w = this.stack.at(-1)?.w;
    if (!w) return null;
    const words = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''),
      L = this.focusables(w).slice(0, 80);
    this.mlist = L;
    return {
      title: words(w.querySelector('h1,h2')).slice(0, 48),
      L: L.map(e => {
        const r = e.closest('.row'),
          name = r ? words(r.querySelector('span')?.firstChild) : '',
          own = (e.ariaLabel || words(e.querySelector('b,strong')) || words(e) || e.placeholder || '').slice(0, 60),
          on = e.matches('.on,.sel,.now,[aria-pressed=true]') ? 1 : 0,
          f = e === document.activeElement ? 1 : 0;
        if (e.type === 'range') return [name, words(r?.querySelector('output')), 'r', 0, f];
        if (e.tagName === 'SELECT') return [name || own, words(e.selectedOptions[0]), 'r', 0, f];
        if (e.type === 'checkbox') return [name, e.checked ? 'On' : 'Off', 'b', 0, f];
        return [name && name !== own ? `${name}: ${own}` : own === '×' ? 'Close' : own, '', 'b', on, f];
      }),
    };
  }
  // The phone chose item n. Its label comes along, in case the menu changed on the way.
  pickItem(n, label, d) {
    const e = this.mlist?.[n],
      now = this.menuList();
    if (!e || this.mlist[n] !== e || now?.L[n]?.[0] !== label) return;
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: 'nearest' });
    if (d) return this.nav(d, 0);
    if (!/^(range|text)$/.test(e.type) && e.tagName !== 'SELECT') e.click();
  }
  accept() {
    const a = document.activeElement;
    if (a && a !== document.body && this.stack.at(-1)?.w.contains(a)) {
      if (a.type === 'checkbox') a.click();
      else a.click();
    }
  }
  back() {
    const p = this.stack.at(-1);
    if (p?.back) p.back();
  }
  toast(t, kind = '') {
    const old = this.toasts.lastChild;
    if (old && old.said === t && !old.classList.contains('out')) {
      // The same thing again: count it instead of stacking it.
      old.n++;
      old.textContent = `${t}  ×${old.n}`;
      this.fade(old);
      return;
    }
    const e = h('div.toast' + (kind ? '.' + kind : ''), {}, t);
    e.said = t;
    e.n = 1;
    this.toasts.append(e);
    while (this.toasts.children.length > 2) this.toasts.firstChild.remove();
    this.fade(e);
  }
  fade(e) {
    clearTimeout(e.t1);
    clearTimeout(e.t2);
    e.t1 = setTimeout(() => e.classList.add('out'), 1700);
    e.t2 = setTimeout(() => e.remove(), 2100);
  }
  big(t, sub, ms = 1500) {
    this._big?.remove();
    const e = (this._big = h('div.big', {}, h('b', {}, t), sub ? h('span', {}, sub) : null));
    this.hud.append(e);
    setTimeout(() => e.remove(), ms);
  }
  // One word, thrown across the screen.
  shout(t, color) {
    this._shout?.remove();
    const e = (this._shout = h('div.shout', { style: `--c:#${color.toString(16).padStart(6, '0')}` }, h('b', { 'data-t': t }, t)));
    this.root.append(e);
    setTimeout(() => e.remove(), 1300);
  }
  // ---- touch controls
  _touch() {
    this.knob = h('i');
    this.pad = h('div.stick', {}, this.knob);
    this.zone = h('div.zone', {}, this.pad);
    this.btns = h('div.btns');
    // The right half of the screen is the view: main.js turns it with a plain drag. This looks ahead.
    this.eyeB = h('button.look', { type: 'button', tabindex: '-1', 'aria-label': 'Look straight ahead', onclick: () => this.app.lookAhead() }, '👁');
    // The movement half lies under every label and button.
    this.root.prepend(this.zone);
    this.touch.append(this.btns, this.eyeB);
    let id = null,
      ox = 0,
      oy = 0,
      t0 = 0,
      far = 0;
    const T = () => this.app.input.touch;
    this.zone.addEventListener('pointerdown', e => {
      if (id != null) return;
      id = e.pointerId;
      this.zone.setPointerCapture(id);
      ox = e.clientX;
      oy = e.clientY;
      t0 = performance.now();
      far = 0;
      const r = this.zone.getBoundingClientRect();
      this.pad.style.left = ox - r.x + 'px';
      this.pad.style.top = oy - r.y + 'px';
      this.pad.classList.add('on');
      e.preventDefault();
    });
    this.zone.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      let x = (e.clientX - ox) / 52,
        y = (e.clientY - oy) / 52;
      const m = Math.hypot(x, y);
      far = Math.max(far, m);
      T().run = m > 1.35;
      if (m > 1) {
        x /= m;
        y /= m;
      }
      T().x = x;
      T().y = y;
      this.knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
      this.pad.classList.toggle('run', m > 1.35);
    });
    const end = e => {
      if (e.pointerId !== id) return;
      id = null;
      T().x = T().y = 0;
      T().run = false;
      this.knob.style.transform = '';
      this.pad.classList.remove('on', 'run');
      this.pad.style.left = this.pad.style.top = '';
      // A quick tap is a tap on whatever is under the thumb, not a step.
      if (e.type === 'pointerup' && far < 0.2 && performance.now() - t0 < 300) this.app.tap(ox, oy);
    };
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) this.zone.addEventListener(k, end);
  }
  // actions: {slot: label}; opts: [{label, icon}] numbered choices; stick: show move control
  controls({ slots = {}, choices = [], stick = false, eye = false } = {}) {
    this.cur = { slots, choices };
    const I = this.app.input,
      k = JSON.stringify([slots, stick, eye, I.dev, I.padMap, I.ps, I.keys]),
      k2 = JSON.stringify([choices, I.dev, I.ps]),
      big = ['shoot', 'pass', 'steal', 'skill'];
    if (k !== this._ck) {
      this._ck = k;
      const R = this.root.classList,
        n = Object.keys(slots).length;
      this.root.dataset.dev = I.dev;
      R.toggle('acts', n > 0);
      R.toggle('acts1', n === 1);
      R.toggle('sticky', stick);
      this.btns.replaceChildren();
      this.zone.style.display = stick ? '' : 'none';
      this.eyeB.style.display = eye ? '' : 'none';
      this.eye = eye;
      for (const [s, l] of Object.entries(slots)) {
        const b = h(
          'button.act.' + s + (big.includes(s) ? '' : '.small'),
          { type: 'button', 'aria-label': l, tabindex: '-1' },
          h('b', {}, l),
          h('kbd', {}, I.hint(s)),
        );
        // Slide off a held button and the view turns while it stays down.
        let hold = null;
        b.addEventListener('pointermove', e => {
          if (!hold || !this.eye || e.pointerType === 'mouse') return;
          const dx = e.clientX - hold[0],
            dy = e.clientY - hold[1];
          if (!hold[2] && Math.hypot(dx, dy) < 22) return;
          hold = [e.clientX, e.clientY, 1];
          this.app.addTurn(-dx * 0.0096 * this.app.opt.look, dy * 0.0045 * this.app.opt.look);
        });
        b.addEventListener('pointerdown', e => {
          e.preventDefault();
          try {
            b.setPointerCapture(e.pointerId);
          } catch {}
          b.classList.add('on');
          hold = [e.clientX, e.clientY, 0];
          I.feel(s === 'shoot' ? 'tap' : 'tick');
          I.press(s);
        });
        for (const q of ['pointerup', 'pointercancel'])
          b.addEventListener(q, () => {
            hold = null;
            b.classList.remove('on');
            I.release(s);
          });
        this.btns.append(b);
      }
    }
    if (k2 !== this._ck2) {
      this._ck2 = k2;
      this.cbar?.remove();
      this.cbar = null;
      if (choices.length) {
        this.cbar = h(
          'div.choices',
          { style: `--n:${choices.length}` },
          choices.map((c, i) =>
            h(
              'button.choice' + (c.on ? '.on' : ''),
              {
                type: 'button',
                tabindex: '-1',
                disabled: !!c.off,
                onpointerdown: e => {
                  e.preventDefault();
                  I.feel('tap');
                  this.app.choice(i);
                },
              },
              c.icon ? h('i', {}, c.icon) : null,
              h('b', {}, c.label),
              c.sub ? h('small', {}, c.sub) : null,
              I.dev === 'touch' ? null : h('kbd', {}, I.dev === 'pad' ? ['↑', '→', '↓', '←', I.ps ? 'R1' : 'RB'][i] || '' : String(i + 1)),
            ),
          ),
        );
        this.hud.append(this.cbar);
      }
    }
  }
  // ---- labels pinned to 3D objects
  pinSet(list) {
    // [{pos:Vector3, label, fn, key, cls}]
    this.pinL = list.map(p => {
      const e =
        p.node ||
        h(
          'button.pin' + (p.cls ? '.' + p.cls : ''),
          { type: 'button', tabindex: '-1', onclick: () => p.fn?.() },
          p.icon ? h('i', {}, p.icon) : null,
          p.label ? h('span', {}, p.label) : null,
        );
      return { ...p, e };
    });
    this.pins.replaceChildren(...this.pinL.map(p => p.e));
  }
  pinUpdate(cam, V) {
    if (!this.pinL) return;
    const w = innerWidth,
      hh = innerHeight;
    // The small game picture sits on top: labels behind it move to just below.
    if (!(this.pr1 > performance.now())) {
      this.pr1 = performance.now() + 500;
      const e = document.querySelector('.pip'),
        r = e?.getBoundingClientRect();
      this.pr = r?.width > 60 ? r : null;
    }
    const R = this.pr;
    for (const p of this.pinL) {
      V.copy(typeof p.pos === 'function' ? p.pos() : p.pos).project(cam);
      const vis = V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1 && p.hide !== true;
      p.e.style.display = vis ? '' : 'none';
      if (!vis) continue;
      // Never cut off at the side of the screen.
      if (!(p.wt > performance.now())) ((p.wt = performance.now() + 700), (p.hw = p.e.offsetWidth / 2 + 5));
      const x = Math.max(Math.min(p.hw, w / 2), Math.min(w - Math.min(p.hw, w / 2), (V.x * 0.5 + 0.5) * w));
      let y = (0.5 - V.y * 0.5) * hh;
      if (R && x > R.left - 40 && x < R.right + 40 && y > R.top - 10 && y < R.bottom + 24) y = R.bottom + 24;
      p.e.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`;
    }
  }
}
export const seg = (opts, val, fn, label) => {
  const e = h('div.seg', { role: 'group', 'aria-label': label || '' });
  const draw = v =>
    e.replaceChildren(
      ...opts.map(([k, t]) =>
        h(
          'button' + (k === v ? '.on' : ''),
          {
            type: 'button',
            onclick: () => {
              draw(k);
              fn(k);
              [...e.children][opts.findIndex(o => o[0] === k)].focus();
            },
          },
          t,
        ),
      ),
    );
  draw(val);
  return e;
};
export const row = (label, ctl, note) => h('label.row', {}, h('span', {}, label, note ? h('small', {}, note) : null), ctl);
export const toggle = (v, fn) => {
  const i = h('input', { type: 'checkbox', onchange: () => fn(i.checked) });
  i.checked = !!v;
  return h('span.tog', {}, i, h('i'));
};
export const range = (min, max, step, v, fn, fmt = x => x) => {
  const o = h('output', {}, fmt(v)),
    i = h('input', {
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      oninput: () => {
        o.textContent = fmt(+i.value);
        fn(+i.value);
      },
    });
  i.value = v;
  return h('span.rng', {}, i, o);
};
export const pick = (opts, v, fn) => {
  const s = h(
    'select',
    { onchange: () => fn(s.value) },
    opts.map(([k, t]) => h('option', { value: String(k) }, t)),
  );
  s.value = String(v);
  return s;
};
