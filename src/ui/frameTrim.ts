import Phaser from "phaser";

/** Compact, weathered board-rim hazards. The stone rim is 15 units thick; all detail stays close to it. */
type P = [number, number];
type Rect = { x: number; y: number; w: number; h: number };
type Ctx = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function makeTrim(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, r: Rect, kind: string, draw: (c: Ctx, W: number, H: number) => void) {
  const pad = 8, R = 3;
  const lw = Math.ceil(r.w + pad * 2), lh = Math.ceil(r.h + pad * 2);
  const key = kind + "_frame_v14_" + lw + "x" + lh;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, lw * R, lh * R)!;
    const c = tex.getContext();
    c.setTransform(R, 0, 0, R, pad * R, pad * R);
    c.lineCap = "round"; c.lineJoin = "round";
    draw(c, r.w, r.h);
    tex.refresh();
  }
  layer.add(scene.add.image(r.x - pad, r.y - pad, key).setOrigin(0).setDisplaySize(lw, lh));
}

/** Edge coordinates: u runs along the edge, v runs inward from the outer stone edge. */
function edges(W: number, H: number): { len: number; at: (u: number, v: number) => P }[] {
  return [
    { len: W, at: (u, v) => [u, v] },
    { len: H, at: (u, v) => [W - v, u] },
    { len: W, at: (u, v) => [W - u, H - v] },
    { len: H, at: (u, v) => [v, H - u] },
  ];
}

function poly(c: Ctx, pts: P[], close = false) {
  c.beginPath();
  pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
  if (close) c.closePath();
}

