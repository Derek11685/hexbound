#!/usr/bin/env python3
"""v0.9.7: unify Ch1 sprite lighting (warm golden-hour), solid contrast, defringe cutout halos,
and softly feather the ground-contact base so props sit in the terrain instead of on top of it."""
import os, sys
import numpy as np, cv2
from PIL import Image
SRC = "/workspace/hexbound-v97/orig_props"
DST = "/workspace/hexbound/public/assets/v2/ch1_props"
# key: (feather band fraction of height, feather width px, contrast, warm)
CFG = {
  "cottage1": (0.30, 16), "cottage2": (0.30, 16), "watermill": (0.26, 16), "market": (0.26, 14),
  "archway": (0.34, 16), "stones": (0.30, 18), "abbey": (0.30, 18), "citadel": (0.24, 18),
  "waterfall": (0.30, 16), "cliff": (0.36, 18), "boulders": (0.45, 12), "pumpkins": (0.45, 10),
  "signpost": (0.40, 6), "lantern": (0.40, 6),
  "tree_gold_solo": (0.22, 10), "tree_red_solo": (0.22, 10), "tree_pine_solo": (0.22, 10), "tree_fairy": (0.24, 10),
}
SKIP = {"bridge", "waterwheel", "tree_crimson", "tree_gold", "tree_pine"}

def defringe(a):
    al = a[..., 3] / 255.0
    rgb = a[..., :3].copy()
    solid = (al > 0.92).astype(np.float32)
    # propagate interior colour outward into semi-transparent edge pixels
    w = cv2.GaussianBlur(solid, (0, 0), 3.0)
    for c in range(3):
        num = cv2.GaussianBlur(rgb[..., c] * solid, (0, 0), 3.0)
        fill = num / np.maximum(w, 1e-4)
        edge = (al > 0.02) & (al < 0.92) & (w > 0.01)
        rgb[..., c][edge] = fill[edge]
    return rgb

def grade(rgb):
    x = rgb / 255.0
    # gentle S-curve contrast for solid painterly depth
    x = np.clip(x, 0, 1)
    x = x + 0.22 * (x - 0.5) * (1 - np.abs(2 * x - 1)) * 2 * 0.5
    x = np.clip((x - 0.5) * 1.08 + 0.5, 0, 1)
    # warm golden-hour: lift reds slightly, ease blues
    x[..., 0] = np.clip(x[..., 0] * 1.04 + 0.01, 0, 1)
    x[..., 1] = np.clip(x[..., 1] * 1.01, 0, 1)
    x[..., 2] = np.clip(x[..., 2] * 0.95, 0, 1)
    # saturation
    g = x.mean(axis=2, keepdims=True)
    x = np.clip(g + (x - g) * 1.08, 0, 1)
    return x * 255.0

def feather(al, band, fw):
    h, w = al.shape
    m = (al > 40).astype(np.uint8)
    dist = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    yb = np.full(w, -1.0)
    for x in range(w):
        ys = np.where(m[:, x] > 0)[0]
        if len(ys): yb[x] = ys.max()
    # fill empty columns with nearest
    valid = yb >= 0
    if valid.any():
        yb[~valid] = np.interp(np.flatnonzero(~valid), np.flatnonzero(valid), yb[valid])
    ybs = cv2.GaussianBlur(yb[None, :].astype(np.float32), (0, 0), 5)[0]
    yy = np.arange(h)[:, None]
    dv = ybs[None, :] - yy
    depth = band * h
    wv = np.clip(1 - dv / depth, 0, 1)
    wv[dv < 0] = 1
    edge = np.clip(dist / fw, 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    return al * (1 - (1 - edge) * wv * 0.92)

for fn in sorted(os.listdir(SRC)):
    if not fn.endswith('.webp'): continue
    key = fn[:-5]
    im = Image.open(os.path.join(SRC, fn)).convert('RGBA')
    a = np.array(im).astype(np.float32)
    rgb = defringe(a)
    rgb = grade(rgb)
    al = a[..., 3]
    if key in CFG:
        band, fw = CFG[key]
        al = feather(al, band, fw)
    out = np.dstack([rgb, al]).clip(0, 255).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(os.path.join(DST, fn), 'WEBP', quality=90, method=6)
    print(key, 'ok', 'feathered' if key in CFG else 'graded only')
