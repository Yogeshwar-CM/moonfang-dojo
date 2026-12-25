# Project the concept picture onto the front of the model (with dense alignment), balance colours, build the material mask, pack textures.
import sys,json,colorsys,numpy as np,cv2
from PIL import Image
n=sys.argv[1];D=f'char/{n}/';spec=json.load(open('joints.json'))[n]
col=np.asarray(Image.open(D+'color.png').convert('RGB')).astype(np.float32)/255;TS=col.shape[0]
pos=np.load(D+'pos.npy').astype(np.float32);nrm=np.load(D+'nrm.npy').astype(np.float32);ok=(pos[...,3]>.5)&(pos[...,:3].sum(-1)>.01)
P=(pos[...,:3]-.5)/.4;N=(nrm[...,:3]-.5)/.4
z=np.load(D+'low.npz');V=z['V'];x0,x1,z0,z1=V[:,0].min(),V[:,0].max(),V[:,2].min(),V[:,2].max()
R=1024;S=(R-40)/max(x1-x0,z1-z0)
u=((P[...,0]-(x0+x1)/2)*S+R/2);v=(R/2-(P[...,2]-(z0+z1)/2)*S)
con=np.asarray(Image.open(f'work/glb/{n}.pre.png').convert('RGBA')).astype(np.float32)/255
a=con[...,3]>.5 if con[...,3].min()<.5 else con[...,:3].max(2)>.02
ys,xs=np.where(a);sc=S*(x1-x0)/(xs.max()-xs.min());sv=S*(z1-z0)/(ys.max()-ys.min())
M=np.array([[sc,0,R/2-sc*(xs.min()+xs.max())/2],[0,sv,R/2-sv*(ys.min()+ys.max())/2]],np.float32)
C=cv2.warpAffine(con[...,:3],M,(R,R),flags=cv2.INTER_AREA if sc<1 else cv2.INTER_CUBIC);CA=cv2.warpAffine(a.astype(np.float32),M,(R,R))
# front view of the model from its own texels
sel=ok&(N[...,1]<.15);ui=np.clip(np.round(u[sel]).astype(int),0,R-1);vi=np.clip(np.round(v[sel]).astype(int),0,R-1);dep=P[...,1][sel];o=np.argsort(-dep)
def splat(vals,uu,vv,order,r=1):   # far to near, small footprint so nothing behind shows through
    im=np.zeros((R,R)+vals.shape[1:],np.float32);zz=np.full((R,R),9.,np.float32);dd=dep_all[order]
    cand=np.full(R*R,9.,np.float32);best=np.full(R*R,-1,int)
    for dy in range(-r,r+1):
        for dx in range(-r,r+1):
            ii=np.clip(vv[order]+dy,0,R-1)*R+np.clip(uu[order]+dx,0,R-1);dz=dd+.004*(abs(dx)+abs(dy))
            t=np.full(R*R,9.,np.float32);tb=np.full(R*R,-1,int);t[ii]=dz;tb[ii]=order;m=t<cand;cand[m]=t[m];best[m]=tb[m]
    h=best>=0;im.reshape((R*R,)+vals.shape[1:])[h]=vals[best[h]];zz.reshape(-1)[h]=cand[h];return im,zz
dep_all=dep;front,dm=splat(col[sel],ui,vi,o)
hole=(dm>8).astype(np.uint8);filled=cv2.inpaint((front*255).astype(np.uint8),((hole>0)&(cv2.morphologyEx(1-hole,cv2.MORPH_CLOSE,np.ones((5,5)))>0)).astype(np.uint8),2,cv2.INPAINT_TELEA);cover=cv2.morphologyEx(1-hole,cv2.MORPH_CLOSE,np.ones((5,5)))>0
g1=cv2.cvtColor(filled,cv2.COLOR_RGB2GRAY);g2=cv2.cvtColor((np.clip(C,0,1)*255).astype(np.uint8),cv2.COLOR_RGB2GRAY)
g1=cv2.createCLAHE(3,(8,8)).apply(np.where(cover,g1,0).astype(np.uint8));g2=cv2.createCLAHE(3,(8,8)).apply(np.where(CA>.5,g2,0).astype(np.uint8))
dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);dis.setFinestScale(2);fl=dis.calc(g1,g2,None);fl=cv2.GaussianBlur(cv2.medianBlur(fl,5),(0,0),7);print(n,'flow',np.abs(fl).mean(),np.percentile(np.abs(fl),99))
mx,my=np.meshgrid(np.arange(R,dtype=np.float32),np.arange(R,dtype=np.float32));CW=cv2.remap(C,mx+fl[...,0],my+fl[...,1],cv2.INTER_CUBIC);CWA=cv2.remap(cv2.erode(CA,np.ones((7,7))),mx+fl[...,0],my+fl[...,1],cv2.INTER_LINEAR)
dmf=cv2.erode(np.where(dm>8,9,dm).astype(np.float32),np.ones((5,5)))
s=lambda im:cv2.remap(im,u.astype(np.float32),v.astype(np.float32),cv2.INTER_CUBIC)
pc=np.clip(s(CW),0,1);pa=np.clip(s(CWA),0,1);vis=P[...,1]<cv2.remap(dmf,u.astype(np.float32),v.astype(np.float32),cv2.INTER_NEAREST)+.022
f=np.clip((-N[...,1]-.32)/.33,0,1);w=(f*f*(3-2*f))*np.clip(pa*1.4-.4,0,1)*vis*ok
lin=lambda c:np.clip(c,0,1)**2.2
L0,Lc=lin(col),lin(pc)
# global colour balance from the well-projected area, softly by darkness, applied everywhere so back and front agree
m=w>.9;ref=np.median(L0[m],0)+1e-4;gain=np.clip(np.exp(np.mean(np.log((Lc[m]+.01)/(L0[m]+.01)),0)),.6,2.6);print(n,'gain',gain.round(2),'cover',round(m.sum()/ok.sum(),2))
# colour families keep their own balance (cloth, fur, wraps...), learned where the picture covers them
from scipy.cluster.vq import kmeans2
g0=lin(col)**.45;rng=np.random.default_rng(1);pts=g0[ok];K=14
cen,_=kmeans2(pts[rng.choice(len(pts),40000)],K,minit='++',seed=2)
G=np.zeros((K,3));mm=g0[m];md=((mm[:,None]-cen[None])**2).sum(-1);la=md.argmin(1)
for k in range(K):
    q=la==k;c=q.sum();gk=np.exp(np.mean(np.log((Lc[m][q]+.008)/(L0[m][q]+.008)),0)) if c>200 else gain;t=min(1,c/1500);G[k]=np.clip(gain**(1-t)*gk**t,.45,3.2)
