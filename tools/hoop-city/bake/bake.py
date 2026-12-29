import gzip,json,math,sys,os,io,base64,numpy as np
from scipy.spatial import cKDTree
from PIL import Image,ImageDraw,ImageFilter
exec(open('mhpack.py').read())
_g=Targets.get
def get(s,name,nv):
    o,n,sc=s.m['targets'][name]; d=np.zeros((nv,3)); ix=np.cumsum(s.a['idx'][o:o+n].astype(np.int64))&0xffff
    for k,c in enumerate('xyz'):
        v=(s.a[c+'lo'][o:o+n].astype(np.uint16)|(s.a[c+'hi'][o:o+n].astype(np.uint16)<<8)).astype(np.int16)
        d[ix,k]=np.cumsum(v.astype(np.int64)).astype(np.int16)*sc
    return d
T=Targets(); M,B=load('base.pack'); P0=B['positions'].reshape(-1,3).astype(float); NV=len(P0)
tg=lambda n:get(T,n,NV)
quads=B['faceVerts'].reshape(-1,4).astype(int); quv=B['faceUVs'].reshape(-1,4).astype(int); UV=B['uvs'].reshape(-1,2)
reg=B['regions']; NB=13380
# ---------- body shapes
def mix(sex,race,mus,wei,height,prop):
    P=P0.copy()
    for r,w in race.items(): P+=w*tg(f'macrodetails/{r}-{sex}-young')
    for (m,w1) in mus.items():
        for (we,w2) in wei.items():
            k=f'{sex}-young-{m}muscle-{we}weight'; w=w1*w2
            P+=w*tg(f'macrodetails/universal-{k}'); 
            P+=w*height*tg(f'macrodetails/height/{k}-maxheight') if height>0 else -w*height*tg(f'macrodetails/height/{k}-minheight')
            P+=w*prop*tg(f'macrodetails/proportions/{k}-idealproportions')
    return P
ATH=dict(mus={'max':.62,'average':.38},wei={'average':.8,'min':.2})
male=mix('male',{'african':1},ATH['mus'],ATH['wei'],.45,.55)
def mm(race=None,mus=None,wei=None,h=.45,p=.55): return mix('male',race or {'african':1},mus or ATH['mus'],wei or ATH['wei'],h,p)
names=[k for k in T.m['targets']]
def facemix(d,scale=1):
    s=np.zeros_like(P0)
    for k,w in d.items():
        hit=[n for n in names if n.split('/')[-1]==k]
        if not hit: print('missing',k); continue
        s+=w*tg(hit[0])
    return s*scale
if '--list' in sys.argv:
    print([n for n in names if n.split('/')[0] in('nose','chin','head','cheek','forehead','mouth','expression','neck','eyes')]); sys.exit()
FA={'nose-scale-horiz-incr':.7,'chin-width-incr':.7,'head-square':.6,'mouth-scale-horiz-incr':.3}
FB={'nose-scale-horiz-decr':.6,'chin-height-incr':.5,'head-oval':.8,'nose-scale-vert-incr':.5}
FC={'head-rectangular':.7,'chin-prominent-incr':.4,'nose-hump-incr':.5,'forehead-scale-vert-incr':.4}
FD={'head-round':.7,'chin-width-decr':.4,'nose-volume-incr':.5,'mouth-lowerlip-volume-incr':.4}
SM={'mouth-corner-puller':0}
mmorph={'cauc':mm({'caucasian':1})-male,'asian':mm({'asian':1})-male,'heavy':mm(mus={'max':.7,'average':.3},wei={'max':.75,'average':.25})-male,
 'lean':mm(mus={'max':.25,'average':.75},wei={'min':.7,'average':.3})-male,'fA':facemix(FA),'fB':facemix(FB),'fC':facemix(FC),'fD':facemix(FD)}
FM=dict(mus={'average':.9,'max':.1},wei={'average':.85,'min':.15})
female=mix('female',{'caucasian':1},FM['mus'],FM['wei'],.1,.6)
fmorph={'african':mix('female',{'african':1},FM['mus'],FM['wei'],.1,.6)-female,'asian':mix('female',{'asian':1},FM['mus'],FM['wei'],.1,.6)-female,
 'heavy':mix('female',{'caucasian':1},{'average':1},{'max':.7,'average':.3},.1,.6)-female,'fA':facemix(FA),'fB':facemix(FB)}
