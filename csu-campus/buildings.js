// Turns real footprints into architecture: recessed glazing, mullions, sills, cornices, roofs, entrances.
import * as T from 'three';
import { Geo, L, SCALE, lin, rng, decode, mat, textTexture, V3 } from './gfx.js';

const C = Object.fromEntries(Object.entries({ buff: '#d9c09a', buff2: '#cfae82', rose: '#c99f84', tan: '#c9ad8a', red: '#a65a43', brown: '#8d6350', grey: '#b9b6ae', pale: '#dcd8cd', white: '#eeeae0', dark: '#3b3d40', steel: '#8b9196', frame: '#4a4d50', bronze: '#4b4036', green: '#1e4d2b', gold: '#c8c372', roof: '#b9b3a6', tile: '#a9573c', slate: '#6b6a6a', stone: '#c7b394', black: '#17191b', wood: '#7a5a3c' }).map(([k, v]) => [k, lin(v)]));
export const PAL = C;
// bay: bay width, w/h: window size (fraction of bay / of storey), sill: fraction, rec: recess depth
const ST = {
  sand: { l: L.ashlar, cols: ['buff', 'buff2', 'stone'], far: L.fPunch, bay: 3.7, w: .56, h: .54, sill: .26, rec: .3, band: 1, mull: 2 },
  tan: { l: L.brick, cols: ['tan', 'buff', 'rose'], far: L.fPunch, bay: 3.5, w: .56, h: .54, sill: .26, rec: .2, band: .5, mull: 2, accent: 'pale' },
  red: { l: L.brick, cols: ['red', 'brown', 'red'], far: L.fPunch, bay: 3.6, w: .54, h: .54, sill: .26, rec: .2, mull: 2 },
  dorm: { l: L.brick, cols: ['rose', 'tan', 'buff2'], far: L.fPunch, bay: 3.3, w: .56, h: .5, sill: .28, rec: .24, band: .5, mull: 2, pil: 2 },
  conc: { l: L.conc, cols: ['grey', 'pale', 'stone'], far: L.fRibbon, bay: 4, w: 1, h: .46, sill: .32, rec: .35, mull: 2 },
  ribbon: { l: L.conc, cols: ['buff', 'pale', 'stone'], far: L.fRibbon, bay: 4, w: 1, h: .46, sill: .32, rec: .45, mull: 3, band: 1 },
  glass: { l: L.ashlar, cols: ['buff', 'stone', 'buff2'], far: L.fCurtain, bay: 2.9, w: .985, h: .87, sill: .1, rec: .12, mull: 2, solid: .3 },
  library: { l: L.conc, cols: ['buff'], far: L.fCurtain, bay: 3.4, w: .78, h: .85, sill: .1, rec: .55, mull: 2, pil: 1 },
  tower: { l: L.conc, cols: ['stone'], far: L.fPunch, bay: 3.2, w: .6, h: .56, sill: .25, rec: .4, mull: 2, pil: 1, band: 1 },
  historic: { l: L.brick, cols: ['buff', 'stone', 'tan'], far: L.fTall, bay: 3, w: .42, h: .62, sill: .2, rec: .22, mull: 2, rails: 1, arch: 1, roof: 'hip', band: .5 },
  admin: { l: L.brick, cols: ['buff'], far: L.fTall, bay: 3.1, w: .42, h: .64, sill: .18, rec: .3, mull: 2, rails: 1, roof: 'hip', band: 1, pil: 1 },
  garage: { l: L.conc, cols: ['pale', 'stone'], far: L.fGarage, bay: 8, w: .96, h: .5, sill: .36, rec: .5, open: 1, mull: 0 },
  metal: { l: L.metal, cols: ['pale'], far: L.metal, bay: 6, w: .8, h: .12, sill: .74, rec: .1, mull: 3 },
  moby: { l: L.ashlar, cols: ['stone'], far: L.fRibbon, bay: 4, w: .9, h: .3, sill: .55, rec: .5, mull: 2, pil: 1, roof: 'dome' },
  house: { l: L.siding, cols: null, far: L.fHouse, bay: 3.6, w: .3, h: .46, sill: .34, rec: .07, mull: 1, rails: 1, roof: 'gable', trim: 1 },
  shed: { l: L.siding, cols: null, far: L.siding, bay: 99, w: 0, h: 0, sill: 0, rec: 0, mull: 0, roof: 'gable' },
  shop: { l: L.brick, cols: ['brown', 'tan', 'grey', 'red'], far: L.fPunch, bay: 3.8, w: .66, h: .5, sill: .26, rec: .2, mull: 2, store: 1 },
  chapel: { l: L.ashlar, cols: ['buff2'], far: L.fTall, bay: 2.6, w: .4, h: .68, sill: .16, rec: .3, mull: 1, arch: 1, roof: 'gable' },
  cube: { l: L.conc, cols: ['pale'], far: L.fCurtain, bay: 1.9, w: .97, h: .95, sill: .03, rec: .05, mull: 0, solid: 0 },
  greenhouse: { l: L.conc, cols: ['white'], far: L.fCurtain, bay: 1.6, w: .94, h: .8, sill: .14, rec: .04, mull: 0, roof: 'glassgable' },
};
const HOUSE = ['#e6ddcb', '#b9c3c4', '#c9b08c', '#8a9a86', '#d8d2c4', '#a9795c', '#7d8c98', '#efe9dc', '#9c6b56'].map(lin), ROOFS = ['#5d5450', '#6e6a66', '#4c4f54', '#7a5b49'].map(lin);
const gl = (r) => { const t = .1 + r() * .1, blind = r() < .16; return blind ? new T.Color(.42, .4, .36) : new T.Color(t * .9, t, t * 1.06); };

