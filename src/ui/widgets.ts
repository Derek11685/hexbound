import Phaser from "phaser";
import { text } from "./view";
import { alignInk, alignContainerText } from "./textAlign";
import { sfx } from "../audio/sfx";

export const GOLD = 0xd9a94a, GOLD_HI = 0xffe08a, GOLD_DK = 0x7a5418, INK = 0x0d0818, PLUM = 0x1c1233;

/** Small vector panel for compact HUD bits (painted frames are used for anything big). */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = 14, alpha = 0.94) {
  g.fillStyle(0x000000, 0.45).fillRoundedRect(x + 2, y + 4, w, h, r);
  g.fillGradientStyle(0x2a1a48, 0x2a1a48, 0x120a22, 0x120a22, alpha).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(2.5, GOLD, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(1, GOLD_HI, 0.45).strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, Math.max(2, r - 2));
}

/**
 * v0.10.6: modal / panel frames render the painted ui_panel art at roughly half its old thickness
 * (0.34 -> 0.18) so the ornate gold border stays, but content gets noticeably more room.
 */
export const PANEL_SCALE = 0.18;
/** Display scale of the slim painted frame art (source corner slice 140 px, rail ~44 px deep). */
export const SLIM_FRAME_SCALE = 0.36;
export const SLIM_FRAME_CORNER = 140;


/** v0.10.6 v2: painted frames assembled from a source image with corners kept at fixed proportions and rails tiled (mirrored) so nothing stretches. */
interface TiledSpec { key: string; corner: number; tile: number; rail: number }

function tiledFrameTexture(scene: Phaser.Scene, spec: TiledSpec, w: number, h: number, s: number, res: number): string {
  const key = spec.key + "_t_" + Math.round(w * 4) + "x" + Math.round(h * 4) + "_" + Math.round(s * 1000) + "_" + Math.round(res * 100);
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(spec.key).getSourceImage() as HTMLImageElement;
  const SW = src.width, SH = src.height;
  const ow = Math.max(2, Math.round(w * res)), oh = Math.max(2, Math.round(h * res));
  const tex = scene.textures.createCanvas(key, ow, oh)!;
  const c = tex.getContext();
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  const C = spec.corner;
  // corner size in output px; shrink uniformly if the box is too small for two corners
  let cd = C * s * res;
  cd = Math.min(cd, ow / 2 - 1, oh / 2 - 1);
  const k = cd / (C * s * res); // <1 when corners had to shrink; rails shrink with them
  const draw = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, flipX = false, flipY = false) => {
    if (dw <= 0.01 || dh <= 0.01 || sw <= 0.01 || sh <= 0.01) return;
    c.save();
    c.translate(dx + (flipX ? dw : 0), dy + (flipY ? dh : 0));
    c.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    c.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh);
    c.restore();
  };
  // One continuous leather fill behind the transparent-centred border, tucked under the middle of each rail.
  const inner = spec.key === "ui_inner_ornate";
  const inset = Math.min((inner ? 18 : 16) * s * res * k, ow / 4, oh / 4);
  const x1 = ow - inset, y1 = oh - inset;
  const radius = Math.min(4 * res, (ow - 2 * inset) / 2, (oh - 2 * inset) / 2);
  c.save();
  c.beginPath();
  c.moveTo(inset + radius, inset);
  c.arcTo(x1, inset, x1, y1, radius);
  c.arcTo(x1, y1, inset, y1, radius);
  c.arcTo(inset, y1, inset, inset, radius);
  c.arcTo(inset, inset, x1, inset, radius);
  c.closePath();
  c.clip();
  c.fillStyle = "#1c1230";
  c.fillRect(0, 0, ow, oh);
  if (scene.textures.exists("ui_frame_leather")) {
    const leather = scene.textures.get("ui_frame_leather").getSourceImage() as HTMLImageElement;
    c.drawImage(leather, inset, inset, ow - 2 * inset, oh - 2 * inset);
  }
  if (inner) {
    c.fillStyle = "rgba(117, 83, 157, 0.12)";
    c.fillRect(0, 0, ow, oh);
  }
  c.restore();
  // corners
  draw(0, 0, C, C, 0, 0, cd, cd);
  draw(SW - C, 0, C, C, ow - cd, 0, cd, cd);
  draw(0, SH - C, C, C, 0, oh - cd, cd, cd);
  draw(SW - C, SH - C, C, C, ow - cd, oh - cd, cd, cd);
  // rails: tile a middle segment, mirroring alternate tiles so joins are seamless
  const T = spec.tile;
  const railScale = s * res * k;
  const tl = T * railScale;
  const mx = SW / 2, my = SH / 2;
  const tileH = (sy: number, y: number) => {
    let x = cd, flip = false;
    const end = ow - cd;
    while (x < end - 0.01) {
      const dw = Math.min(tl, end - x);
      const sw = T * (dw / tl);
      // take the partial tile from the side that continues the pattern
      const sx = flip ? mx + T / 2 - sw : mx - T / 2;
      draw(sx, sy, sw, C, x - 0.3, y, dw + 0.6, cd, flip, false);
      x += dw; flip = !flip;
    }
  };
  const tileV = (sx: number, x: number) => {
    let y = cd, flip = false;
    const end = oh - cd;
    while (y < end - 0.01) {
      const dh = Math.min(tl, end - y);
      const sh = T * (dh / tl);
      const sy = flip ? my + T / 2 - sh : my - T / 2;
      draw(sx, sy, C, sh, x, y - 0.3, cd, dh + 0.6, false, flip);
      y += dh; flip = !flip;
    }
  };
  tileH(0, 0);
  tileH(SH - C, oh - cd);
  tileV(0, 0);
  tileV(SW - C, ow - cd);
  tex.refresh();
  return key;
}

