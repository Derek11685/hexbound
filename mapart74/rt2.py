import re, json, sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from skimage.graph import route_through_array
src=open('../src/meta/progression.ts').read()
m=re.search(r'CHAPTER_ROADS[^=]*=\s*\{(.*?)\n\};',src,re.S).group(1)
roads={}
for k,body in re.findall(r'(\d):\s*\[(\[.*?\])\],?\s*\n',m+'\n',re.S): roads[int(k)]=json.loads('['+body+']')
dp=json.load(open('paths.json'))
paths={}
for k in range(1,6):
    llr=np.load(f'llr{k}.npy'); H,W=llr.shape
    ex,ey=roads[k][-1]; sx,sy=int(ex*720),int(ey*1280)
    W_=np.asarray(Image.open(f'world{k}.png').convert('L')).astype(np.float32)
    dog=gaussian_filter(W_,7)-gaussian_filter(W_,24)
    z=dog/ (dog.std()+1e-6)
    llr=llr+1.5*np.clip(z,-2,3)
    cost=np.exp(-0.9*np.clip(llr,-6,6))+0.02
    # bottom end: strongest road response in the last rows near DP's bottom x
    bx=int(dp[str(k)]['xs'][-1]); lo,hi=max(0,bx-60),min(W,bx+60)
    row=gaussian_filter(llr[H-8:H-2,:],3).mean(0); ex2=lo+int(np.argmax(row[lo:hi]))
    path,c=route_through_array(cost,(sy,sx),(H-4,ex2),fully_connected=True,geometric=True)
    p=np.array(path,float)  # (y,x)
    # resample by arc length, smooth
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
    n=int(d[-1]/2); t=np.linspace(0,d[-1],n)
    ys=np.interp(t,d,p[:,0]); xs=np.interp(t,d,p[:,1])
    xs=gaussian_filter1d(xs,5,mode='nearest'); ys=gaussian_filter1d(ys,5,mode='nearest')
    paths[k]={'pts':[[float(x),float(y)] for x,y in zip(xs,ys)]}
    im=Image.open(f'world{k}.png').convert('RGB'); dr=ImageDraw.Draw(im)
    dr.line(list(zip(xs.tolist(),ys.tolist())),fill=(255,0,0),width=3)
    im.save(f'trace{k}.png'); print(k,len(xs),'len',d[-1])
json.dump(paths,open('paths3.json','w'))
ims=[Image.open(f'trace{k}.png') for k in range(1,6)]
ims=[i.resize((216,int(i.height*0.3))) for i in ims]
c=Image.new('RGB',(216*5+16,max(i.height for i in ims)),(50,50,50))
for i,im in enumerate(ims): c.paste(im,(i*220,0))
c.save('trace_sheet.png')
