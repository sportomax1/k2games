// Clubs, rosters and roles. Team list, ratings, name pools and the seeded roster
// generator are carried over from the previous game so every club keeps its players.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const teams = [
  ['CO', 'Denver Summit', 2443125, 92],
  ['MA', 'Boston Foundry', 1672787, 98],
  ['CA', 'Los Angeles Gold', 7753896, 98],
  ['IL', 'Chicago Charge', 12922176, 97],
  ['FL', 'Miami Vice', 9907010, 94],
  ['NY', 'New York Empire', 15169575, 90],
  ['TX', 'Dallas Outlaws', 3767216, 96],
  ['AL', 'Birmingham Forge', 8863289, 76],
  ['AK', 'Anchorage Aurora', 4287369, 73],
  ['AZ', 'Phoenix Scorch', 11819826, 91],
  ['AR', 'Little Rock Razorbacks', 10632259, 78],
  ['CT', 'Hartford Oaks', 3562614, 82],
  ['DE', 'Wilmington Blue Hens', 3562656, 73],
  ['GA', 'Atlanta Flight', 11029568, 87],
  ['HI', 'Honolulu Breakers', 2587782, 76],
  ['ID', 'Boise Summit', 6583115, 74],
  ['IN', 'Indianapolis Racers', 11897654, 87],
  ['IA', 'Des Moines Harvest', 10319930, 78],
  ['KS', 'Wichita Cyclones', 6510478, 83],
  ['KY', 'Louisville Thoroughbreds', 3234714, 85],
  ['LA', 'New Orleans Bayou', 6705548, 82],
  ['ME', 'Portland Mariners', 3563113, 74],
  ['MD', 'Baltimore Crabs', 12147253, 83],
  ['MI', 'Detroit Motors', 3693467, 93],
  ['MN', 'Minneapolis Northstars', 4353411, 84],
  ['MS', 'Jackson River Kings', 7953219, 75],
  ['MO', 'St. Louis Archers', 9191755, 82],
  ['MT', 'Billings Grizzlies', 7951435, 73],
  ['NE', 'Omaha Prairie Storm', 10699832, 77],
  ['NV', 'Las Vegas Highrollers', 7164525, 83],
  ['NH', 'Manchester Granite', 6056313, 73],
  ['NJ', 'Newark Turnpikes', 4545138, 85],
  ['NM', 'Albuquerque Roadrunners', 10971710, 76],
  ['NC', 'Charlotte Crown', 3702146, 79],
  ['ND', 'Fargo Bison', 6584131, 72],
  ['OH', 'Cleveland Lakeguard', 8731472, 90],
  ['OK', 'Oklahoma City Thunderbirds', 4357280, 92],
  ['OR', 'Portland Pioneers', 10832450, 89],
  ['PA', 'Philadelphia Founders', 3431313, 94],
  ['RI', 'Providence Anchors', 3892091, 73],
  ['SC', 'Charleston Palmettos', 4549463, 77],
  ['SD', 'Sioux Falls Badlands', 9267527, 72],
  ['TN', 'Memphis Blues', 4615827, 84],
  ['UT', 'Salt Lake Canyon', 7494545, 89],
  ['VT', 'Burlington Green', 4746060, 72],
  ['VA', 'Richmond Admirals', 4545153, 82],
  ['WA', 'Seattle Evergreens', 3766364, 88],
  ['WV', 'Charleston Miners', 7627594, 75],
  ['WI', 'Milwaukee Stags', 4353104, 93],
  ['WY', 'Cheyenne Wranglers', 9859140, 71],
];
const attributes =
  'closeShot layup standingLayup drivingDunk standingDunk postHook postFade postControl midrange threePointer freeThrow contestedShot catchShoot pullUp shotConsistency shotIQ passAccuracy passVision passIQ handling speedWithBall dribbleControl hands decisionMaking interiorDefense perimeterDefense steal block helpDefense defensiveIQ lateralQuickness contest pickNavigation defensiveConsistency speed acceleration strength vertical agility stamina balance durability offensiveRebound defensiveRebound boxOut reboundAnticipation clutch hustle offensiveAwareness composure'.split(
    ' ',
  );
const firstNames = 'Jalen Marcus Devin Andre Cameron Malik Jordan Isaiah Miles Darius Trey Nolan Xavier Elijah Micah Roman Bryce Cole Zaire'.split(
  ' ',
);
const surnames =
  'Bennett Carter Hayes Brooks Morgan Reed Ellis Parker Grant Foster Mitchell Walker James Davis Cooper Miles Price Stone West Cole Rivers Banks Young Scott Wright Hill Ross King Lewis Summit Mercer Vaughn Bishop Knox Porter Fields Lawson Cross Wilder'.split(
    ' ',
  );
