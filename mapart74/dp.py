import re, json, sys, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d
src=open('../src/meta/progression.ts').read()
m=re.search(r'CHAPTER_ROADS[^=]*=\s*\{(.*?)\n\};',src,re.S).group(1)
roads={}
for k,body in re.findall(r'(\d):\s*\[(\[.*?\])\],?\s*\n',m+'\n',re.S): roads[int(k)]=json.loads('['+body+']')
paths={}
for k in range(1,6):
    llr=np.clip(np.load(f'llr{k}.npy'),-3,4); H,W=llr.shape
    ex,ey=roads[k][-1]; ex*=720; ey*=1280
    y0=int(ey)
    print(k,'end',ex,ey, 'ptsN',len(roads[k]))
    score=np.full((H,W),-1e9,np.float32); back=np.zeros((H,W),np.int8)
    score[y0, int(ex)-6:int(ex)+7]=0
    D=4
    for y in range(y0+1,H):
        best=np.full(W,-1e9,np.float32); arg=np.zeros(W,np.int8)
        for dx in range(-D,D+1):
            prev=np.roll(score[y-1],dx)  # prev[x]=score[y-1][x-dx]
            cand=prev-0.25*abs(dx)
            if dx>0: cand[:dx]=-1e9
            if dx<0: cand[dx:]=-1e9
            upd=cand>best; best=np.where(upd,cand,best); arg=np.where(upd,dx,arg)
        score[y]=best+llr[y]; back[y]=arg
    x=int(np.argmax(score[H-1])); xs=[x]
    for y in range(H-1,y0,-1):
        x=x-int(back[y,x]); xs.append(x)
    xs=np.array(xs[::-1],float)  # rows y0..H-1
    xs=gaussian_filter1d(xs,6)
    paths[k]={'y0':y0,'xs':xs.tolist()}
    im=Image.open(f'world{k}.png').convert('RGB'); d=ImageDraw.Draw(im)
    d.line([(float(x),y0+i) for i,x in enumerate(xs)],fill=(255,0,0),width=3)
    im.save(f'trace{k}.png')
json.dump(paths,open('paths.json','w'))
ims=[Image.open(f'trace{k}.png') for k in range(1,6)]
ims=[i.resize((216,int(i.height*0.3))) for i in ims]
c=Image.new('RGB',(216*5+16,max(i.height for i in ims)),(50,50,50))
for i,im in enumerate(ims): c.paste(im,(i*220,0))
c.save('trace_sheet.png')
