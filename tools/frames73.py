from PIL import Image, ImageFilter, ImageEnhance
import numpy as np
box = Image.open('public/assets/v2/box.webp').convert('RGBA')
pan = Image.open('public/assets/v2/ui_panel.webp').convert('RGBA')
B = np.array(box).astype(np.float32)
H, W = B.shape[:2]
# 1. replace centre chevrons on each edge with plain rail
def tile_h(dst, x0, x1, y0, y1, sx0, sx1):
    strip = B[y0:y1, sx0:sx1].copy()
    w = strip.shape[1]
    x = x0; flip = False
    while x < x1:
        s = strip[:, ::-1] if flip else strip
        n = min(w, x1 - x)
        dst[y0:y1, x:x+n] = s[:, :n]
        x += n; flip = not flip
top = B.copy()
# top edge chevron
tile_h(top, 83, 117, 0, 40, 66, 80)
# bottom edge: mirror of top rows
bot = top[::-1].copy()
# left edge chevron rows ~ 80..118 ; plain rows 58..72
def tile_v(dst, y0, y1, x0, x1, sy0, sy1):
    strip = dst[sy0:sy1, x0:x1].copy()
    h = strip.shape[0]
    y = y0; flip = False
    while y < y1:
        s = strip[::-1] if flip else strip
        n = min(h, y1 - y)
        dst[y:y+n, x0:x1] = s[:n]
        y += n; flip = not flip
tile_v(top, 80, 118, 0, 40, 58, 72)
# right edge
tile_v(top, 80, 118, W-40, W, 58, 72)
# merge bottom: use mirrored top for bottom band only
out = top.copy()
out[H-40:, :] = bot[H-40:, :]
# bottom chevron may already be fixed in bot; check right/left bottom corners untouched
# 2. purple leather fill
P = np.array(pan).astype(np.float32)
leather = P[200:200+ (H-60), 200:200+(W-60), :3]
lh, lw = leather.shape[:2]
fill = np.zeros((H, W, 3), np.float32)
for y in range(0, H, lh):
    for x in range(0, W, lw):
        fill[y:y+lh, x:x+lw] = leather[:H-y, :W-x]
# brighten a touch and tint purple
fill = fill * 1.25
fill[..., 2] *= 1.08
fill = np.clip(fill, 0, 255)
lum = out[..., :3].mean(2)
# interior mask: dark pixels inside the frame
yy, xx = np.mgrid[0:H, 0:W]
inside = (xx > 24) & (xx < W-25) & (yy > 24) & (yy < H-25)
dark = lum < 34
m = (inside & dark).astype(np.float32)
# soften mask
mi = Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
m = np.array(mi).astype(np.float32)/255
# keep inner shadow: darken fill near edges of mask
res = out.copy()
for c in range(3):
    res[..., c] = out[..., c]*(1-m) + fill[..., c]*m
Image.fromarray(np.clip(res,0,255).astype(np.uint8), 'RGBA').save('/workspace/hexbound-shots/v73/_frame_src.png')
