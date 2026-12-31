"""Retargets Carnegie Mellon motion capture onto the baseball rig and packs it into baseball-3d/assets/mocap.bin.

Usage: python3 bake_mocap.py DIR_WITH_BVH ../../baseball-3d/assets/mocap.bin
Takes (free for any use, mocap.cs.cmu.edu; BVH conversion by Bruce Hahne):
  124_01 baseball pitch, 124_07 baseball swing, 35_01 walk, 35_17 jog, 09_01 run
Every frame holds the hips (in leg lengths), the lower ankle's height, and a root-space rotation per bone.
Limbs hang down -y when their rotation is identity; the trunk stands upright.
"""
import json, struct, sys, gzip
import numpy as np

BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'uarmL', 'farmL', 'uarmR', 'farmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']

def load(path):
    L = open(path).read().split('\n'); names, par, off, ch, st = [], [], [], [], []
    for i, l in enumerate(L):
        t = l.split()
        if not t: continue
        if t[0] in ('ROOT', 'JOINT', 'End'): names.append(t[1] if t[0] != 'End' else names[st[-1]] + '_e'); par.append(st[-1] if st else -1); off.append([0, 0, 0]); ch.append(0)
        elif t[0] == '{': st.append(len(names) - 1)
        elif t[0] == '}': st.pop()
        elif t[0] == 'OFFSET': off[st[-1]] = [float(x) for x in t[1:4]]
        elif t[0] == 'CHANNELS': ch[st[-1]] = int(t[1])
        elif t[0] == 'MOTION': break
    dt = float(L[i + 2].split()[-1]); D = np.array([[float(x) for x in l.split()] for l in L[i + 3:] if l.strip()]); F = len(D); off = np.array(off, float)
    P = np.zeros((F, len(names), 3)); R = np.zeros((F, len(names), 3, 3)); c = 0
    def rot(a, ax):
        a = np.radians(a); C, S = np.cos(a), np.sin(a); m = np.zeros((F, 3, 3)); j, k = (ax + 1) % 3, (ax + 2) % 3; m[:, ax, ax] = 1; m[:, j, j] = C; m[:, k, k] = C; m[:, k, j] = S; m[:, j, k] = -S; return m
    for n in range(len(names)):
        if ch[n] == 6: pos = D[:, c:c + 3]; c += 3
        r = np.eye(3)[None].repeat(F, 0)
        if ch[n]: r = rot(D[:, c], 2) @ rot(D[:, c + 1], 1) @ rot(D[:, c + 2], 0); c += 3
        if par[n] < 0: P[:, n] = pos; R[:, n] = r
        else: R[:, n] = R[:, par[n]] @ r; P[:, n] = P[:, par[n]] + np.einsum('fij,j->fi', R[:, par[n]], off[n])
    return {n: k for k, n in enumerate(names)}, P, R, dt

def norm(v): return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def basis(seg, fwd):  # the same frame the game's two-bone IK builds
    y = -norm(seg); x = norm(np.cross(y, fwd)); return np.stack([x, y, np.cross(x, y)], -1)
def quat(m):
    q = np.empty(m.shape[:-2] + (4,)); 
    for i in np.ndindex(m.shape[:-2]):
        a = m[i]; t = np.trace(a)
        K = np.array([[a[0, 0] - a[1, 1] - a[2, 2], 0, 0, 0], [a[0, 1] + a[1, 0], a[1, 1] - a[0, 0] - a[2, 2], 0, 0], [a[0, 2] + a[2, 0], a[1, 2] + a[2, 1], a[2, 2] - a[0, 0] - a[1, 1], 0], [a[2, 1] - a[1, 2], a[0, 2] - a[2, 0], a[1, 0] - a[0, 1], t]]) / 3
        q[i] = np.linalg.eigh(K)[1][:, 3]
    return q

