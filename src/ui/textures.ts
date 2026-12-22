import Phaser from "phaser";

type P = { x: number; y: number };
export const GEM_PAL = [
  { base: "#e3203c", light: "#ff8a8a", dark: "#5e0012", glow: "#ff6a5a", hex: 0xff4d4d }, // ruby / fire
  { base: "#2b7dff", light: "#a8d8ff", dark: "#071f66", glow: "#7cc4ff", hex: 0x4fb4ff }, // sapphire / frost
  { base: "#9a3cff", light: "#ddb0ff", dark: "#300866", glow: "#d08cff", hex: 0xc77dff }, // amethyst / arcane
  { base: "#1fbf55", light: "#a6f7b0", dark: "#034a1a", glow: "#7dff9a", hex: 0x6ee06a }, // emerald / nature
  { base: "#ffbf1a", light: "#fff3a6", dark: "#7a4b00", glow: "#ffe066", hex: 0xffd23f }, // gold / lightning
  { base: "#d9d2ee", light: "#ffffff", dark: "#6c6390", glow: "#fff4ff", hex: 0xf3e9ff }, // pearl / light
];
const GS = 128; // gem texture size

function poly(n: number, rot = 0, rx = 1, ry = 1): P[] {
  return Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return { x: Math.cos(a) * rx, y: Math.sin(a) * ry }; });
}
const SHAPES: P[][] = [
  poly(8, Math.PI / 8, 0.95, 0.95),
  poly(12, 0, 0.95, 0.95),
  [{ x: 0, y: -1 }, { x: 0.78, y: -0.38 }, { x: 0.78, y: 0.38 }, { x: 0, y: 1 }, { x: -0.78, y: 0.38 }, { x: -0.78, y: -0.38 }],
  [{ x: 0, y: -1 }, { x: 0.55, y: -0.58 }, { x: 0.86, y: 0.02 }, { x: 0.76, y: 0.55 }, { x: 0.42, y: 0.9 }, { x: 0, y: 0.98 }, { x: -0.42, y: 0.9 }, { x: -0.76, y: 0.55 }, { x: -0.86, y: 0.02 }, { x: -0.55, y: -0.58 }],
  [{ x: 0, y: -0.98 }, { x: 0.36, y: -0.52 }, { x: 0.98, y: 0.62 }, { x: 0.7, y: 0.86 }, { x: -0.7, y: 0.86 }, { x: -0.98, y: 0.62 }, { x: -0.36, y: -0.52 }],
  poly(24, 0, 0.9, 0.9),
];

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return "rgb(" + r + "," + g + "," + bl + ")";
}
function path(ctx: CanvasRenderingContext2D, pts: P[]) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); }

