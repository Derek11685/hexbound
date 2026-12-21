#!/usr/bin/env python3
"""v0.9.7 Chapter 1 road-clearance audit.

Checks the ACTUAL non-transparent pixel footprint of every placed layered-map sprite
(exact map x, y, display width, origin, flipX, rotation) against the mathematical spline
road (src/data/ch1_spline.json) plus the road half width plus a safety margin, and against
every level node disc and trail dot.

Usage: python3 tools/verify-ch1-clearance.py [props.json] [--debug out.png]
If props.json is omitted the prop list is dumped from src/data/layeredCh1.ts via tsx.
"""
import json, math, os, subprocess, sys
import numpy as np
import cv2
from PIL import Image
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SP = json.load(open(os.path.join(ROOT, "src/data/ch1_spline.json")))
W, H = SP["width"], SP["height"]
ROAD_HALF = 41.0          # painted cobblestone half-width incl. stone curb (see build script)
MARGIN = 10.0             # required breathing room beyond the curb, source px
NODE_R = 40.0             # level node medallion radius (source px; ~46 screen px on Pro Max at bgS 0.56)
DOT_R = 7.0               # trail dot radius
ALPHA_T = 24              # pixels with alpha above this count as part of the sprite
ALLOWED_ROAD = {"bridge"}  # intentional road-straddling structure, layered beneath the road deck

args = [a for a in sys.argv[1:] if not a.startswith("--")]
if args:
    props = json.load(open(args[0]))
else:
    tmp = "/tmp/ch1_props_dump.json"
    subprocess.check_call(["npx", "tsx", os.path.join(ROOT, "tools/dump-ch1-props.mjs"), tmp], cwd=ROOT, stdout=subprocess.DEVNULL)
    props = json.load(open(tmp))

road = np.array([[x * W, y * H] for x, y in SP["roadPoints"]])
nodes = np.array([[x * W, y * H] for x, y in SP["nodePoints"]])

# dense road samples (0.5 px) + cumulative arc length
d = np.hypot(*np.diff(road, axis=0).T)
cum = np.concatenate([[0], np.cumsum(d)])
ss = np.arange(0, cum[-1], 0.5)
idx = np.clip(np.searchsorted(cum, ss, side="right") - 1, 0, len(cum) - 2)
t = (ss - cum[idx]) / np.maximum(1e-9, cum[idx + 1] - cum[idx])
dense = road[idx] * (1 - t[:, None]) + road[idx + 1] * t[:, None]
dense_s = ss
rtree = cKDTree(dense)

# trail dots: every 17 screen px of arc length, skipping those under nodes (MapScene logic)
# screen scale: bgS = max(0.51, screenW/768); use the smallest (0.51) => densest dots in source space
BGS = 0.51
dots = []
L = 0.0
while L <= cum[-1] + 0.1:
    i = min(len(dense) - 1, int(round(L / 0.5)))
    p = dense[i]
    skip = False
    for qi, q in enumerate(nodes):
        rr = 44 if qi == len(nodes) - 1 else 29
        if np.hypot(*(q - p)) * BGS < rr:
            skip = True; break
    if not skip:
        dots.append(p)
    L += 17
dots = np.array(dots)
dtree = cKDTree(dots)
ntree = cKDTree(nodes)

def sprite_points(p):
    im = Image.open(os.path.join(ROOT, f"public/assets/v2/ch1_props/{p['key']}.webp")).convert("RGBA")
    a = np.array(im)[..., 3]
    sh, sw = a.shape
    ys, xs = np.where(a > ALPHA_T)
    sc = p["w"] / sw
    oy = p.get("oy", 0.78)
    lx = (xs + 0.5 - 0.5 * sw) * sc
    ly = (ys + 0.5 - oy * sh) * sc
    if p.get("flipX"):
        lx = -lx
    ang = math.radians(p.get("angle", 0) or 0)
    if ang:
        c, s = math.cos(ang), math.sin(ang)
        lx, ly = lx * c - ly * s, lx * s + ly * c
    return np.stack([p["nx"] * W + lx, p["ny"] * H + ly], axis=1), (sw, sh)

rows = []
viol = 0
for k, p in enumerate(props):
    pts, size = sprite_points(p)
    rd, ri = rtree.query(pts)
    dd, _ = dtree.query(pts)
    nd, _ = ntree.query(pts)
    road_clear = float(rd.min() - ROAD_HALF)
    dot_clear = float(dd.min() - DOT_R)
    node_clear = float(nd.min() - NODE_R)
    # foot position (origin) offset from road, and bounding extents
    allowed = p["key"] in ALLOWED_ROAD
    bad = (not allowed) and (road_clear < MARGIN or dot_clear < 4.0 or node_clear < 2.0)
    if bad:
        viol += 1
    rows.append(dict(i=k, key=p["key"], nx=p["nx"], ny=p["ny"], w=p["w"], road=round(road_clear, 1),
                     dot=round(dot_clear, 1), node=round(node_clear, 1), allowed=allowed, bad=bad,
                     xmin=round(float(pts[:, 0].min()), 1), xmax=round(float(pts[:, 0].max()), 1)))

rows_sorted = sorted(rows, key=lambda r: r["road"])
print(f"props checked: {len(rows)} | road half-width {ROAD_HALF} | required margin {MARGIN}px | trail dots {len(dots)} | nodes {len(nodes)}")
print("closest 25 to the road (clearance from road curb edge, source px):")
for r in rows_sorted[:25]:
    tag = "ALLOWED(under road)" if r["allowed"] else ("VIOLATION" if r["bad"] else "ok")
    print(f"  #{r['i']:3d} {r['key']:15s} nx={r['nx']:.4f} ny={r['ny']:.4f} w={r['w']:3d} road={r['road']:7.1f} dot={r['dot']:7.1f} node={r['node']:7.1f} {tag}")
print("VIOLATIONS:", viol)
for r in rows:
    if r["bad"]:
        print("  ", r)
json.dump(rows, open("/tmp/ch1_clearance_rows.json", "w"))
sys.exit(1 if viol else 0)
