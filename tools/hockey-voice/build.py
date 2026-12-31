"""Render the hockey booth with Kokoro (Apache-2.0 weights) into hockey-3d/voice/*.vox.

  pip install kokoro-onnx soundfile     (ffmpeg is also needed)
  python3 build.py MODEL.onnx VOICES.bin [--jobs 4] [--only common,t-NY] [--missing]

Model files: github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0.
A pack is a 4-byte little-endian header length, a JSON header {key: [offset, bytes, seconds]}, then MP3 clips.
"""
import argparse, json, os, struct, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'hockey-3d' / 'voice'
VOICE = {'pbp': 'af_bella', 'color': 'am_michael', 'pa': 'am_fenrir'}
PACE = {'pbp': (1.0, .08), 'color': (1.0, 0), 'pa': (.8, .06)}
SAY = {'Dufresne': 'Doo-frain', 'States Cup': 'State\'s Cup'}  # respellings for words the model gets wrong
K = None

def init(model, voices):
    global K
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1
    K = Kokoro.from_session(ort.InferenceSession(model, o, providers=['CPUExecutionProvider']), voices)

def clip(role, heat, text):
    import numpy as np
    a, b = PACE[role]
    for w, s in SAY.items(): text = text.replace(w, s)
    x, sr = K.create(text, voice=VOICE[role], speed=a + b * heat, lang='en-us')
    on = np.flatnonzero(np.abs(x) > .012)
    x = x[max(0, on[0] - sr // 50):on[-1] + sr // 12]
    n = sr // 100; x[-n:] *= np.linspace(1, 0, n)
    rms = np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)); x = np.tanh(x * (.17 / rms) * 1.1)
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k', '-f', 'mp3', '-'], input=x.astype('<f4').tobytes(), stdout=subprocess.PIPE, check=True).stdout
    return mp3, round(len(x) / sr, 2)

def pack(job):
    name, items = job; head, body = {}, b''
    for key, role, heat, text in items:
        m, d = clip(role, heat, text); head[key] = [len(body), len(m), d]; body += m
    h = json.dumps(head, separators=(',', ':')).encode()
    tmp = OUT / (name + '.tmp'); tmp.write_bytes(struct.pack('<I', len(h)) + h + body); os.replace(tmp, OUT / (name + '.vox'))
    return name, len(body), sum(v[2] for v in head.values())

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('model'); p.add_argument('voices'); p.add_argument('--jobs', type=int, default=os.cpu_count()); p.add_argument('--only'); p.add_argument('--missing', action='store_true')
    a = p.parse_args(); OUT.mkdir(exist_ok=True); jobs = {}
    for name, *item in json.loads(subprocess.check_output(['node', str(HERE / 'dump.mjs')])): jobs.setdefault(name, []).append(item)
    if a.only: jobs = {k: v for k, v in jobs.items() if k in a.only.split(',')}
    if a.missing: jobs = {k: v for k, v in jobs.items() if not (OUT / (k + '.vox')).exists()}
    with ProcessPoolExecutor(a.jobs, initializer=init, initargs=(a.model, a.voices)) as ex:
        for i, r in enumerate(ex.map(pack, jobs.items())): print(i + 1, '/', len(jobs), *r, flush=True)
