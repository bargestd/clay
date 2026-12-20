import sys; sys.path.insert(0,'tools/trade/market')
from kit import *
from raster import flat
z=np.load(SRC/'fish.npz'); P,T=z['p'].astype(float),z['t'].astype(float)
img=photo(SRC/'fish_color.png')
c=P.mean(1)[:,2]; h=np.histogram(c,40); print(h)
out=[]
for nm,r,u in (('top',(1,0,0),(0,0,-1)),('bot',(1,0,0),(0,0,1)),('side',(1,0,0),(0,1,0))):
    R,U=np.array(r),np.array(u)
    X,Y=(P@R),(P@U)
    b=(X.min(),Y.min(),X.max(),Y.max()); w=1100; hh=int(w*(b[3]-b[1])/(b[2]-b[0])); print(nm,b,hh)
    a,n,d,k=flat(P,T,img,r,u,b,w,hh)
    np.savez_compressed(SRC/f'fish_{nm}.npz',c=a.astype(np.float32),n=n.astype(np.float32),d=d.astype(np.float32),k=k,b=np.array(b))
    out.append(np.where(k[...,None],srgb(a),0.5)); out.append(np.full((10,w,3),1.0))
Image.fromarray((np.clip(np.concatenate(out),0,1)*255).astype(np.uint8)).save(sys.argv[1])
