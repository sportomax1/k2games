// The game on television. Jobs away from the court keep the match running and
// show it on the sets in the room and in a corner picture. Mixed into App.
import * as T from 'three';
import { h } from './ui.js';
import { shell } from './eats.js';
import { M, rbox, add } from './venues.js';

export const tvMixin = {
  // A set for a room: screen plus case, showing the live feed.
  tvSet(w = 1.6) {
    const g = new T.Group(),
      hh = (w * 9) / 16;
    add(g, rbox(w + 0.08, hh + 0.08, 0.07, 0.02), M(0x0b0d10, 0.35, 0.4));
    const s = add(g, new T.PlaneGeometry(w, hh), new T.MeshBasicMaterial({ map: this.tvFeed().texture }), 0, 0, 0.04);
    s.castShadow = false;
    s.userData.tv = 1;
    return g;
  },
  tvFeed() {
    if (this.tvRt) return this.tvRt;
    const [w, hh] = { high: [768, 432], med: [512, 288], low: [384, 216] }[this.q] || [512, 288];
    this.tvCam = new T.PerspectiveCamera(34, 16 / 9, 0.1, 160);
    this.tvCam.layers.enable(0);
    return (this.tvRt = new T.WebGLRenderTarget(w, hh, { type: T.HalfFloatType, samples: this.q === 'low' ? 0 : 2 }));
  },
  tvOn() {
    const st = this.stage,
      rt = this.tvFeed(),
      sh = st.sun.shadow;
    this.tvMode ??= 1;
    st.feeds = [
      {
        camera: this.tvCam,
        target: rt,
        every: this.q === 'high' ? 2 : this.q === 'med' ? 3 : 4,
        phase: 0,
        before: () => {
          // At a stand on the concourse the whole building sits off its usual spot: so does the lens.
          this.tvCam.userData.at = [this.tvCam.position.clone(), this.tvCam.quaternion.clone()];
          if (this.venue.site) this.tvCam.applyMatrix4(this.match.group.matrixWorld);
          this.match.group.visible = true;
          this.venue.group.visible = false;
          st.venue(false);
          sh.intensity = 0;
          if (this.venue.site) shell(this.match, true);
          this.cine.tvBack(this.tvCam, true);
        },
        after: () => {
          this.cine.tvBack(null, false);
          const [p, q] = this.tvCam.userData.at;
          this.tvCam.position.copy(p);
          this.tvCam.quaternion.copy(q);
          const at = !!this.venue.site;
          this.match.group.visible = at;
          if (at) shell(this.match, false);
          this.venue.group.visible = true;
          st.venue(!at);
          sh.intensity = 1;
        },
      },
    ];
    this.pip ??= h(
      'button.pip',
      { type: 'button', tabindex: '-1', 'aria-label': 'Resize the game picture', onclick: () => this.tvCycle() },
      h('b', {}, 'LIVE'),
      (this.pipT = h('span')),
    );
    this.ui.root.append(this.pip);
    this.match.cutTo = 1;
    // Between halves the sets show shootaround instead of a frozen floor.
    if (!this.day.live && this.phase !== 'post') this.poseWarmup();
  },
  tvOff() {
    if (!this.pip?.isConnected) return;
    this.pip.remove();
    this.stage.feeds = [];
    this.stage.tiles = [];
  },
  tvCycle() {
    this.tvMode = (this.tvMode + 1) % 3;
    this.audio.click();
    this.ui.toast(['Game picture off', 'Game in the corner', 'Big picture'][this.tvMode]);
  },
  tvTick(dt, frozen) {
    const m = this.match;
    m.update(dt, this.sim, { frozen });
    m.camera(this.tvCam, dt, this.sim, { mode: 'Tv' });
    this.cine.camera(dt);
    this.cine.tv(this.tvCam);
    const e = this.pip;
    if (!e?.isConnected) return;
    const mode = this.act?.noTv ? 0 : this.tvMode;
    e.className = 'pip m' + mode + (this.day.live ? '' : ' rec');
    e.firstChild.textContent = this.day.live
      ? 'LIVE'
      : this.phase === 'setup'
        ? 'DOORS CLOSED'
        : this.phase === 'pre'
          ? 'WARM-UPS'
          : this.phase === 'half'
            ? 'HALFTIME'
            : 'POST-GAME';
    const r = e.getBoundingClientRect();
    this.stage.tiles = mode && !this.ui.modal ? [{ tex: this.tvRt.texture, x: r.x + 3, y: r.y + 3, w: r.width - 6, h: r.height - 6 }] : [];
  },
  // A lens the player is holding: same corner picture, fed by its own camera.
  finder() {
    this.tvFeed();
    this.finderCam ??= new T.PerspectiveCamera(34, 16 / 9, 0.1, 150);
    this.finderCam.layers.enable(0);
    this.stage.feeds = [{ camera: this.finderCam, target: this.tvRt, every: this.q === 'high' ? 1 : 2, phase: 0 }];
    this.lens = h('div.pip.lens', {}, h('b', {}, ''), h('i'));
    this.ui.root.append(this.lens);
  },
  finderNote(t, ok, rec) {
    const e = this.lens;
    if (!e) return;
    e.firstChild.textContent = t;
    e.className = 'pip lens' + (ok ? ' ok' : '') + (rec && ok ? ' on' : '');
    const r = e.getBoundingClientRect();
    this.stage.tiles = this.ui.modal || !r.width ? [] : [{ tex: this.tvRt.texture, x: r.x + 3, y: r.y + 3, w: r.width - 6, h: r.height - 6 }];
  },
  finderOff() {
    this.lens?.remove();
    this.lens = null;
    this.stage.feeds = [];
    this.stage.tiles = [];
  },
};