function tiledFrame(scene: Phaser.Scene, spec: TiledSpec, x: number, y: number, w: number, h: number, s: number) {
  const res = 3;
  const key = tiledFrameTexture(scene, spec, w, h, s, res);
  return scene.add.image(x + w / 2, y + h / 2, key).setDisplaySize(w, h);
}

/** Painted ornate gold + leather frame (nine-slice), x/y = top-left. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: "panel" | "topbar" | "card" = "panel", maxScale?: number) {
  if (kind === "panel" && scene.textures.exists("ui_frame_slim")) {
    // Dedicated slim painted frame: corners stay at their painted proportions, rails are tiled.
    // Callers that used to pass a smaller maxScale (hero cards) keep the same relative reduction.
    let s = SLIM_FRAME_SCALE * (maxScale !== undefined ? Math.min(1, maxScale / PANEL_SCALE) : 1);
    s = Math.min(s, (w * 0.42) / SLIM_FRAME_CORNER, (h * 0.42) / SLIM_FRAME_CORNER);
    return tiledFrame(scene, { key: "ui_frame_slim", corner: SLIM_FRAME_CORNER, tile: 220, rail: 44 }, x, y, w, h, s) as unknown as Phaser.GameObjects.NineSlice;
  }
  const spec = kind === "panel" ? { k: "ui_panel", s: PANEL_SCALE, l: 110, r: 110, t: 110, b: 110 } : kind === "topbar" ? { k: "ui_topbar", s: 0.3, l: 120, r: 120, t: 100, b: 100 } : { k: "ui_card", s: 0.3, l: 70, r: 70, t: 80, b: 120 };
  const s = Math.min(maxScale ?? spec.s, w / (spec.l + spec.r + 4), h / (spec.t + spec.b + 4));
  const n = scene.add.nineslice(x + w / 2, y + h / 2, spec.k, undefined, w / s, h / s, spec.l, spec.r, spec.t, spec.b).setScale(s);
  return n;
}

/**
 * v0.7.3: ornate carved-gold frames cut from the MOVES box art (corners kept, plain rails tiled, purple leather fill),
 * drawn as nine-slices. x/y = top-left.
 */
export function ornateFrame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: "hud" | "bar" = "hud") {
  if (kind === "hud") {
    const l = 54, t = 40;
    const s = Math.min(0.3, w / (2 * l + 8), h / (2 * t + 8));
    return scene.add.nineslice(x + w / 2, y + h / 2, "ui_hud", undefined, w / s, h / s, l, l, t, t).setScale(s);
  }
  // bar frame: scale by height so the gold rails and end caps keep their proportions
  const l = 46, t = 30;
  const s = Math.min(h / 64, w / (2 * l + 8));
  return scene.add.nineslice(x + w / 2, y + h / 2, "ui_bar", undefined, w / s, h / s, l, l, t, t).setScale(s);
}


/**
 * v0.10.6: shared inner-card style for boxes drawn inside modals and panels (shop offers, lives offers,
 * pass cells, pills...). A thin crafted antique-gold frame with bevelled rails, a dark inner lip and small
 * corner studs over a subtle plum gradient with leather grain. Lighter than the outer modal frame.
 * x/y = top-left. Rendered as a nine-slice so corners never stretch.
 */
export interface InnerCardOpts {
  /** Accent colour of the corner studs and inner glow line (default amethyst). */
  accent?: number;
  /** Frame emphasis: "normal" gold, "highlight" brighter gold (badged / claimable), "muted" dimmed (locked). */
  tone?: "normal" | "highlight" | "muted";
  alpha?: number;
  /** "pill" draws fully rounded capsule ends (for gold pills, badges and progress tracks). */
  shape?: "card" | "pill";
  /** Override the plum fill (e.g. badge colours). */
  fill?: number;
}

const INNER_ORNATE_SCALE = 0.2;
const INNER_ORNATE_CORNER = 210;
const INNER_CARD_SLICE = 18; // logical px of corner kept unstretched
const INNER_CARD_RES = 3;