export function addRaggedWebTrim(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, r: Rect) {
  const def = (scene as Phaser.Scene & { def?: { chapter?: number } }).def;
  if ((def?.chapter ?? 1) !== 3) return;
  makeTrim(scene, layer, r, "web", (c, W, H) => {
    const E = edges(W, H);

    const silk = (pts: P[], alpha = 0.8, width = 0.65, tone = "226,218,196") => {
      if (pts.length < 2) return;
      c.save();
      c.translate(0.35, 0.5);
      poly(c, pts); c.strokeStyle = "rgba(5,3,8," + (alpha * 0.8) + ")"; c.lineWidth = width + 0.9; c.stroke();
      c.restore();
      poly(c, pts); c.strokeStyle = "rgba(" + tone + "," + alpha + ")"; c.lineWidth = width; c.stroke();
    };

    // A loose, slightly crooked strand. Broken strands stop early and curl into a frayed end.
    const strand = (a: P, b: P, rnd: () => number, alpha = 0.8, width = 0.65, pull?: P, broken = false): P[] => {
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const bend = (rnd() - 0.5) * Math.min(3.2, d * 0.16);
      const mid: P = [(a[0] + b[0]) / 2 + nx * bend, (a[1] + b[1]) / 2 + ny * bend];
      if (pull) { mid[0] += (pull[0] - mid[0]) * (0.12 + rnd() * 0.2); mid[1] += (pull[1] - mid[1]) * (0.12 + rnd() * 0.2); }
      const end = broken ? 0.28 + rnd() * 0.4 : 1;
      const pts: P[] = [];
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const t = end * i / n, q = 1 - t;
        const j = i === 0 || i === n ? 0 : (rnd() - 0.5) * 0.45;
        pts.push([q * q * a[0] + 2 * q * t * mid[0] + t * t * b[0] + nx * j, q * q * a[1] + 2 * q * t * mid[1] + t * t * b[1] + ny * j]);
      }
      if (broken) {
        const p = pts[pts.length - 1];
        pts.push([p[0] + nx * 0.9 + 0.3, p[1] + 1.1 + rnd() * 1.4]);
      }
      silk(pts, alpha, width, rnd() < 0.3 ? "194,184,166" : rnd() < 0.5 ? "232,225,204" : "216,211,195");
      return pts;
    };

    const dust = (at: (u: number, v: number) => P, u0: number, u1: number, depth: number, count: number, rnd: () => number) => {
      for (let i = 0; i < count; i++) {
        const t = rnd(), u = u0 + (u1 - u0) * t;
        const v = 1.5 + Math.pow(rnd(), 1.5) * depth;
        const p = at(u, v);
        const s = 0.22 + Math.pow(rnd(), 2) * 0.85;
        c.fillStyle = rnd() < 0.25 ? "rgba(92,72,52,0.75)" : "rgba(190,177,151," + (0.2 + rnd() * 0.48) + ")";
        c.beginPath(); c.ellipse(p[0], p[1], s, s * (0.45 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2); c.fill();
      }
    };

    const clump = (center: P, rnd: () => number, size: number) => {
      const g = c.createRadialGradient(center[0], center[1], 0, center[0], center[1], size * 1.6);
      g.addColorStop(0, "rgba(12,9,12,0.62)"); g.addColorStop(0.55, "rgba(30,25,27,0.3)"); g.addColorStop(1, "rgba(30,25,27,0)");
      c.fillStyle = g; c.fillRect(center[0] - size * 2, center[1] - size * 2, size * 4, size * 4);
      const n = Math.round(9 + size * 3);
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2;
        const p0: P = [center[0] + Math.cos(a) * size * rnd(), center[1] + Math.sin(a) * size * 0.65 * rnd()];
        const p1: P = [center[0] + (rnd() - 0.5) * size * 2.8, center[1] + (rnd() - 0.5) * size * 1.8];
        const p2: P = [center[0] + (rnd() - 0.5) * size * 2.4, center[1] + (rnd() - 0.5) * size * 1.5];
        c.beginPath(); c.moveTo(...p0); c.quadraticCurveTo(...p1, ...p2);
        c.strokeStyle = "rgba(" + (rnd() < 0.4 ? "151,139,122" : "207,197,174") + "," + (0.18 + rnd() * 0.38) + ")";
        c.lineWidth = 0.3 + rnd() * 0.45; c.stroke();
      }
    };

    const hang = (p: P, len: number, rnd: () => number, dir = 1) => {
      const sway = (rnd() - 0.5) * 3.2;
      const pts: P[] = [p, [p[0] + sway * 0.3, p[1] + len * 0.35 * dir], [p[0] + sway, p[1] + len * 0.7 * dir], [p[0] + sway * 0.65 + 0.6, p[1] + len * dir]];
      silk(pts, 0.62, 0.48);
      if (rnd() < 0.65) silk([pts[2], [pts[2][0] - 1.3, pts[2][1] + len * 0.22 * dir]], 0.4, 0.32);
    };

    // Four independently composed, torn corner webs. Coordinates are local to each corner.
    const corners: { sx: number; sy: number; x: number; y: number; seed: number; hub: P; anchors: P[]; rings: number[]; tears: string[] }[] = [
      {
        sx: 1, sy: 1, x: 0, y: 0, seed: 71, hub: [10, 9],
        anchors: [[78, 5], [57, 13], [43, 25], [29, 31], [17, 36], [5, 49]],
        rings: [0.22, 0.4, 0.59, 0.79, 1], tears: ["3-2", "3-3", "2-2", "4-4"],
      },
      {
        sx: -1, sy: 1, x: W, y: 0, seed: 193, hub: [8, 13],
        anchors: [[47, 5], [34, 14], [29, 25], [21, 39], [12, 55], [4, 76]],
        rings: [0.2, 0.36, 0.55, 0.73, 0.9, 1], tears: ["1-1", "1-2", "3-4", "4-4"],
      },
      {
        sx: -1, sy: -1, x: W, y: H, seed: 347, hub: [13, 8],
        anchors: [[65, 4], [48, 12], [35, 27], [22, 30], [12, 43], [4, 55]],
        rings: [0.25, 0.46, 0.68, 0.86, 1], tears: ["2-1", "2-2", "2-3", "0-4", "4-3"],
      },
      {
        sx: 1, sy: -1, x: 0, y: H, seed: 509, hub: [9, 11],
        anchors: [[55, 4], [43, 11], [36, 22], [25, 29], [20, 40], [11, 51], [4, 68]],
        rings: [0.21, 0.39, 0.57, 0.77, 0.94], tears: ["4-1", "4-2", "3-3", "0-3"],
      },
    ];

    corners.forEach((k, ci) => {
      const rnd = rng(k.seed);
      const at = (x: number, y: number): P => [k.x + k.sx * x, k.y + k.sy * y];
      const hub = at(...k.hub);
      const anchors = k.anchors.map((p) => at(...p));
      clump(at(k.hub[0] - 2, k.hub[1] - 2), rnd, [5, 4.3, 5.8, 4.7][ci]);

      const grid: P[][] = k.anchors.map((a, i) => k.rings.map((f, j) => {
        const ff = j === k.rings.length - 1 ? f : f + (rnd() - 0.5) * 0.12;
        // Crooked spokes: intermediate knots drift sideways instead of following straight radii.
        const wobble = j === k.rings.length - 1 ? 0 : Math.sin(i * 1.7 + j * 1.3 + ci) * 1.8;
        return at(
          k.hub[0] + (a[0] - k.hub[0]) * ff + wobble,
          k.hub[1] + (a[1] - k.hub[1]) * ff - wobble * 0.65,
        );
      }));

      // Dirty translucent silk gathered in the innermost pockets.
      for (let i = 0; i < anchors.length - 1; i++) {
        if (rnd() < 0.2) continue;
        poly(c, [hub, grid[i][0], grid[i][1], grid[i + 1][1], grid[i + 1][0]], true);
        c.fillStyle = "rgba(190,178,153," + (0.10 + rnd() * 0.12) + ")"; c.fill();
      }

      anchors.forEach((a, i) => {
        const torn = (ci === 2 && i === 2) || (ci === 0 && i === 3) || (ci === 1 && i === 1);
        if (torn) {
          const pts = [hub, grid[i][0], grid[i][1]];
          silk(pts, 0.88, 0.95);
          const p = grid[i][1];
          silk([p, [p[0] + k.sx * 2.5, p[1] + 2], [p[0] + k.sx * 2, p[1] + 4.5]], 0.7, 0.6);
          silk([grid[i][grid[i].length - 1], grid[i][grid[i].length - 2]], 0.72, 0.75);
        } else {
          silk([hub, ...grid[i]], 0.78 + rnd() * 0.18, 0.8 + rnd() * 0.35);
        }
        if (i === 0 || i === anchors.length - 1) {
          silk([a, at(Math.max(2, k.anchors[i][0] + (i === 0 ? 7 : -1)), Math.max(2, k.anchors[i][1] + (i === 0 ? -2 : 6)))], 0.65, 0.6);
        }
      });

      for (let j = 0; j < k.rings.length; j++) {
        for (let i = 0; i < anchors.length - 1; i++) {
          if (k.tears.includes(i + "-" + j)) {
            if ((i + j) % 2 === 0) strand(grid[i][j], grid[i + 1][j], rnd, 0.72, 0.65, hub, true);
            else strand(grid[i + 1][j], grid[i][j], rnd, 0.62, 0.55, hub, true);
            continue;
          }
          strand(grid[i][j], grid[i + 1][j], rnd, 0.7 + rnd() * 0.25, 0.58 + rnd() * 0.3, hub, false);
        }
      }

      // A few stray threads crossing the torn structure.
      strand(grid[0][1], grid[2][3], rnd, 0.48, 0.45);
      strand(grid[anchors.length - 1][1], grid[anchors.length - 3][2], rnd, 0.5, 0.45);

      // Silk trailing unevenly along the stone cracks.
      for (let axis = 0; axis < 2; axis++) {
        const base = axis === 0 ? k.anchors[0][0] : k.anchors[k.anchors.length - 1][1];
        const reach = base + 8 + rnd() * 22;
        const pts: P[] = [];
        for (let u = base - 12; u < reach; u += 4 + rnd() * 6) {
          const v = 3 + rnd() * 9;
          pts.push(axis === 0 ? at(u, v) : at(v, u));
        }
        silk(pts, 0.55, 0.55);
      }

      if (k.sy === 1) {
        hang(grid[1][2], ci === 0 ? 7 : 5, rnd);
        hang(grid[3][1], ci === 0 ? 4.5 : 7.5, rnd);
      } else {
        hang(grid[2][2], 5.5, rnd);
      }

      dust(at, 2, k.anchors[0][0], 20, 38 + ci * 5, rnd);
      dust((u, v) => at(v, u), 2, k.anchors[k.anchors.length - 1][1], 18, 25 + ci * 3, rnd);
      // Dust caught on the silk itself.
      for (let i = 0; i < 14; i++) {
        const p = grid[Math.floor(rnd() * grid.length)][Math.floor(rnd() * k.rings.length)];
        c.fillStyle = i % 3 === 0 ? "rgba(105,83,61,0.9)" : "rgba(220,207,179,0.75)";
        c.beginPath(); c.arc(p[0] + (rnd() - 0.5) * 2, p[1] + (rnd() - 0.5) * 2, 0.35 + rnd() * 0.65, 0, Math.PI * 2); c.fill();
      }
    });

    // Uneven remnants along the rails: tangled sheets rather than repeated miniature webs.
    const patches: { side: number; u: number; len: number; depth: number; seed: number }[] = [
      { side: 0, u: 0.34, len: 65, depth: 24, seed: 811 },
      { side: 0, u: 0.69, len: 39, depth: 22, seed: 823 },
      { side: 1, u: 0.39, len: 88, depth: 25, seed: 907 },
      { side: 1, u: 0.73, len: 42, depth: 21, seed: 919 },
      { side: 2, u: 0.29, len: 52, depth: 23, seed: 1013 },
      { side: 2, u: 0.61, len: 76, depth: 25, seed: 1021 },
      { side: 3, u: 0.32, len: 46, depth: 22, seed: 1103 },
      { side: 3, u: 0.64, len: 93, depth: 24, seed: 1117 },
    ];
    patches.forEach((p, pi) => {
      const rnd = rng(p.seed), e = E[p.side];
      const start = e.len * p.u - p.len * 0.35;
      const n = Math.max(4, Math.round(p.len / 11));
      const outer: P[] = [], inner: P[] = [], middle: P[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const u = start + p.len * (t + (i > 0 && i < n ? (rnd() - 0.5) * 0.07 : 0));
        const env = Math.sin(Math.PI * t);
        outer.push(e.at(u, 1.5 + rnd() * 4));
        inner.push(e.at(u + (rnd() - 0.5) * 5, 5 + env * (p.depth - 5) * (0.55 + rnd() * 0.45)));
        middle.push(e.at(u + (rnd() - 0.5) * 8, 4 + env * (5 + rnd() * 6)));
      }
      clump(middle[Math.floor(n / 2)], rnd, 2.8 + rnd() * 1.8);
      for (let i = 0; i < n; i++) {
        if (rnd() > 0.12) strand(inner[i], inner[i + 1], rnd, 0.68 + rnd() * 0.25, 0.62 + rnd() * 0.25, undefined, rnd() < 0.12);
        if (rnd() > 0.2) strand(middle[i], middle[i + 1], rnd, 0.55 + rnd() * 0.3, 0.52);
        strand(outer[i], inner[Math.min(n, i + (rnd() < 0.5 ? 0 : 1))], rnd, 0.6 + rnd() * 0.3, 0.52 + rnd() * 0.25, undefined, rnd() < 0.15);
        if (rnd() < 0.55) strand(outer[i + 1], middle[i], rnd, 0.45 + rnd() * 0.25, 0.45);
        if (rnd() < 0.4) {
          poly(c, [outer[i], middle[i], middle[i + 1], outer[i + 1]], true);
          c.fillStyle = "rgba(180,165,143,0.12)"; c.fill();
        }
      }
      if (p.side === 0 || pi === 5) hang(inner[Math.floor(n / 2)], p.side === 0 ? 4 + rnd() * 3 : 3, rnd);
      dust(e.at, start, start + p.len, p.depth, Math.round(p.len * 0.55), rnd);
    });

    // A few hairline threads caught in isolated stone cracks.
    E.forEach((e, si) => {
      const rnd = rng(1400 + si * 37);
      for (let i = 0; i < 3; i++) {
        const u = 30 + rnd() * (e.len - 80), len = 12 + rnd() * 25;
        silk([e.at(u, 3 + rnd() * 3), e.at(u + len * 0.4, 8 + rnd() * 4), e.at(u + len, 4 + rnd() * 5)], 0.35, 0.4);
      }
    });
  });
}

