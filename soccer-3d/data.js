// Nations, squads, kits and formations. All players are fictional.
// slot: [role, depth 0..1, width -1 (left) .. 1 (right)]
export const FORMATIONS = {
  '4-3-3': [['GK', 0, 0], ['LB', .1, -.8], ['CB', 0, -.28], ['CB', 0, .28], ['RB', .1, .8], ['DM', .34, 0], ['CM', .52, -.38], ['CM', .52, .38], ['LW', .92, -.82], ['ST', 1, 0], ['RW', .92, .82]],
  '4-2-3-1': [['GK', 0, 0], ['LB', .1, -.8], ['CB', 0, -.28], ['CB', 0, .28], ['RB', .1, .8], ['DM', .36, -.24], ['DM', .36, .24], ['LW', .78, -.8], ['AM', .74, 0], ['ST', 1, 0], ['RW', .78, .8]],
  '4-4-2': [['GK', 0, 0], ['LB', .08, -.8], ['CB', 0, -.27], ['CB', 0, .27], ['RB', .08, .8], ['LM', .56, -.82], ['CM', .44, -.24], ['CM', .44, .24], ['RM', .56, .82], ['ST', .96, -.2], ['ST', 1, .2]],
  '3-5-2': [['GK', 0, 0], ['CB', 0, -.5], ['CB', 0, 0], ['CB', 0, .5], ['LM', .46, -.9], ['CM', .5, -.3], ['DM', .32, 0], ['CM', .5, .3], ['RM', .46, .9], ['ST', .97, -.2], ['ST', 1, .2]],
};
// kit: [shirt, trim, shorts, socks, pattern]   patterns: plain stripes hoops sash halves checks pin
// squad: name:skin(0-5):hair(0-5):hairColour(0-4), in formation order. * marks the star and his celebration.
const RAW = [
  ['Brazil', 'BRA', 'Yellow Wave', 90, '4-3-3', ['#f7d117', '#0b8f3c', '#1f49b6', '#f5f5f0', 'plain'], ['#1c3fae', '#f7d117', '#f5f5f0', '#1c3fae', 'plain'], .72, 'Barreto:3:0:0 Leandrinho:4:1:0 Tavares:4:0:0 Queiroz:2:2:0 Fagundes:3:3:0 Moraes:5:0:0 Vidal:2:2:1 Caetano:3:1:0 Zezinho:4:4:0*dance Rochedo:3:5:0 Dedeco:5:3:0', 'ole', 'Bra-zil! Bra-zil!'],
  ['Argentina', 'ARG', 'The Pampas', 90, '4-3-3', ['#f4f7fa', '#74b9e8', '#14161c', '#f4f7fa', 'stripes'], ['#23285a', '#74b9e8', '#23285a', '#23285a', 'plain'], .6, 'Romano:1:2:1 Acosta:2:0:0 Bielic:1:1:1 Funes:2:2:0 Montero:2:0:0 Peralta:1:5:1 Sorella:1:2:2 Ledesma:2:1:0 Aguilar:1:3:1 Cardozo:2:2:0 Benavente:1:2:1*point', 'rise', 'Va-mos! Ar-gen-ti-na!'],
  ['France', 'FRA', 'The Roosters', 91, '4-2-3-1', ['#1b2a63', '#e8edf5', '#f1f3f7', '#c4262e', 'plain'], ['#f3f4f6', '#1b2a63', '#f3f4f6', '#f3f4f6', 'pin'], .62, 'Lemaire:1:2:1 Diatta:5:0:0 Konare:5:1:0 Marchand:0:2:2 Cissokho:4:3:0 Fournier:1:0:1 Tounkara:5:0:0 Baptiste:5:4:0*slide Garnier:1:2:1 Mbala:4:1:0 Delacroix:5:3:0', 'march', 'Al-lez les Bleus!'],
  ['England', 'ENG', 'The Lions', 89, '4-2-3-1', ['#f6f7f9', '#1c2c5b', '#1c2c5b', '#f6f7f9', 'plain'], ['#c5202e', '#f6f7f9', '#f6f7f9', '#c5202e', 'plain'], .66, 'Hartley:0:2:2 Shawcross:0:0:1 Stanton:0:2:3 Maddock:4:0:0 Whitlock:4:1:0 Ridley:1:2:1 Bellweather:3:3:0 Fosdyke:1:2:2 Pemberton:2:1:0 Kingsley:0:2:3*arms Saxon:5:0:0', 'terrace', 'Come on Eng-land!'],
  ['Spain', 'ESP', 'The Red Fury', 90, '4-3-3', ['#c8102e', '#f6c343', '#1a2350', '#1a2350', 'pin'], ['#f0e9a8', '#c8102e', '#f0e9a8', '#f0e9a8', 'plain'], .5, 'Navarro:1:2:1 Cuenca:1:5:1 Lozoya:1:2:0 Herrero:2:0:0 Caballero:1:2:1 Rodas:1:5:1 Pedraza:1:2:1 Olmos:1:2:2 Zamorano:4:3:0*airplane Morales:1:2:1 Nadales:5:0:0', 'clap', 'E-spa-na! E-spa-na!'],
  ['Germany', 'GER', 'The Machine', 88, '4-2-3-1', ['#f5f6f8', '#15171b', '#15171b', '#f5f6f8', 'sash'], ['#1d5a45', '#f5f6f8', '#f5f6f8', '#1d5a45', 'plain'], .78, 'Bremer:0:2:3 Rautmann:0:2:3 Adlerberg:5:0:0 Schlottke:0:2:2 Kimmel:0:2:2 Krossen:0:0:3 Gerlach:0:2:1 Wirthmann:0:2:2 Amadi:4:3:0*spin Haverkamp:1:2:1 Sandner:4:0:0', 'drum', 'Deutsch-land! Deutsch-land!'],
  ['Portugal', 'POR', 'The Navigators', 88, '4-3-3', ['#b3122c', '#0d6b3d', '#0d6b3d', '#b3122c', 'halves'], ['#f0efe6', '#0d6b3d', '#f0efe6', '#f0efe6', 'sash'], .55, 'Costinha:1:2:0 Mendonca:4:3:0 Dionisio:2:2:0 Pepinho:3:0:0 Canelas:2:2:0 Palhinho:1:2:1 Vitorino:1:5:1 Bernardino:1:2:1 Leonidas:4:4:0 Rosario:2:2:0*spin Joaquim:2:1:0', 'rise', 'Por-tu-gal! Por-tu-gal!'],
  ['Netherlands', 'NED', 'The Oranje', 87, '4-3-3', ['#f36c21', '#14161c', '#f36c21', '#f36c21', 'plain'], ['#1b3a8c', '#f36c21', '#1b3a8c', '#1b3a8c', 'hoops'], .7, 'Verbeek:0:2:3 Akkerman:5:0:0 Van_Dalen:3:5:0 Ligthart:0:2:3 Dumoulin:5:1:0 De_Jonge:0:2:3 Reinders:2:2:0 Schouten:0:2:2 Gakstra:4:0:0*heart Deponte:4:4:0 Simonsz:3:3:1', 'terrace', 'Hup Hol-land Hup!'],
  ['USA', 'USA', 'Stars and Stripes', 83, '4-3-3', ['#f5f6fa', '#c1272d', '#1d2f5f', '#f5f6fa', 'hoops'], ['#1d2f5f', '#c1272d', '#1d2f5f', '#1d2f5f', 'sash'], .8, 'Turnbull:0:2:1 Robbins:4:1:0 Reeves:1:2:1 Richmond:5:0:0 Dexter:2:3:0 Addison:4:0:1 Mackey:4:2:3 Musgrove:4:1:0 Pulver:0:2:2*flip Balder:4:3:0 Westbrook:5:0:0', 'clap', 'U! S! A!'],
  ['Mexico', 'MEX', 'El Tri', 83, '4-3-3', ['#0f6b45', '#f4f4ee', '#f4f4ee', '#b5202d', 'plain'], ['#5a1a2b', '#e8dcb8', '#5a1a2b', '#5a1a2b', 'pin'], .68, 'Olvera:2:3:0 Galvan:2:2:0 Montano:2:2:0 Valadez:1:0:0 Sandoval:2:2:0 Alcantar:2:0:0 Chaidez:1:2:1 Rosales:2:2:0 Lozada:2:2:0 Jimeno:2:5:0*flip Antunez:3:1:0', 'ole', 'Me-xi-co! Me-xi-co!'],
  ['Japan', 'JPN', 'Blue Samurai', 85, '3-5-2', ['#17338f', '#f4f6fb', '#17338f', '#17338f', 'checks'], ['#f4f6fb', '#c4243c', '#f4f6fb', '#f4f6fb', 'pin'], .82, 'Suzukawa:1:2:0 Itano:1:2:0 Tomizuka:1:2:0 Yoshimoto:1:0:0 Mitani:1:2:0 Moriyama:1:5:0 Endo:1:2:1 Tanimura:1:2:0 Dobashi:1:2:3*airplane Uemura:1:0:0 Kuboyama:1:2:0', 'drum', 'Nip-pon! Nip-pon!'],
  ['Nigeria', 'NGA', 'Super Eagles', 84, '4-4-2', ['#138a4b', '#f3f6f1', '#f3f6f1', '#138a4b', 'checks'], ['#f3f6f1', '#138a4b', '#f3f6f1', '#f3f6f1', 'halves'], .75, 'Nwachi:5:0:0 Balogu:5:1:0 Ekwueme:5:0:0 Adeyemi:5:0:0 Ainabe:4:1:0 Lawani:5:3:0 Nnadi:5:0:0 Iweala:5:4:0 Chukwudi:5:1:0 Osagie:5:3:3*slide Bolaji:5:0:0', 'dance', 'Ni-ge-ria! Su-per Ea-gles!'],
];
const STYLE_BY_ROLE = { // pace, shoot, pass, dribble, defend, strength, heading
  GK: [-14, -40, -10, -30, -20, 0, -10], CB: [-7, -30, -8, -18, 8, 9, 8], LB: [4, -18, -2, 0, 3, -2, -5], RB: [4, -18, -2, 0, 3, -2, -5],
  DM: [-4, -12, 4, -2, 5, 4, 0], CM: [-1, -4, 6, 3, -5, 0, -4], AM: [0, 3, 7, 7, -22, -6, -6], LM: [5, -1, 3, 5, -10, -5, -8], RM: [5, -1, 3, 5, -10, -5, -8],
  LW: [8, 2, 1, 8, -25, -7, -10], RW: [8, 2, 1, 8, -25, -7, -10], ST: [3, 7, -4, 3, -30, 4, 7],
};
const NUM = { GK: [1], LB: [3], CB: [4, 5, 15], RB: [2], DM: [6, 16], CM: [8, 14, 18], AM: [10], LM: [11], RM: [7], LW: [11], RW: [7], ST: [9, 19] };
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const TEAMS = RAW.map(([name, abbr, nick, rating, form, home, away, press, squad, song, chant], index) => {
  const used = new Set();
  const players = squad.split(' ').map((s, i) => {
    const [nm, skin, hair, rest] = s.split(':'), [hc, celeb] = rest.split('*'), role = FORMATIONS[form][i][0], h = hash(abbr + nm);
    const no = NUM[role].find((n) => !used.has(n)) ?? 20 + i; used.add(no);
    const m = STYLE_BY_ROLE[role], a = (k, j) => Math.min(99, Math.max(25, rating - 4 + m[j] + (h >> (j * 4) & 7) - 3 + (celeb ? 7 : 0)));
    return { name: nm.replace('_', ' '), no, role, skin: +skin, hair: +hair, hairC: +hc, celeb: celeb || ['arms', 'slide', 'airplane', 'point'][h % 4], star: !!celeb, beard: (h >> 9) % 3 === 0,
      height: 1.74 + (role === 'GK' || role === 'CB' ? .1 : 0) + (h % 11) * .011, left: role[0] === 'L' || (h >> 5) % 7 === 0,
      pace: a('p', 0), shoot: a('s', 1), pass: a('a', 2), dribble: a('d', 3), defend: a('f', 4), strength: a('t', 5), heading: a('h', 6), gk: role === 'GK' ? rating - 2 + h % 6 : 10 };
  });
  return { index, name, abbr, nick, rating, form, home, away, press, players, song, chant };
});
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const clash = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) < 130;
/** Home side keeps its first kit; the visitors change when the shirts are too close. */
export const kits = (h, a) => { const H = h.home, A = clash(H[0], a.home[0]) ? a.away : a.home; return [H, clash(H[0], A[0]) ? ['#111318', '#d7dbe2', '#111318', '#111318', 'plain'] : A]; };
export const keeperKit = (i, shirts) => [['#c9f03a', '#16211a', '#c9f03a', '#c9f03a', 'plain'], ['#e8559b', '#2a1220', '#e8559b', '#e8559b', 'plain'], ['#8b93a5', '#14161c', '#8b93a5', '#8b93a5', 'plain']].filter((k) => !shirts.some((s) => clash(s, k[0])))[i] || ['#8b5cf0', '#170f2a', '#8b5cf0', '#8b5cf0', 'plain'];
