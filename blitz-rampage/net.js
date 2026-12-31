// Phone controllers. The phone and the game talk directly over WebRTC; a public PeerJS server only
// introduces them by a random code, and nothing is contacted until the player opens the Phones panel.
const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), q = new URLSearchParams(location.search);
export const netOpts = () => local && q.get('peer') ? { host: location.hostname, port: +q.get('peer'), path: '/', debug: 0 } : { debug: 0 };
export const idOf = c => 'k2-blitz-' + c;
export const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
let lib; export const loadPeer = base => lib ||= new Promise((ok, no) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = new URL('../vendor/peerjs-1.5.5.min.js', base); s.onload = () => window.Peer ? ok(window.Peer) : no(new Error('peer')); s.onerror = () => { lib = null; no(new Error('peer')); }; document.head.append(s); });
export class Host {
  constructor(input, on) { this.input = input; this.on = on; this.code = null; this.state = 'off'; this.conns = new Map(); this.sent = new Map(); this.tries = 0; }
  async open() {
    if (this.peer && !this.peer.destroyed) return; this.state = 'connecting'; this.on('state'); let Peer; try { Peer = await loadPeer(import.meta.url); } catch { this.state = 'error'; this.on('state'); return; }
    if (!this.code) this.code = [...crypto.getRandomValues(new Uint32Array(5))].map(n => AB[n % AB.length]).join(''); const p = this.peer = new Peer(idOf(this.code), netOpts());
    p.on('open', () => { this.state = 'ready'; this.tries = 0; this.on('state'); });
    p.on('connection', c => { const id = 'ph-' + clean(c.metadata?.id || Math.random().toString(36)); if (this.conns.size >= 4 && !this.conns.has(id)) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 400); }); return; }
      c.on('open', () => { this.conns.get(id)?.close(); this.conns.set(id, c); this.sent.delete(id); if (!this.input.phones.has(id)) this.input.phones.set(id, { s: { x: 0, y: 0, turbo: false, b: {}, hit: {} }, name: String(c.metadata?.n || 'Phone').slice(0, 12) }); this.input.phones.get(id).on = true; this.on('join', id); });
      c.on('data', m => { if (!m || typeof m !== 'object') return; c.seen = performance.now(); if (m.t === 'p') return; if (m.t === 'bye') { c.close(); bye(); return; } const ph = this.input.phones.get(id); if (!ph) return; if (m.t === 'i') { const n = v => Math.max(-1, Math.min(1, +v || 0)); const was = ph.s.b, b = Object.fromEntries(['A', 'B', 'X', 'Y', 'L', 'R'].filter((_, i) => m.b >> i & 1).map(k => [k, true])), hit = ph.s.hit || {}; for (const k in b) if (!was[k]) hit[k] = true; ph.s = { x: n(m.x), y: n(m.y), turbo: !!m.u, b, hit }; this.input.last = id; } else this.on('msg', id, m); });
      const bye = () => { if (this.conns.get(id) !== c) return; this.conns.delete(id); const ph = this.input.phones.get(id); if (ph) { ph.on = false; ph.s = { x: 0, y: 0, turbo: false, b: {} }; } this.on('leave', id); }; c.on('close', bye); c.on('error', bye); c.seen = performance.now(); const w = setInterval(() => { if (this.conns.get(id) !== c) { if (c.open === false) clearInterval(w); return; } if (performance.now() - c.seen > 9000) { clearInterval(w); c.close(); bye(); } }, 1500); });
    p.on('disconnected', () => { if (!p.destroyed && this.tries++ < 6) setTimeout(() => !p.destroyed && p.reconnect(), 1200 * this.tries); });
    p.on('error', e => { if (e.type === 'unavailable-id') { this.code = null; p.destroy(); this.peer = null; this.open(); return; } if (['network', 'server-error', 'socket-error', 'browser-incompatible', 'ssl-unavailable'].includes(e.type) && !this.conns.size) { this.state = 'error'; p.destroy(); this.peer = null; this.on('state'); } });
  }
  send(id, m) { const c = this.conns.get(id); if (c?.open) c.send(m); }
  sync(id, m) { const s = JSON.stringify(m); if (this.sent.get(id) === s) return; this.sent.set(id, s); this.send(id, m); }
  url() { return new URL('../controller/blitz-rampage.html' + (netOpts().host ? '?peer=' + netOpts().port : '') + '#' + this.code, import.meta.url).href; }
}