export class Building {
  constructor(d, idx) {
    [this.name, this.kind, this.style, this.h, this.floors, this.door, this.street] = d; this.h /= 10; this.id = idx;
    this.rings = d[7].map((r) => decode(r)); const o = this.rings[0]; this.S = ST[this.style] || ST.conc;
    let a = 0, cx = 0, cz = 0; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], k = p[0] * q[1] - q[0] * p[1]; a += k; cx += (p[0] + q[0]) * k; cz += (p[1] + q[1]) * k; }
    this.x = cx / (3 * a); this.z = cz / (3 * a); this.area = Math.abs(a / 2); this.r = Math.max(...o.map((p) => Math.hypot(p[0] - this.x, p[1] - this.z)));
    const rnd = rng(idx * 7919 + 13); this.tint = this.S.cols ? C[this.S.cols[(rnd() * this.S.cols.length) | 0]] : HOUSE[(rnd() * HOUSE.length) | 0]; this.roofTint = ROOFS[(rnd() * ROOFS.length) | 0];
    const A = o[this.door], B = o[(this.door + 1) % o.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    this.dir = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]; this.out = [-this.dir[1], this.dir[0]]; this.doorLen = l; this.doorAt = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    this.obb = obb(o); this.flatRoof = !this.S.roof || ((this.S.roof === 'gable' || this.S.roof === 'glassgable') && this.area > 900 && this.style !== 'greenhouse');
    this.parapet = this.flatRoof && this.h > 3 ? .8 : 0; this.top = this.h + this.parapet + (this.S.roof === 'dome' ? 11 : this.flatRoof ? 1 : 3);
  }
  // Coarse version: textured storeys + real roof form.
  far(g) {
    const S = this.S, fh = this.h / this.floors, isF = S.far >= L.fPunch && S.far <= L.fHouse, sc = SCALE[S.far] || 2;
    for (const ring of this.rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .1) continue; const n = [-(b[1] - a[1]) / len, 0, (b[0] - a[0]) / len], bays = Math.max(1, Math.round(len / S.bay));
      const lay = isF && len > 2.4 ? S.far : S.l, u = lay === S.far && isF ? bays : len / (SCALE[S.l] || 2), v = lay === S.far && isF ? this.floors : this.h / (SCALE[S.l] || 2);
      g.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], this.h, b[1]], [a[0], this.h, a[1]], n, 0, 0, u, v, this.tint, lay);
      if (this.parapet) g.quad([a[0], this.h, a[1]], [b[0], this.h, b[1]], [b[0], this.h + this.parapet, b[1]], [a[0], this.h + this.parapet, a[1]], n, 0, 0, len / 3, .25, this.tint, S.l);
    }
    this.roof(g, null, false);
  }
  near(g, w) {       // g = opaque builder, w = glass builder
    const r = rng(this.id * 31 + 7), S = this.S; this.rings.forEach((ring, ri) => { for (let i = 0; i < ring.length; i++) this.wall(g, w, ring[i], ring[(i + 1) % ring.length], r, ri === 0 && i === this.door, ring[(i + ring.length - 1) % ring.length], ring[(i + 2) % ring.length]); });
    this.roof(g, w, true, r); if (this.area > 60 && S.w) this.entrance(g, w);
  }
  wall(g, w, a, b, r, isDoor) {
    const S = this.S, len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .05) return; const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, nx = -dz, nz = dx, N = [nx, 0, nz], sc = SCALE[S.l] || 2, fh = this.h / this.floors, col = this.tint, H = this.h + this.parapet;
    const P = (u, v, o = 0) => [a[0] + dx * u + nx * o, v, a[1] + dz * u + nz * o];
    const q = (u0, v0, u1, v1, o, c, l = S.l, s = sc) => g.quad(P(u0, v0, o), P(u1, v0, o), P(u1, v1, o), P(u0, v1, o), N, u0 / s, v0 / s, u1 / s, v1 / s, c, l);
    // protruding strip: front, top, bottom and ends
    const strip = (u0, u1, v0, v1, o0, o1, c, l = L.conc) => {
      const s = SCALE[l] || 2; g.quad(P(u0, v0, o1), P(u1, v0, o1), P(u1, v1, o1), P(u0, v1, o1), N, u0 / s, v0 / s, u1 / s, v1 / s, c, l); g.quad(P(u0, v1, o1), P(u1, v1, o1), P(u1, v1, o0), P(u0, v1, o0), [0, 1, 0], u0 / s, 0, u1 / s, (o1 - o0) / s, c, l);
      g.quad(P(u0, v0, o0), P(u1, v0, o0), P(u1, v0, o1), P(u0, v0, o1), [0, -1, 0], u0 / s, 0, u1 / s, (o1 - o0) / s, c, l);
      g.quad(P(u0, v0, o0), P(u0, v0, o1), P(u0, v1, o1), P(u0, v1, o0), [-dx, 0, -dz], 0, v0 / s, (o1 - o0) / s, v1 / s, c, l); g.quad(P(u1, v0, o1), P(u1, v0, o0), P(u1, v1, o0), P(u1, v1, o1), [dx, 0, dz], 0, v0 / s, (o1 - o0) / s, v1 / s, c, l);
    };
    const hasW = S.w > 0 && len > 2.4, n = Math.max(1, Math.round((len - (S.w < .9 ? .6 : 0)) / S.bay)), m = S.w < .9 ? .3 : 0, bw = (len - 2 * m) / n, trim = S.accent ? C[S.accent] : this.style === 'house' ? C.white : C.pale;
    const fcol = S.trim || S.roof === 'hip' ? C.white : S.open ? C.grey : C.bronze;
    for (let f = 0; f < this.floors; f++) {
      const y0 = f * fh, store = S.store && f === 0 && isDoor, sill = store ? .55 : fh * S.sill, wh = store ? fh * .68 : fh * S.h, v0 = y0 + sill, v1 = Math.min(y0 + fh - .12, v0 + wh);
      if (!hasW) { q(0, y0, len, y0 + fh, 0, col); continue; }
      q(0, y0, len, v0, 0, col); q(0, v1, len, y0 + fh, 0, col);
      let prev = 0;
      for (let k = 0; k < n; k++) {
        const ww = (store ? .9 : S.w) * bw, c = m + (k + .5) * bw, solid = S.solid && len > 9 && ((k * 7 + (this.id % 5)) % 10) / 10 < S.solid * .6, isOpenDoor = isDoor && f === 0 && Math.abs(c - len / 2) < 1.9 && !store;
        if (solid || (isOpenDoor && !S.solid)) continue; const u0 = Math.max(0, c - ww / 2), u1 = Math.min(len, c + ww / 2), d = -S.rec;
        if (u0 > prev + .002) q(prev, v0, u0, v1, 0, col); prev = u1;
        // reveals
        const rc = S.trim ? C.white : col, rl = S.trim ? 0 : S.l;
        g.quad(P(u0, v0, 0), P(u0, v0, d), P(u0, v1, d), P(u0, v1, 0), [dx, 0, dz], 0, v0 / sc, S.rec / sc, v1 / sc, rc, rl); g.quad(P(u1, v0, d), P(u1, v0, 0), P(u1, v1, 0), P(u1, v1, d), [-dx, 0, -dz], 0, v0 / sc, S.rec / sc, v1 / sc, rc, rl);
        g.quad(P(u0, v0, 0), P(u1, v0, 0), P(u1, v0, d), P(u0, v0, d), [0, 1, 0], u0 / sc, 0, u1 / sc, S.rec / sc, trim, L.conc); g.quad(P(u0, v1, d), P(u1, v1, d), P(u1, v1, 0), P(u0, v1, 0), [0, -1, 0], u0 / sc, 0, u1 / sc, S.rec / sc, rc, rl);
        if (S.open) { g.quad(P(u0, v0, d - 3), P(u1, v0, d - 3), P(u1, v1, d - 3), P(u0, v1, d - 3), N, 0, 0, 1, 1, C.black, 0); g.quad(P(u0, v0, d - 3), P(u1, v0, d - 3), P(u1, v0, d), P(u0, v0, d), [0, 1, 0], 0, 0, 1, 1, C.dark, 0); continue; }
        const gc = gl(r), seed = (r() * 255) | 0; w.quad(P(u0, v0, d), P(u1, v0, d), P(u1, v1, d), P(u0, v1, d), N, 0, 0, 1, 1, gc, seed);
        const fw = .055, fo = d + .05; const fr = (x0, y_0, x1, y_1) => q(x0, y_0, x1, y_1, fo, fcol, 0);
        fr(u0, v0, u0 + fw, v1); fr(u1 - fw, v0, u1, v1); fr(u0, v0, u1, v0 + fw); fr(u0, v1 - fw, u1, v1);
        for (let j = 1; j < S.mull; j++) { const x = u0 + (u1 - u0) * j / S.mull; strip(x - .03, x + .03, v0, v1, d, d + .09, fcol, 0); }
        if (S.rails) fr(u0, (v0 + v1) / 2 - .03, u1, (v0 + v1) / 2 + .03);
        if (this.style === 'glass' || this.style === 'library' || this.style === 'cube') fr(u0, v0 + (v1 - v0) * .3, u1, v0 + (v1 - v0) * .3 + .05);
        if (S.w < .9) strip(u0 - .1, u1 + .1, v0 - .11, v0, 0, .1, trim);
        if (S.trim) { strip(u0 - .11, u0, v0, v1, 0, .035, C.white, 0); strip(u1, u1 + .11, v0, v1, 0, .035, C.white, 0); strip(u0 - .14, u1 + .14, v1, v1 + .14, 0, .06, C.white, 0); }
        else if (S.arch || this.style === 'red') strip(u0 - .12, u1 + .12, v1, v1 + .22, 0, .05, trim);
      }
      if (prev < len - .002) q(prev, v0, len, v1, 0, col);
      if (S.band && f > 0) strip(0, len, y0 - .12, y0 + .12, 0, .05 + .05 * S.band, trim);
    }
    if (hasW && S.pil && len > 6) for (let k = 0; k <= n; k += S.pil === 2 ? 3 : 1) { const u = Math.min(len - .25, Math.max(.25, m + k * bw)), pw = this.style === 'library' ? .18 : .28; strip(u - pw, u + pw, 0, this.h, 0, this.style === 'tower' ? .55 : this.style === 'library' ? .6 : .16, this.style === 'tower' ? C.pale : col, S.l); }
    if (len > .8 && this.area > 90) strip(-.05, len + .05, 0, this.style === 'house' ? .35 : .6, 0, .07, C.grey);
    if (this.parapet) { q(0, this.h, len, H, 0, col); g.quad(P(len, this.h - .1, -.25), P(0, this.h - .1, -.25), P(0, H, -.25), P(len, H, -.25), [-nx, 0, -nz], 0, 0, len / 3, .3, col, S.l); strip(-.1, len + .1, H, H + .12, -.32, .12, this.style === 'conc' || S.open ? C.grey : C.pale); if (S.roof !== 'dome' && this.area > 500) strip(0, len, this.h - .2, this.h + .08, 0, .12, C.pale); }
  }
  roof(g, w, near, r) {
    const S = this.S, o = this.rings[0], y = this.h, B = this.obb;
    if (S.roof === 'dome') return this.dome(g, y, near);
    if (this.flatRoof) {
      g.flat(this.rings, y, C.roof, L.gravel); if (!near || this.area < 150) return;
      const inside = (x, z, m) => inPoly(x, z, o) && !this.rings.slice(1).some((h) => inPoly(x, z, h)) && o.every((p, i) => segDist(x, z, p, o[(i + 1) % o.length]) > m), ang = -B.a, N = Math.min(26, 2 + this.area / 180 | 0);
      const c = Math.cos(B.a), s = Math.sin(B.a);
      for (let k = 0; k < N; k++) {
        const x = (r() - .5) * B.w, z = (r() - .5) * B.d, px = B.x + x * c - z * s, pz = B.z + x * s + z * c; if (!inside(px, pz, 3)) continue; const t = r();
        if (t < .34) { const bw = 2.2 + r() * 2.4, bh = 1.3 + r() * 1; g.box(px, y + .25 + bh / 2, pz, bw, bh, 1.9, C.pale, L.metal, ang); g.box(px, y + .12, pz, bw + .3, .24, 2.2, C.dark, 0, ang); g.cyl(px, y + .3 + bh, pz, .62, .62, .16, C.dark, 0, 14); for (let j = 0; j < 4; j++) g.box(px + Math.cos(ang) * (bw / 2 + .01), y + .6 + j * .22, pz - Math.sin(ang) * (bw / 2 + .01), .04, .08, 1.5, C.steel, 0, ang); }
        else if (t < .62) { g.cyl(px, y + .45, pz, .14, .14, .9, C.steel, L.chrome, 8); g.cyl(px, y + .95, pz, .26, .2, .18, C.steel, L.chrome, 8); }
        else if (t < .8) { g.box(px, y + .2, pz, 1.9, .4, 1.3, C.white, 0, ang); w?.quad([px - .8, y + .42, pz + .5], [px + .8, y + .42, pz + .5], [px + .8, y + .42, pz - .5], [px - .8, y + .42, pz - .5], [0, 1, 0], 0, 0, 1, 1, new T.Color(.15, .2, .25), 200); }
        else g.rod(V3(px, y + .5, pz), V3(px + c * 5, y + .5, pz + s * 5), .16, C.pale, L.chrome);
      }
      if (this.area > 1400 && inside(B.x, B.z, 5)) { g.box(B.x, y + 1.6, B.z, 9, 3.2, 6, this.tint, S.l, ang); g.box(B.x, y + 3.25, B.z, 9.3, .15, 6.3, C.pale, L.conc, ang); }
      return;
    }
    const lay = S.roof === 'hip' ? L.tile : S.roof === 'glassgable' ? L.fCurtain : L.shingle, col = S.roof === 'hip' ? C.tile : S.roof === 'glassgable' ? C.white : this.style === 'chapel' ? C.slate : this.roofTint, sc = SCALE[lay] || 1.5;
    const rect = this.area / (B.w * B.d) > .8;
    if (rect && S.roof !== 'hip' || this.area < 46) {   // gable on the oriented box
      const long = B.w >= B.d, LN = (long ? B.w : B.d) / 2 + .35, WD = (long ? B.d : B.w) / 2 + .4, a = long ? B.a : B.a + Math.PI / 2, c = Math.cos(a), s = Math.sin(a), rise = WD * (this.style === 'chapel' ? 1.05 : .55);
      const P = (u, h, v) => [B.x + u * c - v * s, h, B.z + u * s + v * c], eave = y - .18, sl = Math.hypot(WD, rise), ny = WD / sl, nv = rise / sl;
      for (const sd of [-1, 1]) {
        const A = P(-LN * sd, eave, WD * sd), D = P(LN * sd, eave, WD * sd), E = P(LN * sd, eave + rise, 0), F = P(-LN * sd, eave + rise, 0); g.quad(A, D, E, F, [-s * nv * sd, ny, c * nv * sd], 0, 0, 2 * LN / sc, sl / sc, col, lay);
        if (near) { const t = .16, dn = (p) => [p[0], p[1] - t, p[2]]; g.quad(dn(A), dn(D), D, A, [-s * sd, 0, c * sd], 0, 0, LN, .1, C.white, 0); g.quad(dn(D), dn(A), dn(F), dn(E), [s * nv * sd, -ny, -c * nv * sd], 0, 0, LN, 1, C.white, 0); }
        const k = g.count, e = sd * (LN - .36), G = [P(e, y, WD * -sd * -1 - sd * .4), P(e, y, -WD * sd + sd * .4), P(e, eave + rise - .1, 0)], nn = [c * sd, 0, s * sd];
        G.forEach((p, i) => g.v(...p, ...nn, [0, WD, WD / 2][i], [0, 0, rise][i] / 1.6, this.tint, S.l)); g.i.push(k, k + 1, k + 2);
      }
      if (near && this.style === 'house' && this.id % 3 === 0) { const p = P(LN * .4, 0, WD * .35); g.box(p[0], y + rise * .7, p[2], .7, rise + .9, .7, C.red, L.brick, -a); }
      if (near && this.style === 'chapel') { const p = P(LN - 1.6, 0, 0); g.box(p[0], y + rise + 1.1, p[2], 1.5, 2.6, 1.5, C.buff2, L.ashlar, -a); g.add(new T.ConeGeometry(1.15, 4.4, 4), mat(p[0], y + rise + 4.5, p[2], 0, Math.PI / 4 - a), C.slate, L.shingle, 3, 3); }
      return;
    }
    // hip: inset the footprint and raise it; the top closes flat (or to a ridge on thin plans)
    const thin = Math.min(B.w, B.d), ins = Math.min(5.2, thin * .3), rise = ins * (S.roof === 'hip' ? .62 : .55), over = S.roof === 'hip' ? .8 : .45, outer = offset(o, over), inner = offset(o, -ins);
    const ok = inner && inner.every((p) => inPoly(p[0], p[1], o)); const top = ok ? inner : o, yt = ok ? y + rise : y + .05;
    for (let i = 0; i < o.length; i++) {
      const j = (i + 1) % o.length, a = outer[i], b = outer[j], e = top[j], d = top[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .05) continue; const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len, run = ins + over, q = Math.hypot(run, rise), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      const k = g.count, n = [nx * rise / q, run / q, nz * rise / q]; for (const [p, yy, v] of [[a, y, 0], [b, y, 0], [e, yt, q], [d, yt, q]]) g.v(p[0], yy, p[1], ...n, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uz) / sc, v / sc, col, lay); g.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
      if (near) { g.quad([a[0], y - .25, a[1]], [b[0], y - .25, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], [nx, 0, nz], 0, 0, len / 2, .1, C.white, 0); const s0 = o[i], s1 = o[j]; g.quad([s0[0], y - .25, s0[1]], [s1[0], y - .25, s1[1]], [b[0], y - .25, b[1]], [a[0], y - .25, a[1]], [0, -1, 0], 0, 0, len / 2, .3, C.white, 0); }
    }
    g.flat([top], yt, col, ok ? L.shingle : lay); if (this.rings.length > 1) return;
  }
  dome(g, y, near) {   // Moby Arena's whale-back roof, lofted from the real footprint
    const o = this.rings[0], dens = []; o.forEach((p, i) => { const q = o[(i + 1) % o.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); for (let k = 0; k < n; k++) dens.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); });
    const R = near ? 16 : 8, n = dens.length, k0 = g.count, rise = 11.5, pos = [];
    for (let j = 0; j <= R; j++) { const t = j / R * Math.PI / 2, s = Math.cos(t), h = Math.sin(t); for (let i = 0; i <= n; i++) { const p = dens[i % n], ov = 1 + .03 * s, skew = (p[0] - this.x) * .05 * s; pos.push([this.x + (p[0] - this.x) * Math.pow(s, .82) * ov, y + Math.pow(h, .9) * (rise - skew), this.z + (p[1] - this.z) * Math.pow(s, .82) * ov]); } }
    for (let j = 0; j <= R; j++) for (let i = 0; i <= n; i++) { const at = (a, b) => pos[Math.max(0, Math.min(R, a)) * (n + 1) + (b + n) % n], A = at(j, i - 1), B = at(j, i + 1), D = at(j - 1, i), E = at(j + 1, i); const u = V3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), v = V3(E[0] - D[0], E[1] - D[1], E[2] - D[2]), N = u.cross(v); if (N.lengthSq() < 1e-6) N.set(0, 1, 0); N.normalize(); if (N.y < 0) N.negate(); const p = pos[j * (n + 1) + i]; g.v(...p, N.x, N.y, N.z, j / 2, i / 12, C.white, L.siding); }
    for (let j = 0; j < R; j++) for (let i = 0; i < n; i++) { const a = k0 + j * (n + 1) + i; g.i.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
    o.forEach((a, i) => { const b = o[(i + 1) % o.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1) g.box((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, l + 1.2, .8, 1.3, C.pale, L.conc, -Math.atan2(b[1] - a[1], b[0] - a[0])); });
  }
  entrance(g, w) {
    const [dx, dz] = this.dir, [nx, nz] = this.out, [mx, mz] = this.doorAt, ry = -Math.atan2(dz, dx), big = this.area > 450 && this.style !== 'house', P = (u, y, o) => [mx + dx * u + nx * o, y, mz + dz * u + nz * o];
    const bx = (u, y, o, W, H, D, c, l = 0) => { const p = P(u, y, o); g.box(p[0], y, p[2], W, H, D, c, l, ry); };
    if (!big) { const house = this.style === 'house'; bx(0, 1.12, .03, 1, 2.1, .08, house ? [C.red, C.green, C.dark, C.wood][this.id % 4] : C.dark, L.shiny); bx(0, 2.24, .05, 1.3, .14, .12, C.white); bx(-.58, 1.1, .05, .14, 2.2, .1, C.white); bx(.58, 1.1, .05, .14, 2.2, .1, C.white); bx(0, .07, .8, 2.4, .14, 1.7, C.grey, L.conc);
      if (house && this.doorLen > 4) { bx(0, 2.62, .95, 2.9, .12, 2.1, this.roofTint, L.shingle); for (const u of [-1.3, 1.3]) { bx(u, 1.3, 1.85, .13, 2.6, .13, C.white); } bx(.43, 1.05, .09, .05, .12, .06, C.gold, L.chrome); } return; }
    const W = Math.min(this.doorLen * .8, this.area > 3000 ? 7 : 4.4), H = 2.7; bx(0, H / 2, .1, W, H, .2, C.bronze); const n = Math.round(W / 1.1);
    for (let i = 0; i < n; i++) { const u0 = -W / 2 + .1 + i * (W - .2) / n, u1 = u0 + (W - .2) / n - .09; w.quad(P(u0, .12, .22), P(u1, .12, .22), P(u1, H - .14, .22), P(u0, H - .14, .22), [nx, 0, nz], 0, 0, 1, 1, new T.Color(.1, .13, .15), 20); bx((i % 2 ? u0 + .12 : u1 - .12), 1.1, .27, .04, .5, .05, C.steel, L.chrome); }
    const D = this.area > 3000 ? 4.2 : 2.8, CW = W + 2.4; bx(0, .05, D / 2 + .3, CW + 1, .1, D + 1.2, C.pale, L.paving);
    if (this.style === 'admin') {      // columned portico
      const PW = Math.min(14, this.doorLen), PD = 4; bx(0, .35, PD / 2, PW + 1, .7, PD, C.pale, L.conc); for (let i = 0; i < 4; i++) bx(0, .6 - i * .17, PD + .2 + i * .38, PW * .6, .17, .8, C.pale, L.conc);
      for (let i = 0; i < 6; i++) { const u = -PW / 2 + .8 + i * (PW - 1.6) / 5, p = P(u, 0, PD - .7); g.cyl(p[0], 4.5, p[2], .46, .38, 7.6, C.white, 0, 20); bx(u, .8, PD - .7, 1.15, .24, 1.15, C.white); bx(u, 8.4, PD - .7, 1.1, .32, 1.1, C.white); }
      bx(0, 9, PD / 2 - .2, PW + .6, 1, PD + .8, C.pale, L.conc); const A = P(-PW / 2 - .4, 9.5, PD + .2), B = P(PW / 2 + .4, 9.5, PD + .2), T3 = P(0, 12, PD + .2), A0 = P(-PW / 2 - .4, 9.5, -.1), B0 = P(PW / 2 + .4, 9.5, -.1), T0 = P(0, 12, -.1); let k = g.count;
      [A, B, T3].forEach((p, i) => g.v(...p, nx, 0, nz, [0, 4, 2][i], [0, 0, 1][i], C.pale, L.ashlar)); g.i.push(k, k + 1, k + 2); g.quad(B, B0, T0, T3, [dx * .33, .94, dz * .33], 0, 0, 2, 4, C.tile, L.tile); g.quad(A0, A, T3, T0, [-dx * .33, .94, -dz * .33], 0, 0, 2, 4, C.tile, L.tile); return;
    }
    bx(0, H + .5, D / 2, CW, .28, D, C.bronze); bx(0, H + .5, D + .02, CW + .05, .32, .05, C.steel, L.chrome); bx(0, H + .34, D / 2, CW - .3, .04, D - .3, C.white);
    for (const u of [-CW / 2 + .25, CW / 2 - .25]) { const p = P(u, 0, D - .25); g.cyl(p[0], (H + .4) / 2, p[2], .11, .11, H + .4, C.steel, L.chrome, 12); }
    for (const u of [-CW / 2 - 1.3, CW / 2 + 1.3]) if (Math.abs(u) < this.doorLen / 2 + 1) { bx(u, .32, 1.2, 1.7, .64, 1, C.pale, L.conc); const p = P(u, 0, 1.2); g.ball(p[0], .9, p[2], .75, .5, .55, lin('#4b7a3a'), L.grass, 8, 6); }
  }
  sign() {        // building name on the canopy / over the door
    if (this.signMesh) return this.signMesh; const W = Math.min(this.doorLen * .95, Math.max(4, this.name.length * .42)), gold = this.kind === 1;
    const t = textTexture(1024, 128, (c, w, h) => { c.fillStyle = gold ? '#1e4d2b' : '#26292c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8c372'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let f = 72; do c.font = `700 ${f}px Georgia,serif`; while (c.measureText(this.name).width > w - 60 && (f -= 3) > 20); c.fillText(this.name, w / 2, h / 2 + 3); });
    const m = new T.Mesh(new T.PlaneGeometry(W, W / 8), new T.MeshStandardMaterial({ map: t, roughness: .5, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .12 })), o = this.style === 'admin' ? 4.62 : this.area > 450 ? (this.area > 3000 ? 4.3 : 2.9) : .14;
    m.position.set(this.doorAt[0] + this.out[0] * o, this.style === 'admin' ? 9 : this.area > 450 ? 3.5 + W / 32 : 2.8, this.doorAt[1] + this.out[1] * o); m.rotation.y = Math.atan2(this.out[0], this.out[1]); return this.signMesh = m;
  }
}
export function inPoly(x, z, o) { let c = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) if ((o[i][1] > z) !== (o[j][1] > z) && x < (o[j][0] - o[i][0]) * (z - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) c = !c; return c; }
export function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
function offset(o, d) { const n = o.length; return o.map((p, i) => { const a = o[(i + n - 1) % n], b = o[(i + 1) % n], l0 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l1 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, n0 = [-(p[1] - a[1]) / l0, (p[0] - a[0]) / l0], n1 = [-(b[1] - p[1]) / l1, (b[0] - p[0]) / l1], k = d / Math.max(.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]); return [p[0] + (n0[0] + n1[0]) * k, p[1] + (n0[1] + n1[1]) * k]; }); }
function obb(o) { let best = null; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.5) continue; const t = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(t), s = Math.sin(t); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of o) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); } const A = (x1 - x0) * (z1 - z0); if (!best || A < best.A - .5) { const u = (x0 + x1) / 2, v = (z0 + z1) / 2; best = { A, a: t, w: x1 - x0, d: z1 - z0, x: u * c - v * s, z: u * s + v * c }; } } return best || { A: 1, a: 0, w: 1, d: 1, x: o[0][0], z: o[0][1] }; }