function innerCardTexture(scene: Phaser.Scene, accent: number, tone: "normal" | "highlight" | "muted", pill = false, fillCol?: number): string {
  const key = "ui_inner_card_" + accent.toString(16) + "_" + tone + (pill ? "_pill" : "") + (fillCol !== undefined ? "_" + fillCol.toString(16) : "");
  if (scene.textures.exists(key)) return key;
  const L = 72, R = INNER_CARD_RES, S = L * R;
  const tex = scene.textures.createCanvas(key, S, S)!;
  const c = tex.getContext();
  c.scale(R, R);
  const hex = (n: number, a = 1) => "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  const dim = tone === "muted" ? 0.55 : 1;
  const K = pill ? 2.4 : 1; // capsule ends: corner radius grows with the slice
  const rr = (x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r * K, w / 2, h / 2)); };

  // drop shadow
  c.save();
  c.shadowColor = "rgba(0,0,0,0.55)"; c.shadowBlur = 3; c.shadowOffsetY = 1.5;
  rr(1.5, 1.5, L - 3, L - 3.5, 7); c.fillStyle = "rgba(0,0,0,0.6)"; c.fill();
  c.restore();

  // dark outer rim
  rr(1, 1, L - 2, L - 2.5, 7);
  c.fillStyle = "rgba(18,10,6,0.95)"; c.fill();

  // bevelled gold band (lit from the top)
  const gold = c.createLinearGradient(0, 1.5, 0, L - 2);
  if (tone === "highlight") {
    gold.addColorStop(0, "#fff6cf"); gold.addColorStop(0.25, "#ffd978"); gold.addColorStop(0.55, "#d29a33"); gold.addColorStop(0.8, "#f0c25a"); gold.addColorStop(1, "#7a5012");
  } else {
    gold.addColorStop(0, "#fbe6a6"); gold.addColorStop(0.25, "#e2b558"); gold.addColorStop(0.55, "#b07f2a"); gold.addColorStop(0.8, "#d3a148"); gold.addColorStop(1, "#5e3c0c");
  }
  rr(1.8, 1.8, L - 3.6, L - 4.1, 6.4);
  c.globalAlpha = dim; c.fillStyle = gold; c.fill(); c.globalAlpha = 1;

  // engraved groove in the gold band
  rr(3.1, 3.1, L - 6.2, L - 6.7, 5.2);
  c.lineWidth = 0.45; c.strokeStyle = "rgba(60,34,6," + 0.55 * dim + ")"; c.stroke();

  // dark inner lip
  rr(4.4, 4.4, L - 8.8, L - 9.3, 4.2);
  c.fillStyle = "#0b0614"; c.fill();

  // plum gradient fill with a faint accent glow toward the top
  const fill = c.createLinearGradient(0, 5, 0, L - 6);
  if (fillCol !== undefined) {
    const lite = (n: number, f: number) => "rgb(" + Math.min(255, Math.round(((n >> 16) & 255) * f)) + "," + Math.min(255, Math.round(((n >> 8) & 255) * f)) + "," + Math.min(255, Math.round((n & 255) * f)) + ")";
    fill.addColorStop(0, lite(fillCol, 1.25)); fill.addColorStop(0.5, lite(fillCol, 1)); fill.addColorStop(1, lite(fillCol, 0.62));
  } else {
    fill.addColorStop(0, "#2a1a49"); fill.addColorStop(0.45, "#1c1033"); fill.addColorStop(1, "#110a22");
  }
  rr(5.2, 5.2, L - 10.4, L - 10.9, 3.6);
  c.fillStyle = fill; c.fill();
  c.save();
  rr(5.2, 5.2, L - 10.4, L - 10.9, 3.6); c.clip();
  const glow = c.createRadialGradient(L / 2, 6, 2, L / 2, 6, L * 0.7);
  glow.addColorStop(0, hex(accent, 0.16)); glow.addColorStop(1, hex(accent, 0));
  c.fillStyle = glow; c.fillRect(0, 0, L, L);
  // leather grain
  let seed = 1337;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * L, y = rnd() * L, a = rnd();
    c.fillStyle = a > 0.5 ? "rgba(255,230,255,0.035)" : "rgba(0,0,0,0.07)";
    c.fillRect(x, y, 0.6 + rnd() * 1.2, 0.5);
  }
  // inner vignette
  const vg = c.createRadialGradient(L / 2, L / 2, L * 0.25, L / 2, L / 2, L * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.35)");
  c.fillStyle = vg; c.fillRect(0, 0, L, L);
  c.restore();

  // thin inner accent line just inside the lip
  rr(5.6, 5.6, L - 11.2, L - 11.7, 3.3);
  c.lineWidth = 0.6; c.strokeStyle = hex(accent, 0.38 * dim); c.stroke();
  // hairline gold highlight along the top inner edge of the fill
  c.beginPath(); c.moveTo(10, 6.2); c.lineTo(L - 10, 6.2);
  c.lineWidth = 0.5; c.strokeStyle = "rgba(255,226,150," + 0.22 * dim + ")"; c.stroke();

  // corner studs: small diamond gems set into the gold band
  const stud = (x: number, y: number) => {
    c.save(); c.translate(x, y); c.rotate(Math.PI / 4);
    c.fillStyle = "rgba(20,10,4,0.9)"; c.fillRect(-2.3, -2.3, 4.6, 4.6);
    const g = c.createLinearGradient(-1.6, -1.6, 1.6, 1.6);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, hex(accent, 1)); g.addColorStop(1, hex(accent, 0.55));
    c.globalAlpha = dim; c.fillStyle = g; c.fillRect(-1.6, -1.6, 3.2, 3.2); c.globalAlpha = 1;
    c.lineWidth = 0.5; c.strokeStyle = "rgba(255,236,180," + 0.9 * dim + ")"; c.strokeRect(-2.1, -2.1, 4.2, 4.2);
    c.restore();
  };
  const k = 4.0;
  if (!pill) {
  stud(k, k); stud(L - k, k); stud(k, L - k - 0.5); stud(L - k, L - k - 0.5);
  }

  tex.refresh();
  return key;
}


/**
 * v0.10.6 v2: painted capsule. The carved gold rail of the ornate inner-card art is wrapped around a
 * rounded pill (sampled by distance to the capsule edge), over the same recessed leather interior.
 */