def norm(P): # to metres, feet on the floor
    y=P[:NB,1].min(); return y
ym=norm(male); yf=norm(female)
def floorfix(P,morphs,y):
    b=(P-[0,y,0])*.1
    out={}
    for k,d in morphs.items():
        yy=norm(P+d); out[k]=(P+d-[0,yy,0])*.1-b
    return b,out
male,mmorph=floorfix(male,mmorph,ym); female,fmorph=floorfix(female,fmorph,yf)
print('male h',male[:NB,1].max(),'female',female[:NB,1].max())
# ---------- rig
BN=['hips','spine','chest','neck','head']+[b+s for s in 'LR' for b in ['clav','uarm','farm','hand','fingA','fingB','thumb']]+[b+s for s in 'LR' for b in ['thigh','shin','foot','toe']]
BI={n:i for i,n in enumerate(BN)}
def bmap(n):
    s=n[-1] if n[-2:] in('.L','.R') else ''; b=n[:-2] if s else n
    if b in('root','pelvis','spine05'): return {'hips':1}
    if b=='spine04':return {'hips':.25,'spine':.75}
    if b=='spine03': return {'spine':1}
    if b in('spine02','breast'):return {'spine':.2,'chest':.8} if b=='spine02' else {'chest':1}
    if b=='spine01': return {'chest':1}
    if b=='clavicle': return {'clav'+s:1}
    if b=='shoulder01': return {'clav'+s:.55,'uarm'+s:.45}
    if b.startswith('upperarm'): return {'uarm'+s:1}
    if b.startswith('lowerarm'): return {'farm'+s:1}
    if b=='wrist' or b.startswith('metacarpal'): return {'hand'+s:1}
    if b.startswith('finger1'): return {'thumb'+s:1}
    if b.startswith('finger'): return {('fingA' if b.endswith('-1') else 'fingB')+s:1}
    if b=='neck01':return {'neck':.8,'chest':.2}
    if b=='neck02': return {'neck':1}
    if b=='neck03': return {'neck':.6,'head':.4}
    if b.startswith('upperleg'): return {'thigh'+s:1}
    if b.startswith('lowerleg'): return {'shin'+s:1}
    if b=='foot': return {'foot'+s:1}
    if b.startswith('toe'): return {'toe'+s:1}
    return {'head':1}
W=np.zeros((NV,len(BN))); mats=[bmap(b['name']) for b in M['bones']]
off=B['wOff']
# weights are listed per vertex or per bone? validate by sum
for v in range(NV):
    for k in range(off[v],off[v+1]):
        for n,w in mats[B['wBone'][k]].items(): W[v,BI[n]]+=w*B['wVal'][k]
s=W.sum(1); print('weights sum',s[:NB].min(),s[:NB].max(),(s==0).sum())
# helper vertices without weights take the nearest skin vertex's
z=np.where(s<1e-4)[0]; kd=cKDTree(male[:NB]); W[z]=W[:NB][kd.query(male[z])[1]]; W/=W.sum(1,keepdims=True)
J=M['joints']
def jp(P,*n): return np.mean([P[J[x]].mean(0) for x in n],0)
def joints(P):
    o={}
    o['hips']=jp(P,'root____head'); o['spine']=jp(P,'spine04____head'); o['chest']=jp(P,'spine02____head'); o['neck']=jp(P,'neck01____head'); o['head']=jp(P,'head____head')
    for s in 'LR':
        q=lambda *n:jp(P,*[x.replace('#',s) for x in n])
        o['clav'+s]=q('clavicle.#____head'); o['uarm'+s]=q('upperarm01.#____head'); o['farm'+s]=q('lowerarm01.#____head'); o['hand'+s]=q('wrist.#____head')
        o['fingA'+s]=q('finger2-1.#____head','finger3-1.#____head','finger4-1.#____head','finger5-1.#____head'); o['fingB'+s]=q('finger2-2.#____head','finger3-2.#____head','finger4-2.#____head','finger5-2.#____head')
        o['thumb'+s]=q('finger1-1.#____head'); o['fingT'+s]=q('finger3-3.#____tail'); o['thumbT'+s]=q('finger1-3.#____tail')
        o['thigh'+s]=q('upperleg01.#____head'); o['shin'+s]=q('lowerleg01.#____head'); o['foot'+s]=q('foot.#____head'); o['toe'+s]=q('toe1-1.#____head','toe2-1.#____head','toe3-1.#____head','toe4-1.#____head'); o['toeT'+s]=q('toe2-3.#____tail')
    o['headT']=np.array([0,P[:NB,1].max(),o['head'][2]])
    return o
