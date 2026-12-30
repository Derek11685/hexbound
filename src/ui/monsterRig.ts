import Phaser from "phaser";

/**
 * Shared, reusable 60fps Monster & Boss Stage + Articulated Animation System.
 *
 * Every existing and future monster or boss gets:
 *  1. Automatic alpha-bounds measurement -> true horizontal centering & foot-plane grounding.
 *  2. Grounded 3D stage shadows (tight contact shadow + soft cast shadow) + chapter rim aura.
 *  3. Auto-articulated 60fps living idle animation (independent breathing torso, moving
 *     left/right limbs/appendages, head sway, weight shift) — or hand-authored multi-part
 *     wings/body when available (e.g. Shadow Dragon).
 *  4. Smooth 60fps hit recoil, attack wind-up/lunge, freeze shiver, and death collapse.
 *
 * How to add a future monster or boss:
 *  - Add its transparent .webp sprite to public/assets/v2/ and register it in BootScene.ts.
 *  - Register the enemy in ENEMIES (src/engine/game.ts) or boss in chapter*.json.
 *  - Optionally add an entry to MONSTER_PROFILES below if it needs a non-default motion
 *    archetype ("arachnid" | "biped" | "beast" | "floating" | "serpent" | "tentacle" | "heavy" | "winged").
 *    Otherwise it automatically uses the grounded "biped" profile with auto-bounds & full animation.
 */

export type RigArchetype = "arachnid" | "biped" | "beast" | "floating" | "serpent" | "tentacle" | "heavy" | "winged";

export interface RigProfile {
  archetype: RigArchetype;
  /** True only for genuinely hovering/floating spirits; spiders and ground creatures stay planted! */
  floating?: boolean;
  /** Hover height above the 3D ground plane (in design px) when floating is true. */
  hoverHeight?: number;
  /** Optional scale multiplier for visual presence (defaults to 1.0). */
  scaleBias?: number;
  /** Optional override for split ratios (fractions of visible height/width). */
  headSplit?: number;
  limbInset?: number;
}

export const MONSTER_PROFILES: Record<string, RigProfile> = {
  // Chapter 1
  goblin:       { archetype: "biped" },
  shadowwolf:   { archetype: "beast", headSplit: 0.56, limbInset: 0.30 },
  thornbeast:   { archetype: "heavy", headSplit: 0.50, limbInset: 0.32 },
  boss_dragon:  { archetype: "winged" },
  // Chapter 2
  iceimp:       { archetype: "biped", headSplit: 0.52 },
  frostwolf:    { archetype: "beast", headSplit: 0.56, limbInset: 0.30 },
  yeti:         { archetype: "heavy", headSplit: 0.48, limbInset: 0.32 },
  boss_wyrm:    { archetype: "serpent", headSplit: 0.55, limbInset: 0.28 },
  // Chapter 3
  spider:       { archetype: "arachnid", floating: false, headSplit: 0.54, limbInset: 0.34 },
  webwraith:    { archetype: "floating", floating: true, hoverHeight: 12, headSplit: 0.50 },
  deadtree:     { archetype: "heavy", headSplit: 0.48, limbInset: 0.32 },
  boss_widow:   { archetype: "arachnid", floating: false, headSplit: 0.52, limbInset: 0.33 },
  // Chapter 4
  gearling:     { archetype: "biped" },
  brassscorp:   { archetype: "arachnid", floating: false, headSplit: 0.54, limbInset: 0.34 },
  steamknight:  { archetype: "heavy", headSplit: 0.48, limbInset: 0.32 },
  boss_golem:   { archetype: "heavy", headSplit: 0.46, limbInset: 0.31 },
  // Chapter 5
  swamphag:     { archetype: "biped", headSplit: 0.50, limbInset: 0.32 },
  bogtoad:      { archetype: "beast", headSplit: 0.56, limbInset: 0.30 },
  mudgolem:     { archetype: "heavy", headSplit: 0.48, limbInset: 0.32 },
  boss_witch:   { archetype: "biped", headSplit: 0.50, limbInset: 0.31 },
  // Chapter 6
  scarab:       { archetype: "arachnid", floating: false, headSplit: 0.56, limbInset: 0.34 },
  jackal:       { archetype: "biped", headSplit: 0.48, limbInset: 0.32 },
  sandgolem:    { archetype: "heavy", headSplit: 0.48, limbInset: 0.32 },
  boss_sphinx:  { archetype: "heavy", headSplit: 0.52, limbInset: 0.28 },
  // Chapter 7
  puffer:       { archetype: "floating", floating: true, hoverHeight: 12, headSplit: 0.52, limbInset: 0.30 },
  naga:         { archetype: "serpent", headSplit: 0.50, limbInset: 0.32 },
  crabturtle:   { archetype: "arachnid", floating: false, headSplit: 0.54, limbInset: 0.33 },
  boss_kraken:  { archetype: "tentacle", headSplit: 0.54, limbInset: 0.32 },
  // Chapter 8
  stormwisp:    { archetype: "floating", floating: true, hoverHeight: 14, headSplit: 0.50, limbInset: 0.30 },
  gargoyle:     { archetype: "winged", headSplit: 0.50, limbInset: 0.33 },
  stormknight:  { archetype: "heavy", headSplit: 0.48, limbInset: 0.32 },
  boss_lich:    { archetype: "biped", headSplit: 0.48, limbInset: 0.32 },
};

