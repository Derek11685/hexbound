import json, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates, distance_transform_edt, binary_opening, binary_closing
P=json.load(open('paths7.json')); out={}
for k in range(1,6):
    pts=np.array(P[str(k)]['pts'],float)
    f=np.load(f'feat{k}.npy'); H,W=f.shape
    fs=gaussian_filter(f,3)
    # sample f along the trace
    v=map_coordinates(fs,[pts[:,1],pts[:,0]],order=1)
    thr=max(0.12,0.5*np.median(v))
    mask=fs>thr
    # restrict to corridor around the trace
    cor=np.zeros((H,W),bool); yi=np.clip(pts[:,1].astype(int),0,H-1); xi=np.clip(pts[:,0].astype(int),0,W-1)
    cor[yi,xi]=True; cor=distance_transform_edt(~cor)<70
    mask&=cor; mask=binary_closing(binary_opening(mask,iterations=2),iterations=3)
    dt=gaussian_filter(distance_transform_edt(mask),3)
    np.save(f'dt{k}.npy',dt.astype(np.float32))
    start=0
    for it in range(20):
        pts[:,0]=gaussian_filter1d(pts[:,0],3,mode='nearest'); pts[:,1]=gaussian_filter1d(pts[:,1],3,mode='nearest')
        tt=np.gradient(pts,axis=0); tt/=np.linalg.norm(tt,axis=1,keepdims=True)+1e-9
        nn=np.stack([-tt[:,1],tt[:,0]],1); offs=np.arange(-40,41,1.0)
        X=pts[:,0:1]+nn[:,0:1]*offs[None]; Y=pts[:,1:2]+nn[:,1:2]*offs[None]
        V=map_coordinates(dt,[Y.ravel(),X.ravel()],order=1,mode='nearest').reshape(X.shape)
        wt=np.exp(0.5*(V-V.max(1,keepdims=True)))*np.exp(-(offs[None]/40)**2)
        c=(wt*offs[None]).sum(1)/wt.sum(1)
        c=gaussian_filter1d(c,6)
        pts=pts+nn*c[:,None]*0.6
    pts[:,0]=gaussian_filter1d(pts[:,0],5,mode='nearest'); pts[:,1]=gaussian_filter1d(pts[:,1],5,mode='nearest')
    out[str(k)]={'pts':pts.tolist()}
    im=Image.open(f'world{k}.png').convert('RGB'); dr=ImageDraw.Draw(im)
    dr.line([tuple(q) for q in pts.tolist()],fill=(255,0,0),width=3); im.save(f'trace{k}.png')
    print(k,'thr',round(float(thr),2),'width est',round(float(np.median(map_coordinates(dt,[pts[:,1],pts[:,0]],order=1)))*2))
json.dump(out,open('paths8.json','w'))