JM=joints(male); JN=list(JM); 
for k in ['hips','spine','chest','neck','head','clavL','uarmL','farmL','handL','fingAL','thighL','shinL','footL','toeL','headT']: print(k,np.round(JM[k],3))
JL='L' if JM['uarmL'][0]>0 else 'R'; print('left is +x' if JL=='L' else 'left is -x')
def jarr(P): d=joints(P); return np.array([d[k] for k in JN],np.float32)
# ---------- meshes: list of dict(ref(n,3),w(n,3),off(n,3),uv(n,2),tri)
def tri_normals(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P); 
    for k in range(3): np.add.at(N,F[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def proxy(f,P):
    m,a=load('proxies/'+f+'.pack'); ref=a['refs'].reshape(-1,3).astype(int); w=a['weights'].reshape(-1,3).astype(float); o=a['offsets'].reshape(-1,3).astype(float)
    sc=np.array([1. if s is None else abs(P[s[0],k]-P[s[1],k])*10/s[2] for k,s in enumerate(m['scale'])]); o=o*sc*.1
    fs=a['faceSizes']; fv=a['faceVerts'].astype(int); fu=a['faceUVs'].astype(int); uv=a['uvs'].reshape(-1,2)
    key={};R=[];W3=[];O=[];U=[];F=[];i=0
    def vid(v,u):
        k=(v,u)
        if k not in key: key[k]=len(R);R.append(ref[v]);W3.append(w[v]);O.append(o[v]);U.append(uv[u])
        return key[k]
    for n in map(int,fs):
        c=[vid(fv[i+k],fu[i+k]) for k in range(n)]; i+=n
        for k in range(1,n-1): F.append([c[0],c[k],c[k+1]])
    return dict(ref=np.array(R),w=np.array(W3),off=np.array(O),uv=np.array(U),tri=np.array(F),dele=a['deleteVerts'].astype(int))
def pos(m,P): return (P[m['ref']]*m['w'][:,:,None]).sum(1)+m['off']
def split_body(keep):
    key={};R=[];U=[];F=[]
    for f,(q,u) in enumerate(zip(quads,quv)):
        if not keep[f]: continue
        c=[]
        for v,uu in zip(q,u):
            k=(v,uu)
            if k not in key: key[k]=len(R);R.append(v);U.append(UV[uu])
            c.append(key[k])
        F.append([c[0],c[1],c[2]]);F.append([c[0],c[2],c[3]])
    R=np.array(R); return dict(ref=np.stack([R,R,R],1),w=np.tile([1.,0,0],(len(R),1)),off=np.zeros((len(R),3)),uv=np.array(U),tri=np.array(F))
# clip a triangle mesh (verts = base refs) where f>0 is kept
def clip(V,F,f,extra):
    nv=[tuple(x) for x in V]; key={}; fv=list(f); ex=[list(e) for e in extra]; out=[]
    def cut(a,b):
        k=(min(a,b),max(a,b))
        if k not in key:
            t=fv[a]/(fv[a]-fv[b]); key[k]=len(nv)
            d={}
            for (r,w) in V2[a]: d[r]=d.get(r,0)+w*(1-t)
            for (r,w) in V2[b]: d[r]=d.get(r,0)+w*t
            d=sorted(d.items(),key=lambda x:-x[1])[:3]; tot=sum(w for _,w in d); V2.append([(r,w/tot) for r,w in d]); nv.append(None); fv.append(0.)
            for e in ex: e.append(e[a]*(1-t)+e[b]*t)
        return key[k]
    V2=[list(x) for x in V]
    for t in F:
        s=[fv[i]>0 for i in t]; c=sum(s)
        if c==3: out.append(list(t))
        elif c:
            poly=[]
            for k in range(3):
                a,b=t[k],t[(k+1)%3]
                if fv[a]>0: poly.append(a)
                if (fv[a]>0)!=(fv[b]>0): poly.append(cut(a,b))
            for k in range(1,len(poly)-1): out.append([poly[0],poly[k],poly[k+1]])
    used=sorted(set(i for t in out for i in t)); re={u:i for i,u in enumerate(used)}
    return [V2[u] for u in used],np.array([[re[i] for i in t] for t in out]),[np.array([e[u] for u in used]) for e in ex]
btri=np.concatenate([quads[:,[0,1,2]],quads[:,[0,2,3]]]) 
def garment(P,funcs,build,uvf):
    F=btri; V=[[(i,1.)] for i in range(NB)]; vals=[np.array([fn(P[i]) for i in range(NB)]) if not hasattr(fn,'vec') else fn(P[:NB]) for fn in funcs]
    keepw=None
    for k in range(len(vals)):
        V,F,rest=clip(V,F,vals[k],vals[k+1:]); vals=vals[:k+1]+rest
    ref=np.zeros((len(V),3),int); w=np.zeros((len(V),3))
    for i,v in enumerate(V):
        for k in range(3):
            if k<len(v): ref[i,k],w[i,k]=v[k]
            else: ref[i,k]=v[0][0]
    p=(P[ref]*w[:,:,None]).sum(1); 
    # keep the largest component
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); n=len(p); G=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)); G=((G+G.T)>0).astype(float).tocsr()
    nc,lab=connected_components(G); big=np.bincount(lab).argmax(); F=F[lab[F[:,0]]==big]
    q=build(p,F,G); return ref,w,p,q,F
