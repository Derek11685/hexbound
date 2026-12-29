from PIL import Image
import numpy as np, sys

def tiled_frame(src, W, H, s, C, dpr=2):
    # output in device px
    ow, oh = int(round(W*dpr)), int(round(H*dpr))
    SW, SH = src.size
    cd = C * s * dpr  # corner display px
    cd = min(cd, ow/2, oh/2)
    cs = cd / dpr / s  # source corner actually used (may shrink)
    out = Image.new('RGBA', (ow, oh), (0,0,0,0))
    def put(piece, x, y, w, h, mirror=False):
        if w <= 0 or h <= 0: return
        p = piece.resize((max(1,int(round(w))), max(1,int(round(h)))), Image.LANCZOS)
        out.alpha_composite(p, (int(round(x)), int(round(y))))
    # corners
    tl = src.crop((0,0,C,C)); tr = src.crop((SW-C,0,SW,C)); bl = src.crop((0,SH-C,C,SH)); br = src.crop((SW-C,SH-C,SW,SH))
    put(tl, 0, 0, cd, cd); put(tr, ow-cd, 0, cd, cd); put(bl, 0, oh-cd, cd, cd); put(br, ow-cd, oh-cd, cd, cd)
    # edges: tile with mirroring
    def tile_h(strip, x0, x1, y, hgt, vertical_src_len):
        # strip width in source
        tw = strip.width * s * dpr
        x = x0; flip = False
        while x < x1 - 0.5:
            w = min(tw, x1 - x)
            piece = strip
            if w < tw - 0.5:
                piece = strip.crop((0, 0, int(round(strip.width * w / tw)), strip.height))
            if flip: piece = piece.transpose(Image.FLIP_LEFT_RIGHT)
            put(piece, x, y, w, hgt)
            x += w; flip = not flip
    def tile_v(strip, y0, y1, x, wid):
        th = strip.height * s * dpr
        y = y0; flip = False
        while y < y1 - 0.5:
            h = min(th, y1 - y)
            piece = strip
            if h < th - 0.5:
                piece = strip.crop((0, 0, strip.width, int(round(strip.height * h / th))))
            if flip: piece = piece.transpose(Image.FLIP_TOP_BOTTOM)
            put(piece, x, y, wid, h)
            y += h; flip = not flip
    T = 240  # tile length in source px
    midx = SW//2
    top = src.crop((midx-T//2, 0, midx+T//2, C))
    bot = src.crop((midx-T//2, SH-C, midx+T//2, SH))
    midy = SH//2
    left = src.crop((0, midy-T//2, C, midy+T//2))
    right = src.crop((SW-C, midy-T//2, SW, midy+T//2))
    tile_h(top, cd, ow-cd, 0, cd, T)
    tile_h(bot, cd, ow-cd, oh-cd, cd, T)
    tile_v(left, cd, oh-cd, 0, cd)
    tile_v(right, cd, oh-cd, ow-cd, cd)
    # center
    cen = src.crop((C, C, SW-C, SH-C)).resize((max(1,int(round(ow-2*cd))), max(1,int(round(oh-2*cd)))), Image.LANCZOS)
    out.alpha_composite(cen, (int(round(cd)), int(round(cd))))
    return out

if __name__ == '__main__':
    src = Image.open(sys.argv[1]).convert('RGBA')
    W,H,s,C = map(float, sys.argv[2:6])
    o = tiled_frame(src, W, H, s, int(C))
    bg = Image.new('RGBA', o.size, (30,60,30,255)); bg.alpha_composite(o)
    bg.convert('RGB').save(sys.argv[6])
