import Phaser from "phaser";
import { LayeredChapterDef, LayeredWaterfallDef, LAYERED_CHAPTERS } from "../data/layeredCh1";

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
  mk("lm_contact", 128, 64, (ctx) => {
    ctx.save(); ctx.translate(64, 32); ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
    g.addColorStop(0, "rgba(10, 8, 4, 0.72)");
    g.addColorStop(0.6, "rgba(10, 8, 4, 0.42)");
    g.addColorStop(1, "rgba(10, 8, 4, 0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
  mk("lm_cast", 192, 96, (ctx) => {
    ctx.save(); ctx.translate(96, 48); ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 92);
    g.addColorStop(0, "rgba(22, 20, 52, 0.46)");
    g.addColorStop(0.55, "rgba(22, 20, 52, 0.26)");
    g.addColorStop(1, "rgba(22, 20, 52, 0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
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
      // v0.9.7 two-stage directional golden-hour shadows (sun from upper-left -> shadows fall lower-right)
      const isTree = p.key.startsWith("tree");
      const footW = dw * (isTree ? 0.42 : 0.86);
      const baseY = wp.y + dh * (1 - (p.oy ?? 0.78)) * 0.55;
      // (b) soft angled cast shadow, cool forest-indigo, stretched down-right
      scene.add.image(wp.x + footW * 0.30, baseY + footW * 0.10, "lm_cast")
        .setDisplaySize(footW * (isTree ? 1.9 : 1.25), footW * (isTree ? 0.62 : 0.46))
        .setOrigin(0.32, 0.5)
        .setAngle(24)
        .setDepth(depth - 0.2);
      // (a) tight dark ambient-occlusion contact shadow hugging the base
      scene.add.image(wp.x + 1, baseY + 1, "lm_contact")
        .setDisplaySize(footW * 0.98, footW * 0.30)
        .setOrigin(0.5, 0.5)
        .setDepth(depth - 0.1);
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

  const atmos = createAtmosphere(scene, def, {
    bgS, W, mapLeft: bg.x - (srcW * bgS) / 2, mapTop: bg.y - (srcH * bgS) / 2, worldW: srcW, worldH: srcH,
    toWorld, river: def.riverPoints.map(toWorld), stream: def.streamPoints.map(toWorld), waterfalls: def.waterfalls,
  });
  const updateAll = (time: number, delta: number, scrollY: number, viewH: number) => {
    update(time, delta, scrollY, viewH);
    atmos.update(time * 0.001, scrollY - 180, scrollY + viewH + 180);
  };

  return { WH, bg, roadPts, nodePts, update: updateAll };
}

// ---------------------------------------------------------------------------
// v0.9.7 atmospheric FX: pooled, viewport-culled, zero-allocation-per-frame.
// All particles are world-anchored sprites created once; update() only writes
// position / alpha / scale / angle on the ones inside the camera viewport.
// ---------------------------------------------------------------------------
interface AtmosCtx {
  bgS: number;
  W: number;
  mapLeft: number;
  mapTop: number;
  worldW: number;
  worldH: number;
  toWorld: (p: [number, number]) => Phaser.Math.Vector2;
  river: Phaser.Math.Vector2[];
  stream: Phaser.Math.Vector2[];
  waterfalls: LayeredWaterfallDef[];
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
    // fade edges so neighbouring puffs blend seamlessly
    ctx.globalCompositeOperation = "destination-in";
    const fx = ctx.createLinearGradient(0, 0, 256, 0);
    fx.addColorStop(0, "rgba(0,0,0,0)"); fx.addColorStop(0.25, "rgba(0,0,0,1)"); fx.addColorStop(0.75, "rgba(0,0,0,1)"); fx.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fx; ctx.fillRect(0, 0, 256, 128);
    const fy = ctx.createLinearGradient(0, 0, 0, 128);
    fy.addColorStop(0, "rgba(0,0,0,0)"); fy.addColorStop(0.3, "rgba(0,0,0,1)"); fy.addColorStop(0.7, "rgba(0,0,0,1)"); fy.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fy; ctx.fillRect(0, 0, 256, 128);
    ctx.globalCompositeOperation = "source-over";
  });
  mk("lm_leaf", 32, 32, (ctx) => {
    ctx.translate(16, 16); ctx.rotate(-0.6);
    const g = ctx.createLinearGradient(-12, 0, 12, 0); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#c8c8c8");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(11, -4, 0, 14); ctx.quadraticCurveTo(-11, -4, 0, -14); ctx.fill();
    ctx.strokeStyle = "rgba(90,40,10,0.6)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.stroke();
  });
  puff("lm_fog_warm", "255, 236, 206", 0.34, 9, 31);
  puff("lm_fog_cool", "206, 226, 236", 0.36, 9, 57);
  puff("lm_fog_storm", "128, 112, 160", 0.42, 10, 83);
  mk("lm_beam", 128, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, "rgba(255, 226, 150, 0.55)");
    g.addColorStop(0.6, "rgba(255, 214, 130, 0.22)");
    g.addColorStop(1, "rgba(255, 210, 120, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(44, 0); ctx.lineTo(84, 0); ctx.lineTo(124, 512); ctx.lineTo(4, 512); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = "destination-in";
    const fx = ctx.createLinearGradient(0, 0, 128, 0);
    fx.addColorStop(0, "rgba(0,0,0,0)"); fx.addColorStop(0.5, "rgba(0,0,0,1)"); fx.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fx; ctx.fillRect(0, 0, 128, 512);
  });
  mk("lm_smoke", 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(236, 232, 226, 0.62)");
    g.addColorStop(0.6, "rgba(220, 216, 212, 0.26)");
    g.addColorStop(1, "rgba(210, 206, 204, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  mk("lm_bird", 32, 16, (ctx) => {
    ctx.strokeStyle = "rgba(28, 20, 16, 0.85)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(2, 10); ctx.quadraticCurveTo(9, 2, 16, 9); ctx.quadraticCurveTo(23, 2, 30, 10); ctx.stroke();
  });
  mk("lm_drop", 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 7);
    g.addColorStop(0, "rgba(240, 252, 255, 0.95)");
    g.addColorStop(0.6, "rgba(210, 242, 255, 0.5)");
    g.addColorStop(1, "rgba(200, 240, 255, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16);
  });
  mk("lm_rain", 8, 32, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, "rgba(210, 225, 240, 0)");
    g.addColorStop(0.5, "rgba(220, 232, 245, 0.7)");
    g.addColorStop(1, "rgba(210, 225, 240, 0)");
    ctx.fillStyle = g; ctx.fillRect(3, 0, 2, 32);
  });
  mk("lm_ember", 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 7);
    g.addColorStop(0, "rgba(255, 240, 190, 1)");
    g.addColorStop(0.4, "rgba(255, 140, 50, 0.75)");
    g.addColorStop(1, "rgba(255, 80, 20, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16);
  });
  mk("lm_flash", 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
    g.addColorStop(0, "rgba(214, 206, 255, 0.9)");
    g.addColorStop(0.5, "rgba(180, 170, 240, 0.35)");
    g.addColorStop(1, "rgba(160, 150, 230, 0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  });
}

function createAtmosphere(scene: Phaser.Scene, def: LayeredChapterDef, cx: AtmosCtx) {
  ensureAtmosTextures(scene);
  const { bgS, W } = cx;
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
    // store base Y scale separately in d when needed; keep s0 as X scale
    parts.push(p);
    return p;
  };
  const ADD = Phaser.BlendModes.ADD;

  // 1) Rolling fog ribbons (biome tinted): warm valley mist low, cool mountain mist mid, storm mist at the keep
  const fogBands: [number, number, string, number][] = [
    [0.70, 0.99, "lm_fog_warm", 0.17],
    [0.50, 0.72, "lm_fog_warm", 0.15],
    [0.26, 0.50, "lm_fog_cool", 0.22],
    [0.13, 0.27, "lm_fog_cool", 0.22],
    [0.00, 0.14, "lm_fog_storm", 0.30],
  ];
  for (const [n0, n1, tex, al] of fogBands) {
    const count = Math.round((n1 - n0) * 14) + 1;
    for (let i = 0; i < count; i++) {
      const ny = n0 + (n1 - n0) * ((i + 0.5) / count);
      const y = wy(ny);
      const dir = i % 2 ? -1 : 1;
      add(tex, K_FOG, left + rnd() * mapW, y, 520 + rnd() * 260, 150 + rnd() * 70, 9.1, {
        a: dir * (7 + rnd() * 9) * bgS, alpha: al * (0.8 + rnd() * 0.4), yMin: y - 120, yMax: y + 120,
        blend: tex === "lm_fog_storm" ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.SCREEN,
      });
    }
  }
  // extra fog pooled over the river valley & waterfall plunge pool
  for (const [nx, ny, tex] of [[0.36, 0.79, "lm_fog_warm"], [0.66, 0.365, "lm_fog_cool"], [0.72, 0.372, "lm_fog_cool"]] as [number, number, string][]) {
    add(tex, K_FOG, wx(nx), wy(ny), 420, 140, 9.1, { a: 6 * bgS, alpha: 0.22, blend: Phaser.BlendModes.SCREEN, yMin: wy(ny) - 120, yMax: wy(ny) + 120 });
  }

  // 2) Golden-hour sunbeams across the lower meadow & village
  for (let i = 0; i < 4; i++) {
    const ny = 0.76 + i * 0.055;
    const x = left + mapW * (0.15 + i * 0.22);
    const p = add("lm_beam", K_BEAM, x, wy(ny), 150, 760, 9.0, { blend: ADD, alpha: 0.20 + (i % 2) * 0.06, sp: 0.35 + i * 0.07, yMin: wy(ny) - 420, yMax: wy(ny) + 420 });
    p.img.setAngle(24);
  }

  // 3) Tumbling autumn leaves (lower half, drifting down-right)
  const leafTints = [0xffb43a, 0xf08a2a, 0xd8452a, 0xffd36a];
  for (let i = 0; i < 26; i++) {
    const ny = 0.42 + rnd() * 0.57;
    const y = wy(ny);
    add("lm_leaf", K_LEAF, left + rnd() * mapW, y, 11 + rnd() * 8, 11 + rnd() * 8, 9.3, {
      tint: leafTints[i % 4], a: 420 * bgS, b: (26 + rnd() * 22) * bgS, c: (14 + rnd() * 18) * bgS, alpha: 0.9,
      sp: 0.8 + rnd() * 0.8, yMin: y - 260, yMax: y + 260,
    });
  }

  // 4) Chimney smoke from the village cottages
  const chimneys: [number, number][] = [[0.262, 0.8725], [0.222, 0.8195], [0.158, 0.4665]];
  for (const [nx, ny] of chimneys) {
    for (let k = 0; k < 6; k++) {
      const x = wx(nx), y = wy(ny);
      add("lm_smoke", K_SMOKE, x, y, 26, 26, 9.2, { ph: k / 6, sp: 0.16, a: 34 * bgS, b: 120 * bgS, alpha: 0.62, yMin: y - 160, yMax: y + 40 });
    }
  }

  // 5) Gliding silhouette birds over the meadow
  for (let i = 0; i < 3; i++) {
    const ny = 0.80 + i * 0.06;
    add("lm_bird", K_BIRD, left, wy(ny), 22, 11, 9.3, { sp: 0.035 + i * 0.01, ph: i * 0.37, a: (i % 2 ? -1 : 1), alpha: 0.8, yMin: wy(ny) - 60, yMax: wy(ny) + 60 });
  }

  // 6) River foam drifting downstream
  const foamPath = (pts: Phaser.Math.Vector2[], n: number, size: number) => {
    if (pts.length < 2) return;
    const ys = pts.map((p) => p.y);
    for (let i = 0; i < n; i++) {
      const p = add("lm_drop", K_FOAM, pts[0].x, pts[0].y, size, size * 0.6, 1.5, { ph: i / n, sp: 0.035 + (i % 3) * 0.008, alpha: 0.55, yMin: Math.min(...ys) - 40, yMax: Math.max(...ys) + 40 });
      (p as any).pts = pts;
      p.a = ((i % 5) - 2) * 9 * bgS;
    }
  };
  foamPath(cx.river, 14, 16);
  foamPath(cx.stream, 6, 11);

  // 7) Fireflies around standing stones & lantern market
  for (const [nx, ny, rx, ry, n] of [[0.59, 0.64, 0.20, 0.035, 12], [0.42, 0.49, 0.26, 0.04, 12], [0.30, 0.86, 0.22, 0.04, 6]] as number[][]) {
    for (let i = 0; i < n; i++) {
      const x = wx(nx + (rnd() - 0.5) * rx * 2), y = wy(ny + (rnd() - 0.5) * ry * 2);
      add("lm_ember", K_FIREFLY, x, y, 9, 9, 9.3, { blend: ADD, tint: 0xd8ff7a, a: (10 + rnd() * 16) * bgS, b: (8 + rnd() * 12) * bgS, sp: 0.5 + rnd() * 0.8, alpha: 0.9, yMin: y - 60, yMax: y + 60 });
    }
  }
  // 8) Rising arcane rune motes at the standing stones
  for (let i = 0; i < 12; i++) {
    const x = wx(0.59 + (rnd() - 0.5) * 0.2), y = wy(0.645);
    add("spark", K_RUNE, x, y, 10, 10, 9.3, { blend: ADD, tint: i % 3 ? 0x6cf0ff : 0xffd878, ph: i / 12, sp: 0.18 + rnd() * 0.1, b: 150 * bgS, a: 14 * bgS, alpha: 0.9, yMin: y - 180, yMax: y + 30 });
  }

  // 9) Waterfall spray droplets + rising mist at the plunge pool; waterwheel droplet spray
  for (const wf of cx.waterfalls) {
    const wp = cx.toWorld([wf.nx, wf.ny]);
    for (let i = 0; i < 12; i++) {
      add("lm_drop", K_SPRAY, wp.x, wp.y + wf.h * 0.45 * bgS, 7 + rnd() * 5, 7 + rnd() * 5, 9.2, { ph: i / 12, sp: 0.7 + rnd() * 0.5, a: (rnd() - 0.5) * wf.w * 3.2 * bgS, b: (30 + rnd() * 30) * bgS, alpha: 0.85, yMin: wp.y - 120, yMax: wp.y + 160 });
    }
  }
  {
    const ww = cx.toWorld([0.24, 0.7627]);
    for (let i = 0; i < 7; i++) {
      add("lm_drop", K_SPRAY, ww.x - 30 * bgS, ww.y + 30 * bgS, 5 + rnd() * 3, 5 + rnd() * 3, 9.2, { ph: i / 7, sp: 0.9 + rnd() * 0.4, a: -(14 + rnd() * 26) * bgS, b: (16 + rnd() * 14) * bgS, alpha: 0.8, yMin: ww.y - 80, yMax: ww.y + 80 });
    }
  }

  // 10) Highland drizzle wisps around the waterfall switchback & abbey
  for (let i = 0; i < 22; i++) {
    const ny = 0.15 + rnd() * 0.27;
    const y = wy(ny);
    add("lm_rain", K_DRIZZLE, left + rnd() * mapW, y, 5, 26, 9.3, { b: 520 * bgS, ph: rnd(), sp: 0.55 + rnd() * 0.3, alpha: 0.42, yMin: y - 300, yMax: y + 300 });
  }
  // 11) Pale-teal spectral wisps around the abbey ruins
  for (let i = 0; i < 7; i++) {
    const x = wx(0.565 + (rnd() - 0.5) * 0.34), y = wy(0.205 + (rnd() - 0.5) * 0.05);
    add("lm_smoke", K_WISP, x, y, 46, 30, 9.3, { blend: ADD, tint: 0x7fffe0, a: 26 * bgS, b: 18 * bgS, sp: 0.25 + rnd() * 0.3, alpha: 0.5, yMin: y - 60, yMax: y + 60 });
  }

  // 12) Boss summit: swirling storm mist, rising embers & ash, distant lightning
  for (let i = 0; i < 4; i++) {
    const y = wy(0.03 + i * 0.03);
    add("lm_fog_storm", K_STORM, left + rnd() * mapW, y, 560, 190, 9.1, { a: (i % 2 ? -1 : 1) * 12 * bgS, alpha: 0.30, yMin: y - 140, yMax: y + 140 });
  }
  for (let i = 0; i < 22; i++) {
    const x = left + rnd() * mapW, y = wy(0.02 + rnd() * 0.12);
    add("lm_ember", K_EMBER, x, y, 6 + rnd() * 6, 6 + rnd() * 6, 9.3, { blend: ADD, tint: i % 4 === 0 ? 0x998f88 : 0xffa040, ph: rnd(), sp: 0.12 + rnd() * 0.1, b: 420 * bgS, a: 18 * bgS, alpha: 0.9, yMin: y - 440, yMax: y + 40 });
  }
  const flashes: Phaser.GameObjects.Image[] = [];
  for (const [nx, ny] of [[0.18, 0.035], [0.82, 0.05]] as [number, number][]) {
    flashes.push(scene.add.image(wx(nx), wy(ny), "lm_flash").setDisplaySize(520 * bgS, 380 * bgS).setBlendMode(ADD).setAlpha(0).setDepth(2.5));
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
          const tw = Math.sin(t * (1.6 + p.sp) + p.ph * 12) ;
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
          // ballistic arc: outward and up then falling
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
    // distant lightning: double flash every ~6.5 s, only when the summit is on screen
    const topVis = wy(0.12) >= yLo && wy(0.0) <= yHi;
    let fa = 0;
    if (topVis) {
      const c = (t % 6.5);
      if (c < 0.12) fa = c / 0.12;
      else if (c < 0.3) fa = 1 - (c - 0.12) / 0.18;
      else if (c < 0.42) fa = (c - 0.3) / 0.12 * 0.7;
      else if (c < 0.7) fa = 0.7 * (1 - (c - 0.42) / 0.28);
    }
    for (let i = 0; i < flashes.length; i++) {
      if (flashes[i].visible !== topVis) flashes[i].setVisible(topVis);
      if (topVis) flashes[i].setAlpha(fa * 0.75);
    }
  };
  return { update, count: parts.length };
}
