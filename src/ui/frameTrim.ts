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
  makeTrim(scene, layer, r, "ice", (c, W, H) => {
    const E = edges(W, H);

    // Faceted, chipped crystal. Base sits on the stone; tip is a sharp irregular point.
    const shard = (base: P, angle: number, len: number, width: number, rnd: () => number, alpha = 1) => {
      const dx = Math.cos(angle), dy = Math.sin(angle), nx = -dy, ny = dx;
      const skew = (rnd() - 0.5) * width * 0.8;
      const pt = (l: number, w: number): P => [base[0] + dx * l + nx * w, base[1] + dy * l + ny * w];
      const a = pt(-1, -width * 0.48);
      const b = pt(len * (0.48 + rnd() * 0.2), -width * (0.4 + rnd() * 0.15));
      const tip = pt(len, skew);
      const d = pt(len * (0.62 + rnd() * 0.17), width * (0.35 + rnd() * 0.18));
      const e = pt(-1.5, width * 0.5);
      const ridge0 = pt(0, -width * 0.05);
      const ridge1 = pt(len * 0.68, skew * 0.5 - width * 0.08);
      c.save(); c.globalAlpha = alpha;
      c.save(); c.translate(0.5, 0.8); poly(c, [a, b, tip, d, e], true); c.fillStyle = "rgba(2,8,18,0.72)"; c.fill(); c.restore();
      const g = c.createLinearGradient(base[0], base[1], tip[0], tip[1]);
      g.addColorStop(0, "rgba(65,119,151,0.96)"); g.addColorStop(0.55, "rgba(137,190,213,0.96)"); g.addColorStop(1, "rgba(222,243,247,0.98)");
      poly(c, [a, b, tip, ridge1, ridge0], true); c.fillStyle = g; c.fill();
      const g2 = c.createLinearGradient(base[0], base[1], tip[0], tip[1]);
      g2.addColorStop(0, "rgba(29,65,96,0.96)"); g2.addColorStop(0.6, "rgba(65,124,160,0.96)"); g2.addColorStop(1, "rgba(143,198,220,0.96)");
      poly(c, [ridge0, ridge1, tip, d, e], true); c.fillStyle = g2; c.fill();
      poly(c, [b, tip, ridge1], true); c.fillStyle = "rgba(211,235,240,0.82)"; c.fill();
      poly(c, [a, b, tip, d, e], true); c.strokeStyle = "rgba(12,29,46,0.85)"; c.lineWidth = 0.65; c.stroke();
      poly(c, [b, tip]); c.strokeStyle = "rgba(226,243,246,0.9)"; c.lineWidth = 0.55; c.stroke();
      poly(c, [ridge0, ridge1, tip]); c.strokeStyle = "rgba(190,224,235,0.65)"; c.lineWidth = 0.4; c.stroke();
      if (len > 9) {
        const f = len * (0.3 + rnd() * 0.2);
        poly(c, [pt(f, -width * 0.35), pt(f + 1.2, 0), pt(f - 0.4, width * 0.3)]);
        c.strokeStyle = "rgba(210,235,242,0.55)"; c.lineWidth = 0.4; c.stroke();
      }
      c.restore();
    };

    E.forEach((e, si) => {
      const rnd = rng(2203 + si * 101);
      const dirAngle = (du: number, dv: number) => {
        const o = e.at(0, 0), p = e.at(du, dv);
        return Math.atan2(p[1] - o[1], p[0] - o[0]);
      };

      // Broken patches of dark, rough frozen crust. Bare weathered stone remains between them.
      let u = 8 + rnd() * 8;
      const patches: [number, number][] = [];
      while (u < e.len - 15) {
        const len = Math.min(e.len - 8 - u, 18 + rnd() * 48);
        patches.push([u, u + len]);
        u += len + 5 + rnd() * 20;
      }

      patches.forEach(([s0, s1], pi) => {
        const top: P[] = [], bottom: P[] = [];
        const depth = 8 + rnd() * 7;
        for (let x = s0; x <= s1; x += 2 + rnd() * 3.5) {
          const t = (x - s0) / Math.max(1, s1 - s0);
          const env = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.55);
          top.push(e.at(x, 0.5 + rnd() * 3 + (1 - env) * 3));
          bottom.push(e.at(x, 4 + env * depth * (0.55 + rnd() * 0.45)));
        }
        if (top.length > 1) {
          poly(c, [...top, ...bottom.slice().reverse()], true);
          const o = e.at(s0, 0), p = e.at(s0, 16);
          const g = c.createLinearGradient(o[0], o[1], p[0], p[1]);
          g.addColorStop(0, "rgba(119,158,177,0.72)"); g.addColorStop(0.45, "rgba(55,96,124,0.68)"); g.addColorStop(1, "rgba(30,62,88,0.35)");
          c.fillStyle = g; c.fill();
        }

        // Branching fracture veins.
        const crack = (x: number, v: number, length: number, branch: number) => {
          const pts: P[] = [e.at(x, v)];
          let cx = x, cv = v;
          const steps = Math.max(3, Math.round(length / 4));
          for (let i = 0; i < steps; i++) {
            cx += length / steps;
            cv = Math.max(1.5, Math.min(18, cv + (rnd() - 0.48) * 5.5));
            pts.push(e.at(cx, cv));
            if (branch > 0 && rnd() < 0.32) {
              const sign = rnd() < 0.5 ? -1 : 1;
              const b1 = e.at(cx + 2 + rnd() * 3, Math.max(1, Math.min(20, cv + sign * (2 + rnd() * 3))));
              const b2 = e.at(cx + 5 + rnd() * 5, Math.max(1, Math.min(21, cv + sign * (3 + rnd() * 4))));
              poly(c, [e.at(cx, cv), b1, b2]); c.strokeStyle = "rgba(157,199,216,0.55)"; c.lineWidth = 0.4; c.stroke();
            }
          }
          poly(c, pts); c.strokeStyle = "rgba(5,15,28,0.75)"; c.lineWidth = 1.45; c.stroke();
          poly(c, pts); c.strokeStyle = "rgba(174,211,224," + (0.55 + rnd() * 0.3) + ")"; c.lineWidth = 0.55; c.stroke();
        };
        crack(s0 - 3, 4 + rnd() * 5, s1 - s0 + 5, 1);
        if (s1 - s0 > 35) crack(s0 + 8, 10 + rnd() * 3, (s1 - s0) * 0.55, 0);

        // Hoarfrost: angular grit and tiny feathered needles.
        const count = Math.round((s1 - s0) * 2.2);
        for (let i = 0; i < count; i++) {
          const x = s0 + rnd() * (s1 - s0);
          const v = 0.5 + Math.pow(rnd(), 1.35) * (depth + 3);
          const p = e.at(x, v), s = 0.25 + Math.pow(rnd(), 2) * 1.05;
          c.fillStyle = rnd() < 0.2 ? "rgba(30,58,80,0.7)" : "rgba(190,218,228," + (0.25 + rnd() * 0.6) + ")";
          poly(c, [[p[0] - s, p[1]], [p[0] + s * 0.2, p[1] - s * 0.8], [p[0] + s, p[1] + s * 0.2], [p[0] - s * 0.3, p[1] + s * 0.7]], true);
          c.fill();
        }
        for (let i = 0; i < (s1 - s0) / 5; i++) {
          const x = s0 + rnd() * (s1 - s0), v = 2 + rnd() * 9;
          const sign = rnd() < 0.5 ? -1 : 1;
          const l = 2 + rnd() * 4;
          const a = e.at(x, v), b = e.at(x + sign * l, Math.min(19, v + l * (0.3 + rnd() * 0.7)));
          poly(c, [a, b]); c.strokeStyle = "rgba(202,226,233," + (0.35 + rnd() * 0.4) + ")"; c.lineWidth = 0.4; c.stroke();
          const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          poly(c, [m, [m[0] + (rnd() - 0.5) * 3, m[1] - 1.5]]); c.stroke();
        }

        // Small crystal clusters, mostly leaning along the rim.
        if (pi % 2 === 0 || rnd() < 0.55) {
          const x = s0 + (s1 - s0) * (0.25 + rnd() * 0.5);
          const sign = rnd() < 0.5 ? -1 : 1;
          const n = 2 + Math.floor(rnd() * 3);
          for (let i = 0; i < n; i++) {
            const along = sign * (0.65 + rnd() * 0.7);
            const inward = 0.15 + rnd() * 0.55;
            shard(e.at(x + (i - 1) * 3.2, 3 + rnd() * 5), dirAngle(along, inward), 6 + rnd() * (i === 1 ? 11 : 6), 3.2 + rnd() * 3.2, rnd);
          }
        }
      });

      // Tiny irregular icicles hanging from the upper rim.
      if (si === 0) {
        let x = 20 + rnd() * 8;
        while (x < W - 18) {
          const w = 1.8 + rnd() * 3.3;
          const len = 3 + Math.pow(rnd(), 1.6) * 10.5;
          const y = 8 + rnd() * 4;
          const lean = (rnd() - 0.5) * 2.4;
          const tip: P = [x + lean, Math.min(23, y + len)];
          const pts: P[] = [[x - w / 2, y], [x - w * 0.32, y + len * 0.35], [x - w * 0.12 + lean * 0.3, y + len * 0.48], tip,
            [x + w * 0.2 + lean * 0.4, y + len * 0.55], [x + w * 0.28, y + len * 0.42], [x + w / 2, y - 0.5]];
          poly(c, pts, true);
          const g = c.createLinearGradient(x - w / 2, y, x + w / 2, y);
          g.addColorStop(0, "rgba(190,222,232,0.95)"); g.addColorStop(0.4, "rgba(112,164,190,0.95)"); g.addColorStop(1, "rgba(43,85,116,0.95)");
          c.fillStyle = g; c.fill(); c.strokeStyle = "rgba(10,26,42,0.8)"; c.lineWidth = 0.5; c.stroke();
          poly(c, [[x - w * 0.15, y + 1], tip]); c.strokeStyle = "rgba(220,239,243,0.75)"; c.lineWidth = 0.4; c.stroke();
          x += w + (rnd() < 0.3 ? 13 + rnd() * 22 : 3 + rnd() * 12);
        }
      }
      // A few short frozen teeth below the bottom rim; the hero cards are only 6 units away.
      if (si === 2) {
        for (const f of [0.08, 0.13, 0.27, 0.43, 0.47, 0.68, 0.84, 0.91]) {
          const x = W * f + (rnd() - 0.5) * 5, w = 2 + rnd() * 2.5, len = 1.8 + rnd() * 2.5;
          poly(c, [[x - w / 2, H - 1], [x + (rnd() - 0.5), H + len], [x + w / 2, H - 1]], true);
          c.fillStyle = "rgba(145,190,210,0.9)"; c.fill();
        }
      }
    });

    // Distinct corner clusters with different counts, directions and sizes.
    const clusters = [
      { x: 0, y: 0, sx: 1, sy: 1, seed: 31, shards: [[5, 5, 0.12, 23, 6], [4, 7, 1.35, 15, 5], [8, 4, 0.48, 13, 4.5], [3, 3, 0.85, 10, 4], [17, 5, -0.05, 12, 3.5]] },
      { x: W, y: 0, sx: -1, sy: 1, seed: 47, shards: [[5, 4, 1.42, 25, 6.5], [4, 5, 0.2, 14, 4.5], [5, 10, 1.05, 12, 4], [4, 20, 1.65, 12, 3.5]] },
      { x: W, y: H, sx: -1, sy: -1, seed: 59, shards: [[4, 5, 0.05, 18, 5.5], [6, 6, 0.7, 14, 5], [5, 8, 1.48, 19, 5.5], [15, 4, 0.25, 9, 3], [4, 3, 0.4, 8, 3.5], [8, 17, 1.3, 8, 3]] },
      { x: 0, y: H, sx: 1, sy: -1, seed: 83, shards: [[5, 5, 0.3, 16, 5], [4, 6, 1.2, 21, 5.5], [12, 5, 0.02, 15, 4]] },
    ];
    clusters.forEach((k) => {
      const rnd = rng(k.seed);
      k.shards.forEach(([x, y, a, len, w]) => {
        const base: P = [k.x + k.sx * x, k.y + k.sy * y];
        const angle = Math.atan2(k.sy * Math.sin(a), k.sx * Math.cos(a));
        shard(base, angle, len, w, rnd);
      });
    });
  });
}
