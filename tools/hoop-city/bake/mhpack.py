import gzip,json,numpy as np
A='/tmp/claude-0/s/824741791463/scratchpad/mh/x-ara3d-data-1.4.0/package/assets/'
def load(f):
    b=open(A+f,'rb').read()
    if b[:2]==b'\x1f\x8b': b=gzip.decompress(b)
    n=int.from_bytes(b[4:8],'little'); d=json.loads(b[8:8+n]); o=8+n; r={}
    for a in d['arrays']:
        t=dict(Uint32Array='<u4',Uint8Array='u1',Float32Array='<f4',Uint16Array='<u2',Int16Array='<i2')[a['type']]
        r[a['name']]=np.frombuffer(b,t,a['length'],o+a['offset']).copy()
    return d['meta'],r
class Targets:
    def __init__(s): s.m,s.a=load('targets.pack')
    def get(s,name,nv):
        o,n,sc=s.m['targets'][name]; d=np.zeros((nv,3))
        ix=s.a['idx'][o:o+n].astype(int)
        for k,c in enumerate('xyz'):
            v=(s.a[c+'lo'][o:o+n].astype(np.uint16)|(s.a[c+'hi'][o:o+n].astype(np.uint16)<<8)).astype(np.int16)
            d[ix,k]=np.cumsum(v.astype(np.int64)).astype(np.int16)*sc
        return d,ix
