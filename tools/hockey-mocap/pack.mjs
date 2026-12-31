// Picks the captured clips hockey uses out of the set already retargeted for Blitz Rampage.
// usage: node tools/hockey-mocap/pack.mjs   writes hockey-3d/mocap.js
import { writeFileSync } from 'fs'; import { RAW } from '../../blitz-rampage/mocap.js';
const KEEP = ['walk', 'happy', 'hops', 'strut', 'highfive', 'chicken', 'salsa', 'charleston', 'kazatsky', 'breakdance', 'backflip', 'sideflip'];
const o = Object.fromEntries(KEEP.map((k) => [k, RAW[k]]));
writeFileSync(new URL('../../hockey-3d/mocap.js', import.meta.url), `// Motion capture from the Carnegie Mellon Graphics Lab database (mocap.cs.cmu.edu, created with funding from NSF EIA-0196217).
// 30 frames a second; 16 bones x 3 local XYZ angles, then hip position; 1/3000 units. Packed by tools/hockey-mocap/pack.mjs.
export const RAW = ${JSON.stringify(o)};\n`); console.log(Object.entries(o).map(([k, v]) => k + ' ' + v.n).join(', '));