const leatherCache = new WeakMap<Phaser.Textures.TextureManager, Uint8ClampedArray>();
function continuousLeather(scene: Phaser.Scene): Uint8ClampedArray {
  const cached = leatherCache.get(scene.textures);
  if (cached) return cached;
  const lc = document.createElement("canvas");
  lc.width = 512; lc.height = 512;
  const lctx = lc.getContext("2d", { willReadFrequently: true })!;
  lctx.fillStyle = "#1c1230";
  lctx.fillRect(0, 0, 512, 512);
  if (scene.textures.exists("ui_frame_leather")) {
    lctx.drawImage(scene.textures.get("ui_frame_leather").getSourceImage() as HTMLImageElement, 0, 0, 512, 512);
  }
  const data = lctx.getImageData(0, 0, 512, 512).data;
  leatherCache.set(scene.textures, data);
  return data;
}

function paintedPillTexture(scene: Phaser.Scene, w: number, h: number, fill?: number): string {
  const res = 3;
  const key = "ui_pill_painted_" + Math.round(w * 4) + "x" + Math.round(h * 4) + (fill !== undefined ? "_" + fill.toString(16) : "");
  if (scene.textures.exists(key)) return key;
  const srcImg = scene.textures.get("ui_inner_ornate").getSourceImage() as HTMLImageElement;
  const SW = srcImg.width, SH = srcImg.height;
  const sc = document.createElement("canvas");
  sc.width = SW; sc.height = SH;
  const sctx = sc.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(srcImg, 0, 0);
  const src = sctx.getImageData(0, 0, SW, SH).data;
  const leather = continuousLeather(scene);
  const W = Math.max(2, Math.round(w * res)), H = Math.max(2, Math.round(h * res));
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const out = ctx.createImageData(W, H);
  const o = out.data;
  const R = h / 2;
  const band = Math.min(4.6, h * 0.24);
  const RAIL0 = 6, RAIL = 30; // source rows spanning the painted rail and its dark inner lip
  const sample = (sx: number, sy: number, dst: number) => {
    sx = Math.max(0, Math.min(SW - 1.001, sx)); sy = Math.max(0, Math.min(SH - 1.001, sy));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const i00 = (y0 * SW + x0) * 4, i10 = i00 + 4, i01 = i00 + SW * 4, i11 = i01 + 4;
    for (let k = 0; k < 3; k++) {
      const top = src[i00 + k] * (1 - fx) + src[i10 + k] * fx;
      const bot = src[i01 + k] * (1 - fx) + src[i11 + k] * fx;
      o[dst + k] = top * (1 - fy) + bot * fy;
    }
  };
  const fr = fill !== undefined ? (fill >> 16) & 255 : 0, fg = fill !== undefined ? (fill >> 8) & 255 : 0, fb = fill !== undefined ? fill & 255 : 0;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const x = (px + 0.5) / res, y = (py + 0.5) / res;
      const cx = Math.max(R, Math.min(w - R, x));
      const d = R - Math.hypot(x - cx, y - R); // distance inside the capsule edge
      const dst = (py * W + px) * 4;
      let u: number;
      const straight = Math.max(0, w - 2 * R);
      if (x >= R && x <= w - R) u = x - R;
      else if (x > w - R) u = straight + Math.abs(Math.atan2(y - R, x - (w - R))) * R;
      else u = straight + Math.abs(Math.atan2(y - R, R - x)) * R;
      const depth = Math.max(0, Math.min(1, d / band));
      let sx = 300 + (u / band) * RAIL;
      sx = 230 + ((((sx - 230) % 460) + 460) % 460);
      sample(sx, RAIL0 + depth * RAIL, dst);
      const t = Math.max(0, Math.min(1, (d - band) * res + 0.5));
      if (t > 0) {
        const lx = Math.min(511, Math.floor(px / W * 512)), ly = Math.min(511, Math.floor(py / H * 512));
        const li = (ly * 512 + lx) * 4;
        let lr = leather[li], lg = leather[li + 1], lb = leather[li + 2];
        if (fill !== undefined) {
          const lum = (lr + lg + lb) / 3 / 30;
          lr = Math.min(255, fr * lum); lg = Math.min(255, fg * lum); lb = Math.min(255, fb * lum);
        }
        o[dst] = o[dst] * (1 - t) + lr * t;
        o[dst + 1] = o[dst + 1] * (1 - t) + lg * t;
        o[dst + 2] = o[dst + 2] * (1 - t) + lb * t;
      }
      o[dst + 3] = Math.max(0, Math.min(1, d * res + 0.5)) * 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  tex.refresh();
  return key;
}

