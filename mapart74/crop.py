import sys
from PIL import Image, ImageDraw
k,y0,y1=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]); sc=float(sys.argv[4]) if len(sys.argv)>4 else 0.8
src=sys.argv[5] if len(sys.argv)>5 else f'trace{k}.png'
im=Image.open(src).convert('RGB').crop((0,y0,720,y1)); im=im.resize((int(720*sc),int((y1-y0)*sc))); d=ImageDraw.Draw(im)
for y in range((y0//50+1)*50,y1,50):
    d.line([(0,(y-y0)*sc),(im.width,(y-y0)*sc)],fill=(255,255,0) if y%100==0 else (255,0,255),width=1); d.text((2,(y-y0)*sc+1),str(y),fill=(255,255,0))
for x in range(50,720,50):
    d.line([(x*sc,0),(x*sc,im.height)],fill=(0,255,255) if x%100==0 else (0,120,120),width=1); d.text((x*sc+2,2),str(x),fill=(0,255,255))
im.save(f'crop{k}_{y0}.png')
