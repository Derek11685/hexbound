import re, json, sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates
from skimage.graph import route_through_array
src=open('../src/meta/progression.ts').read()
m=re.search(r'CHAPTER_ROADS[^=]*=\s*\{(.*?)\n\};',src,re.S).group(1)
roads={}
for k,body in re.findall(r'(\d):\s*\[(\[.*?\])\],?\s*\n',m+'\n',re.S): roads[int(k)]=json.loads('['+body+']')
prev=json.load(open('paths4.json'))
out={}
for k in range(1,6):
    W=np.asarray(Image.open(f'world{k}.png').convert('RGB')).astype(np.float32); H=W.shape[0]
    f=gaussian_filter(W[...,0]-W[...,2],4)
    f=(f-np.percentile(f,30))/(np.percentile(f,99.5)-np.percentile(f,30)); f=np.clip(f,0,1)
    np.save(f'feat{k}.npy',f.astype(np.float32))
    ex,ey=roads[k][-1]; sx,sy=int(ex*720),int(ey*1280)
    cost=np.exp(-6.0*f)+0.01
    pp=np.array(prev[str(k)]['pts']); bx,by=pp[-1]
    lo,hi=int(max(0,bx-70)),int(min(720,bx+70))
    row=gaussian_filter(f[H-10:H-3,:],3).mean(0); ex2=lo+int(np.argmax(row[lo:hi]))
    path,c=route_through_array(cost,(sy,sx),(H-4,ex2),fully_connected=True,geometric=True)
    p=np.array(path,float)
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
    n=int(d[-1]/2); t=np.linspace(0,d[-1],n)
    pts=np.stack([np.interp(t,d,p[:,1]),np.interp(t,d,p[:,0])],1)
    S=gaussian_filter(f,9)
    pin=pts[0].copy()
    for it in range(14):
        pts[:,0]=gaussian_filter1d(pts[:,0],4,mode='nearest'); pts[:,1]=gaussian_filter1d(pts[:,1],4,mode='nearest')
        tt=np.gradient(pts,axis=0); tt/=np.linalg.norm(tt,axis=1,keepdims=True)+1e-9
        nn=np.stack([-tt[:,1],tt[:,0]],1)
        offs=np.arange(-30,31,1.0)
        X=pts[:,0:1]+nn[:,0:1]*offs[None]; Y=pts[:,1:2]+nn[:,1:2]*offs[None]
        V=map_coordinates(S,[Y.ravel(),X.ravel()],order=1,mode='nearest').reshape(X.shape)
        w=np.exp(8*(V-V.max(1,keepdims=True)))*np.exp(-(offs[None]/30)**2)
        c=(w*offs[None]).sum(1)/w.sum(1)
        pts=pts+nn*c[:,None]*0.7; pts[0]=pin
    out[str(k)]={'pts':pts.tolist()}
    im=Image.open(f'world{k}.png').convert('RGB'); dr=ImageDraw.Draw(im)
    dr.line([tuple(p) for p in pts.tolist()],fill=(255,0,0),width=3); im.save(f'trace{k}.png')
    print(k,len(pts),'bottom x',pts[-1][0])
json.dump(out,open('paths5.json','w'))
ims=[Image.open(f'trace{k}.png') for k in range(1,6)]
ims=[i.resize((216,int(i.height*0.3))) for i in ims]
c=Image.new('RGB',(216*5+16,max(i.height for i in ims)),(50,50,50))
for i,im in enumerate(ims): c.paste(im,(i*220,0))
c.save('trace_sheet.png')