export function innerCard(scene: Phaser.Scene, x: number, y: number, w: number, h: number, o: InnerCardOpts = {}) {
  const tone = o.tone ?? "normal";
  const pill = o.shape === "pill";
  if (pill && scene.textures.exists("ui_inner_ornate")) {
    const img = scene.add.image(x + w / 2, y + h / 2, paintedPillTexture(scene, w, h, o.fill)).setDisplaySize(w, h);
    if (tone === "highlight" && o.fill === undefined) img.setTint(0xfff4d6);
    if (tone === "muted") { img.setTint(0x8a8296); img.setAlpha(0.85); }
    if (o.alpha !== undefined) img.setAlpha(o.alpha);
    return img as unknown as Phaser.GameObjects.NineSlice;
  }
  if (!pill && o.fill === undefined && scene.textures.exists("ui_inner_ornate")) {
    // Painted ornate card: carved gold edge, amethyst corner brackets, recessed leather.
    let s = INNER_ORNATE_SCALE;
    s = Math.min(s, (w * 0.40) / INNER_ORNATE_CORNER, (h * 0.40) / INNER_ORNATE_CORNER);
    const img = tiledFrame(scene, { key: "ui_inner_ornate", corner: INNER_ORNATE_CORNER, tile: 200, rail: 50 }, x, y, w, h, s);
    if (tone === "highlight") img.setTint(0xfff4d6);
    if (tone === "muted") { img.setTint(0x8a8296); img.setAlpha(0.85); }
    if (o.accent !== undefined && o.accent !== 0x9b5cff && tone !== "muted") img.setTint(0xfff0c8);
    if (o.alpha !== undefined) img.setAlpha(o.alpha);
    return img as unknown as Phaser.GameObjects.NineSlice;
  }
  const key = innerCardTexture(scene, o.accent ?? 0x9b5cff, tone, pill, o.fill);
  const L = INNER_CARD_SLICE;
  // shrink the corner art on small boxes so corners never overlap; pills scale corners to the height so the ends stay round
  const s = pill ? Math.min(1, h / (2 * L), w / (2 * L + 2)) : Math.min(1, w / (2 * L + 6), h / (2 * L + 4));
  const n = scene.add.nineslice(x + w / 2, y + h / 2, key, undefined, (w / s) * INNER_CARD_RES, (h / s) * INNER_CARD_RES, L * INNER_CARD_RES, L * INNER_CARD_RES, L * INNER_CARD_RES, L * INNER_CARD_RES).setScale(s / INNER_CARD_RES);
  if (o.alpha !== undefined) n.setAlpha(o.alpha);
  return n;
}