function drawSymbol(ctx: CanvasRenderingContext2D, i: number, s: number, col: string) {
  ctx.save();
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = s * 0.07; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.shadowColor = col; ctx.shadowBlur = s * 0.25;
  if (i === 0) { // flame
    ctx.beginPath(); ctx.moveTo(0, -s * 0.42);
    ctx.bezierCurveTo(s * 0.32, -s * 0.1, s * 0.3, s * 0.32, 0, s * 0.36);
    ctx.bezierCurveTo(-s * 0.3, s * 0.32, -s * 0.32, -s * 0.02, -s * 0.08, -s * 0.16);
    ctx.bezierCurveTo(-s * 0.06, 0, s * 0.02, s * 0.06, s * 0.04, -s * 0.08);
    ctx.closePath(); ctx.globalAlpha = 0.9; ctx.fill();
  } else if (i === 1) { // snowflake
    for (let k = 0; k < 6; k++) { ctx.save(); ctx.rotate((k * Math.PI) / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.4); ctx.moveTo(0, -s * 0.24); ctx.lineTo(s * 0.1, -s * 0.33); ctx.moveTo(0, -s * 0.24); ctx.lineTo(-s * 0.1, -s * 0.33); ctx.stroke(); ctx.restore(); }
  } else if (i === 2) { // arcane star rune
    ctx.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? s * 0.13 : s * 0.4; const a = (k / 8) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.globalAlpha = 0.9; ctx.fill();
    ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2); ctx.lineWidth = s * 0.035; ctx.stroke();
  } else if (i === 3) { // leaf
    ctx.beginPath(); ctx.moveTo(0, -s * 0.4); ctx.quadraticCurveTo(s * 0.36, -s * 0.05, 0, s * 0.38); ctx.quadraticCurveTo(-s * 0.36, -s * 0.05, 0, -s * 0.4); ctx.globalAlpha = 0.85; ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = "rgba(0,60,20,0.6)"; ctx.shadowBlur = 0; ctx.lineWidth = s * 0.035; ctx.beginPath(); ctx.moveTo(0, -s * 0.3); ctx.lineTo(0, s * 0.34); ctx.moveTo(0, 0); ctx.lineTo(s * 0.12, -s * 0.1); ctx.moveTo(0, s * 0.12); ctx.lineTo(-s * 0.12, 0); ctx.stroke();
  } else if (i === 4) { // lightning bolt
    ctx.beginPath(); ctx.moveTo(s * 0.08, -s * 0.36); ctx.lineTo(-s * 0.18, s * 0.06); ctx.lineTo(0, s * 0.06); ctx.lineTo(-s * 0.08, s * 0.38); ctx.lineTo(s * 0.2, -s * 0.06); ctx.lineTo(0, -s * 0.06); ctx.closePath(); ctx.globalAlpha = 0.95; ctx.fill();
  } else { // pearl sun
    for (let k = 0; k < 8; k++) { ctx.save(); ctx.rotate((k * Math.PI) / 4); ctx.beginPath(); ctx.moveTo(0, -s * 0.18); ctx.lineTo(0, -s * 0.36); ctx.stroke(); ctx.restore(); }
    ctx.beginPath(); ctx.arc(0, 0, s * 0.12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawGem(ctx: CanvasRenderingContext2D, i: number, rainbow = false) {
  const pal = GEM_PAL[i] ?? GEM_PAL[5];
  const R = GS * 0.42;
  ctx.save();
  ctx.translate(GS / 2, GS / 2);
  const shape = (rainbow ? poly(12, 0, 0.95, 0.95) : SHAPES[i]).map((p) => ({ x: p.x * R, y: p.y * R }));
  // drop shadow
  ctx.save(); ctx.translate(0, R * 0.08); ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = R * 0.18; path(ctx, shape); ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fill(); ctx.restore();
  const cx = shape.reduce((s, p) => s + p.x, 0) / shape.length, cy = shape.reduce((s, p) => s + p.y, 0) / shape.length;
  const light = { x: -0.6, y: -0.8 };
  const inner = shape.map((p) => ({ x: cx + (p.x - cx) * 0.56 - R * 0.05, y: cy + (p.y - cy) * 0.56 - R * 0.07 }));
  if (i === 5 && !rainbow) {
    // pearl: smooth iridescent sphere
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R * 1.05);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, "#f1e9ff"); g.addColorStop(0.7, "#b9b0dc"); g.addColorStop(1, "#5d5584");
    path(ctx, shape); ctx.fillStyle = g; ctx.fill();
    const g2 = ctx.createLinearGradient(-R, R, R, -R); g2.addColorStop(0, "rgba(255,170,230,0.35)"); g2.addColorStop(0.5, "rgba(160,255,240,0.15)"); g2.addColorStop(1, "rgba(200,180,255,0.3)");
    path(ctx, shape); ctx.fillStyle = g2; ctx.fill();
  } else {
    for (let k = 0; k < shape.length; k++) {
      const a = shape[k], b = shape[(k + 1) % shape.length], ia = inner[k], ib = inner[(k + 1) % shape.length];
      const mx = (a.x + b.x) / 2 - cx, my = (a.y + b.y) / 2 - cy; const len = Math.hypot(mx, my) || 1;
      const lit = ((mx / len) * light.x + (my / len) * light.y + 1) / 2; // 0..1
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(ib.x, ib.y); ctx.lineTo(ia.x, ia.y); ctx.closePath();
      if (rainbow) ctx.fillStyle = "hsl(" + Math.round((k / shape.length) * 360) + ",90%," + Math.round(45 + lit * 35) + "%)";
      else ctx.fillStyle = lit > 0.5 ? mix(pal.base, pal.light, (lit - 0.5) * 1.6) : mix(pal.dark, pal.base, lit * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 1; ctx.stroke();
    }
    const tg = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.02, cx, cy, R * 0.7);
    if (rainbow) { tg.addColorStop(0, "#ffffff"); tg.addColorStop(0.6, "#f4e8ff"); tg.addColorStop(1, "#b48cff"); }
    else { tg.addColorStop(0, pal.light); tg.addColorStop(0.55, pal.base); tg.addColorStop(1, pal.dark); }
    path(ctx, inner); ctx.fillStyle = tg; ctx.fill();
  }
  // rim
  path(ctx, shape); ctx.lineWidth = R * 0.07; ctx.strokeStyle = rainbow ? "#3a1a6a" : pal.dark; ctx.stroke();
  path(ctx, shape); ctx.lineWidth = R * 0.025; ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.stroke();
  // symbol
  ctx.save(); ctx.translate(cx, cy + (i === 4 ? R * 0.12 : 0));
  if (rainbow) { drawSymbol(ctx, 2, R * 1.05, "#ffffff"); } else drawSymbol(ctx, i, R * (i === 4 ? 0.85 : 1), i === 5 ? "#fff7d6" : "rgba(255,255,255,0.88)");
  ctx.restore();
  // gloss highlight
  ctx.save(); path(ctx, shape); ctx.clip();
  const hg = ctx.createLinearGradient(-R, -R, R * 0.2, R * 0.2); hg.addColorStop(0, "rgba(255,255,255,0.55)"); hg.addColorStop(0.45, "rgba(255,255,255,0.08)"); hg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.beginPath(); ctx.ellipse(-R * 0.3, -R * 0.42, R * 0.55, R * 0.28, -0.6, 0, Math.PI * 2); ctx.fillStyle = hg; ctx.fill();
  ctx.restore();
  // twinkle
  ctx.save(); ctx.translate(-R * 0.42, -R * 0.4); ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.shadowColor = "#fff"; ctx.shadowBlur = 6;
  ctx.beginPath(); ctx.moveTo(0, -R * 0.14); ctx.quadraticCurveTo(0, 0, R * 0.14, 0); ctx.quadraticCurveTo(0, 0, 0, R * 0.14); ctx.quadraticCurveTo(0, 0, -R * 0.14, 0); ctx.quadraticCurveTo(0, 0, 0, -R * 0.14); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function hexPts(cx: number, cy: number, r: number): P[] { return poly(6, 0, r, r).map((p) => ({ x: p.x + cx, y: p.y + cy })); }

function canvasTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  draw(t.getContext());
  t.refresh();
}

