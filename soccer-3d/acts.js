// Timing shared by the simulation and the animation: [duration, contact time, blend in, blend out]
export const ACTS = {
  pass: [.46, .13, .05, .18], shot: [.78, .2, .07, .25], finesse: [.8, .21, .07, .25], lob: [.66, .18, .06, .22], volley: [.85, .26, .09, .25], bike: [1.75, .46, .1, .3],
  head: [.72, .27, .1, .25], divehead: [1.5, .34, .1, .3], trap: [.34, .06, .06, .16], chest: [.55, .1, .08, .2], stepover: [.46, 0, .06, .14], roulette: [.62, 0, .07, .14], nutmeg: [.4, .08, .05, .16], dragback: [.42, .08, .05, .16],
  tackle: [.56, .15, .06, .2], slide: [1.35, .2, .09, .3], stumble: [.75, 0, .08, .25], fall: [2.0, 0, .1, .35], block: [.45, 0, .06, .16], jump: [.75, .3, .1, .2],
  throwin: [1.05, .6, .15, .25], dive: [1.65, .4, .06, .35], catch: [.7, .16, .08, .25], hold: [9, 0, .15, .2], gkthrow: [.95, .52, .12, .25], gkkick: [.95, .42, .12, .25],
  point: [2.2, 0, .2, .3], whistle: [1.2, 0, .15, .25], card: [2.4, 0, .2, .35], spot: [2.2, 0, .2, .3], advantage: [1.6, 0, .2, .3], flag: [2.6, 0, .2, .3], fulltime: [2.8, 0, .2, .3], timeup: [2, 0, .2, .3],
  arms: [4, 0, .25, .3], slideC: [3.6, 0, .1, .4], airplane: [4, 0, .2, .3], flip: [1.3, 0, .06, .25], spin: [1.9, 0, .1, .3], dance: [4.2, 0, .2, .3], heart: [3.4, 0, .25, .3], sky: [3.4, 0, .25, .3], cheer: [3, 0, .2, .3], sad: [4, 0, .4, .5], shake: [2, 0, .2, .3], idle2: [3, 0, .4, .4],
};
export const ACT_NAMES = ['', ...Object.keys(ACTS)];
export const ACT_ID = Object.fromEntries(ACT_NAMES.map((n, i) => [n, i]));
/** Distance covered by one full stride cycle (two steps) at a given speed. */
export const strideLen = (v) => v < 2 ? .75 + v * .42 : 1.59 + (v - 2) * .42;
export const CELEBS = { arms: 'arms', slide: 'slideC', airplane: 'airplane', flip: 'flip', spin: 'spin', dance: 'dance', heart: 'heart', point: 'sky' };
