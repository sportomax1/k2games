// Every club's history, hung from the roof: championship banners on one side of the
// scoreboard, the retired numbers of its Hall of Famers on the other. Nobody here is real.
import * as T from 'three';
import { teams, abbr, city, nick, logo, seeded } from './data.js';
import { cv, ctex, css, FONT } from './arena.js';
import { shade } from './human.js';

// number, name, position, what they are remembered for
const HALL = {
  CA: [
    [8, 'Emmett Sunset', 'SG', 'Four rings, one jumper'],
    [21, 'Gil Redwood', 'C', 'Never lost a jump ball'],
    [42, 'Cruz Pacifica', 'SF', 'Owned the fourth quarter'],
    [11, 'Dashiell Marlow', 'PG', 'The no-look years'],
    [50, 'Otis Bigsur', 'PF', '20,000 rebounds'],
  ],
  MA: [
    [17, 'Patrick Harborview', 'SF', 'Eight straight finals'],
    [14, 'Cormac Beacon', 'PG', 'Stole the inbound'],
    [44, 'Silas Bunker', 'C', 'The wall on the parquet'],
    [22, 'Tobias Fenway', 'SG', 'Sixth man, first out'],
    [31, 'Augie Quincy', 'PF', 'Ironman, 900 in a row'],
  ],
  IL: [
    [45, 'Royce Wacker', 'SG', 'Six for six'],
    [3, 'Dom Halsted', 'PG', 'South side to center court'],
    [10, 'Lazar Lakeshore', 'SF', 'Did everything twice'],
    [55, 'Big Walt Cicero', 'C', 'Set every screen'],
  ],
  NY: [
    [19, 'Wallace Bleecker', 'PG', 'Fur coats and floaters'],
    [30, 'Bernie Flatbush', 'SF', '60 on a sore ankle'],
    [4, 'Roosevelt Hudson', 'C', 'Limped out and won'],
    [12, 'Sonny Delancey', 'SG', 'Never met a bad shot'],
  ],
  TX: [
    [20, 'Clay Brazos', 'PF', 'Off the glass, always'],
    [13, 'Hollis Pecos', 'C', 'Block party'],
    [9, 'Marco Laredo', 'PG', 'Behind the back in traffic'],
    [1, 'Dallas Whitlock', 'SG', '13 points in 33 seconds'],
  ],
  FL: [
    [13, 'Rey Biscayne', 'C', 'Protected the bay'],
    [5, 'Marlon Keys', 'SG', 'Corner three, game seven'],
    [40, 'Augustus Glade', 'PF', 'Three titles, zero days off'],
    [22, 'Coral Jennings', 'SF', 'Heat check, every check'],
  ],
  PA: [
    [6, 'Julian Broad', 'SF', 'Walked on air'],
    [3, 'Allie Passyunk', 'PG', 'Small guard, big step'],
    [31, 'Wendell Schuyl', 'C', 'One hundred, on a Friday'],
    [24, 'Bobby Liberty', 'PF', 'Never took a night off'],
  ],
  MI: [
    [11, 'Isaac Woodward', 'PG', '25 in a quarter, one ankle'],
    [4, 'Joe Fisher', 'SG', 'Quiet killer'],
    [40, 'Bill Lambeau', 'C', 'Booed in 27 cities'],
    [32, 'Rip Corktown', 'SG', 'Ran every defender tired'],
  ],
  OH: [
    [22, 'Larry Erie', 'PF', 'Kept the lights on'],
    [7, 'Miles Cuyahoga', 'SG', 'The Shot, the other way'],
    [43, 'Brad Buckeye', 'C', 'Passed like a guard'],
  ],
  GA: [
    [21, 'Nique Peachtree', 'SF', 'Windmills after dark'],
    [9, 'Bob Piedmont', 'PF', 'Fifty to win it'],
    [55, 'Dike Marietta', 'C', 'Finger wag, patent pending'],
  ],
  CO: [
    [33, 'Dave Skyline', 'SF', 'Seventy-three, thin air'],
    [44, 'Issel Boulder', 'C', 'The gap-tooth grin'],
    [2, 'Alex Aspen', 'SG', 'Eight thousand and change'],
  ],
  UT: [
    [12, 'John Wasatch', 'PG', '15,000 assists, short shorts'],
    [32, 'Carl Moab', 'PF', 'Never missed the mail'],
    [53, 'Mark Zion', 'C', 'Eleven blocks, one half'],
  ],
  AZ: [
    [13, 'Steve Mesa', 'PG', 'Seven seconds or less'],
    [34, 'Chuck Sonora', 'PF', 'Rebounds and opinions'],
    [9, 'Dan Saguaro', 'SG', 'Left-handed and lethal'],
  ],
  WI: [
    [33, 'Kareem Kenosha', 'C', 'The sky hook, first draft'],
    [1, 'Oscar Racine', 'PG', 'A triple-double year'],
    [10, 'Bob Dells', 'PF', 'Left foot, right hand'],
  ],
  OR: [
    [22, 'Clyde Hood', 'SG', 'Glided, never ran'],
    [32, 'Bill Tillamook', 'C', 'One perfect spring'],
    [30, 'Terry Willamette', 'PG', 'Called his own shot'],
  ],
  WA: [
    [20, 'Gary Tacoma', 'PG', 'Talked, then took it'],
    [40, 'Shawn Olympic', 'PF', 'Broke two rims'],
    [24, 'Spencer Puget', 'SG', 'Six years, no headlines'],
  ],
  IN: [
    [31, 'Reggie Speedway', 'SG', 'Eight points, nine seconds'],
    [35, 'Roger Wabash', 'SF', 'Hoosier hang time'],
    [30, 'George Vincennes', 'PF', 'Won it in two leagues'],
  ],
  TN: [
    [50, 'Zeke Beale', 'PF', 'Grit, then grind'],
    [9, 'Tony Delta', 'SG', 'First team all-defense'],
    [33, 'Marc Riverside', 'C', 'High-post maestro'],
  ],
  OK: [
    [4, 'Nick Redbud', 'PF', 'Took every charge'],
    [22, 'Will Tulsa', 'PG', 'Plaid shirt, full speed'],
  ],
  NC: [
    [30, 'Dell Uptown', 'SG', 'Off the bench, on fire'],
    [1, 'Tyrone Hornet-Lane', 'PG', 'Five foot three'],
    [33, 'Alonzo Catawba', 'C', 'Shot from the top, fell down'],
  ],
  LA: [
    [7, 'Pete Bourbon', 'SG', 'Floppy socks, 68 points'],
    [3, 'Chris Magnolia', 'PG', 'Point god of the bayou'],
  ],
  MN: [
    [21, 'Kevin Superior', 'PF', 'Yelled at the stanchion'],
    [2, 'Malcolm Iron-Range', 'SG', 'For a friend'],
  ],
  NJ: [
    [5, 'Jason Turnpike', 'PG', 'Two finals, no jumper'],
    [3, 'Drazen Hoboken', 'SG', 'First one in the gym'],
  ],
};
const FIRST = 'Walter Hank Earl Dee Otis Clarence Rosco Vernon Lonnie Cliff Artis Cedric Monte Duke Mabel Loretta'.split(' '),
  LAST = 'Ridgeway Calloway Tillery Hargrove Pickett Langford Mayfield Sutter Beaumont Ashby Kingsley Drummond'.split(' '),
  WHY = [
    'Thirty a night, all winter',
    'Played both ends',
    'Last shot, every time',
    'Taught the town to rebound',
    'Never fouled out',
    'Captain for ten years',
    'Rings and bad knees',
  ],
  POS = ['PG', 'SG', 'SF', 'PF', 'C'];
