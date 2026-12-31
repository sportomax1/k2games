// League, rosters, formations and playbooks. No DOM or rendering in here.
// One team per state. The last field lists real players tied to the state (born, raised, college or pro) as slot:name:number:tone.
const rawTeams = [
  ['Alabama', 'Ironclads', 'AL', '#8e2b3a', '#d8d3c8', 92, 'QB:Ken Stabler:12:4,R:Bo Jackson:34:0,X:Julio Jones:11:0,RE:DeMarcus Ware:94:0'],
  ['Alaska', 'Sled Dogs', 'AK', '#24508a', '#f0c24a', 76, 'RG:Mark Schlereth:69:4,LG:Daryn Colledge:71:4,DT:Travis Hall:98:4'],
  ['Arizona', 'Sidewinders', 'AZ', '#98483e', '#d7b280', 82, 'X:Larry Fitzgerald:11:1,SS:Pat Tillman:40:4,LG:Randall McDaniel:64:0,RE:Terrell Suggs:55:0'],
  ['Arkansas', 'Ozark Boars', 'AR', '#9a2f35', '#d9dcd8', 81, 'X:Don Hutson:14:4,R:Darren McFadden:20:0,FS:Steve Atwater:27:0,LE:Willie Davis:87:0'],
  ['California', 'Goldrush', 'CA', '#2f5fa0', '#e6bd4f', 94, 'QB:Tom Brady:12:4,R:Marshawn Lynch:24:0,T:Tony Gonzalez:88:5,SS:Troy Polamalu:43:2,LC:Richard Sherman:25:0'],
  ['Colorado', 'Fourteeners', 'CO', '#be6332', '#263e57', 88, 'QB:John Elway:7:4,R:Christian McCaffrey:23:4,X:Rod Smith:80:0'],
  ['Connecticut', 'Charter Oaks', 'CT', '#2f5a4a', '#c9d4d8', 80, 'QB:Steve Young:8:4,R:Floyd Little:44:0,RE:Dwight Freeney:93:0'],
  ['Delaware', 'First Downs', 'DE', '#3a7ca0', '#e3c46a', 78, 'QB:Joe Flacco:5:4,DT:Randy White:54:4,FS:Darnell Savage:26:0'],
  ['Florida', 'Reef Sharks', 'FL', '#1f8a8a', '#e0813f', 93, 'QB:Tim Tebow:15:4,R:Emmitt Smith:22:0,X:Michael Irvin:88:0,ML:Ray Lewis:52:0,LC:Deion Sanders:21:0,WL:Derrick Brooks:55:0'],
  ['Georgia', 'Peach Blitz', 'GA', '#b8402f', '#f0b27a', 91, 'QB:Cam Newton:1:0,R:Herschel Walker:34:0,X:Calvin Johnson:81:0,LC:Champ Bailey:24:0'],
  ['Hawaii', 'Lava Kings', 'HI', '#a83428', '#2b2f36', 81, "QB:Marcus Mariota:8:5,C:Olin Kreutz:57:2,LT:Mark Tuinei:71:5,ML:Manti Te'o:50:5"],
  ['Idaho', 'Spud Cannons', 'ID', '#b06a2c', '#2b4f8a', 78, 'QB:Kellen Moore:11:4,RG:Jerry Kramer:64:4,FS:Larry Wilson:8:4,ML:Leighton Vander Esch:55:4'],
  ['Illinois', 'Bruisers', 'IL', '#25395c', '#cf7434', 86, 'QB:Jimmy Garoppolo:10:4,R:Red Grange:77:4,T:Kellen Winslow:80:0,ML:Dick Butkus:51:4'],
  ['Indiana', 'Pit Crew', 'IN', '#2f62a6', '#dfe6ea', 83, 'QB:Bob Griese:12:4,Z:Reggie Wayne:87:0,LC:Rod Woodson:26:0'],
  ['Iowa', 'Harvesters', 'IA', '#45472f', '#e6c23f', 82, 'QB:Kurt Warner:13:4,R:Roger Craig:33:0,T:Dallas Clark:44:4,RT:Tristan Wirfs:78:1'],
  ['Kansas', 'Twisters', 'KS', '#3f5f9e', '#d9574a', 84, 'QB:Lynn Dickey:12:4,R:Barry Sanders:20:0,X:Jordy Nelson:87:4'],
  ['Kentucky', 'Thoroughbreds', 'KY', '#2b5fae', '#dfe3e6', 83, 'QB:Lamar Jackson:8:0,R:Shaun Alexander:37:0,C:Dermontti Dawson:63:0'],
  ['Louisiana', 'Brass Band', 'LA', '#6a4a9a', '#e4b93f', 92, 'QB:Peyton Manning:18:4,R:Marshall Faulk:28:0,X:Odell Beckham Jr.:13:1,FS:Ed Reed:20:0'],
  ['Maine', 'Lobstermen', 'ME', '#a83a36', '#3b5a7a', 76, 'R:Montell Owens:24:0,T:Patrick Ricard:42:4,DT:Mike DeVito:70:4,ML:Stephen Cooper:54:0'],
  ['Maryland', 'Crab Claws', 'MD', '#5d3f86', '#d9a441', 85, 'QB:Boomer Esiason:7:4,X:Stefon Diggs:14:0,T:Vernon Davis:85:0,SL:Shawne Merriman:56:0'],
  ['Massachusetts', 'Colonials', 'MA', '#2c4468', '#c2464a', 84, 'QB:Doug Flutie:7:4,LE:Howie Long:75:4,ML:Luke Kuechly:59:4'],
  ['Michigan', 'Assembly Line', 'MI', '#3a78b4', '#b9c2c9', 86, 'QB:Kirk Cousins:8:4,R:Jerome Bettis:36:0,T:Antonio Gates:85:0'],
  ['Minnesota', 'Northmen', 'MN', '#665189', '#dbc272', 85, 'R:Bronko Nagurski:3:4,Z:Adam Thielen:19:4,C:Matt Birk:78:4,DT:Alan Page:88:0'],
  ['Mississippi', 'Riverboats', 'MS', '#7a3142', '#d6c59a', 93, 'QB:Brett Favre:4:4,R:Walter Payton:34:0,X:Jerry Rice:80:0,DT:Fletcher Cox:91:0'],
  ['Missouri', 'Arch Kings', 'MO', '#b13b3a', '#e2b653', 91, 'QB:Patrick Mahomes:15:5,R:Ezekiel Elliott:21:1,T:Travis Kelce:87:4,LC:Roger Wehrli:22:4'],
  ['Montana', 'Big Sky Bison', 'MT', '#7a4a2e', '#d0c3a2', 76, 'QB:Brock Osweiler:17:4,Z:Marc Mariani:83:4,DT:Dwan Edwards:92:0'],
  ['Nebraska', 'Plainsmen', 'NE', '#b5322f', '#efe6d0', 84, 'QB:Eric Crouch:7:4,R:Gale Sayers:40:0,C:Dave Rimington:50:4,DT:Ndamukong Suh:93:1'],
  ['Nevada', 'High Rollers', 'NV', '#2f343b', '#d4af4a', 81, 'QB:Randall Cunningham:12:0,R:Steven Jackson:39:0,WL:Brandon Marshall:54:0'],
  ['New Hampshire', 'Granite Line', 'NH', '#4c5b66', '#cfe0e6', 76, 'QB:Greg Landry:11:4,T:Dan Kreider:35:4,LC:Jerry Azumah:23:0,RC:Corey Graham:24:0'],
  ['New Jersey', 'Turnpikes', 'NJ', '#2f6b4f', '#e8dc9a', 85, 'QB:Joe Theismann:7:4,R:Franco Harris:32:1,X:Drew Pearson:88:0'],
  ['New Mexico', 'Roadrunners', 'NM', '#2f8f93', '#d7653b', 78, 'R:Don Perkins:43:0,X:Tommy McDonald:25:4,ML:Brian Urlacher:54:4'],
  ['New York', 'Skyscrapers', 'NY', '#2b54a0', '#e0633f', 88, 'QB:Vinny Testaverde:16:4,R:Jim Brown:32:0,T:Rob Gronkowski:87:4'],
  ['North Carolina', 'Flight', 'NC', '#3f93c4', '#1d2b3a', 85, 'QB:Sonny Jurgensen:9:4,X:Torry Holt:81:0,RE:Julius Peppers:90:1'],
  ['North Dakota', 'Roughriders', 'ND', '#2f7a52', '#e0b93c', 78, 'QB:Carson Wentz:11:4,R:Dave Osborn:41:4,T:Pete Retzlaff:44:4,LE:Phil Hansen:90:4'],
  ['Ohio', 'Founders', 'OH', '#9a3530', '#b9bec2', 92, 'QB:Roger Staubach:12:4,R:Archie Griffin:45:0,X:Cris Carter:80:0,ML:Jack Lambert:58:4,LC:Charles Woodson:24:0'],
  ['Oklahoma', 'Drillers', 'OK', '#a8432f', '#e7d9b8', 88, 'QB:Troy Aikman:8:4,X:Steve Largent:80:4,RE:Lee Roy Selmon:63:0'],
  ['Oregon', 'Timberjacks', 'OR', '#2c6a43', '#e5d04a', 83, 'QB:Dan Fouts:14:4,X:Ahmad Rashad:28:0,DT:Haloti Ngata:92:5'],
  ['Pennsylvania', 'Keystones', 'PA', '#3a3f45', '#e3b640', 94, 'QB:Joe Montana:16:4,R:Tony Dorsett:33:0,T:Mike Ditka:89:4,WL:Jack Ham:59:4,DT:Aaron Donald:99:0,LC:Darrelle Revis:24:0'],
  ['Rhode Island', 'Anchors', 'RI', '#2a6f95', '#e8e2cf', 76, 'LC:Will Blackmon:27:0,LE:Kwity Paye:51:0,DT:Steve Furness:64:4'],
  ['South Carolina', 'Palmettos', 'SC', '#6a2340', '#d9b86a', 85, 'X:DeAndre Hopkins:10:0,RE:Jadeveon Clowney:90:0,ML:Harry Carson:53:0,LC:Stephon Gilmore:24:0'],
  ['South Dakota', 'Monuments', 'SD', '#6d5a48', '#c7d2d8', 77, 'QB:Norm Van Brocklin:11:4,T:Dallas Goedert:88:4,WL:Chad Greenway:52:4'],
  ['Tennessee', 'Ridgebacks', 'TN', '#c86f28', '#3f5e7a', 86, 'R:Derrick Henry:22:0,T:Jason Witten:82:4,LE:Reggie White:92:0'],
  ['Texas', 'Lone Stars', 'TX', '#1f3c68', '#c9d0d6', 94, 'QB:Drew Brees:9:4,R:Earl Campbell:34:0,X:Tim Brown:81:0,ML:Mike Singletary:50:0,SL:Von Miller:58:0'],
  ['Utah', 'Red Rocks', 'UT', '#b5452f', '#e7c3a0', 82, 'QB:Jim McMahon:9:4,X:Steve Smith Sr.:89:0,DT:Merlin Olsen:74:4,FS:Eric Weddle:32:4'],
  ['Vermont', 'Maple Hammers', 'VT', '#3d6b3f', '#d9863d', 76, 'LG:Steve Wisniewski:76:4'],
  ['Virginia', 'Cavalry', 'VA', '#33426e', '#e08a3a', 90, 'QB:Michael Vick:7:0,R:Tiki Barber:21:0,RE:Bruce Smith:78:0,SL:Lawrence Taylor:56:0,SS:Kam Chancellor:31:0'],
  ['Washington', 'Rainmakers', 'WA', '#2b5570', '#86c06a', 87, 'QB:Warren Moon:1:0,R:Corey Dillon:28:0,X:Cooper Kupp:10:4,ML:Bobby Wagner:54:0'],
  ['West Virginia', 'Coal Miners', 'WV', '#24303f', '#e6b532', 82, 'QB:Jeff Hostetler:15:4,X:Randy Moss:84:0,ML:Sam Huff:70:4'],
  ['Wisconsin', 'Tundra', 'WI', '#2f6044', '#edc23c', 88, 'QB:Tony Romo:9:4,C:Mike Webster:52:4,LT:Joe Thomas:73:4,RE:J.J. Watt:99:4'],
  ['Wyoming', 'Broncbusters', 'WY', '#6b4b2a', '#e5bd47', 79, 'QB:Josh Allen:17:4,T:Jay Novacek:84:4,WL:Logan Wilson:55:4'],
];
// The first league had 32 city teams. Old saves store positions in that list: abbreviations for history, states for settings.
export const LEGACY = ['AZ', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'DEN', 'CIN', 'CLE', 'DAL', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC', 'LV', 'LAG', 'LAS', 'MIA', 'MIN', 'NE', 'NO', 'NYM', 'NYA', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS'];
const LEGACY_STATE = ['AZ', 'GA', 'MD', 'NY', 'NC', 'IL', 'CO', 'OH', 'OH', 'TX', 'MI', 'WI', 'TX', 'IN', 'FL', 'MO', 'NV', 'CA', 'CA', 'FL', 'MN', 'MA', 'LA', 'NY', 'NJ', 'PA', 'PA', 'WA', 'CA', 'FL', 'TN', 'VA'];
export const fromLegacy = i => Math.max(0, rawTeams.findIndex(t => t[2] === LEGACY_STATE[i]));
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
  const stars = Object.fromEntries(t[6].split(',').map(e => { const [slot, name, num, skin] = e.split(':'); return [slot, { name, num: +num, skin: +skin }]; })), used = new Set(Object.values(stars).map(s => s.num));
  return SLOTS.map((slot, j) => {
    const role = ROLE[slot], star = stars[slot], base = star ? Math.max(t[5], 88) + 4 : t[5] + (i * 37 + j * 17 + 11) % 13 - 6;
    let num = star ? star.num : (NUMS[j] + (i * 7 + j * 3) % 5) % 100; if (!star) while (used.has(num)) num = (num + 1) % 100; used.add(num);
    const v = n => clamp(base + n, 55, 99), is = (...r) => r.includes(role);
    return {
      id: j, slot, role, num, star: !!star, name: star?.name || first[(i * 3 + j * 7) % 32] + ' ' + last[(i * 9 + j * 3 + 5) % 32], ovr: v(0),
      speed: v(is('WR', 'CB') ? 9 : is('RB', 'S') ? 7 : is('OL', 'DL') ? -14 : is('LB', 'TE') ? -1 : -3),
      strength: v(is('OL', 'DL') ? 8 : is('LB', 'TE') ? 3 : -6), agility: v(is('RB', 'WR', 'CB') ? 7 : is('OL', 'DL') ? -12 : 0),
      throwing: v(is('QB') ? 8 : -18), catching: v(is('WR') ? 8 : is('TE', 'RB') ? 3 : is('CB', 'S') ? -4 : -18), carrying: v(is('RB') ? 8 : is('WR', 'TE') ? 0 : -6),
      blocking: v(is('OL') ? 8 : is('TE') ? 2 : -10), tackling: v(is('LB', 'S') ? 7 : is('DL') ? 5 : is('CB') ? 0 : -14), coverage: v(is('CB') ? 8 : is('S') ? 6 : is('LB') ? -2 : -16),
      kicking: v(2), skin: star ? star.skin : (i * 5 + j * 11) % 6,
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
