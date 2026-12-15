from PIL import Image
import sys
def ns(src, w, h, l, r, t, b, s):
    # render nine slice scaled by s into w x h
    W, H = int(round(w/s)), int(round(h/s))
    sw, sh = src.size
    out = Image.new('RGBA', (W, H))
    xs = [0, l, sw-r, sw]; xd = [0, l, W-r, W]
    ys = [0, t, sh-b, sh]; yd = [0, t, H-b, H]
    for i in range(3):
        for j in range(3):
            piece = src.crop((xs[i], ys[j], xs[i+1], ys[j+1]))
            dw, dh = xd[i+1]-xd[i], yd[j+1]-yd[j]
            if dw<=0 or dh<=0: continue
            out.paste(piece.resize((dw, dh), Image.LANCZOS), (xd[i], yd[j]))
    return out.resize((w, h), Image.LANCZOS)
if __name__ == '__main__':
    src = Image.open(sys.argv[1]).convert('RGBA')
    specs = eval(sys.argv[2])
    ims = []
    for (w,h,l,r,t,b,s) in specs:
        ims.append(ns(src, w, h, l, r, t, b, s))
    W = sum(i.width for i in ims)+10*len(ims); Hh = max(i.height for i in ims)+10
    c = Image.new('RGBA', (W*2, Hh*2), (30,50,70,255))
    x=5
    for i in ims:
        c.paste(i, (x,5), i); x += i.width+10
    c = c.resize((c.width*2//2*1, c.height), Image.NEAREST)
    c.save(sys.argv[3])
