import Phaser from "phaser";
import { LayeredChapterDef, LAYERED_CHAPTERS } from "../data/layeredCh1";

interface SwaySprite { img: Phaser.GameObjects.Image; y: number; s0x: number; s0y: number; ph: number; sp: number; }
interface SpinSprite { img: Phaser.GameObjects.Image; y: number; degPerSec: number; }
interface GlowSprite { img: Phaser.GameObjects.Image; y: number; aMin: number; aMax: number; sp: number; ph: number; }
interface RiverGlint { img: Phaser.GameObjects.Image; t0: number; sp: number; lane: number; yMin: number; yMax: number; pts: Phaser.Math.Vector2[]; }
interface WfParticle { img: Phaser.GameObjects.Image; x0: number; y0: number; h: number; sp: number; ph: number; kind: "streak" | "mist"; }

export interface LayeredMapHandle {
  WH: number;
  bg: { x: number; y: number; width: number; height: number; scaleX: number };
  roadPts: Phaser.Math.Vector2[];
  nodePts: Phaser.Math.Vector2[];
  update(time: number, delta: number, scrollY: number, viewH: number): void;
}

export function getLayeredChapter(chapter: number): LayeredChapterDef | undefined {
  return LAYERED_CHAPTERS[chapter];
}

export function preloadLayeredChapter(scene: Phaser.Scene, activeChapter: number) {
  // Unload inactive layered chapters
  for (const [chStr, def] of Object.entries(LAYERED_CHAPTERS)) {
    const ch = Number(chStr);
    if (ch === activeChapter) continue;
    for (const k of def.baseStrips) if (scene.textures.exists(k)) scene.textures.remove(k);
    const seen = new Set<string>();
    for (const p of def.props) {
      const tk = def.propPrefix + p.key;
      if (!seen.has(tk)) { seen.add(tk); if (scene.textures.exists(tk)) scene.textures.remove(tk); }
    }
  }
  const def = LAYERED_CHAPTERS[activeChapter];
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
  mk("lm_shadow", 128, 64, (ctx) => {
    const g = ctx.createRadialGradient(64, 32, 4, 64, 32, 60);
    g.addColorStop(0, "rgba(8, 12, 6, 0.56)");
    g.addColorStop(0.55, "rgba(8, 12, 6, 0.28)");
    g.addColorStop(1, "rgba(8, 12, 6, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
  });
  mk("lm_river_glint", 64, 16, (ctx) => {
    const g = ctx.createLinearGradient(0, 8, 64, 8);
    g.addColorStop(0, "rgba(210, 250, 255, 0)");
    g.addColorStop(0.5, "rgba(225, 252, 255, 0.85)");
    g.addColorStop(1, "rgba(210, 250, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 8, 30, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  mk("lm_wf_streak", 16, 48, (ctx) => {
    const g = ctx.createLinearGradient(8, 0, 8, 48);
    g.addColorStop(0, "rgba(220, 252, 255, 0)");
    g.addColorStop(0.5, "rgba(235, 254, 255, 0.88)");
    g.addColorStop(1, "rgba(220, 252, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(8, 24, 4.5, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  mk("lm_wf_mist", 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(230, 252, 255, 0.55)");
    g.addColorStop(0.6, "rgba(210, 245, 255, 0.20)");
    g.addColorStop(1, "rgba(210, 245, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

export function createLayeredMap(scene: Phaser.Scene, def: LayeredChapterDef, W: number, H: number): LayeredMapHandle {
  ensureLayeredFxTextures(scene);

  const srcs = def.baseStrips.map((k) => scene.textures.get(k).getSourceImage() as HTMLImageElement);
  const srcW = srcs[0].width;
  const srcH = srcs.reduce((a, im) => a + im.height, 0);
  const bgS = Math.max(def.scale, W / srcW);
  const WH = Math.max(H, Math.ceil(srcH * bgS));

  // 1) Seamless 3-strip base terrain + river + spline cobblestone road (depth 0)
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

  // 2) Flowing river & stream shimmer sprites (depth 1, under bridge & landmarks)
  const riverGlints: RiverGlint[] = [];
  const addWaterShimmer = (normPts: [number, number][], count: number, speed: number, spread: number) => {
    if (normPts.length < 2) return;
    const wpts = normPts.map(toWorld);
    const ys = wpts.map((p) => p.y);
    const yMin = Math.min(...ys) - 60, yMax = Math.max(...ys) + 60;
    for (let i = 0; i < count; i++) {
      const img = scene.add.image(0, 0, "lm_river_glint")
        .setDisplaySize((22 + (i % 3) * 8) * bgS * 1.4, (6 + (i % 2) * 2) * bgS * 1.4)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.42)
        .setDepth(1);
      riverGlints.push({
        img,
        t0: i / count,
        sp: speed * (0.85 + (i % 4) * 0.1),
        lane: (((i * 37) % 100) / 100 - 0.5) * spread * bgS,
        yMin,
        yMax,
        pts: wpts,
      });
    }
  };
  addWaterShimmer(def.riverPoints, 18, 0.055, 58);
  addWaterShimmer(def.streamPoints, 6, 0.085, 22);

  // 3) Boss Citadel Aura (depth 2, behind citadel)
  const glows: GlowSprite[] = [];
  if (def.bossAura) {
    const bp = toWorld([def.bossAura.nx, def.bossAura.ny]);
    const sz = def.bossAura.r * bgS * 2;
    const aura = scene.add.image(bp.x, bp.y, "glow")
      .setDisplaySize(sz, sz)
      .setTint(def.bossAura.tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.32)
      .setDepth(2);
    glows.push({ img: aura, y: bp.y, aMin: 0.22, aMax: 0.48, sp: 1.3, ph: 0 });
  }

  // 4) Handcrafted Transparent 2D Landmarks & Foliage (sorted top-to-bottom by ny for natural 2.5D overlap!)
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

    if (p.shadow) {
      scene.add.image(wp.x + 2, wp.y + 3, "lm_shadow")
        .setDisplaySize(dw * 0.92, dh * 0.34)
        .setOrigin(0.5, 0.5)
        .setDepth(depth - 0.15);
    }

    const im = scene.add.image(wp.x, wp.y, tk)
      .setDisplaySize(dw, dh)
      .setOrigin(0.5, p.oy ?? 0.78)
      .setDepth(depth);
    if (p.flipX) im.setFlipX(true);
    if (p.angle) im.setAngle(p.angle);

    if (p.sway) {
      sways.push({
        img: im,
        y: wp.y,
        s0x: im.scaleX,
        s0y: im.scaleY,
        ph: i * 1.13,
        sp: 1.35 + (i % 5) * 0.18,
      });
    }
    if (p.spinDegPerSec) {
      spins.push({ img: im, y: wp.y, degPerSec: p.spinDegPerSec });
    }
  }

  // 5) Waterfall cascading streaks & rising mist (depth 8)
  const wfParts: WfParticle[] = [];
  for (const wf of def.waterfalls) {
    const wp = toWorld([wf.nx, wf.ny]);
    const wh = wf.h * bgS;
    const ww = wf.w * bgS;
    for (let i = 0; i < 6; i++) {
      const st = scene.add.image(wp.x + (((i % 3) - 1) * ww * 0.28), wp.y, "lm_wf_streak")
        .setDisplaySize(ww * 0.32, wh * 0.38)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.6)
        .setDepth(8);
      wfParts.push({ img: st, x0: st.x, y0: wp.y - wh * 0.45, h: wh, sp: 0.75 + (i % 3) * 0.18, ph: i / 6, kind: "streak" });
    }
    for (let i = 0; i < 5; i++) {
      const ms = scene.add.image(wp.x + (((i % 3) - 1) * ww * 0.55), wp.y + wh * 0.48, "lm_wf_mist")
        .setDisplaySize(ww * 1.5, ww * 1.2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.4)
        .setDepth(8);
      wfParts.push({ img: ms, x0: ms.x, y0: wp.y + wh * 0.48, h: wh * 0.28, sp: 0.45 + (i % 3) * 0.12, ph: i / 5, kind: "mist" });
    }
  }

  // 6) Flickering warm lantern, cottage window & standing-stone rune glows (depth 8.5)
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

    // Gentle tree breeze sway (viewport-culled)
    for (let i = 0; i < sways.length; i++) {
      const s = sways[i];
      const vis = s.y >= yLo && s.y <= yHi;
      if (s.img.visible !== vis) s.img.setVisible(vis);
      if (!vis) continue;
      const w = Math.sin(t * s.sp + s.ph);
      s.img.setAngle(w * 1.45);
      s.img.setScale(s.s0x * (1 + w * 0.012), s.s0y * (1 - w * 0.008));
    }

    // Spinning waterwheel (viewport-culled)
    for (let i = 0; i < spins.length; i++) {
      const s = spins[i];
      const vis = s.y >= yLo && s.y <= yHi;
      if (s.img.visible !== vis) s.img.setVisible(vis);
      if (!vis) continue;
      s.img.angle = (s.img.angle + s.degPerSec * dt) % 360;
    }

    // Flickering lantern / rune / boss aura glows (viewport-culled)
    for (let i = 0; i < glows.length; i++) {
      const g = glows[i];
      const vis = g.y >= yLo && g.y <= yHi;
      if (g.img.visible !== vis) g.img.setVisible(vis);
      if (!vis) continue;
      const u = 0.5 + 0.5 * Math.sin(t * g.sp + g.ph);
      g.img.setAlpha(g.aMin + (g.aMax - g.aMin) * u);
    }

    // Flowing river shimmer (viewport-culled)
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
      r.img.setAngle(Math.atan2(dy, dx) * (180 / Math.PI));
      r.img.setAlpha(0.55 * Math.sin(u * Math.PI));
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
        w.img.setAlpha(0.75 * Math.sin(u * Math.PI));
      } else {
        w.img.setPosition(w.x0 + Math.sin(t * 1.4 + w.ph * 6) * 4, w.y0 - u * w.h);
        w.img.setAlpha(0.48 * Math.sin(u * Math.PI));
      }
    }
  };

  return { WH, bg, roadPts, nodePts, update };
}
