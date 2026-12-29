import Phaser from "phaser";
import { LayeredChapterDef, LayeredWaterfallDef, LAYERED_CHAPTERS } from "../data/layeredCh1";
import { LAYERED_CH2 } from "../data/layeredCh2";
import { LAYERED_CH3 } from "../data/layeredCh3";
import { LAYERED_CH4 } from "../data/layeredCh4";

interface SwaySprite { img: Phaser.GameObjects.Image; y: number; s0x: number; s0y: number; ph: number; sp: number; }
interface SpinSprite { img: Phaser.GameObjects.Image; y: number; degPerSec: number; }
interface GlowSprite { img: Phaser.GameObjects.Image; y: number; aMin: number; aMax: number; sp: number; ph: number; }
interface RiverGlint {
  img: Phaser.GameObjects.Image;
  t0: number;
  sp: number;
  lane: number;
  yMin: number;
  yMax: number;
  pts: Phaser.Math.Vector2[];
  kind: "ribbon" | "sparkle";
  twSp: number;
  twPh: number;
  baseAlpha: number;
}
interface WfParticle { img: Phaser.GameObjects.Image; x0: number; y0: number; h: number; sp: number; ph: number; kind: "streak" | "mist"; }

export interface LayeredMapHandle {
  WH: number;
  bg: { x: number; y: number; width: number; height: number; scaleX: number };
  roadPts: Phaser.Math.Vector2[];
  nodePts: Phaser.Math.Vector2[];
  update(time: number, delta: number, scrollY: number, viewH: number): void;
}

const ALL_LAYERED_CHAPTERS: Record<number, LayeredChapterDef> = { ...LAYERED_CHAPTERS, 2: LAYERED_CH2, 3: LAYERED_CH3, 4: LAYERED_CH4 };
export function getLayeredChapter(chapter: number): LayeredChapterDef | undefined {
  return ALL_LAYERED_CHAPTERS[chapter];
}

export function preloadLayeredChapter(scene: Phaser.Scene, activeChapter: number) {
  for (const [chStr, def] of Object.entries(ALL_LAYERED_CHAPTERS)) {
    const ch = Number(chStr);
    if (ch === activeChapter) continue;
    for (const k of def.baseStrips) if (scene.textures.exists(k)) scene.textures.remove(k);
    const seen = new Set<string>();
    for (const p of def.props) {
      const tk = def.propPrefix + p.key;
      if (!seen.has(tk)) { seen.add(tk); if (scene.textures.exists(tk)) scene.textures.remove(tk); }
    }
  }
  const def = ALL_LAYERED_CHAPTERS[activeChapter];
  if (!def) return;
  for (const k of def.baseStrips) {
    if (!scene.textures.exists(k)) scene.load.image(k, "assets/v2/" + k + ".webp");
  }
  const seen = new Set<string>();
  for (const p of def.props) {
    const tk = def.propPrefix + p.key;
    if (seen.has(tk)) continue;
    seen.add(tk);
    if (!scene.textures.exists(tk)) scene.load.image(tk, "assets/v2/ch1_props/" + p.key + ".webp");
  }
}