def smooth(q,G,it,lam=.5,lock=None):
    d=np.maximum(np.asarray(G.sum(1)).ravel(),1)
    for _ in range(it):
        r=G@q/d[:,None]; r=q+(r-q)*lam
        if lock is not None: r[lock]=q[lock]
        q=r
    return q
def boundary(F,n):
    c={}
    for t in F:
        for a,b in((t[0],t[1]),(t[1],t[2]),(t[2],t[0])): c[(min(a,b),max(a,b))]=c.get((min(a,b),max(a,b)),0)+1
    b=np.zeros(n,bool)
    for (a,bb),k in c.items():
        if k==1: b[a]=b[bb]=True
    return b
def vec(f): f.vec=True; return f
sh=JM['uarmL']; nk=JM['neck']; hp=JM['hips']; kn=JM['shinL']; th=JM['thighL']
armN=np.array([.93,.30,0]); armN/=np.linalg.norm(armN)
A0=sh+np.array([-.012,.0,0])
arm=vec(lambda p:-((np.abs(p[:,0])-A0[0])*armN[0]+(p[:,1]-A0[1])*armN[1])-.010*np.clip((A0[1]-p[:,1])/.12,0,1))
neck=vec(lambda p:(nk[1]+.045-np.clip((p[:,2]-nk[2]+.02)*.95,0,.13))-p[:,1]+np.clip((np.abs(p[:,0])-.055)*1.9,0,.3))
HEM=hp[1]-.075
hem=vec(lambda p:p[:,1]-HEM)
WAIST=hp[1]+.055; KNEE=kn[1]+.075
waist=vec(lambda p:WAIST-p[:,1]); knee=vec(lambda p:p[:,1]-KNEE)
nohand=vec(lambda p:.30-np.abs(p[:,0])+0*(p[:,1]))
rng=np.random.default_rng(4)
def folds(p,k,amp):
    a=np.arctan2(p[:,0],p[:,2]); y=p[:,1]
    return amp*(np.sin(a*7+y*9+1.3)*.5+np.sin(a*13-y*23+.4)*.3+np.sin(y*46+a*3)*.28)