export interface SpriteBounds {
  w: number;
  h: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  visW: number;
  visH: number;
  cxFrac: number;
  botFrac: number;
  topFrac: number;
}

const BOUNDS_CACHE = new Map<string, SpriteBounds>();

/** Measure opaque pixel bounds once per texture key so every monster/boss is centered & grounded accurately. */
export function measureSpriteBounds(scene: Phaser.Scene, texKey: string): SpriteBounds {
  const cached = BOUNDS_CACHE.get(texKey);
  if (cached) return cached;
  const img = scene.textures.get(texKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = img.width || 1, h = img.height || 1;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  let found = false;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4 + 3] > 20) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        found = true;
      }
    }
  }
  if (!found) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
  const visW = Math.max(1, x1 - x0 + 1);
  const visH = Math.max(1, y1 - y0 + 1);
  const bounds: SpriteBounds = {
    w, h, x0, y0, x1, y1, visW, visH,
    cxFrac: (x0 + x1 + 1) / 2 / w,
    botFrac: (y1 + 1) / h,
    topFrac: y0 / h,
  };
  BOUNDS_CACHE.set(texKey, bounds);
  return bounds;
}

/** Smoothstep helper for seam-free feathered part masks. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

interface PartKeys {
  core: string;
  upper: string;
  left: string;
  right: string;
  leftPivotX: number;
  leftPivotY: number;
  rightPivotX: number;
  rightPivotY: number;
  upperPivotX: number;
  upperPivotY: number;
}

const PART_CACHE = new Map<string, PartKeys>();

/**
 * Partition any single monster/boss texture into 4 seam-free feathered layers
 * (core/lower-body, upper-torso/head, left-limb, right-limb) once and cache them in Phaser textures.
 * Zero per-frame canvas work — pure GPU sprite transforms at 60fps.
 */