const KEY = 'k2-hoopcity-titles';
const mem = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};
const book = new Map();
// { hall: [{ n, name, pos, why, from, to }], titles: [year], conf: [year], mine: [year] }
export function legacy(t) {
  const code = teams[t][0];
  let L = book.get(t);
  if (!L) {
    const r = seeded(t * 131 + 77),
      ovr = teams[t][3],
      int = (a, b) => a + Math.floor(r() * (b - a + 1)),
      list = (HALL[code] || []).map(([n, name, pos, why]) => ({ n, name, pos, why }));
    r();
    while (list.length < 3) {
      const n = int(0, 55),
        name = `${FIRST[int(0, FIRST.length - 1)]} ${LAST[int(0, LAST.length - 1)]}`;
      if (!list.some(p => p.n === n || p.name === name)) list.push({ n, name, pos: POS[int(0, 4)], why: WHY[int(0, WHY.length - 1)] });
    }
    list.forEach((p, i) => {
      p.from = 1958 + Math.floor((i * 46) / list.length) + int(0, 6);
      p.to = p.from + int(9, 16);
    });
    const years = n => {
      const s = new Set();
      while (s.size < n) s.add(int(1957, 2022));
      return [...s].sort();
    };
    const all = years(ovr >= 97 ? 9 : ovr >= 93 ? 6 : ovr >= 88 ? 4 : ovr >= 80 ? 3 : 1),
      won = ovr >= 97 ? 6 : ovr >= 93 ? 4 : ovr >= 88 ? 2 : ovr >= 82 ? 1 : 0;
    const titles = all.filter((_, i) => i % 3 !== 2 || won > all.length * 0.67).slice(0, won);
    book.set(t, (L = { hall: list, titles, conf: all.filter(y => !titles.includes(y)) }));
  }
  return { ...L, mine: mem()[code] || [] };
}
// Your own title goes up next to the old ones, for good.
export function hangTitle(t) {
  const all = mem(),
    y = new Date().getFullYear();
  (all[teams[t][0]] ??= []).push(y);
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private browsing: it hangs until you leave */
  }
}

