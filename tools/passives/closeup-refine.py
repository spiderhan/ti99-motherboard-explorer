import cv2,numpy as np,json,sys
from scipy.interpolate import RBFInterpolator
base=cv2.resize(cv2.imread('board-top.jpg'),(8000,3280),interpolation=cv2.INTER_CUBIC)
bg=cv2.GaussianBlur(cv2.cvtColor(base,cv2.COLOR_BGR2GRAY),(0,0),4)
idx=json.load(open('/home/user/work/closeups/index.json'))
res={}
done=set(['20848','20849','20852','20853','20857','20858','20859','20851'])
for g in (sys.argv[1:] or idx):
    if g in done: continue
    v=idx[g]; im=cv2.imread(v['file']); x0,y0=int(round(v['unitBox'][0]*8)),int(round(v['unitBox'][1]*8))
    ig=cv2.GaussianBlur(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),(0,0),4)
    h,w=ig.shape; T=240;R=200;pts=[];sh=[]
    for ty in range(0,h-T,120):
        for tx in range(0,w-T,120):
            t=ig[ty:ty+T,tx:tx+T]
            if (im[ty:ty+T,tx:tx+T].sum(2)<30).mean()>0.02 or t.std()<12: continue
            X0,Y0=x0+tx-R,y0+ty-R
            if X0<0 or Y0<0 or X0+T+2*R>8000 or Y0+T+2*R>3280: continue
            s=bg[Y0:Y0+T+2*R,X0:X0+T+2*R]
            r=cv2.matchTemplate(s,t,cv2.TM_CCOEFF_NORMED); _,mx,_,loc=cv2.minMaxLoc(r)
            r2=r.copy(); cv2.circle(r2,loc,40,-1,-1); second=r2.max()
            if mx>0.55 and mx-second>0.08:
                pts.append([tx+T/2,ty+T/2]); sh.append([loc[0]-R,loc[1]-R])
    pts=np.array(pts,float);sh=np.array(sh,float)
    if len(pts)<6: print(g,'too few',len(pts)); continue
    # drop outliers vs neighbours
    med=np.median(sh,0); keep=np.hypot(*(sh-med).T)<np.percentile(np.hypot(*(sh-med).T),85)+40
    pts,sh=pts[keep],sh[keep]
    gy,gx=np.mgrid[0:h:16,0:w:16]
    try:
        f=RBFInterpolator(pts,sh,kernel='thin_plate_spline',smoothing=len(pts)*50.0); d=f(np.c_[gx.ravel(),gy.ravel()]).reshape(gy.shape+(2,))
    except Exception:
        d=np.broadcast_to(np.median(sh,0),gy.shape+(2,)).copy()
    dx=cv2.resize(d[...,0].astype(np.float32),(w,h)); dy=cv2.resize(d[...,1].astype(np.float32),(w,h))
    # pixel (x,y) of the corrected image takes from (x-dx,y-dy) of the old
    X,Y=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32))
    out=cv2.remap(im,X-dx,Y-dy,cv2.INTER_CUBIC)
    cv2.imwrite(v['file'].replace('.jpg','-r.jpg'),out,[cv2.IMWRITE_JPEG_QUALITY,90])
    mag=np.hypot(sh[:,0],sh[:,1])/8
    print(g,'tiles',len(pts),'shift units median %.1f max %.1f'%(np.median(mag),mag.max()))
    res[g]={'tiles':len(pts),'median':float(np.median(mag)),'max':float(mag.max())}
json.dump(res,open('/home/user/work/closeups/refine.json','w'))
