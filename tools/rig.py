# Skeleton + skin weights (geodesic voxel binding) + packed game file.  python rig.py name
import sys,json,struct,numpy as np,trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from PIL import Image
n=sys.argv[1];spec=json.load(open('joints.json'))[n];d=np.load(f'char/{n}/low.npz');V,F,UV,N=d['V'],d['F'],d['UV'],d['N']
mesh=trimesh.Trimesh(V,F,process=False)
pitch=1/118.
vg=mesh.voxelized(pitch);solid=vg.fill().matrix.copy();org=vg.transform[:3,3]
print('solid',solid.shape,solid.sum())
def depth(x,z):   # middle of the thickest solid run along y at front-view point (x,z)
    i=int(round((x-org[0])/pitch));k=int(round((z-org[2])/pitch));best=None
    for r in range(0,4):
        for a in range(-r,r+1):
            for b in range(-r,r+1):
                ii,kk=i+a,k+b
                if not(0<=ii<solid.shape[0] and 0<=kk<solid.shape[2]): continue
                col=solid[ii,:,kk];idx=np.where(col)[0]
                if len(idx)==0: continue
                runs=np.split(idx,np.where(np.diff(idx)>1)[0]+1)
                if 'maxback' in spec: runs=[q for q in runs if org[1]+q.mean()*pitch<spec['maxback']] or runs
                run=max(runs,key=len)
                if best is None: best=org[1]+run.mean()*pitch
        if best is not None: return best
    return 0.
P={}
for k,v in spec['j'].items(): P[k]=np.array([v[0],depth(v[0],v[1]) if len(v)==2 else v[2],v[1]],float)
# symmetric limbs are given for the character's left (+x); mirror them
for k in list(P):
    if k.endswith('L') and k[:-1]+'R' not in P:
        v=spec['j'][k];P[k[:-1]+'R']=np.array([-v[0],depth(-v[0],v[1]) if len(v)==2 else v[2],v[1]])
# foot: toes point forward (-y)
PARENT={'Hips':None,'Spine1':'Hips','Spine2':'Spine1','Chest':'Spine2','Neck':'Chest','Head':'Neck'}
END={'Hips':'Spine1','Spine1':'Spine2','Spine2':'Chest','Chest':'Neck','Neck':'Head','Head':'HeadTop'}
for s in 'LR':
    for c,p,e in(('Clav','Chest','Arm'),('Arm','Clav','Fore'),('Fore','Arm','Hand'),('Hand','Fore','Fin1'),('Fin1','Hand','Fin2'),('Fin2','Fin1','FinT'),('Thumb','Hand','ThumbT'),('Leg','Hips','Shin'),('Shin','Leg','Foot'),('Foot','Shin','Toe'),('Toe','Foot','ToeT')):
        PARENT[c+s]=p if p in('Chest','Hips') else p+s;END[c+s]=e+s
for ch in spec.get('chains',[]):
    pts=ch['p'];prev=ch['parent']
    for i,p in enumerate(pts): P[f"{ch['name']}{i}"]=np.array(p,float)
    for i in range(len(pts)-1): PARENT[f"{ch['name']}{i}"]=prev;END[f"{ch['name']}{i}"]=f"{ch['name']}{i+1}";prev=f"{ch['name']}{i}"
B=[b for b in PARENT]
# voxel graph
ids=-np.ones(solid.shape,int);vox=np.argwhere(solid);ids[tuple(vox.T)]=np.arange(len(vox))
I=[];J=[];W=[]
for dx in(-1,0,1):
    for dy in(-1,0,1):
        for dz in(-1,0,1):
            if (dx,dy,dz)<=(0,0,0): continue
            q=vox+[dx,dy,dz];ok=np.all((q>=0)&(q<solid.shape),1);qi=np.full(len(vox),-1);qi[ok]=ids[tuple(q[ok].T)];m=qi>=0
            I.append(np.where(m)[0]);J.append(qi[m]);W.append(np.full(m.sum(),pitch*np.sqrt(dx*dx+dy*dy+dz*dz)))
G=coo_matrix((np.concatenate(W),(np.concatenate(I),np.concatenate(J))),shape=(len(vox),)*2).tocsr()
C=org+vox*pitch;tree=cKDTree(C);Dist=np.zeros((len(V),len(B)))
_,nv=tree.query(V+(-N)*pitch*.6)
free=[b for b in B if any(b.startswith(c['name']) for c in spec.get('chains',[]))]
for bi,b in enumerate(B):
    a,e=P[b],P[END[b]];t=np.linspace(0,1,max(2,int(np.linalg.norm(e-a)/pitch*1.5)))[:,None];seg=a+(e-a)*t
    _,src=tree.query(seg);D=dijkstra(G,directed=False,indices=np.unique(src),min_only=True)
    # euclidean distance to the segment refines the voxel path
    ab=e-a;u=np.clip(((V-a)@ab)/max(1e-9,ab@ab),0,1)[:,None];eu=np.linalg.norm(V-(a+u*ab),axis=1)
    g=D[nv];g[~np.isfinite(g)]=9;Dist[:,bi]=np.maximum(eu,np.where(g>eu*1.8+pitch*2,g,eu))
