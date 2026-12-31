// On-screen display during play: score bug, shift card, player plates, name
// tags, shot meters, lower thirds, and the camera and replay buttons.
import * as T from 'three';
import { h, css } from './ui.js';
import { roles, abbr, hoops } from './data.js';
import { CAMS } from './match.js';
import { clamp } from './anim.js';
import { TIED } from './store.js';
import { HEAT } from './ballfx.js';

const V = new T.Vector3();
const ICON = {
  walk: 'M13 4m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 21l3-6l3 3v4M11 15l1-6l-4 2l-1 4M12 9l3 3l4 1',
  say: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5',
  pause: 'M8 5v14M16 5v14',
  cam: 'M3 7h11v10H3zM14 11l7-4v10l-7-4',
  replay: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
  on: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  off: 'M4 9h4l5-4v14l-5-4H4zM16.5 9.5l5 5M21.5 9.5l-5 5',
  skip: 'M5 5l8 7-8 7zM17 5v14',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10c-4-2-7-5-7-10V6zM9 12l2 2l4-4',
  auto: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4.5 10.5L10 12M19.5 10.5L14 12M12 14v6',
  fast: 'M4 6l7 6l-7 6zM12 6l7 6l-7 6z',
  tactics: 'M5 5l5 5M10 5l-5 5M17 17m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M9 18c4 0 2-8 8-8',
};
const svg = d => h('i', { html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` });

export const hudMixin = {
  buildHud() {
    const u = this.ui,
      B = (d, l, f, c = '') => h('button' + c, { type: 'button', title: l, 'aria-label': l, tabindex: '-1', onclick: f }, svg(d));
    // Sound has its own button that stays put through menus, the home screen and play.
    this.bMute = h('button.mute', { type: 'button', tabindex: '-1', onclick: () => this.toggleMute() });
    this.muteIcon();
    this.fader = h('div.fade');
    this.bug = h('div.bug');
    this.chip = h('div.chip');
    this.plate = h('div.plate');
    this.names = h('div.names');
    this.meters = [0, 1].map(n => {
      const zone = h('u');
      const fill = h('i');
      return { node: h('div.meter' + (n ? '.p2' : ''), { style: 'display:none' }, zone, fill), zone, fill, pos: new T.Vector3(), on: false };
    });
    this.plate2 = h('div.plate.p2');
    this.tools = h(
      'div.tools',
      {},
      (this.bSay = B(ICON.say, 'Say something', () => this.openSay())),
      (this.bWalk = B(ICON.walk, 'Walk around the building', () => this.roveKey())),
      (this.bTac = B(ICON.tactics, 'Tactics and substitutions', () => this.tactics())),
      (this.bRep = B(ICON.replay, 'Instant replay', () => this.replay(), '.opt')),
      (this.bCam = B(ICON.cam, 'Change camera', () => this.cycleCam())),
      (this.bSkip = B(ICON.skip, 'Skip ahead', () => this.skipAhead())),
      B(ICON.pause, 'Pause', () => this.pauseMenu()),
    );
    u.root.prepend(this.fader, this.names);
    u.root.insertBefore(this.bug, u.touch);
    u.root.insertBefore(this.chip, u.touch);
    u.root.insertBefore(this.plate, u.touch);
    u.root.insertBefore(this.plate2, u.touch);
    u.root.append(...this.meters.map(e => e.node));
    u.root.insertBefore(this.tools, u.toasts);
    u.root.insertBefore(this.autoHud(B, ICON), u.toasts);
    u.root.append(u.toasts, u.layer, this.bMute);
    this.tagE = [...Array(10)].map(() => {
      const e = h('span', { style: 'display:none' });
      this.names.append(e);
      return e;
    });
  },
  muteIcon() {
    const on = this.opt.sound && this.opt.vol > 0,
      l = on ? 'Mute sound' : 'Turn sound on';
    this.bMute.replaceChildren(svg(on ? ICON.on : ICON.off));
    this.bMute.title = l + ' (M)';
    this.bMute.ariaLabel = l;
    this.bMute.classList.toggle('off', !on);
  },
  // The score in one line, for a linked phone.
  scoreLine() {
    const S = this.sim.S,
      m = this.match,
      a = m.homeT,
      c = Math.max(0, Math.ceil(S.clock));
    return `${abbr(m.clubs[a])} ${S.score[a]}  ·  ${abbr(m.clubs[1 - a])} ${S.score[1 - a]}  ·  ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`;
  },
  // Shot meter for controller n. It follows the shooter, or stays put if asked to.
  meter(p, c, ideal = 0.78, w = 0.08, n = 0, look = 1) {
    const e = this.meters[n];
    if (!p) {
      if (e.on) e.node.style.display = 'none';
      e.on = false;
      return;
    }
    e.on = true;
    e.pos.copy(p);
    const top = 1.12;
    e.node.style.display = '';
    e.fill.style.height = clamp(c / top) * 100 + '%';
    // Green zone for a good look, amber for a hard one, red for a prayer.
    e.zone.className = look > 0.55 ? '' : look > 0.36 ? 'mid' : 'bad';
    e.fill.className = Math.abs(c - ideal) < w ? 'ok' : '';
    e.zone.style.bottom = ((ideal - w) / top) * 100 + '%';
    e.zone.style.height = ((2 * w) / top) * 100 + '%';
  },
  third(num, name, sub, color, ms = 2300) {
    this.th?.remove();
    const e = (this.th = h(
      'div.third',
      { style: `--c:${css(color)}` },
      h('b', {}, String(num)),
      h('div', {}, h('strong', {}, name), h('span', {}, sub)),
    ));
    this.ui.root.insertBefore(e, this.ui.touch);
    setTimeout(() => e.remove(), ms);
  },
  hud() {
    const S = this.sim.S,
      m = this.match,
      s = this.shift,
      H = m.homeT,
      home = this.mode === 'home',
      key = [
        m.posted || S.score,
        m.clk,
        m.shotOver ?? Math.ceil(S.shot),
        S.poss,
        S.tf,
        S.to,
        S.q,
        S.phase === 'idle',
        this.mode,
        this.day.event?.type,
        this.day.live,
        S.mom > 0.4,
        Math.round(this.vibe.e * 25),
        S.mom < -0.4,
      ].join();
    if (key !== this.hk) {
      this.hk = key;
      const T1 = t => {
          const b = S.tf[1 - t] >= 5;
          return h(
            'div.t' + (S.poss === t && S.phase !== 'idle' ? '.poss' : ''),
            { style: `--c:${css(m.kits[t].court)}` },
            h('span', {}, abbr(m.clubs[t])),
            this.sim.pick
              ? ''
              : h('small', { title: 'Timeouts left, team fouls' }, h('i', {}, '●'.repeat(S.to[t])), h('span', {}, b ? 'BONUS' : `Fouls ${S.tf[t]}`)),
            h('b', {}, String((m.posted || S.score)[t])),
          );
        },
        sh = this.sim.o.shotClock && ['live', 'inbound'].includes(S.phase) ? (m.shotOver ?? Math.ceil(Math.max(0, S.shot))) : '';
      const A = T1(H),
        Z = T1(1 - H);
      Z.append(Z.children[1]);
      this.bug.replaceChildren(
        A,
        h(
          'div.c',
          {},
          h('b', {}, S.phase === 'final' ? 'FINAL' : S.phase === 'idle' ? 'TONIGHT' : m.clk),
          this.day.live ? h('u.mood', { title: this.vibe.mood }, h('i', { style: `width:${Math.round(this.vibe.e * 100)}%` })) : null,
          h('span', {}, S.phase === 'idle' ? 'Tip-off soon' : S.phase === 'break' && S.half ? 'Halftime' : m.per(this.sim)),
        ),
        ...(sh !== '' ? [h('div.s' + (sh <= 5 ? '.low' : ''), {}, String(sh))] : []),
        Z,
      );
      this.bug.style.display = this.mode === 'practice' || (this.day.event && !this.day.live) ? 'none' : '';
    }
    this.chip.style.display = s && !this.intro ? '' : 'none';
    if (s) {
      const q = this.act,
        st = q.status?.() || '',
        left = this.left(),
        k = q.title + st + (left == null ? '' : Math.ceil(left));
      if (k !== this.ck) {
        this.ck = k;
        this.chip.replaceChildren(
          h('b', {}, q.title),
          h('span', {}, [st, left != null ? `${Math.ceil(left)}s left` : ''].filter(Boolean).join('  ·  ') || roles[s.role]?.name || ''),
          ...(left != null ? [h('u', {}, h('i', { style: `width:${clamp(left / s.dur) * 100}%` }))] : []),
        );
      }
    }
    this.autoHudTick();
    const live = !this.venue && this.day.live;
    this.bSkip.style.display = s && !this.day.live && (this.mode === 'practice' || (this.mode === 'day' && s.role !== 'press')) ? '' : 'none';
    this.bWalk.style.display = s && (this.roving || s.internOf || this.canRove()) ? '' : 'none';
    this.bWalk.classList.toggle('on', !!this.roving);
    this.bCam.style.display = live && ['player', 'team', 'watch'].includes(s?.role) ? '' : 'none';
    this.bRep.style.display = live && !this.room && ['player', 'team', 'watch', 'fan'].includes(s?.role) ? '' : 'none';
    this.bTac.style.display = live && !(this.room && s?.role === 'player') && ['player', 'team', 'coach'].includes(s?.role) ? '' : 'none';
    const playing = hoops(s?.role) && live && !this.intro && !this.roving;
    const two = playing && this.sim.p2;
    this.playerPlate(this.plate, playing ? S.active : -1);
    this.playerPlate(this.plate2, two ? S.active2 : -1);
    const tg = this.opt.tags,
      W = innerWidth,
      HH = innerHeight,
      cam = this.stage.camera;
    for (let i = 0; i < 10; i++) {
      const e = this.tagE[i],
        p = S.pl[i],
        show =
          !home &&
          live &&
          !m.rep &&
          !this.intro &&
          this.day.live &&
          tg !== 'off' &&
          !this.roving &&
          ![
            'gm',
            'operations',
            'security',
            'tickets',
            'usher',
            'vendor',
            'custodian',
            'scout',
            'bartender',
            'logistics',
            'intern',
            'maintenance',
            'marketing',
            'couch',
            'clock',
            'assistant',
            'hype',
            'photographer',
          ].includes(s?.role) &&
          (tg === 'all' || i === S.ball.owner || (hoops(s?.role) && i === S.active) || (two && i === S.active2));
      if (!show) {
        if (e.style.display !== 'none') e.style.display = 'none';
        continue;
      }
      V.set(p.x, p.y + (m.on[i]?.h.height || 2) + 0.16, p.z).project(cam);
      if (V.z > 1 || Math.abs(V.x) > 1) {
        e.style.display = 'none';
        continue;
      }
      const n = (HEAT[this.sim.heat(p)]?.icon || '') + this.sim.info(p).name.split(' ').pop();
      if (e.textContent !== n) e.textContent = n;
      e.className = hoops(s?.role) && i === S.active ? 'me' : two && i === S.active2 ? 'me two' : '';
      e.style.display = '';
      e.style.transform = `translate(-50%,-100%) translate(${(V.x * 0.5 + 0.5) * W}px,${(0.5 - V.y * 0.5) * HH}px)`;
    }
    for (const [n, e] of this.meters.entries()) {
      if (!e.on) continue;
      let x = n ? W - 70 : W / 2 + 90;
      let y = HH * 0.62;
      if (this.opt.meterPos === 'player') {
        V.copy(e.pos).project(cam);
        x = clamp((V.x * 0.5 + 0.5) * W + 40, 20, W - 30);
        y = clamp((0.5 - V.y * 0.5) * HH - 48, 80, HH - 120);
      }
      e.node.style.transform = `translate(${x}px,${y}px)`;
    }
  },
  // Name, line and stamina of a controlled player; hidden when i is negative.
  playerPlate(e, i) {
    e.style.display = i < 0 ? 'none' : '';
    if (i < 0) return;
    const p = this.sim.S.pl[i];
    const r = this.sim.rec(p);
    const who = this.sim.info(p);
    e.style.setProperty('--team', css(this.match.kits[p.t].court));
    const key = [i, r.i, r.st.pts, r.st.reb, r.st.ast, Math.round(r.energy * 40), r.fouls, r.run].join();
    if (e.key === key) return;
    e.key = key;
    const H = HEAT[this.sim.heat(p)];
    e.replaceChildren(
      h('b', {}, String(who.number)),
      h(
        'div',
        {},
        h('strong', {}, who.name, H ? h('em.' + H.cls, {}, `${H.icon} ${H.name}`) : null),
        h('span', {}, `${who.pos}  ·  ${r.st.pts} pts  ${r.st.reb} reb  ${r.st.ast} ast${r.fouls ? `  ${r.fouls} pf` : ''}`),
        h('u', {}, h('i' + (r.energy < 0.45 ? '.low' : ''), { style: `width:${r.energy * 100}%` })),
      ),
    );
  },
  left() {
    const s = this.shift;
    // An intern's stint in one area is short, and never outlasts the shift itself.
    if (s?.internOf) return Math.max(0, Math.min(s.role === 'maintenance' ? 70 : 40, s.internOf.dur - s.internOf.t) - s.t);
    if (!s || !s.dur || (s.live && TIED.includes(s.role)) || s.role === 'watch') return null;
    return Math.max(0, s.dur - s.t);
  },
  cycleCam() {
    if (!['player', 'team', 'watch'].includes(this.shift?.role)) return;
    if (this.day.two) return this.ui.toast('Two players share the broadcast camera');
    const m = this.match;
    this.lookReset();
    this.set('cam', CAMS[(CAMS.indexOf(m.camMode) + 1) % CAMS.length]);
    this.ui.toast(`${m.camMode} camera`);
  },
  replay() {
    if (!this.match.replay(5.5)) this.ui.toast('Nothing to replay yet');
  },
};
