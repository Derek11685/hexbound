from PIL import Image
import numpy as np
src = np.array(Image.open('/workspace/hexbound-shots/v73/_frame_src.png').convert('RGBA')).astype(np.float32)
H, W = src.shape[:2]
prof_top = src[0:34, 66:80].mean(1)
prof_left = src[58:72, 0:34].mean(0)
BH, BW, CAP = 64, 240, 44
out = np.zeros((BH, BW, 4), np.float32)
lea = Image.fromarray(src.astype(np.uint8)).crop((60, 60, 140, 140)).resize((BW, BH))
out[..., :3] = np.array(lea)[..., :3]; out[..., 3] = 255
for y in range(BH):
    d = min(y, BH-1-y)
    out[y, :, :] = prof_top[min(int(d / (BH/2) * 34), 33)]
for x in range(BW):
    d = min(x, BW-1-x)
    if d < 30:
        out[:, x, :] = prof_left[d]
base = Image.fromarray(np.clip(out,0,255).astype(np.uint8), 'RGBA')
S = Image.fromarray(src.astype(np.uint8))
corner = S.crop((0, 0, 56, 44))
cw, ch = CAP, BH//2 + 8
cn = corner.resize((cw, ch), Image.LANCZOS)
for im, pos in [(cn,(0,0)), (cn.transpose(Image.FLIP_LEFT_RIGHT),(BW-cw,0)), (cn.transpose(Image.FLIP_TOP_BOTTOM),(0,BH-ch)), (cn.transpose(Image.ROTATE_180),(BW-cw,BH-ch))]:
    base.paste(im, pos, im)
base.save('/workspace/hexbound-shots/v73/_bar_src.png')