export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, kind: "gold" | "purple" | "red" = "gold", size = 20) {
  const c = scene.add.container(x, y);
  const key = kind === "gold" ? "btn_gold" : "btn_purple";
  const th = kind === "gold" ? 97 : 91;
  const s = h / th;
  const shadow = scene.add.nineslice(2, 4, key, undefined, w / s, th, 46, 46, 0, 0).setScale(s).setTintFill(0x000000).setAlpha(0.4);
  const bg = scene.add.nineslice(0, 0, key, undefined, w / s, th, 46, 46, 0, 0).setScale(s);
  if (kind === "red") bg.setTint(0xff8a80);
  const shine = scene.add.nineslice(0, 0, key, undefined, w / s, th, 46, 46, 0, 0).setScale(s).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  // The painted button face sits slightly above the texture centre because of its lower bevel.
  const faceY = h * (kind === "gold" ? (47 / 97 - 0.5) : (43.5 / 91 - 0.5));
  const t = alignInk(text(scene, 0, faceY, label, size, { color: kind === "gold" ? "#3a2104" : "#fff4e0", stroke: kind === "gold" ? "#ffe9b0" : "#1a0b2e", strokeThickness: 2.5 }));
  if (t.width > w - 30) t.setScale((w - 30) / t.width);
  c.add([shadow, bg, shine, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { scene.tweens.add({ targets: c, scale: 0.92, duration: 70, yoyo: true }); shine.setAlpha(0.35); scene.tweens.add({ targets: shine, alpha: 0, duration: 250 }); });
  c.on("pointerup", () => { sfx.unlock(); sfx.click(); onClick(); });
  return c;
}


type XY = [number, number];
type ForgedKind = "pause" | "gear" | "back" | "sword" | "menu";

/** Cached high-resolution metalwork; coordinates match the original 16-unit icon radius. */
function forgedIcon(scene: Phaser.Scene, kind: ForgedKind): string {
  const key = "hud_forged_" + kind;
  if (scene.textures.exists(key)) return key;
  const SIZE = 384, EXTENT = 36.8, K = SIZE / EXTENT;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(K, K);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const trace = (pts: XY[], close = true) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (close) ctx.closePath();
  };
  const fill = (pts: XY[], color: string | CanvasGradient) => { trace(pts); ctx.fillStyle = color; ctx.fill(); };
  const line = (pts: XY[], color: string | CanvasGradient, width: number) => {
    trace(pts, false); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  const circle = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
  const gold = (top = -11, bottom = 11) => {
    const g = ctx.createLinearGradient(-5, top, 5, bottom);
    g.addColorStop(0, "#fff0c2");
    g.addColorStop(0.16, "#f1cb78");
    g.addColorStop(0.36, "#e6b85c");
    g.addColorStop(0.52, "#b98532");
    g.addColorStop(0.64, "#d9a64b");
    g.addColorStop(0.84, "#9e6d22");
    g.addColorStop(1, "#4a2e0b");
    return g;
  };
  const polar = (r: number, a: number): XY => [Math.cos(a) * r, Math.sin(a) * r];

  // Replace the decorative star and laurel behind control glyphs with a dark recessed interior.
  // The original painted frame and its inward-pointing ornaments remain visible.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 12.45, 0, Math.PI * 2);
  ctx.clip();
  const interior = ctx.createRadialGradient(-3, -4, 0, -3, -4, 17);
  interior.addColorStop(0, "#2b1d3d");
  interior.addColorStop(0.55, "#1b122b");
  interior.addColorStop(1, "#0b0916");
  ctx.fillStyle = interior;
  ctx.fillRect(-13, -13, 26, 26);
  ctx.restore();

  // Restore the frame's top and bottom gold points over the recessed interior.
  const source = scene.textures.get("iconbtn").getSourceImage() as CanvasImageSource;
  const ornaments: XY[][] = [
    [[0, -10.95], [1.65, -13], [-1.65, -13]],
    [[0, 11.45], [2.1, 13], [-2.1, 13]],
  ];
  for (const pts of ornaments) {
    ctx.save();
    trace(pts); ctx.clip();
    ctx.drawImage(source, -EXTENT / 2, -EXTENT / 2, EXTENT, EXTENT);
    ctx.restore();
  }

  const forge = (pts: XY[]) => {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.95)";
    ctx.shadowBlur = 1.25 * K;
    ctx.shadowOffsetX = 0.35 * K;
    ctx.shadowOffsetY = 0.85 * K;
    trace(pts);
    ctx.strokeStyle = "#160c08";
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.fillStyle = "#4a2e0b";
    ctx.fill();
    ctx.restore();

    // Extruded lower edge gives the metal a little physical depth.
    ctx.save();
    ctx.translate(0.12, 0.48);
    fill(pts, "#5b370f");
    ctx.restore();
    fill(pts, gold());

    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    const sign = area >= 0 ? 1 : -1;
    ctx.save();
    trace(pts); ctx.clip();
    ctx.lineCap = "butt";
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const nx = sign * dy / len, ny = -sign * dx / len;
      const light = -0.45 * nx - 0.89 * ny;
      const color = light > 0.45 ? "#fff0c2" : light > 0 ? "#efc875" : light > -0.45 ? "#9e6d22" : "#4a2e0b";
      line([a, b], color, 1.35);
    }
    ctx.restore();
  };

  if (kind === "pause") {
    for (const cx of [-4.85, 4.85]) {
      const p = (pts: XY[]): XY[] => pts.map(([x, y]) => [x + cx, y]);
      // Gothic pillar: pointed cap, projecting capitals, tapered shaft and stepped plinth.
      forge(p([
        [0, -10.7], [1.65, -8.65], [3.35, -7.85], [3.35, -6.45],
        [2.35, -5.55], [2.65, 5.65], [3.35, 6.35], [3.35, 7.55],
        [3.65, 8.15], [3.65, 9.65], [2.9, 10.15], [-2.9, 10.15],
        [-3.65, 9.65], [-3.65, 8.15], [-3.35, 7.55], [-3.35, 6.35],
        [-2.65, 5.65], [-2.35, -5.55], [-3.35, -6.45], [-3.35, -7.85], [-1.65, -8.65]
      ]));
      fill(p([[0, -9.8], [0, 5.65], [-1.65, 5.65], [-1.5, -5.55]]), gold(-10, 10));
      fill(p([[0, -9.8], [2.45, -7.5], [1.5, -5.55], [1.8, 5.65], [0, 5.65]]), "#a8752b");
      line(p([[-0.25, -4.9], [-0.25, 4.9]]), "#ffe6a6", 0.48);
      forge(p([[-3.25, -7.75], [3.25, -7.75], [3.25, -6.65], [2.35, -5.65], [-2.35, -5.65], [-3.25, -6.65]]));
      forge(p([[-2.65, 5.65], [2.65, 5.65], [3.5, 7.0], [3.5, 8.05], [-3.5, 8.05], [-3.5, 7.0]]));
      line(p([[-2.8, 9.2], [2.8, 9.2]]), "#6f4615", 0.45);
      // Small engraved diamond on each shaft.
      fill(p([[0, -1.65], [1.05, 0], [0, 1.65], [-1.05, 0]]), "#4a2e0b");
      fill(p([[0, -1.1], [0.55, 0], [0, 0.8], [-0.55, 0]]), "#e6b85c");
    }
  } else if (kind === "gear") {
    const pts: XY[] = [];
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 4;
      const tooth: XY[] = [[8.45, -22.5], [8.45, -15], [10.65, -10.5], [11.25, -7.5], [11.25, 7.5], [10.65, 10.5], [8.45, 15], [8.45, 22.5]];
      for (const [r, deg] of tooth) pts.push(polar(r, a + deg * Math.PI / 180));
    }
    forge(pts);
    // Embossed outer ring and recessed arcane channels.
    circle(0, 0, 7.25);
    ctx.fillStyle = "#3b250e"; ctx.fill();
    circle(0, 0, 6.65);
    const ring = ctx.createLinearGradient(-6, -7, 6, 7);
    ring.addColorStop(0, "#fff0c2"); ring.addColorStop(0.25, "#e6b85c");
    ring.addColorStop(0.55, "#9e6d22"); ring.addColorStop(0.78, "#d8aa50"); ring.addColorStop(1, "#4a2e0b");
    ctx.fillStyle = ring; ctx.fill();
    circle(0, 0, 5.25);
    const recess = ctx.createRadialGradient(0, 0, 1, 0, 0, 5.8);
    recess.addColorStop(0, "#39204f"); recess.addColorStop(0.65, "#190e27"); recess.addColorStop(1, "#0b0712");
    ctx.fillStyle = recess; ctx.fill();

    // Four forged spokes connect the hub to the rim.
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 4 + i * Math.PI / 2;
      const rot = (x: number, y: number): XY => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
      fill([rot(2.4, -1.4), rot(6.1, -1.95), rot(6.1, 1.95), rot(2.4, 1.4)], gold(-7, 7));
    }
    for (let i = 0; i < 8; i++) {
      const [x, y] = polar(7.75, -Math.PI / 2 + i * Math.PI / 4);
      circle(x, y, 0.43); ctx.fillStyle = "#5c390f"; ctx.fill();
      circle(x - 0.1, y - 0.12, 0.25); ctx.fillStyle = "#ffe9ae"; ctx.fill();
    }
    circle(0, 0, 3.65); ctx.fillStyle = "#160c08"; ctx.fill();
    circle(0, 0, 3.2); ctx.fillStyle = gold(-3.2, 3.2); ctx.fill();
    circle(0, 0, 2.4); ctx.fillStyle = "#25102f"; ctx.fill();

    ctx.save();
    ctx.shadowColor = "#b45cff"; ctx.shadowBlur = 1.6 * K;
    const gem: XY[] = [[0, -2.35], [1.85, -0.65], [1.45, 1.4], [0, 2.35], [-1.45, 1.4], [-1.85, -0.65]];
    fill(gem, "#a855e8");
    ctx.restore();
    fill([[0, -2.35], [1.85, -0.65], [0, 0]], "#d9a0ff");
    fill([[0, -2.35], [0, 0], [-1.85, -0.65]], "#f0c9ff");
    fill([[-1.85, -0.65], [0, 0], [-1.45, 1.4]], "#a34cde");
    fill([[-1.45, 1.4], [0, 0], [0, 2.35]], "#67239e");
    fill([[0, 2.35], [0, 0], [1.45, 1.4]], "#48166f");
    fill([[1.45, 1.4], [0, 0], [1.85, -0.65]], "#8538c4");
  } else if (kind === "back") {
    // A broad medieval arrow with a split, spear-like tail.
    forge([
      [-10.7, 0], [-0.65, -9.65], [0.25, -9.25], [-0.15, -3.55],
      [6.65, -3.15], [9.75, -5.05], [8.65, 0], [9.75, 5.05],
      [6.65, 3.15], [-0.15, 3.55], [0.25, 9.25], [-0.65, 9.65]
    ]);
    fill([[-9.8, 0], [-0.65, -8.65], [-0.85, 0]], "#f0ca78");
    fill([[-9.8, 0], [-0.85, 0], [-0.65, 8.65]], "#a57227");
    fill([[-0.85, -2.65], [7.0, -2.35], [8.65, -3.55], [7.85, 0], [-0.85, 0]], gold(-5, 5));
    fill([[-0.85, 0], [7.85, 0], [8.65, 3.55], [7.0, 2.35], [-0.85, 2.65]], "#9e6d22");
    line([[-9.65, 0], [7.65, 0]], "#ffe9b0", 0.48);
    line([[-0.65, -8.5], [-0.9, -3.1]], "#fff0c2", 0.45);
  } else if (kind === "sword") {
    forge([[0, -11.5], [2.2, -7.8], [1.7, 3.8], [-1.7, 3.8], [-2.2, -7.8]]);
    line([[0, -10.5], [0, 3.8]], "#fff0c2", 0.55);
    forge([[-1.3, 4.5], [1.3, 4.5], [1.3, 9.5], [0, 11], [-1.3, 9.5]]);
    forge([[-7.2, 2.2], [-4.8, 3.5], [4.8, 3.5], [7.2, 2.2], [6.2, 5.6], [-6.2, 5.6]]);
  } else {
    for (const y of [-6.5, 0, 6.5]) {
      forge([[-9, y], [-6.5, y - 1.8], [6.5, y - 1.8], [9, y], [6.5, y + 1.8], [-6.5, y + 1.8]]);
    }
  }

  const tex = scene.textures.addCanvas(key, canvas)!;
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