def bjersey(p,F,G):
    N=tri_normals(p,F); q=smooth(p,G,4); q+=tri_normals(q,F)*.0
    N=tri_normals(q,F); y=p[:,1]; t=np.clip((JM['chest'][1]+.12-y)/(JM['chest'][1]+.12-HEM),0,1)
    q=p*.35+q*.65; top=np.clip((y-(sh[1]-.06))/.1,0,1)
    o=.016+.022*t**1.2; o=o*(1-top)+.009*top; q=q+N*o[:,None]
    # cloth hangs: chest-to-hip bridging
    r=np.hypot(q[:,0],q[:,2]*1.25); low=t>.25
    q[:,[0,2]]*=(1+ (folds(p,0,.045)*t)[:,None])
    b=boundary(F,len(p)); lock=b.copy(); q=smooth(q,G,2,.5,lock); return q
def bshorts(p,F,G):
    q=smooth(p,G,3); N=tri_normals(q,F); y=p[:,1]; t=np.clip((th[1]-y)/(th[1]-KNEE),0,1); q=p*.3+q*.7
    q=q+N*(.012+.006*t)[:,None]
    side=np.sign(p[:,0]); ax=th+(kn-th)*np.clip((th[1]-y)/(th[1]-kn[1]),0,1)[:,None]; cx=ax[:,0]*side; cz=ax[:,2]
    d=np.stack([q[:,0]-cx,q[:,2]-cz],1); L=np.linalg.norm(d,axis=1,keepdims=True); d/=np.maximum(L,1e-4)
    a=np.arctan2(d[:,0],d[:,1]); g=(.030+.030*t)*np.clip(t*3,0,1)+ (np.sin(a*5+y*20)*.006+np.sin(a*9-y*31)*.004)*np.clip(t*2,0,1)
    inner=np.clip(-(d[:,0]*side),0,1); g=g*(1-.55*inner)
    q[:,0]+=d[:,0]*g; q[:,2]+=d[:,1]*g*1.1
    q[:,0]=np.where(t>.12,side*np.maximum(np.abs(q[:,0]),.006),q[:,0])
    return smooth(q,G,2,.4,boundary(F,len(p)))
def planar(ref,w,p,q,F,box):
    # front / back planar atlas; duplicate vertices along the side seam
    (x0,x1,y0,y1)=box; N=np.cross(q[F[:,1]]-q[F[:,0]],q[F[:,2]]-q[F[:,0]]); c=q[F].mean(1)
    zc=np.median(q[:,2]); fr=(N[:,2]>0)
    key={};R=[];W3=[];O=[];U=[];F2=[];E=[]
    b=(P_[ref]*w[:,:,None]).sum(1)
    for t,f in zip(F,fr):
        c=[]
        for i in t:
            k=(i,bool(f))
            if k not in key:
                key[k]=len(R);R.append(ref[i]);W3.append(w[i]);O.append(q[i]-b[i]);E.append(EDGE[i]); u=(q[i,0]-x0)/(x1-x0); v=(q[i,1]-y0)/(y1-y0)
                U.append([u*.5 if f else 1-u*.5,v])
            c.append(key[k])
        F2.append(c)
    return dict(ref=np.array(R),w=np.array(W3),off=np.array(O),uv=np.clip(np.array(U),0,1),tri=np.array(F2),edge=np.array(E))
