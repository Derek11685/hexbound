import json, math, os
import numpy as np
import cv2
from PIL import Image, ImageDraw

W, H = 768, 9216

with open("/workspace/hexbound-art-v96/manifest.json") as f:
    man = json.load(f)

def make_seamless_tile(path, size=512):
    im = Image.open(path).convert("RGB").resize((size, size), Image.LANCZOS)
    a = np.array(im, dtype=np.float32)
    # Half-shifted copy blended with smooth raised-cosine diamond mask => 100% seamless in X & Y!
    b = np.roll(np.roll(a, size // 2, axis=0), size // 2, axis=1)
    y = np.linspace(0, 1, size, endpoint=False)
    x = np.linspace(0, 1, size, endpoint=False)
    # 1 at center, 0 at borders
    wy = 0.5 - 0.5 * np.cos(2 * np.pi * y)
    wx = 0.5 - 0.5 * np.cos(2 * np.pi * x)
    w = (wy[:, None] * wx[None, :])[..., None]
    # Normalize with shifted weights so sum == 1 everywhere
    w2 = np.roll(np.roll(w, size // 2, axis=0), size // 2, axis=1)
    out = (a * w + b * w2) / (w + w2 + 1e-6)
    return np.clip(out, 0, 255).astype(np.float32)

def tile_to(tile, tw, th):
    ty, tx = tile.shape[:2]
    ry = (th + ty - 1) // ty
    rx = (tw + tx - 1) // tx
    return np.tile(tile, (ry, rx, 1))[:th, :tw]

def catmull_rom(ctrl, samples_per_seg=120):
    pts = [ctrl[0]] + list(ctrl) + [ctrl[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = [np.array(p, dtype=np.float64) for p in pts[i-1:i+3]]
        for k in range(samples_per_seg):
            t = k / samples_per_seg
            t2, t3 = t*t, t*t*t
            q = 0.5 * ((2*p1) + (-p0 + p2)*t + (2*p0 - 5*p1 + 4*p2 - p3)*t2 + (-p0 + 3*p1 - 3*p2 + p3)*t3)
            out.append(q)
    out.append(np.array(ctrl[-1], dtype=np.float64))
    return np.array(out)

def smooth_noise(h, w, scales=(256, 512, 1024), seed=42):
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    wsum = 0.0
    for sc in scales:
        gh = max(2, h // sc + 2)
        gw = max(2, w // sc + 2)
        g = rng.random((gh, gw), dtype=np.float32)
        up = cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
        acc += up * sc
        wsum += sc
    acc /= wsum
    return np.clip((acc - acc.min()) / (acc.max() - acc.min() + 1e-6), 0, 1)

print("1) Building seamless terrain base...")
meadow_t = make_seamless_tile(man["tex"]["meadow"], 512)
highland_t = make_seamless_tile(man["tex"]["highland"], 512)
cobble_t = make_seamless_tile(man["tex"]["cobble"], 384)
water_t = make_seamless_tile(man["tex"]["water"], 512)

meadow_full = tile_to(meadow_t, W, H)
# Rotate/offset a second meadow layer slightly & blend via smooth noise to eliminate ANY visual periodicity!
meadow_alt = np.roll(np.roll(meadow_full, 211, axis=0), 173, axis=1)
n_var = smooth_noise(H, W, (280, 620), seed=101)[..., None]
meadow_rich = meadow_full * (1 - 0.55 * n_var) + meadow_alt * (0.55 * n_var)

high_full = tile_to(highland_t, W, H)
high_alt = np.roll(np.roll(high_full, 197, axis=0), 229, axis=1)
high_rich = high_full * (1 - 0.5 * n_var) + high_alt * (0.5 * n_var)

# Elevation blend: lush autumn meadow in lower 55%, transitioning organically into mossy dark highland cliffs in upper 45%
yn = np.linspace(0, 1, H, dtype=np.float32)[:, None]
n_elev = smooth_noise(H, W, (220, 480, 960), seed=77)
high_mask = np.clip((0.52 - yn + (n_elev - 0.5) * 0.16) / 0.22, 0.0, 1.0)[..., None]
# Extra dark dramatic slate tone right around Thornwood Keep top (yn < 0.14)
keep_mask = np.clip((0.15 - yn + (n_elev - 0.5) * 0.04) / 0.08, 0.0, 1.0)[..., None]

canvas = meadow_rich * (1 - high_mask) + high_rich * high_mask
# Subtle atmospheric hillside lighting & warm sunlit clearings
n_light = smooth_noise(H, W, (300, 700), seed=303)
light_mul = 0.86 + 0.24 * n_light[..., None]
# Gentle side vignette to frame the vertical world
xn = np.linspace(-1, 1, W, dtype=np.float32)[None, :]
side_vig = (1.0 - 0.14 * (xn ** 4))[..., None]
canvas = canvas * light_mul * side_vig
# Darken & cool the top Boss Citadel terrace slightly for epic mood
canvas = canvas * (1 - 0.24 * keep_mask) + np.array([28, 22, 36], dtype=np.float32) * (0.24 * keep_mask)

# v0.9.7: crisp painterly micro-detail without noisy speckle
lum = canvas.mean(axis=2)
blur = cv2.GaussianBlur(lum, (0, 0), 1.6)
canvas = canvas + (lum - blur)[..., None] * 0.9
# rolling hillside light: broad soft bands following gentle slopes
hill = smooth_noise(H, W, (140, 260), seed=808)
hill_b = cv2.GaussianBlur(hill, (0, 0), 18)
gy, gx = np.gradient(hill_b)
slope = np.clip((-gx * 0.9 - gy * 0.6) * 900.0, -1, 1)
canvas = canvas * (1.0 + 0.11 * slope[..., None])
# gentle warm lift so the meadow reads rich and solid rather than murky
canvas = canvas * np.array([1.05, 1.04, 0.98], dtype=np.float32)
canvas = np.clip(canvas, 0, 255).astype(np.float32)

print("2) Painting winding river & upper waterfall stream...")
# Main River spline (normalized)
RIVER_CTRL = [
    (1.08, 0.708),
    (0.84, 0.730),
    (0.64, 0.752),
    (0.48, 0.775),  # Bridge crossing!
    (0.30, 0.795),
    (0.14, 0.816),
    (-0.08, 0.842),
]
river_pts_n = catmull_rom(RIVER_CTRL, 80)
river_pts = np.stack([river_pts_n[:,0] * W, river_pts_n[:,1] * H], axis=1)

# Upper stream from waterfall splash pool at (0.80, 0.318) flowing out right-downward
STREAM_CTRL = [
    (0.622, 0.3625),
    (0.70, 0.3690),
    (0.80, 0.3775),
    (0.92, 0.3870),
    (1.08, 0.3960),
]
stream_pts_n = catmull_rom(STREAM_CTRL, 40)
stream_pts = np.stack([stream_pts_n[:,0] * W, stream_pts_n[:,1] * H], axis=1)

water_full = tile_to(water_t, W, H)

def paint_waterway(canvas, pts_px, half_width, seed=9):
    # Compute distance to waterway polyline in local y-band for speed
    y0 = max(0, int(pts_px[:,1].min() - half_width - 80))
    y1 = min(H, int(pts_px[:,1].max() + half_width + 80))
    bh = y1 - y0
    mask = np.ones((bh, W), dtype=np.uint8)
    poly = np.round(pts_px - np.array([0, y0])).astype(np.int32).reshape(-1, 1, 2)
    cv2.polylines(mask, [poly], False, 0, thickness=2)
    dist = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    # Add subtle organic shoreline wobble
    wob = (smooth_noise(bh, W, (48, 128), seed=seed) - 0.5) * 14.0
    d = dist + wob

    sub = canvas[y0:y1]
    wsub = water_full[y0:y1]
    # Soft dark mossy riverbank shadow (hw .. hw+26)
    bank_sh = np.clip(1.0 - np.abs(d - (half_width + 8)) / 22.0, 0, 1)[..., None]
    sub[:] = sub * (1 - 0.32 * bank_sh)
    # Warm pebble/sand shore rim (hw-2 .. hw+10)
    shore = np.clip(1.0 - np.abs(d - (half_width + 2)) / 9.0, 0, 1)[..., None]
    shore_col = np.array([128, 112, 82], dtype=np.float32)
    sub[:] = sub * (1 - 0.55 * shore) + shore_col * (0.55 * shore)
    # Water interior
    in_w = np.clip((half_width - d) / 6.0, 0, 1)[..., None]
    # Darker deep center + bright cyan shoreline foam
    depth_f = np.clip(d / max(1.0, half_width), 0, 1)[..., None]
    deep_water = wsub * (0.76 + 0.32 * depth_f)
    foam = np.clip(1.0 - np.abs(d - (half_width - 5)) / 5.5, 0, 1)[..., None]
    foam_col = np.array([195, 242, 248], dtype=np.float32)
    water_final = deep_water * (1 - 0.38 * foam) + foam_col * (0.38 * foam)
    sub[:] = sub * (1 - in_w) + water_final * in_w

paint_waterway(canvas, river_pts, 56.0, seed=11)
paint_waterway(canvas, stream_pts, 28.0, seed=19)

# ---- v0.9.7 painted ground foundations & clearings (baked before the road, so the road always stays clean) ----
print("2b) Painting landmark foundations...")
canvas = np.ascontiguousarray(canvas.astype(np.float32))
PROPS97 = json.load(open("/workspace/hexbound-art-v97/props97.json"))
frng = np.random.default_rng(1977)
cobble_full = tile_to(cobble_t, W, H)

def soft_ellipse(cx, cy, rx, ry, feather, wobble=0.08, seed=1):
    x0, x1 = max(0, int(cx - rx * 1.4)), min(W, int(cx + rx * 1.4) + 1)
    y0, y1 = max(0, int(cy - ry * 1.6)), min(H, int(cy + ry * 1.6) + 1)
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    ang = np.arctan2((yy - cy) / ry, (xx - cx) / rx)
    rr = np.random.default_rng(seed)
    ph = rr.random(3) * 6.28
    wob = 1 + wobble * (np.sin(3 * ang + ph[0]) + 0.6 * np.sin(5 * ang + ph[1]) + 0.4 * np.sin(8 * ang + ph[2]))
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2) / wob
    m = np.clip((1.0 - d) * min(rx, ry) / feather, 0, 1)
    m = m * m * (3 - 2 * m)
    return (x0, y0, x1, y1), m

def blend_region(box, m, color, alpha):
    x0, y0, x1, y1 = box
    sub = canvas[y0:y1, x0:x1]
    a = (m * alpha)[..., None]
    col = np.asarray(color, dtype=np.float32)
    sub[:] = sub * (1 - a) + col * a

def texture_region(box, m, tex, alpha, tint=(1, 1, 1)):
    x0, y0, x1, y1 = box
    sub = canvas[y0:y1, x0:x1]
    t = tex[y0:y1, x0:x1] * np.asarray(tint, dtype=np.float32)
    a = (m * alpha)[..., None]
    sub[:] = sub * (1 - a) + t * a

def rim(box, m, color, alpha):
    edge = np.clip(1 - np.abs(m - 0.5) / 0.5, 0, 1) ** 1.5
    blend_region(box, edge, color, alpha)

def grain_mul(box, m, strength, seed):
    x0, y0, x1, y1 = box
    g = smooth_noise(y1 - y0, x1 - x0, (10, 22), seed=seed)
    canvas[y0:y1, x0:x1] *= (1 + (g - 0.5) * strength * m)[..., None]

def tufts(cx, cy, rx, ry, n, seed, flowers=True):
    rr = np.random.default_rng(seed)
    for k in range(n):
        a = rr.random() * 6.283
        r = 0.78 + rr.random() * 0.32
        x = int(cx + np.cos(a) * rx * r); y = int(cy + np.sin(a) * ry * r + rr.random() * 6)
        if not (2 < x < W - 3 and 2 < y < H - 8):
            continue
        t = rr.random()
        if t < 0.55 or not flowers:
            base = (92, 104, 40) if t < 0.3 else (150, 104, 40)
            for b in range(4):
                dx = int(rr.integers(-4, 5))
                cv2.line(canvas, (x + b - 1, y + 3), (x + b - 1 + dx // 2, y - int(rr.integers(4, 9))), base, 1, cv2.LINE_AA)
        elif t < 0.8:
            col = [(196, 112, 34), (214, 156, 50), (150, 48, 32)][int(rr.integers(0, 3))]
            cv2.ellipse(canvas, (x, y), (3, 2), float(rr.integers(0, 180)), 0, 360, col, -1, cv2.LINE_AA)
        else:
            col = [(238, 226, 180), (216, 176, 232), (250, 214, 96)][int(rr.integers(0, 3))]
            cv2.circle(canvas, (x, y), 2, col, -1, cv2.LINE_AA)

def pebbles(cx, cy, rx, ry, n, seed, col=(120, 116, 104)):
    rr = np.random.default_rng(seed)
    for k in range(n):
        a = rr.random() * 6.283; r = rr.random() ** 0.5
        x = int(cx + np.cos(a) * rx * r); y = int(cy + np.sin(a) * ry * r)
        if not (3 < x < W - 4 and 3 < y < H - 4): continue
        s = int(rr.integers(3, 7))
        cv2.ellipse(canvas, (x + 1, y + 2), (s, int(s * 0.7)), 0, 0, 360, (40, 38, 34), -1, cv2.LINE_AA)
        cv2.ellipse(canvas, (x, y), (s, int(s * 0.7)), 0, 0, 360, col, -1, cv2.LINE_AA)
        cv2.ellipse(canvas, (x - 1, y - 1), (max(1, s // 2), max(1, s // 3)), 0, 0, 360, tuple(min(255, c + 40) for c in col), -1, cv2.LINE_AA)

def flagstones(cx, cy, rx, ry, m_box, m, seed, col=(150, 138, 112), gap=(70, 66, 56), size=22):
    x0, y0, x1, y1 = m_box
    rr = np.random.default_rng(seed)
    layer = canvas[y0:y1, x0:x1].copy()
    step = size
    row = 0
    for gy in range(y0 - step, y1 + step, int(step * 0.8)):
        off = (row % 2) * step // 2
        row += 1
        for gx in range(x0 - step, x1 + step, step):
            jx = gx + off + int(rr.integers(-3, 4)); jy = gy + int(rr.integers(-3, 4))
            w = int(step * (0.36 + rr.random() * 0.08)); h = int(step * (0.27 + rr.random() * 0.06))
            shade = 0.82 + rr.random() * 0.32
            c = tuple(float(min(255, v * shade)) for v in col)
            cv2.ellipse(layer, (jx - x0 + 1, jy - y0 + 2), (w, h), float(rr.integers(-12, 12)), 0, 360, gap, -1, cv2.LINE_AA)
            cv2.ellipse(layer, (jx - x0, jy - y0), (w, h), float(rr.integers(-12, 12)), 0, 360, c, -1, cv2.LINE_AA)
    a = (m * 0.9)[..., None]
    canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1 - a) + layer * a

def dirt_path(p_from, p_to, width, seed):
    # worn dirt footpath spur; fades out where it meets the road verge
    n = 40
    pts = []
    for i in range(n + 1):
        t = i / n
        x = p_from[0] + (p_to[0] - p_from[0]) * t
        y = p_from[1] + (p_to[1] - p_from[1]) * t + np.sin(t * 3.14) * 8
        pts.append((x, y))
    mask = np.zeros((H, W), dtype=np.float32)
    cv2.polylines(mask, [np.round(np.array(pts)).astype(np.int32)], False, 1.0, thickness=int(width), lineType=cv2.LINE_AA)
    mask = cv2.GaussianBlur(mask, (0, 0), width * 0.35)
    fade = np.clip((ROAD_D - 50.0) / 14.0, 0, 1)
    mask *= fade
    g = smooth_noise(H, W, (8, 16), seed=seed)
    a = (np.clip(mask, 0, 1) * 0.78)[..., None]
    col = np.array([132, 100, 62], dtype=np.float32) * (0.85 + 0.3 * g[..., None])
    canvas[:] = canvas * (1 - a) + col * a

# road centerline distance field (for footpath clipping)
_dense_px = np.array(json.load(open("/workspace/hexbound/src/data/ch1_spline.json"))["roadPoints"]) * np.array([W, H])
_seed = np.ones((H, W), dtype=np.uint8)
cv2.polylines(_seed, [np.round(_dense_px).astype(np.int32).reshape(-1, 1, 2)], False, 0, thickness=1)
ROAD_D = cv2.distanceTransform(_seed, cv2.DIST_L2, 5)

def dirt_yard(cx, cy, rx, ry, seed, col=(126, 96, 58), alpha=0.72):
    box, m = soft_ellipse(cx, cy, rx, ry, 26, 0.10, seed)
    blend_region(box, m, col, alpha)
    grain_mul(box, m, 0.35, seed + 1)
    rim(box, m, (70, 60, 30), 0.25)
    tufts(cx, cy, rx, ry, 26, seed + 2)

# --- cottages: warm worn dirt yards + garden plots + footpath spurs to the road verge
for (nx, ny, w, seed) in [(0.25, 0.892, 260, 11), (0.23, 0.836, 230, 21), (0.14, 0.484, 220, 31)]:
    cx, cy = nx * W, ny * H
    dirt_yard(cx, cy + 6, w * 0.62, w * 0.30, seed)
# garden plots beside cottages
for (gx, gy, seed) in [(0.25 * W + 150, 0.892 * H + 30, 41), (0.23 * W - 120, 0.836 * H + 20, 42)]:
    box, m = soft_ellipse(gx, gy, 62, 34, 14, 0.06, seed)
    blend_region(box, m, (92, 66, 40), 0.8)
    x0, y0, x1, y1 = box
    for k in range(-2, 3):
        cv2.line(canvas, (int(gx - 48), int(gy + k * 11)), (int(gx + 48), int(gy + k * 11 - 4)), (64, 44, 26), 3, cv2.LINE_AA)
        cv2.line(canvas, (int(gx - 48), int(gy + k * 11 - 3)), (int(gx + 48), int(gy + k * 11 - 7)), (120, 130, 52), 2, cv2.LINE_AA)
# footpath spurs from cottage doors toward the road (clipped at the verge)
dirt_path((0.25 * W + 40, 0.892 * H + 10), (0.60 * W, 0.905 * H), 26, 51)
dirt_path((0.23 * W + 40, 0.836 * H + 12), (0.70 * W, 0.845 * H), 24, 52)
dirt_path((0.115 * W + 30, 0.960 * H + 6), (0.34 * W, 0.962 * H), 26, 53)
# archway: worn dirt apron
dirt_yard(0.115 * W, 0.960 * H + 4, 120, 50, 61, (120, 94, 58), 0.62)
# pumpkin patch: tilled garden soil
box, m = soft_ellipse(0.49 * W, 0.884 * H + 4, 110, 56, 22, 0.08, 71)
blend_region(box, m, (104, 74, 44), 0.78)
grain_mul(box, m, 0.4, 72)
x0, y0, x1, y1 = box
for k in range(-2, 3):
    cv2.line(canvas, (int(0.49 * W - 90), int(0.884 * H + 4 + k * 18)), (int(0.49 * W + 90), int(0.884 * H + k * 18)), (76, 52, 30), 3, cv2.LINE_AA)
tufts(0.49 * W, 0.884 * H, 110, 56, 18, 73)

# --- watermill & bridge: stone embankment + mossy wet banks
cx, cy = 0.178 * W, 0.7677 * H
box, m = soft_ellipse(cx + 10, cy + 4, 170, 80, 30, 0.08, 81)
blend_region(box, m, (86, 92, 62), 0.55)
texture_region(box, m, cobble_full, 0.35, (0.8, 0.82, 0.72))
rim(box, m, (44, 56, 36), 0.35)
pebbles(cx + 10, cy + 10, 160, 70, 22, 82, (112, 116, 100))
tufts(cx, cy, 170, 80, 20, 83, flowers=False)
# bridge abutments: stone pads at both ends of the bridge (under the bridge sprite / beside the deck)
bx, by = 0.47971 * W, 0.77494 * H
for (ox, oy, seed) in [(-78, -70, 91), (80, 72, 92)]:
    box, m = soft_ellipse(bx + ox, by + oy, 62, 46, 18, 0.08, seed)
    texture_region(box, m, cobble_full, 0.7, (0.86, 0.86, 0.80))
    rim(box, m, (40, 46, 36), 0.4)

# --- standing stones: mossy grassy knoll + weathered flagstones
cx, cy = 0.59 * W, 0.642 * H
box, m = soft_ellipse(cx, cy - 10, 215, 150, 60, 0.07, 101)
blend_region(box, m, (96, 118, 52), 0.45)
canvas[box[1]:box[3], box[0]:box[2]] *= (1 + 0.10 * m)[..., None]
box2, m2 = soft_ellipse(cx, cy - 20, 120, 80, 26, 0.08, 102)
flagstones(cx, cy - 20, 120, 80, box2, m2, 103, (142, 138, 118), (62, 70, 46), 26)
tufts(cx, cy - 10, 215, 150, 40, 104)

# --- lantern market: warm cobblestone / flagstone plaza
cx, cy = 0.43 * W, 0.482 * H
box, m = soft_ellipse(cx, cy, 250, 250, 40, 0.06, 111)
texture_region(box, m, cobble_full, 0.62, (1.02, 0.94, 0.80))
blend_region(box, m, (150, 116, 72), 0.18)
rim(box, m, (70, 56, 34), 0.3)
tufts(cx, cy, 250, 250, 30, 112)

# --- waterfall: rocky shelf + foaming plunge pool basin (stream continues from it)
wx, wy = 0.612 * W, 0.3581 * H
box, m = soft_ellipse(wx, wy - 60, 150, 170, 40, 0.10, 121)
blend_region(box, m, (78, 76, 70), 0.6)
texture_region(box, m, tile_to(highland_t, W, H), 0.45, (0.95, 0.95, 0.95))
rim(box, m, (34, 36, 34), 0.4)
pebbles(wx, wy - 20, 140, 140, 26, 122, (108, 106, 98))
# plunge pool basin at the foot of the falls, feeding the stream
px, py = 0.622 * W, 0.3625 * H
box, m = soft_ellipse(px, py + 4, 62, 40, 12, 0.10, 123)
blend_region(box, m, (120, 150, 140), 0.35)
tufts(wx, wy, 160, 150, 22, 124, flowers=False)

# --- abbey ruins: cracked overgrown stone terrace
cx, cy = 0.565 * W, 0.198 * H
box, m = soft_ellipse(cx, cy + 10, 215, 120, 36, 0.05, 131)
flagstones(cx, cy + 10, 215, 120, box, m, 132, (112, 110, 108), (44, 48, 42), 30)
blend_region(box, m, (70, 80, 60), 0.18)
rim(box, m, (30, 34, 30), 0.35)
# cracks + moss
rr = np.random.default_rng(133)
for k in range(9):
    x = int(cx + rr.integers(-170, 170)); y = int(cy + 10 + rr.integers(-80, 80))
    pts = [(x, y)]
    for j in range(4):
        pts.append((pts[-1][0] + int(rr.integers(-14, 15)), pts[-1][1] + int(rr.integers(4, 14))))
    cv2.polylines(canvas, [np.array(pts, np.int32)], False, (36, 38, 34), 2, cv2.LINE_AA)
tufts(cx, cy + 10, 215, 120, 34, 134, flowers=False)

# --- thornwood keep: dark highland bastion plateau & stone forecourt
cx, cy = 0.50 * W, 0.062 * H
box, m = soft_ellipse(cx, cy + 20, 330, 230, 70, 0.06, 141)
blend_region(box, m, (58, 54, 62), 0.45)
texture_region(box, m, tile_to(highland_t, W, H), 0.35, (0.9, 0.88, 0.95))
canvas[box[1]:box[3], box[0]:box[2]] *= (1 - 0.08 * m)[..., None]
box2, m2 = soft_ellipse(cx, cy + 150, 120, 70, 24, 0.05, 142)
flagstones(cx, cy + 150, 120, 70, box2, m2, 143, (104, 98, 104), (40, 36, 44), 28)
rim(box, m, (20, 18, 26), 0.35)

# --- cliffs & boulders: rocky scree skirts
for (nx, ny, w, seed) in [(0.14, 0.314, 235, 151), (0.875, 0.306, 170, 152), (0.10, 0.068, 245, 153), (0.90, 0.068, 245, 154),
                         (0.77, 0.744, 125, 155), (0.11, 0.822, 110, 156), (0.45, 0.692, 118, 157), (0.44, 0.368, 120, 158), (0.46, 0.190, 112, 159)]:
    cx, cy = nx * W, ny * H
    box, m = soft_ellipse(cx, cy + 6, w * 0.62, w * 0.30, 26, 0.12, seed)
    blend_region(box, m, (84, 80, 66), 0.45)
    pebbles(cx, cy + 10, w * 0.6, w * 0.26, 14, seed + 1, (104, 100, 90))
    tufts(cx, cy, w * 0.62, w * 0.3, 12, seed + 2, flowers=False)

# --- tree bases: small rooted ground patches (leaf litter + tufts) so trees sit in the earth
for i, p in enumerate(PROPS97):
    if not p["key"].startswith("tree"):
        continue
    cx, cy = p["nx"] * W, p["ny"] * H
    w = p["w"]
    box, m = soft_ellipse(cx, cy + 2, w * 0.30, w * 0.12, 12, 0.14, 300 + i)
    blend_region(box, m, (74, 58, 34), 0.42)
    tufts(cx, cy, w * 0.30, w * 0.12, 7, 600 + i)
canvas = np.clip(canvas, 0, 255)


print("3) Computing dramatic sweeping road spline & painting cobblestone ribbon...")
ROAD_CTRL = [
    # Zone 1: Village Entrance -> Bold Right Sweep past Cottages & Pumpkins
    (0.34, 0.962),
    (0.54, 0.946),
    (0.76, 0.916),
    (0.83, 0.874),
    (0.76, 0.832),
    # Zone 2: Diagonal River Crossing over Bridge -> Watermill Left Bank
    (0.59, 0.798),
    (0.48, 0.775),   # Exact river crossing
    (0.35, 0.748),
    (0.21, 0.715),
    # Zone 3: Grand Wide Arc Around Mystic Standing Stones (stones inside at 0.48, 0.635)
    (0.16, 0.668),
    (0.21, 0.616),
    (0.38, 0.576),
    # Zone 4: Bold Right Sweep Through Warm Lantern Market
    (0.64, 0.542),
    (0.83, 0.500),
    (0.80, 0.454),
    (0.58, 0.422),
    # Zone 5: Dramatic Cliffside Switchback Past Autumn Waterfall
    (0.30, 0.395),
    (0.16, 0.364),   # Sharp scenic left hairpin!
    (0.36, 0.336),
    (0.62, 0.312),   # Passes below/left of Waterfall Cliff at (0.80, 0.295)
    (0.75, 0.272),
    # Zone 6: Atmospheric Sweep Past Vine-Draped Abbey Ruins (abbey at 0.70, 0.205)
    (0.52, 0.236),
    (0.25, 0.204),
    (0.24, 0.164),
    # Zone 7: Proud Straight Grand Causeway into Thornwood Keep Boss Citadel
    (0.44, 0.134),
    (0.50, 0.110),
    (0.50, 0.084),   # Level 40 Boss!
]

dense = catmull_rom(ROAD_CTRL, 140)
dense_px = np.stack([dense[:,0] * W, dense[:,1] * H], axis=1)
diffs = np.diff(dense_px, axis=0)
seg_lens = np.hypot(diffs[:,0], diffs[:,1])
cum = np.concatenate([[0.0], np.cumsum(seg_lens)])
total_len = float(cum[-1])

def sample_at_s(s_vals):
    s_vals = np.clip(s_vals, 0.0, total_len)
    idx = np.searchsorted(cum, s_vals, side="right") - 1
    idx = np.clip(idx, 0, len(cum) - 2)
    t = (s_vals - cum[idx]) / np.maximum(1e-6, cum[idx+1] - cum[idx])
    pts = dense_px[idx] * (1 - t[:, None]) + dense_px[idx+1] * t[:, None]
    return pts

# Sample road at 1.5px arc-length intervals for ultra-smooth ribbon rasterization
n_rib = int(total_len / 1.5)
s_rib = np.linspace(0, total_len, n_rib)
p_rib = sample_at_s(s_rib)
tang = np.gradient(p_rib, axis=0)
tlen = np.hypot(tang[:,0], tang[:,1])[:, None] + 1e-6
tang /= tlen
norm = np.stack([-tang[:,1], tang[:,0]], axis=1)

# Build exact (dist, s) fields using Voronoi/nearest-segment rasterization in fast chunks
# Even faster & exact: draw road distance via OpenCV distanceTransform + nearest-point index map!
road_seed = np.ones((H, W), dtype=np.uint8)
poly_road = np.round(p_rib).astype(np.int32).reshape(-1, 1, 2)
cv2.polylines(road_seed, [poly_road], False, 0, thickness=1)
road_dist = cv2.distanceTransform(road_seed, cv2.DIST_L2, 5)

# Paint cobblestone road directly via arc-length UV mapping along the spline!
# For pixels within 68px of centerline, find nearest spline sample via KDTree for exact (u=s, v=signed_dist)!
from scipy.spatial import cKDTree
tree = cKDTree(p_rib)
ys, xs = np.where(road_dist <= 68.0)
coords = np.stack([xs, ys], axis=1).astype(np.float64)
dists, idxs = tree.query(coords, workers=-1)
nearest_p = p_rib[idxs]
nearest_n = norm[idxs]
rel = coords - nearest_p
signed_v = rel[:,0] * nearest_n[:,0] + rel[:,1] * nearest_n[:,1]
u_s = s_rib[idxs]

# Cobblestone texture UV lookup (flows smoothly along the road curve!)
ch_sz, cw_sz = cobble_t.shape[:2]
# Scale cobblestones nicely (~2.2 stones across road width)
uv_u = (np.floor(u_s * 1.45).astype(np.int64)) % ch_sz
uv_v = (np.floor((signed_v + 64.0) * 1.45).astype(np.int64)) % cw_sz
cob_rgb = cobble_t[uv_u, uv_v]

# Road profile (half-width = 41px in 768px space)
HW = 41.0
ad = np.abs(signed_v)

# Subtle organic edge variation
edge_wob = 2.2 * np.sin(u_s * 0.045) + 1.4 * np.cos(u_s * 0.11)
ad_w = ad + edge_wob

# v0.9.7 solid road: grass/dirt verge transition, crisp raised stone curbing, mortar-lined cobbles, worn centre
# 0) outer grass-to-dirt verge (HW+4 .. HW+26): warm worn earth fading into grass
verge_outer = np.clip((HW + 26.0 - ad_w) / 20.0, 0, 1)
verge_outer = verge_outer * verge_outer * (3 - 2 * verge_outer) * 0.55
verge_col = np.array([104, 82, 48], dtype=np.float32)
# 1) contact shadow band hugging the curb (HW+2 .. HW+9), stronger on the lower-right (shadow) side
sh_band = np.clip(1.0 - np.abs(ad_w - (HW + 4.5)) / 6.0, 0, 1)
sh_side = np.where(signed_v > 0, 1.0, 0.55)
shadow_a = sh_band * sh_side * 0.55

# 2) crisp raised stone curb (HW-6 .. HW+2), individual curb stones separated by joints along arc length
curb_a = np.clip(1.0 - np.abs(ad_w - (HW - 2.0)) / 4.2, 0, 1)
curb_a = np.clip(curb_a * 1.6, 0, 1)
joint = (np.mod(u_s, 17.0) < 1.8).astype(np.float32)
curb_lum = 1.16 - 0.45 * joint
curb_side = np.where(signed_v < 0, 1.10, 0.86)  # sunlit upper-left curb, shaded lower-right curb
curb_col = np.array([176, 160, 128], dtype=np.float32) * (curb_lum * curb_side)[:, None]
# inner curb shadow line just inside the curb (depth)
inner_sh = np.clip(1.0 - np.abs(ad_w - (HW - 7.5)) / 2.2, 0, 1) * 0.35

# 3) cobblestone interior with stone-to-stone shading & dark mortar lines
in_road = np.clip((HW - 5.0 - ad_w) / 2.5, 0, 1)
cob_l = cob_rgb.mean(axis=1)
cob_lb = cv2.GaussianBlur(cob_l.astype(np.float32).reshape(-1, 1), (0, 0), 0.1).ravel()
lo = np.percentile(cob_l, 22)
mortar = np.clip((lo + 14 - cob_l) / 18.0, 0, 1)
stones = cob_rgb * 1.06 + np.array([8, 5, 0], dtype=np.float32)
stones = stones * (1 - 0.55 * mortar[:, None]) + np.array([58, 48, 36], dtype=np.float32) * (0.55 * mortar[:, None])
# worn centre: slightly lighter, smoother path down the middle
worn = np.clip(1 - ad / 20.0, 0, 1) ** 1.5
stones = stones * (1 - 0.10 * worn[:, None]) + (stones * 0.7 + np.array([190, 170, 130], dtype=np.float32) * 0.3) * (0.10 * worn[:, None]) * 1.0
crown = 1.05 - 0.16 * np.clip(ad / HW, 0, 1) ** 2
road_rgb = stones * crown[:, None]

base_px = canvas[ys, xs]
col = base_px * (1 - verge_outer[:, None]) + verge_col * verge_outer[:, None]
col = col * (1 - shadow_a[:, None])
col = col * (1 - in_road[:, None]) + road_rgb * in_road[:, None]
col = col * (1 - inner_sh[:, None])
col = col * (1 - curb_a[:, None]) + curb_col * curb_a[:, None]
canvas[ys, xs] = np.clip(col, 0, 255)

# Save 3 seamless WebGL-safe strips (768x3072 each)
out_v2 = "/workspace/hexbound/public/assets/v2"
full_im = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), "RGB")
for i in range(3):
    strip = full_im.crop((0, i * 3072, W, (i + 1) * 3072))
    sp = os.path.join(out_v2, f"ch1_base_{i}.webp")
    strip.save(sp, "WEBP", quality=86, method=5)
    print(f"Saved {sp}: {os.path.getsize(sp)//1024}KB")

# Export exact roadPoints (240 pts), 40 nodePoints (evenly spaced by arc length!), riverPoints, and bridgePose!
road_240 = sample_at_s(np.linspace(0, total_len, 240))
nodes_40 = sample_at_s(np.linspace(0, total_len, 40))

# Find exact bridge pose where road crosses river center (around ny=0.775)
bi = int(np.argmin(np.hypot(p_rib[:,0]/W - 0.48, p_rib[:,1]/H - 0.775)))
bridge_nx = float(p_rib[bi, 0] / W)
bridge_ny = float(p_rib[bi, 1] / H)
bridge_angle = float(math.degrees(math.atan2(tang[bi, 1], tang[bi, 0])))

spline_data = {
    "width": W,
    "height": H,
    "totalLenPx": round(total_len, 2),
    "roadPoints": [[round(float(x/W), 5), round(float(y/H), 5)] for x, y in road_240],
    "nodePoints": [[round(float(x/W), 5), round(float(y/H), 5)] for x, y in nodes_40],
    "riverPoints": [[round(float(x/W), 5), round(float(y/H), 5)] for x, y in river_pts[::12]],
    "streamPoints": [[round(float(x/W), 5), round(float(y/H), 5)] for x, y in stream_pts[::8]],
    "bridgePose": { "nx": round(bridge_nx, 5), "ny": round(bridge_ny, 5), "angleDeg": round(bridge_angle, 2) },
}
with open("/workspace/hexbound/src/data/ch1_spline.json", "w") as f:
    json.dump(spline_data, f)
print("Saved src/data/ch1_spline.json | totalLen:", round(total_len, 1), "| bridge:", spline_data["bridgePose"])

# Save scaled verification overview (3 columns side-by-side: bottom/mid/top) with 40 nodes marked
prev = full_im.copy()
dr = ImageDraw.Draw(prev)
for idx, (nx, ny) in enumerate(spline_data["nodePoints"]):
    px, py = nx * W, ny * H
    r = 26 if idx == 39 else 18
    dr.ellipse((px-r, py-r, px+r, py+r), fill=(255, 200, 70), outline=(40, 20, 10), width=3)
    dr.text((px-8, py-6), str(idx+1), fill=(20, 10, 5))

# Compose 3 strips side-by-side at 0.35x scale for quick visual check
sc = 0.32
sw, sh = int(W * sc), int(3072 * sc)
ov = Image.new("RGB", (sw * 3 + 16, sh), (16, 16, 20))
for i in range(3):
    st = prev.crop((0, i*3072, W, (i+1)*3072)).resize((sw, sh), Image.LANCZOS)
    ov.paste(st, (i * (sw + 8), 0))
ov.save("/workspace/hexbound-art-v96/base_overview.png")
print("Saved base_overview.png")
