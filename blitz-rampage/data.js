// League, rosters, formations and playbooks. No DOM or rendering in here.
// One team per state. The last field lists its stars as slot:name:number:tone. Every player is invented: keep real people out of here.
const rawTeams = [
  ['Alabama', 'Ironclads', 'AL', '#8e2b3a', '#d8d3c8', 92, 'QB:Thaddeus Stormcastle:15:4,R:Koa Hammerfall:38:0,X:Stellan Battlecreek:16:0,RE:Jethro Windermoor:90:0'],
  ['Alaska', 'Sled Dogs', 'AK', '#24508a', '#f0c24a', 76, 'RG:Viggo Mountjoy-Reyes:62:4,LG:Cassius Wolfsbane:75:4,DT:Orson Quickwater:93:4'],
  ['Arizona', 'Sidewinders', 'AZ', '#98483e', '#d7b280', 82, 'X:Fitz Jackdaw:17:1,SS:Sterling Mudgrave:43:4,LG:Rocco Bellwether-Knox:68:0,RE:Tavish Coldharbor:50:0'],
  ['Arkansas', 'Ozark Boars', 'AR', '#9a2f35', '#d9dcd8', 81, 'X:Atticus Yarrowby:10:4,R:Octavius Redfern-Cole:23:0,FS:Ezra Greatwood-Ames:21:0,LE:Ignatius Thunderly:82:0'],
  ['California', 'Goldrush', 'CA', '#2f5fa0', '#e6bd4f', 94, 'QB:Zeke Nightingdale:18:4,R:Lucius Flintridge:27:0,T:Xander Falconridge:82:5,SS:Ambrose Timberlane:48:2,LC:Percival Cannonade:21:0'],
  ['Colorado', 'Fourteeners', 'CO', '#be6332', '#263e57', 88, 'QB:Hollis Underbridge:1:4,R:Ulysses Northgate:27:4,X:Boone Cloudbreak:85:0'],
  ['Connecticut', 'Charter Oaks', 'CT', '#2f5a4a', '#c9d4d8', 80, 'QB:Maverick Brasswell:4:4,R:Evander Kestrelton:47:0,RE:Remy Coppermill:97:0'],
  ['Delaware', 'First Downs', 'DE', '#3a7ca0', '#e3c46a', 78, 'QB:Dashiell Bearclaw:1:4,DT:Leopold Pinegar:50:4,FS:Cormac Bricklane:29:0'],
  ['Florida', 'Reef Sharks', 'FL', '#1f8a8a', '#e0813f', 93, 'QB:Nash Rockhollow:19:4,R:Knox Kingfisher:27:0,X:Deacon Stagwell:84:0,ML:Rufus Coalbrook:55:0,LC:Kingston Fairweather:25:0,WL:Wilder Zeppelin:50:0'],
  ['Georgia', 'Peach Blitz', 'GA', '#b8402f', '#f0b27a', 91, 'QB:Ziggy Saltmarsh:7:0,R:Jericho Harborlight:37:0,X:Gideon Vandergrift:85:0,LC:Truett Overstreet-Vane:29:0'],
  ['Hawaii', 'Lava Kings', 'HI', '#a83428', '#2b2f36', 81, "QB:Lazarus Grimsworth:4:5,C:Quill Gunderstone:50:2,LT:Dutch Wagonwright:75:5,ML:Phineas Ravensworth:55:5"],
  ['Idaho', 'Spud Cannons', 'ID', '#b06a2c', '#2b4f8a', 78, 'QB:Colt Vossberg:17:4,RG:Bram Ottermoor:67:4,FS:Balthazar Dovecastle:2:4,ML:Magnus Ironquill:50:4'],
  ['Illinois', 'Bruisers', 'IL', '#25395c', '#cf7434', 86, 'QB:Thaddeus Lionsmane:16:4,R:Koa Duskwalker:70:4,T:Stellan Crowhurst:84:0,ML:Jethro Rattlesby:56:4'],
  ['Indiana', 'Pit Crew', 'IN', '#2f62a6', '#dfe6ea', 83, 'QB:Viggo Steelwater:18:4,Z:Cassius Silverhorn:80:0,LC:Orson Lockridge-Bell:20:0'],
  ['Iowa', 'Harvesters', 'IA', '#45472f', '#e6c23f', 82, 'QB:Fitz Tidewater:18:4,R:Sterling Gatecliff:39:0,T:Rocco Goldmantle:47:4,RT:Tavish Ashgrove:72:1'],
  ['Kansas', 'Twisters', 'KS', '#3f5f9e', '#d9574a', 84, 'QB:Atticus Truefletch:17:4,R:Octavius Killdeer:26:0,X:Ezra Oakenfield:80:4'],
  ['Kentucky', 'Thoroughbreds', 'KY', '#2b5fae', '#dfe3e6', 83, 'QB:Ignatius Pemberwick:2:0,R:Zeke Highwater:32:0,C:Lucius Holloway-Pike:69:0'],
  ['Louisiana', 'Brass Band', 'LA', '#6a4a9a', '#e4b93f', 92, 'QB:Xander Barleycorn:11:4,R:Ambrose Blackthistle:22:0,X:Percival Whitlocke-Rhys:18:1,FS:Hollis Proudfoot-Lane:26:0'],
  ['Maine', 'Lobstermen', 'ME', '#a83a36', '#3b5a7a', 76, 'R:Ulysses Frostwick:27:0,T:Boone Hawkspur:46:4,DT:Maverick Marblehurst:75:4,ML:Evander Emberlane:50:0'],
  ['Maryland', 'Crab Claws', 'MD', '#5d3f86', '#d9a441', 85, 'QB:Remy Drumgold:1:4,X:Dashiell Sandpiper:18:0,T:Leopold Longstride:80:0,SL:Cormac Tallowmere:52:0'],
  ['Massachusetts', 'Colonials', 'MA', '#2c4468', '#c2464a', 84, 'QB:Nash Moonraker:1:4,LE:Knox Boulderson:79:4,ML:Deacon Vandergrift:54:4'],
  ['Michigan', 'Assembly Line', 'MI', '#3a78b4', '#b9c2c9', 86, 'QB:Rufus Overstreet-Vane:4:4,R:Kingston Grimsworth:39:0,T:Wilder Gunderstone:89:0'],
  ['Minnesota', 'Northmen', 'MN', '#665189', '#dbc272', 85, 'R:Ziggy Wagonwright:8:4,Z:Jericho Ravensworth:15:4,C:Gideon Vossberg:71:4,DT:Truett Ottermoor:82:0'],
  ['Mississippi', 'Riverboats', 'MS', '#7a3142', '#d6c59a', 93, 'QB:Lazarus Dovecastle:9:4,R:Quill Ironquill:30:0,X:Dutch Lionsmane:83:0,DT:Phineas Duskwalker:95:0'],
  ['Missouri', 'Arch Kings', 'MO', '#b13b3a', '#e2b653', 91, 'QB:Colt Crowhurst:10:5,R:Bram Rattlesby:27:1,T:Balthazar Steelwater:80:4,LC:Magnus Silverhorn:26:4'],
  ['Montana', 'Big Sky Bison', 'MT', '#7a4a2e', '#d0c3a2', 76, 'QB:Thaddeus Lockridge-Bell:12:4,Z:Koa Tidewater:89:4,DT:Stellan Gatecliff:95:0'],
  ['Nebraska', 'Plainsmen', 'NE', '#b5322f', '#efe6d0', 84, 'QB:Jethro Goldmantle:1:4,R:Viggo Ashgrove:45:0,C:Cassius Truefletch:56:4,DT:Orson Killdeer:96:1'],
  ['Nevada', 'High Rollers', 'NV', '#2f343b', '#d4af4a', 81, 'QB:Fitz Oakenfield:16:0,R:Sterling Pemberwick:34:0,WL:Rocco Highwater:50:0'],
  ['New Hampshire', 'Granite Line', 'NH', '#4c5b66', '#cfe0e6', 76, 'QB:Tavish Holloway-Pike:14:4,T:Atticus Barleycorn:39:4,LC:Octavius Blackthistle:28:0,RC:Ezra Whitlocke-Rhys:20:0'],
  ['New Jersey', 'Turnpikes', 'NJ', '#2f6b4f', '#e8dc9a', 85, 'QB:Ignatius Proudfoot-Lane:1:4,R:Zeke Frostwick:36:1,X:Lucius Hawkspur:83:0'],
  ['New Mexico', 'Roadrunners', 'NM', '#2f8f93', '#d7653b', 78, 'R:Xander Marblehurst:49:0,X:Ambrose Emberlane:28:4,ML:Percival Drumgold:58:4'],
  ['New York', 'Skyscrapers', 'NY', '#2b54a0', '#e0633f', 88, 'QB:Hollis Sandpiper:11:4,R:Ulysses Longstride:38:0,T:Boone Tallowmere:80:4'],
  ['North Carolina', 'Flight', 'NC', '#3f93c4', '#1d2b3a', 85, 'QB:Maverick Moonraker:3:4,X:Evander Boulderson:86:0,RE:Remy Stormcastle:96:1'],
  ['North Dakota', 'Roughriders', 'ND', '#2f7a52', '#e0b93c', 78, 'QB:Dashiell Hammerfall:14:4,R:Leopold Battlecreek:45:4,T:Cormac Windermoor:49:4,LE:Nash Mountjoy-Reyes:96:4'],
  ['Ohio', 'Founders', 'OH', '#9a3530', '#b9bec2', 92, 'QB:Knox Wolfsbane:15:4,R:Deacon Quickwater:49:0,X:Rufus Jackdaw:85:0,ML:Kingston Mudgrave:54:4,LC:Wilder Bellwether-Knox:27:0'],
  ['Oklahoma', 'Drillers', 'OK', '#a8432f', '#e7d9b8', 88, 'QB:Ziggy Coldharbor:2:4,X:Jericho Yarrowby:85:4,RE:Gideon Redfern-Cole:69:0'],
  ['Oregon', 'Timberjacks', 'OR', '#2c6a43', '#e5d04a', 83, 'QB:Truett Greatwood-Ames:17:4,X:Lazarus Thunderly:22:0,DT:Quill Nightingdale:97:5'],
  ['Pennsylvania', 'Keystones', 'PA', '#3a3f45', '#e3b640', 94, 'QB:Dutch Flintridge:12:4,R:Phineas Falconridge:36:0,T:Colt Timberlane:83:4,WL:Bram Cannonade:54:4,DT:Balthazar Underbridge:95:0,LC:Magnus Northgate:27:0'],
  ['Rhode Island', 'Anchors', 'RI', '#2a6f95', '#e8e2cf', 76, 'LC:Thaddeus Cloudbreak:21:0,LE:Koa Brasswell:56:0,DT:Stellan Kestrelton:60:4'],
  ['South Carolina', 'Palmettos', 'SC', '#6a2340', '#d9b86a', 85, 'X:Jethro Coppermill:13:0,RE:Viggo Bearclaw:94:0,ML:Cassius Pinegar:58:0,LC:Orson Bricklane:20:0'],
  ['South Dakota', 'Monuments', 'SD', '#6d5a48', '#c7d2d8', 77, 'QB:Fitz Rockhollow:14:4,T:Sterling Kingfisher:82:4,WL:Rocco Stagwell:57:4'],
  ['Tennessee', 'Ridgebacks', 'TN', '#c86f28', '#3f5e7a', 86, 'R:Tavish Coalbrook:28:0,T:Atticus Fairweather:85:4,LE:Octavius Zeppelin:96:0'],
  ['Texas', 'Lone Stars', 'TX', '#1f3c68', '#c9d0d6', 94, 'QB:Ezra Saltmarsh:4:4,R:Ignatius Harborlight:30:0,X:Zeke Longstride:84:0,ML:Lucius Tallowmere:54:0,SL:Xander Moonraker:53:0'],
  ['Utah', 'Red Rocks', 'UT', '#b5452f', '#e7c3a0', 82, 'QB:Ambrose Boulderson:5:4,X:Percival Stormcastle:82:0,DT:Hollis Hammerfall:78:4,FS:Ulysses Battlecreek:37:4'],
  ['Vermont', 'Maple Hammers', 'VT', '#3d6b3f', '#d9863d', 76, 'LG:Boone Windermoor:72:4'],
  ['Virginia', 'Cavalry', 'VA', '#33426e', '#e08a3a', 90, 'QB:Maverick Mountjoy-Reyes:1:0,R:Evander Wolfsbane:25:0,RE:Remy Quickwater:73:0,SL:Dashiell Jackdaw:52:0,SS:Leopold Mudgrave:34:0'],
  ['Washington', 'Rainmakers', 'WA', '#2b5570', '#86c06a', 87, 'QB:Cormac Bellwether-Knox:5:0,R:Nash Coldharbor:23:0,X:Knox Yarrowby:16:4,ML:Deacon Redfern-Cole:57:0'],
  ['West Virginia', 'Coal Miners', 'WV', '#24303f', '#e6b532', 82, 'QB:Rufus Greatwood-Ames:19:4,X:Kingston Thunderly:89:0,ML:Wilder Nightingdale:76:4'],
  ['Wisconsin', 'Tundra', 'WI', '#2f6044', '#edc23c', 88, 'QB:Ziggy Flintridge:2:4,C:Jericho Falconridge:56:4,LT:Gideon Timberlane:78:4,RE:Truett Cannonade:95:4'],
  ['Wyoming', 'Broncbusters', 'WY', '#6b4b2a', '#e5bd47', 79, 'QB:Lazarus Underbridge:10:4,T:Quill Northgate:88:4,WL:Dutch Cloudbreak:50:4'],
];
// The first league had 32 city teams. Old saves store positions in that list: abbreviations for history, states for settings.
export const LEGACY = ['AZ', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'DEN', 'CIN', 'CLE', 'DAL', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC', 'LV', 'LAG', 'LAS', 'MIA', 'MIN', 'NE', 'NO', 'NYM', 'NYA', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS'];
const LEGACY_STATE = ['AZ', 'GA', 'MD', 'NY', 'NC', 'IL', 'CO', 'OH', 'OH', 'TX', 'MI', 'WI', 'TX', 'IN', 'FL', 'MO', 'NV', 'CA', 'CA', 'FL', 'MN', 'MA', 'LA', 'NY', 'NJ', 'PA', 'PA', 'WA', 'CA', 'FL', 'TN', 'VA'];
export const fromLegacy = i => Math.max(0, rawTeams.findIndex(t => t[2] === LEGACY_STATE[i]));
const first = ['Miles', 'Jorah', 'Darrow', 'Colby', 'Adriel', 'Marcellus', 'Isandro', 'Jalcott', 'Camber', 'Eliot', 'Trove', 'Nolan', 'Rafe', 'Dantrell', 'Theo', 'Calder', 'Malachi', 'Oswin', 'Devlin', 'Kieran', 'Kaden', 'Anders', 'Tanner', 'Ashby', 'Micah', 'Weston', 'Tobiah', 'Cyrus', 'Roman', 'Zane', 'Emmett', 'Silas'];
const last = ['Haywick', 'Brookhollow', 'Carterell', 'Reedsmith', 'Bannockburn', 'Mercerby', 'Wardlow-Finch', 'Fosterling', 'Banksia', 'Crossfell', 'Wildermere', 'Ellsmoor', 'Bishopric', 'Hartsong', 'Suttonby', 'Knoxley', 'Wellspring', 'Halewick', 'Riversend', 'Pricewell', 'Parkhollow', 'Huntsgrove', 'Rowanby', 'Stonewick', 'Fieldgate', 'Reynoldby', 'Griffindale', 'Colemere', 'Dawnsby', 'Vancourt', 'Maddoway', 'Grantley'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const HALF_W = 26.667;

// 22 starters: offence 0-10, defence 11-21. 7-a-side uses a subset of the same roster.
export const SLOTS = ['QB', 'R', 'X', 'Z', 'Y', 'T', 'C', 'LG', 'RG', 'LT', 'RT', 'LE', 'RE', 'DT', 'NT', 'ML', 'WL', 'SL', 'LC', 'RC', 'FS', 'SS'];
const ROLE = { QB: 'QB', R: 'RB', X: 'WR', Z: 'WR', Y: 'WR', T: 'TE', C: 'OL', LG: 'OL', RG: 'OL', LT: 'OL', RT: 'OL', LE: 'DL', RE: 'DL', DT: 'DL', NT: 'DL', ML: 'LB', WL: 'LB', SL: 'LB', LC: 'CB', RC: 'CB', FS: 'S', SS: 'S' };
// Numbers a position really wears, in the order a programme hands them out. Nobody shares one.
const run = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), NUMBERS = { QB: run(1, 19), RB: [...run(20, 39), ...run(1, 9)], WR: [...run(80, 89), ...run(10, 19), ...run(1, 9)], TE: [...run(80, 89), ...run(40, 49)], C: run(50, 69), G: run(60, 79), T: run(70, 79), DE: run(90, 99), DT: [...run(90, 99), ...run(70, 79)], LB: [...run(50, 59), ...run(40, 49)], CB: run(20, 39), S: run(20, 49) };
const WEARS = { QB: 'QB', R: 'RB', X: 'WR', Z: 'WR', Y: 'WR', T: 'TE', C: 'C', LG: 'G', RG: 'G', LT: 'T', RT: 'T', LE: 'DE', RE: 'DE', DT: 'DT', NT: 'DT', ML: 'LB', WL: 'LB', SL: 'LB', LC: 'CB', RC: 'CB', FS: 'S', SS: 'S' };
export const wears = slot => NUMBERS[WEARS[slot]];
function numbers(stars, i) { // stars pick first and keep their own number when it suits the position
  const used = new Set(), out = {}, give = (slot, want, k) => { const l = wears(slot), main = l.slice(0, 20); let n = l.includes(want) && !used.has(want) ? want : main[k % main.length]; while (used.has(n)) n = l[(l.indexOf(n) + 1) % l.length]; used.add(n); out[slot] = n; };
  for (const s of SLOTS) if (stars[s]) give(s, stars[s].num, stars[s].num * 7 + i); SLOTS.forEach((s, j) => { if (!stars[s]) give(s, -1, i * 7 + j * 5); }); return out;
}
export const LINEUP = {
  7: { off: ['QB', 'R', 'X', 'Z', 'Y', 'LG', 'RG'], def: ['LE', 'RE', 'ML', 'WL', 'LC', 'RC', 'FS'] },
  11: { off: ['QB', 'R', 'X', 'Z', 'Y', 'T', 'C', 'LG', 'RG', 'LT', 'RT'], def: ['LE', 'RE', 'DT', 'NT', 'ML', 'WL', 'SL', 'LC', 'RC', 'FS', 'SS'] },
  8: { off: ['QB', 'R', 'X', 'Z', 'Y', 'C', 'LG', 'RG'], def: ['LE', 'RE', 'NT', 'ML', 'WL', 'LC', 'RC', 'FS'] },
  6: { off: ['QB', 'R', 'X', 'Z', 'Y', 'C'], def: ['DT', 'ML', 'WL', 'LC', 'RC', 'FS'] },
  5: { off: ['QB', 'R', 'X', 'Z', 'C'], def: ['DT', 'ML', 'LC', 'RC', 'FS'] },
};
function roster(t, i) {
  const stars = Object.fromEntries(t[6].split(',').map(e => { const [slot, name, num, skin] = e.split(':'); return [slot, { name, num: +num, skin: +skin }]; })), nums = numbers(stars, i);
  return SLOTS.map((slot, j) => {
    const role = ROLE[slot], star = stars[slot], base = star ? Math.max(t[5], 88) + 4 : t[5] + (i * 37 + j * 17 + 11) % 13 - 6;
    const v = n => clamp(base + n, 55, 99), is = (...r) => r.includes(role);
    return {
      id: j, slot, role, num: nums[slot], star: !!star, name: star?.name || first[(i * 3 + j * 7) % 32] + ' ' + last[(i * 9 + j * 3 + 5) % 32], ovr: v(0),
      speed: v(is('WR', 'CB') ? 9 : is('RB', 'S') ? 7 : is('OL', 'DL') ? -14 : is('LB', 'TE') ? -1 : -3),
      strength: v(is('OL', 'DL') ? 8 : is('LB', 'TE') ? 3 : -6), agility: v(is('RB', 'WR', 'CB') ? 7 : is('OL', 'DL') ? -12 : 0),
      throwing: v(is('QB') ? 8 : -18), catching: v(is('WR') ? 8 : is('TE', 'RB') ? 3 : is('CB', 'S') ? -4 : -18), carrying: v(is('RB') ? 8 : is('WR', 'TE') ? 0 : -6),
      blocking: v(is('OL') ? 8 : is('TE') ? 2 : -10), tackling: v(is('LB', 'S') ? 7 : is('DL') ? 5 : is('CB') ? 0 : -14), coverage: v(is('CB') ? 8 : is('S') ? 6 : is('LB') ? -2 : -16),
      kicking: v(2), skin: star ? star.skin : (i * 5 + j * 11) % 6,
    };
  });
}
// How big a name each programme is: stars, standing and invented league titles, from the team rating
const prestige = (o, i) => { const k = o >= 92 ? 5 : o >= 88 ? 4 : o >= 83 ? 3 : o >= 79 ? 2 : 1; return { stars: k, rank: ['', 'Underdog', 'Up and coming', 'Contender', 'Powerhouse', 'Dynasty'][k], titles: [0, 0, i % 2, 1 + i % 3, 3 + i % 3, 6 + i % 6][k] }; };
export const honours = t => t.prestige.rank + (t.prestige.titles ? ` · ${t.prestige.titles} title${t.prestige.titles > 1 ? 's' : ''}` : '');
export const teams = rawTeams.map((t, i) => ({ id: i, city: t[0], name: t[1], abbr: t[2], color: t[3], accent: t[4], ovr: t[5], prestige: prestige(t[5], i), roster: roster(t, i) }));

// Formation offsets from the ball: [x, z], z negative = backfield.
const LINE = { C: [0, -.75], LG: [-1.35, -.9], RG: [1.35, -.9], LT: [-2.75, -1.1], RT: [2.75, -1.1] };
const LINES = { 8: { C: [0, -.75], LG: [-1.35, -.9], RG: [1.35, -.9] }, 6: { C: [0, -.75] }, 5: { C: [0, -.75] } }, LINE7 = { LG: [-.85, -.8], RG: [.85, -.8] };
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
  const f = { ...FORMS[name], ...(mode === 7 ? LINE7 : LINES[mode] || LINE) }, o = {}, on = LINEUP[mode]?.off; if (mode < 11 && name === 'bone') f.Y = [0, -4.4];
  for (const k in f) if (!on || on.includes(k)) o[k] = [f[k][0] * (flip ? -1 : 1), f[k][1]];
  return o;
}

// Plays a side this small can run: every man the play needs has to be on the field.
export const fits = (p, mode) => { const on = LINEUP[mode].off, m = mode < 11 && p.mesh7 || p.mesh; return (!m || on.includes(m)) && (!p.pitch || on.includes(p.pitch)); };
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
