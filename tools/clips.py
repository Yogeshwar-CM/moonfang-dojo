# BVH motion library -> one packed clip file. Rotations are world-space deltas from the neutral T pose, so any fighter can wear them.
import sys,json,struct,os,numpy as np
from scipy.spatial.transform import Rotation as Rt
MAP={'Hips':'Hips','Spine1':'Spine1','Spine2':'Spine2','Chest':'Chest','Neck':'Neck1','Head':'Head'}
for s,q in(('L','Left'),('R','Right')):
    for a,b in(('Clav','Shoulder'),('Arm','Arm'),('Fore','ForeArm'),('Hand','Hand'),('Fin1','HandMiddle2'),('Fin2','HandMiddle3'),('Thumb','HandThumb2'),('Leg','Leg'),('Shin','Shin'),('Foot','Foot'),('Toe','ToeBase')): MAP[a+s]=q+b
BN=list(MAP)
def bvh(p):
    names=[];par=[];off=[];ch=[];st=[];L=open(p).read().split('\n');i=0
    while not L[i].startswith('MOTION'):
        w=L[i].split()
        if w and w[0] in('ROOT','JOINT','End'): names.append(w[1] if w[0]!='End' else 'End%d'%len(names));par.append(st[-1] if st else -1);off.append([0,0,0]);ch.append([]);cur=len(names)-1
        elif w and w[0]=='{': st.append(cur)
        elif w and w[0]=='}': st.pop()
        elif w and w[0]=='OFFSET': off[cur]=[float(x) for x in w[1:4]]
        elif w and w[0]=='CHANNELS': ch[cur]=w[2:]
        i+=1
    nf=int(L[i+1].split()[1]);M=np.array([[float(x) for x in l.split()] for l in L[i+3:i+3+nf]])
    WR={};WP={};c=0
    for j,nm in enumerate(names):
        pos=np.tile(np.array(off[j],float),(nf,1));order='';ang=[]
        for k in ch[j]:
            if k.endswith('position'): pos[:,'XYZ'.index(k[0])]=M[:,c]
            else: order+=k[0];ang.append(M[:,c])
            c+=1
        r=Rt.from_euler(order,np.stack(ang,1),degrees=True) if order else Rt.identity(nf)
        if par[j]<0: WR[nm]=r;WP[nm]=pos
        else:
            q=names[par[j]];WR[nm]=WR[q]*r;WP[nm]=WP[q]+WR[q].apply(pos)
    return nf,WR,WP
_,TR,TP=bvh('tpose.bvh')
HIP=TP['Hips'][0][1]-min(TP['LeftToeBase'][0][1],TP['LeftFoot'][0][1]);G0=min(TP[k][0][1] for k in('LeftToeBase','LeftToeEnd'))
OFF=np.load('soma_off.npz');OFFR={str(k):Rt.from_matrix(m) for k,m in zip(OFF['n'],OFF['O'])}
def clip(p):
    nf,WR,WP=bvh(p);old='OFFSET 5.00' in open(p).read(600);Q=np.zeros((nf,len(BN),4))
    for i,b in enumerate(BN):
        q=(WR[MAP[b]]*(OFFR[MAP[b]] if old else TR[MAP[b]][0]).inv()).as_quat()
        for t in range(1,nf):
            if (q[t]@q[t-1])<0:q[t]=-q[t]
        Q[:,i]=q
    return nf,Q,(WP['Hips']-TP['Hips'][0])/TP['Hips'][0][1],WP
if __name__=='__main__':
    src=sys.argv[1];out=sys.argv[2];man=json.load(open(f'{src}/manifest.json'));hd={'fps':30,'bones':BN,'clips':{}};blob=b''
    items=man.items() if isinstance(man,dict) else ((c['name'],c) for c in man)
    for k,c in items:
        f=f"{src}/{c.get('file',k+'.bvh')}"
        if not os.path.exists(f): print('missing',k);continue
        nf,Q,H,_=clip(f);hd['clips'][k]={'n':nf,'o':len(blob),'loop':bool(c.get('loop')),'s':c.get('start',0),'h':c.get('hit') if c.get('hit') is not None else nf//2,'e':c.get('end') if c.get('end') is not None else nf-1}
        blob+=np.round(Q*32767).astype('<i2').tobytes()+np.round(np.clip(H,-3,3)*10000).astype('<i2').tobytes()+(b'\0\0' if (nf*3)%2 else b'')
    j=json.dumps(hd,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    open(out,'wb').write(struct.pack('<I',len(j))+j+blob);print(len(hd['clips']),'clips',round((len(j)+len(blob))/1024),'KB')
