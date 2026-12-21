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
  // gameplay-redesign: crystal-clear ice that COVERS the whole hex gem like a glossy block of glass, but stays
  // very transparent (~18-24% cool-cyan tint) so the gem's colour and symbol shine through unmistakably.
  // Crisp frosty-white bevelled rim, glassy diagonal specular streaks and delicate corner frost crystals.
  // Drawn at 3x (384px wide) so it stays razor sharp on Retina DPR 2-3 iPhones.
  {
    const IW = 384, IH = Math.round(384 * Math.sqrt(3) / 2), K = IW / 128;
    for (const layers of [1, 2]) canvasTex(scene, "ice" + layers, IW, IH, (ctx) => {
      ctx.scale(K, K);
      const cx = 64, cy = 55.426, two = layers === 2;
      const hexPath = (inset: number) => path(ctx, hexPts(cx, cy, 64 - inset));
      // 1) clear glass body
      ctx.save(); hexPath(2.5); ctx.clip();
      const g = ctx.createLinearGradient(0, 0, 128, 111);
      g.addColorStop(0, two ? "rgba(214,246,255,0.24)" : "rgba(206,244,255,0.17)");
      g.addColorStop(0.5, two ? "rgba(150,220,255,0.20)" : "rgba(140,214,255,0.15)");
      g.addColorStop(1, two ? "rgba(96,186,240,0.26)" : "rgba(92,184,238,0.20)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 111);
      // soft inner frost thickening toward the rim (keeps the centre the clearest part)
      const rim = ctx.createRadialGradient(cx, cy, 30, cx, cy, 66);
      rim.addColorStop(0, "rgba(220,248,255,0)"); rim.addColorStop(0.75, two ? "rgba(220,248,255,0.08)" : "rgba(220,248,255,0.04)"); rim.addColorStop(1, two ? "rgba(232,250,255,0.30)" : "rgba(232,250,255,0.20)");
      ctx.fillStyle = rim; ctx.fillRect(0, 0, 128, 111);
      // 2) glassy diagonal specular streaks (sharp, bright, thin parallelograms)
      const streak = (x0: number, y0: number, len: number, wdt: number, a: number) => {
        ctx.save(); ctx.translate(x0, y0); ctx.rotate(-Math.PI / 4);
        const sg = ctx.createLinearGradient(0, 0, len, 0);
        sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.25, `rgba(255,255,255,${a})`); sg.addColorStop(0.75, `rgba(255,255,255,${a})`); sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(wdt * 0.8, -wdt); ctx.lineTo(len, -wdt); ctx.lineTo(len - wdt * 0.8, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      };
      streak(22, 70, 44, 5.5, two ? 0.5 : 0.42);
      streak(34, 76, 30, 2.4, 0.5);
      streak(78, 40, 26, 3.2, 0.45);
      // 3) interior facet lines (2-layer only): thin crisp lines that never cross the symbol centre
      if (two) {
        ctx.lineWidth = 1.1; ctx.strokeStyle = "rgba(240,253,255,0.62)"; ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(16, 50); ctx.lineTo(30, 36); ctx.lineTo(46, 30);
        ctx.moveTo(112, 60); ctx.lineTo(99, 76); ctx.lineTo(84, 84);
        ctx.moveTo(60, 8); ctx.lineTo(70, 20);
        ctx.moveTo(58, 103); ctx.lineTo(68, 92);
        ctx.stroke();
      }
      ctx.restore();
      // 4) bevelled frosty rim: outer dark-cyan edge for contrast, bright white bevel, inner pale line
      hexPath(2.5); ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(40,110,160,0.55)"; ctx.stroke();
      hexPath(3.6); ctx.lineWidth = two ? 2.8 : 2.2; ctx.strokeStyle = "rgba(236,250,255,0.82)"; ctx.stroke();
      hexPath(two ? 9 : 7.6); ctx.lineWidth = 1.1; ctx.strokeStyle = two ? "rgba(200,238,255,0.85)" : "rgba(206,240,255,0.7)"; ctx.stroke();

      // top-left bevel highlight (light from upper left)
      ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineCap = "round";
      const P = hexPts(cx, cy, 64 - 4.2);
      ctx.beginPath(); ctx.moveTo(P[3].x + 6, P[3].y + 1); ctx.lineTo(P[4].x, P[4].y); ctx.lineTo(P[5].x - 2, P[5].y + 4); ctx.stroke();
      // 5) delicate crisp frost crystals on the six corners
      const corners = hexPts(cx, cy, 64 - 9);
      corners.forEach((c, i) => {
        ctx.save(); ctx.translate(c.x, c.y);
        const sz = two ? 7.5 : 6;
        ctx.lineCap = "round";
        for (const pass of [0, 1]) {
          ctx.strokeStyle = pass ? "rgba(255,255,255,0.98)" : "rgba(30,90,140,0.45)";
          ctx.lineWidth = pass ? 1.1 : 2.0;
          for (let k = 0; k < 6; k++) {
            ctx.save(); ctx.rotate((k * Math.PI) / 3 + i * 0.3);
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -sz);
            if (two || k % 2 === 0) { ctx.moveTo(0, -sz * 0.55); ctx.lineTo(sz * 0.22, -sz * 0.78); ctx.moveTo(0, -sz * 0.55); ctx.lineTo(-sz * 0.22, -sz * 0.78); }
            ctx.stroke(); ctx.restore();
          }
        }
        ctx.restore();
      });
      // 2-layer: extra short frost needles growing inward from the edge midpoints
      if (two) {
        ctx.lineCap = "round";
        for (let i = 0; i < 6; i++) {
          const a = corners[i], b = corners[(i + 1) % 6];
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const dx = cx - mx, dy = cy - my, d = Math.hypot(dx, dy);
          for (const pass of [0, 1]) {
            ctx.strokeStyle = pass ? "rgba(255,255,255,0.92)" : "rgba(30,90,140,0.4)"; ctx.lineWidth = pass ? 1.3 : 2.6;
            ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + dx / d * 9, my + dy / d * 9);
            ctx.moveTo(mx + dx / d * 4, my + dy / d * 4); ctx.lineTo(mx + dx / d * 6 - dy / d * 3, my + dy / d * 6 + dx / d * 3);
            ctx.moveTo(mx + dx / d * 4, my + dy / d * 4); ctx.lineTo(mx + dx / d * 6 + dy / d * 3, my + dy / d * 6 - dx / d * 3);
            ctx.stroke();
          }
        }
      }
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
  // gameplay-redesign: spiderweb that genuinely SPANS the whole gem so it looks truly trapped, drawn with fine,
  // crisp bright-white/silver silk: 12 radial spokes running from the centre hub out to the hex edge and three
  // sagging concentric rings, thin strokes with wide open gaps so every gem colour and symbol stays easy to read.
  canvasTex(scene, "web", 540, 468, (ctx) => {
    const K = 540 / 360; ctx.scale(K, K);
    const cx = 180, cy = 156;
    ctx.save();
    path(ctx, hexPts(cx, cy, 180)); ctx.clip();
    const corner = (i: number, r: number) => { const a = (i / 6) * Math.PI * 2; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }; };
    const RC = 180;
    // 12 spokes: to each corner and each edge midpoint, all the way from the hub
    const ends: { x: number; y: number }[] = [];
    for (let i = 0; i < 6; i++) {
      ends.push(corner(i, RC));
      const a = corner(i, RC), b2 = corner((i + 1) % 6, RC);
      ends.push({ x: (a.x + b2.x) / 2, y: (a.y + b2.y) / 2 });
    }
    const ringPts = (f: number) => ends.map((p) => ({ x: cx + (p.x - cx) * f, y: cy + (p.y - cy) * f }));
    const ring = (f: number, sag: number) => {
      const pts = ringPts(f); const n = pts.length;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = pts[i], b2 = pts[(i + 1) % n];
        if (i === 0) ctx.moveTo(a.x, a.y);
        const mx = (a.x + b2.x) / 2, my = (a.y + b2.y) / 2;
        ctx.quadraticCurveTo(mx + (cx - mx) * sag, my + (cy - my) * sag, b2.x, b2.y);
      }
      ctx.closePath(); ctx.stroke();
    };
    const draw = (lw: number, col: string, blur: number, shadow: string) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.shadowColor = shadow; ctx.shadowBlur = blur; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const p of ends) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke(); }
      // anchor threads along the hex rim, tying the web to the gem's edges
      ctx.beginPath(); path(ctx, hexPts(cx, cy, RC - 3)); ctx.stroke();
      ring(0.34, 0.16);
      ring(0.60, 0.13);
      ring(0.84, 0.10);
      // small hub spiral
      ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.stroke();
    };
    draw(4.2, "rgba(12,8,26,0.55)", 0, "rgba(0,0,0,0)");
    draw(2.2, "rgba(236,242,255,0.97)", 4, "rgba(220,230,255,0.85)");
    draw(1.0, "#ffffff", 0, "rgba(0,0,0,0)");
    // dew drops where the rings cross the corner spokes
    ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 4;
    for (const f of [0.34, 0.6, 0.84]) for (let i = 0; i < 6; i++) {
      const c0 = corner(i, RC); const x = cx + (c0.x - cx) * f, y = cy + (c0.y - cy) * f;
      ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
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
