// What a player can do with the ball: the dribble moves, how a layup is laid in, and each player's
// own dunk. Only choices and timings here; sim.js moves the body and anim.js poses it.
export const MOVES = {
  // T: seconds. flip: the ball changes hands. k: how well it shakes a defender.
  cross: { T: 0.42, flip: 1, k: 1, name: 'crossover' },
  legs: { T: 0.46, flip: 1, k: 0.85, name: 'between the legs' },
  behind: { T: 0.48, flip: 1, k: 0.95, name: 'behind the back' },
  spin: { T: 0.58, flip: 1, k: 1.1, name: 'spin move' },
  step: { T: 0.46, k: 0.9, name: 'stepback' },
  hesi: { T: 0.5, k: 0.9, name: 'hesitation' },
};
// The stick picks the move: away from the basket steps back, to the side crosses over (behind the
// back at speed), toward the basket hesitates, or spins off somebody in the way. Nothing held: in place.
export function pickMove({ fwd, lat, m, sp, near, rnd }) {
  if (m < 0.25) return rnd < 0.5 ? 'legs' : 'cross';
  if (fwd < -0.55) return 'step';
  if (Math.abs(lat) > 0.6) return sp > 3.4 ? 'behind' : 'cross';
  return near < 1.7 && sp > 2 ? 'spin' : sp > 2 ? 'hesi' : 'cross';
}
const SIGNATURE = ['windmill', 'tomahawk', '360', 'reverse', 'cradle', 'legs'];
// Everybody has one dunk that is theirs. It takes an open lane.
export const signature = (p, r) => {
  let h = p.number * 7;
  for (const c of p.name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const L = r.vertical > 84 ? SIGNATURE : SIGNATURE.slice(0, 5);
  return L[h % L.length];
};
// How far the body turns on the way up.
export const TURN = { 360: Math.PI * 2, reverse: Math.PI };
export const DUNKS = {
  windmill: 'the windmill',
  tomahawk: 'the tomahawk',
  360: 'the three-sixty',
  reverse: 'the reverse',
  cradle: 'the cradle',
  legs: 'between the legs',
};
