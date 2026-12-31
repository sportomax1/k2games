// Phone controllers over WebRTC. The public PeerJS server only introduces the two devices by a random
// code, and nothing is contacted until the player opens the Controllers panel.
const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), qp = new URLSearchParams(location.search);
export const netOpts = () => (local && qp.get('peer') ? { host: location.hostname, port: +qp.get('peer'), path: '/', debug: 0 } : { debug: 0 });
export const idOf = (c) => 'k2-hky50-' + c;
export const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const BITS = { shoot: 1, pass: 2, sprint: 4, line: 8, pull: 16 };
let lib; export const loadPeer = () => lib ||= new Promise((ok, no) => { if (window.Peer) { ok(window.Peer); return; } const s = document.createElement('script'); s.src = new URL('../vendor/peerjs-1.5.5.min.js', import.meta.url); s.onload = () => (window.Peer ? ok(window.Peer) : no(new Error('peer'))); s.onerror = () => { lib = null; no(new Error('peer')); }; document.head.append(s); });
export class Host {
  constructor(on) { this.on = on; this.state = 'off'; this.conns = new Map(); this.tries = 0; }
  async open() {
    if (this.peer && !this.peer.destroyed) return; this.state = 'connecting'; this.on('state'); let Peer; try { Peer = await loadPeer(); } catch { this.state = 'error'; this.on('state'); return; }
    this.code ||= [...crypto.getRandomValues(new Uint32Array(5))].map((n) => AB[n % AB.length]).join(''); const p = this.peer = new Peer(idOf(this.code), netOpts());
    p.on('open', () => { this.state = 'ready'; this.tries = 0; this.on('state'); });
    p.on('connection', (c) => {
      const id = 'ph-' + (clean(c.metadata?.id) || Math.random().toString(36).slice(2, 7)); c.on('open', () => { if (this.conns.size >= 4 && !this.conns.has(id)) { c.send({ t: 'full' }); setTimeout(() => c.close(), 400); return; } const old = this.conns.get(id); this.conns.set(id, c); old?.close(); c.seen = performance.now(); this.on('join', id); });
      c.on('data', (m) => { if (!m || typeof m !== 'object' || this.conns.get(id) !== c) return; c.seen = performance.now(); if (m.t === 'i') { const n = (v) => Math.max(-1, Math.min(1, +v || 0)); this.on('input', id, { x: n(m.x), y: n(m.y), b: m.b & 31 }); } else if (m.t === 'bye') c.close(); });
      const bye = () => { if (this.conns.get(id) === c) { this.conns.delete(id); this.on('leave', id); } }; c.on('close', bye); c.on('error', bye);
    });
    this.watch ||= setInterval(() => { for (const c of this.conns.values()) if (performance.now() - c.seen > 9000) c.close(); }, 2000);
    p.on('disconnected', () => { if (!p.destroyed && this.tries++ < 6) setTimeout(() => !p.destroyed && p.reconnect(), 1200 * this.tries); });
    p.on('error', (e) => { if (e.type === 'unavailable-id') { this.code = null; p.destroy(); this.peer = null; this.open(); } else if (['network', 'server-error', 'socket-error', 'browser-incompatible', 'ssl-unavailable'].includes(e.type) && !this.conns.size) { this.state = 'error'; p.destroy(); this.peer = null; this.on('state'); } });
  }
  send(id, m) { const c = this.conns.get(id); if (c?.open) c.send(m); }
  url() { return new URL(`../controller/hockey.html${netOpts().host ? '?peer=' + netOpts().port : ''}#${this.code}`, import.meta.url).href; }
}
