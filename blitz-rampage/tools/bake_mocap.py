"""Retarget Carnegie Mellon motion capture (mocap.cs.cmu.edu, free for any use) to the game's 16-bone rig.
usage: python3 tools/bake_mocap.py <folder of cmu-mocap BVH data>   writes ../mocap.js"""
import sys, glob, os, base64, json
import numpy as np
from bvh import load, fk
SRC = ['Hips', 'Spine', 'Spine1', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
PAR = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
Rz = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
Ry = lambda a: np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
def euler(R):  # three.js XYZ
    y = np.arcsin(np.clip(R[:, 0, 2], -1, 1)); return np.stack([np.arctan2(-R[:, 1, 2], R[:, 2, 2]), y, np.arctan2(-R[:, 0, 1], R[:, 0, 0])], -1)
def smooth(e):  # pick the euler solution nearest the last frame
    for i in range(1, len(e)):
        p = e[i - 1]; c = [e[i], np.array([e[i][0] + np.pi, np.pi - e[i][1], e[i][2] + np.pi])]; c = [q - np.round((q - p) / 2 / np.pi) * 2 * np.pi for q in c]; e[i] = min(c, key=lambda q: np.abs(q - p).sum())
    return e
def clip(root, name, a, b, gait=False, peak=False, turn=0):
    J, T, D = load(glob.glob(f'{root}/*/{name}.bvh')[0]); n = [j['n'] for j in J]; ix = [n.index(s) for s in SRC]; G0, P0 = fk(J, T); G, P = fk(J, D); hip = P[0]; S = .98 / 17.6
    arm = {4: 1, 5: 1, 6: 1, 7: -1, 8: -1, 9: -1}; g = [np.einsum('nij,jk->nik', G[i], G0[i][0].T) @ (Rz(arm[k] * np.pi / 2) if k in arm else np.eye(3)) for k, i in enumerate(ix)]
    if gait:
        v = hip[-1] - hip[0]; yaw = np.arctan2(v[0], v[2]); f = np.array([np.sin(yaw), 0, np.cos(yaw)]); side = 0
        for side, foot in enumerate((12, 15)):  # a stride runs from one strike to the next of the same foot
            rel = (P[ix[foot]] - hip) @ f; k = [i for i in range(1, len(rel) - 1) if rel[i] == rel[max(0, i - 2):i + 3].max() and rel[i] > .6 * rel.max()]
            if len(k) > 1: break
        a, b = k[0], k[1] + 1; print(name, 'cycle', a, b, 'yards', round(float((hip[b - 1] - hip[a]) @ f * S), 2), 'speed', round(float((hip[b - 1] - hip[a]) @ f * S) / ((b - 1 - a) / 30), 2))
    else:
        if peak:
            r = P[ix[9]] - hip; sp = np.linalg.norm(np.diff(r, axis=0), axis=1); c = a + int(sp[a:b].argmax()); print(name, 'release', c, sp[c]); a, b = c - 15, c + 13
        z = G[0][a] @ G0[0][0].T; yaw = np.arctan2(z[0, 2], z[2, 2]) + turn
    dist = float(np.linalg.norm((hip[b - 1] - hip[a])[[0, 2]]) * S); Y = Ry(-yaw); g = [np.einsum('ij,njk->nik', Y, q[a:b]) for q in g]; h = (hip[a:b] - hip[a]) @ Y.T * S; h[:, 1] = hip[a:b, 1] * S; m = b - a; t = np.linspace(0, 1, m)[:, None]; h[:, [0, 2]] -= t * h[-1, [0, 2]]
    out = np.concatenate([smooth(euler(g[k] if p < 0 else np.einsum('nji,njk->nik', g[p], g[k]))) for k, p in enumerate(PAR)] + [h], 1)
    if gait:
        out -= (t - .5) * (out[-1] - out[0]); u = np.linspace(0, m - 1, 33); out = np.stack([np.interp(u, np.arange(m), out[:, c]) for c in range(51)], 1)
        if side: out = np.concatenate([out[16:], out[1:17]])  # start on the left foot
    q = np.clip(np.round(out * 3000), -32767, 32767).astype('<i2'); return dict(n=len(q), d=round(dist, 3), b=base64.b64encode(q.tobytes()).decode())
R = sys.argv[1]; C = dict(
    walk=clip(R, '02_01', 0, 0, True), run=clip(R, '102_05', 0, 0, True), throw=clip(R, '33_01', 470, 510, peak=True),
    chicken=clip(R, '18_15', 45, 200), happy=clip(R, '79_69', 24, 170), salsa=clip(R, '60_01', 296, 440), charleston=clip(R, '93_03', 8, 100), kazatsky=clip(R, '90_30', 118, 300), backflip=clip(R, '88_01', 0, 44), sideflip=clip(R, '90_08', 36, 80), breakdance=clip(R, '90_28', 62, 190), hops=clip(R, '33_02', 135, 300), strut=clip(R, '91_33', 280, 420), highfive=clip(R, '20_11', 12, 57))
o = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mocap.js'); open(o, 'w').write('// Motion capture from the Carnegie Mellon Graphics Lab database (mocap.cs.cmu.edu, created with funding from NSF EIA-0196217),\n// retargeted to the game rig by tools/bake_mocap.py. 30 frames a second, 16 bones x 3 angles plus hip position, 1/3000 units.\nexport const RAW = ' + json.dumps(C).replace('"n"', 'n').replace('"d"', 'd').replace('"b"', 'b') + ';\n'); print({k: v['n'] for k, v in C.items()}, os.path.getsize(o))
