from PIL import Image
import numpy as np, sys

def key_black(path, box):
    im = Image.open(path).convert('RGB').crop(box)
    a = np.array(im).astype(np.float32)
    H, W = a.shape[:2]
    lum = a.max(2)
    # flood fill background from border through dark pixels
    dark = lum < 38
    bg = np.zeros((H, W), bool)
    stack = []
    for x in range(W):
        for y in (0, H-1):
            if dark[y, x]: stack.append((y, x))
    for y in range(H):
        for x in (0, W-1):
            if dark[y, x]: stack.append((y, x))
    while stack:
        y, x = stack.pop()
        if bg[y, x] or not dark[y, x]: continue
        bg[y, x] = True
        if y > 0: stack.append((y-1, x))
        if y < H-1: stack.append((y+1, x))
        if x > 0: stack.append((y, x-1))
        if x < W-1: stack.append((y, x+1))
    # alpha: background pixels get soft alpha based on luminance (antialias fringe)
    alpha = np.ones((H, W), np.float32)
    alpha[bg] = np.clip((lum[bg] - 6) / 40.0, 0, 1)
    # un-premultiply fringe against black
    rgb = a.copy()
    fr = bg & (alpha > 0.02)
    rgb[fr] = np.clip(rgb[fr] / alpha[fr][:, None], 0, 255)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')

if __name__ == '__main__':
    src = '/workspace/hexbound-shots/ui-frames-v16/src/'
    o = key_black(src + 'gen_outer.jpg', (36, 27, 988, 990))
    o.save(src + 'outer_keyed.png')
    i = key_black(src + 'gen_inner.jpg', (40, 36, 986, 975))
    i.save(src + 'inner_keyed.png')
    print(o.size, i.size)
