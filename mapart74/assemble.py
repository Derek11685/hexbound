from PIL import Image
import numpy as np, sys
def ramp(h, up=True):
    r = np.linspace(0, 1, h)[:, None, None]
    return r if up else 1 - r
def feather_replace(base, known, y0, y1, keep_known_above=True):
    # rows < y0 : known, rows y0..y1 : blend known->base, rows > y1 : base
    out = base.copy()
    out[:y0] = known[:y0]
    h = y1 - y0
    m = ramp(h, False)
    out[y0:y1] = known[y0:y1] * m + base[y0:y1] * (1 - m)
    return out
ks = sys.argv[1:] or ['1','2','3','4','5']
for k in ks:
    o = np.asarray(Image.open(f'orig{k}.png').convert('RGB')).astype(np.float32)
    A = np.asarray(Image.open(f'genA{k}.png').convert('RGB')).astype(np.float32)
    B = np.asarray(Image.open(f'genB{k}.png').convert('RGB')).astype(np.float32)
    A = feather_replace(A, o, 240, 320)
    # B bottom: replace last rows with original bottom, feathering upward
    Bb = B.copy()
    y0, y1 = 1280 - 320, 1280 - 240   # rows 960..1040: blend from B to orig
    m = ramp(y1 - y0, True)
    Bb[y0:y1] = B[y0:y1] * (1 - m) + o[y0:y1] * m
    Bb[y1:] = o[y1:]
    world = np.concatenate([A, Bb[320:]], axis=0)
    Image.fromarray(world.astype(np.uint8)).save(f'world{k}.png')
    print(k, world.shape)
