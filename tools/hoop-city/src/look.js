// Looking around: mouse, touch, stick and keys all feed one turn that eases in and out, and the
// cameras apply it directly. On a desktop the mouse either drags the view or, once locked, turns
// it as it moves, with the left and right buttons as the first two actions.
import { clamp } from './anim.js';
import { save, load } from './store.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const HINT = 'k2-hoopcity-lookhint';

export const lookMixin = {
  lookInit() {
    // orbit: how far the view is turned. turn: movement not shown yet. rate: speed from stick and keys.
    this.orbit = { x: 0, y: 0 };
    this.turn = [0, 0];
    this.rate = [0, 0];
    this.lookK = 0;
    this.zoomTo = null;
    this.gestures();
    this.mouseLock();
  },
  get zoomRange() {
    return this.photo ? [0.25, 2.2] : [0.6, 1.6];
  },
  // On foot the camera turns all the way round.
  get free() {
    return !!this.act?.o?.box;
  },
  // Walking about with the mouse free for the view, rather than for picking things up.
  get canLock() {
    return this.free && !!this.act.hands?.walk && !this.ui.modal && !this.intro && !this.photo;
  },
  // How far this view can turn: sideways, up, down. Null is all the way round.
  lookRange() {
    if (this.free || this.photo) return [null, -0.6, 0.9];
    if (this.mode === 'home' || this.hero || this.act?.role === 'fan') return [3.2, -0.6, 0.9];
    if (this.venue) return [0.5, -0.3, 0.6];
    return [1.1, -0.5, 0.9];
  },
  addTurn(x, y) {
    this.turn[0] += x;
    this.turn[1] += this.opt.invert ? -y : y;
  },
  spin(x, y) {
    const [X, lo, hi] = this.lookRange(),
      o = this.orbit;
    o.x = X ? clamp(o.x + x, -X, X) : wrap(o.x + x);
    if (this.photo) o.y += y;
    else o.y = clamp(o.y + y, lo, hi);
  },
  lookTick(dt, still) {
    // Drag: nearly all of it this frame, the rest over the next two or three.
    const e = 1 - Math.exp(-dt * 38),
      T = this.turn,
      dx = T[0] * e,
      dy = T[1] * e;
    T[0] -= dx;
    T[1] -= dy;
    // Stick and keys: gentle near the middle, and a moment to get up to speed.
    const fan = this.act?.role === 'fan' && this.input.dev !== 'pad',
      w = this.free ? [2.9, 1.5] : [1.8, 1.2],
      k = 1 - Math.exp(-dt * 13);
    this.input.look.forEach((v, i) => {
      const s = still || (fan && !this.free) ? 0 : Math.sign(v) * Math.pow(Math.abs(v), 1.7) * this.opt.look * w[i];
      this.rate[i] += (s - this.rate[i]) * k;
      if (Math.abs(this.rate[i]) < 0.002) this.rate[i] = 0;
    });
    const rx = dx - this.rate[0] * dt,
      ry = dy + this.rate[1] * dt * (this.opt.invert ? -1 : 1);
    if (rx || ry) this.spin(rx, ry);
    // 1 while the view is being turned, fading after: cameras follow tightly for that long.
    const on = Math.abs(rx) + Math.abs(ry) > 1e-5;
    this.lookK = on ? Math.min(1, this.lookK + dt * 8) : Math.max(0, this.lookK - dt * 1.4);
    if (this.zoomTo != null) {
      this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 12));
      if (Math.abs(this.zoomTo - this.zoom) < 0.002) this.zoomTo = null;
    }
    this.lockTick();
  },
  lookReset() {
    this.orbit.x = this.orbit.y = this.turn[0] = this.turn[1] = this.rate[0] = this.rate[1] = 0;
  },
  // Swing round behind yourself and look where you are facing. Again to go back.
  lookAhead() {
    const a = this.act;
    if (!this.free || !a.me) return;
    const x = wrap(a.me.root.rotation.y + Math.PI - (a.base0?.() || 0)),
      back = Math.abs(wrap(x - this.orbit.x)) < 0.12;
    // The eased turn carries it round instead of cutting.
    this.turn[0] = wrap((back ? 0 : x) - this.orbit.x);
    this.turn[1] = -this.orbit.y;
  },
  // A tap on the scene: use what is there, or walk to it.
  tap(x, y) {
    const H = this.ui.modal || this.intro || this.photo ? null : this.act?.hands;
    if (H?.down(x, y, 'touch')) H.up();
  },
  gestures() {
    const c = this.stage.r.domElement,
      P = new Map();
    let pd = 0,
      hid = null,
      eye = null;
    const kind = e => (e.pointerType === 'mouse' ? 'mouse' : 'touch');
    // While a job uses its hands, presses go there first and only then to the camera.
    const hands = () => (this.ui.modal || this.intro || this.photo ? null : this.act?.hands);
    const grab = id => {
      try {
        c.setPointerCapture(id);
      } catch {}
    };
    // A drag turns the view; a press that never moved goes to the job.
    const lift = e => {
      if (e.pointerId === eye?.id) {
        if (e.type === 'pointerup' && eye.far < 9 && performance.now() - eye.t < 350) this.tap(eye.x, eye.y);
        eye = null;
        c.classList.remove('turning');
      }
      if (e.pointerId !== hid) return;
      hid = null;
      this.act?.hands?.up();
    };
    c.addEventListener('pointerdown', e => {
      this.audio.start();
      if (document.pointerLockElement === c) return;
      if (this.wantLock && this.canLock && e.pointerType === 'mouse') return this.lock();
      const mouse = e.pointerType === 'mouse',
        look = !this.ui.modal && !this.intro && (mouse ? !e.button && !!hands()?.walk : this.ui.eye),
        turn = look || e.button > 0;
      if (look && !eye) eye = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 };
      if (hid == null && !turn && hands()?.down(e.clientX, e.clientY, kind(e))) {
        hid = e.pointerId;
        return grab(hid);
      }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      grab(e.pointerId);
      if (P.size === 2) {
        const [a, b] = [...P.values()];
        pd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointermove', e => {
      if (document.pointerLockElement === c) return;
      if (e.pointerId === hid || (hid == null && !P.size && e.pointerType === 'mouse')) {
        const L = e.getCoalescedEvents?.() || [];
        for (const q of L.length ? L : [e]) hands()?.move(q.clientX, q.clientY, kind(e));
        if (e.pointerId === hid) return;
      }
      const q = P.get(e.pointerId);
      if (!q) return;
      const dx = e.clientX - q[0],
        dy = e.clientY - q[1];
      q[0] = e.clientX;
      q[1] = e.clientY;
      if (e.pointerId === eye?.id) {
        eye.far = Math.max(eye.far, Math.hypot(e.clientX - eye.x, e.clientY - eye.y));
        // Not a turn yet: a click with a little shake in it should not move the view.
        if (e.pointerType === 'mouse' && eye.far < 4) return;
        c.classList.add('turning');
      }
      if (P.size === 1) {
        // Half a phone screen is enough to look right behind you.
        const v = this.opt.look * (e.pointerId === eye?.id && e.pointerType !== 'mouse' ? 1.6 : 1);
        this.addTurn(-dx * (this.free ? 0.006 : 0.004) * v, dy * 0.003 * v);
      } else if (P.size === 2) {
        const [a, b] = [...P.values()],
          d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pd) this.zoom = clamp((this.zoom * pd) / d, ...this.zoomRange);
        this.zoomTo = null;
        pd = d;
      }
    });
    for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, e => (lift(e), P.delete(e.pointerId)));
    addEventListener(
      'wheel',
      e => {
        if (this.ui.modal && this.mode !== 'home' && !this.photo) return;
        // Lines and pages (Firefox, some mice) count for more than pixels.
        const d = e.deltaY * [1, 30, 300][e.deltaMode || 0];
        this.zoomTo = clamp((this.zoomTo ?? this.zoom) * Math.exp(clamp(d, -240, 240) * 0.0011), ...this.zoomRange);
      },
      { passive: true },
    );
  },
  // ---- mouse look
  mouseLock() {
    const c = this.stage.r.domElement,
      on = () => document.pointerLockElement === c;
    this.wantLock = false;
    c.addEventListener('mousemove', e => {
      if (!on()) return;
      // Browsers now and then report one huge jump; drop it.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.addTurn(-e.movementX * 0.0028 * this.opt.look, e.movementY * 0.0014 * this.opt.look);
    });
    const slot = b => ['shoot', 'ahead', 'pass'][b];
    addEventListener('mousedown', e => {
      if (!on() || this.locking || !slot(e.button)) return;
      e.preventDefault();
      this.input.press(slot(e.button));
      (this.clicks ??= new Set()).add(slot(e.button));
    });
    addEventListener('mouseup', e => {
      const s = slot(e.button);
      this.locking = false;
      if (this.clicks?.delete(s)) this.input.release(s);
    });
    document.addEventListener('pointerlockchange', () => {
      this.ui.root.classList.toggle('locked', on());
      if (on()) return;
      this.clicks?.forEach(s => this.input.release(s));
      this.clicks?.clear();
      // Esc never reaches the page while the mouse is locked, so it means what it always means here.
      if (!this.freed && this.canLock) this.down('pause');
      this.freed = false;
    });
  },
  // byKey: no mouse button is down, so the next click already counts.
  lock(byKey) {
    const c = this.stage.r.domElement;
    if (!c.requestPointerLock || document.pointerLockElement === c) return;
    this.locking = !byKey;
    try {
      const p = c.requestPointerLock();
      p?.catch?.(() => (this.locking = false));
    } catch {
      this.locking = false;
    }
  },
  unlock() {
    if (document.pointerLockElement !== this.stage.r.domElement) return;
    this.freed = true;
    document.exitPointerLock();
  },
  toggleLock() {
    if (this.input.dev === 'touch') return;
    this.wantLock = !this.wantLock;
    if (!this.wantLock) {
      this.unlock();
      return this.ui.toast('Mouse look off: drag to look');
    }
    this.ui.toast(`Mouse look on: click for the main action, ${this.input.hint('mouse') || 'B'} to turn it off`, 'good');
    if (this.canLock) this.lock(true);
  },
  lockTick() {
    const on = document.pointerLockElement === this.stage.r.domElement;
    if (on && (!this.canLock || this.input.dev === 'pad')) this.unlock();
    // Say it once, the first time somebody walks about with a mouse.
    if (this.canLock && this.input.dev === 'kb' && !this.hinted) {
      this.hinted = 1;
      if (load(HINT, 0)) return;
      save(HINT, 1);
      this.ui.toast(`Drag with the mouse to look around, or press ${this.input.hint('mouse')} for mouse look`);
    }
  },
};
