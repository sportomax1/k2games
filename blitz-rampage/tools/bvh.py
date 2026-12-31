import numpy as np,re
def load(f,step=4):
    L=open(f).read().split('\n'); J=[];st=[];i=0
    while 'MOTION' not in L[i]:
        w=L[i].split()
        if w and w[0] in('ROOT','JOINT'): J.append(dict(n=w[1],p=st[-1] if st else -1,o=None,c=[])); cur=len(J)-1; pend=cur
        elif w and w[0]=='End': pend=-2
        elif w and w[0]=='{': st.append(pend)
        elif w and w[0]=='}': st.pop()
        elif w and w[0]=='OFFSET' and st[-1]>=0: J[st[-1]]['o']=np.array(list(map(float,w[1:4])))
        elif w and w[0]=='CHANNELS': J[st[-1]]['c']=w[2:]
        i+=1
    D=np.array([list(map(float,l.split())) for l in L[i+3:] if l.strip()]); 
    return J,D[0:1],D[1::step]
def rot(ax,a):
    a=np.radians(a);c,s=np.cos(a),np.sin(a);o=np.zeros_like(a);l=np.ones_like(a)
    M={'X':[l,o,o,o,c,-s,o,s,c],'Y':[c,o,s,o,l,o,-s,o,c],'Z':[c,-s,o,s,c,o,o,o,l]}[ax]
    return np.stack(M,-1).reshape(-1,3,3)
def fk(J,D):
    G=[];P=[];k=0
    for j in J:
        R=np.repeat(np.eye(3)[None],len(D),0);t=np.repeat(j['o'][None],len(D),0) if j['p']>=0 else np.zeros((len(D),3))
        for c in j['c']:
            v=D[:,k];k+=1
            if c[1:]=='position': t[:,'XYZ'.index(c[0])]+=v
            else: R=R@rot(c[0],v)
        if j['p']<0: G.append(R);P.append(t)
        else: G.append(G[j['p']]@R);P.append(P[j['p']]+np.einsum('nij,nj->ni',G[j['p']],t))
    return G,P