// Cells of buildings swap between the coarse and the detailed mesh around the player.
export class City {
  constructor(data, mats, scene, q) {
    this.list = data.buildings.map((d, i) => new Building(d, i)); this.mats = mats; this.scene = scene; this.q = q; this.cells = new Map(); const S = 110;
    for (const b of this.list) { const k = Math.floor(b.x / S) + ',' + Math.floor(b.z / S); let c = this.cells.get(k); if (!c) this.cells.set(k, c = { bs: [], x: 0, z: 0 }); c.bs.push(b); }
    for (const c of this.cells.values()) {
      c.x0 = Math.min(...c.bs.map((b) => b.x - b.r)); c.x1 = Math.max(...c.bs.map((b) => b.x + b.r)); c.z0 = Math.min(...c.bs.map((b) => b.z - b.r)); c.z1 = Math.max(...c.bs.map((b) => b.z + b.r));
      const g = new Geo(); c.bs.forEach((b) => b.far(g)); c.far = new T.Mesh(g.build(), mats.uber); c.far.castShadow = c.far.receiveShadow = true; c.far.matrixAutoUpdate = false; scene.add(c.far);
    }
  }
  dist(c, x, z) { return Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1)); }
  update(x, z, all = false) {
    const R = this.q.detail; let built = 0; const order = [...this.cells.values()].map((c) => [this.dist(c, x, z), c]).sort((a, b) => a[0] - b[0]);
    for (const [d, c] of order) {
      if (d < R && !c.near) {
        if (built && !all) continue; built++; const g = new Geo(), w = new Geo(); c.bs.forEach((b) => b.near(g, w)); c.near = new T.Group();
        const a = new T.Mesh(g.build(), this.mats.uber); a.castShadow = a.receiveShadow = true; c.near.add(a); const wg = w.build(); if (wg) { const e = new T.Mesh(wg, this.mats.glass); e.receiveShadow = true; c.near.add(e); }
        for (const b of c.bs) if (b.kind && b.area > 60) c.near.add(b.sign()); this.scene.add(c.near);
      }
      if (c.near) { const on = d < R + 15; c.near.visible = on; c.far.visible = !on; if (d > R + 160) { this.scene.remove(c.near); c.near.traverse((m) => { if (m.geometry) { m.geometry.dispose(); if (m.material.map) { m.material.map.dispose(); m.material.dispose(); } } }); c.bs.forEach((b) => b.signMesh = null); c.near = null; c.far.visible = true; } }
    }
  }
}
