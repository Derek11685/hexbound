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
  // stage-v18: realistic, organically blended frosted-ice & translucent crystal rim (zero tiling, zero cartoon outlines)
  makeTrim(scene, layer, r, "ice_realistic_v18", (c, W, H) => {
    const E = edges(W, H);
    const rnd = rng(20261229);

    // 1. Soft atmospheric frost & rime seepage bleeding organically into the weathered stone rim
    //    Varying opacity & width along each edge so it never reads as a uniform strip.
    E.forEach((edge, ei) => {
      const patches = ei % 2 === 0 ? 9 : 11;
      for (let i = 0; i < patches; i++) {
        const u = ((i + 0.25 + rnd() * 0.5) / patches) * edge.len;
        const v = 3 + rnd() * 9;
        const [px, py] = edge.at(u, v);
        const rx = 14 + rnd() * 28;
        const ry = 7 + rnd() * 11;
        const g = c.createRadialGradient(px, py, 1, px, py, Math.max(rx, ry));
        const a = 0.14 + rnd() * 0.18;
        g.addColorStop(0, `rgba(220,245,255,${a.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(148,208,242,${(a * 0.55).toFixed(3)})`);
        g.addColorStop(1, "rgba(85,155,205,0)");
        c.save();
        c.translate(px, py);
        if (ei % 2 === 1) c.rotate(Math.PI / 2);
        c.scale(1, ry / rx);
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, rx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    });

    // 2. Delicate crystalline hoarfrost veins & rim frost clinging to the stone bevels (organic, irregular)
    E.forEach((edge) => {
      let u = 10 + rnd() * 18;
      while (u < edge.len - 18) {
        const segLen = 18 + rnd() * 38;
        const endU = Math.min(edge.len - 10, u + segLen);
        const vBase = 1.5 + rnd() * 3.5;
        const pts: P[] = [];
        const steps = 6;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const uu = u + (endU - u) * t;
          const vv = vBase + Math.sin(t * Math.PI) * (2.5 + rnd() * 4.5) + (rnd() - 0.5) * 2;
          pts.push(edge.at(uu, vv));
        }
        // Soft frosty bevel highlight
        poly(c, pts);
        c.strokeStyle = `rgba(218,244,255,${(0.22 + rnd() * 0.24).toFixed(2)})`;
        c.lineWidth = 1.2 + rnd() * 1.6;
        c.stroke();
        // Fine crystalline glint inside
        poly(c, pts);
        c.strokeStyle = `rgba(248,253,255,${(0.32 + rnd() * 0.28).toFixed(2)})`;
        c.lineWidth = 0.55;
        c.stroke();

        // Fine branching frost fractures creeping inward onto the dark stone
        if (rnd() < 0.55) {
          const bu = u + (endU - u) * (0.25 + rnd() * 0.5);
          const p0 = edge.at(bu, vBase + 2);
          const p1 = edge.at(bu + (rnd() - 0.5) * 10, vBase + 7 + rnd() * 5);
          const p2 = edge.at(bu + (rnd() - 0.5) * 16, vBase + 11 + rnd() * 4);
          poly(c, [p0, p1, p2]);
          c.strokeStyle = "rgba(195,235,255,0.28)";
          c.lineWidth = 0.65;
          c.stroke();
        }
        u = endU + 14 + rnd() * 30;
      }
    });

    // Helper: draw one realistic, translucent glass-like ice crystal / icicle (no dark cartoon outline!)
    const drawCrystal = (base: P, angle: number, len: number, width: number, alphaMul = 1) => {
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const nx = -sa, ny = ca;
      const tip: P = [base[0] + ca * len, base[1] + sa * len];
      const lBase: P = [base[0] + nx * width * 0.52, base[1] + ny * width * 0.52];
      const rBase: P = [base[0] - nx * width * 0.48, base[1] - ny * width * 0.48];
      const lMid: P = [base[0] + ca * len * (0.42 + rnd() * 0.14) + nx * width * 0.30, base[1] + sa * len * (0.42 + rnd() * 0.14) + ny * width * 0.30];
      const rMid: P = [base[0] + ca * len * (0.48 + rnd() * 0.14) - nx * width * 0.24, base[1] + sa * len * (0.48 + rnd() * 0.14) - ny * width * 0.24];
      const pts: P[] = [lBase, lMid, tip, rMid, rBase];

      // Subtle cool contact shadow cast onto the stone underneath
      c.save();
      c.translate(0.7, 1.3);
      poly(c, pts, true);
      c.fillStyle = `rgba(6,18,36,${(0.32 * alphaMul).toFixed(2)})`;
      c.fill();
      c.restore();

      // Translucent refractive ice body gradient (clear ice -> deep glacier cyan -> frosty white base)
      const g = c.createLinearGradient(lBase[0], lBase[1], tip[0], tip[1]);
      g.addColorStop(0, `rgba(225,246,255,${(0.68 * alphaMul).toFixed(2)})`);
      g.addColorStop(0.38, `rgba(155,218,248,${(0.52 * alphaMul).toFixed(2)})`);
      g.addColorStop(0.78, `rgba(96,178,225,${(0.42 * alphaMul).toFixed(2)})`);
      g.addColorStop(1, `rgba(215,244,255,${(0.65 * alphaMul).toFixed(2)})`);
      poly(c, pts, true);
      c.fillStyle = g;
      c.fill();

      // Internal facet plane (gives realistic 3D crystal thickness)
      const ridge: P = [base[0] + ca * len * 0.36 + nx * width * 0.06, base[1] + sa * len * 0.36 + ny * width * 0.06];
      poly(c, [lBase, lMid, tip, ridge], true);
      c.fillStyle = `rgba(240,252,255,${(0.30 * alphaMul).toFixed(2)})`;
      c.fill();

      // Crisp specular highlight along one edge (no heavy dark outline)
      poly(c, [lBase, lMid, tip]);
      c.strokeStyle = `rgba(248,254,255,${(0.62 * alphaMul).toFixed(2)})`;
      c.lineWidth = 0.6;
      c.stroke();

      // Very subtle deep-ice edge on the shaded side so it reads clearly against dark stone
      poly(c, [rBase, rMid, tip]);
      c.strokeStyle = `rgba(42,102,148,${(0.38 * alphaMul).toFixed(2)})`;
      c.lineWidth = 0.45;
      c.stroke();
    };

    // 3. Organic, irregular frost-ice clusters at the 4 corners (heaviest buildup, asymmetrical, natural)
    const corners = [
      { x: 3,     y: 3,     baseA: [0.10, 1.48, 0.72, 0.32, 1.22], sx: 1,  sy: 1  },
      { x: W - 3, y: 3,     baseA: [3.04, 1.66, 2.38, 2.75, 1.92], sx: -1, sy: 1  },
      { x: W - 3, y: H - 3, baseA: [3.24, 4.60, 3.92, 3.55, 4.30], sx: -1, sy: -1 },
      { x: 3,     y: H - 3, baseA: [-0.10, 4.82, 5.52, 5.95, 5.15], sx: 1, sy: -1 },
    ];
    corners.forEach((k) => {
      // Soft frosted corner glow blending into the stone clasp
      const cg = c.createRadialGradient(k.x, k.y, 2, k.x, k.y, 34);
      cg.addColorStop(0, "rgba(218,244,255,0.46)");
      cg.addColorStop(0.5, "rgba(130,200,238,0.22)");
      cg.addColorStop(1, "rgba(80,150,200,0)");
      c.fillStyle = cg;
      c.beginPath(); c.arc(k.x, k.y, 34, 0, Math.PI * 2); c.fill();

      k.baseA.forEach((a, idx2) => {
        const off = idx2 < 2 ? 2 : 5 + rnd() * 5;
        const bx = k.x + k.sx * (idx2 === 1 ? 3 : off * 0.7);
        const by = k.y + k.sy * (idx2 === 0 ? 3 : off * 0.7);
        const len = (idx2 < 2 ? 16 + rnd() * 11 : 9 + rnd() * 8);
        const wd = (idx2 < 2 ? 4.8 + rnd() * 2.2 : 3.2 + rnd() * 1.8);
        drawCrystal([bx, by], a + (rnd() - 0.5) * 0.14, len, wd, 0.92);
      });
    });

    // 4. Sparse, natural hanging icicles along the top rim (varied clusters with wide natural gaps — never tiled)
    const topClusters = [0.17, 0.34, 0.65, 0.83];
    for (const frac of topClusters) {
      const cx = W * frac + (rnd() - 0.5) * 14;
      const count = 2 + Math.floor(rnd() * 3);
      for (let j = 0; j < count; j++) {
        const x = cx + (j - (count - 1) / 2) * (4.5 + rnd() * 3.5);
        const len = (j === 0 ? 9 + rnd() * 7 : 5 + rnd() * 6);
        const wd = 2.6 + rnd() * 2.2;
        drawCrystal([x, 12.5 + rnd() * 2], Math.PI / 2 + (rnd() - 0.5) * 0.12, len, wd, 0.82);
      }
    }

    // 5. Occasional delicate frost shards tucked organically along the side rims
    for (const side of [0, 1]) {
      for (const frac of [0.24, 0.62, 0.81]) {
        const y = H * frac + (rnd() - 0.5) * 18;
        const x = side === 0 ? 4 + rnd() * 3 : W - 4 - rnd() * 3;
        const a = side === 0 ? (0.35 + rnd() * 0.55) : (Math.PI - 0.35 - rnd() * 0.55);
        drawCrystal([x, y], a, 7 + rnd() * 6, 2.6 + rnd() * 1.6, 0.72);
      }
    }

    // 6. Subtle crystalline frost dust & specular pinpoints along the rim
    E.forEach((edge) => {
      for (let i = 0; i < 24; i++) {
        const u = 6 + rnd() * (edge.len - 12);
        const v = 1 + Math.pow(rnd(), 1.4) * 12;
        const [px, py] = edge.at(u, v);
        c.fillStyle = `rgba(240,252,255,${(0.22 + rnd() * 0.45).toFixed(2)})`;
        c.beginPath();
        c.arc(px, py, 0.45 + rnd() * 0.75, 0, Math.PI * 2);
        c.fill();
      }
    });
  });
}