P_=male
ref,w,p,q,F=garment(male,[nohand,arm,neck,hem],bjersey,None); EDGE=np.minimum(np.minimum(arm(p),neck(p)),hem(p)*1.0); JB=(-.27,.27,HEM-.01,nk[1]+.06); jersey=planar(ref,w,p,q,F,JB); print('jersey',len(jersey['ref']),len(jersey['tri']),q.min(0),q.max(0))
ref,w,p,q,F=garment(male,[nohand,waist,knee],bshorts,None); EDGE=np.minimum(knee(p),waist(p)); SB=(-.27,.27,KNEE-.01,WAIST+.01); shorts=planar(ref,w,p,q,F,SB); print('shorts',len(shorts['ref']),len(shorts['tri']),q.min(0),q.max(0))
# body faces hidden under the uniform
bp=male[:NB]; hid=((arm(bp)>.035)&(neck(bp)>.03)&(bp[:,1]>HEM)&(np.abs(bp[:,0])<.3))|((bp[:,1]<WAIST)&(bp[:,1]>KNEE+.11)&(np.abs(bp[:,0])<.30)&(W[:NB][:,[BI['thighL'],BI['thighR'],BI['hips'],BI['spine']]].sum(1)>.5))
# legs/arms overlap in x at A-pose: only trunk+thigh weights are hidden
hid&=W[:NB][:,[BI[k] for k in BN if k.startswith(('farm','hand','fing','thumb','shin','foot','toe','head'))]].sum(1)<.2
shoe=proxy('shoes_shoes05',male); dl=np.zeros(NB,bool); dl[shoe['dele'][shoe['dele']<NB]]=True; print('shoe del',dl.sum())
full=split_body(np.ones(len(quads),bool)); masks={'uni':~np.all(hid[quads],1)&~(np.any(dl[quads],1)&(bp[quads][:,:,1].max(1)<.262))}; print('uni quads',masks['uni'].sum())
headhand=W[:NB][:,[BI[k] for k in BN if k.startswith(('head','neck','hand','fing','thumb'))]].sum(1)>.35
P_=female
meshes={'body':full,'m_jersey':jersey,'m_shorts':shorts,'m_shoes':shoe}
def dressed(P,fit,shoes=None):
    o=proxy(fit,P); d=np.zeros(NB,bool); d[o['dele'][o['dele']<NB]]=True
    return o,d
for key,sex,f in [('m_suit',male,'outfit_male_elegantsuit01'),('m_casual',male,'outfit_male_casualsuit04'),('f_casual',female,'outfit_female_casualsuit01'),('f_sport',female,'outfit_female_sportsuit01')]:
    o,d=dressed(sex,f); 
    if key!='m_suit': d=d|dl
    vis=~np.any(d[quads],1)
    if key=='m_suit': vis&=np.any(headhand[quads],1)
    meshes[key]=o; masks[key]=vis; print(key,len(o['tri']),'body quads',vis.sum())
fs=proxy('shoes_shoes05',female); meshes['f_shoes']=fs
for key,sex,f in [('m_eyes',male,'eyes_low-poly'),('m_brow',male,'eyebrows_eyebrow001'),('m_afro',male,'hair_afro01'),('m_short',male,'hair_short02'),('m_crop',male,'hair_short04'),('f_eyes',female,'eyes_low-poly'),('f_brow',female,'eyebrows_eyebrow004'),('f_pony',female,'hair_ponytail01'),('f_bob',female,'hair_toigo_blunt_bob'),('f_afro',female,'hair_afro01')]:
    meshes[key]=proxy(f,sex); print(key,len(meshes[key]['tri']))
# ---------- crowd low-poly
import fast_simplification as fsim
def lowbody(P,ntri):
    m,a=load('proxies/body_proxy741.pack'); r=a['refs'].reshape(-1,3).astype(int); ww=a['weights'].reshape(-1,3); p=(P[r]*ww[:,:,None]).sum(1)
    F=[];i=0;fv=a['faceVerts'].astype(int)
    for n in map(int,a["faceSizes"]):
        for k in range(1,n-1):F.append([fv[i],fv[i+k],fv[i+k+1]])
        i+=n
    F=np.array(F); q,f=fsim.simplify(p.astype(np.float32),F.astype(np.int32),target_reduction=1-ntri/len(F)); wt=W[:NB][cKDTree(P[:NB]).query(q)[1]]
    return q.astype(np.float32),f.astype(np.uint16),wt