function ensureLayeredFxTextures(scene: Phaser.Scene) {
  const mk = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const cv = scene.textures.createCanvas(key, w, h); if (!cv) return;
    draw(cv.getContext()); cv.refresh();
  };
  // Elongated translucent flowing water caustic shimmer ribbon
  mk("lm_river_glint", 96, 20, (ctx) => {
    const g = ctx.createLinearGradient(0, 10, 96, 10);
    g.addColorStop(0, "rgba(180, 245, 255, 0)");
    g.addColorStop(0.28, "rgba(215, 252, 255, 0.55)");
    g.addColorStop(0.5, "rgba(255, 255, 245, 0.92)");
    g.addColorStop(0.72, "rgba(215, 252, 255, 0.55)");
    g.addColorStop(1, "rgba(180, 245, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(48, 10, 44, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Crisp 4-point warm-white & golden sunlit diamond water sparkle
  mk("lm_sun_glint", 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0.5, 16, 16, 14);
    g.addColorStop(0, "rgba(255, 255, 245, 1)");
    g.addColorStop(0.25, "rgba(255, 246, 205, 0.85)");
    g.addColorStop(0.6, "rgba(195, 246, 255, 0.25)");
    g.addColorStop(1, "rgba(195, 246, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    // Crisp 4-point starlight rays
    ctx.fillStyle = "rgba(255, 254, 238, 0.95)";
    ctx.beginPath();
    ctx.moveTo(16, 2); ctx.lineTo(18, 14); ctx.lineTo(30, 16); ctx.lineTo(18, 18);
    ctx.lineTo(16, 30); ctx.lineTo(14, 18); ctx.lineTo(2, 16); ctx.lineTo(14, 14);
    ctx.closePath();
    ctx.fill();
  });
  // Silky falling waterfall streak
  mk("lm_wf_streak", 16, 56, (ctx) => {
    const g = ctx.createLinearGradient(8, 0, 8, 56);
    g.addColorStop(0, "rgba(220, 252, 255, 0)");
    g.addColorStop(0.45, "rgba(240, 255, 255, 0.92)");
    g.addColorStop(1, "rgba(220, 252, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(8, 28, 4.2, 25, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Soft sunlit waterfall plunge pool mist
  mk("lm_wf_mist", 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(235, 253, 255, 0.56)");
    g.addColorStop(0.6, "rgba(205, 245, 255, 0.20)");
    g.addColorStop(1, "rgba(205, 245, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

export function createLayeredMap(scene: Phaser.Scene, def: LayeredChapterDef, W: number, H: number): LayeredMapHandle {
  ensureLayeredFxTextures(scene);

  const srcs = def.baseStrips.map((k) => scene.textures.get(k).getSourceImage() as HTMLImageElement);
  const srcW = srcs[0].width;
  const srcH = srcs.reduce((a, im) => a + im.height, 0);
  const bgS = W / srcW; // Fit full 768px painting cleanly to viewport width (zero horizontal cropping on any iPhone)
  const WH = Math.max(H, Math.ceil(srcH * bgS));

  // 1) Unified seamless 3-strip painted world map (depth 0)
  let y0 = Math.round(WH / 2 - (srcH * bgS) / 2);
  for (let i = 0; i < def.baseStrips.length; i++) {
    scene.add.image(W / 2, y0, def.baseStrips[i]).setOrigin(0.5, 0).setScale(bgS).setDepth(0);
    y0 += Math.round(srcs[i].height * bgS) - 1;
  }

  const bg = { x: W / 2, y: WH / 2, width: srcW, height: srcH, scaleX: bgS };
  const toWorld = ([nx, ny]: [number, number]) =>
    new Phaser.Math.Vector2(bg.x + (nx - 0.5) * bg.width * bgS, bg.y + (ny - 0.5) * bg.height * bgS);

  const roadPts = def.roadPoints.map(toWorld);
  const nodePts = def.nodePoints.map(toWorld);

  // 2) Flowing & glistening sunlit water FX (depth 1.5, strictly aligned to painted turquoise water)
  const riverGlints: RiverGlint[] = [];
  const addWaterShimmer = (
    normPts: [number, number][],
    ribbonCount: number,
    sparkleCount: number,
    speed: number,
    spread: number
  ) => {
    if (!normPts || normPts.length < 2) return;
    const wpts = normPts.map(toWorld);
    const ys = wpts.map((p) => p.y);
    const yMin = Math.min(...ys) - 80, yMax = Math.max(...ys) + 80;
    // (a) Flowing translucent current / caustic shimmer ribbons
    for (let i = 0; i < ribbonCount; i++) {
      const img = scene.add.image(0, 0, "lm_river_glint")
        .setDisplaySize((32 + (i % 3) * 14) * bgS, (7 + (i % 2) * 3) * bgS)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setDepth(1.5);
      riverGlints.push({
        img,
        t0: i / ribbonCount,
        sp: speed * (0.85 + (i % 4) * 0.1),
        lane: (((i * 37) % 100) / 100 - 0.5) * spread * bgS,
        yMin,
        yMax,
        pts: wpts,
        kind: "ribbon",
        twSp: 1.4 + (i % 3) * 0.4,
        twPh: i * 1.3,
        baseAlpha: 0.46,
      });
    }
    // (b) Twinkling sunlit diamond specular glints dancing on the flowing water
    for (let i = 0; i < sparkleCount; i++) {
      const sz = (11 + (i % 4) * 4) * bgS;
      const img = scene.add.image(0, 0, "lm_sun_glint")
        .setDisplaySize(sz, sz)
        .setTint(i % 3 === 0 ? 0xfff4c8 : 0xffffff)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0)
        .setDepth(1.8);
      riverGlints.push({
        img,
        t0: (i + 0.37) / sparkleCount,
        sp: speed * (0.55 + (i % 5) * 0.08),
        lane: (((i * 53 + 17) % 100) / 100 - 0.5) * spread * 1.15 * bgS,
        yMin,
        yMax,
        pts: wpts,
        kind: "sparkle",
        twSp: 2.6 + (i % 5) * 0.75,
        twPh: i * 2.17,
        baseAlpha: 0.92,
      });
    }
  };
  // Upper river (east of stone bridge), lower river (west of bridge past watermill), mountain stream (from waterfall plunge pool)
  if (def.chapter === 4) {
    // Clockwork Foundry channels carry molten slag, not blue water; animated in Ch4 ambient block below.
  } else if (def.chapter === 3) {
    // Webwood brooks are narrow: keep animated glints inside their painted banks.
    addWaterShimmer(def.riverPoints, 16, 28, 0.055, 16);
    if (def.riverLowerPoints?.length) addWaterShimmer(def.riverLowerPoints, 14, 26, 0.060, 14);
    addWaterShimmer(def.streamPoints, 12, 22, 0.078, 14);
    for (const water of def.extraWaterPoints ?? []) addWaterShimmer(water, 5, 9, 0.060, 18);
  } else {
    addWaterShimmer(def.riverPoints, 16, 28, 0.055, 52);
    if (def.riverLowerPoints?.length) addWaterShimmer(def.riverLowerPoints, 14, 26, 0.060, 56);
    addWaterShimmer(def.streamPoints, 12, 22, 0.078, 30);
  }

  // 3) Boss Citadel Aura (depth 2)
  const glows: GlowSprite[] = [];
  if (def.bossAura) {
    const bp = toWorld([def.bossAura.nx, def.bossAura.ny]);
    const sz = def.bossAura.r * bgS * 2;
    const aura = scene.add.image(bp.x, bp.y, "glow")
      .setDisplaySize(sz, sz)
      .setTint(def.bossAura.tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.28)
      .setDepth(2);
    glows.push({ img: aura, y: bp.y, aMin: 0.18, aMax: 0.42, sp: 1.25, ph: 0 });
  }

  // 4) Optional props (empty for unified Ch1 painting)
  const sways: SwaySprite[] = [];
  const spins: SpinSprite[] = [];
  const sortedProps = [...def.props].sort((a, b) => a.ny - b.ny);
  for (let i = 0; i < sortedProps.length; i++) {
    const p = sortedProps[i];
    const tk = def.propPrefix + p.key;
    if (!scene.textures.exists(tk)) continue;
    const wp = toWorld([p.nx, p.ny]);
    const src = scene.textures.get(tk).getSourceImage() as HTMLImageElement;
    const dw = p.w * bgS;
    const dh = dw * (src.height / Math.max(1, src.width));
    const depth = p.layer === "underRoad" ? 2 : p.layer === "overRoad" ? 9 : 4 + p.ny * 3;
    const im = scene.add.image(wp.x, wp.y, tk).setDisplaySize(dw, dh).setOrigin(0.5, p.oy ?? 0.78).setDepth(depth);
    if (p.flipX) im.setFlipX(true);
    if (p.angle) im.setAngle(p.angle);
    if (p.sway) sways.push({ img: im, y: wp.y, s0x: im.scaleX, s0y: im.scaleY, ph: i * 1.13, sp: 1.1 + (i % 5) * 0.16 });
    if (p.spinDegPerSec) spins.push({ img: im, y: wp.y, degPerSec: p.spinDegPerSec });
  }

  // 5) Waterfall cascading silky water streaks & sunlit plunge pool mist (depth 8)
  const wfParts: WfParticle[] = [];
  for (const wf of def.waterfalls) {
    const wp = toWorld([wf.nx, wf.ny]);
    const wh = wf.h * bgS;
    const ww = wf.w * bgS;
    for (let i = 0; i < 16; i++) {
      const xOff = (((i * 29) % 100) / 100 - 0.5) * ww * 0.85;
      const im = scene.add.image(wp.x + xOff, wp.y, "lm_wf_streak")
        .setDisplaySize((8 + (i % 3) * 3) * bgS, (42 + (i % 3) * 14) * bgS)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.55)
        .setDepth(8);
      wfParts.push({ img: im, x0: wp.x + xOff, y0: wp.y - wh * 0.48, h: wh * 0.94, sp: 0.52 + (i % 4) * 0.12, ph: i / 16, kind: "streak" });
    }
    for (let i = 0; i < 7; i++) {
      const xOff = (((i * 41) % 100) / 100 - 0.5) * ww * 1.35;
      const im = scene.add.image(wp.x + xOff, wp.y + wh * 0.48, "lm_wf_mist")
        .setDisplaySize((64 + (i % 3) * 20) * bgS, (52 + (i % 2) * 16) * bgS)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.32)
        .setDepth(8.2);
      wfParts.push({ img: im, x0: wp.x + xOff, y0: wp.y + wh * 0.48, h: 42 * bgS, sp: 0.24 + (i % 3) * 0.08, ph: i / 7, kind: "mist" });
    }
  }

  // 6) Flickering warm light halos aligned to painted windows, lanterns, runes, rose window & braziers (depth 8.5)
  for (let i = 0; i < def.glows.length; i++) {
    const g = def.glows[i];
    const gp = toWorld([g.nx, g.ny]);
    const sz = g.r * bgS * 2;
    const im = scene.add.image(gp.x, gp.y, "glow")
      .setDisplaySize(sz, sz)
      .setTint(g.tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(g.aMin)
      .setDepth(8.5);
    glows.push({ img: im, y: gp.y, aMin: g.aMin, aMax: g.aMax, sp: g.speed, ph: g.phase ?? i * 0.9 });
  }

  const update = (time: number, delta: number, scrollY: number, viewH: number) => {
    const t = time * 0.001;
    const dt = Math.min(delta, 50) * 0.001;
    const yLo = scrollY - 180;
    const yHi = scrollY + viewH + 180;

    for (let i = 0; i < sways.length; i++) {
      const s = sways[i];
      const vis = s.y >= yLo && s.y <= yHi;
      if (s.img.visible !== vis) s.img.setVisible(vis);
      if (!vis) continue;
      const w = Math.sin(t * s.sp + s.ph);
      s.img.setAngle(w * 1.45);
      s.img.setScale(s.s0x * (1 + w * 0.012), s.s0y * (1 - w * 0.008));
    }

    for (let i = 0; i < spins.length; i++) {
      const s = spins[i];
      const vis = s.y >= yLo && s.y <= yHi;
      if (s.img.visible !== vis) s.img.setVisible(vis);
      if (!vis) continue;
      s.img.angle = (s.img.angle + s.degPerSec * dt) % 360;
    }

    for (let i = 0; i < glows.length; i++) {
      const g = glows[i];
      const vis = g.y >= yLo && g.y <= yHi;
      if (g.img.visible !== vis) g.img.setVisible(vis);
      if (!vis) continue;
      const u = 0.5 + 0.5 * Math.sin(t * g.sp + g.ph);
      g.img.setAlpha(g.aMin + (g.aMax - g.aMin) * u);
    }

    // Flowing water caustic ribbons & twinkling sunlit specular glints (viewport-culled)
    for (let i = 0; i < riverGlints.length; i++) {
      const r = riverGlints[i];
      const vis = r.yMax >= yLo && r.yMin <= yHi;
      if (r.img.visible !== vis) r.img.setVisible(vis);
      if (!vis) continue;
      const u = (r.t0 + t * r.sp) % 1;
      const f = u * (r.pts.length - 1);
      const idx = Math.min(r.pts.length - 2, Math.floor(f));
      const frac = f - idx;
      const p0 = r.pts[idx], p1 = r.pts[idx + 1];
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      r.img.setPosition(p0.x + dx * frac + nx * r.lane, p0.y + dy * frac + ny * r.lane);
      const env = Math.sin(u * Math.PI);
      if (r.kind === "ribbon") {
        r.img.setAngle(Math.atan2(dy, dx) * (180 / Math.PI));
        r.img.setAlpha(r.baseAlpha * env * (0.72 + 0.28 * Math.sin(t * r.twSp + r.twPh)));
      } else {
        // Crisp organic sunlight glint pulse
        const tw = Math.pow(0.5 + 0.5 * Math.sin(t * r.twSp + r.twPh), 3);
        r.img.setAlpha(r.baseAlpha * env * tw);
        r.img.setAngle((t * 18 + r.twPh * 40) % 360);
      }
    }

    // Waterfall cascading water streaks & mist (viewport-culled)
    for (let i = 0; i < wfParts.length; i++) {
      const w = wfParts[i];
      const vis = w.y0 + w.h >= yLo && w.y0 - w.h <= yHi;
      if (w.img.visible !== vis) w.img.setVisible(vis);
      if (!vis) continue;
      const u = (w.ph + t * w.sp) % 1;
      if (w.kind === "streak") {
        w.img.setPosition(w.x0, w.y0 + u * w.h);
        w.img.setAlpha(0.70 * Math.sin(u * Math.PI));
      } else {
        w.img.setPosition(w.x0 + Math.sin(t * 1.4 + w.ph * 6) * 4, w.y0 - u * w.h);
        w.img.setAlpha(0.45 * Math.sin(u * Math.PI));
      }
    }
  };

  const atmos = createAtmosphere(scene, def, {
    bgS, W,
    mapLeft: bg.x - (srcW * bgS) / 2,
    mapTop: bg.y - (srcH * bgS) / 2,
    worldW: srcW,
    worldH: srcH,
    toWorld,
    riverUpper: def.riverPoints.map(toWorld),
    riverLower: (def.riverLowerPoints ?? []).map(toWorld),
    stream: def.streamPoints.map(toWorld),
    waterfalls: def.waterfalls,
    chimneys: def.chimneys ?? [],
    waterwheelSplash: def.waterwheelSplash,
  });

  const updateAll = (time: number, delta: number, scrollY: number, viewH: number) => {
    update(time, delta, scrollY, viewH);
    atmos.update(time * 0.001, scrollY - 180, scrollY + viewH + 180);
  };

  return { WH, bg, roadPts, nodePts, update: updateAll };
}

// ---------------------------------------------------------------------------
// Living atmospheric & weather FX: pooled, viewport-culled, zero allocations/frame.
// ---------------------------------------------------------------------------
interface AtmosCtx {
  bgS: number;
  W: number;
  mapLeft: number;
  mapTop: number;
  worldW: number;
  worldH: number;
  toWorld: (p: [number, number]) => Phaser.Math.Vector2;
  riverUpper: Phaser.Math.Vector2[];
  riverLower: Phaser.Math.Vector2[];
  stream: Phaser.Math.Vector2[];
  waterfalls: LayeredWaterfallDef[];
  chimneys: [number, number][];
  waterwheelSplash?: { nx: number; ny: number; r: number };
}

interface AtmosParticle {
  img: Phaser.GameObjects.Image;
  kind: number;
  x0: number; y0: number;
  yMin: number; yMax: number;
  a: number; b: number; c: number; d: number;
  ph: number; sp: number;
  s0: number;
  alpha: number;
}

const K_FOG = 0, K_LEAF = 1, K_SMOKE = 2, K_BIRD = 3, K_BEAM = 4, K_FIREFLY = 5, K_RUNE = 6,
  K_DRIZZLE = 7, K_WISP = 8, K_EMBER = 9, K_SPRAY = 10, K_FOAM = 11, K_STORM = 12;

function ensureAtmosTextures(scene: Phaser.Scene) {
  const mk = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const cv = scene.textures.createCanvas(key, w, h); if (!cv) return;
    draw(cv.getContext()); cv.refresh();
  };
  const puff = (key: string, rgb: string, alpha: number, blobs: number, seed0: number) => mk(key, 256, 128, (ctx) => {
    let seed = seed0; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < blobs; i++) {
      const x = 50 + rnd() * 156, y = 40 + rnd() * 48, r = 26 + rnd() * 30;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      g.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.45})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 128);
    }
    ctx.globalCompositeOperation = "destination-in";
    const fx = ctx.createLinearGradient(0, 0, 256, 0);
    fx.addColorStop(0, "rgba(0,0,0,0)"); fx.addColorStop(0.18, "rgba(0,0,0,1)");
    fx.addColorStop(0.82, "rgba(0,0,0,1)"); fx.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fx; ctx.fillRect(0, 0, 256, 128);
  });
  puff("lm_fog_warm", "255, 224, 178", 0.16, 8, 101);
  puff("lm_fog_cool", "195, 220, 240", 0.18, 9, 202);
  puff("lm_fog_storm", "62, 54, 88", 0.28, 10, 303);

  mk("lm_smoke", 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 28);
    g.addColorStop(0, "rgba(235, 232, 226, 0.50)");
    g.addColorStop(0.6, "rgba(220, 216, 212, 0.20)");
    g.addColorStop(1, "rgba(220, 216, 212, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  mk("lm_leaf", 24, 24, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(4, 12); ctx.quadraticCurveTo(12, 2, 20, 12);
    ctx.quadraticCurveTo(12, 22, 4, 12); ctx.fill();
  });
  mk("lm_bird", 32, 16, (ctx) => {
    ctx.strokeStyle = "rgba(42, 30, 20, 0.85)";
    ctx.lineWidth = 2.4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(3, 10); ctx.quadraticCurveTo(10, 3, 16, 9);
    ctx.quadraticCurveTo(22, 3, 29, 10); ctx.stroke();
  });
  mk("lm_beam", 128, 512, (ctx) => {
    const g = ctx.createLinearGradient(64, 0, 64, 512);
    g.addColorStop(0, "rgba(255, 228, 165, 0)");
    g.addColorStop(0.28, "rgba(255, 228, 165, 0.22)");
    g.addColorStop(0.75, "rgba(255, 218, 145, 0.14)");
    g.addColorStop(1, "rgba(255, 218, 145, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(34, 0); ctx.lineTo(94, 0); ctx.lineTo(126, 512); ctx.lineTo(2, 512);
    ctx.closePath(); ctx.fill();
  });
  mk("lm_ember", 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(8, 8, 1, 8, 8, 7);
    g.addColorStop(0, "rgba(255, 255, 240, 1)");
    g.addColorStop(0.5, "rgba(255, 205, 110, 0.7)");
    g.addColorStop(1, "rgba(255, 150, 50, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16);
  });
  mk("lm_drop", 24, 14, (ctx) => {
    const g = ctx.createRadialGradient(12, 7, 1, 12, 7, 11);
    g.addColorStop(0, "rgba(245, 254, 255, 0.90)");
    g.addColorStop(0.55, "rgba(220, 248, 255, 0.40)");
    g.addColorStop(1, "rgba(220, 248, 255, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 24, 14);
  });
  mk("lm_rain", 6, 32, (ctx) => {
    const g = ctx.createLinearGradient(3, 0, 3, 32);
    g.addColorStop(0, "rgba(205, 232, 255, 0)");
    g.addColorStop(0.5, "rgba(215, 238, 255, 0.55)");
    g.addColorStop(1, "rgba(205, 232, 255, 0)");
    ctx.fillStyle = g; ctx.fillRect(2, 0, 2, 32);
  });
  mk("lm_flash", 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    g.addColorStop(0, "rgba(210, 195, 255, 0.55)");
    g.addColorStop(0.5, "rgba(155, 130, 235, 0.20)");
    g.addColorStop(1, "rgba(120, 95, 200, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  });
}

function createAtmosphere(scene: Phaser.Scene, def: LayeredChapterDef, cx: AtmosCtx) {
  ensureAtmosTextures(scene);
  const { bgS } = cx;
  const parts: AtmosParticle[] = [];
  let seed = 4242; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mapW = cx.worldW * bgS;
  const left = cx.mapLeft, top = cx.mapTop, mapH = cx.worldH * bgS;
  const wy = (ny: number) => top + ny * mapH;
  const wx = (nx: number) => left + nx * mapW;

  const add = (tex: string, kind: number, x: number, y: number, dw: number, dh: number, depth: number,
    o: Partial<AtmosParticle> & { blend?: number; tint?: number }) => {
    const img = scene.add.image(x, y, tex).setDisplaySize(dw * bgS, dh * bgS).setDepth(depth);
    if (o.blend !== undefined) img.setBlendMode(o.blend);
    if (o.tint !== undefined) img.setTint(o.tint);
    img.setAlpha(0);
    const p: AtmosParticle = {
      img, kind, x0: x, y0: y, yMin: o.yMin ?? y - 200, yMax: o.yMax ?? y + 200,
      a: o.a ?? 0, b: o.b ?? 0, c: o.c ?? 0, d: o.d ?? 0, ph: o.ph ?? rnd(), sp: o.sp ?? 1,
      s0: img.scaleX, alpha: o.alpha ?? 0.5,
    };
    parts.push(p);
    return p;
  };
  const ADD = Phaser.BlendModes.ADD;

  if (def.chapter === 2) {
    // Frostfang Peaks (Chapter 2): crisp alpine mist, chimney smoke, drifting snowflakes & crystal frost motes
    const winterFog: [number, number, string, number][] = [
      [0.68, 0.98, "lm_fog_cool", 0.11],
      [0.34, 0.68, "lm_fog_cool", 0.14],
      [0.10, 0.34, "lm_fog_cool", 0.17],
      [0.00, 0.10, "lm_fog_storm", 0.20],
    ];
    for (const [n0, n1, tex, al] of winterFog) {
      const count = Math.round((n1 - n0) * 10) + 1;
      for (let i = 0; i < count; i++) {
        const ny = n0 + (n1 - n0) * ((i + 0.5) / count);
        const y = wy(ny);
        const dir = i % 2 ? -1 : 1;
        add(tex, K_FOG, left + rnd() * mapW, y, 520 + rnd() * 240, 140 + rnd() * 60, 9.1, {
          a: dir * (8 + rnd() * 9) * bgS, alpha: al * (0.8 + rnd() * 0.4), yMin: y - 120, yMax: y + 120,
          blend: tex === "lm_fog_storm" ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.SCREEN,
        });
      }
    }
    // Cozy rising chimney smoke from alpine village chalets
    for (const [nx, ny] of cx.chimneys) {
      for (let k = 0; k < 6; k++) {
        const x = wx(nx), y = wy(ny);
        add("lm_smoke", K_SMOKE, x, y, 22, 22, 9.2, {
          ph: k / 6, sp: 0.16, a: 28 * bgS, b: 110 * bgS, alpha: 0.54, yMin: y - 160, yMax: y + 40,
        });
      }
    }
    // Gently falling snowflakes across the entire mountain (denser toward the high glacier & summit)
    for (let i = 0; i < 42; i++) {
      const ny = 0.01 + rnd() * 0.97;
      const y = wy(ny);
      const sz = 5 + rnd() * 6;
      add("lm_drop", K_LEAF, left + rnd() * mapW, y, sz, sz, 9.3, {
        tint: i % 5 === 0 ? 0xd8f4ff : 0xffffff,
        a: 320 * bgS, b: (20 + rnd() * 18) * bgS, c: (10 + rnd() * 14) * bgS,
        alpha: 0.78 + rnd() * 0.2, sp: 0.55 + rnd() * 0.65, yMin: y - 260, yMax: y + 260,
      });
    }
    // Shimmering cyan/violet crystal frost motes in Crystal Chasm, Rune Tower & Frost Arena
    for (const [nx, ny, rx, ry, n, tA, tB] of [
      [0.50, 0.55, 0.42, 0.08, 16, 0x70e8ff, 0xc098ff],
      [0.72, 0.40, 0.20, 0.04, 10, 0xffdc78, 0x80e8ff],
      [0.50, 0.05, 0.40, 0.05, 18, 0x60f0ff, 0xd8f8ff],
    ] as number[][]) {
      for (let i = 0; i < n; i++) {
        const x = wx(nx + (rnd() - 0.5) * rx * 2), y = wy(ny + (rnd() - 0.5) * ry * 2);
        add("spark", K_RUNE, x, y, 7 + rnd() * 4, 7 + rnd() * 4, 9.3, {
          blend: ADD, tint: i % 2 ? tA : tB, ph: rnd(), sp: 0.14 + rnd() * 0.12,
          b: 140 * bgS, a: 16 * bgS, alpha: 0.80, yMin: y - 180, yMax: y + 40,
        });
      }
    }
    // Lightweight update loop reusing the shared particle kinds
    const updateCh2 = (t: number, yLo: number, yHi: number) => {
      const span = mapW + 360 * bgS;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const vis = p.yMax >= yLo && p.yMin <= yHi;
        if (p.img.visible !== vis) p.img.setVisible(vis);
        if (!vis) continue;
        const img = p.img;
        if (p.kind === K_FOG) {
          let x = p.x0 + t * p.a;
          x = left - 180 * bgS + (((x - left + 180 * bgS) % span) + span) % span;
          img.x = x;
          img.y = p.y0 + Math.sin(t * 0.23 + p.ph * 6.28) * 10 * bgS;
          img.setAlpha(p.alpha * (0.75 + 0.25 * Math.sin(t * 0.31 + p.ph * 6.28)));
        } else if (p.kind === K_SMOKE) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 5 + p.ph * 6.28) * p.a * 0.5 + u * p.a;
          const sc = 0.5 + u * 1.5;
          img.setScale(p.s0 * sc, p.s0 * sc);
          img.setAlpha(p.alpha * Math.sin(u * Math.PI) * (1 - u * 0.5));
        } else if (p.kind === K_LEAF) {
          // Gentle falling snowflake
          const u = (p.ph + t * 0.040 * p.sp) % 1;
          img.y = p.y0 - 220 * bgS + u * 440 * bgS;
          let x = p.x0 + Math.sin(t * p.sp + p.ph * 6.28) * p.b + t * p.c;
          x = left - 20 + (((x - left + 20) % (mapW + 40)) + mapW + 40) % (mapW + 40);
          img.x = x;
          img.setAlpha(p.alpha * Math.min(1, Math.sin(u * Math.PI) * 2));
        } else if (p.kind === K_RUNE) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 6 + p.ph * 6.28) * p.a;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
        }
      }
    };
    return { update: updateCh2 };
  }

  if (def.chapter === 3) {
    // Webwood Hollow (Chapter 3): drifting woodland mist, cabin chimney smoke, campfire embers, gossamer silk motes, fireflies & eerie wisps
    const webwoodFog: [number, number, string, number][] = [
      [0.74, 0.98, "lm_fog_warm", 0.09],
      [0.48, 0.74, "lm_fog_cool", 0.12],
      [0.20, 0.48, "lm_fog_cool", 0.15],
      [0.00, 0.20, "lm_fog_storm", 0.18],
    ];
    for (const [n0, n1, tex, al] of webwoodFog) {
      const count = Math.round((n1 - n0) * 10) + 1;
      for (let i = 0; i < count; i++) {
        const ny = n0 + (n1 - n0) * ((i + 0.5) / count);
        const y = wy(ny);
        const dir = i % 2 ? -1 : 1;
        add(tex, K_FOG, left + rnd() * mapW, y, 520 + rnd() * 240, 140 + rnd() * 60, 9.1, {
          a: dir * (7 + rnd() * 8) * bgS, alpha: al * (0.8 + rnd() * 0.4), yMin: y - 120, yMax: y + 120,
          blend: tex === "lm_fog_storm" ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.SCREEN,
        });
      }
    }
    // Rising woodsmoke from the ranger stilt-cabin stone chimneys
    for (const [nx, ny] of cx.chimneys) {
      for (let k = 0; k < 6; k++) {
        const x = wx(nx), y = wy(ny);
        add("lm_smoke", K_SMOKE, x, y, 22, 22, 9.2, {
          ph: k / 6, sp: 0.15, a: 26 * bgS, b: 115 * bgS, alpha: 0.52, yMin: y - 165, yMax: y + 40,
        });
      }
    }
    // Warm rising ember sparks above the ranger campfire
    for (let i = 0; i < 8; i++) {
      const x = wx(0.551 + (rnd() - 0.5) * 0.03), y = wy(0.9261);
      add("spark", K_RUNE, x, y, 5 + rnd() * 3, 5 + rnd() * 3, 9.3, {
        blend: ADD, tint: i % 2 ? 0xffb848 : 0xff7828, ph: rnd(), sp: 0.28 + rnd() * 0.18,
        b: 85 * bgS, a: 12 * bgS, alpha: 0.85, yMin: y - 120, yMax: y + 25,
      });
    }
    // Drifting pale gossamer silk motes floating gently through the canopy
    for (let i = 0; i < 34; i++) {
      const ny = 0.02 + rnd() * 0.95;
      const y = wy(ny);
      const sz = 4 + rnd() * 5;
      add("lm_drop", K_LEAF, left + rnd() * mapW, y, sz, sz, 9.3, {
        tint: i % 3 === 0 ? 0xd8f8ee : 0xeef4ff,
        a: 260 * bgS, b: (24 + rnd() * 20) * bgS, c: (8 + rnd() * 12) * bgS,
        alpha: 0.52 + rnd() * 0.24, sp: 0.35 + rnd() * 0.45, yMin: y - 240, yMax: y + 240,
      });
    }
    // Golden-emerald forest fireflies (lower/mid woods) & eerie jade/violet wisps (Weaver's Grove, Chasm & Widow's Hollow)
    for (const [nx, ny, rx, ry, n, tA, tB] of [
      [0.48, 0.82, 0.42, 0.14, 14, 0xd8ff78, 0xffe070],
      [0.50, 0.56, 0.42, 0.14, 14, 0xa8ff90, 0x80f0d8],
      [0.50, 0.30, 0.42, 0.12, 14, 0x88f5d8, 0xc4a8ff],
      [0.50, 0.07, 0.40, 0.06, 16, 0x90f8d8, 0xc8a4ff],
    ] as number[][]) {
      for (let i = 0; i < n; i++) {
        const x = wx(nx + (rnd() - 0.5) * rx * 2), y = wy(ny + (rnd() - 0.5) * ry * 2);
        add("spark", K_RUNE, x, y, 7 + rnd() * 4, 7 + rnd() * 4, 9.3, {
          blend: ADD, tint: i % 2 ? tA : tB, ph: rnd(), sp: 0.12 + rnd() * 0.11,
          b: 120 * bgS, a: 18 * bgS, alpha: 0.78, yMin: y - 160, yMax: y + 40,
        });
      }
    }
    const updateCh3 = (t: number, yLo: number, yHi: number) => {
      const span = mapW + 360 * bgS;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const vis = p.yMax >= yLo && p.yMin <= yHi;
        if (p.img.visible !== vis) p.img.setVisible(vis);
        if (!vis) continue;
        const img = p.img;
        if (p.kind === K_FOG) {
          let x = p.x0 + t * p.a;
          x = left - 180 * bgS + (((x - left + 180 * bgS) % span) + span) % span;
          img.x = x;
          img.y = p.y0 + Math.sin(t * 0.21 + p.ph * 6.28) * 10 * bgS;
          img.setAlpha(p.alpha * (0.75 + 0.25 * Math.sin(t * 0.29 + p.ph * 6.28)));
        } else if (p.kind === K_SMOKE) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 5 + p.ph * 6.28) * p.a * 0.5 + u * p.a;
          const sc = 0.5 + u * 1.5;
          img.setScale(p.s0 * sc, p.s0 * sc);
          img.setAlpha(p.alpha * Math.sin(u * Math.PI) * (1 - u * 0.5));
        } else if (p.kind === K_LEAF) {
          const u = (p.ph + t * 0.032 * p.sp) % 1;
          img.y = p.y0 - 200 * bgS + u * 400 * bgS;
          let x = p.x0 + Math.sin(t * p.sp + p.ph * 6.28) * p.b + t * p.c;
          x = left - 20 + (((x - left + 20) % (mapW + 40)) + mapW + 40) % (mapW + 40);
          img.x = x;
          img.setAlpha(p.alpha * Math.min(1, Math.sin(u * Math.PI) * 2));
        } else if (p.kind === K_RUNE) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 6 + p.ph * 6.28) * p.a;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
        }
      }
    };
    return { update: updateCh3 };
  }

  if (def.chapter === 4) {
    // Clockwork Foundry (Chapter 4): drifting warm furnace haze, pressurized steam plumes,
    // molten lava-fall cascade, and rising forge embers & sparks.
    const foundryHaze: [number, number, string, number][] = [
      [0.74, 0.98, "lm_fog_warm", 0.08],
      [0.44, 0.74, "lm_fog_warm", 0.09],
      [0.16, 0.44, "lm_fog_warm", 0.10],
      [0.00, 0.16, "lm_fog_storm", 0.12],
    ];
    for (const [n0, n1, tex, al] of foundryHaze) {
      const count = Math.round((n1 - n0) * 8) + 1;
      for (let i = 0; i < count; i++) {
        const ny = n0 + (n1 - n0) * ((i + 0.5) / count);
        const y = wy(ny);
        const dir = i % 2 ? -1 : 1;
        add(tex, K_FOG, left + rnd() * mapW, y, 500 + rnd() * 220, 130 + rnd() * 55, 9.1, {
          a: dir * (8 + rnd() * 7) * bgS, alpha: al * (0.8 + rnd() * 0.4), yMin: y - 120, yMax: y + 120,
          blend: tex === "lm_fog_storm" ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.SCREEN,
        });
      }
    }
    // Pressurized white-grey steam plumes from painted exhaust pipes & boiler vents
    const steamVents: [number, number][] = [
      [0.855, 0.785],
      [0.042, 0.519],
      [0.165, 0.435],
      [0.945, 0.420],
      [0.264, 0.334],
      [0.842, 0.334],
      [0.920, 0.255],
    ];
    for (const [nx, ny] of steamVents) {
      for (let k = 0; k < 6; k++) {
        const x = wx(nx), y = wy(ny);
        add("lm_smoke", K_SMOKE, x, y, 22, 22, 9.2, {
          ph: k / 6, sp: 0.20, a: 22 * bgS, b: 120 * bgS, alpha: 0.48, yMin: y - 170, yMax: y + 35,
        });
      }
    }
    // Molten lava-fall cascading streaks down the upper-right chasm (nx 0.77..0.81, ny 0.140..0.186)
    const lfTop = wy(0.140), lfBot = wy(0.186), lfH = lfBot - lfTop;
    for (let i = 0; i < 14; i++) {
      const x = wx(0.768 + ((i * 29) % 100) / 100 * 0.044);
      add("lm_wf_streak", K_LEAF, x, lfTop, 8 + (i % 3) * 3, 36 + (i % 3) * 12, 8.2, {
        blend: ADD, tint: i % 2 ? 0xffaa30 : 0xff6218,
        ph: i / 14, sp: 0.55 + (i % 4) * 0.12, b: lfH, a: 0,
        alpha: 0.68, yMin: lfTop - 40, yMax: lfBot + 40,
      });
    }
    // Rising molten forge embers & sparks around furnaces, slag channels, crucibles, lava-fall & boss moat
    const emberSources: [number, number, number, number, number][] = [
      [0.48, 0.94, 0.42, 0.05, 12],
      [0.26, 0.76, 0.20, 0.04, 10],
      [0.50, 0.68, 0.44, 0.04, 16],
      [0.76, 0.43, 0.18, 0.05, 12],
      [0.18, 0.26, 0.18, 0.04, 14],
      [0.78, 0.17, 0.12, 0.04, 16],
      [0.51, 0.06, 0.36, 0.04, 20],
    ];
    for (const [nx, ny, rx, ry, n] of emberSources) {
      for (let i = 0; i < n; i++) {
        const x = wx(nx + (rnd() - 0.5) * rx * 2), y = wy(ny + (rnd() - 0.5) * ry * 2);
        add("spark", K_RUNE, x, y, 5 + rnd() * 4, 5 + rnd() * 4, 9.3, {
          blend: ADD, tint: i % 3 === 0 ? 0xffe078 : (i % 2 ? 0xff9828 : 0xff5a18),
          ph: rnd(), sp: 0.18 + rnd() * 0.18, b: 105 * bgS, a: 15 * bgS,
          alpha: 0.84, yMin: y - 145, yMax: y + 35,
        });
      }
    }
    const updateCh4 = (t: number, yLo: number, yHi: number) => {
      const span = mapW + 360 * bgS;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const vis = p.yMax >= yLo && p.yMin <= yHi;
        if (p.img.visible !== vis) p.img.setVisible(vis);
        if (!vis) continue;
        const img = p.img;
        if (p.kind === K_FOG) {
          let x = p.x0 + t * p.a;
          x = left - 180 * bgS + (((x - left + 180 * bgS) % span) + span) % span;
          img.x = x;
          img.y = p.y0 + Math.sin(t * 0.22 + p.ph * 6.28) * 9 * bgS;
          img.setAlpha(p.alpha * (0.75 + 0.25 * Math.sin(t * 0.31 + p.ph * 6.28)));
        } else if (p.kind === K_SMOKE) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 5 + p.ph * 6.28) * p.a * 0.45 + u * p.a;
          const sc = 0.45 + u * 1.45;
          img.setScale(p.s0 * sc, p.s0 * sc);
          img.setAlpha(p.alpha * Math.sin(u * Math.PI) * (1 - u * 0.45));
        } else if (p.kind === K_LEAF) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 + u * p.b;
          img.x = p.x0 + Math.sin(u * 4 + p.ph * 6.28) * 2.5 * bgS;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
        } else if (p.kind === K_RUNE) {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 6 + p.ph * 6.28) * p.a;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.sin(t * 9 + p.ph * 25)));
        }
      }
    };
    return { update: updateCh4 };
  }


  // 1) Subtle non-milky biome-tinted drifting fog ribbons
  const fogBands: [number, number, string, number][] = [
    [0.72, 0.98, "lm_fog_warm", 0.12],
    [0.50, 0.72, "lm_fog_warm", 0.11],
    [0.24, 0.50, "lm_fog_cool", 0.16],
    [0.10, 0.24, "lm_fog_cool", 0.18],
    [0.00, 0.10, "lm_fog_storm", 0.24],
  ];
  for (const [n0, n1, tex, al] of fogBands) {
    const count = Math.round((n1 - n0) * 12) + 1;
    for (let i = 0; i < count; i++) {
      const ny = n0 + (n1 - n0) * ((i + 0.5) / count);
      const y = wy(ny);
      const dir = i % 2 ? -1 : 1;
      add(tex, K_FOG, left + rnd() * mapW, y, 520 + rnd() * 240, 140 + rnd() * 60, 9.1, {
        a: dir * (7 + rnd() * 8) * bgS, alpha: al * (0.8 + rnd() * 0.4), yMin: y - 120, yMax: y + 120,
        blend: tex === "lm_fog_storm" ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.SCREEN,
      });
    }
  }

  // 2) Subtle diagonal golden-hour sunbeams across the lower valley & river
  for (let i = 0; i < 4; i++) {
    const ny = 0.75 + i * 0.055;
    const x = left + mapW * (0.16 + i * 0.22);
    const p = add("lm_beam", K_BEAM, x, wy(ny), 140, 740, 9.0, {
      blend: ADD, alpha: 0.16 + (i % 2) * 0.05, sp: 0.35 + i * 0.07, yMin: wy(ny) - 420, yMax: wy(ny) + 420,
    });
    p.img.setAngle(24);
  }

  // 3) Tumbling autumn leaves across the autumn woods & village
  const leafTints = [0xffb43a, 0xf08a2a, 0xd8452a, 0xffd36a];
  for (let i = 0; i < 24; i++) {
    const ny = 0.38 + rnd() * 0.60;
    const y = wy(ny);
    add("lm_leaf", K_LEAF, left + rnd() * mapW, y, 10 + rnd() * 7, 10 + rnd() * 7, 9.3, {
      tint: leafTints[i % 4], a: 420 * bgS, b: (26 + rnd() * 22) * bgS, c: (14 + rnd() * 18) * bgS, alpha: 0.88,
      sp: 0.8 + rnd() * 0.8, yMin: y - 260, yMax: y + 260,
    });
  }

  // 4) Chimney smoke rising from actual painted cottage & tavern chimneys
  for (const [nx, ny] of cx.chimneys) {
    for (let k = 0; k < 6; k++) {
      const x = wx(nx), y = wy(ny);
      add("lm_smoke", K_SMOKE, x, y, 22, 22, 9.2, {
        ph: k / 6, sp: 0.16, a: 30 * bgS, b: 115 * bgS, alpha: 0.56, yMin: y - 160, yMax: y + 40,
      });
    }
  }

  // 5) Tiny gliding silhouette birds over the sunlit valley
  for (let i = 0; i < 3; i++) {
    const ny = 0.78 + i * 0.065;
    add("lm_bird", K_BIRD, left, wy(ny), 20, 10, 9.3, {
      sp: 0.032 + i * 0.01, ph: i * 0.37, a: (i % 2 ? -1 : 1), alpha: 0.75, yMin: wy(ny) - 60, yMax: wy(ny) + 60,
    });
  }

  // 6) Flowing white foam streaks drifting downstream in upper river, lower river & mountain stream
  const foamPath = (pts: Phaser.Math.Vector2[], n: number, size: number, spreadPx: number) => {
    if (pts.length < 2) return;
    const ys = pts.map((p) => p.y);
    for (let i = 0; i < n; i++) {
      const p = add("lm_drop", K_FOAM, pts[0].x, pts[0].y, size, size * 0.55, 1.6, {
        ph: i / n, sp: 0.042 + (i % 3) * 0.009, alpha: 0.52, yMin: Math.min(...ys) - 50, yMax: Math.max(...ys) + 50,
      });
      (p as any).pts = pts;
      p.a = (((i % 5) - 2) / 2) * spreadPx * bgS;
    }
  };
  foamPath(cx.riverUpper, 12, 18, 26);
  foamPath(cx.riverLower, 12, 18, 28);
  foamPath(cx.stream, 10, 13, 14);

  // 7) Warm fireflies around Standing Stones, Lantern Market & Harvest Village
  for (const [nx, ny, rx, ry, n] of [
    [0.32, 0.64, 0.18, 0.035, 12],
    [0.36, 0.55, 0.22, 0.04, 12],
    [0.32, 0.89, 0.22, 0.04, 6],
  ] as number[][]) {
    for (let i = 0; i < n; i++) {
      const x = wx(nx + (rnd() - 0.5) * rx * 2), y = wy(ny + (rnd() - 0.5) * ry * 2);
      add("lm_ember", K_FIREFLY, x, y, 8, 8, 9.3, {
        blend: ADD, tint: 0xd8ff7a, a: (10 + rnd() * 16) * bgS, b: (8 + rnd() * 12) * bgS,
        sp: 0.5 + rnd() * 0.8, alpha: 0.88, yMin: y - 60, yMax: y + 60,
      });
    }
  }

  // 8) Rising arcane rune motes at the Standing Stones clearing
  for (let i = 0; i < 12; i++) {
    const x = wx(0.32 + (rnd() - 0.5) * 0.22), y = wy(0.645);
    add("spark", K_RUNE, x, y, 9, 9, 9.3, {
      blend: ADD, tint: i % 3 ? 0x6cf0ff : 0xffd878, ph: i / 12, sp: 0.18 + rnd() * 0.1,
      b: 140 * bgS, a: 14 * bgS, alpha: 0.86, yMin: y - 180, yMax: y + 30,
    });
  }

  // 9) Waterfall plunge pool sunlit spray droplets + waterwheel splash droplets
  for (const wf of cx.waterfalls) {
    const wp = cx.toWorld([wf.nx, wf.ny]);
    for (let i = 0; i < 14; i++) {
      add("lm_drop", K_SPRAY, wp.x, wp.y + wf.h * 0.46 * bgS, 7 + rnd() * 5, 7 + rnd() * 5, 9.2, {
        ph: i / 14, sp: 0.72 + rnd() * 0.48, a: (rnd() - 0.5) * wf.w * 2.6 * bgS, b: (28 + rnd() * 28) * bgS,
        alpha: 0.85, yMin: wp.y - 120, yMax: wp.y + wf.h * 0.65 * bgS,
      });
    }
  }
  if (cx.waterwheelSplash) {
    const ww = cx.toWorld([cx.waterwheelSplash.nx, cx.waterwheelSplash.ny]);
    for (let i = 0; i < 9; i++) {
      add("lm_drop", K_SPRAY, ww.x, ww.y, 6 + rnd() * 4, 6 + rnd() * 4, 9.2, {
        ph: i / 9, sp: 0.92 + rnd() * 0.42, a: (rnd() - 0.35) * cx.waterwheelSplash.r * 1.4 * bgS,
        b: (16 + rnd() * 14) * bgS, alpha: 0.82, yMin: ww.y - 80, yMax: ww.y + 80,
      });
    }
  }

  // 10) Light highland mist drizzle around the waterfall cliff & abbey
  for (let i = 0; i < 18; i++) {
    const ny = 0.12 + rnd() * 0.24;
    const y = wy(ny);
    add("lm_rain", K_DRIZZLE, left + rnd() * mapW, y, 5, 24, 9.3, {
      b: 480 * bgS, ph: rnd(), sp: 0.55 + rnd() * 0.3, alpha: 0.34, yMin: y - 300, yMax: y + 300,
    });
  }

  // 11) Eerie violet-teal spectral wisps drifting around Gothic Abbey Ruins
  for (let i = 0; i < 7; i++) {
    const x = wx(0.68 + (rnd() - 0.5) * 0.32), y = wy(0.165 + (rnd() - 0.5) * 0.045);
    add("lm_smoke", K_WISP, x, y, 44, 28, 9.3, {
      blend: ADD, tint: i % 2 ? 0x98ffe8 : 0xc996ff, a: 24 * bgS, b: 16 * bgS,
      sp: 0.25 + rnd() * 0.3, alpha: 0.46, yMin: y - 60, yMax: y + 60,
    });
  }

  // 12) Boss summit (Thornwood Keep): swirling storm mist, rising embers & subtle distant lightning
  for (let i = 0; i < 4; i++) {
    const y = wy(0.02 + i * 0.025);
    add("lm_fog_storm", K_STORM, left + rnd() * mapW, y, 540, 175, 9.1, {
      a: (i % 2 ? -1 : 1) * 12 * bgS, alpha: 0.26, yMin: y - 140, yMax: y + 140,
    });
  }
  for (let i = 0; i < 20; i++) {
    const x = left + rnd() * mapW, y = wy(0.015 + rnd() * 0.09);
    add("lm_ember", K_EMBER, x, y, 5 + rnd() * 5, 5 + rnd() * 5, 9.3, {
      blend: ADD, tint: i % 4 === 0 ? 0xa58cff : 0xffa040, ph: rnd(), sp: 0.12 + rnd() * 0.1,
      b: 380 * bgS, a: 18 * bgS, alpha: 0.88, yMin: y - 400, yMax: y + 40,
    });
  }
  const flashes: Phaser.GameObjects.Image[] = [];
  for (const [nx, ny] of [[0.18, 0.025], [0.82, 0.032]] as [number, number][]) {
    flashes.push(
      scene.add.image(wx(nx), wy(ny), "lm_flash")
        .setDisplaySize(500 * bgS, 340 * bgS)
        .setBlendMode(ADD)
        .setAlpha(0)
        .setDepth(2.5)
    );
  }

  const update = (t: number, yLo: number, yHi: number) => {
    const span = mapW + 360 * bgS;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const vis = p.yMax >= yLo && p.yMin <= yHi;
      if (p.img.visible !== vis) p.img.setVisible(vis);
      if (!vis) continue;
      const img = p.img;
      switch (p.kind) {
        case K_FOG: case K_STORM: {
          let x = p.x0 + t * p.a;
          x = left - 180 * bgS + (((x - left + 180 * bgS) % span) + span) % span;
          img.x = x;
          img.y = p.y0 + Math.sin(t * 0.23 + p.ph * 6.28) * 10 * bgS;
          img.setAlpha(p.alpha * (0.75 + 0.25 * Math.sin(t * 0.31 + p.ph * 6.28)));
          break;
        }
        case K_BEAM: {
          img.setAlpha(p.alpha * (0.55 + 0.45 * Math.sin(t * p.sp + p.ph * 6.28) ** 2));
          img.x = p.x0 + Math.sin(t * 0.12 + p.ph * 6.28) * 30 * bgS;
          break;
        }
        case K_LEAF: {
          const u = (p.ph + t * 0.045 * p.sp) % 1;
          img.y = p.y0 - 220 * bgS + u * 440 * bgS;
          let x = p.x0 + Math.sin(t * p.sp + p.ph * 6.28) * p.a * 0.08 + t * p.c;
          x = left - 20 + (((x - left + 20) % (mapW + 40)) + mapW + 40) % (mapW + 40);
          img.x = x;
          img.setAngle((t * 90 * p.sp + p.ph * 360) % 360);
          img.scaleX = p.s0 * (0.45 + 0.55 * Math.abs(Math.sin(t * 2.1 * p.sp + p.ph * 6.28)));
          img.setAlpha(p.alpha * Math.min(1, Math.sin(u * Math.PI) * 2));
          break;
        }
        case K_SMOKE: {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - u * p.b;
          img.x = p.x0 + Math.sin(u * 5 + p.ph * 6.28) * p.a * 0.5 + u * p.a;
          const sc = 0.5 + u * 1.5;
          img.setScale(p.s0 * sc, (p.s0 * img.height / img.width) * sc * (img.width / img.height));
          img.setAlpha(p.alpha * Math.sin(u * Math.PI) * (1 - u * 0.5));
          break;
        }
        case K_BIRD: {
          const u = (p.ph + t * p.sp) % 1;
          const dir = p.a;
          img.x = dir > 0 ? left - 40 + u * (mapW + 80) : left + mapW + 40 - u * (mapW + 80);
          img.y = p.y0 + Math.sin(t * 0.8 + p.ph * 6.28) * 14 * bgS;
          img.scaleY = p.s0 * (img.width / img.height) * (0.6 + 0.4 * Math.sin(t * 9 + p.ph * 6.28));
          img.setFlipX(dir < 0);
          img.setAlpha(p.alpha * Math.min(1, Math.sin(u * Math.PI) * 3));
          break;
        }
        case K_FIREFLY: {
          img.x = p.x0 + Math.sin(t * p.sp + p.ph * 6.28) * p.a + Math.sin(t * p.sp * 0.37 + p.ph) * p.a * 0.5;
          img.y = p.y0 + Math.cos(t * p.sp * 0.8 + p.ph * 6.28) * p.b;
          const tw = Math.sin(t * (1.6 + p.sp) + p.ph * 12);
          img.setAlpha(p.alpha * Math.max(0, tw) ** 2);
          break;
        }
        case K_RUNE: {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 + 20 * bgS - u * p.b;
          img.x = p.x0 + Math.sin(u * 7 + p.ph * 6.28) * p.a;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
          break;
        }
        case K_DRIZZLE: {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 - 260 * bgS + u * p.b;
          img.x = p.x0 - u * 60 * bgS;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
          break;
        }
        case K_WISP: {
          img.x = p.x0 + Math.sin(t * p.sp + p.ph * 6.28) * p.a * 1.6;
          img.y = p.y0 + Math.sin(t * p.sp * 1.7 + p.ph * 6.28) * p.b + Math.cos(t * p.sp * 0.6) * p.b * 0.5;
          img.setAlpha(p.alpha * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.9 + p.ph * 6.28))));
          break;
        }
        case K_EMBER: {
          const u = (p.ph + t * p.sp) % 1;
          img.y = p.y0 + 40 * bgS - u * p.b;
          img.x = p.x0 + Math.sin(t * 0.9 + p.ph * 6.28 + u * 4) * p.a;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(t * 7 + p.ph * 20)));
          break;
        }
        case K_SPRAY: {
          const u = (p.ph + t * p.sp) % 1;
          img.x = p.x0 + p.a * u;
          img.y = p.y0 - p.b * Math.sin(u * Math.PI) * 0.9 + u * u * p.b * 0.6;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
          break;
        }
        case K_FOAM: {
          const pts = (p as any).pts as Phaser.Math.Vector2[];
          const u = (p.ph + t * p.sp) % 1;
          const f = u * (pts.length - 1);
          const idx = Math.min(pts.length - 2, Math.floor(f));
          const fr = f - idx;
          const p0 = pts[idx], p1 = pts[idx + 1];
          const dx = p1.x - p0.x, dy = p1.y - p0.y, len = Math.hypot(dx, dy) || 1;
          img.x = p0.x + dx * fr + (-dy / len) * p.a;
          img.y = p0.y + dy * fr + (dx / len) * p.a;
          img.setAlpha(p.alpha * Math.sin(u * Math.PI));
          break;
        }
      }
    }
    const topVis = wy(0.10) >= yLo && wy(0.0) <= yHi;
    let fa = 0;
    if (topVis) {
      const c = t % 6.5;
      if (c < 0.12) fa = c / 0.12;
      else if (c < 0.3) fa = 1 - (c - 0.12) / 0.18;
      else if (c < 0.42) fa = ((c - 0.3) / 0.12) * 0.7;
      else if (c < 0.7) fa = 0.7 * (1 - (c - 0.42) / 0.28);
    }
    for (let i = 0; i < flashes.length; i++) {
      if (flashes[i].visible !== topVis) flashes[i].setVisible(topVis);
      if (topVis) flashes[i].setAlpha(fa * 0.72);
    }
  };
  return { update, count: parts.length };
}
