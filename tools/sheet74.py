# contact sheet: python3 tools/sheet74.py <dir> <prefix> <scene> <mode> [out]
import sys
from PIL import Image
d, pre, scene, mode = sys.argv[1:5]
out = sys.argv[5] if len(sys.argv) > 5 else '/tmp/sheet.png'
H = 760
ims = []
for sz in ['se', 'mini', '15', 'plus', 'promax']:
    try: im = Image.open(f'{d}/{pre}-{sz}-{mode}-{scene}.png').convert('RGB')
    except Exception as e: continue
    ims.append(im.resize((int(im.width * H / im.height), H), Image.LANCZOS))
W = sum(i.width for i in ims) + 8 * (len(ims) - 1)
c = Image.new('RGB', (W, H), (60, 60, 60)); x = 0
for i in ims: c.paste(i, (x, 0)); x += i.width + 8
c.save(out)
