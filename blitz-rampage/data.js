// League, rosters, formations and playbooks. No DOM or rendering in here.
const rawTeams=[
['Arizona','Sidewinders','AZ','#98483e','#d7b280',78],['Atlanta','Firebirds','ATL','#9e3b3c','#e0bdb1',81],['Baltimore','Nightwings','BAL','#5e447e','#c9b47e',89],['Buffalo','Stampede','BUF','#375c9d','#bc5350',91],['Carolina','Prowlers','CAR','#3587a7','#222f38',76],['Chicago','Ironclads','CHI','#344562','#bd713e',80],['Denver','Mustangs','DEN','#be6332','#263e57',87],['Cincinnati','Wildcats','CIN','#bc6d3b','#363b3d',86],['Cleveland','Foundry','CLE','#986040','#db753c',77],['Dallas','Wranglers','DAL','#64778e','#c8cdd5',85],['Detroit','Steel Lions','DET','#427caa','#c4c9ce',91],['Green Bay','Timberwolves','GB','#3e6750','#d8b55b',86],['Houston','Outlaws','HOU','#23394e','#b33e49',84],['Indianapolis','Thoroughbreds','IND','#416a9d','#cbe0ef',79],['Jacksonville','Blackfin','JAX','#367f7e','#b8a05b',76],['Kansas City','Kings','KC','#ad4241','#d9ad63',94],['Las Vegas','Silverhawks','LV','#3d454e','#b8c0c4',79],['Los Angeles','Goldrush','LAG','#3c65a3','#e2bf60',88],['Los Angeles','Surge','LAS','#508aa7','#dfba62',85],['Miami','Reef Sharks','MIA','#358987','#d68a54',84],['Minnesota','Northmen','MIN','#665189','#dbc272',87],['New England','Sentinels','NE','#344e6b','#b96861',76],['New Orleans','Brass','NO','#a38b57','#333a3d',78],['New York','Metros','NYM','#3c609c','#bd554f',77],['New York','Aviators','NYA','#386650','#c5d0c7',82],['Philadelphia','Talons','PHI','#37655f','#bfc7c1',93],['Pittsburgh','Hammers','PIT','#494846','#d5b15c',85],['Seattle','Storm','SEA','#32556b','#87a49a',86],['San Francisco','Prospectors','SF','#b04e48','#c9aa72',90],['Tampa Bay','Corsairs','TB','#a74c42','#a4a199',84],['Tennessee','Ridgebacks','TEN','#416783','#b7d3de',76],['Washington','Redtails','WAS','#81413e','#d9b16b',82]];
const first=['Miles','Jordan','Darius','Cole','Adrian','Marcus','Isaiah','Jalen','Cameron','Eli','Troy','Nolan','Rafael','Dante','Theo','Caleb','Malik','Owen','Devin','Kieran','Kade','Andre','Tanner','Ashton','Micah','Wes','Tobias','Cyrus','Roman','Zane','Emmett','Silas'];
const last=['Hayes','Brooks','Carter','Reed','Bennett','Mercer','Ward','Foster','Banks','Cross','Wilder','Ellis','Bishop','Hart','Sutton','Knox','Wells','Hale','Rivers','Price','Parker','Hunt','Rowe','Stone','Fields','Reynolds','Griffin','Coleman','Dawson','Vance','Maddox','Grant'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const HALF_W = 26.667;

// 22 starters: offence 0-10, defence 11-21. 7-a-side uses a subset of the same roster.
export const SLOTS = ['QB', 'R', 'X', 'Z', 'Y', 'T', 'C', 'LG', 'RG', 'LT', 'RT', 'LE', 'RE', 'DT', 'NT', 'ML', 'WL', 'SL', 'LC', 'RC', 'FS', 'SS'];
const ROLE = { QB: 'QB', R: 'RB', X: 'WR', Z: 'WR', Y: 'WR', T: 'TE', C: 'OL', LG: 'OL', RG: 'OL', LT: 'OL', RT: 'OL', LE: 'DL', RE: 'DL', DT: 'DL', NT: 'DL', ML: 'LB', WL: 'LB', SL: 'LB', LC: 'CB', RC: 'CB', FS: 'S', SS: 'S' };
const NUMS = [12, 24, 81, 17, 88, 85, 61, 67, 64, 72, 78, 91, 95, 98, 93, 52, 56, 54, 22, 31, 33, 29];
export const LINEUP = {
  7: { off: ['QB', 'R', 'X', 'Z', 'Y', 'LG', 'RG'], def: ['LE', 'RE', 'ML', 'WL', 'LC', 'RC', 'FS'] },
  11: { off: ['QB', 'R', 'X', 'Z', 'Y', 'T', 'C', 'LG', 'RG', 'LT', 'RT'], def: ['LE', 'RE', 'DT', 'NT', 'ML', 'WL', 'SL', 'LC', 'RC', 'FS', 'SS'] },
};
function roster(t, i) {
  return SLOTS.map((slot, j) => {
    const role = ROLE[slot], base = t[5] + (i * 37 + j * 17 + 11) % 13 - 6;
    const v = n => clamp(base + n, 55, 99), is = (...r) => r.includes(role);
    return {
      id: j, slot, role, num: (NUMS[j] + (i * 7 + j * 3) % 5) % 100, name: first[(i * 3 + j * 7) % 32] + ' ' + last[(i * 9 + j * 3 + 5) % 32], ovr: v(0),
      speed: v(is('WR', 'CB') ? 9 : is('RB', 'S') ? 7 : is('OL', 'DL') ? -14 : is('LB', 'TE') ? -1 : -3),
      strength: v(is('OL', 'DL') ? 8 : is('LB', 'TE') ? 3 : -6), agility: v(is('RB', 'WR', 'CB') ? 7 : is('OL', 'DL') ? -12 : 0),
      throwing: v(is('QB') ? 8 : -18), catching: v(is('WR') ? 8 : is('TE', 'RB') ? 3 : is('CB', 'S') ? -4 : -18), carrying: v(is('RB') ? 8 : is('WR', 'TE') ? 0 : -6),
      blocking: v(is('OL') ? 8 : is('TE') ? 2 : -10), tackling: v(is('LB', 'S') ? 7 : is('DL') ? 5 : is('CB') ? 0 : -14), coverage: v(is('CB') ? 8 : is('S') ? 6 : is('LB') ? -2 : -16),
      kicking: v(2), skin: (i * 5 + j * 11) % 6,
    };
  });
}
export const teams = rawTeams.map((t, i) => ({ id: i, city: t[0], name: t[1], abbr: t[2], color: t[3], accent: t[4], ovr: t[5], roster: roster(t, i) }));

// Formation offsets from the ball: [x, z], z negative = backfield.
const LINE = { C: [0, -.75], LG: [-1.35, -.9], RG: [1.35, -.9], LT: [-2.75, -1.1], RT: [2.75, -1.1] };
const LINE7 = { LG: [-.85, -.8], RG: [.85, -.8] };
const FORMS = {
  gun: { QB: [0, -5], R: [2.3, -5.3], X: [-20, -.8], Z: [20, -1.6], Y: [-11, -1.6], T: [4.2, -1] },
  spread: { QB: [0, -5], R: [-2.3, -5.3], X: [-21, -.8], Z: [21, -.8], Y: [12.5, -1.6], T: [-11.5, -1.6] },
  trips: { QB: [0, -5], R: [-2.3, -5.3], X: [-20, -.8], Z: [21, -.8], Y: [15, -1.6], T: [9, -1.6] },
  empty: { QB: [0, -5], R: [-9, -1.6], X: [-20, -.8], Z: [21, -.8], Y: [14.5, -1.6], T: [8, -1.6] },
  iform: { QB: [0, -1.5], R: [0, -7.2], X: [-17, -.8], Z: [17, -1.6], Y: [-4.3, -1.7], T: [0, -4.4] },
  ace: { QB: [0, -1.5], R: [0, -6.4], X: [-18, -.8], Z: [18, -1.6], Y: [-10, -1.6], T: [4.2, -1] },
  bone: { QB: [0, -1.5], R: [-4.2, -3.6], X: [-17, -.8], Z: [17, -.8], Y: [4.2, -3.6], T: [0, -4.4] },
  heavy: { QB: [0, -1.5], R: [0, -6.4], X: [-5.6, -1.7], Z: [5.6, -1.7], Y: [-4.2, -1], T: [4.2, -1] },
};
export function formation(name, mode, flip) {
  const f = { ...FORMS[name], ...(mode === 7 ? LINE7 : LINE) }, o = {};
  for (const k in f) o[k] = [f[k][0] * (flip ? -1 : 1), f[k][1]];
  return o;
}

// Route points relative to the receiver; s points towards the middle of the field.
export function route(name, x) {
  const s = x < 0 ? 1 : -1;
  switch (name) {
    case 'slant': return [[0, 3.5], [s * 7, 9], [s * 22, 19]];
    case 'quick': return [[0, 2], [s * 9, 7], [s * 20, 13]];
    case 'out': return [[0, 9], [-s * 9, 10], [-s * 12, 10.5]];
    case 'dig': return [[0, 12], [s * 14, 13], [s * 30, 14]];
    case 'drag': return [[s * 3, 3.5], [s * 20, 5.5], [s * 36, 7]];
    case 'post': return [[0, 13], [s * 9, 30], [s * 13, 55]];
    case 'corner': return [[0, 12], [-s * 9, 23], [-s * 13, 33]];
    case 'curl': return [[0, 11.5], [s * 1.5, 9]];
    case 'hitch': return [[0, 6.5], [s * .8, 5]];
    case 'flat': return [[-s * 5, 2], [-s * 14, 4.5]];
    case 'swing': return [[-s * 6, -1.5], [-s * 13, 1.5], [-s * 14, 12]];
    case 'wheel': return [[-s * 8, 1], [-s * 13, 6], [-s * 14, 40]];
    case 'screen': return [[-s * 4, -1.2], [-s * 9, -1.4]];
    case 'seam': return [[0, 12], [s * 2, 26], [s * 2, 60]];
    case 'block': return [];
    default: return [[0, 14], [-s * .8, 34], [-s * .8, 70]];
  }
}
// type: run | option | pass. path = ball carrier waypoints (from the ball spot).
export const OFF = [
  { n: 'Inside Zone', tab: 'run', type: 'run', form: 'ace', path: [[1, -1.5], [1.6, 4]] },
  { n: 'Power', tab: 'run', type: 'run', form: 'iform', path: [[3, -2], [3.8, 4]], pull: 'LG' },
  { n: 'Counter', tab: 'run', type: 'run', form: 'ace', path: [[-1.3, -4.6], [2.6, -1.6], [4, 4]], pull: 'LG' },
  { n: 'Stretch', tab: 'run', type: 'run', form: 'gun', path: [[-7, -3.5], [-9.5, 3]] },
  { n: 'Toss Sweep', tab: 'run', type: 'run', toss: true, form: 'iform', path: [[9, -4], [13, 2]], pull: 'RG' },
  { n: 'QB Draw', tab: 'run', type: 'run', form: 'spread', qb: true, path: [[.2, -2], [.5, 4]], routes: { X: 'go', Z: 'go', Y: 'seam', T: 'seam' } },
  { n: 'Read Option', tab: 'option', type: 'option', form: 'gun', mesh: 'R', give: [[-3.4, -2.5], [-3.8, 4]], keep: [[5, -4], [9, 2]], tip: 'If the marked man chases the back, keep it. If he waits, give.' },
  { n: 'Speed Option', tab: 'option', type: 'option', form: 'gun', pitch: 'R', keep: [[6, -3.6], [9, 0], [10, 5]], tip: 'Run at the marked man, then pitch.' },
  { n: 'Triple Option', tab: 'option', type: 'option', form: 'bone', mesh: 'T', mesh7: 'Y', pitch: 'R', give: [[.9, -1.4], [1.2, 5]], keep: [[4.5, -2.6], [8, 0], [9, 5]], tip: 'Give, keep, or pitch late.' },
  { n: 'RPO Slant', tab: 'option', type: 'option', form: 'spread', mesh: 'R', rpo: true, give: [[2.6, -2.5], [3, 4]], keep: [[-1, -5.5]], routes: { X: 'quick', Z: 'quick', Y: 'flat', T: 'quick' }, tip: 'Give it, or throw behind the marked man.' },
  { n: 'Bubble Option', tab: 'option', type: 'option', form: 'trips', mesh: 'R', rpo: true, give: [[2.4, -2.5], [2.8, 4]], keep: [[4, -4.5], [8, 1]], routes: { X: 'quick', Z: 'block', Y: 'screen', T: 'block' }, tip: 'Give, keep, or throw the bubble.' },
  { n: 'HB Pass', tab: 'option', type: 'option', form: 'iform', hbpass: true, toss: true, path: [[9, -5], [13, -2], [15, 3]], routes: { X: 'post', Z: 'go', Y: 'drag', T: 'block' }, tip: 'The back can throw until he crosses the line.' },
  { n: 'Slants', tab: 'pass', type: 'pass', form: 'spread', routes: { X: 'slant', Z: 'slant', Y: 'quick', T: 'quick', R: 'flat' } },
  { n: 'Mesh', tab: 'pass', type: 'pass', form: 'gun', routes: { X: 'drag', Z: 'dig', Y: 'corner', T: 'drag', R: 'wheel' } },
  { n: 'Stick', tab: 'pass', type: 'pass', form: 'trips', routes: { X: 'slant', Z: 'go', Y: 'hitch', T: 'out', R: 'swing' } },
  { n: 'Smash', tab: 'pass', type: 'pass', form: 'spread', routes: { X: 'hitch', Z: 'hitch', Y: 'corner', T: 'corner', R: 'swing' } },
  { n: 'Four Verts', tab: 'pass', type: 'pass', form: 'spread', routes: { X: 'go', Z: 'go', Y: 'seam', T: 'seam', R: 'flat' } },
  { n: 'Flood', tab: 'pass', type: 'pass', form: 'trips', routes: { X: 'post', Z: 'go', Y: 'corner', T: 'flat', R: 'swing' } },
  { n: 'Curls', tab: 'pass', type: 'pass', form: 'gun', routes: { X: 'curl', Z: 'curl', Y: 'dig', T: 'hitch', R: 'flat' } },
  { n: 'HB Screen', tab: 'pass', type: 'pass', form: 'gun', screen: true, routes: { X: 'go', Z: 'go', Y: 'post', T: 'seam', R: 'screen' } },
  { n: 'PA Post', tab: 'pass', type: 'pass', form: 'gun', pa: true, routes: { X: 'post', Z: 'dig', Y: 'corner', T: 'flat', R: 'swing' } },
  { n: 'Hail Mary', tab: 'pass', type: 'pass', form: 'empty', routes: { X: 'go', Z: 'go', Y: 'seam', T: 'go', R: 'seam' } },
];
// rush: extra rushers beyond the down linemen. deep: deep zone defenders.
export const DEF = [
  { n: 'Cover 1', tab: 'man', man: true, deep: 1, blitz: 0 },
  { n: 'Man Press', tab: 'man', man: true, deep: 1, blitz: 0, press: true },
  { n: 'QB Spy', tab: 'man', man: true, deep: 0, blitz: 0, spy: true },
  { n: 'Man Blitz', tab: 'man', man: true, deep: 0, blitz: 1 },
  { n: 'Cover 2', tab: 'zone', deep: 2, blitz: 0 },
  { n: 'Cover 3', tab: 'zone', deep: 3, blitz: 0 },
  { n: 'Cover 4', tab: 'zone', deep: 4, blitz: 0 },
  { n: 'Prevent', tab: 'zone', deep: 4, blitz: 0, soft: true },
  { n: 'Inside Blitz', tab: 'blitz', man: true, deep: 1, blitz: 2, from: 'in' },
  { n: 'Edge Blitz', tab: 'blitz', man: true, deep: 1, blitz: 2, from: 'out' },
  { n: 'All Out', tab: 'blitz', man: true, deep: 0, blitz: 3, from: 'in' },
  { n: 'Goal Line', tab: 'blitz', man: true, deep: 0, blitz: 1, tight: true, from: 'in' },
];