function ensureArticulatedParts(scene: Phaser.Scene, texKey: string, bounds: SpriteBounds, profile: RigProfile): PartKeys {
  const cacheKey = `${texKey}_${profile.archetype}`;
  const existing = PART_CACHE.get(cacheKey);
  if (existing && scene.textures.exists(existing.core)) return existing;

  const img = scene.textures.get(texKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = bounds.w, h = bounds.h;
  const srcC = document.createElement("canvas");
  srcC.width = w; srcC.height = h;
  const sctx = srcC.getContext("2d")!;
  sctx.drawImage(img, 0, 0);
  const srcData = sctx.getImageData(0, 0, w, h).data;

  const headSplit = profile.headSplit ?? 0.50;
  const limbInset = profile.limbInset ?? 0.32;
  const isArachnid = profile.archetype === "arachnid" || profile.archetype === "tentacle";

  const makeLayer = (key: string, weightFn: (u: number, v: number) => number) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, h)!;
    const ctx = tex.getContext();
    const out = ctx.createImageData(w, h);
    const dst = out.data;
    const invW = 1 / bounds.visW;
    const invH = 1 / bounds.visH;
    for (let y = 0; y < h; y++) {
      const v = (y - bounds.y0) * invH;
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        const idx = row + x * 4;
        const a = srcData[idx + 3];
        if (a === 0) continue;
        const u = (x - bounds.x0) * invW;
        const wt = weightFn(u, v);
        if (wt <= 0.004) continue;
        dst[idx] = srcData[idx];
        dst[idx + 1] = srcData[idx + 1];
        dst[idx + 2] = srcData[idx + 2];
        dst[idx + 3] = Math.min(255, Math.round(a * wt));
      }
    }
    ctx.putImageData(out, 0, 0);
    tex.refresh();
  };

  const f = 0.09; // soft feather band width
  const limbTop = isArachnid ? 0.16 : 0.12;
  const limbBot = isArachnid ? 0.98 : 0.84;

  const wLeft = (u: number, v: number) => {
    const hMask = 1 - smoothstep(limbInset - f, limbInset + f * 0.6, u);
    const vMask = smoothstep(limbTop - f, limbTop + f, v) * (1 - smoothstep(limbBot - f, limbBot + f, v));
    return hMask * vMask;
  };
  const wRight = (u: number, v: number) => {
    const hMask = smoothstep(1 - limbInset - f * 0.6, 1 - limbInset + f, u);
    const vMask = smoothstep(limbTop - f, limbTop + f, v) * (1 - smoothstep(limbBot - f, limbBot + f, v));
    return hMask * vMask;
  };
  const wUpper = (u: number, v: number) => {
    const rem = Math.max(0, 1 - Math.max(wLeft(u, v), wRight(u, v)));
    // Slight overlap into lower torso so head/chest tilt never cracks open
    const vMask = 1 - smoothstep(headSplit - f, headSplit + f * 1.1, v);
    return rem * vMask;
  };
  const wCore = (u: number, v: number) => {
    // Core carries lower legs/ground base + subtle overlap behind joints so rotations never expose gaps
    const l = wLeft(u, v), r = wRight(u, v), up = wUpper(u, v);
    const sum = l + r + up;
    return Math.min(1, Math.max(0, 1.18 - sum));
  };

  const coreKey = `rig_${cacheKey}_core`;
  const upperKey = `rig_${cacheKey}_upper`;
  const leftKey = `rig_${cacheKey}_left`;
  const rightKey = `rig_${cacheKey}_right`;

  makeLayer(coreKey, wCore);
  makeLayer(upperKey, wUpper);
  makeLayer(leftKey, wLeft);
  makeLayer(rightKey, wRight);

  const info: PartKeys = {
    core: coreKey,
    upper: upperKey,
    left: leftKey,
    right: rightKey,
    leftPivotX: bounds.x0 + bounds.visW * (limbInset + 0.04),
    leftPivotY: bounds.y0 + bounds.visH * (isArachnid ? 0.56 : 0.44),
    rightPivotX: bounds.x0 + bounds.visW * (1 - limbInset - 0.04),
    rightPivotY: bounds.y0 + bounds.visH * (isArachnid ? 0.56 : 0.44),
    upperPivotX: bounds.x0 + bounds.visW * 0.50,
    upperPivotY: bounds.y0 + bounds.visH * headSplit,
  };
  PART_CACHE.set(cacheKey, info);
  return info;
}