/** Round painted gold icon button. draw() paints a vector icon at the origin, or pass an image key. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, r: number, draw: ((g: Phaser.GameObjects.Graphics) => void) | string, onClick: () => void) {
  const c = scene.add.container(x, y);
  const bg = scene.add.image(0, 0, "iconbtn").setDisplaySize(r * 2.3, r * 2.3);
  let icon: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;
  const forged = typeof draw === "string" ? undefined : forgedKinds.get(draw);
  if (typeof draw === "string") icon = scene.add.image(0, 0, draw).setDisplaySize(r * 1.5, r * 1.5);
  else if (forged) icon = scene.add.image(0, 0, forgedIcon(scene, forged)).setDisplaySize(r * 2.3, r * 2.3);
  else { icon = scene.add.graphics(); draw(icon as Phaser.GameObjects.Graphics); icon.setScale(r / 16); }
  c.add([bg, icon]);
  c.setSize(r * 2.3, r * 2.3);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => scene.tweens.add({ targets: c, scale: 0.88, duration: 70, yoyo: true }));
  c.on("pointerup", () => { sfx.unlock(); sfx.click(); onClick(); });
  (c as any).icon = icon;
  return c;
}

export function drawSpeaker(g: Phaser.GameObjects.Graphics, on: boolean) {
  g.clear();
  g.fillStyle(0xf7e7c0, 1);
  g.fillRect(-8, -4, 5, 8);
  g.fillTriangle(-4, -4, 3, -9, 3, 9);
  g.fillTriangle(-4, -4, 3, 9, -4, 4);
  g.lineStyle(2, 0xf7e7c0, 1);
  if (on) { g.beginPath(); g.arc(4, 0, 5, -0.9, 0.9); g.strokePath(); g.beginPath(); g.arc(4, 0, 9, -0.9, 0.9); g.strokePath(); }
  else { g.lineStyle(2.5, 0xff6b6b, 1); g.lineBetween(5, -6, 13, 6); g.lineBetween(13, -6, 5, 6); }
}
export function drawNote(g: Phaser.GameObjects.Graphics, on: boolean) {
  g.clear();
  g.fillStyle(0xf7e7c0, 1);
  g.fillEllipse(-4, 6, 8, 6); g.fillEllipse(6, 4, 8, 6);
  g.fillRect(-1, -8, 2, 14); g.fillRect(9, -10, 2, 14);
  g.fillPoints([{ x: -1, y: -8 }, { x: 11, y: -10 }, { x: 11, y: -6 }, { x: -1, y: -4 }], true);
  if (!on) { g.lineStyle(2.5, 0xff6b6b, 1); g.lineBetween(-10, -10, 12, 12); }
}
export function drawBars(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf7e7c0, 1);
  for (const y of [-6, 0, 6]) g.fillRoundedRect(-8, y - 1.5, 16, 3, 1.5);
}
/** Pause symbol: two forged gothic pillars. */
export function drawPause(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(GOLD, 1);
  g.fillRect(-7.5, -8, 5.5, 16);
  g.fillRect(2, -8, 5.5, 16);
}
export function drawBack(g: Phaser.GameObjects.Graphics) {
  g.lineStyle(3, 0xf7e7c0, 1);
  g.beginPath(); g.moveTo(3, -7); g.lineTo(-4, 0); g.lineTo(3, 7); g.strokePath();
}
export function drawSword(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf7e7c0, 1);
  g.fillPoints([{ x: -1.5, y: -10 }, { x: 1.5, y: -10 }, { x: 1.5, y: 4 }, { x: -1.5, y: 4 }], true);
  g.fillTriangle(-1.5, -10, 1.5, -10, 0, -13);
  g.fillRect(-6, 4, 12, 2.5); g.fillRect(-1.2, 6.5, 2.4, 5);
}


