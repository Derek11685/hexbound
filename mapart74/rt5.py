import json, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates
from skimage.graph import route_through_array
P=json.load(open('v1/paths6.json')); out=json.load(open('paths7.json'))
for k in [1]:
    w=np.asarray(Image.open(f'v1/world{k}.png').convert('RGB')).astype(np.float32); H0=w.shape[0]
    D=np.asarray(Image.open(f'genD{k}.png').convert('RGB')).astype(np.float32)
    m=np.linspace(0,1,60)[:,None,None]
    w2=w.copy(); w2[H0-60:]=w[H0-60:]*(1-m)+D[420:480]*m
    new=np.concatenate([w2,D[480:]],0); H=new.shape[0]
    Image.fromarray(new.astype(np.uint8)).save(f'world{k}.png')
    f=gaussian_filter(new[...,0]-new[...,2],4)
    f=np.clip((f-np.percentile(f,30))/(np.percentile(f,99.5)-np.percentile(f,30)),0,1)
    np.save(f'feat{k}.npy',f.astype(np.float32))
    old=np.array(P[str(k)]['pts']); sx,sy=old[-1]
    row=gaussian_filter(f[H-10:H-3,:],3).mean(0); ex=150+int(np.argmax(row[150:570]))
    cost=np.exp(-6*f)+0.01
    seg,_=route_through_array(cost,(int(sy),int(sx)),(H-4,ex),fully_connected=True,geometric=True)
    p=np.array(seg,float); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; n=int(d[-1]/2); t=np.linspace(0,d[-1],n)
    ext=np.stack([np.interp(t,d,p[:,1]),np.interp(t,d,p[:,0])],1)
    pts=np.vstack([old,ext[1:]]); S=gaussian_filter(f,9); start=len(old)-30
    for it in range(14):
        pts[:,0]=gaussian_filter1d(pts[:,0],4,mode='nearest'); pts[:,1]=gaussian_filter1d(pts[:,1],4,mode='nearest')
        tt=np.gradient(pts,axis=0); tt/=np.linalg.norm(tt,axis=1,keepdims=True)+1e-9
        nn=np.stack([-tt[:,1],tt[:,0]],1); offs=np.arange(-30,31,1.0)
        X=pts[:,0:1]+nn[:,0:1]*offs[None]; Y=pts[:,1:2]+nn[:,1:2]*offs[None]
        V=map_coordinates(S,[Y.ravel(),X.ravel()],order=1,mode='nearest').reshape(X.shape)
        wt=np.exp(8*(V-V.max(1,keepdims=True)))*np.exp(-(offs[None]/30)**2)
        c=(wt*offs[None]).sum(1)/wt.sum(1); c[:start]=0
        pts=pts+nn*c[:,None]*0.7
    out[str(k)]={'pts':pts.tolist()}
    im=Image.fromarray(new.astype(np.uint8)); dr=ImageDraw.Draw(im); dr.line([tuple(q) for q in pts.tolist()],fill=(255,0,0),width=3); im.save(f'trace{k}.png'); print(k,H)
json.dump(out,open('paths7.json','w'))
