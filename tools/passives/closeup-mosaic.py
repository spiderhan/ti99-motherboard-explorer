import cv2,numpy as np,json
S=8; W,H=1000*S,410*S
base=cv2.resize(cv2.imread('board-top.jpg'),(W,H),interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
idx=json.load(open('/home/user/work/closeups/index.json'))
best=np.zeros((H,W),np.float32); pick=np.zeros((H,W,3),np.float32)
for g,v in idx.items():
    import os; fn=v['file'].replace('.jpg','-r.jpg'); fn=fn if os.path.exists(fn) else v['file']
    im=cv2.imread(fn); x0,y0=int(round(v['unitBox'][0]*8)),int(round(v['unitBox'][1]*8))
    h,w=im.shape[:2]; h=min(h,H-y0); w=min(w,W-x0); im=im[:h,:w]
    m=(im.sum(2)>30).astype(np.uint8)
    m=cv2.erode(m,np.ones((9,9),np.uint8))
    d=cv2.distanceTransform(m,cv2.DIST_L2,5)
    reg=best[y0:y0+h,x0:x0+w]; sel=d>reg
    reg[sel]=d[sel]; pick[y0:y0+h,x0:x0+w][sel]=im[sel]
alpha=np.clip(best/60.0,0,1)[...,None]
out=(alpha*pick+(1-alpha)*base).astype(np.uint8)
cv2.imwrite('/home/user/work/board-top-8x.jpg',out,[cv2.IMWRITE_JPEG_QUALITY,85])
print('coverage %.0f%%'%(100*(best>0).mean()))
cv2.imwrite('/tmp/claude-0/mos_small.jpg',cv2.resize(out,(2000,820)))
cv2.imwrite('/tmp/claude-0/mos_crop.jpg',out[2400:2900,800:1800])
