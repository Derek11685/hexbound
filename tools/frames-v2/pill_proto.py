from PIL import Image
import numpy as np
src=np.array(Image.open('/workspace/hexbound-ui-v16/public/assets/v2/ui_inner_ornate.webp').convert('RGBA')).astype(np.float32)
SH,SW=src.shape[:2]
RAIL0=6; RAIL=34  # source rows of rail band
def pill(w,h,res=3,band=None,fill=None):
    W=int(w*res); H=int(h*res)
    R=h/2
    band = band if band is not None else min(5.0, h*0.2)
    yy,xx=np.mgrid[0:H,0:W]
    x=(xx+0.5)/res; y=(yy+0.5)/res
    # distance to capsule boundary (positive inside)
    cx=np.clip(x, R, w-R)
    d=R-np.sqrt((x-cx)**2+(y-R)**2)
    # perimeter coordinate
    straight=w-2*R
    per=np.zeros_like(x)
    top = y<R
    # regions
    mid=(x>=R)&(x<=w-R)
    u=np.zeros_like(x)
    # middle: along x
    u=np.where(mid, x-R, u)
    # right cap
    ang=np.arctan2(y-R, x-(w-R))  # -pi..pi, top is negative
    right=(x>w-R)
    left=(x<R)
    # top half going left->right: start at left middle going over top
    # simpler: use arc length from top centre
    ar=np.where(right, np.where(ang<0, -ang, ang)*R, 0)
    angl=np.arctan2(y-R, R-x)
    al=np.where(left, np.where(angl<0, -angl, angl)*R, 0)
    u=np.where(right, straight/2+ar, u)
    u=np.where(left, straight/2+al, u)
    # source depth
    depth=np.clip(d/band, 0, 1.0)  # 0 outside ..1 at inner edge of band
    sy=RAIL0+depth*RAIL
    sx=300+ (u/band)*RAIL  # keep aspect of rail texture
    sx=np.mod(sx-230, 460)+230
    sy=np.clip(sy,0,SH-1); sx=np.clip(sx,0,SW-1)
    # bilinear
    x0=np.floor(sx).astype(int); y0=np.floor(sy).astype(int)
    fx=(sx-x0)[...,None]; fy=(sy-y0)[...,None]
    x1=np.minimum(x0+1,SW-1); y1=np.minimum(y0+1,SH-1)
    c=(src[y0,x0]*(1-fx)+src[y0,x1]*fx)*(1-fy)+(src[y1,x0]*(1-fx)+src[y1,x1]*fx)*fy
    # interior leather
    lx=np.clip((300+(x*3)).astype(int),230,700); ly=np.clip((300+(y*3)).astype(int),230,700)
    inside=src[ly,lx]
    t=np.clip((d-band)*res+0.5,0,1)[...,None]
    col=c*(1-t)+inside*t
    if fill is not None:
        f=np.array(fill,np.float32)
        lum=inside[:,:,:3].mean(2,keepdims=True)/32.0
        tint=np.concatenate([np.clip(f[None,None,:]*lum,0,255), inside[:,:,3:]],2)
        col=c*(1-t)+tint*t
    alpha=np.clip(d*res+0.5,0,1)
    out=np.dstack([col[:,:,:3], alpha*255]).astype(np.uint8)
    return Image.fromarray(out,'RGBA')
ims=[pill(148,28), pill(140,28), pill(240,24), pill(bw,18) if (bw:=260) else None, pill(90,22,fill=(169,44,80)), pill(116,32)]
bg=Image.new('RGBA',(900,420),(40,20,60,255))
y=10
for i in ims:
    bg.alpha_composite(i,(20,y)); y+=i.height+14
bg.save('/tmp/pill_proto.png')
