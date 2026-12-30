// What the game and the phone page share: how they find each other. The two talk directly
// (WebRTC). A public PeerJS server only introduces them, by a random code; nothing about the
// player is sent, and nothing at all until a phone is asked for.
import '../../../vendor/peerjs-1.5.5.min.js';
export const Peer = window.Peer;
const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LEN = 6;
export const newCode = () => [...crypto.getRandomValues(new Uint32Array(LEN))].map(n => AB[n % AB.length]).join('');
export const clean = s =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, LEN);
export const idOf = code => 'k2-hoop-city-' + code;
export const lobbyId = code => 'k2-hoop-city-L-' + code;
export const netOpts = () => ({ debug: 0, ...(globalThis.HC_NET || {}) });