class Take:
    def __init__(s, path):
        J, P, R, s.dt = load(path); D = R @ np.swapaxes(R[:1], -1, -2)  # turn away from the T-pose in frame 0
        f = lambda n: D[:, J[n]] @ np.array([0, 0, 1.0]); d = lambda a, b: P[:, J[b]] - P[:, J[a]]
        s.leg = np.linalg.norm(d('LeftUpLeg', 'LeftLeg')[0]) + np.linalg.norm(d('LeftLeg', 'LeftFoot')[0]); m = {'hips': D[:, 0], 'spine': D[:, J['Spine']], 'chest': D[:, J['Spine1']], 'neck': D[:, J['Neck1']], 'head': D[:, J['Head']]}
        for S, w in (('L', 'Left'), ('R', 'Right')):
            m['uarm' + S] = basis(d(w + 'Arm', w + 'ForeArm'), f(w + 'Arm')); m['farm' + S] = basis(d(w + 'ForeArm', w + 'Hand'), f(w + 'ForeArm'))
            m['thigh' + S] = basis(d(w + 'UpLeg', w + 'Leg'), f(w + 'UpLeg')); m['shin' + S] = basis(d(w + 'Leg', w + 'Foot'), f(w + 'Leg')); m['foot' + S] = D[:, J[w + 'Foot']]
        s.M = np.stack([m[b] for b in BONES], 1)[1:]; s.H = P[1:, J['LeftUpLeg']] / 2 + P[1:, J['RightUpLeg']] / 2
        s.L, s.R = P[1:, J['LeftFoot']], P[1:, J['RightFoot']]; s.lw, s.rw = P[1:, J['LeftHand']], P[1:, J['RightHand']]; s.n = len(s.M)
    def turn(s, v, to):  # yaw everything so that direction v faces `to` (radians from +z toward +x)
        a = to - np.arctan2(v[0], v[2]); c, k = np.cos(a), np.sin(a); Y = np.array([[c, 0, k], [0, 1, 0], [-k, 0, c]]); s.M = Y @ s.M
        for n in ('H', 'L', 'R', 'lw', 'rw'): setattr(s, n, getattr(s, n) @ Y.T)
    def speed(s, w): v = np.linalg.norm(np.gradient(w, s.dt, axis=0), axis=1); return np.convolve(v, np.ones(5) / 5, 'same')
    def clip(s, times, origin, travel=True):
        x = np.clip(np.asarray(times) / s.dt, 0, s.n - 1.001); i = x.astype(int); f = (x - i)[:, None]; at = lambda A: A[i] * (1 - f) + A[i + 1] * f
        q0, q1 = quat(s.M[i]), quat(s.M[i + 1]); q1 *= np.where((q0 * q1).sum(-1, keepdims=True) < 0, -1, 1); q = norm(q0 * (1 - f[..., None]) + q1 * f[..., None])
        for k in range(1, len(q)): q[k] *= np.where((q[k] * q[k - 1]).sum(-1, keepdims=True) < 0, -1, 1)
        floor = np.percentile(np.minimum(s.L[:, 1], s.R[:, 1]), 4); p = (at(s.H) - origin * [1, 0, 1] - [0, floor, 0]) / s.leg; clear = np.maximum(0, np.minimum(at(s.L)[:, 1], at(s.R)[:, 1]) - floor) / s.leg
        if not travel: p[:, 2] -= np.polyval(np.polyfit(np.arange(len(p)), p[:, 2], 1), np.arange(len(p))); p[:, 0] -= p[:, 0].mean()
        return {'p': p, 'c': clear, 'q': q}

def seam(c, k):  # cross-fades the overlap so a loop closes; c has k extra frames past the end
    n = len(c['p']) - k; o = {}
    for a in 'pcq':
        v = c[a]; w = (np.arange(k) / k).reshape((k,) + (1,) * (v.ndim - 1)); t = v[n:].copy()
        if a == 'q': t *= np.where((t * v[:k]).sum(-1, keepdims=True) < 0, -1, 1)
        h = t * (1 - w) + v[:k] * w; o[a] = np.concatenate([norm(h) if a == 'q' else h, v[k:n]])
    return o

