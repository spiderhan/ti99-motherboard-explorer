import cv2,numpy as np,json
from PIL import Image,ImageOps
reg=json.load(open('/tmp/claude-0/reg_20261212_125415.jpg.json'))
good=['20848','20849','20851','20852','20853','20857','20858','20859','20866','20867','20868','20872','20873','20874']
out={}
import os; os.makedirs('/home/user/work/closeups',exist_ok=True)
for g in good:
    f=g+'.jpg'; r=reg[f]; H=np.array(r['H'])
    im=np.array(ImageOps.exif_transpose(Image.open('photos/'+f)).convert('RGB'))[:,:,::-1]
    sc=r['width']/max(im.shape[:2]); im=np.rot90(im,r['rot']).copy()
    Hf=np.diag([2,2,1.0])@H@np.diag([sc,sc,1.0])   # full-res photo px -> 8 px per board unit
    h,w=im.shape[:2]; c=cv2.perspectiveTransform(np.float32([[[0,0],[w,0],[w,h],[0,h]]]),Hf)[0]
    x0,y0=np.floor(c.min(0)).astype(int); x1,y1=np.ceil(c.max(0)).astype(int)
    x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,8000),min(y1,3280)
    T=np.array([[1,0,-x0],[0,1,-y0],[0,0,1.0]])
    wimg=cv2.warpPerspective(im,T@Hf,(x1-x0,y1-y0),flags=cv2.INTER_CUBIC)
    cv2.imwrite(f'/home/user/work/closeups/{g}.jpg',wimg,[cv2.IMWRITE_JPEG_QUALITY,90])
    out[g]={'file':f'/home/user/work/closeups/{g}.jpg','unitBox':[x0/8,y0/8,x1/8,y1/8],'pxPerUnit':8}
    print(g,out[g]['unitBox'])
json.dump(out,open('/home/user/work/closeups/index.json','w'),indent=1)