// Fictional city legends, not licensed player identities or official rating tables.
const signatureStyles = {
  creator: ['SLASH CREATOR', { handling: 96, dribbleControl: 96, speedWithBall: 94, midrange: 97, layup: 97, freeThrow: 91, clutch: 96, steal: 88 }],
  shooter: [
    'ELITE SHOT MAKER',
    { midrange: 98, threePointer: 91, shotConsistency: 97, shotIQ: 96, clutch: 99, contestedShot: 98, pullUp: 98, postFade: 96, freeThrow: 89 },
  ],
  force: [
    'ALL-AROUND FORCE',
    {
      speed: 94,
      strength: 92,
      vertical: 96,
      drivingDunk: 98,
      layup: 98,
      passVision: 96,
      passAccuracy: 94,
      defensiveIQ: 94,
      defensiveRebound: 91,
      clutch: 96,
      stamina: 97,
    },
  ],
  hub: [
    'POINT CENTER',
    {
      passVision: 99,
      passAccuracy: 98,
      passIQ: 99,
      postControl: 98,
      postHook: 95,
      postFade: 95,
      offensiveRebound: 92,
      defensiveRebound: 96,
      offensiveAwareness: 99,
      composure: 99,
      threePointer: 87,
      speed: 58,
      vertical: 58,
      lateralQuickness: 63,
    },
  ],
  paint: [
    'PAINT DOMINATOR',
    {
      strength: 99,
      standingDunk: 99,
      drivingDunk: 96,
      interiorDefense: 97,
      block: 96,
      offensiveRebound: 98,
      defensiveRebound: 98,
      boxOut: 99,
      postControl: 99,
      standingLayup: 98,
      threePointer: 28,
      freeThrow: 52,
      handling: 58,
    },
  ],
  maestro: [
    'FLOOR GENERAL',
    { passAccuracy: 98, passVision: 99, passIQ: 99, handling: 95, decisionMaking: 99, shotIQ: 95, steal: 87, threePointer: 85 },
  ],
  range: [
    'DEEP RANGE',
    { threePointer: 99, catchShoot: 98, pullUp: 98, shotConsistency: 96, handling: 94, freeThrow: 97, clutch: 95, interiorDefense: 55 },
  ],
  wing: ['TWO-WAY WING', { perimeterDefense: 96, steal: 94, lateralQuickness: 94, contest: 95, midrange: 88, drivingDunk: 92, defensiveIQ: 97 }],
  stretch: ['STRETCH BIG', { threePointer: 92, midrange: 97, postFade: 98, freeThrow: 94, postControl: 92, defensiveRebound: 87, acceleration: 65 }],
  glass: [
    'GLASS CLEANER',
    {
      offensiveRebound: 99,
      defensiveRebound: 99,
      boxOut: 99,
      reboundAnticipation: 99,
      hustle: 99,
      interiorDefense: 96,
      threePointer: 38,
      freeThrow: 62,
    },
  ],
  rim: [
    'RIM PROTECTOR',
    { block: 99, interiorDefense: 99, contest: 98, helpDefense: 98, defensiveRebound: 97, vertical: 94, standingDunk: 91, threePointer: 42 },
  ],
  speed: [
    'EXPLOSIVE GUARD',
    { speed: 98, acceleration: 99, speedWithBall: 99, vertical: 98, drivingDunk: 95, layup: 97, handling: 94, midrange: 83, threePointer: 76 },
  ],
  post: ['POST CRAFTSMAN', { postHook: 98, postFade: 96, postControl: 98, closeShot: 97, standingLayup: 96, defensiveRebound: 92, midrange: 89 }],
};
const cityLegends = {
  CO: [
    [27, 'creator', 'Mason Ridgeline'],
    [14, 'range', 'Trey Alpine'],
    [7, 'wing', 'Darius Peak'],
    [32, 'stretch', 'Andre Timber'],
    [15, 'hub', 'Nikolas Vale'],
  ],
  CA: [
    [32, 'maestro', 'Marcel Golden'],
    [24, 'shooter', 'Kellan West'],
    [23, 'force', 'Leon Crown'],
    [16, 'post', 'Pablo Crest'],
    [34, 'paint', 'Malik Titan'],
  ],
  OK: [
    [2, 'creator', 'Shevon Storm'],
    [0, 'speed', 'Russell Raines'],
    [35, 'shooter', 'Keaton Slate'],
    [9, 'wing', 'Andre Flint'],
    [12, 'rim', 'Isaiah Plains'],
  ],
  IL: [
    [1, 'speed', 'Derek Rush'],
    [23, 'shooter', 'Miles Flynt'],
    [33, 'wing', 'Scotton Vale'],
    [91, 'glass', 'Dennis Steel'],
    [13, 'rim', 'Noah Forge'],
  ],
  MA: [
    [9, 'maestro', 'Rajon North'],
    [0, 'shooter', 'Jace Green'],
    [33, 'shooter', 'Lawrence Finch'],
    [5, 'wing', 'Kenneth Granite'],
    [6, 'rim', 'William Anchor'],
  ],
  FL: [
    [10, 'maestro', 'Tim Shore'],
    [3, 'creator', 'Dwayne Tide'],
    [6, 'force', 'Leon Bay'],
    [1, 'stretch', 'Chris Palms'],
    [32, 'paint', 'Malik Breaker'],
  ],
  TX: [
    [77, 'maestro', 'Luca Trail'],
    [31, 'range', 'Jason Spur'],
    [4, 'wing', 'Michael Ridge'],
    [41, 'stretch', 'Dieter Oak'],
    [6, 'rim', 'Tyson Wells'],
  ],
  OH: [
    [2, 'creator', 'Kyran Lake'],
    [25, 'range', 'Mark Pricewell'],
    [23, 'force', 'Leon Bridges'],
    [0, 'glass', 'Kevin Harbor'],
    [11, 'rim', 'Zane Iron'],
  ],
  WI: [
    [4, 'creator', 'Sydney Buck'],
    [0, 'range', 'Damian Pine'],
    [22, 'wing', 'Khris Woods'],
    [34, 'force', 'Gianni Timber'],
    [33, 'post', 'Kareem Vale'],
  ],
  AZ: [
    [13, 'maestro', 'Steven Sun'],
    [1, 'shooter', 'Devon Sol'],
    [23, 'shooter', 'Keaton Mesa'],
    [34, 'force', 'Charles Stone'],
    [42, 'rim', 'Amari Canyon'],
  ],
  NY: [
    [11, 'creator', 'Jaylen Metro'],
    [3, 'range', 'John Borough'],
    [7, 'shooter', 'Carmine Hudson'],
    [30, 'post', 'Julius Empire'],
    [33, 'rim', 'Patrick Towers'],
  ],
  PA: [
    [3, 'creator', 'Allen Liberty'],
    [2, 'wing', 'Moses Bell'],
    [6, 'force', 'Julian Ellis'],
    [34, 'glass', 'Charles Foundry'],
    [21, 'post', 'Joel Penn'],
  ],
  UT: [
    [12, 'maestro', 'John Summit'],
    [45, 'creator', 'Donovan Redrock'],
    [47, 'wing', 'Andrei Aspen'],
    [32, 'post', 'Karl Canyon'],
    [27, 'rim', 'Rudy Basin'],
  ],
  MI: [
    [11, 'maestro', 'Isaiah Motor'],
    [1, 'creator', 'Chauncey Flint'],
    [22, 'wing', 'Tayshaun Steel'],
    [10, 'glass', 'Dennis Axle'],
    [3, 'rim', 'Ben Fordham'],
  ],
  IN: [
    [1, 'maestro', 'Tyler Speedway'],
    [31, 'range', 'Reggie Lane'],
    [13, 'wing', 'Paul Cross'],
    [7, 'post', 'Jermaine Cast'],
    [33, 'rim', 'Myles Raceway'],
  ],
  GA: [
    [11, 'maestro', 'Trey Flight'],
    [2, 'wing', 'Joe Peach'],
    [21, 'force', 'Dominic Sky'],
    [5, 'stretch', 'Josh Grove'],
    [15, 'rim', 'Clint Ash'],
  ],
  OR: [
    [0, 'range', 'Damon Rain'],
    [7, 'shooter', 'Bran Roycroft'],
    [22, 'wing', 'Clyde Timber'],
    [12, 'stretch', 'LaMarcus Moss'],
    [5, 'rim', 'Bill Fern'],
  ],
  WA: [
    [20, 'maestro', 'Gary Evergreen'],
    [34, 'shooter', 'Ray Sound'],
    [35, 'shooter', 'Keaton Cascade'],
    [40, 'force', 'Shawn Rainier'],
    [43, 'rim', 'Jack Cedar'],
  ],
  MN: [
    [10, 'maestro', 'Mike Frost'],
    [5, 'creator', 'Anthony North'],
    [22, 'wing', 'Andrew Birch'],
    [21, 'force', 'Kevin Tundra'],
    [32, 'stretch', 'Karl Lake'],
  ],
  TN: [
    [12, 'speed', 'Jamal River'],
    [22, 'range', 'Desmond Blue'],
    [9, 'wing', 'Tony Bluff'],
    [50, 'post', 'Zach Delta'],
    [33, 'hub', 'Marc Memphis'],
  ],
  LA: [
    [3, 'maestro', 'Chris Delta'],
    [14, 'shooter', 'Brandon Bayou'],
    [25, 'wing', 'Trey Cypress'],
    [1, 'force', 'Zion Marsh'],
    [23, 'rim', 'Anthony Parish'],
  ],
  NC: [
    [1, 'maestro', 'Lamar Crown'],
    [15, 'creator', 'Kellan Queen'],
    [3, 'wing', 'Gerald Grove'],
    [2, 'stretch', 'Larry Pine'],
    [33, 'rim', 'Alonzo Stone'],
  ],
  NJ: [
    [5, 'maestro', 'Jason Turnpike'],
    [15, 'force', 'Vince Harbor'],
    [24, 'wing', 'Richard Jersey'],
    [7, 'stretch', 'Keaton Bridge'],
    [11, 'rim', 'Brook River'],
  ],
  MD: [
    [0, 'creator', 'Gilbert Bay'],
    [2, 'maestro', 'John Harbor'],
    [23, 'shooter', 'Bradley Tide'],
    [4, 'post', 'Antawn Chesapeake'],
    [41, 'rim', 'Wes Anchor'],
  ],
};
const regionalNames = {
  AK: 'Aurora Glacier Frost North Kodiak',
  HI: 'Koa Kai Hale Kealoha Nalu',
  NE: 'Prairie Fields Platte Haywood',
  CO: 'Aspen Ridge Summit Vale Pike',
  AZ: 'Mesa Sol Canyon Stone',
  FL: 'Bay Shore Palm Coast',
  LA: 'Bayou Cypress Delta Marsh',
  NY: 'Hudson Borough Metro Banks',
  CA: 'Golden West Pacific Sierra',
  TX: 'Trail Spur Wells Rio',
  ME: 'Harbor Pine Shore Cove',
  MT: 'Ridge Timber Flint Range',
  ND: 'Prairie Bison Wells North',
  SD: 'Dakota Ridge Plains Stone',
  WY: 'Range Stone Trail Peak',
  WA: 'Rainier Cedar Sound Moss',
  VT: 'Maple Green Rivers Hill',
  OK: 'Storm Plains Flint Raines',
};
function seeded(n) {
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
const rosters = teams.map((t, j) => {
  let rnd = seeded(j + 2027),
    used = new Set(),
    names = new Set(),
    local = (regionalNames[t[0]] || '').split(' ').filter(Boolean),
    legends = cityLegends[t[0]] || [],
    styles = [
      ['creator', 'maestro', 'speed'],
      ['shooter', 'range', 'creator'],
      ['wing', 'force', 'shooter'],
      ['stretch', 'glass', 'post'],
      ['rim', 'hub', 'paint'],
    ],
    reserved = new Set(legends.map(x => x[0]));
  return Array.from({ length: 12 }, (_, i) => {
    let pos = i % 5,
      base = t[3] - (i >= 5 ? 12 : 5) + (rnd() - 0.5) * 10,
      r = {};
    for (let a of attributes) {
      let bonus = (pos < 2 && /pass|handling|speed|threePointer/i.test(a)) || (pos > 2 && /post|rebound|block|strength|interior/i.test(a)) ? 7 : 0;
      r[a] = Math.round(clamp(base + bonus + (rnd() - 0.5) * 24, 25, 99));
    }
    let legend = legends[i],
      style = legend ? legend[1] : styles[pos][Math.floor(rnd() * 3)],
      signature = signatureStyles[style];
    if (i < 5) {
      for (const [key, value] of Object.entries(signature[1]))
        r[key] = legend ? value : Math.round(clamp(Math.min(value, base + 12) + (rnd() - 0.5) * 8, 25, 99));
    }
    let number = legend?.[0];
    if (number === undefined) {
      do {
        number = Math.floor(rnd() * 50);
      } while (used.has(number) || reserved.has(number));
    }
    used.add(number);
    let name = legend?.[2];
    if (!name) {
      do {
        name =
          firstNames[Math.floor(rnd() * firstNames.length)] +
          ' ' +
          (local.length && rnd() < 0.48 ? local[Math.floor(rnd() * local.length)] : surnames[Math.floor(rnd() * surnames.length)]);
      } while (names.has(name));
    }
    names.add(name);
    return {
      name,
      number,
      pos: ['PG', 'SG', 'SF', 'PF', 'C'][pos],
      archetype: i < 5 ? signature[0] : 'ROTATION',
      ovr: Math.round(Object.values(r).reduce((a, b) => a + b, 0) / attributes.length),
      r,
    };
  });
});
function logo(code) {
  return (
    {
      CO: '🏔️',
      MA: '☘️',
      CA: '⭐',
      IL: '🐂',
      FL: '🔥',
      NY: '🏙️',
      TX: '🤠',
      AL: '⚙️',
      AK: '🌌',
      AZ: '☀️',
      AR: '🐗',
      CT: '🌳',
      DE: '🐔',
      GA: '🦅',
      HI: '🌊',
      ID: '⛰️',
      IN: '🏎️',
      IA: '🌽',
      KS: '🌪️',
      KY: '🐎',
      LA: '🐊',
      ME: '⚓',
      MD: '🦀',
      MI: '🚗',
      MN: '🌟',
      MS: '👑',
      MO: '🎷',
      MT: '🐻',
      NE: '🌾',
      NV: '🎲',
      NH: '🌲',
      NJ: '🛡️',
      NM: '🌵',
      NC: '🐝',
      ND: '🦬',
      OH: '⚡',
      OK: '⛈️',
      OR: '🌲',
      PA: '🔔',
      RI: '⛵',
      SC: '🌴',
      SD: '🦬',
      TN: '🎸',
      UT: '🏜️',
      VT: '🍁',
      VA: '🦊',
      WA: '🌲',
      WV: '⛏️',
      WI: '🦌',
      WY: '🐎',
    }[code] || '🏀'
  );
}

// Men, women or both. `mode` is for the clubs, `you` for the person you play in the other jobs.
// me: [club, roster place] of the player who is you tonight, if you play.
export const league = { mode: null, you: 'any', me: null };
export const BASE = { m: 2.14, f: 1.69 }; // height of a body at scale 1
const women =
  'Aaliyah Brianna Camila Destiny Elena Fatima Gabby Hana Imani Jasmine Kiara Lena Maya Naomi Olivia Paige Quinn Renee Simone Tessa Valerie Willa Yara Zoe'.split(
    ' ',
  );
const given = rosters.map((R, t) => R.map((p, i) => [p.name, women[(t * 7 + i * 5) % women.length] + ' ' + p.name.split(' ').slice(1).join(' ')]));
export function sexOf(t, i) {
  const own = custom[t]?.[i]?.sex,
    M = league.me;
  // The body you picked for yourself comes before the club's roster.
  if (M && M[0] === t && M[1] === i && 'fm'.includes(league.you)) return league.you;
  if (own) return own;
  // Coed clubs always start two women and three men.
  return { men: 'm', women: 'f' }[league.mode] || ((i * 3 + t * 7) % 5 < 2 ? 'f' : 'm');
}
// First names follow, unless somebody typed their own.
export const typed = (t, i) => !given[t][i].includes(rosters[t][i].name);
export function applyLeague() {
  rosters.forEach((R, t) =>
    R.forEach((p, i) => {
      if (!typed(t, i)) p.name = given[t][i][sexOf(t, i) === 'f' ? 1 : 0];
    }),
  );
}
const TO_F = { ma: 'fa', mb: 'fa', mc: 'fc', ms: 'fs' },
  TO_M = { fa: 'mb', fc: 'mc', fs: 'ms' };
export const skinM = s => TO_M[s] || s;
// The same person with the other body: skin, hair, height and clothes all carry over.
export function asSex(o, sex, seed = 0, k = 0.94) {
  if ((o.sex || 'm') === sex) return o;
  const f = sex === 'f',
    skin = f ? TO_F[o.skin || 'ma'] : TO_M[o.skin || 'fc'],
    { cauc, asian, african, ...morphs } = o.morphs || {},
    dark = skin === 'fa' || skin === 'mb',
    pickH = L => L[seed % L.length];
  if (skin === 'fa') morphs.african = 1;
  if (skin === 'mc') morphs.cauc = 0.95;
  if (skin === 'fs' || skin === 'ms') morphs.asian = 0.95;
  if (f && morphs.heavy) morphs.heavy *= 0.35;
  return {
    ...o,
    sex,
    skin,
    morphs,
    hair: f ? (dark && o.hair === 'afro' ? 'afro' : pickH(['bob', 'pony', 'bob'])) : pickH(dark ? ['crop', 'afro', null] : ['short', 'crop']),
    beard: f ? 0 : o.beard || 0,
    scale: f ? ((o.scale || 0.86) * BASE.m * k) / BASE.f : ((o.scale || 1) * BASE.f) / k / BASE.m,
    cache: o.cache ? o.cache + sex : o.cache,
  };
}
export const tall = L => L.scale * BASE[L.sex || 'm'];

export { attributes, rosters, seeded, logo };

export const abbr = i =>
  ({
    NY: 'NYE',
    ME: 'PME',
    OR: 'PDX',
    WV: 'CWV',
    SC: 'CHS',
    CA: 'LAG',
    OK: 'OKC',
    NV: 'LVH',
    LA: 'NOB',
    MO: 'STL',
    UT: 'SLC',
    AR: 'LRR',
    SD: 'SFB',
    MS: 'JRK',
    IA: 'DSM',
  })[teams[i][0]] || teams[i][1].slice(0, 3).toUpperCase();
export const city = i => teams[i][1].split(' ').slice(0, -1).join(' ');
export const nick = i =>
  ({ 'Blue Hens': 'BLUE HENS', 'River Kings': 'RIVER KINGS', 'Prairie Storm': 'PRAIRIE STORM' })[teams[i][1].split(' ').slice(-2).join(' ')] ||
  teams[i][1].split(' ').pop().toUpperCase();

const hsl = c => {
  const r = ((c >> 16) & 255) / 255,
    g = ((c >> 8) & 255) / 255,
    b = (c & 255) / 255,
    M = Math.max(r, g, b),
    m = Math.min(r, g, b),
    d = M - m,
    l = (M + m) / 2;
  let h = 0;
  if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
};
const rgb = (h, s, l) => {
  const f = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
};
// Kit colors: the club color made richer, plus an accent that contrasts with it.
export function kit(i, away, custom) {
  const base = custom ?? teams[i][2],
    [h, s, l] = hsl(base),
    main = rgb(h, clamp(s * 1.25, 0.45, 0.92), clamp(l * 0.9, 0.2, 0.42));
  const accents = [0xffc72c, 0xf4f4f4, 0xff7a2f, 0x9fd8ff, 0xc9ced6, 0x101820],
    warm = h < 70 || h > 330,
    pick = warm ? [0x101820, 0xffc72c, 0xf4f4f4, 0xc9ced6][i % 4] : accents[(i * 7) % 5];
  return away ? { main, alt: pick, ink: 0xffffff, court: main } : { main: 0xf3f4f6, alt: main, ink: main, court: main, accent: pick };
}
export const HEIGHTS = { PG: 1.88, SG: 1.96, SF: 2.02, PF: 2.07, C: 2.13 };
// Appearance is generated separately so it never disturbs the roster seed.
// Studio edits by club and roster place; they replace the generated look.
export const custom = {};
export function look(teamIdx, i, pos) {
  const e = custom[teamIdx]?.[i],
    L = manLook(teamIdx, i, pos);
  if (sexOf(teamIdx, i) !== 'f') return ['pony', 'bob'].includes(L.hair) ? { ...L, hair: 'crop' } : L;
  const W = asSex(L, 'f', teamIdx + i, e?.scale ? 1 : 0.94);
  if (['pony', 'bob', 'afro', null].includes(L.hair) && e?.hair !== undefined) W.hair = L.hair;
  return W;
}
function manLook(teamIdx, i, pos) {
  const L = baseLook(teamIdx, i, pos),
    e = custom[teamIdx]?.[i];
  if (!e) return L;
  if (e.skin && e.skin !== L.skin) {
    L.tone = 0xffffff;
    delete L.morphs.cauc;
    delete L.morphs.asian;
    if (e.skin === 'mc') L.morphs.cauc = 0.95;
    if (e.skin === 'ms') L.morphs.asian = 0.95;
  }
  for (const k of ['skin', 'hairColor', 'beard', 'headband', 'sleeveSide', 'scale', 'shoeBase']) if (e[k] !== undefined) L[k] = e[k];
  if (e.hair !== undefined) L.hair = e.hair === 'none' ? null : e.hair;
  if (e.build !== undefined) {
    L.morphs.heavy = Math.max(0, e.build);
    L.morphs.lean = Math.max(0, -e.build);
  }
  return L;
}
function baseLook(teamIdx, i, pos) {
  const r = seeded(teamIdx * 131 + i * 17 + 5),
    n = () => {
      r();
      return r();
    },
    roll = n(),
    skin = roll < 0.36 ? 'ma' : roll < 0.74 ? 'mb' : roll < 0.93 ? 'mc' : 'ms',
    dark = skin === 'ma' || skin === 'mb';
  const m = { heavy: pos === 'C' ? 0.35 + n() * 0.4 : pos === 'PF' ? n() * 0.35 : 0, lean: pos === 'PG' ? 0.2 + n() * 0.5 : n() * 0.35 };
  m[['fA', 'fB', 'fC', 'fD'][Math.floor(n() * 4)]] = 0.5 + n() * 0.6;
  if (skin === 'mc') m.cauc = 0.95;
  if (skin === 'ms') m.asian = 0.95;
  // Build on its own dice, so faces and hair stay as they always were.
  const b = seeded(teamIdx * 77 + i * 29 + 11);
  b();
  const big = pos === 'C' || pos === 'PF',
    f = b(),
    limbs = [0.985 + b() * 0.075, 0.975 + b() * 0.06];
  if (f < 0.3) m.heavy += (big ? 0.35 : 0.22) * (0.5 + b());
  else if (f > 0.66) {
    m.heavy *= 0.3;
    m.lean = Math.min(1, m.lean + 0.3 + b() * 0.4);
  }
  const hair = skin === 'ma' ? null : dark ? ['crop', 'afro', 'crop', null][Math.floor(n() * 4)] : ['short', 'crop'][Math.floor(n() * 2)],
    tones = dark ? [0xffffff, 0xe8d8cc, 0xffe6d2, 0xfff2e4] : [0xffffff, 0xf4e4d6, 0xffeedd];
  return {
    skin,
    morphs: m,
    limbs,
    hair,
    tone: tones[Math.floor(n() * tones.length)],
    hairColor: dark ? 0x17110e : [0x2a1a10, 0x5a3a1e, 0x8a6236, 0x17110e][Math.floor(n() * 4)],
    beard: n() < 0.55 ? 0.45 + n() * 0.5 : 0,
    headband: n() < 0.2 ? 1 : null,
    sleeve: 0x14161a,
    sleeveSide: n() < 0.24 ? (n() < 0.5 ? 1 : -1) : 0,
    scale: (HEIGHTS[pos] + (n() - 0.5) * 0.07) / 2.14,
    shoeBase: [0xffffff, 0xffffff, 0x3a3d45, 0xffffff][Math.floor(n() * 4)],
  };
}

// phases: when the job exists during a game day. Each entry is a shift.
export const PHASES = ['setup', 'pre', 'live1', 'half', 'live2', 'post'];
export const PHASE_NAME = { setup: 'Before doors', pre: 'Pre-game', live1: 'First half', half: 'Halftime', live2: 'Second half', post: 'Post-game' };
// Out on the court with the ball: as one player, or as all five.
export const hoops = r => r === 'player' || r === 'team';
export const roles = {
  intern: {
    name: 'Intern',
    place: 'Anywhere',
    group: 'All access',
    icon: '🪪',
    goal: 'Walk up to any area and take over its job for a while.',
    award: 'Rookie of the building',
    phases: { pre: 'First day', live1: 'All over the place', half: 'Pitch in', live2: 'All over the place', post: 'Wrap up' },
  },
  player: {
    name: 'Player',
    place: 'On the court',
    group: 'Court',
    icon: '⛹️',
    goal: 'Be one player all night. Your numbers, your matchup, your missions.',
    award: 'Game MVP',
    phases: { pre: 'Team warm-up & intros', live1: 'Play', half: 'Locker-room recovery', live2: 'Play', post: 'Autograph line' },
  },
  team: {
    name: 'Whole Team',
    place: 'On the court, all five',
    group: 'Court',
    icon: '🏀',
    goal: 'Control everybody and switch as you go. Share the ball and win as a group.',
    award: 'Team of the night',
    phases: { pre: 'Film session', live1: 'Play the team', half: 'Halftime film', live2: 'Play the team', post: 'Team photo' },
  },
  coach: {
    name: 'Coach',
    place: 'Team bench',
    group: 'Court',
    icon: '📋',
    goal: 'Win the matchup from the sideline.',
    award: 'Coach of the Game',
    phases: { pre: 'Game plan', live1: 'Coach', half: 'Adjustments', live2: 'Coach', post: 'Handshake line' },
  },
  referee: {
    name: 'Referee',
    place: 'On the court',
    group: 'Court',
    icon: '🦓',
    goal: 'Spot the infraction, blow it on time.',
    award: 'Golden Whistle',
    phases: { pre: 'Equipment check', live1: 'Officiate', live2: 'Officiate', post: 'Replay review' },
  },
  practice: {
    name: 'Practice',
    place: 'Practice court',
    group: 'Court',
    icon: '🎯',
    goal: 'Shooting rack, passing, defense and free-throw drills.',
    award: 'Skills Star',
    phases: { pre: 'Shootaround' },
    anytime: true,
  },
  assistant: {
    name: 'Team Assistant',
    place: 'Home bench',
    group: 'Bench & table',
    icon: '🧰',
    goal: 'Water, towels, ice and tape. Keep the team going.',
    award: 'Unsung Hero',
    phases: {
      setup: 'Racks and coolers',
      pre: 'Set up the bench',
      live1: 'Bench duty',
      half: 'Locker room',
      live2: 'Bench duty',
      post: 'Recovery and pack-down',
    },
  },
  clock: {
    name: 'Scorekeeper',
    place: 'Courtside, scorer’s table',
    group: 'Bench & table',
    icon: '⏱️',
    goal: 'Run the clocks and put every basket on the board.',
    award: 'Golden Stopwatch',
    phases: { setup: 'Wire the table', pre: 'Clock test', live1: 'Clock and score', live2: 'Clock and score' },
  },
  stats: {
    name: 'Statistician',
    place: 'Courtside, scorer’s table',
    group: 'Bench & table',
    icon: '📊',
    goal: 'Log every play: who did it, and what it was.',
    award: 'Numbers Award',
    phases: { setup: 'Set up the desk', live1: 'Log the game', half: 'Halftime sheets', live2: 'Log the game', post: 'Final box score' },
  },
  fan: {
    name: 'Fan',
    place: 'In the stands',
    group: 'Crowd & show',
    icon: '🙌',
    goal: 'Cheer, call it right, catch a shirt.',
    award: 'Superfan',
    phases: { pre: 'Courtside rounds', live1: 'Cheer', half: 'Fan contests', live2: 'Cheer', post: 'One last lap' },
  },
  couch: {
    name: 'Fan at Home',
    place: 'Your living room',
    group: 'Crowd & show',
    icon: '🛋️',
    goal: 'Host the watch party and don’t miss a big play.',
    award: 'Host of the Year',
    phases: { pre: 'Get the party ready', live1: 'Watch party', half: 'Halftime spread', live2: 'Watch party', post: 'Clean up' },
  },
  dj: {
    name: 'Arena DJ',
    place: 'Courtside, sound booth',
    group: 'Crowd & show',
    icon: '🎧',
    goal: 'Pull the right record at the right moment.',
    award: 'Crowd Maestro',
    phases: { setup: 'Speakers and levels', pre: 'Intro set', live1: 'Cue the crowd', half: 'Halftime set', live2: 'Cue the crowd' },
  },
  mascot: {
    name: 'Mascot',
    place: 'Baseline & fan zone',
    group: 'Crowd & show',
    icon: '🐻',
    goal: 'Dance, slap hands, trick shots at timeouts, fly off a trampoline.',
    award: 'Spirit Award',
    phases: { setup: 'Suit up', pre: 'Meet and greet', live1: 'Work the floor', half: 'Halftime act', live2: 'Work the floor' },
  },
  cheer: {
    name: 'Cheerleader',
    place: 'Sideline, with the squad',
    group: 'Crowd & show',
    icon: '📣',
    goal: 'Lead the squad: chants, stunts, the big routine.',
    award: 'Spirit Captain',
    phases: { setup: 'Mats and counts', pre: 'Stunt warm-up', live1: 'Sideline cheer', half: 'Halftime routine', live2: 'Sideline cheer' },
  },
  band: {
    name: 'Team Band',
    place: 'Event plaza, then the bandstand',
    group: 'Crowd & show',
    icon: '🥁',
    goal: 'Drum, march, and bring in the right section.',
    award: 'Golden Drumstick',
    phases: { setup: 'Load in', pre: 'Plaza show', live1: 'Stand tunes', half: 'Halftime march', live2: 'Stand tunes', post: 'Victory march' },
  },
  hype: {
    name: 'Hype Crew',
    place: 'All round the floor',
    group: 'Crowd & show',
    icon: '🚩',
    goal: 'Fire shirts, run the flag, hit a trick shot at the timeout.',
    award: 'Loudest in the House',
    phases: { setup: 'Load the cannons', pre: 'Load up', live1: 'Work the crowd', half: 'Halftime act', live2: 'Work the crowd' },
  },
  singer: {
    name: 'Singer and Performer',
    place: 'Center court',
    group: 'Crowd & show',
    icon: '🎤',
    goal: 'Sing the anthem, then own halftime: a song, or a tower of plates on your head.',
    award: 'Standing Ovation',
    phases: { setup: 'Sound check', pre: 'National anthem', half: 'Halftime show' },
  },
  broadcaster: {
    name: 'Broadcaster',
    place: 'Press box, level 3',
    group: 'Media',
    icon: '🎥',
    goal: 'Cut the live feeds like a pro director.',
    award: 'Broadcast Star',
    phases: { setup: 'Rig the cameras', pre: 'Camera crew', live1: 'Direct', half: 'Telestrator', live2: 'Direct', post: 'Highlight reel' },
  },
  photographer: {
    name: 'Photographer',
    place: 'Courtside, baseline',
    group: 'Media',
    icon: '📷',
    goal: 'Frame the play and catch the exact moment.',
    award: 'Photo of the Year',
    phases: { setup: 'Remote cameras', pre: 'Portraits', live1: 'Courtside photos', live2: 'Courtside photos', post: 'Front page' },
  },
  replay: {
    name: 'Replay Operator',
    place: 'Press box, level 3',
    group: 'Media',
    icon: '⏪',
    goal: 'Mark the big plays, then find the perfect frame.',
    award: 'Perfect Frame',
    phases: { setup: 'Rig extra angles', live1: 'Cut the tape', half: 'Telestrator', live2: 'Cut the tape', post: 'Officials’ review' },
  },
  jumbotron: {
    name: 'Jumbotron Operator',
    place: 'Press box, level 3',
    group: 'Media',
    icon: '📺',
    goal: 'The right thing on the big screen at the right time.',
    award: 'Big Screen Award',
    phases: { setup: 'Wire the big screen', live1: 'Run the big screen', live2: 'Run the big screen' },
  },
  concessions: {
    name: 'Concessions',
    place: 'Hoop City Eats, the biggest stand',
    group: 'Arena crew',
    icon: '🌭',
    goal: 'Cook, pour and serve before they walk.',
    award: 'Order Ace',
    phases: { setup: 'Open the stand', pre: 'Doors open', live1: 'Counter service', half: 'Halftime rush', live2: 'Last call' },
  },
  vendor: {
    name: 'Roving Vendor',
    place: 'Stands and concourses',
    group: 'Arena crew',
    icon: '🍿',
    goal: 'Take the food to them: aisles, rows and both concourses.',
    award: 'Golden tray',
    phases: { setup: 'Load the cart', pre: 'Concourse rounds', live1: 'Work the stands', half: 'Halftime crowd', live2: 'Work the stands' },
  },
  bartender: {
    name: 'Bartender',
    place: 'The Baseline, upper concourse',
    group: 'Arena crew',
    icon: '🍹',
    goal: 'Check ID, hand out wristbands, pour the right drink.',
    award: 'Perfect pour',
    phases: { pre: 'Set up the bar', live1: 'Behind the bar', half: 'Halftime rush', live2: 'Behind the bar', post: 'Close out' },
  },
  custodian: {
    name: 'Custodian',
    place: 'Concourses, restrooms, stands',
    group: 'Arena crew',
    icon: '🧹',
    goal: 'Sweep, mop, sort the trash and keep the restrooms ready.',
    award: 'Golden mop',
    phases: {
      setup: 'Shine the court',
      pre: 'Open it up clean',
      live1: 'Keep it spotless',
      half: 'Halftime rush',
      live2: 'Keep it spotless',
      post: 'Clean the bowl',
    },
  },
  logistics: {
    name: 'Logistics',
    place: 'Loading dock and everywhere',
    group: 'Arena crew',
    icon: '📦',
    goal: 'Load the hand truck, take the elevator, keep every stand stocked.',
    award: 'Right on time',
    phases: { pre: 'Morning trucks', live1: 'Restock run', half: 'Halftime restock', live2: 'Restock run', post: 'Collect the empties' },
  },
  maintenance: {
    name: 'Maintenance',
    place: 'Whole building',
    group: 'Arena crew',
    icon: '🔧',
    goal: 'Escalators, seats, lights and spills on every level.',
    award: 'Golden wrench',
    phases: { setup: 'Baskets and bolts', pre: 'Opening checks', live1: 'On call', half: 'Halftime calls', live2: 'On call', post: 'Lock-up checks' },
  },
  parking: {
    name: 'Parking Marshal',
    place: 'Arena lot',
    group: 'Arena crew',
    icon: '🚗',
    goal: 'Park arrivals, then clear the exit.',
    award: 'Traffic Master',
    phases: { pre: 'Arrivals', post: 'Exit traffic' },
  },
  store: {
    name: 'Team Store',
    place: 'The flagship store',
    group: 'Arena crew',
    icon: '👕',
    goal: 'Run the register, restock, and help people find things.',
    award: 'Merchandise MVP',
    phases: { setup: 'Open the shop', pre: 'Opening sales', half: 'Halftime sales', post: 'Game-day tees' },
  },
  tickets: {
    name: 'Ticket Sales',
    place: 'Box office',
    group: 'Arena crew',
    icon: '🎟️',
    goal: 'Get every group to the right seats.',
    award: 'Ticket Champion',
    phases: { setup: 'Open the windows', pre: 'Walk-up sales', live1: 'Late sales' },
  },
  usher: {
    name: 'Usher',
    place: 'Both decks and concourses',
    group: 'Arena crew',
    icon: '🔦',
    goal: 'Lead fans to their seats and sort out mix-ups.',
    award: 'Best Seat Award',
    phases: { setup: 'Programs and ropes', pre: 'Doors open', live1: 'Every aisle', half: 'Back to your seats', live2: 'Aisle watch' },
  },
  security: {
    name: 'Security',
    place: 'Gate and the whole building',
    group: 'Arena crew',
    icon: '🛡️',
    goal: 'Check guests, carry, lead and calm.',
    award: 'Safe Arena Award',
    phases: { setup: 'Sweep the building', pre: 'Gate screening', live1: 'Walk the beat', live2: 'Floor patrol', post: 'Safe exit' },
  },
  scout: {
    name: 'Recruiting Scout',
    place: 'Courtside and in the stands',
    group: 'Front office',
    icon: '🔎',
    goal: 'Watch three prospects, note what you really see, and grade them.',
    award: 'Diamond finder',
    phases: { pre: 'Pre-game workout', live1: 'Watch the prospects', half: 'Halftime drills', live2: 'Watch the prospects', post: 'File the report' },
  },
  gm: {
    name: 'General Manager',
    place: 'All over the building',
    group: 'Front office',
    icon: '💼',
    goal: 'Spend a small budget where it wins games.',
    award: 'Front Office MVP',
    phases: { pre: 'Walk the building', live1: 'Courtside scouting', half: 'Halftime rounds', live2: 'Courtside scouting', post: 'Roster review' },
  },
  marketing: {
    name: 'Marketing',
    place: 'All over the building',
    group: 'Front office',
    icon: '📣',
    goal: 'Banners, giveaways, clips and sponsors. Get people talking.',
    award: 'Campaign of the Year',
    phases: {
      setup: 'Towels and banners',
      pre: 'Launch the night',
      live1: 'Promo run',
      half: 'Sponsor showcase',
      live2: 'Promo run',
      post: 'Thank the fans',
    },
  },
  cfo: {
    name: 'CFO',
    place: 'Business office',
    group: 'Front office',
    icon: '💰',
    goal: 'Price food, parking, tickets and merch, and order the stock.',
    award: 'Executive of the night',
    phases: { pre: 'Set the prices', live1: 'Watch the market', half: 'Halftime rush', live2: 'Watch the market', post: 'Close the books' },
  },
  operations: {
    name: 'Arena Operations',
    place: 'Control room',
    group: 'Front office',
    icon: '🛰️',
    goal: 'Fix the building with your own hands.',
    award: 'Operations MVP',
    phases: {
      setup: 'Power up the building',
      pre: 'Building open',
      live1: 'Control room',
      half: 'Halftime turnover',
      live2: 'Control room',
      post: 'Clean-up',
    },
  },
};
// The crews on the home screen. Every job belongs to exactly one.
export const FAMILIES = [
  {
    k: 'court',
    name: 'On the court',
    icon: '🏀',
    c: '#ff6a2b',
    text: 'One player all night, the whole team, or the practice floor',
    jobs: ['player', 'team', 'practice'],
  },
  {
    k: 'bench',
    name: 'Bench & refs',
    icon: '📋',
    c: '#4f8fe8',
    text: 'Coach the team, call the game, keep the clock and the numbers',
    jobs: ['coach', 'referee', 'assistant', 'clock', 'stats'],
  },
  {
    k: 'show',
    name: 'Crowd & show',
    icon: '🎉',
    c: '#e5539a',
    text: 'Be a fan, or be the reason they are on their feet',
    jobs: ['mascot', 'dj', 'cheer', 'fan', 'band', 'hype', 'singer', 'couch'],
  },
  {
    k: 'food',
    name: 'Food & drink',
    icon: '🍔',
    c: '#f2b632',
    text: 'Grill, pour and carry: the crowd is hungry',
    jobs: ['concessions', 'vendor', 'bartender'],
  },
  {
    k: 'arena',
    name: 'Arena crew',
    icon: '🧹',
    c: '#35b39a',
    text: 'Doors, seats, parking, the team store and everything that breaks',
    jobs: ['security', 'usher', 'store', 'tickets', 'parking', 'custodian', 'maintenance', 'logistics'],
  },
  {
    k: 'media',
    name: 'Media',
    icon: '🎥',
    c: '#9a76f0',
    text: 'Cameras, replays, photos and the big screen',
    jobs: ['photographer', 'broadcaster', 'replay', 'jumbotron'],
  },
  {
    k: 'office',
    name: 'Front office',
    icon: '💼',
    c: '#93a4b8',
    text: 'Money, deals, scouting and running the building',
    jobs: ['gm', 'cfo', 'marketing', 'scout', 'operations'],
  },
  { k: 'intern', name: 'Go anywhere', icon: '🪪', c: '#ffd34d', text: 'Be the intern: walk the building and try any job you pass', jobs: ['intern'] },
];
for (const f of FAMILIES) for (const k of f.jobs) roles[k].group = f.name;
