# Cuts painted sprites out of generated sheets on a flat green background.
import numpy as np, sys, json
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

def bgmask(a):
    r,g,b=[a[...,i].astype(int) for i in range(3)]
    return (g>60)&(g>r*1.5+15)&(g>b*1.5+15)

def cut(path, min_area=0.004, connected=True):
    im=Image.open(path).convert('RGB'); a=np.array(im)
    key=bgmask(a)
    if connected:
        lab,n=ndi.label(key)
        border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
        bg=np.isin(lab,list(border))
    else: bg=key
    # close tiny holes in the foreground, erode the background edge 1px to kill fringe
    fg=~bg
    fg=ndi.binary_opening(fg,iterations=1)
    fg=ndi.binary_fill_holes(fg) if connected else fg
    alpha=(fg*255).astype(np.uint8)
    alpha=np.array(Image.fromarray(alpha).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8)))
    # despill: pull green down to max(r,b) near edges
    out=a.copy().astype(int)
    edge=alpha<250
    gmax=np.maximum(out[...,0],out[...,2])
    spill=(out[...,1]>gmax)
    fix=spill&(edge|ndi.binary_dilation(edge,iterations=3))
    out[...,1]=np.where(fix,np.minimum(out[...,1],gmax+10),out[...,1])
    rgba=np.dstack([np.clip(out,0,255).astype(np.uint8),alpha])
    lab,n=ndi.label(alpha>128)
    objs=ndi.find_objects(lab)
    H,W=alpha.shape; parts=[]
    for i,sl in enumerate(objs):
        area=(lab[sl]==i+1).sum()
        if area<min_area*H*W: continue
        y0,y1,x0,x1=sl[0].start,sl[0].stop,sl[1].start,sl[1].stop
        parts.append((y0,y1,x0,x1))
    # sort into rows
    parts.sort(key=lambda p:(p[0]+p[1])/2)
    rows=[]
    for p in parts:
        cy=(p[0]+p[1])/2
        if rows and abs(cy-rows[-1][0])<(p[1]-p[0])*0.5: rows[-1][1].append(p)
        else: rows.append([cy,[p]])
    ordered=[p for _,ps in rows for p in sorted(ps,key=lambda q:q[2])]
    return Image.fromarray(rgba), ordered

def crop(img,p,pad=6,size=None,square=True,rotate=0):
    y0,y1,x0,x1=p
    c=img.crop((max(0,x0-pad),max(0,y0-pad),x1+pad,y1+pad))
    if rotate: c=c.rotate(rotate,expand=True,resample=Image.BICUBIC)
    if square:
        s=max(c.size); q=Image.new('RGBA',(s,s),(0,0,0,0)); q.paste(c,((s-c.size[0])//2,(s-c.size[1])//2)); c=q
    if size: c.thumbnail((size,size),Image.LANCZOS) if not square else None; c=c.resize((size,size),Image.LANCZOS) if square else c
    return c