export interface MonsterRigConfig {
  scene: Phaser.Scene;
  /** Layer/container to attach the rig's visual elements to. */
  parent: Phaser.GameObjects.Container;
  /** Enemy id (e.g. "spider", "iceimp") or boss art key (e.g. "boss_widow", "boss_dragon"). */
  id: string;
  /** Texture key to render (for non-dragon bosses, resolves *_sprite automatically when present). */
  texKey: string;
  /** Center X on screen (typically W / 2). */
  x: number;
  /** Ground floor Y on screen where the creature's feet touch the 3D landscape. */
  groundY: number;
  /** Top clearance Y (below MOVES medallion). */
  topY: number;
  /** Maximum allowed display width on screen. */
  maxW: number;
  /** Lower top limit for wider battle monsters, keeping them below the side title and boosters. */
  wideTopY?: number;
  /** Chapter accent tint for subtle ambient rim/ground glow. */
  accent: number;
  /** True for bosses (larger presence, deeper ground shadows). */
  isBoss: boolean;
}

/**
 * Resolve the clean transparent sprite key for any boss or monster.
 * Uses *_sprite cutout if loaded in BootScene, otherwise falls back to texKey.
 */
export function resolveMonsterTexture(scene: Phaser.Scene, texKey: string): string {
  const cutout = texKey + "_sprite";
  if (scene.textures.exists(cutout)) return cutout;
  return texKey;
}

export class MonsterRig {
  readonly scene: Phaser.Scene;
  readonly id: string;
  readonly texKey: string;
  readonly isBoss: boolean;
  readonly profile: RigProfile;
  readonly bounds: SpriteBounds;

  readonly root: Phaser.GameObjects.Container;
  readonly aura: Phaser.GameObjects.Image;
  readonly castShadow: Phaser.GameObjects.Image;
  readonly contactShadow: Phaser.GameObjects.Image;

  readonly coreImg: Phaser.GameObjects.Image;
  readonly upperImg?: Phaser.GameObjects.Image;
  readonly leftImg?: Phaser.GameObjects.Image;
  readonly rightImg?: Phaser.GameObjects.Image;
  readonly allParts: Phaser.GameObjects.Image[];

  readonly baseScale: number;
  readonly x: number;
  readonly groundY: number;
  readonly displayW: number;
  readonly displayH: number;

  // 60fps animation state
  private time = Math.random() * 6;
  private hit = 0;
  private hitDir = 1;
  private flashMs = 0;
  private flashColor = 0xffffff;
  private frozenMs = 0;
  private attack = 0;
  private death = 0;
  dead = false;
  entering = false;

  // Base part local offsets
  private upperBaseY = 0;
  private leftBaseX = 0;
  private leftBaseY = 0;
  private rightBaseX = 0;
  private rightBaseY = 0;