R=spec.get('radius',{})
for bi,b in enumerate(B): Dist[:,bi]/=R.get(b,R.get(b.rstrip('LR0123456789'),1.0))
W=1/(Dist+pitch*.25)**float(spec.get('sharp',4.2))
# regions that may only follow their own chain (tail, ribbons, sash)
def box(c): 
    lo,hi=np.array(c['lo']),np.array(c['hi']);return np.all((V>=lo)&(V<=hi),1)
for c in spec.get('chains',[]):
    own=[i for i,b in enumerate(B) if b.startswith(c['name'])];m=np.zeros(len(V),bool)
    for r in c.get('region',[]): m|=box(r)
    if 'color' in c:
        im=np.asarray(Image.open(f'char/{n}/color.png').convert('RGB')).astype(float);uvv=np.zeros((len(V),2));uvv[F.reshape(-1)]=UV.reshape(-1,2);px=im[np.clip(((1-uvv[:,1])*im.shape[0]).astype(int),0,im.shape[0]-1),np.clip((uvv[:,0]*im.shape[1]).astype(int),0,im.shape[1]-1)]
        q=c['color'];hsv=np.array([__import__('colorsys').rgb_to_hsv(*(p/255)) for p in px]);m&=(np.abs((hsv[:,0]-q[0]+.5)%1-.5)<q[1])&(hsv[:,1]>q[2])
    W[np.ix_(~m,own)]=0;mask=np.ones(len(B),bool);mask[own]=False
    par=B.index(c['parent']);W[np.ix_(m,np.where(mask)[0])]*=0
    # blend the first link into its parent
    dd=np.linalg.norm(V-P[c['name']+'0'],axis=1);k=np.clip(1-dd/c.get('blend',.05),0,1);W[m]/=W[m].sum(1,keepdims=True)+1e-12;W[m]*=(1-k[m])[:,None];W[m,par]+=k[m]
    print(c['name'],'verts',m.sum())
W/=W.sum(1,keepdims=True)
# smooth over the surface
E=mesh.edges_unique;A=coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(len(V),)*2).tocsr();deg=np.asarray(A.sum(1)).ravel()+1e-9
from scipy.sparse import diags
A=diags(1/deg)@A
for _ in range(spec.get('smooth',7)): W=.5*W+.5*(A@W)
# keep the head rigid
top=np.argsort(-W,1)[:,:4];w4=np.take_along_axis(W,top,1);w4/=w4.sum(1,keepdims=True)
# game space: metres, y up, feet on the floor, facing +z, origin between the feet
H=spec['height'];lo,hi=V[:,2].min(),V[:,2].max();s=H/(hi-lo);cx=(P['LegL'][0]+P['LegR'][0])/2;cy=P['Hips'][1]
conv=lambda p:np.stack([(p[...,0]-cx)*s,(p[...,2]-lo)*s,-(p[...,1]-cy)*s],-1)
GV=conv(V);GN=np.stack([N[:,0],N[:,2],-N[:,1]],-1)
corner=np.concatenate([F.reshape(-1,1),np.round(UV.reshape(-1,2)*8192).astype(int)],1);uq,inv=np.unique(corner,axis=0,return_inverse=True);vi=uq[:,0]
uvo=uq[:,1:]/8192.;idx=inv.reshape(-1,3)
lo3,hi3=GV.min(0)-1e-4,GV.max(0)+1e-4
pos=np.round((GV[vi]-lo3)/(hi3-lo3)*65535).astype('<u2');pos=np.c_[pos,np.zeros(len(pos),'<u2')].astype('<u2')
nor=np.round(np.c_[GN[vi],np.zeros(len(vi))]*127).astype('i1');uvq=np.round(np.clip(uvo,0,1)*65535).astype('<u2')
sk=top[vi].astype('u1');wq=np.round(w4[vi]*255).astype(int);wq[:,0]+=255-wq.sum(1);wq=wq.astype('u1');ix=idx.astype('<u2' if len(vi)<65536 else '<u4')
hd={'name':n,'height':H,'min':lo3.tolist(),'max':hi3.tolist(),'verts':len(vi),'tris':len(idx),'index32':bool(len(vi)>=65536),
 'bones':[{'n':b,'p':B.index(PARENT[b]) if PARENT[b] else -1,'h':conv(P[b]).round(5).tolist(),'t':conv(P[END[b]]).round(5).tolist()} for b in B]}
bufs=[pos.tobytes(),nor.tobytes(),uvq.tobytes(),sk.tobytes(),wq.tobytes(),ix.tobytes()];hd['sizes']=[len(b) for b in bufs]
j=json.dumps(hd,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
with open(f'char/{n}/{n}.mfm','wb') as f:
    f.write(struct.pack('<I',len(j)));f.write(j)
    for b in bufs: f.write(b+b'\0'*(-len(b)%4))
print('verts',len(vi),'tris',len(idx),'bones',len(B))
np.savez(f'char/{n}/w.npz',W=W,B=np.array(B),P=np.array([P[b] for b in B]))