B0=np.zeros_like(L0);wt=np.zeros(L0.shape[:2]+(1,),np.float32)
for k in range(K):
    ww=np.exp(-((g0-cen[k])**2).sum(-1)/.0035)[...,None]+1e-6;B0+=ww*G[k];wt+=ww
B0=np.clip(L0*(B0/wt),0,1);sq=spec.get('sat0',1.);gy=(B0@np.array([.3,.6,.1]))[...,None];B0=np.clip(gy+(B0-gy)*sq,0,1)
# low frequencies from the balanced bake keep lighting out; detail and hue from the concept
wb=cv2.GaussianBlur(w.astype(np.float32),(0,0),2)[...,None]*ok[...,None]
out=B0*(1-wb)+(Lc*.86+B0*.14)*wb
out=out*spec.get('lift',1.);out=np.clip(out/(1+np.maximum(out-.75,0)),0,1)**(1/2.2)
img=(out*255).astype(np.uint8);
# material mask by colour and region
hsv=cv2.cvtColor(img,cv2.COLOR_RGB2HSV).astype(np.float32);h,sat,val=hsv[...,0]/180,hsv[...,1]/255,hsv[...,2]/255
X,Y,Z=P[...,0],P[...,1],P[...,2];mask=np.zeros((TS,TS),np.float32)
env=dict(h=h,s=sat,v=val,x=np.abs(X),X=X,y=Y,z=Z,np=np)
for lvl,expr in spec.get('mask',[]): mask=np.where(eval(expr,env),lvl,mask)
for expr,rgb in spec.get('fix',[]):
    q=cv2.GaussianBlur((np.asarray(eval(expr,env))&ok).astype(np.float32),(0,0),2)[...,None];lum=val[...,None];img=np.clip(img*(1-q)+np.array(rgb)[None,None]*255*(lum/.5)*q,0,255).astype(np.uint8)
mask=(mask*255).astype(np.uint8);mask[~ok]=0
def fill(a):   # grow island colours outwards so nothing bleeds in at the seams
    from scipy import ndimage as nd
    i=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True);return a[i[0],i[1]]
mask=fill(mask)
if spec.get('close',1):
    k=np.ones((9,9),np.uint8);mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,k)
mask=cv2.medianBlur(mask,15);mask=cv2.GaussianBlur(mask,(0,0),2.);mask=fill(mask)
nm=np.asarray(Image.open(D+'normal.png').convert('RGB')).copy();nm=cv2.GaussianBlur(nm,(0,0),.6);
# fine relief from the projected picture (cracks, engraving, weave) goes into the normal map as well
nm[...,2]=mask;Image.fromarray(nm).save(D+'normal.webp',quality=90,method=6)
orm=np.stack([np.asarray(Image.open(D+k+'.png').convert('L')) for k in('ao','rough','metal')],-1);Image.fromarray(orm).save(D+'orm.webp',quality=82,method=6)
img=fill(img)
Image.fromarray(img).save(D+'color.webp',quality=88,method=6)
prev=splat(img[sel],ui,vi,o)[0].astype(np.uint8);mk=splat(mask[sel],ui,vi,o)[0].astype(np.uint8)
bs=ok&(N[...,1]>-.15);bu=np.clip(np.round(u[bs]).astype(int),0,R-1);bv=np.clip(np.round(v[bs]).astype(int),0,R-1);bo=np.argsort(P[...,1][bs]);dep_all=-P[...,1][bs];bo=np.argsort(-dep_all);bk=splat(img[bs],bu,bv,bo)[0].astype(np.uint8)
Image.fromarray(np.concatenate([filled,prev,np.repeat(mk[...,None],3,2),bk],1)).resize((2800,700)).save(D+'check.jpg',quality=90)
import os;print({k:os.path.getsize(D+k+'.webp')//1024 for k in('color','normal','orm')})
