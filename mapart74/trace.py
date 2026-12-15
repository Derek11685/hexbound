import re, json, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, gaussian_filter1d
src=open('../src/meta/progression.ts').read()
m=re.search(r'CHAPTER_ROADS[^=]*=\s*\{(.*?)\n\};',src,re.S).group(1)
roads={}
for k,body in re.findall(r'(\d):\s*\[(\[.*?\])\],?\s*\n',m+'\n',re.S): roads[int(k)]=json.loads('['+body+']')
res={}
for k in range(1,6):
    o=np.asarray(Image.open(f'orig{k}.png').convert('RGB')).astype(np.float32)
    H0,W0=o.shape[:2]
    pts=np.array([[x*W0,y*H0] for x,y in roads[k]])
    # dense polyline
    d=[]
    for a,b in zip(pts[:-1],pts[1:]):
        for t in np.linspace(0,1,12,endpoint=False): d.append(a+(b-a)*t)
    d=np.array(d)
    mask=np.zeros((H0,W0),bool)
    im=Image.new('L',(W0,H0),0); dr=ImageDraw.Draw(im)
    dr.line([tuple(p) for p in d],fill=255,width=9)
    mask=np.asarray(im)>0
    def feat(img):
        f=img.copy()
        lum=f.mean(2,keepdims=True)
        blur=np.stack([gaussian_filter(lum[...,0],12)],-1)
        return np.concatenate([f, lum-blur],2)
    F=feat(o)
    road=F[mask]; bg=F.reshape(-1,4)
    def gl(X,mu,cov): 
        di=X-mu; ic=np.linalg.inv(cov+np.eye(4)*4); return -0.5*np.einsum('...i,ij,...j->...',di,ic,di)-0.5*np.log(np.linalg.det(cov+np.eye(4)*4))
    mr,cr=road.mean(0),np.cov(road.T); mb,cb=bg.mean(0),np.cov(bg.T)
    W=np.asarray(Image.open(f'world{k}.png').convert('RGB')).astype(np.float32); H=W.shape[0]
    FW=feat(W)
    llr=gl(FW,mr,cr)-gl(FW,mb,cb)
    llr=gaussian_filter(llr,5)
    np.save(f'llr{k}.npy',llr.astype(np.float32))
    print(k,'ok',llr.min(),llr.max())
