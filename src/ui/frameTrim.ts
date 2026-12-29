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
  makeTrim(scene, layer, r, "ice_bright", (c, W, H) => {
    const E = edges(W, H);
    const fill = (pts: P[], color: string | CanvasGradient) => { poly(c, pts, true); c.fillStyle = color; c.fill(); };

    // A chipped, three-dimensional crystal with a bright ridge and a dark separating outline.
    const shard = (base: P, angle: number, len: number, width: number, rnd: () => number) => {
      const dx = Math.cos(angle), dy = Math.sin(angle), nx = -dy, ny = dx;
      const skew = (rnd() - 0.5) * width * 0.7;
      const pt = (l: number, w: number): P => [base[0] + dx * l + nx * w, base[1] + dy * l + ny * w];
      const a = pt(-1, -width * 0.48);
      const b = pt(len * (0.48 + rnd() * 0.2), -width * (0.42 + rnd() * 0.12));
      const tip = pt(len, skew);
      const d = pt(len * (0.62 + rnd() * 0.17), width * (0.38 + rnd() * 0.15));
      const e = pt(-1.5, width * 0.5);
      const ridge0 = pt(0, -width * 0.06);
      const ridge1 = pt(len * 0.65, skew * 0.5 - width * 0.1);
      const outline = [a, b, tip, d, e];
      c.save();
      c.save(); c.translate(0.45, 0.75);
      poly(c, outline, true); c.fillStyle = "rgba(2,10,25,0.85)"; c.strokeStyle = "rgba(2,10,25,0.85)"; c.lineWidth = 1.8; c.fill(); c.stroke();
      c.restore();

      const g = c.createLinearGradient(base[0], base[1], tip[0], tip[1]);
      g.addColorStop(0, "#70c9f2"); g.addColorStop(0.48, "#c4f2ff"); g.addColorStop(1, "#ffffff");
      fill([a, b, tip, ridge1, ridge0], g);
      const g2 = c.createLinearGradient(base[0], base[1], tip[0], tip[1]);
      g2.addColorStop(0, "#217dbb"); g2.addColorStop(0.55, "#39a9e3"); g2.addColorStop(1, "#a5e5ff");
      fill([ridge0, ridge1, tip, d, e], g2);
      fill([b, tip, ridge1], "rgba(255,255,255,0.92)");
      poly(c, outline, true); c.strokeStyle = "rgba(7,39,72,0.95)"; c.lineWidth = 0.75; c.stroke();
      poly(c, [a, b, tip]); c.strokeStyle = "rgba(245,254,255,0.98)"; c.lineWidth = 0.7; c.stroke();
      poly(c, [ridge0, ridge1, tip]); c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 0.55; c.stroke();
      if (len > 10) {
        const f = len * (0.3 + rnd() * 0.2);
        poly(c, [pt(f, -width * 0.35), pt(f + 1.3, 0), pt(f - 0.5, width * 0.3)]);
        c.strokeStyle = "rgba(20,105,164,0.7)"; c.lineWidth = 0.55; c.stroke();
      }
      c.restore();
    };

    E.forEach((e, si) => {
      const rnd = rng(2203 + si * 101);
      const dirAngle = (du: number, dv: number) => {
        const o = e.at(0, 0), p = e.at(du, dv);
        return Math.atan2(p[1] - o[1], p[0] - o[0]);
      };
      let u = 9 + rnd() * 8;
      const patches: [number, number][] = [];
      while (u < e.len - 18) {
        const len = Math.min(e.len - 9 - u, 24 + rnd() * 43);
        patches.push([u, u + len]);
        u += len + 7 + rnd() * 15;
      }

      patches.forEach(([s0, s1], pi) => {
        const top: P[] = [], bottom: P[] = [];
        const depth = 9 + rnd() * 5;
        for (let x = s0; x < s1; x += 3 + rnd() * 4) {
          const t = (x - s0) / Math.max(1, s1 - s0);
          const env = Math.pow(Math.sin(Math.PI * t), 0.45);
          top.push(e.at(x, 1 + rnd() * 2.5 + (1 - env) * 2));
          bottom.push(e.at(x, 4 + env * depth * (0.6 + rnd() * 0.4)));
        }
        top.push(e.at(s1, 5)); bottom.push(e.at(s1, 5.5));
        const crust = [...top, ...bottom.slice().reverse()];
        const o = e.at(s0, 0), p = e.at(s0, 16);
        const g = c.createLinearGradient(o[0], o[1], p[0], p[1]);
        g.addColorStop(0, "rgba(190,239,255,0.94)");
        g.addColorStop(0.4, "rgba(92,190,235,0.88)");
        g.addColorStop(1, "rgba(40,137,204,0.78)");
        fill(crust, g);
        poly(c, crust, true); c.strokeStyle = "rgba(6,35,65,0.9)"; c.lineWidth = 0.85; c.stroke();

        // Broken glass plates within each frozen patch.
        for (let x = s0 + 2; x < s1 - 5; x += 7 + rnd() * 8) {
          const l = Math.min(s1 - x, 6 + rnd() * 9);
          const v = 2.5 + rnd() * 3;
          fill([e.at(x, v), e.at(x + l * 0.65, v - 1), e.at(x + l, v + 4), e.at(x + l * 0.3, Math.min(14, v + 6 + rnd() * 3))],
            rnd() < 0.5 ? "rgba(225,249,255,0.65)" : "rgba(40,145,211,0.48)");
        }

        const pts: P[] = [];
        for (let x = s0 + 2; x <= s1 - 2; x += 5 + rnd() * 4) pts.push(e.at(x, 5 + rnd() * 6));
        if (pts.length > 1) {
          poly(c, pts); c.strokeStyle = "rgba(12,75,126,0.85)"; c.lineWidth = 1.35; c.stroke();
          poly(c, pts); c.strokeStyle = "rgba(239,253,255,0.92)"; c.lineWidth = 0.6; c.stroke();
        }

        // Crystal clusters lean along the rim, with uneven sizes and bare stone between groups.
        const x = s0 + (s1 - s0) * (0.2 + rnd() * 0.35);
        const sign = rnd() < 0.5 ? -1 : 1;
        const n = 3 + Math.floor(rnd() * 3);
        for (let i = 0; i < n; i++) {
          const along = sign * (0.8 + rnd() * 0.65);
          const inward = (i % 3 === 1 ? -0.12 : 0.12) + rnd() * 0.3;
          const len = 9 + rnd() * (i === 1 ? 11 : 7);
          shard(e.at(x + i * 3.8, 5 + rnd() * 4), dirAngle(along, inward), len, 4.5 + rnd() * 3.5, rnd);
        }
        if (s1 - s0 > 40 || pi % 3 === 1) {
          shard(e.at(s1 - 3, 10), dirAngle(-1, -0.28 - rnd() * 0.2), 10 + rnd() * 7, 4.5 + rnd() * 2, rnd);
        }

        for (let i = 0; i < (s1 - s0) / 3; i++) {
          const q = e.at(s0 + rnd() * (s1 - s0), 1.5 + rnd() * 13);
          const s = 0.3 + Math.pow(rnd(), 2) * 0.9;
          c.fillStyle = "rgba(240,253,255," + (0.55 + rnd() * 0.45) + ")";
          c.fillRect(q[0] - s / 2, q[1] - s / 2, s, s);
        }
      });

      // Irregular icicles hang only from the upper rim, stopping short of the gems.
      if (si === 0) {
        let x = 22 + rnd() * 8;
        while (x < W - 20) {
          const w = 3 + rnd() * 3.8;
          const len = 5 + Math.pow(rnd(), 1.4) * 9;
          const y = 10 + rnd() * 2;
          const lean = (rnd() - 0.5) * 2.2;
          const tip: P = [x + lean, Math.min(22, y + len)];
          const pts: P[] = [[x - w / 2, y], [x + w / 2, y - 0.5], [x + w * 0.25, y + len * 0.45], tip, [x - w * 0.3, y + len * 0.4]];
          const g = c.createLinearGradient(x - w / 2, y, x + w / 2, y);
          g.addColorStop(0, "#f5fdff"); g.addColorStop(0.4, "#a5e7ff"); g.addColorStop(1, "#319bd8");
          fill(pts, g);
          poly(c, pts, true); c.strokeStyle = "rgba(6,35,65,0.95)"; c.lineWidth = 0.7; c.stroke();
          fill([[x - w * 0.3, y + 0.5], [x, y + 0.5], tip], "rgba(255,255,255,0.9)");
          x += w + (rnd() < 0.3 ? 14 + rnd() * 22 : 4 + rnd() * 12);
        }
      }
      // Short frozen teeth below the bottom rim preserve the gap above the hero cards.
      if (si === 2) {
        for (const f of [0.08, 0.13, 0.27, 0.43, 0.47, 0.68, 0.84, 0.91]) {
          const x = W * f + (rnd() - 0.5) * 5, w = 2.5 + rnd() * 2.5, len = 1.8 + rnd() * 2.3;
          const pts: P[] = [[x - w / 2, H - 1.5], [x + (rnd() - 0.5), H + len], [x + w / 2, H - 1.5]];
          fill(pts, "#bceeff");
          poly(c, pts, true); c.strokeStyle = "rgba(8,43,76,0.9)"; c.lineWidth = 0.5; c.stroke();
        }
      }
    });

    // Each corner has its own asymmetrical cluster.
    const clusters = [
      { x: 0, y: 0, sx: 1, sy: 1, seed: 31, shards: [[5, 6, 0.08, 27, 7.5], [6, 5, 1.43, 23, 7], [7, 7, 0.65, 15, 6], [22, 10, -0.12, 15, 5], [10, 21, 1.65, 13, 5]] },
      { x: W, y: 0, sx: -1, sy: 1, seed: 47, shards: [[6, 5, 1.45, 28, 7.5], [5, 6, 0.12, 22, 6.5], [7, 8, 0.8, 14, 5.5], [19, 5, 0.3, 14, 5]] },
      { x: W, y: H, sx: -1, sy: -1, seed: 59, shards: [[5, 7, 0.05, 25, 7], [7, 6, 1.43, 23, 7], [8, 8, 0.7, 15, 6], [22, 5, 0.25, 13, 4.5], [5, 21, 1.3, 12, 4.5]] },
      { x: 0, y: H, sx: 1, sy: -1, seed: 83, shards: [[5, 6, 0.12, 22, 6.5], [6, 5, 1.35, 26, 7.5], [9, 9, 0.72, 13, 5.5], [23, 10, -0.2, 12, 4.5]] },
    ];
    clusters.forEach((k) => {
      const rnd = rng(k.seed);
      k.shards.forEach(([x, y, a, len, w]) => {
        shard([k.x + k.sx * x, k.y + k.sy * y], Math.atan2(k.sy * Math.sin(a), k.sx * Math.cos(a)), len, w, rnd);
      });
    });
  });
}