def main(src, out, info=False):
    clips = {}
    # ---- pitch: plate toward +z, back foot on the rubber, release 1.12 s in
    t = Take(src + '/124_01.bvh'); rel = int(np.argmax(t.speed(t.rw))); kick = int(np.argmax(t.L[:rel, 1])); land = rel; 
    while t.L[land - 1, 1] <= t.L[land, 1] + 1e-3 or t.L[land, 1] < np.percentile(t.L[:, 1], 25): land -= 1
    t.turn(t.L[rel] - t.R[kick], 0); piv = t.R[kick].copy(); f = 60; T = np.arange(0, 1.12 + 1.05, 1 / f); r = rel * t.dt - .008
    pre = np.interp(T, [0, .5, .86, 1.12], [r - 1.5, r - .72, r - .27, r]); clips['pitch'] = {**t.clip(np.where(T <= 1.12, pre, r + (T - 1.12)), piv + [.1 * t.leg, 0, 0]), 'fps': f}
    print('pitch release', r, 'kick', kick * t.dt, 'land', land * t.dt, 'stride/leg', np.linalg.norm((t.L[rel] - piv)[[0, 2]]) / t.leg)
    T = np.arange(0, .86, 1 / f); clips['throw'] = {**t.clip(np.interp(T, [0, .3, .86], [r - .36, r, r + .56]), t.R[int((r - .3) / t.dt)] + [.1 * t.leg, 0, 0]), 'fps': f}
    # ---- swing: pitcher toward +x (the batter's left), contact when the hands are fastest
    t = Take(src + '/124_07.bvh'); v = t.speed((t.lw + t.rw) / 2); h = int(5 / t.dt); con = int(np.argmax(v[:h])); st = int(1.2 / t.dt); t.turn(t.L[st] - t.R[st], np.pi / 2); mid = (t.L[st] + t.R[st]) / 2; c = con * t.dt
    print('swing contact', c, 'peak', v[con] / t.leg)
    clips['stance'] = {**t.clip(np.arange(.9, 2.0, 1 / 30), mid), 'fps': 30}; clips['load'] = {**t.clip(np.linspace(c - .85, c - .2, 24), mid), 'fps': 30}
    clips['swing'] = {**t.clip(np.concatenate([np.linspace(c - .2, c, 18, endpoint=False), np.arange(c, c + 1.3, 1 / 60)]), mid), 'fps': 60}
    # ---- gaits: one stride pair from left foot strike to left foot strike
    for n, fn in (('walk', '35_01'), ('jog', '35_17'), ('run', '09_01')):
        t = Take(f'{src}/{fn}.bvh'); t.turn(t.H[-1] - t.H[0], 0); X = np.concatenate([t.L - t.H, t.R - t.H, t.lw - t.H, t.rw - t.H], 1); z = X[:, 2]
        lag = min(range(int(.5 / t.dt), min(int(1.3 / t.dt), t.n - 12)), key=lambda k: np.linalg.norm(X[k:] - X[:-k], axis=1).mean()); a = int(z[:max(8, t.n - lag - 6)].argmax()); b = a + lag; per = (b - a) * t.dt; spd = np.linalg.norm((t.H[b] - t.H[a])[[0, 2]]) / t.leg / per; ex = min(6, int((t.n - 2 - b) * t.dt / (per / 32)))
        cl = t.clip(a * t.dt + np.arange(32 + max(1, ex)) * per / 32, t.H[a], False); clips[n] = {**seam(cl, max(1, ex)), 'fps': 32 / per, 'len': per * spd}; print(n, 'period', per, 'speed (legs/s)', spd, 'seam', ex)
    meta, buf = {}, b''
    for n, c in clips.items():
        F = len(c['p']); d = np.concatenate([c['p'] * 8000, c['c'][:, None] * 8000, c['q'].reshape(F, -1) * 32000], 1).round().astype('<i2'); meta[n] = {'o': len(buf) // 2, 'n': F, 'fps': round(c['fps'], 3), **({'len': round(c['len'], 4)} if 'len' in c else {})}; buf += d.tobytes()
    h = json.dumps({'bones': BONES, 'clips': meta}, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4); open(out, 'wb').write(gzip.compress(struct.pack('<I', len(h)) + h + buf, 9, mtime=0)); print({k: v['n'] for k, v in meta.items()})

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
