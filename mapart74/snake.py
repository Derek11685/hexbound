import json, sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates
src_json=sys.argv[1]; out_json=sys.argv[2]; win=int(sys.argv[3]) if len(sys.argv)>3 else 45
P=json.load(open(src_json)); out={}
for k in range(1,6):
    pts=np.array(P[str(k)]['pts'],float)  # x,y
    llr=np.load(f'llr{k}.npy')
    Wg=np.asarray(Image.open(f'world{k}.png').convert('L')).astype(np.float32)
    dog=gaussian_filter(Wg,7)-gaussian_filter(Wg,24); z=dog/(dog.std()+1e-6)
    S=gaussian_filter(np.clip(llr,-6,6)+1.5*np.clip(z,-2,3),10)
    pin=pts[0].copy()
    for it in range(14):
        t=np.gradient(pts,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9
        n=np.stack([-t[:,1],t[:,0]],1)
        offs=np.arange(-win,win+1,1.0)
        X=pts[:,0:1]+n[:,0:1]*offs[None]; Y=pts[:,1:2]+n[:,1:2]*offs[None]
        V=map_coordinates(S,[Y.ravel(),X.ravel()],order=1,mode='nearest').reshape(X.shape)
        w=np.exp(2.5*(V-V.max(1,keepdims=True)))
        # penalise far offsets lightly
        w*=np.exp(-(offs[None]/ (win*0.8))**2)
        c=(w*offs[None]).sum(1)/w.sum(1)
        pts=pts+n*c[:,None]*0.6
        pts[:,0]=gaussian_filter1d(pts[:,0],4,mode='nearest'); pts[:,1]=gaussian_filter1d(pts[:,1],4,mode='nearest')
        pts[0]=pin
    out[str(k)]={'pts':pts.tolist()}
    im=Image.open(f'world{k}.png').convert('RGB'); dr=ImageDraw.Draw(im)
    dr.line([tuple(p) for p in pts.tolist()],fill=(255,0,0),width=3); im.save(f'trace{k}.png')
json.dump(out,open(out_json,'w'))
ims=[Image.open(f'trace{k}.png') for k in range(1,6)]
ims=[i.resize((216,int(i.height*0.3))) for i in ims]
c=Image.new('RGB',(216*5+16,max(i.height for i in ims)),(50,50,50))
for i,im in enumerate(ims): c.paste(im,(i*220,0))
c.save('trace_sheet.png')