  constructor(cfg: MonsterRigConfig) {
    this.scene = cfg.scene;
    this.id = cfg.id;
    this.isBoss = cfg.isBoss;
    this.texKey = resolveMonsterTexture(cfg.scene, cfg.texKey);
    this.profile = MONSTER_PROFILES[cfg.id] ?? { archetype: "biped" };
    this.bounds = measureSpriteBounds(cfg.scene, this.texKey);

    let stageTop = cfg.topY;
    if (cfg.wideTopY !== undefined) {
      const fullWidth = (cfg.groundY - cfg.topY) * this.bounds.visW / this.bounds.visH;
      if (fullWidth > 108) stageTop = Math.max(stageTop, cfg.wideTopY);
    }
    const availH = Math.max(76, cfg.groundY - stageTop);
    const bias = this.profile.scaleBias ?? 1.0;
    const fitH = (availH * 0.98) / this.bounds.visH;
    const fitW = (cfg.maxW * bias) / this.bounds.visW;
    this.baseScale = Math.min(fitH, fitW);
    this.displayW = this.bounds.visW * this.baseScale;
    this.displayH = this.bounds.visH * this.baseScale;
    this.x = cfg.x;
    this.groundY = cfg.groundY;

    const hoverY = this.profile.floating ? (this.profile.hoverHeight ?? 12) : 0;

    // 1. Subtle chapter-matched rim/atmosphere aura behind the creature
    this.aura = cfg.scene.add.image(this.x, this.groundY - hoverY - this.displayH * 0.48, "glow")
      .setDisplaySize(Math.max(130, this.displayW * 1.32), Math.max(115, this.displayH * 1.08))
      .setTint(cfg.accent)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(cfg.isBoss ? 0.05 : 0.10);

    // 2. Grounded 3D floor-plane shadows (wide soft ambient cast shadow + tight dark foot contact occlusion)
    const shW = Math.max(82, this.displayW * (this.profile.floating ? 0.72 : 0.88));
    const shH = Math.max(14, Math.min(30, this.displayH * 0.15));
    this.castShadow = cfg.scene.add.image(this.x, this.groundY + 1, "glow")
      .setDisplaySize(shW * 1.18, shH * 1.35)
      .setTint(0x04020a)
      .setAlpha(this.profile.floating ? 0.46 : 0.72);
    this.contactShadow = cfg.scene.add.image(this.x, this.groundY, "glow")
      .setDisplaySize(shW * 0.72, shH * 0.62)
      .setTint(0x020106)
      .setAlpha(this.profile.floating ? 0.30 : 0.88);

    // 3. Articulated rig container pivoted at visual bottom-center on the 3D floor
    this.root = cfg.scene.add.container(this.x, this.groundY - hoverY).setScale(this.baseScale);
    const parts = ensureArticulatedParts(cfg.scene, this.texKey, this.bounds, this.profile);
    const footX = this.bounds.cxFrac * this.bounds.w;
    const footY = this.bounds.botFrac * this.bounds.h;

    this.coreImg = cfg.scene.add.image(0, 0, parts.core)
      .setOrigin(this.bounds.cxFrac, this.bounds.botFrac);

    this.leftBaseX = parts.leftPivotX - footX;
    this.leftBaseY = parts.leftPivotY - footY;
    this.leftImg = cfg.scene.add.image(this.leftBaseX, this.leftBaseY, parts.left)
      .setOrigin(parts.leftPivotX / this.bounds.w, parts.leftPivotY / this.bounds.h);

    this.rightBaseX = parts.rightPivotX - footX;
    this.rightBaseY = parts.rightPivotY - footY;
    this.rightImg = cfg.scene.add.image(this.rightBaseX, this.rightBaseY, parts.right)
      .setOrigin(parts.rightPivotX / this.bounds.w, parts.rightPivotY / this.bounds.h);

    this.upperBaseY = parts.upperPivotY - footY;
    this.upperImg = cfg.scene.add.image(parts.upperPivotX - footX, this.upperBaseY, parts.upper)
      .setOrigin(parts.upperPivotX / this.bounds.w, parts.upperPivotY / this.bounds.h);

    this.root.add([this.leftImg, this.rightImg, this.coreImg, this.upperImg]);
    this.allParts = [this.leftImg, this.rightImg, this.coreImg, this.upperImg];

    cfg.parent.add([this.aura, this.castShadow, this.contactShadow, this.root]);
  }

  /** Trigger hit recoil & flash. */
  triggerHit(weak: boolean, color = 0xffffff) {
    if (this.dead) return;
    this.hit = 1;
    this.hitDir = Math.random() < 0.5 ? -1 : 1;
    this.flashMs = weak ? 210 : 165;
    this.flashColor = weak ? 0xffa67a : (color || 0xffc4c4);
  }

  /** Trigger frost freeze tint & shiver. */
  triggerFreeze(ms = 900) {
    if (this.dead) return;
    this.frozenMs = Math.max(this.frozenMs, ms);
  }