const forgedKinds = new Map<(g: Phaser.GameObjects.Graphics) => void, ForgedKind>([
  [drawPause, "pause"], [drawGear, "gear"], [drawBack, "back"], [drawSword, "sword"], [drawBars, "menu"],
]);

/** Dim overlay + painted modal frame; returns the container and inner rect. */
export function modal(scene: Phaser.Scene, W: number, H: number, pw: number, ph: number, layer?: Phaser.GameObjects.Layer) {
  const c = scene.add.container(0, 0);
  layer?.add(c);
  sfx.play("whoosh", { vol: 0.22, rate: 1.4 });
  const dim = scene.add.rectangle(W / 2, H / 2, W + 300, H + 300, 0x05030c, 0.72).setInteractive();
  const px = (W - pw) / 2, py = (H - ph) / 2;
  const fr = panel(scene, px, py, pw, ph, "panel");
  c.add([dim, fr]);
  // Every label placed in a modal is aligned by its visible glyphs.
  const add = c.add.bind(c);
  c.add = ((child: Phaser.GameObjects.GameObject | Phaser.GameObjects.GameObject[]) => {
    const result = add(child as Phaser.GameObjects.GameObject[]);
    for (const o of Array.isArray(child) ? child : [child]) {
      if (o instanceof Phaser.GameObjects.Text) alignInk(o);
      else if (o instanceof Phaser.GameObjects.Container) alignContainerText(o);
    }
    return result;
  }) as typeof c.add;
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 200 });
  fr.setScale(fr.scaleX * 0.85);
  scene.tweens.add({ targets: fr, scale: fr.scaleX / 0.85, duration: 320, ease: "Back.out" });
  return { c, px, py, close: (cb?: () => void) => scene.tweens.add({ targets: c, alpha: 0, duration: 160, onComplete: () => { c.destroy(); cb?.(); } }) };
}

export function drawGear(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf7e7c0, 1);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.fillCircle(Math.cos(a) * 9, Math.sin(a) * 9, 2.6); }
  g.fillCircle(0, 0, 8.2);
  g.fillStyle(0x2a1a48, 1).fillCircle(0, 0, 3.6);
}

/** Gold coin icon texture ("coin_ui"), shared by the map and Heroes screens. */
export function ensureCoin(scene: Phaser.Scene) {
  if (scene.textures.exists("coin_ui")) return;
  const g = scene.make.graphics({}, false);
  g.fillStyle(0x7a4a08, 1).fillCircle(32, 34, 28);
  g.fillStyle(0xe0a020, 1).fillCircle(32, 31, 28);
  g.fillStyle(0xffd76a, 1).fillCircle(32, 29, 23);
  g.lineStyle(3, 0xb87a10, 1).strokeCircle(32, 30, 19);
  g.fillStyle(0xfff2b0, 0.9).fillEllipse(24, 20, 14, 8);
  g.fillStyle(0xb87a10, 1).fillRect(29, 19, 6, 22); g.fillRect(24, 24, 16, 4); g.fillRect(24, 32, 16, 4);
  g.generateTexture("coin_ui", 64, 64); g.destroy();
}

/**
 * v0.7.2: circular crop of a square portrait, pre-baked to a canvas texture (no masks, so it scrolls and scales
 * with its container). Cached per source key.
 */
export function circleTexture(scene: Phaser.Scene, key: string): string {
  const out = key + "__circle";
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const size = 256;
  const c = document.createElement("canvas"); c.width = size; c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  // cover-fit the source into the square
  const sw = src.width, sh = src.height, s = Math.max(size / sw, size / sh);
  ctx.drawImage(src, (size - sw * s) / 2, (size - sh * s) / 2, sw * s, sh * s);
  scene.textures.addCanvas(out, c);
  return out;
}
