// Draws the clothing atlas (jersey front, back, sleeves, trousers) for a club, and each player's own back panel.
const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const FONT = '800 %px "Barlow Condensed","Arial Narrow",Impact,sans-serif';
const can = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const sum = c => (((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114) / 255;
// home: white with club lettering. road: club color jersey over grey trousers.
export function kit(t, home) {
  const ink = home ? t.main : t.ink;
  return { key: t.id + (home ? 'h' : 'a'), team: t.name, main: t.main, alt: t.alt, home, body: home ? 0xf6f5f0 : t.main, pants: home ? 0xf4f3ee : 0xb9bcc2, ink, edge: home ? t.alt : t.alt, pin: home && ('NY IL MI PA NJ KS CO MN'.split(' ').includes(t.id)) };
}
function lettering(x, s, px, py, size, wide, u, stroke) {
  x.save(); x.translate(px, py); x.font = FONT.replace('%', size); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const m = x.measureText(s).width; if (m > wide) x.scale(wide / m, 1);
  x.lineWidth = stroke; x.strokeStyle = hex(u.edge); x.strokeText(s, 0, 0);
  x.fillStyle = hex(u.ink); x.fillText(s, 0, 0); x.restore();
}
function weave(x, w, h, X = 0, Y = 0) {
  x.fillStyle = 'rgba(0,0,0,.035)'; for (let j = 0; j < h; j += 4) for (let i = (j / 4 & 1) * 2; i < w; i += 4) x.fillRect(X + i, Y + j, 1.6, 1.6);
}
function pins(x, u, x0, y0, w, h) { if (!u.pin) return; x.fillStyle = hex(u.main); x.globalAlpha = 0.5; for (let i = 0; i < w; i += 15) x.fillRect(x0 + i, y0, 1.6, h); x.globalAlpha = 1; }
export function teamAtlas(u) {
  const c = can(1024, 1024), x = c.getContext('2d');
  x.fillStyle = hex(u.body); x.fillRect(0, 0, 1024, 415);
  x.fillStyle = hex(u.pants); x.fillRect(0, 415, 1024, 609);
  pins(x, u, 0, 0, 1024, 415); pins(x, u, 0, 415, 1024, 609);
  weave(x, 1024, 1024);
  // soft shading so seams and folds read under flat light
  for (const [a, b] of [[20, 345], [435, 712]]) { const g = x.createLinearGradient(a, 0, b, 0); g.addColorStop(0, 'rgba(0,0,0,.2)'); g.addColorStop(0.16, 'rgba(0,0,0,0)'); g.addColorStop(0.84, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = g; x.fillRect(a, 20, b - a, 372); }
  // front: placket, piping, buttons, script
  const mid = 573; x.fillStyle = hex(u.edge); x.fillRect(mid - 11, 72, 3, 320); x.fillRect(mid + 8, 72, 3, 320);
  x.strokeStyle = hex(u.edge); x.lineWidth = 9; x.beginPath(); x.moveTo(121, 24); x.quadraticCurveTo(183, 92, 245, 24); x.stroke();
  x.beginPath(); x.moveTo(512, 36); x.quadraticCurveTo(573, 104, 633, 36); x.stroke();
  x.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 100; y < 370; y += 52) { x.beginPath(); x.arc(mid, y, 4, 0, 7); x.fill(); }
  lettering(x, u.team, mid, 172, 76, 214, u, 9);
  // sleeves: trim along the cuff
  x.lineWidth = 13; for (const [X, Y] of [[867, 225], [860, 379]]) { x.strokeStyle = hex(u.edge); x.beginPath(); X === 867 ? (x.moveTo(785, 236), x.quadraticCurveTo(812, 172, 860, 174), x.quadraticCurveTo(905, 174, 948, 222)) : (x.moveTo(777, 378), x.quadraticCurveTo(815, 328, 862, 328), x.quadraticCurveTo(925, 330, 937, 390)); x.stroke(); }
  // belt and trouser piping
  x.fillStyle = '#17181b'; x.beginPath(); x.moveTo(60, 446); x.lineTo(320, 422); x.lineTo(330, 446); x.lineTo(60, 474); x.fill();
  x.beginPath(); x.moveTo(490, 422); x.lineTo(740, 422); x.lineTo(745, 452); x.lineTo(485, 452); x.fill();
  x.strokeStyle = hex(u.home ? u.main : u.alt); x.lineWidth = 7; x.beginPath(); x.moveTo(203, 462); x.lineTo(212, 640); x.lineTo(214, 1010); x.stroke(); x.beginPath(); x.moveTo(618, 452); x.lineTo(640, 640); x.lineTo(668, 1010); x.stroke();
  x.fillStyle = 'rgba(0,0,0,.12)'; for (const X of [240, 500]) { x.fillRect(X, 494, 84, 3); }
  return c;
}
// The women's pattern lays the jersey panels on their side (collar to the right) with sleeves lower down.
export function teamAtlasF(u) {
  const c = can(1024, 1024), x = c.getContext('2d'); x.fillStyle = hex(u.pants); x.fillRect(0, 0, 1024, 1024); x.fillStyle = hex(u.body); x.fillRect(0, 0, 1024, 438); x.fillRect(738, 438, 286, 586);
  if (u.pin) { x.fillStyle = hex(u.main); x.globalAlpha = 0.5; for (let i = 0; i < 438; i += 16) x.fillRect(0, i, 1024, 1.7); for (let i = 0; i < 738; i += 15) x.fillRect(i, 438, 1.6, 586); x.globalAlpha = 1; } weave(x, 1024, 1024);
  for (const X of [26, 535]) { const g = x.createLinearGradient(0, 40, 0, 430); g.addColorStop(0, 'rgba(0,0,0,.2)'); g.addColorStop(0.18, 'rgba(0,0,0,0)'); g.addColorStop(0.82, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = g; x.fillRect(X, 40, 470, 392); }
  const mid = 238; x.fillStyle = hex(u.edge); x.fillRect(535, mid - 11, 390, 3); x.fillRect(535, mid + 8, 390, 3); x.strokeStyle = hex(u.edge); x.lineWidth = 9;
  x.beginPath(); x.moveTo(500, 158); x.quadraticCurveTo(412, 230, 500, 302); x.stroke(); x.beginPath(); x.moveTo(985, 170); x.quadraticCurveTo(868, 240, 985, 308); x.stroke();
  x.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 570; y < 890; y += 56) { x.beginPath(); x.arc(y, mid, 4, 0, 7); x.fill(); }
  x.save(); x.translate(790, mid); x.rotate(Math.PI / 2); lettering(x, u.team, 0, 0, 78, 226, u, 9); x.restore();
  x.lineWidth = 13; x.beginPath(); x.moveTo(790, 728); x.quadraticCurveTo(880, 660, 966, 726); x.stroke(); x.beginPath(); x.moveTo(800, 862); x.quadraticCurveTo(888, 796, 976, 862); x.stroke();
  x.fillStyle = '#17181b'; x.beginPath(); x.moveTo(60, 478); x.lineTo(306, 450); x.lineTo(316, 474); x.lineTo(60, 504); x.fill(); x.beginPath(); x.moveTo(478, 450); x.lineTo(712, 450); x.lineTo(716, 480); x.lineTo(470, 480); x.fill();
  x.strokeStyle = hex(u.home ? u.main : u.alt); x.lineWidth = 7; x.beginPath(); x.moveTo(196, 495); x.lineTo(203, 660); x.lineTo(212, 1000); x.stroke(); x.beginPath(); x.moveTo(596, 480); x.lineTo(616, 660); x.lineTo(645, 1000); x.stroke(); return c;
}
export function backPanel(u, name, number) {
  const c = can(512, 640), x = c.getContext('2d'); x.clearRect(0, 0, 512, 640); x.scale(512 / 325, 640 / 370);
  const f = `rgba(${(u.ink >> 16) & 255},${(u.ink >> 8) & 255},${u.ink & 255},0)`; x.fillStyle = f; x.fillRect(0, 0, 325, 370);
  lettering(x, name.toUpperCase(), 163, 92, 38, 200, { ...u, edge: u.home ? 0xffffff : u.body }, 1);
  lettering(x, String(number), 163, 205, 172, 200, u, 11);
  return c;
}
// Cap badge or scoreboard mark
export function badge(t, size = 128, bg = true) {
  const c = can(size, size), x = c.getContext('2d'); if (bg) { x.fillStyle = hex(t.main); x.beginPath(); x.arc(size / 2, size / 2, size / 2, 0, 7); x.fill(); }
  x.font = FONT.replace('%', size * 0.78); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = size * 0.09;
  x.strokeStyle = hex(t.alt); x.fillStyle = sum(t.alt) > 0.75 ? hex(t.main) : '#fff'; x.strokeText(t.l, size / 2, size * 0.54); x.fillText(t.l, size / 2, size * 0.54); return c;
}
export { hex };