  /** Play smooth 60fps wind-up -> lunge -> recovery attack animation. */
  async playAttack(): Promise<void> {
    if (this.dead || !this.root.active) return;
    this.scene.tweens.killTweensOf(this);
    this.attack = 0;
    await new Promise<void>((res) => this.scene.tweens.add({ targets: this, attack: -0.65, duration: 150, ease: "Sine.out", onComplete: () => res() }));
    if (this.dead || !this.root.active) return;
    await new Promise<void>((res) => this.scene.tweens.add({ targets: this, attack: 1.0, duration: 130, ease: "Back.out", onComplete: () => res() }));
    if (this.dead || !this.root.active) return;
    await new Promise<void>((res) => this.scene.tweens.add({ targets: this, attack: 0, duration: 280, ease: "Sine.inOut", onComplete: () => res() }));
  }

  /** Play dramatic collapse & dissolve on defeat. */
  playDeath(onDone?: () => void) {
    if (this.dead) return;
    this.dead = true;
    this.scene.tweens.killTweensOf(this);
    this.attack = 0;
    this.flashMs = 260;
    this.flashColor = 0xb982ff;
    this.scene.tweens.add({ targets: this, death: 1, duration: 540, ease: "Quad.in" });
    this.scene.tweens.add({
      targets: this.root,
      alpha: 0,
      delay: 120,
      duration: 420,
      ease: "Quad.in",
      onComplete: () => {
        this.destroy();
        onDone?.();
      },
    });
    this.scene.tweens.add({ targets: [this.castShadow, this.contactShadow, this.aura], alpha: 0, duration: 360 });
  }

  /** Slide-in entrance for replacement minions. */
  playEntrance(fromX: number, onDone?: () => void) {
    this.entering = true;
    this.root.setX(fromX);
    this.castShadow.setAlpha(0);
    this.contactShadow.setAlpha(0);
    this.scene.tweens.add({
      targets: this.root,
      x: this.x,
      duration: 420,
      ease: "Back.out",
      onComplete: () => {
        this.entering = false;
        onDone?.();
      },
    });
    this.scene.tweens.add({ targets: this.castShadow, alpha: this.profile.floating ? 0.46 : 0.72, duration: 400 });
    this.scene.tweens.add({ targets: this.contactShadow, alpha: this.profile.floating ? 0.30 : 0.88, duration: 400 });
  }

