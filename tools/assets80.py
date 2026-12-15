import sys, numpy as np, json
sys.path.insert(0,'/workspace/hexbound/tools')
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
A='/workspace/hexbound/art80/'; O='/workspace/hexbound/public/assets/v2/'
def webp(im,name,q=84): im.save(O+name+'.webp','WEBP',quality=q,method=6); print(name,im.size)
# maps: split into two halves
for k in (1,6,7,8):
    im=Image.open(A+'W%d.png'%k).convert('RGB'); H=im.height; h=H//2
    webp(im.crop((0,0,720,h)),'mapw%da'%k,80); webp(im.crop((0,h,720,H)),'mapw%db'%k,80)
# level backgrounds
for k,n in ((6,'dunes_bg'),(7,'tides_bg'),(8,'storm_bg')):
    webp(Image.open(A+'bg%d.jpg'%k).convert('RGB').resize((720,1280),Image.LANCZOS),n)
webp(Image.open(A+'shelf.jpg').convert('RGB').resize((720,1280),Image.LANCZOS),'shelf_bg')
# boss portraits + icons
for f,n,cx,cy in (('boss_sphinx','sphinx',0.5,0.35),('boss_kraken','kraken',0.5,0.38),('boss_lich','lich',0.5,0.3)):
    im=Image.open(A+f+'.jpg').convert('RGB')
    webp(im.resize((960,540),Image.LANCZOS),'boss_'+n)
    W,H=im.size; s=int(H*0.62); x0=int(W*cx-s/2); y0=max(0,int(H*cy-s/2))
    ic=im.crop((x0,y0,x0+s,y0+s)).resize((200,200),Image.LANCZOS).convert('RGBA')
    webp(ic,n+'_icon')
# hero
h=Image.open(A+'hero_valka.jpg').convert('RGB').resize((360,360),Image.LANCZOS).convert('RGBA'); webp(h,'hero_valka')

from cutout import cut, crop
def sprites(path,names,h=300,square=False):
    img,parts=cut(path)
    print(path,len(parts))
    for n,p in zip(names,parts):
        c=crop(img,p,pad=4,square=False)
        c=c.resize((int(c.width*h/c.height),h),Image.LANCZOS) if not square else c.resize((160,160),Image.LANCZOS)
        webp(c,n)
sprites(A+'enemies6.jpg',['scarab','jackal','sandgolem'])
sprites(A+'enemies7.jpg',['puffer','naga','crabturtle'])
sprites(A+'enemies8.jpg',['stormwisp','gargoyle','stormknight'])
img,parts=cut(A+'relics.jpg')
print('relics',len(parts))
for n,p in zip(['relic_dragon','relic_wyrm','relic_widow','relic_golem','relic_witch','relic_sphinx','relic_kraken','relic_lich'],parts):
    webp(crop(img,p,pad=6,square=True).resize((160,160),Image.LANCZOS),n)
# hex tiles from the 2x2 tile sheet: mask to non-background and trim
t=Image.open(A+'tiles1.jpg').convert('RGB'); a=np.asarray(t).astype(int)
W,H=t.size
for i,n in enumerate(['sand','coral','cloud','rod']):
    x0=(i%2)*W//2; y0=(i//2)*H//2
    q=a[y0:y0+H//2,x0:x0+W//2]
    bg=q[3,3]; d=np.abs(q-bg).sum(-1)>40
    lab,_=ndi.label(d); big=np.argmax(np.bincount(lab.ravel())[1:])+1; m=ndi.binary_fill_holes(lab==big)
    ys,xs=np.where(m); sl=(slice(ys.min(),ys.max()+1),slice(xs.min(),xs.max()+1))
    al=Image.fromarray((m[sl]*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    c=Image.fromarray(q[sl].astype(np.uint8)).convert('RGBA'); c.putalpha(al)
    webp(c.resize((180,156),Image.LANCZOS),n)

