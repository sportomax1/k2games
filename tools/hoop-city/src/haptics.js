// What the game feels like in the hand. Each feel is a list of pulses, [strength 0..1, ms, pause
// after], played by whatever is in use: controller motors, phone vibration, or the light tap of
// an iPhone switch. A phone linked as a controller gets the same pulses (link.js).
export const FEEL = {
  tick: [[0.15, 10]],
  tap: [[0.3, 18]],
  grab: [[0.25, 14]],
  drop: [[0.45, 26]],
  step: [[0.12, 8]],
  good: [
    [0.35, 24, 50],
    [0.5, 34],
  ],
  bad: [[0.75, 150]],
  nope: [
    [0.45, 40, 45],
    [0.45, 40],
  ],
  perfect: [
    [0.35, 18, 28],
    [0.55, 26, 28],
    [0.85, 46],
  ],
  catch: [[0.3, 22]],
  bump: [[0.5, 45]],
  rim: [
    [0.45, 30, 35],
    [0.2, 20],
  ],
  swish: [
    [0.2, 26, 20],
    [0.4, 40],
  ],
  three: [
    [0.4, 40, 40],
    [0.6, 50, 40],
    [0.8, 80],
  ],
  dunk: [
    [1, 190, 40],
    [0.5, 120],
  ],
  block: [[0.95, 130]],
  steal: [
    [0.6, 40, 35],
    [0.8, 70],
  ],
  whistle: [
    [0.35, 50, 50],
    [0.35, 50],
  ],
  horn: [[0.6, 420]],
  warm: [
    [0.3, 40, 90],
    [0.5, 60],
  ],
  fire: [
    [0.4, 50, 60],
    [0.65, 70, 60],
    [1, 160],
  ],
  beat: [
    [0.35, 28, 110],
    [0.25, 24],
  ],
  door: [[0.3, 30]],
  hello: [
    [0.3, 30, 60],
    [0.6, 60],
  ],
};
// Pulse lengths for a phone. Phones have one strength, so a softer pulse is a shorter one.
export const pattern = (L, k = 1) => L.flatMap(([a, ms, gap = 0]) => [Math.max(6, Math.round(ms * (0.45 + a * 0.55) * k)), gap]).slice(0, -1);

// iPhones have no vibration for web pages, but flipping a native switch gives a light tap. The
// system only allows it around a touch, so there it covers presses and not every game moment.
let sw;
const flip = () => {
  if (!sw) {
    sw = document.createElement('label');
    sw.ariaHidden = 'true';
    sw.style.display = 'none';
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.setAttribute('switch', '');
    i.tabIndex = -1;
    sw.append(i);
    sw.addEventListener('click', e => e.stopPropagation());
    document.head.append(sw);
  }
  sw.click();
};
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canBuzz = !!navigator.vibrate || ios;
export function buzz(L, k = 1) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern(L, k));
    else if (ios) flip();
  } catch {}
}
// Controllers take one effect at a time, so a pattern is played pulse by pulse.
export function rumblePad(g, L, k = 1) {
  const v = g?.vibrationActuator;
  if (!v?.playEffect) return;
  let t = 0;
  for (const [a, ms, gap = 0] of L) {
    const go = () => {
      try {
        v.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, a * k), weakMagnitude: Math.min(1, a * 0.7 * k) })?.catch?.(
          () => {},
        );
      } catch {}
    };
    t ? setTimeout(go, t) : go();
    t += ms + gap;
  }
}