# ---------- pack
used=set()
for m in meshes.values(): used|=set(np.unique(m['ref'][np.abs(m['w'])>1e-6]).tolist())
used=np.array(sorted(used)); remap=np.zeros(NV,int); remap[used]=np.arange(len(used)); print('base verts used',len(used))
arr={};meta={'bones':BN,'joints':JN,'meshes':{},'morphs':{}}
def add(n,a): arr[n]=np.ascontiguousarray(a)
LO,HI=-1.3,2.3
def q16(p): return np.round((p-LO)/(HI-LO)*65535).astype(np.uint16)
add('pm',q16(male[used])); add('pf',q16(female[used]))
top=np.argsort(-W[used],1)[:,:4]; tw=np.take_along_axis(W[used],top,1); tw/=tw.sum(1,keepdims=True); tq=np.round(tw*255).astype(int); tq[:,0]+=255-tq.sum(1)
add('si',top.astype(np.uint8)); add('sw',tq.astype(np.uint8))
jm=jarr(male)
for tag,Pb,mo in(('m',male,mmorph),('f',female,fmorph)):
    meta['j_'+tag]=np.round(jarr(Pb),4).tolist(); meta['morphs'][tag]={}
    for k,d in mo.items():
        x=d[used]; s=np.abs(x).max(); add(f'd{tag}_{k}',np.round(x/s*127).astype(np.int8)); jd=joints(Pb+d); jb=joints(Pb)
        meta['morphs'][tag][k]={'s':float(s),'j':np.round(np.array([jd[n]-jb[n] for n in JN]),4).tolist()}
for k,m in meshes.items():
    bad=(np.abs(m['w']).max(1)>1.6)
    if bad.any():
        BP=female if k.startswith('f_') else male; pp=pos(m,BP); m['w']=m['w'].copy(); m['off']=m['off'].copy(); m['w'][bad]=[1.,0,0]; m['off'][bad]=pp[bad]-BP[m['ref'][bad][:,0]]; print(k,'rebound',bad.sum())
    simple=(m['w'][:,0]>.9999).all() and np.abs(m['off']).max()<1e-9; n=len(m['ref']); F=m['tri']
    # vertex cache order is fine as authored; delta-code indices for gzip
    e={'n':n,'t':len(F),'simple':bool(simple)}
    add(k+'.uv',np.round(np.clip(m['uv'],0,1)*65535).astype(np.uint16))
    rr=np.where(np.abs(m['w'])>1e-6,m['ref'],m['ref'][:,:1]); rr=remap[rr]
    if simple: add(k+'.r',rr[:,0].astype(np.uint16))
    else:
        add(k+'.r',rr.astype(np.uint16)); add(k+'.w',np.round(np.clip(m['w'],-3.9,3.9)*8192).astype(np.int16)); so=max(np.abs(m['off']).max(),1e-6); e['so']=float(so); add(k+'.o',np.round(m['off']/so*32767).astype(np.int16))
    if 'edge' in m: add(k+'.e',np.round(np.clip(m['edge'],0,.12)/.12*255).astype(np.uint8))
    fl=F.astype(np.int64).ravel(); dd=(np.diff(fl,prepend=0)&0xffff).astype(np.uint16); add(k+'.i',np.concatenate([(dd&255),(dd>>8)]).astype(np.uint8)); meta['meshes'][k]=e
for tag,Pb in(('m',male),('f',female)):
    q,f,wt=lowbody(Pb,430); t=np.argsort(-wt,1)[:,:4]; tw=np.take_along_axis(wt,t,1); tw/=tw.sum(1,keepdims=True)
    add('low'+tag+'.p',q); add('low'+tag+'.i',f); add('low'+tag+'.si',t.astype(np.uint8)); add('low'+tag+'.sw',np.round(tw*255).astype(np.uint8)); print('low',len(q),len(f))
for k,v in masks.items(): add('mask.'+k,np.packbits(v,bitorder='little'))
meta['uni']={'HEM':HEM,'WAIST':WAIST,'KNEE':KNEE,'JB':JB,'SB':SB}
off=0;hd=[];blob=b''
for n,a in arr.items():
    pad=(-len(blob))%4; blob+=b'\0'*pad; hd.append([n,{'uint16':'u2','int16':'i2','uint8':'u1','int8':'i1','float32':'f4'}[a.dtype.name],len(blob),a.size]); 
    blob+=a.astype(a.dtype.newbyteorder('<')).tobytes()
meta['arrays']=hd; h=json.dumps(meta,separators=(',',':'),default=float).encode(); h+=b' '*((-len(h))%4)
raw=len(h).to_bytes(4,'little')+h+blob; os.makedirs('out',exist_ok=True); open('out/human.bin.gz','wb').write(gzip.compress(raw,9)); print('raw',len(raw),'gz',os.path.getsize('out/human.bin.gz'))
