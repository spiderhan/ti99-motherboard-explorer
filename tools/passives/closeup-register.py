import cv2,numpy as np,sys,json
from PIL import Image,ImageOps
board=cv2.imread('board-top.jpg'); S=4
bigb=cv2.resize(board,None,fx=S/2,fy=S/2,interpolation=cv2.INTER_CUBIC)
gb=cv2.cvtColor(bigb,cv2.COLOR_BGR2GRAY)
sift=cv2.SIFT_create(30000); kb,db=sift.detectAndCompute(gb,None)
out={}
def load(f,width):
    im=np.array(ImageOps.exif_transpose(Image.open('photos/'+f)).convert('RGB'))[:,:,::-1]
    sc=width/max(im.shape[:2]); return cv2.resize(im,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA),sc
for f in sys.argv[1:]:
    best=None
    for width in (800,1200):
        small,sc=load(f,width)
        for rot in range(4):
            img=np.rot90(small,rot).copy(); g=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY)
            k,d=sift.detectAndCompute(g,None)
            if d is None: continue
            m=cv2.BFMatcher().knnMatch(d,db,k=2)
            good=[a for a,b in m if a.distance<0.75*b.distance]
            if len(good)<8: continue
            src=np.float32([k[a.queryIdx].pt for a in good]);dst=np.float32([kb[a.trainIdx].pt for a in good])
            H,mask=cv2.findHomography(src,dst,cv2.RANSAC,5.0)
            if H is None: continue
            n=int(mask.sum())
            if not best or n>best[0]: best=(n,rot,width,H,img)
    if not best: print(f,'none');continue
    n,rot,width,H,img=best
    # refine with ECC: warp board into photo frame and align
    g=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY).astype(np.float32)
    Hi=np.linalg.inv(H)
    bw=cv2.warpPerspective(gb,Hi,(g.shape[1],g.shape[0])).astype(np.float32)
    msk=cv2.warpPerspective(np.full_like(gb,255),Hi,(g.shape[1],g.shape[0]))
    W=np.eye(3,dtype=np.float32)
    cc=None
    try:
        cc,W=cv2.findTransformECC(cv2.GaussianBlur(bw,(5,5),0),cv2.GaussianBlur(g,(5,5),0),W,cv2.MOTION_HOMOGRAPHY,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,200,1e-6),msk,5)
        Hf=H@np.linalg.inv(W) if False else H@np.linalg.inv(W)
    except cv2.error as e: Hf=H
    # sanity: test both, keep the one with better correlation
    def corr(HH):
        w=cv2.warpPerspective(cv2.cvtColor(img,cv2.COLOR_BGR2GRAY),HH,(gb.shape[1],gb.shape[0])).astype(np.float32)
        mm=cv2.warpPerspective(np.full(img.shape[:2],255,np.uint8),HH,(gb.shape[1],gb.shape[0]))>0
        a=w[mm];b=gb[mm].astype(np.float32);return float(np.corrcoef(a,b)[0,1]),int(mm.sum())
    c0=corr(H);c1=corr(Hf)
    HH=Hf if c1[0]>c0[0] else H
    print(f,'inliers',n,'rot',rot,'w',width,'corr sift %.2f ecc %.2f'%(c0[0],c1[0]),'area',c1[1])
    out[f]={'rot':rot,'width':width,'H':HH.tolist(),'corr':max(c0[0],c1[0]),'inliers':n}
    w=cv2.warpPerspective(img,HH,(bigb.shape[1],bigb.shape[0])); m=w.sum(2)>0
    o=bigb.copy(); o[m]=(0.5*w[m]+0.5*bigb[m]).astype(np.uint8); ys,xs=np.where(m)
    cv2.imwrite('/tmp/claude-0/ov2_'+f+'.jpg',cv2.resize(o[ys.min():ys.max(),xs.min():xs.max()],None,fx=0.5,fy=0.5))
json.dump(out,open('/tmp/claude-0/reg_'+sys.argv[1]+'.json','w'))
