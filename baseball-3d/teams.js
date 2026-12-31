// Eight made-up clubs. Rosters come from a fixed seed, so every player keeps the same name, face and ratings.
export const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
import { STATES } from './states.js';
// abbr | nickname | cap color, trim | bats, arms, gloves | prestige 1-5, titles, founded | ballpark, setting | left, left-center, center, right-center, right (feet) | wall heights left, center, right (feet)
// Invented clubs. Ratings and pedigree follow how much big-league history each state really has.
const RAW = `NY|Knights|14233f,c9ced6|95,91,86|5,27,1901|The Bronze Bowl,city|318,399,408,385,314|8,8,8
CA|Stars|1a57b0,f4f4f0|96,93,88|5,14,1890|Palisade Park,mountain|330,375,395,375,330|5,8,5
MA|Beacons|a81e2c,14233f|88,84,82|5,9,1901|Back Bay Yard,city|310,379,390,383,302|37,14,5
MO|River Kings|b3202e,f2c230|87,85,91|5,11,1882|Gateway Grounds,city|336,375,400,375,335|8,8,8
TX|Wranglers|10305f,d2462f|91,88,87|4,5,1962|Spindletop Field,city|315,362,409,373,326|19,9,8
GA|Hammers|12305a,c8303c|92,87,85|4,4,1871|Peachtree Park,trees|335,385,400,375,325|8,8,16
PA|Liberty|a3182b,ece6d8|90,89,83|4,7,1883|Bell Tower Park,city|329,374,401,369,330|11,8,13
IL|Windbreakers|173c8a,c93038|84,82,86|4,6,1876|Ivy Lane,city|355,368,400,368,353|11,11,11
OH|Buckets|8f1c2a,f0ede4|83,88,87|4,7,1869|Rivermouth Park,bay|325,379,404,370,325|12,8,8
MI|Motors|14274a,ea6a24|82,92,85|4,4,1894|Motor Yard,city|342,370,412,365,330|7,8,9
MD|Skipjacks|1b1b1e,ef6a1f|89,81,84|4,3,1894|Warehouse Field,city|333,364,400,373,318|13,7,21
WA|Evergreens|10344f,1f8f86|81,95,86|3,0,1977|Sound Harbor Park,bay|331,378,401,381,326|8,8,8
WI|Barrels|15294d,ecc048|84,90,91|3,1,1969|Millstone Park,trees|342,371,400,374,345|8,8,8
AZ|Rattlers|8c2234,3fb0ac|90,82,88|3,1,1998|Copper Basin Park,desert|330,374,407,374,335|8,25,8
MN|Frost|152a4e,c22f3c|83,86,84|3,3,1901|North Star Field,city|339,377,404,367,328|8,8,23
FL|Marlinspikes|12181f,1fa8c4|79,87,82|3,2,1993|Biscayne Yard,bay|344,386,400,387,335|11,11,11
CO|Highlanders|3a2766,b9bfc9|89,68,80|3,0,1993|Mile High Yard,mountain|347,390,415,375,350|13,8,17
NC|Barnstormers|24406e,e0b040|80,83,82|3,0,1902|Bull Leaf Park,trees|325,370,400,370,325|32,10,10
TN|Riverboats|1a2f56,e4572e|82,81,80|3,0,1885|Cumberland Field,city|330,375,403,375,330|10,8,10
NJ|Turnpikes|1f3f34,e7dfcc|80,82,79|3,0,1888|Garden Yard,city|325,370,400,372,322|10,10,10
VA|Admirals|2a2f6b,e58a2b|79,82,83|3,0,1894|Tidewater Park,bay|330,375,402,378,328|8,8,8
LA|Gators|34205c,e3b842|83,79,78|3,0,1887|Bayou Yard,trees|325,372,400,370,320|12,8,8
IN|Speedsters|1b3f7d,e8c14a|78,81,84|2,0,1887|Brickyard Park,city|330,376,402,376,330|10,8,10
KY|Thoroughbreds|163f8f,e9e9e4|80,79,80|2,0,1876|Bat Factory Field,trees|325,372,405,370,340|8,8,8
CT|Steamers|15365e,3aa36a|78,80,81|2,0,1874|Charter Oak Park,trees|308,368,400,368,325|10,8,10
SC|Palmettos|233a56,d8b46a|77,79,80|2,0,1886|Lowcountry Park,bay|305,370,386,372,337|18,8,8
AL|Ironworks|8f1330,cfd3d8|80,78,77|2,0,1885|Furnace Field,city|325,372,400,372,325|10,8,10
OK|Wildcatters|12407a,d24a34|78,77,78|2,0,1904|Red Dirt Yard,trees|325,375,400,375,325|8,8,8
NV|Highrollers|17181c,d8ab42|84,74,75|2,0,1983|Neon Park,desert|340,380,415,380,340|8,8,8
OR|Loggers|1d3f2c,e6b13a|76,81,82|2,0,1903|Rose Quarter Park,trees|317,368,400,366,325|9,8,8
KS|Twisters|7e1c26,e9e2cf|77,78,83|2,1,1920|Wheatland Field,trees|330,387,410,387,330|8,8,8
UT|Beehives|1d2c4d,e8a52a|80,74,79|2,0,1915|Wasatch Yard,mountain|345,385,420,375,315|8,8,10
IA|Cornfielders|1e4427,efc83c|76,77,84|2,0,1888|Field in the Corn,trees|335,380,400,380,335|10,10,10
NE|Stormchasers|1c4c8c,e2c04a|77,79,80|2,0,1900|Platte River Park,trees|310,372,402,372,310|8,8,8
MS|Magnolias|6b1f3f,ecd9b0|77,76,77|2,0,1893|Delta Yard,trees|332,375,400,375,332|8,8,8
AR|Diamonds|8c1d2f,d3d7db|76,78,78|2,0,1901|Ozark Field,trees|332,370,400,370,330|10,8,10
RI|Clamdiggers|15304f,d63f3f|74,79,79|2,0,1878|Ocean State Yard,bay|325,375,400,375,325|8,8,8
NM|Roadrunners|1a1b20,e8b23a|83,69,74|2,0,1915|Sandia Park,desert|340,390,400,390,340|8,20,8
HI|Trade Winds|0e6572,f2a03a|77,76,81|2,0,1925|Diamond Head Field,bay|325,375,400,375,325|8,8,8
ME|Lobsters|7c1c22,1b3346|74,77,80|1,0,1894|Casco Bay Yard,bay|315,360,400,365,330|37,8,8
NH|Granite|23303b,cf4a3a|73,79,78|1,0,1885|White Mountain Park,mountain|326,370,400,370,306|8,8,10
DE|Clippers|1b56a8,f0ca4a|74,76,77|1,0,1884|Brandywine Yard,trees|325,370,400,370,325|8,8,8
WV|Coal Haulers|22252b,e6a72c|75,74,78|1,0,1910|Kanawha Yard,mountain|330,375,400,370,320|10,8,8
ID|Spuds|21476b,d9a441|74,75,77|1,0,1904|Snake River Park,mountain|335,380,405,380,335|8,8,8
MT|Bighorns|3c2b52,d7a03c|75,73,76|1,0,1909|Big Sky Yard,mountain|335,385,410,385,335|8,8,8
ND|Threshers|1f4a3a,e8c552|73,75,78|1,0,1897|Red River Field,trees|318,380,408,380,314|10,8,10
SD|Badlanders|64322a,e2c28e|73,74,77|1,0,1897|Falls Yard,desert|325,375,410,375,325|8,8,8
VT|Maples|1f4d33,e0622e|72,76,79|1,0,1887|Green Mountain Yard,mountain|323,370,405,370,323|8,8,8
WY|Broncbusters|4a2c1c,edc34b|76,70,74|1,0,1911|High Plains Park,mountain|340,385,415,385,340|8,8,8
AK|Midnight Suns|0f2b52,3fc9a0|72,75,76|1,0,1906|Aurora Yard,mountain|330,380,405,380,330|8,8,8`;
const FT = 0.3048, num = s => s.split(',').map(Number);
export const TEAMS = RAW.split('\n').map(line => {
  const [id, name, c, r, h, pk, d, w] = line.split('|'), [state, city, path] = STATES[id], [main, alt] = c.split(',').map(x => parseInt(x, 16)), [bat, pit, fld] = num(r), [prestige, titles, est] = num(h), [pn, set] = pk.split(','), D = num(d).map(x => x * FT), W = num(w).map(x => Math.max(1.6, x * FT));
  return { id, state, city, path, name, main, alt, ink: 0xffffff, l: city[0], bat, pit, fld, prestige, titles, est, ovr: Math.round(bat * 0.4 + pit * 0.38 + fld * 0.22), park: { name: pn, set, d: D, w: W, air: id === 'CO' ? 0.86 : id === 'UT' || id === 'NM' || id === 'WY' ? 0.92 : 1 } };
}).sort((a, b) => a.state.localeCompare(b.state));
export const LEAGUES = { men: "Men's", women: "Women's", coed: 'Coed' };
const LAST = 'Alvarado Boone Castellan Dorsey Escobar Finch Garrity Holloway Ibarra Jessup Kowalski Lindqvist Maddox Navarro Okafor Pruitt Quintero Rasmussen Santoro Tolliver Underhill Vasquez Whitlock Yamada Zeller Abreu Beckett Calloway Delacruz Ellison Fontaine Grady Hatcher Ishida Jurado Kessler Lozano Mercer Nakata Ortega Paxton Reyes Sorensen Tejada Urena Vance Wyatt Yates Bautista Crowder Draper Farrow Gaines Hendry Kirkland Lamont Mosley Nunez Peralta Rosales Shaw Tanaka Voss Webber Acosta Brandt Cordero Dunleavy Espinal Foley Guerra Hobbs Ito Kemp'.split(' ');
const FIRST = 'A. B. C. D. E. F. G. H. J. K. L. M. N. O. P. R. S. T. V. W.'.split(' ');
export const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
export const PITCHES = {
  FF: { n: 'Fastball', mph: 95, ax: 1.4, ay: 5.2 },
  SI: { n: 'Sinker', mph: 93, ax: 4.4, ay: 1.8 },
  FC: { n: 'Cutter', mph: 90, ax: -1.8, ay: 3.4 },
  SL: { n: 'Slider', mph: 86, ax: -4.2, ay: 0.6 },
  CU: { n: 'Curveball', mph: 79, ax: -2.6, ay: -4.4 },
  CH: { n: 'Changeup', mph: 84, ax: 3.6, ay: 1.4 },
  FS: { n: 'Splitter', mph: 86, ax: 1.6, ay: -0.8 },
};
const LOOKSF = [{ skin: 'fa', hair: 'pony', tones: [0xffffff, 0xe8d6cc] }, { skin: 'fc', hair: 'pony', tones: [0xffffff, 0xf6e4da] }, { skin: 'fs', hair: 'pony', tones: [0xffffff, 0xead4c2] }];
const LOOKS = [
  { skin: 'ma', hair: 'short', tones: [0xffffff, 0xf4ddd0] }, { skin: 'mc', hair: 'short', tones: [0xffffff, 0xf0dcc8] },
  { skin: 'mb', hair: 'crop', tones: [0xffffff, 0xd8c4b8] }, { skin: 'ms', hair: 'short', tones: [0xffffff, 0xe8d4c0] },
];
const HAIR = [0x15100d, 0x2a1b12, 0x4a3020, 0x6b4526, 0x0e0c0c];
const cache = {};
export function roster(i, league = 'men') {
  const key = i + league; if (cache[key]) return cache[key];
  const t = TEAMS[i], r = rng(9173 + i * 7919 + league.length * 131071), used = new Set(); let count = 0;
  const n = (b, s) => Math.round(Math.max(35, Math.min(99, b + (r() + r() + r() - 1.5) * s)));
  const pick = a => a[(r() * a.length) | 0];
  const person = pos => {
    let no; do no = 1 + ((r() * 59) | 0); while (used.has(no)); used.add(no);
    const sex = league === 'women' || (league === 'coed' && count++ % 2) ? 'f' : 'm', L = pick(sex === 'f' ? LOOKSF : LOOKS), big = r();
    let last; do last = LAST[(r() * LAST.length) | 0]; while (used.has(last)); used.add(last);
    return { id: t.id + no, last, name: pick(FIRST) + ' ' + last, no, pos, bats: r() < (pos === 'P' ? 0.3 : 0.38) ? 'L' : 'R',
      sex, look: { sex, skin: L.skin, hair: L.hair, tone: pick(L.tones), hairColor: pick(HAIR), beard: sex === 'm' && r() < 0.45 ? 0.35 + r() * 0.6 : 0, body: (r() * 4) | 0, big, sleeveSide: r() < 0.35 ? (r() < 0.5 ? 1 : -1) : 0 } };
  };
  const bats = POS.slice(1).map(pos => {
    const p = person(pos), slug = ['1B', 'DH', 'LF', 'RF', '3B'].includes(pos) ? 7 : pos === 'C' ? -2 : -5;
    return Object.assign(p, { con: n(t.bat - 5, 30), pow: n(t.bat - 9 + slug, 38), spd: n(70 - slug * 1.4, 34), fld: n(t.fld - 2, 22), arm: n(t.fld - 2, 24), throws: ['1B', 'LF', 'CF', 'RF'].includes(pos) && r() < 0.35 ? 'L' : 'R' });
  });
  const arms = [0, 1, 2, 3].map(k => {
    const p = person('P'), kinds = ['FF', ...['SI', 'FC', 'SL', 'CU', 'CH', 'FS'].sort(() => r() - 0.5).slice(0, 3)];
    if (!kinds.some(q => q === 'SL' || q === 'CU')) kinds[3] = 'SL';
    return Object.assign(p, { throws: r() < 0.3 ? 'L' : 'R', velo: n(t.pit - 4 + (k ? 4 : 0), 24), ctl: n(t.pit - 6, 26), stuff: n(t.pit - 4, 26), sta: k ? 34 + r() * 12 : 88 + r() * 14, kinds, spd: 55, fld: n(t.fld, 20), arm: 80, con: 40, pow: 40, rp: k });
  });
  // Batting order: speed and contact first, power in the middle.
  const by = f => (a, b) => f(b) - f(a), left = bats.slice(), take = f => left.splice(left.indexOf(left.slice().sort(by(f))[0]), 1)[0];
  const o = []; o[0] = take(p => p.spd + p.con); o[2] = take(p => p.con * 1.2 + p.pow); o[3] = take(p => p.pow * 1.4 + p.con); o[1] = take(p => p.con * 1.3 + p.spd * 0.5); o[4] = take(p => p.pow); o[5] = take(p => p.pow + p.con);
  for (let k = 6; k < 9; k++) o[k] = take(p => p.con + p.spd * 0.2);
  return (cache[key] = { team: t, order: o, arms });
}