export function addJaggedIceTrim(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, r: Rect) {
  const def = (scene as Phaser.Scene & { def?: { chapter?: number } }).def;
  if ((def?.chapter ?? 1) !== 2) return;
  // stage-v18b: one seamless frosted-ice frame centred on the stone rim. The same translucent strip
  // runs through the corners and over the corner brackets; adjacent sides crossfade at each corner.
  makeTrim(scene, layer, r, "ice_painted_v18d", (c, W, H) => {
    if (!scene.textures.exists("frost_strip")) return;
    const strip = scene.textures.get("frost_strip").getSourceImage() as HTMLImageElement;
    const rnd = rng(20261229);
    const smooth = (a: number, b: number, v: number) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const mk = (w: number, h: number) => {
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      return cv;
    };
    const prepare = (cornerPatch: boolean) => {
      const cv = mk(strip.width, strip.height);
      const tc = cv.getContext("2d")!;
      tc.drawImage(strip, 0, 0);
      const id = tc.getImageData(0, 0, cv.width, cv.height);
      const d = id.data;
      for (let y = 0; y < cv.height; y++) {
        const v = y / cv.height;
        const av = smooth(0, 0.07, v) * (1 - smooth(0.66, 0.75, v));
        for (let x = 0; x < cv.width; x++) {
          const u = (x + 0.5) / cv.width;
          const au = cornerPatch
            ? Math.sin(Math.PI * u) ** 2
            : smooth(0, 0.2, u) * (1 - smooth(0.8, 1, u));
          d[(y * cv.width + x) * 4 + 3] *= av * au;
        }
      }
      tc.putImageData(id, 0, 0);
      return cv;
    };
    const faded = prepare(false);
    const patch = prepare(true);

    const tr = c.getTransform();
    const CW = c.canvas.width, CH = c.canvas.height;
    const band = 17;
    // The painted frost occupies roughly the upper 70% of the strip; centre that visible band on the 15-unit rim.
    const base = 7.5 - band * 0.355;
    const pieceLen = band * strip.width / strip.height;

    const sides = [0, 1, 2, 3].map((side) => {
      const cv = mk(CW, CH);
      const e = cv.getContext("2d")!;
      e.setTransform(tr);
      if (side === 1) { e.translate(W, 0); e.rotate(Math.PI / 2); }
      else if (side === 2) { e.translate(W, H); e.rotate(Math.PI); }
      else if (side === 3) { e.translate(0, H); e.rotate(-Math.PI / 2); }
      const len = side % 2 === 0 ? W : H;

      for (let i = 0, u = -pieceLen; u < len + pieceLen; i++) {
        const scaleJ = 0.92 + rnd() * 0.16;
        const pw = pieceLen * scaleJ, ph = band * scaleJ;
        const off = base + (band - ph) * 0.355 + (rnd() - 0.5) * 1.2;
        e.save();
        e.globalAlpha = 0.8;
        e.translate(u, off);
        if ((i + side) % 2 === 1) { e.translate(pw, 0); e.scale(-1, 1); }
        e.drawImage(faded, 0, 0, pw, ph);
        e.restore();
        u += pw * (0.55 + rnd() * 0.12);
      }
      // Extra frost buildup over each corner bracket (46 units long), fading gradually into the edge.
      for (const end of [0, len]) {
        const pw = 112 + rnd() * 16;
        e.save();
        e.globalAlpha = 0.62;
        if (side % 2 === 1) { e.translate(end + pw / 2, base); e.scale(-1, 1); e.drawImage(patch, 0, 0, pw, band); }
        else e.drawImage(patch, end - pw / 2, base, pw, band);
        e.restore();
      }
      return e.getImageData(0, 0, CW, CH).data;
    });

    const out = c.createImageData(CW, CH);
    const o = out.data;
    const S = tr.a;
    for (let py = 0; py < CH; py++) {
      const y = (py + 0.5 - tr.f) / tr.d;
      for (let px = 0; px < CW; px++) {
        const x = (px + 0.5 - tr.e) / S;
        const dist = [y, W - x, H - y, x];
        let a = 0;
        for (let s = 1; s < 4; s++) if (dist[s] < dist[a]) a = s;
        if (dist[a] > 22 || dist[a] < -3) continue;

        // Near a corner, follow the stone frame's chamfer and crossfade the two adjacent sides.
        const leftSide = x < W / 2, topSide = y < H / 2;
        const cx = leftSide ? x : W - x, cy = topSide ? y : H - y;
        const hs = topSide ? 0 : 2, vs = leftSide ? 3 : 1;
        const chamfer = (cx + cy - 16) / Math.SQRT2;
        const depth = Math.min(cx, cy, chamfer);
        if (depth < -2.5) continue;
        const edgeMask = smooth(-2.5, 0.5, depth) * (1 - smooth(15, 18, depth));
        if (edgeMask <= 0) continue;

        const idx = (py * CW + px) * 4;
        const wh = 1 - smooth(-6, 6, cy - cx); // 1 on the horizontal side, 0 on the vertical side
        let ar = 0, ag = 0, ab = 0, aa = 0;
        const add = (side: number, weight: number) => {
          if (weight <= 0.001) return;
          let sx = x, sy = y;
          // Shift the sample inward across the band only where the chamfer cuts the corner.
          const shift = dist[side] - depth;
          if (side === 0) sy -= shift;
          else if (side === 1) sx += shift;
          else if (side === 2) sy += shift;
          else if (side === 3) sx -= shift;
          const ix = Math.round(tr.e + sx * S - 0.5);
          const iy = Math.round(tr.f + sy * tr.d - 0.5);
          if (ix < 0 || iy < 0 || ix >= CW || iy >= CH) return;
          const j = (iy * CW + ix) * 4;
          const src = sides[side];
          const al = src[j + 3] / 255 * weight;
          ar += src[j] * al; ag += src[j + 1] * al; ab += src[j + 2] * al; aa += al;
        };
        add(hs, wh);
        add(vs, 1 - wh);
        if (aa > 0) {
          o[idx] = ar / aa; o[idx + 1] = ag / aa; o[idx + 2] = ab / aa;
          o[idx + 3] = Math.min(255, aa * 255 * edgeMask);
        }
      }
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.putImageData(out, 0, 0);
    c.restore();
  });
}