  /** Advance all 60fps living motion, limb articulation, and reaction curves. */
  update(delta: number) {
    if (!this.root.active) return;
    const dt = Math.min(delta, 50);
    const speedMul = this.frozenMs > 0 ? 0.25 : 1.0;
    this.time += (dt / 1000) * speedMul;
    this.hit = Math.max(0, this.hit - dt / 290);
    this.flashMs = Math.max(0, this.flashMs - dt);
    this.frozenMs = Math.max(0, this.frozenMs - dt);

    const t = this.time;
    const arch = this.profile.archetype;
    const hoverBase = this.profile.floating ? (this.profile.hoverHeight ?? 12) : 0;

    // Archetype-tuned living motion frequencies & amplitudes
    const breathFreq = arch === "heavy" ? 1.8 : arch === "arachnid" ? 2.8 : arch === "floating" ? 2.4 : 2.3;
    const breath = (1 - Math.cos(t * breathFreq)) * 0.5;
    const limbWaveA = Math.sin(t * (arch === "arachnid" ? 3.8 : arch === "tentacle" ? 2.9 : 2.5));
    const limbWaveB = Math.sin(t * (arch === "arachnid" ? 3.8 : arch === "tentacle" ? 2.9 : 2.5) + (arch === "arachnid" ? 2.2 : 1.4));
    const headWave = Math.sin(t * 1.65 - 0.6);

    const hitWave = Math.sin(this.hit * Math.PI);
    const shiver = this.frozenMs > 0 ? Math.sin(t * 48) * 1.2 : 0;
    const hitShake = Math.sin(this.hit * Math.PI * 5) * this.hit;

    // Whole-rig grounded transform (feet stay pinned at groundY for grounded creatures)
    let sx = 1 - 0.012 * breath + 0.055 * this.attack - 0.03 * hitWave;
    let sy = 1 + 0.026 * breath + 0.05 * this.attack - 0.04 * hitWave;
    let rootAngle = Math.sin(t * 1.2) * (arch === "heavy" ? 0.55 : 0.9) + this.hitDir * 3.8 * hitWave + hitShake * 1.8;
    let px = this.x + this.hitDir * 6 * hitWave + hitShake * 2.5 + shiver;
    let py = this.groundY - hoverBase + (this.profile.floating ? Math.sin(t * 2.5) * 5.5 : 0) + this.attack * 5;

    if (this.dead) {
      sx *= 1 + 0.14 * this.death;
      sy *= 1 - 0.40 * this.death;
      rootAngle += this.hitDir * 9 * this.death;
      py -= 10 * this.death;
    }

    if (!this.entering) this.root.setX(px);
    this.root.setY(py).setScale(this.baseScale * sx, this.baseScale * sy).setAngle(rootAngle);

    // Independent upper torso & head breathing / scanning / recoil
    if (this.upperImg) {
      const uBreath = arch === "heavy" ? 0.034 : 0.028;
      const uTilt = headWave * (arch === "heavy" ? 1.5 : arch === "serpent" ? 3.2 : 2.3) + this.hitDir * 4.5 * hitWave - this.attack * 2.5;
      this.upperImg
        .setY(this.upperBaseY - breath * this.bounds.visH * 0.018 + this.attack * this.bounds.visH * 0.02)
        .setScale(1 - uBreath * 0.35 * breath, 1 + uBreath * breath)
        .setAngle(uTilt);
    }

    // Independent left & right limb/leg/tentacle/wing articulation
    if (this.leftImg && this.rightImg) {
      const limbAmp = arch === "arachnid" ? 4.2 : arch === "tentacle" ? 5.2 : arch === "winged" ? 4.8 : arch === "serpent" ? 3.8 : arch === "heavy" ? 2.4 : 3.2;
      const atkSpread = this.attack * 7.5;
      const hitFlinch = hitWave * 5.0;
      const lAng = limbWaveA * limbAmp + atkSpread + hitFlinch;
      const rAng = -limbWaveB * limbAmp - atkSpread - hitFlinch;
      const lLift = arch === "arachnid" ? Math.max(0, limbWaveA) * this.bounds.visH * 0.016 : limbWaveA * this.bounds.visH * 0.010;
      const rLift = arch === "arachnid" ? Math.max(0, limbWaveB) * this.bounds.visH * 0.016 : limbWaveB * this.bounds.visH * 0.010;
      this.leftImg.setPosition(this.leftBaseX, this.leftBaseY - lLift).setAngle(lAng);
      this.rightImg.setPosition(this.rightBaseX, this.rightBaseY - rLift).setAngle(rAng);
    }

    // Shadow subtly responds to breathing, hover height, and attack lunge
    const shScale = 1 + 0.04 * (1 - breath) + 0.08 * this.attack - (this.profile.floating ? Math.sin(t * 2.5) * 0.05 : 0);
    if (!this.dead && !this.entering) {
      this.castShadow.setScale(
        (this.castShadow.displayWidth / this.castShadow.width) * (shScale / (this.castShadow.getData("prevSh") || 1)),
        this.castShadow.scaleY
      );
      this.castShadow.setData("prevSh", shScale);
      this.contactShadow.setX(this.root.x);
      this.castShadow.setX(this.root.x);
      this.aura.setAlpha((this.isBoss ? 0.04 : 0.08) + breath * 0.06 + Math.max(0, this.attack) * 0.18 + hitWave * 0.10);
    }

    // Crisp hit / freeze / attack tint feedback
    for (const part of this.allParts) {
      if (this.flashMs > 125) part.setTintFill(0xffffff);
      else if (this.flashMs > 0) part.setTint(this.flashColor);
      else if (this.frozenMs > 0) part.setTint(0x9fdcff);
      else part.clearTint();
    }
  }

  destroy() {
    this.aura.destroy();
    this.castShadow.destroy();
    this.contactShadow.destroy();
    this.root.destroy();
  }
}