export function makeTextures(scene: Phaser.Scene) {
  for (let i = 0; i < 6; i++) canvasTex(scene, "gem" + i, GS, GS, (ctx) => drawGem(ctx, i));
  canvasTex(scene, "gem_prism", GS, GS, (ctx) => drawGem(ctx, 2, true));

  const HW = 128, HH = Math.round(128 * Math.sqrt(3) / 2);
  const hex = (ctx: CanvasRenderingContext2D, inset: number) => path(ctx, hexPts(HW / 2, HH / 2, HW / 2 - inset));
  canvasTex(scene, "slot", HW, HH, (ctx) => {
    hex(ctx, 2); const g = ctx.createLinearGradient(0, 0, HW, HH); g.addColorStop(0, "#2f2450"); g.addColorStop(1, "#140d26"); ctx.fillStyle = g; ctx.fill();
    hex(ctx, 2); ctx.lineWidth = 3; ctx.strokeStyle = "rgba(217,169,74,0.35)"; ctx.stroke();
    hex(ctx, 9); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(120,90,200,0.18)"; ctx.stroke();
  });
  // gameplay-redesign-v2: translucent crystalline icy blue-white frosted shell with soft beveled frost edges,
  // diagonal crystal sheen, subtle internal frost cracks (richer on 2-layer), and tiny crisp hanging icicles
  // dangling from the bottom edge of each iced hex — matching Derek's reference mockup (Image 3).
  // Canvas is 420x414 (logical 140x138 @ 3x Retina), hex radius 64 centred at (70, 59) so icicles hang cleanly below.
  {
    const IW = 420, IH = 414, K = 3;
    for (const layers of [1, 2]) canvasTex(scene, "ice" + layers, IW, IH, (ctx) => {
      ctx.scale(K, K);
      const cx = 70, cy = 59, R = 64, two = layers === 2;
      const hexPath = (inset: number) => path(ctx, hexPts(cx, cy, R - inset));

      // 1) Translucent icy-blue crystal body (clearest over the gem symbol in the centre, frosted blue-white at edges)
      ctx.save();
      hexPath(1.8);
      ctx.clip();
      const body = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      body.addColorStop(0, two ? "rgba(216,244,255,0.28)" : "rgba(205,240,255,0.18)");
      body.addColorStop(0.48, two ? "rgba(138,208,255,0.18)" : "rgba(130,204,255,0.11)");
      body.addColorStop(1, two ? "rgba(86,168,236,0.30)" : "rgba(82,162,232,0.20)");
      ctx.fillStyle = body;
      ctx.fillRect(0, 0, 140, 138);

      // Soft frosted blue-white inner glow thickening toward the bevelled hex rim
      const frost = ctx.createRadialGradient(cx, cy, R * 0.44, cx, cy, R * 1.03);
      frost.addColorStop(0, "rgba(210,242,255,0)");
      frost.addColorStop(0.66, two ? "rgba(195,236,255,0.16)" : "rgba(195,236,255,0.08)");
      frost.addColorStop(0.86, two ? "rgba(222,246,255,0.44)" : "rgba(214,242,255,0.29)");
      frost.addColorStop(1, two ? "rgba(242,252,255,0.68)" : "rgba(232,248,255,0.50)");
      ctx.fillStyle = frost;
      ctx.fillRect(0, 0, 140, 138);

      // Faceted crystalline bevel shading around each of the 6 inner faces (gives 3D carved ice shell depth)
      const outer = hexPts(cx, cy, R - 1.8);
      const inner = hexPts(cx, cy, R - (two ? 13 : 10));
      const facetAlphas = two
        ? ["rgba(245,253,255,0.44)", "rgba(170,224,255,0.34)", "rgba(95,168,230,0.38)", "rgba(110,182,240,0.30)", "rgba(235,250,255,0.48)", "rgba(255,255,255,0.56)"]
        : ["rgba(240,252,255,0.32)", "rgba(165,220,255,0.22)", "rgba(90,162,226,0.28)", "rgba(105,176,236,0.20)", "rgba(228,248,255,0.34)", "rgba(255,255,255,0.42)"];
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        ctx.fillStyle = facetAlphas[i];
        ctx.beginPath();
        ctx.moveTo(outer[i].x, outer[i].y);
        ctx.lineTo(outer[j].x, outer[j].y);
        ctx.lineTo(inner[j].x, inner[j].y);
        ctx.lineTo(inner[i].x, inner[i].y);
        ctx.closePath();
        ctx.fill();
      }

      // 2) Diagonal glossy crystal sheen across the glass face
      const streak = (x0: number, y0: number, len: number, wdt: number, a: number) => {
        ctx.save();
        ctx.translate(x0, y0);
        ctx.rotate(-Math.PI / 4);
        const sg = ctx.createLinearGradient(0, 0, len, 0);
        sg.addColorStop(0, "rgba(255,255,255,0)");
        sg.addColorStop(0.28, `rgba(245,253,255,${a})`);
        sg.addColorStop(0.72, `rgba(255,255,255,${a})`);
        sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(wdt * 0.7, -wdt);
        ctx.lineTo(len, -wdt);
        ctx.lineTo(len - wdt * 0.7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      streak(24, 72, 46, 5.2, two ? 0.36 : 0.28);
      streak(36, 78, 32, 2.0, two ? 0.42 : 0.34);
      streak(80, 42, 28, 2.8, two ? 0.34 : 0.26);

      // 3) Subtle internal frost cracks (fine on 1-layer, stronger branched crystalline cracks on 2-layer, keeping centre clear)
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const crack = (pts: [number, number][], w: number, a: number) => {
        ctx.strokeStyle = `rgba(235,251,255,${a})`;
        ctx.lineWidth = w;
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      };
      crack([[18, 44], [30, 34], [42, 29]], 0.9, two ? 0.72 : 0.42);
      crack([[118, 72], [105, 84], [92, 91]], 0.9, two ? 0.72 : 0.38);
      if (two) {
        crack([[30, 34], [35, 22]], 0.75, 0.58);
        crack([[105, 84], [112, 95]], 0.75, 0.58);
        crack([[54, 10], [64, 21], [76, 17]], 0.95, 0.68);
        crack([[62, 108], [72, 96], [82, 101]], 0.95, 0.65);
        crack([[16, 74], [27, 79], [33, 91]], 0.85, 0.58);
        crack([[122, 42], [109, 38], [101, 27]], 0.85, 0.58);
      }
      ctx.restore();

      // 4) Soft frosted blue-white beveled edge (layered translucent strokes, never a harsh flat white line)
      hexPath(1.8);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = "rgba(42,108,168,0.52)";
      ctx.stroke();

      hexPath(3.0);
      ctx.lineWidth = two ? 3.2 : 2.3;
      ctx.strokeStyle = two ? "rgba(196,236,255,0.78)" : "rgba(182,230,255,0.62)";
      ctx.stroke();

      hexPath(two ? 10.5 : 8.5);
      ctx.lineWidth = two ? 1.1 : 0.85;
      ctx.strokeStyle = two ? "rgba(216,244,255,0.66)" : "rgba(198,236,255,0.32)";
      ctx.stroke();

      // Crisp upper-left crystalline specular highlight along the top bevel
      const P = hexPts(cx, cy, R - 3.0);
      ctx.lineCap = "round";
      ctx.lineWidth = two ? 2.0 : 1.5;
      ctx.strokeStyle = "rgba(248,253,255,0.88)";
      ctx.beginPath();
      ctx.moveTo(P[3].x + 4, P[3].y - 1);
      ctx.lineTo(P[4].x, P[4].y);
      ctx.lineTo(P[5].x - 3, P[5].y + 2);
      ctx.stroke();

      // Soft frosty crystalline glints at the 6 vertices
      const verts = hexPts(cx, cy, R - 5.2);
      verts.forEach((v, i) => {
        const g = ctx.createRadialGradient(v.x, v.y, 0.5, v.x, v.y, two ? 11 : 7.5);
        g.addColorStop(0, two ? "rgba(248,253,255,0.82)" : "rgba(236,250,255,0.62)");
        g.addColorStop(0.55, two ? "rgba(175,228,255,0.34)" : "rgba(165,224,255,0.20)");
        g.addColorStop(1, "rgba(165,224,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(v.x, v.y, two ? 11 : 7.5, 0, Math.PI * 2);
        ctx.fill();
        if (two || i % 2 === 0) {
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.lineWidth = 0.85;
          const s = two ? 4.4 : 3.1;
          ctx.beginPath();
          ctx.moveTo(v.x - s, v.y); ctx.lineTo(v.x + s, v.y);
          ctx.moveTo(v.x, v.y - s); ctx.lineTo(v.x, v.y + s);
          ctx.stroke();
        }
      });

      // 5) Tiny crisp translucent icicles hanging from the bottom edge & lower corners (signature detail from Image 3!)
      const drawIcicle = (ix: number, iy: number, w: number, len: number) => {
        const ig = ctx.createLinearGradient(ix, iy, ix, iy + len);
        ig.addColorStop(0, "rgba(232,248,255,0.92)");
        ig.addColorStop(0.45, "rgba(162,222,255,0.78)");
        ig.addColorStop(1, "rgba(240,252,255,0.35)");
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.moveTo(ix - w / 2, iy);
        ctx.lineTo(ix + w / 2, iy);
        ctx.lineTo(ix + w * 0.08, iy + len);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(65,135,195,0.45)";
        ctx.lineWidth = 0.65;
        ctx.stroke();
        // bright left specular edge on each icicle
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(ix - w * 0.25, iy + 0.8);
        ctx.lineTo(ix, iy + len * 0.78);
        ctx.stroke();
      };
      // Bottom flat edge of flat-top hex is from P[1] (bottom-right) to P[2] (bottom-left), y = cy + R*sqrt(3)/2 ≈ 114.4
      const by = cy + (R - 2.4) * Math.sqrt(3) / 2;
      const icicles: [number, number, number, number][] = two
        ? [
            [cx - 31, by - 3.5, 4.4, 13.5],
            [cx - 21, by - 0.5, 5.2, 18.0],
            [cx - 10, by - 0.5, 3.8, 11.5],
            [cx + 1,  by - 0.5, 5.6, 19.5],
            [cx + 13, by - 0.5, 4.2, 13.0],
            [cx + 24, by - 0.5, 5.0, 16.5],
            [cx + 33, by - 4.0, 3.8, 11.0],
          ]
        : [
            [cx - 24, by - 0.8, 4.0, 12.5],
            [cx - 9,  by - 0.5, 3.4, 9.5],
            [cx + 7,  by - 0.5, 4.4, 14.0],
            [cx + 22, by - 0.8, 3.8, 11.0],
          ];
      for (const [ix, iy, w, len] of icicles) drawIcicle(ix, iy, w, len);
    });
  }

  for (const hp of [1, 2]) canvasTex(scene, "stone" + hp, HW, HH, (ctx) => {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 8; hex(ctx, 3);
    const g = ctx.createLinearGradient(0, 0, HW * 0.6, HH);
    if (hp === 2) { g.addColorStop(0, "#9a8f86"); g.addColorStop(1, "#3b342f"); } else { g.addColorStop(0, "#8d8580"); g.addColorStop(1, "#4a423e"); }
    ctx.fillStyle = g; ctx.fill(); ctx.restore();
    hex(ctx, 3); ctx.lineWidth = 4; ctx.strokeStyle = "#2a2420"; ctx.stroke();
    hex(ctx, 9); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.stroke();
    ctx.strokeStyle = "rgba(20,15,12,0.8)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(40, 18); ctx.lineTo(56, 44); ctx.lineTo(48, 64); ctx.moveTo(56, 44); ctx.lineTo(84, 52); ctx.lineTo(96, 80); ctx.stroke();
    if (hp === 2) { // glowing rune band
      ctx.save(); ctx.shadowColor = "#7fd0ff"; ctx.shadowBlur = 10; ctx.strokeStyle = "#a7e3ff"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(52, 40); ctx.lineTo(64, 28); ctx.lineTo(76, 40); ctx.lineTo(64, 72); ctx.closePath(); ctx.moveTo(64, 28); ctx.lineTo(64, 72); ctx.stroke(); ctx.restore();
    }
  });
  canvasTex(scene, "chain", 128, 128, (ctx) => {
    ctx.translate(64, 64);
    for (const rot of [Math.PI / 4, -Math.PI / 4]) {
      ctx.save(); ctx.rotate(rot);
      for (let k = -2; k <= 2; k++) {
        ctx.save(); ctx.translate(k * 24, 0);
        ctx.lineWidth = 7; ctx.strokeStyle = "#2a2018"; ctx.beginPath(); ctx.ellipse(0, 0, 14, k % 2 ? 5 : 9, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 4; const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, "#e9e2d8"); g.addColorStop(1, "#7d7468"); ctx.strokeStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 14, k % 2 ? 5 : 9, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.fillStyle = "#c99b3b"; ctx.strokeStyle = "#3a2508"; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-11, -6, 22, 18, 4); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -6, 7, Math.PI, 0); ctx.stroke();
  });
  canvasTex(scene, "ov_line", 128, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 50, 0, 78); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(8, 50, 112, 28);
    ctx.fillStyle = "#ffffff"; ctx.shadowColor = "#fff"; ctx.shadowBlur = 8;
    for (const [x, d] of [[10, 1], [118, -1]] as const) { ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + 16 * d, 50); ctx.lineTo(x + 16 * d, 78); ctx.closePath(); ctx.fill(); }
  });
  canvasTex(scene, "ov_bomb", 128, 128, (ctx) => {
    ctx.translate(64, 64);
    const g = ctx.createRadialGradient(0, 0, 30, 0, 0, 62); g.addColorStop(0, "rgba(255,200,80,0)"); g.addColorStop(0.6, "rgba(255,210,120,0.95)"); g.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff5d0"; for (let k = 0; k < 6; k++) { ctx.save(); ctx.rotate((k * Math.PI) / 3); ctx.beginPath(); ctx.moveTo(-5, -50); ctx.lineTo(0, -63); ctx.lineTo(5, -50); ctx.fill(); ctx.restore(); }
  });
  canvasTex(scene, "spark", 32, 32, (ctx) => { const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.7)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); });
  canvasTex(scene, "star4", 64, 64, (ctx) => { ctx.translate(32, 32); ctx.fillStyle = "#fff"; ctx.shadowColor = "#fff"; ctx.shadowBlur = 8; ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(0, 0, 30, 0); ctx.quadraticCurveTo(0, 0, 0, 30); ctx.quadraticCurveTo(0, 0, -30, 0); ctx.quadraticCurveTo(0, 0, 0, -30); ctx.fill(); });
  canvasTex(scene, "ring", 128, 128, (ctx) => { ctx.strokeStyle = "#fff"; ctx.lineWidth = 8; ctx.shadowColor = "#fff"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke(); });
  canvasTex(scene, "beam", 256, 48, (ctx) => { const g = ctx.createLinearGradient(0, 0, 0, 48); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 48); });
  canvasTex(scene, "shard", 24, 24, (ctx) => { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(24, 18); ctx.lineTo(4, 24); ctx.closePath(); ctx.fill(); });
  canvasTex(scene, "leaf", 32, 32, (ctx) => { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(16, 2); ctx.quadraticCurveTo(30, 16, 16, 30); ctx.quadraticCurveTo(2, 16, 16, 2); ctx.fill(); });
  canvasTex(scene, "arrow", 96, 24, (ctx) => {
    ctx.strokeStyle = "#7a4a1c"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(4, 12); ctx.lineTo(80, 12); ctx.stroke();
    ctx.fillStyle = "#d9e6ea"; ctx.beginPath(); ctx.moveTo(96, 12); ctx.lineTo(78, 3); ctx.lineTo(78, 21); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#5fd36a"; ctx.beginPath(); ctx.moveTo(4, 12); ctx.lineTo(16, 2); ctx.lineTo(22, 12); ctx.lineTo(16, 22); ctx.closePath(); ctx.fill();
  });
  const star = (ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, stroke: string) => {
    ctx.translate(32, 34); ctx.beginPath();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 12 : 28; const a = (k / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = stroke; ctx.stroke();
  };
  canvasTex(scene, "ustar", 64, 64, (ctx) => { const g = ctx.createLinearGradient(0, -30, 0, 30); g.addColorStop(0, "#fff7c2"); g.addColorStop(0.5, "#ffcc33"); g.addColorStop(1, "#c07a00"); ctx.save(); ctx.translate(0, 0); ctx.restore(); ctx.save(); ctx.translate(0, 0); const gg = ctx.createLinearGradient(0, 4, 0, 60); gg.addColorStop(0, "#fff7c2"); gg.addColorStop(0.5, "#ffcc33"); gg.addColorStop(1, "#c07a00"); star(ctx, gg, "#6a3d00"); ctx.restore(); void g; });
  canvasTex(scene, "ustar_off", 64, 64, (ctx) => star(ctx, "rgba(40,28,60,0.9)", "rgba(217,169,74,0.7)"));
  canvasTex(scene, "lock", 48, 48, (ctx) => {
    ctx.strokeStyle = "#c9b48a"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(24, 20, 9, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = "#c9b48a"; ctx.beginPath(); ctx.roundRect(11, 20, 26, 20, 4); ctx.fill(); ctx.fillStyle = "#2a1c10"; ctx.beginPath(); ctx.arc(24, 29, 3.5, 0, Math.PI * 2); ctx.fill();
  });
  canvasTex(scene, "vignette", 256, 256, (ctx) => { const g = ctx.createRadialGradient(128, 118, 60, 128, 128, 182); g.addColorStop(0, "rgba(5,3,12,0)"); g.addColorStop(0.65, "rgba(5,3,12,0.35)"); g.addColorStop(1, "rgba(5,3,12,0.92)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256); });
  canvasTex(scene, "glow", 128, 128, (ctx) => { const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.25, "rgba(255,255,255,0.45)"); g.addColorStop(0.6, "rgba(255,255,255,0.12)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); });
  canvasTex(scene, "hexglow", HW + 24, HH + 24, (ctx) => { ctx.translate(12, 12); ctx.shadowColor = "#fff"; ctx.shadowBlur = 12; hex(ctx, 4); ctx.lineWidth = 6; ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.stroke(); });
  canvasTex(scene, "frostedge", 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 185); g.addColorStop(0, "rgba(160,220,255,0)"); g.addColorStop(0.7, "rgba(170,225,255,0.35)"); g.addColorStop(1, "rgba(230,248,255,0.95)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 2;
    for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; const r0 = 115 + (k % 3) * 8; ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 190, 128 + Math.sin(a) * 190); ctx.lineTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); ctx.stroke(); }
  });
  canvasTex(scene, "bolt", 64, 16, (ctx) => { const g = ctx.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,1)"); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(36, 8, 28, 5, 0, 0, Math.PI * 2); ctx.fill(); });
  canvasTex(scene, "smoke", 64, 64, (ctx) => { const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 32, 32, 0, Math.PI * 2); ctx.fill(); });

  // ---- v0.8 ----
  // gameplay-redesign-v2: organic, wispy, asymmetrical silver-white cobwebs (3 variants: web0, web1, web2 + web alias)
  // matching Derek's reference mockup (Image 2). Slightly off-center delicate silk hub, irregular sagging radial strands
  // and wispy catenary threads that reach slightly past the hex edge onto the dark socket border while keeping EVERY gem
  // colour and symbol 100% readable underneath.
  {
    const WW = 576, WH = 504, K = 1.5; // logical 384x336, hex radius ~158 centred at (192, 168)
    const variants = [
      { key: "web0", seed: 11, hx: -16, hy: -14, spokes: 10 },
      { key: "web1", seed: 29, hx: 18,  hy: -10, spokes: 9  },
      { key: "web2", seed: 53, hx: -10, hy: 16,  spokes: 11 },
      { key: "web",  seed: 11, hx: -16, hy: -14, spokes: 10 },
    ];
    for (const v of variants) canvasTex(scene, v.key, WW, WH, (ctx) => {
      ctx.scale(K, K);
      let s = v.seed;
      const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      const cx = 192, cy = 168;
      const hx = cx + v.hx, hy = cy + v.hy;

      // Build irregular radial anchor points stretching slightly beyond the hex rim (radius ~162-184)
      const spokes: { ax: number; ay: number; ex: number; ey: number; bend: number; fork: boolean }[] = [];
      for (let i = 0; i < v.spokes; i++) {
        const baseA = (i / v.spokes) * Math.PI * 2 + (rnd() - 0.5) * 0.24;
        const len = 152 + rnd() * 34;
        const ex = cx + Math.cos(baseA) * len;
        const ey = cy + Math.sin(baseA) * (len * 0.88);
        spokes.push({
          ax: hx, ay: hy,
          ex, ey,
          bend: (rnd() - 0.5) * 14,
          fork: rnd() > 0.42,
        });
      }

      // Soft gossamer silk puff right at the off-center hub (subtle so the gem underneath stays super clear)
      const hubGlow = ctx.createRadialGradient(hx, hy, 2, hx, hy, 34);
      hubGlow.addColorStop(0, "rgba(255,255,255,0.42)");
      hubGlow.addColorStop(0.45, "rgba(232,240,255,0.16)");
      hubGlow.addColorStop(1, "rgba(232,240,255,0)");
      ctx.fillStyle = hubGlow;
      ctx.beginPath();
      ctx.arc(hx, hy, 34, 0, Math.PI * 2);
      ctx.fill();

      // Helper to sample a point at fraction t along an organic curved spoke
      const spokePt = (sp: typeof spokes[number], t: number) => {
        const mx = (sp.ax + sp.ex) / 2, my = (sp.ay + sp.ey) / 2;
        const dx = sp.ex - sp.ax, dy = sp.ey - sp.ay;
        const d = Math.hypot(dx, dy) || 1;
        const qx = mx - (dy / d) * sp.bend, qy = my + (dx / d) * sp.bend;
        const u = 1 - t;
        return {
          x: u * u * sp.ax + 2 * u * t * qx + t * t * sp.ex,
          y: u * u * sp.ay + 2 * u * t * qy + t * t * sp.ey,
          qx, qy,
        };
      };

      // Precompute irregular ring fractions per spoke so the web looks genuinely hand-spun, never geometric
      const ringBases = [0.22, 0.41, 0.62, 0.83];
      const ringJitters = ringBases.map((rb) =>
        spokes.map(() => Math.max(0.12, Math.min(0.95, rb + (rnd() - 0.5) * 0.08)))
      );
      const ringGaps = ringBases.map(() => spokes.map(() => rnd() < 0.14)); // occasional wispy broken gap
      const ringSags = ringBases.map((rb) => spokes.map(() => (0.14 + (1 - rb) * 0.10) + (rnd() - 0.5) * 0.06));
      const forkOffsets = spokes.map(() => (rnd() - 0.5) * 0.28);

      const drawWebPass = (lw: number, col: string, blur: number, shadow: string) => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.shadowColor = shadow;
        ctx.shadowBlur = blur;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1) Organic curved radial spokes + wispy outer anchor forks
        spokes.forEach((sp, i) => {
          const pMid = spokePt(sp, 0.5);
          ctx.beginPath();
          ctx.moveTo(sp.ax, sp.ay);
          ctx.quadraticCurveTo(pMid.qx, pMid.qy, sp.ex, sp.ey);
          ctx.stroke();
          if (sp.fork) {
            const p0 = spokePt(sp, 0.72);
            const ang = Math.atan2(sp.ey - p0.y, sp.ex - p0.x) + forkOffsets[i];
            const flen = 36 + (i % 3) * 8;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p0.x + Math.cos(ang) * flen, p0.y + Math.sin(ang) * flen);
            ctx.stroke();
          }
        });

        // 2) Irregular sagging catenary silk rings
        ringBases.forEach((_, ri) => {
          const jits = ringJitters[ri];
          const gaps = ringGaps[ri];
          const sags = ringSags[ri];
          for (let i = 0; i < spokes.length; i++) {
            if (ri === ringBases.length - 1 && gaps[i]) continue;
            const j = (i + 1) % spokes.length;
            const a = spokePt(spokes[i], jits[i]);
            const b = spokePt(spokes[j], jits[j]);
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            const sag = sags[i];
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.quadraticCurveTo(mx + (hx - mx) * sag, my + (hy - my) * sag, b.x, b.y);
            ctx.stroke();
          }
        });

        // 3) Delicate asymmetric inner silk knot spiral around the hub
        ctx.beginPath();
        for (let t = 0; t <= 22; t++) {
          const a = t * 0.62;
          const r = 3 + t * 0.78;
          const x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r * 0.92;
          if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };

      // Subtle dark backing for readability on bright gold/pearl gems, then luminous gossamer silver-white silk
      drawWebPass(2.6, "rgba(10,8,20,0.36)", 0, "rgba(0,0,0,0)");
      drawWebPass(1.45, "rgba(232,240,255,0.84)", 3.5, "rgba(215,230,255,0.72)");
      drawWebPass(0.78, "rgba(255,255,255,0.96)", 0, "rgba(0,0,0,0)");

      // Tiny bright silk glints at a few intersections
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      for (let i = 0; i < spokes.length; i += 2) {
        const pt = spokePt(spokes[i], ringJitters[1][i]);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  // gameplay-redesign-v2: ornate carved-gold circular MOVES rune medallion (Image 1)
  canvasTex(scene, "moves_medallion", 288, 288, (ctx) => {
    ctx.scale(3, 3); // logical 96x96
    const cx = 48, cy = 48;
    // Soft outer drop shadow
    const sh = ctx.createRadialGradient(cx, cy + 2, 30, cx, cy + 2, 47);
    sh.addColorStop(0, "rgba(0,0,0,0.55)");
    sh.addColorStop(0.78, "rgba(0,0,0,0.32)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 47, 0, Math.PI * 2);
    ctx.fill();

    // 4 cardinal ornate gold diamond finials + 4 diagonal carved gold lugs
    const diamond = (a: number, dist: number, rx: number, ry: number) => {
      ctx.save();
      ctx.translate(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist);
      ctx.rotate(a);
      const dg = ctx.createLinearGradient(-rx, -ry, rx, ry);
      dg.addColorStop(0, "#fff2bd");
      dg.addColorStop(0.5, "#d8a43e");
      dg.addColorStop(1, "#7c5114");
      ctx.fillStyle = dg;
      ctx.strokeStyle = "#3a2106";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx, 0); ctx.lineTo(0, ry); ctx.lineTo(-rx, 0); ctx.lineTo(0, -ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    for (let i = 0; i < 4; i++) {
      diamond((i * Math.PI) / 2, 42.5, 5.2, 4.4);
      diamond((i * Math.PI) / 2 + Math.PI / 4, 41.2, 3.6, 3.0);
    }

    // Outer carved gold bevel ring
    const outerG = ctx.createLinearGradient(cx - 40, cy - 40, cx + 40, cy + 40);
    outerG.addColorStop(0, "#ffefb6");
    outerG.addColorStop(0.32, "#e0ae48");
    outerG.addColorStop(0.68, "#a6711e");
    outerG.addColorStop(1, "#f2c86b");
    ctx.fillStyle = outerG;
    ctx.beginPath();
    ctx.arc(cx, cy, 41.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#361e06";
    ctx.stroke();

    // Recessed dark bronze rune channel ring
    const chanG = ctx.createRadialGradient(cx, cy, 29, cx, cy, 39.5);
    chanG.addColorStop(0, "#241608");
    chanG.addColorStop(0.5, "#3e260c");
    chanG.addColorStop(1, "#1c1005");
    ctx.fillStyle = chanG;
    ctx.beginPath();
    ctx.arc(cx, cy, 38.2, 0, Math.PI * 2);
    ctx.fill();

    // Engraved golden arcane rune glyphs around the ring
    ctx.save();
    ctx.strokeStyle = "rgba(255,222,140,0.9)";
    ctx.lineWidth = 1.15;
    ctx.lineCap = "round";
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 34.6, cy + Math.sin(a) * 34.6);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      if (i % 4 === 0) { ctx.moveTo(0, -2.6); ctx.lineTo(0, 2.6); ctx.moveTo(0, -1.2); ctx.lineTo(2.0, -2.4); }
      else if (i % 4 === 1) { ctx.moveTo(-1.6, -2.4); ctx.lineTo(1.6, 0); ctx.lineTo(-1.6, 2.4); }
      else if (i % 4 === 2) { ctx.moveTo(-1.5, -2.4); ctx.lineTo(1.5, -2.4); ctx.moveTo(0, -2.4); ctx.lineTo(0, 2.4); }
      else { ctx.moveTo(-1.4, -2.3); ctx.lineTo(1.4, 2.3); ctx.moveTo(1.4, -2.3); ctx.lineTo(-1.4, 2.3); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Inner gold bezel ring
    const inRingG = ctx.createLinearGradient(cx - 30, cy - 30, cx + 30, cy + 30);
    inRingG.addColorStop(0, "#fff2be");
    inRingG.addColorStop(0.5, "#cf9a36");
    inRingG.addColorStop(1, "#7b4f12");
    ctx.fillStyle = inRingG;
    ctx.beginPath();
    ctx.arc(cx, cy, 31.2, 0, Math.PI * 2);
    ctx.fill();

    // Deep arcane obsidian-plum inner face
    const faceG = ctx.createRadialGradient(cx, cy - 8, 3, cx, cy, 30);
    faceG.addColorStop(0, "#38285a");
    faceG.addColorStop(0.55, "#1f1536");
    faceG.addColorStop(1, "#0d0919");
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.arc(cx, cy, 28.8, 0, Math.PI * 2);
    ctx.fill();

    // Crisp inner gold hairline + top specular glint
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = "rgba(255,232,165,0.65)";
    ctx.beginPath();
    ctx.arc(cx, cy, 28.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,250,224,0.65)";
    ctx.beginPath();
    ctx.arc(cx, cy, 40.3, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
  });

  canvasTex(scene, "arrowhead", 64, 64, (ctx) => { ctx.beginPath(); ctx.moveTo(12, 10); ctx.lineTo(54, 32); ctx.lineTo(12, 54); ctx.lineTo(24, 32); ctx.closePath(); ctx.lineJoin = "round"; ctx.lineWidth = 7; ctx.strokeStyle = "#052a36"; ctx.stroke(); const g = ctx.createLinearGradient(12, 10, 12, 54); g.addColorStop(0, "#e8fffb"); g.addColorStop(1, "#4fe6ff"); ctx.fillStyle = g; ctx.fill(); });
  canvasTex(scene, "coin", 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(26, 22, 4, 32, 32, 30); g.addColorStop(0, "#fff7c8"); g.addColorStop(0.45, "#ffcc33"); g.addColorStop(1, "#a8650a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 32, 26, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#6a3a04"; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,240,180,0.9)"; ctx.beginPath(); ctx.arc(32, 32, 19, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#7a4406"; ctx.font = "900 24px serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("✦", 32, 33);
  });
  canvasTex(scene, "lantern", 96, 96, (ctx) => {
    ctx.translate(48, 50);
    const glow = ctx.createRadialGradient(0, 4, 2, 0, 4, 40); glow.addColorStop(0, "rgba(220,255,250,1)"); glow.addColorStop(0.35, "rgba(120,255,230,0.75)"); glow.addColorStop(1, "rgba(60,200,200,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 4, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3a2a14"; ctx.strokeStyle = "#ffd36b"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, -22); ctx.lineTo(14, -22); ctx.lineTo(10, -30); ctx.lineTo(-10, -30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -34, 6, Math.PI, 0); ctx.stroke();
    const body = ctx.createLinearGradient(-16, 0, 16, 0); body.addColorStop(0, "rgba(140,255,235,0.85)"); body.addColorStop(0.5, "rgba(240,255,252,1)"); body.addColorStop(1, "rgba(120,240,220,0.85)");
    ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(-15, -20); ctx.quadraticCurveTo(-22, 4, -13, 24); ctx.lineTo(13, 24); ctx.quadraticCurveTo(22, 4, 15, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 24); ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-12, 4, -7, 24); ctx.moveTo(8, -20); ctx.quadraticCurveTo(12, 4, 7, 24); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#3a2a14"; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(-14, 24, 28, 7); ctx.fill(); ctx.stroke();
  });
  canvasTex(scene, "mimicring", 128, 128, (ctx) => {
    ctx.translate(64, 64);
    const cols = ["#ff5a5a", "#5ab4ff", "#c77dff", "#6ee06a", "#ffd36b", "#ffffff"];
    ctx.lineWidth = 5; ctx.shadowBlur = 8;
    for (let i = 0; i < 6; i++) { ctx.strokeStyle = cols[i]; ctx.shadowColor = cols[i]; ctx.beginPath(); ctx.arc(0, 0, 54, (i / 6) * Math.PI * 2 + 0.12, ((i + 1) / 6) * Math.PI * 2 - 0.12); ctx.stroke(); }
    ctx.shadowBlur = 0; ctx.fillStyle = "rgba(255,255,255,0.95)";
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 46, Math.sin(a) * 46); ctx.lineTo(Math.cos(a + 0.18) * 58, Math.sin(a + 0.18) * 58); ctx.lineTo(Math.cos(a - 0.05) * 60, Math.sin(a - 0.05) * 60); ctx.closePath(); ctx.fill(); }
  });

}