const W = 256,
  H = 448,
  COLS = 8,
  ROWS = 2;
export class Rafters {
  constructor(t, color, accent, low) {
    this.t = t;
    this.group = new T.Group();
    [this.c, this.x] = cv(COLS * W, ROWS * H);
    this.map = ctex(this.c);
    this.mat = new T.MeshLambertMaterial({ map: this.map, emissiveMap: this.map, emissive: 0xb4b4b4 });
    this.clock = { value: 0 };
    // Cloth: held at the top, moving a little at the hem.
    if (!low)
      this.mat.onBeforeCompile = s => {
        s.uniforms.uT = this.clock;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uT;')
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nfloat hem=1.-uv.y;hem=fract(hem*2.);transformed.z+=hem*hem*.09*sin(uT*1.1+position.x*.8)+hem*.03*sin(uT*2.3+position.x*3.);',
          );
      };
    this.color = color;
    this.accent = accent;
    this.draw();
  }
  tick(dt) {
    this.clock.value += dt;
  }
  draw() {
    const L = legacy(this.t),
      left = [
        ...(L.conf.length ? [{ conf: L.conf }] : []),
        ...L.titles.map(y => ({ y })),
        ...L.mine.slice(-(8 - Math.min(L.titles.length, 6))).map(y => ({ y, me: 1 })),
      ].slice(-8),
      right = L.hall.slice(0, 6);
    this.x.clearRect(0, 0, this.c.width, this.c.height);
    this.group.clear();
    this.geo?.dispose();
    this.list = [];
    const cells = [...left, ...right].slice(0, COLS * ROWS);
    cells.forEach((q, i) => this.cell(q, (i % COLS) * W, Math.floor(i / COLS) * H));
    this.map.needsUpdate = true;
    const P = [],
      N = [],
      U = [],
      I = [],
      w = 2.15,
      h = (w * H) / W,
      seg = 6,
      top = 20.6;
    const hang = (i, x, z, back) => {
      const u0 = (i % COLS) / COLS,
        v1 = 1 - Math.floor(i / COLS) / ROWS,
        f = back ? -1 : 1;
      for (let k = 0; k <= seg; k++)
        for (const s of [0, 1]) {
          P.push(x + (s - 0.5) * w * f, top - (h * k) / seg, z + f * 0.012);
          N.push(0, 0, f);
          U.push(u0 + (s ? 1 : 0) / COLS, v1 - k / seg / ROWS);
        }
      const b = P.length / 3 - (seg + 1) * 2;
      for (let k = 0; k < seg; k++) {
        const a = b + k * 2;
        I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    };
    const rods = [];
    cells.forEach((q, i) => {
      const L1 = i < left.length,
        x = L1 ? -7.2 - (left.length - 1 - i) * 2.5 : 7.2 + (i - left.length) * 2.5;
      for (const z of [-13.4, 13.4]) {
        // Read left to right from the middle of the floor on both sides.
        const X = z < 0 ? x : -x;
        hang(i, X, z, false);
        hang(i, X, z, true);
        rods.push([X, z]);
        if (z < 0) this.list.push({ ...q, x: X, y: top - h / 2, z });
      }
    });
    const g = (this.geo = new T.BufferGeometry());
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    this.group.add(new T.Mesh(g, this.mat));
    const rod = new T.InstancedMesh(
        (this.rodG ??= new T.CylinderGeometry(0.035, 0.035, w + 0.2, 10).rotateZ(Math.PI / 2)),
        (this.rodM ??= new T.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 })),
        rods.length,
      ),
      wire = new T.InstancedMesh((this.wireG ??= new T.CylinderGeometry(0.012, 0.012, 1.8, 5)), this.rodM, rods.length * 2),
      M = new T.Matrix4();
    rods.forEach(([x, z], i) => {
      rod.setMatrixAt(i, M.makeTranslation(x, top, z));
      for (const s of [0, 1]) wire.setMatrixAt(i * 2 + s, M.makeTranslation(x + (s ? 0.9 : -0.9), top + 0.9, z));
    });
    this.group.add(rod, wire);
  }
  cell(q, X, Y) {
    const x = this.x,
      text = (s, px, py, size, color, max = 206) => {
        x.font = `900 ${size}px ${FONT}`;
        x.fillStyle = color;
        x.fillText(s, X + px, Y + py, max);
      };
    const g = x.createLinearGradient(0, Y, 0, Y + H),
      gold = '#ffd34d',
      base = q.y ? css(this.color) : q.conf ? css(shade(this.color, 0.45)) : '#f4f1e8',
      ink = q.n != null ? css(shade(this.color, 0.85)) : '#ffffff';
    x.save();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    g.addColorStop(0, base);
    g.addColorStop(1, q.y ? css(shade(this.color, 0.6)) : q.conf ? css(shade(this.color, 0.3)) : '#ddd8ca');
    x.fillStyle = g;
    x.fillRect(X, Y, W, H);
    x.strokeStyle = q.n != null ? css(this.color) : gold;
    x.lineWidth = q.me ? 16 : 10;
    x.strokeRect(X + 14, Y + 14, W - 28, H - 28);
    if (q.y) {
      text(logo(teams[this.t][0]), 128, 86, 78, '#fff');
      text(city(this.t).toUpperCase(), 128, 158, 34, ink);
      text('WORLD', 128, 212, 50, ink);
      text('CHAMPIONS', 128, 262, 50, ink);
      text(String(q.y), 128, 344, 92, gold);
      if (q.me) text('★ YOUR TITLE ★', 128, 408, 28, gold);
    } else if (q.conf) {
      text(logo(teams[this.t][0]), 128, 70, 56, '#fff');
      text('CONFERENCE', 128, 122, 38, ink);
      text('CHAMPIONS', 128, 160, 38, ink);
      const n = Math.min(4, q.conf.length);
      q.conf.slice(-4).forEach((y, i) => text(String(y), 128, 228 + i * Math.min(58, 200 / n), 56, gold));
    } else {
      text(nick(this.t).toUpperCase(), 128, 52, 30, ink);
      text(String(q.n), 128, 180, 190, ink);
      text(q.name.split(' ').slice(1).join(' ').toUpperCase(), 128, 304, 52, ink, 208);
      text(q.name.split(' ')[0].toUpperCase(), 128, 262, 28, ink);
      text(`${q.from}–${q.to}`, 128, 352, 34, css(shade(this.color, 0.7)));
      text('HALL OF FAME', 128, 402, 28, css(this.color));
    }
    x.restore();
  }
}
// "Whose number 21 hangs up there?" for quizzes, with the answer in plain sight.
export function askLegend(t, pick) {
  const L = legacy(t),
    p = pick(L.hall),
    o = pick(L.hall.filter(q => q !== p)),
    a = Math.random() < 0.5;
  return { t: 12, title: `Whose number ${p.n} hangs in the rafters?`, opts: a ? [p.name, o.name] : [o.name, p.name], ans: a ? 0 : 1, why: p.why, p };
}
export const title = t => `${abbr(t)}  ·  ${city(t)} ${nick(t)}`;
