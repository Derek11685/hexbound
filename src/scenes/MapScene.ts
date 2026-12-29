import Phaser from "phaser";
import { setupView, text, goldText, View, shakeCam, goScene, settleCam } from "../ui/view";
import { installMapInput } from "../ui/mapInput";
import { button, iconButton, drawBack, drawGear, drawSword, panel, modal, ornateFrame, GOLD, ensureCoin, circleTexture } from "../ui/widgets";
import { openSettings } from "../ui/settings";
import { bossPortraitTexture, bossRingTexture } from "../ui/bossPortrait";
import { alignInk, alignContainerText, inkHeight, inkWidth, stackRows, topbarWell, distributeRows, modalWell } from "../ui/textAlign";
import { save, totalStars, persist, betaMap } from "../meta/save";
import { sfx } from "../audio/sfx";
import { economy, BoosterId } from "../meta/economy";
import { CHAPTERS, CHESTS, chestState, openChest, BOOSTERS, PRE_BOOSTERS, dailyAvailable, DAILY_ID, levelById, maxChapter, visibleMaxChapter, canOpenLevel, CHAPTER_STYLE, CHAPTER_ROADS, CHAPTER_NODES, CHAPTER_WORLD } from "../meta/progression";
import { LevelDef, COLORS } from "../engine/types";
import { ownedRelics, unclaimedRelics } from "../meta/relics";
import { getLives, canStartLevel, formatTimer } from "../meta/lives";
import { unclaimedPassCount } from "../meta/pass";
import { openLivesModal } from "../ui/livesModal";
import { openShopModal } from "../ui/shopModal";
import { openPassModal } from "../ui/passModal";
import { getLayeredChapter, preloadLayeredChapter, createLayeredMap, LayeredMapHandle } from "./LayeredMap";

/** Passed from a won level (v0.7.1) so the map can celebrate without a popup. */
export interface WinReturn { id: number; stars: number; score: number; gold: number; xp: number; booster?: string; rankUp: number; boss: boolean; daily: boolean; chapterDone: boolean; allDone: boolean; relic?: string; hero?: string; monsterKills?: number; monsterGold?: number; }

type AmbP = { img: Phaser.GameObjects.Image; kind: "drift" | "twinkle" | "mist" | "glint" | "lamp" | "spin"; x0: number; y0: number; vx: number; vy: number; ax: number; ay: number; ph: number; sp: number; a0: number; a1: number; s0: number; rot: number; wrapX: number; span: number };

export class MapScene extends Phaser.Scene {
  private v!: View;
  private WH = 1600;
  private scrollY = 0;
  /** v0.7.2: extra scroll room past the bottom so the first node of a painted road (near the image bottom) can rise above the bottom bar. */
  private scrollMax = 0;
  private header!: Phaser.GameObjects.Container;
  private popup: Phaser.GameObjects.Container | null = null;
  private nodes: { x: number; y: number; id: number; r: number }[] = [];
  private backdrop?: Phaser.GameObjects.Container;
  private chestNodes: { x: number; y: number; id: string; c: Phaser.GameObjects.Container }[] = [];
  private nodeStars = new Map<number, Phaser.GameObjects.Image[]>();
  private marker: Phaser.GameObjects.Container | null = null;
  private winReturn: WinReturn | null = null;
  /** Test/debug: what the last win-return animation did. */
  winReturnState: { from: number; to: number; moved: boolean; toast: boolean; starsPopped: number } | null = null;
  private chapter = 1;
  private previewComplete = false;
  /** map-replay-scroll: level just played (returned from LevelScene); anchor here unless the win advanced the frontier */
  private focusLevel: number | null = null;
  private advancedFrontier = false;
  private layeredMap: LayeredMapHandle | null = null;
  private roadAt: ((L: number) => Phaser.Math.Vector2) | null = null;
  private nodeLen: number[] = [];
  private nodeScale = 1;
  private goldText!: Phaser.GameObjects.Text;
  private goldCoin?: Phaser.GameObjects.Image;
  private livesText?: Phaser.GameObjects.Text;
  private livesTimerText?: Phaser.GameObjects.Text;
  private passDot?: Phaser.GameObjects.Arc;
  constructor() { super("Map"); }

  init(data: { chapter?: number; autostart?: number; winReturn?: WinReturn; focusLevel?: number; advanced?: boolean; previewComplete?: boolean }) {
    const maxCh = visibleMaxChapter();
    this.previewComplete = !!data?.previewComplete;
    this.chapter = Math.max(1, Math.min(maxCh, data?.chapter ?? save.chapter ?? 1) || 1);
    (this as any).autostart = data?.autostart;
    this.winReturn = data?.winReturn ?? null;
    this.focusLevel = typeof data?.focusLevel === "number" && data.focusLevel !== DAILY_ID ? data.focusLevel : null;
    this.advancedFrontier = !!data?.advanced;
    this.winReturnState = null;
  }

  /** v0.8: chapter world maps are big, so only the current chapter's painting is loaded (and the others freed). */
  private stripKeysFor(c: number): string[] {
    const w = CHAPTER_WORLD[c];
    if (!w) return [];
    if (w.strips && w.strips.length) return w.strips;
    return w.parts ? Array.from({ length: w.parts }, (_, i) => w.tex + String.fromCharCode(97 + i)) : [w.tex];
  }
  preload() {
    const layered = getLayeredChapter(this.chapter);
    preloadLayeredChapter(this, this.chapter);
    const keep = new Set(layered?.baseStrips ?? []);
    for (const c of Object.keys(CHAPTER_WORLD).map(Number)) if (layered || c !== this.chapter) for (const k of this.stripKeysFor(c)) if (!keep.has(k) && this.textures.exists(k)) this.textures.remove(k);
    if (!layered) for (const k of this.stripKeysFor(this.chapter)) if (!this.textures.exists(k)) this.load.image(k, "assets/v2/" + k + ".webp");
  }

  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    const ch = CHAPTERS[this.chapter - 1];
    const LEVELS = ch.levels;
    const style = CHAPTER_STYLE[ch.id] ?? CHAPTER_STYLE[1];
    if (save.betaUnlimitedLives && this.chapter > maxChapter(save.unlocked)) betaMap.chapter = this.chapter;
    else { betaMap.chapter = null; save.chapter = this.chapter; persist(); }
    sfx.musicFor(ch.id, "map");
    this.popup = null; this.nodes = []; this.chestNodes = []; this.nodeStars = new Map(); this.marker = null; this.dots = []; this.layeredMap = null;
    const pts: Phaser.Math.Vector2[] = [];
    const n = LEVELS.length;
    const ldef = getLayeredChapter(ch.id);
    let WH: number;
    let bg: { x: number; y: number; width: number; height: number; scaleX: number };
    let roadPts: Phaser.Math.Vector2[];
    let layeredNodePts: Phaser.Math.Vector2[] | null = null;
    let toWorld: (pt: [number, number]) => Phaser.Math.Vector2;

    if (ldef && ldef.baseStrips.every((k) => this.textures.exists(k))) {
      // v0.9.6: Layered World Map engine (seamless terrain + mathematical spline road + live animated landmark sprites)
      const lm = createLayeredMap(this, ldef, W, H);
      this.layeredMap = lm;
      this.WH = lm.WH; WH = lm.WH;
      bg = lm.bg;
      roadPts = lm.roadPts;
      layeredNodePts = lm.nodePts;
      toWorld = ([nx, ny]: [number, number]) => new Phaser.Math.Vector2(bg.x + (nx - 0.5) * bg.width * bg.scaleX, bg.y + (ny - 0.5) * bg.height * bg.scaleX);
    } else {
      // v0.7.4/v0.9.5: multi-strip painted world per chapter (Chapters 2-8)
      const world = CHAPTER_WORLD[ch.id] ?? CHAPTER_WORLD[1];
      const texKeys = this.stripKeysFor(ch.id);
      const keys = texKeys.every((k) => this.textures.exists(k)) ? texKeys : [ch.map];
      const srcs = keys.map((k) => this.textures.get(k).getSourceImage() as HTMLImageElement);
      const srcW = srcs[0].width, srcH = srcs.reduce((a, im) => a + im.height, 0);
      const bgS = Math.max(world.scale, W / srcW);
      this.WH = Math.max(H, Math.ceil(srcH * bgS));
      WH = this.WH;
      const parts: Phaser.GameObjects.Image[] = [];
      let y0 = Math.round(WH / 2 - (srcH * bgS) / 2);
      for (let i = 0; i < keys.length; i++) {
        const im = this.add.image(W / 2, y0, keys[i]).setOrigin(0.5, 0).setScale(bgS);
        parts.push(im);
        y0 += Math.round(srcs[i].height * bgS) - 1;
      }
      bg = { x: W / 2, y: WH / 2, width: srcW, height: srcH, scaleX: bgS };
      const vign = this.add.image(W / 2, WH / 2, "vignette").setDisplaySize(W * 1.2, WH * 1.05).setAlpha(0.7);
      void vign;
      const bgScale = bg.scaleX;
      toWorld = ([nx, ny]: [number, number]) => new Phaser.Math.Vector2(bg.x + (nx - 0.5) * bg.width * bgScale, bg.y + (ny - 0.5) * bg.height * bgScale);
      roadPts = (CHAPTER_ROADS[ch.id] ?? CHAPTER_ROADS[1]).map(toWorld);
      const xs = roadPts.map((p) => p.x), lo = Math.min(...xs) - 34, hi = Math.max(...xs) + 34;
      const half = (bg.width * bgScale) / 2;
      let dx = (W / 2) - (lo + hi) / 2;
      dx = Phaser.Math.Clamp(dx, W - (W / 2 + half), 0 - (W / 2 - half));
      if (dx) { bg.x += dx; parts.forEach((im) => (im.x += dx)); roadPts.forEach((p) => (p.x += dx)); }
    }
    // v0.9.0: follow the traced road centerline as a polyline (no spline smoothing, so dots never cut corners off the painted road)
    const seg = roadPts;
    const cum = [0];
    for (let i = 1; i < seg.length; i++) cum.push(cum[i - 1] + Phaser.Math.Distance.Between(seg[i - 1].x, seg[i - 1].y, seg[i].x, seg[i].y));
    const total = cum[cum.length - 1];
    const atLen = (L: number) => {
      L = Phaser.Math.Clamp(L, 0, total);
      let i = 1; while (i < cum.length - 1 && cum[i] < L) i++;
      const t = (L - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      return new Phaser.Math.Vector2(Phaser.Math.Linear(seg[i - 1].x, seg[i].x, t), Phaser.Math.Linear(seg[i - 1].y, seg[i].y, t));
    };
    // arc length of the road point nearest to q (projects q onto the traced centerline)
    const lenOf = (q: Phaser.Math.Vector2) => {
      let best = { d: Infinity, L: 0 };
      for (let i = 1; i < seg.length; i++) {
        const ax = seg[i - 1].x, ay = seg[i - 1].y, dx = seg[i].x - ax, dy = seg[i].y - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2 ? Phaser.Math.Clamp(((q.x - ax) * dx + (q.y - ay) * dy) / l2, 0, 1) : 0;
        const d = Math.hypot(q.x - (ax + t * dx), q.y - (ay + t * dy));
        if (d < best.d) best = { d, L: cum[i - 1] + t * Math.sqrt(l2) };
      }
      return best;
    };
    // v0.10.9: 50 level nodes spaced evenly by arc length along the traced centerline, between the old first node
    // (road start) and the old last node (boss arena), so every node stays dead-centre on the painted road and the
    // start and boss keep their painted spots.
    const nodeSrc = CHAPTER_NODES[ch.id];
    const oldNodes: Phaser.Math.Vector2[] = layeredNodePts && layeredNodePts.length > 1 ? layeredNodePts : (nodeSrc ?? []).map(toWorld);
    this.nodeLen = [];
    const L0 = oldNodes.length > 1 ? lenOf(oldNodes[0]).L : 0;
    const L1 = oldNodes.length > 1 ? lenOf(oldNodes[oldNodes.length - 1]).L : total;
    // The boss portrait, its stars and BOSS ribbon reach well below the boss node, so the node before the boss keeps at
    // least the gap the 40-level map had there; the other nodes share the remaining road evenly.
    const oldPrevBoss = oldNodes.length > 2 ? lenOf(oldNodes[oldNodes.length - 2]).L : L1 - (L1 - L0) / Math.max(1, n - 1);
    const bossGap = Math.max(L1 - oldPrevBoss, (L1 - L0) / Math.max(1, n - 1));
    const LEnd = L1 - bossGap;
    for (let i = 0; i < n; i++) {
      const L = i === n - 1 ? L1 : L0 + ((LEnd - L0) * i) / Math.max(1, n - 2);
      this.nodeLen.push(L); pts.push(atLen(L));
    }
    // 50 nodes sit closer together than 40 did: shrink markers only if neighbours would otherwise crowd.
    let minGap = Infinity;
    for (let i = 1; i < pts.length; i++) minGap = Math.min(minGap, Phaser.Math.Distance.Between(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
    const lastGap = pts.length > 1 ? Phaser.Math.Distance.Between(pts[pts.length - 1].x, pts[pts.length - 1].y, pts[pts.length - 2].x, pts[pts.length - 2].y) : Infinity;
    // regular neighbours need ~80px to keep stars clear
    this.nodeScale = Math.max(0.72, Math.min(1, minGap / 80));
    const ns = this.nodeScale;
    // v0.7.4: remember the road so the marker can walk along it (not a straight/arced shortcut) between nodes
    this.roadAt = atLen;
    // v0.8: no glow line any more - a dotted trail along the painted road; dots up to the current level glow gold
    this.ensureDot();
    const unlockedUpTo = save.unlocked;
    const curIdx0 = LEVELS.findIndex((l) => l.id === Math.min(unlockedUpTo, LEVELS[n - 1].id));
    // map-replay-scroll: returning from a level that did not unlock a new highest level -> anchor on the played level
    const stayIdx = this.focusLevel !== null && !this.advancedFrontier ? LEVELS.findIndex((l) => l.id === this.focusLevel) : -1;
    const litTo = curIdx0 >= 0 ? this.nodeLen[curIdx0] : 0;
    for (let L = 0; L <= total + 0.1; L += 17) {
      const p = atLen(L);
      if (pts.some((q, qi) => Math.hypot(q.x - p.x, q.y - p.y) < (qi === n - 1 ? 44 : 29) * ns)) continue; // never under a node
      const nyDot = p.y / WH;
      if (ldef?.archBands?.some(([y0, y1]) => nyDot >= y0 && nyDot <= y1)) continue; // pass cleanly under painted arches
      const glow = this.add.image(p.x, p.y, "glow").setDisplaySize(20, 20).setTint(0xffc94a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(10);
      const img = this.add.image(p.x, p.y, "mapdot").setDepth(10);
      this.dots.push({ L, img, glow });
    }
    this.lightDots(litTo);

    this.addChapterAmbience(ch.id, W, WH, style.motes);

    const currentId = Math.min(unlockedUpTo, LEVELS[n - 1].id);
    pts.forEach((p, i) => this.makeNode(p.x, p.y, LEVELS[i], canOpenLevel(LEVELS[i].id), LEVELS[i].id === currentId));

    // star chests beside the road
    for (const cdef of CHESTS.filter((c) => c.chapter === this.chapter)) {
      // cdef.at is the chest's anchor in the 40-level layout; anchor it on that old node's road position so every
      // chest keeps the spot it had before the 50-level respacing.
      const oldIdx = ((cdef.at - 1) % 40);
      if (oldNodes.length !== 40 && LEVELS.findIndex((l) => l.id === cdef.at) < 0) continue;
      // pick the spot beside the node that stays clearest of every node (chest + its label plate below)
      const p = oldNodes.length === 40 ? atLen(lenOf(oldNodes[oldIdx]).L) : pts[LEVELS.findIndex((l) => l.id === cdef.at)];
      // clearance is judged against the old 40 node spots, so the chosen side/offset is exactly the one used before
      const clearPts = oldNodes.length === 40 ? oldNodes.map((q) => atLen(lenOf(q).L)) : pts;
      let best = { x: p.x + (p.x > W / 2 ? -78 : 78), y: p.y + 10, d: -1 };
      for (const dx of [-110, -90, -78, 78, 90, 110]) for (const dy of [-20, 0, 15]) {
        const x = Phaser.Math.Clamp(p.x + dx, 52, W - 52), y = p.y + dy;
        let d = 1e9;
        for (const q of clearPts) d = Math.min(d, Math.hypot(q.x - x, q.y - y), Math.hypot(q.x - x, q.y - (y + 36)));
        if (d > best.d) best = { x, y, d };
      }
      // v0.9.9: Ch1 75-star chest sits on the rocky ledge left of the road beside node 30, not over the waterfall on the right
      if (cdef.id === "c1c") best = { x: Phaser.Math.Clamp(p.x - 92, 52, W - 52), y: p.y - 8, d: best.d };
      // Ch2 195-star chest sits on the snowy rocky ledge left of the road beside node 70, not over the frozen waterfall on the right
      if (cdef.id === "c2c") best = { x: Phaser.Math.Clamp(p.x - 108, 60, W - 60), y: p.y - 26, d: best.d };
      // Ch3 285-star chest sits on the open mossy ground right of the road above node 106 and its silk loom
      if (cdef.id === "c3b") {
        const spot = toWorld([0.6484, 0.3713]);
        best = { x: Phaser.Math.Clamp(spot.x, 52, W - 52), y: spot.y, d: best.d };
      }
      // Ch3 345-star chest sits on the open mossy clearing above the fallen root left of node 119, clear of roots and the boss arena
      if (cdef.id === "c3d") best = { x: Phaser.Math.Clamp(p.x - 84, 52, W - 52), y: p.y - 66, d: best.d };
      // Ch4 chests centered on dedicated foundry bronze platforms off the walkway and clear of screen edges
      if (cdef.id === "c4a") {
        const spot = toWorld([0.7279, 0.7938]);
        best = { x: Phaser.Math.Clamp(spot.x, 52, W - 52), y: spot.y, d: best.d };
      }
      if (cdef.id === "c4b") {
        const spot = toWorld([0.6862, 0.5558]);
        best = { x: Phaser.Math.Clamp(spot.x, 52, W - 52), y: spot.y, d: best.d };
      }
      if (cdef.id === "c4c") {
        const spot = toWorld([0.2513, 0.2079]);
        best = { x: Phaser.Math.Clamp(spot.x, 52, W - 52), y: spot.y, d: best.d };
      }
      if (cdef.id === "c4d") {
        const spot = toWorld([0.7109, 0.1100]);
        best = { x: Phaser.Math.Clamp(spot.x, 52, W - 52), y: spot.y, d: best.d };
      }
      this.makeChest(best.x, best.y, cdef.id, cdef.stars);
    }

    // v0.8: chest plates never show through under the pinned header
    this.headerCut = this.v.top + 6 + 64 + 22 + 15 + 14;

    // Lumi marker above the current level
    const ci = LEVELS.findIndex((l) => l.id === currentId);
    const cur = pts[Math.max(0, ci)];
    if (ci >= 0) {
      // medallion centred over its node; the pin tip touches the node's top edge
      const nr = (LEVELS[ci].boss ? 38 : 25) * ns;
      const marker = this.add.container(cur.x, cur.y - nr - 30 - (LEVELS[ci].boss ? 18 : 0)).setDepth(18);
      this.marker = marker;
      const ring = this.add.image(0, 0, "iconbtn").setDisplaySize(44, 44);
      const face = this.add.image(0, 0, circleTexture(this, "hero_lumi")).setDisplaySize(31, 31);
      const pin = this.add.graphics(); pin.fillStyle(0x000000, 0.35).fillTriangle(-6, 18, 6, 18, 0, 30); pin.fillStyle(GOLD, 1).fillTriangle(-6, 17, 6, 17, 0, 28);
      // v0.9.5: lively hero marker - breathing golden halo + a slowly turning sparkle ring behind the portrait
      const halo = this.add.image(0, 0, "glow").setDisplaySize(78, 78).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45);
      const spark = this.add.image(0, 0, "ring").setDisplaySize(60, 60).setTint(0xffe9a8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
      marker.add([halo, spark, pin, ring, face]);
      this.tweens.add({ targets: marker, y: marker.y - 6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: halo, alpha: 0.8, scale: halo.scale * 1.18, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: spark, angle: 360, duration: 6000, repeat: -1 });
    }

    // header (pinned to the camera)
    // v0.7.2: header backdrop so map content (nodes, chest labels) never shows through around the header pills
    const hbH = this.v.top + 6 + 64 + 22 + 15 + 14;
    const backdrop = this.add.container(0, 0).setDepth(45);
    const bdg = this.add.graphics();
    bdg.fillGradientStyle(0x0a0614, 0x0a0614, 0x0a0614, 0x0a0614, 0.92, 0.92, 0.8, 0.8);
    bdg.fillRect(-200, -400, W + 400, 400 + hbH - 18);
    bdg.fillGradientStyle(0x0a0614, 0x0a0614, 0x0a0614, 0x0a0614, 0.8, 0.8, 0, 0);
    bdg.fillRect(-200, hbH - 18, W + 400, 26);
    backdrop.add(bdg);
    this.backdrop = backdrop;
    this.header = this.add.container(0, 0).setDepth(50);
    // 8-unit margin grid inside the safe area: [back] [chapter banner] [settings], then a row with
    // [◂ prev chapter] [chapter · stars pill] [next chapter ▸]
    // v0.7.2: taller banner so the chapter name sits centred with even padding inside the painted frame
    const M = 8, top = this.v.top + 6, BH = 64, br = 17, bcx = M + br * 1.15;
    const bx0 = bcx + br * 1.15 + 6, bw = W - 2 * bx0;
    const hp = panel(this, bx0, top, bw, BH, "topbar", 0.21);
    const title = alignInk(goldText(text(this, W / 2, topbarWell(top, bw, BH, 0.21).center, ch.name.toUpperCase(), 18, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    if (title.width > bw - 70) title.setScale((bw - 70) / title.width);
    const back = iconButton(this, bcx, top + BH / 2, br, drawBack, () => this.go("Title"));
    const openMapSettings = () => {
      if (this.popup) return;
      const wasBeta = !!save.betaUnlimitedLives;
      const mm = openSettings(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => {
        this.popup = null;
        if (wasBeta !== !!save.betaUnlimitedLives) this.scene.restart({ chapter: this.chapter });
      } });
      this.popup = mm.c;
    };
    const snd = iconButton(this, W - bcx, top + BH / 2, br, drawGear, openMapSettings);
    this.header.add([hp, title, back, snd]);
    // chapter + star pill
    const totalMax = CHAPTERS.reduce((a, c) => a + c.levels.length * 3, 0);
    const ry = top + BH + 22;
    const pill = this.add.container(W / 2, ry);
    const chT = alignInk(text(this, 0, 0, betaMap.chapter ? "CH " + this.chapter + " · BETA ▾" : "CHAPTER " + this.chapter + (save.betaUnlimitedLives ? " ▾" : ""), 12, { fontStyle: "900", color: "#e9dcff" }).setOrigin(0, 0.5));
    const stI = this.add.image(0, 0, "ustar_p").setDisplaySize(20, 20);
    const stT = alignInk(text(this, 0, 0, totalStars() + " / " + totalMax, 15, { fontStyle: "900", color: "#ffe08a", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
    const chW = inkWidth(chT), stW = inkWidth(stT);
    const pw = 14 + chW + 16 + 20 + 5 + stW + 14;
    chT.x = -pw / 2 + 14; stI.x = chT.x + chW + 16 + 10; stT.x = stI.x + 15;
    const pg = this.add.graphics();
    pg.fillStyle(0x000000, 0.4).fillRoundedRect(-pw / 2 + 1, -15 + 2, pw, 30, 15);
    pg.fillStyle(0x140a24, 0.94).fillRoundedRect(-pw / 2, -15, pw, 30, 15);
    pg.lineStyle(2, GOLD, 1).strokeRoundedRect(-pw / 2, -15, pw, 30, 15);
    pg.lineStyle(1, 0xffffff, 0.18).lineBetween(chT.x + chW + 8, -8, chT.x + chW + 8, 8);
    pill.add([pg, chT, stI, stT]);
    if (save.betaUnlimitedLives) {
      pill.setSize(pw, 32).setInteractive({ useHandCursor: true });
      pill.on("pointerup", () => { if (this.popup) return; sfx.click(); this.openChapterPicker(); });
    }
    this.header.add(pill);
    // chapter arrows, clear of the pill
    const maxCh = visibleMaxChapter();
    const aw = Math.min(92, (W - pw) / 2 - M - 10), ax = M + aw / 2;
    if (this.chapter > 1) this.header.add(this.arrowBtn(ax, ry, aw, "◂ CH " + (this.chapter - 1), () => this.go("Map", { chapter: this.chapter - 1 })));
    if (this.chapter < CHAPTERS.length) {
      const locked = this.chapter + 1 > maxCh;
      this.header.add(this.arrowBtn(W - ax, ry, aw, locked ? "🔒 CH " + (this.chapter + 1) : "CH " + (this.chapter + 1) + " ▸", () => locked ? this.toast("Defeat " + (this.chapter ? (CHAPTERS[this.chapter - 1].levels.at(-1)?.boss?.name ?? "the boss") : "the boss") + " to reach " + CHAPTERS[this.chapter].name) : this.go("Map", { chapter: this.chapter + 1 })));
    }
    // v0.9: Lives pill (top-left under chapter arrows) — displays hearts + 30m regen timer, opens Lives Refill modal
    const openLives = () => {
      if (this.popup) return;
      const lm = openLivesModal(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => (this.popup = null), onChanged: () => this.refreshHudBalances() });
      this.popup = lm.c;
    };
    const openShop = (tab: "bundles" | "gold" | "boosters" = "bundles") => {
      if (this.popup) return;
      const sm = openShopModal(this, W, H, { yOff: this.scrollY, depth: 120, tab, onClose: () => (this.popup = null), onChanged: () => this.refreshHudBalances() });
      this.popup = sm.c;
    };
    const openPass = () => {
      if (this.popup) return;
      const pm = openPassModal(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => (this.popup = null), onChanged: () => this.refreshHudBalances() });
      this.popup = pm.c;
    };
    (window as any).__mapOpen = {
      lives: openLives,
      shop: openShop,
      pass: openPass,
      settings: openMapSettings,
    };

    {
      const lw = 96, lh = 34, lx = M + lw / 2, ly = ry + 42;
      const lc = this.add.container(lx, ly);
      const lg = this.add.graphics();
      lg.fillStyle(0x000000, 0.42).fillRoundedRect(-lw / 2 + 1, -lh / 2 + 2, lw, lh, 17);
      lg.fillStyle(0x1a0b2e, 0.94).fillRoundedRect(-lw / 2, -lh / 2, lw, lh, 17);
      lg.lineStyle(1.8, GOLD, 0.95).strokeRoundedRect(-lw / 2, -lh / 2, lw, lh, 17);
      const heart = alignInk(text(this, -lw / 2 + 16, 0, "♥", 17, { fontStyle: "900", color: "#ff5c84", stroke: "#2b0512", strokeThickness: 3 }));
      this.livesText = alignInk(text(this, 0, -7, "5", 13, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 2.5 }));
      this.livesTimerText = alignInk(text(this, 0, 7, "FULL", 9, { fontStyle: "900", color: "#a8ffb8", stroke: "#000", strokeThickness: 2 }));
      const plus = alignInk(text(this, lw / 2 - 16, 0, "+", 15, { fontStyle: "900", color: "#ffe08a", stroke: "#1a0b04", strokeThickness: 2.5 }));
      lc.add([lg, heart, this.livesText, this.livesTimerText, plus]);
      lc.setSize(lw, lh).setInteractive({ useHandCursor: true });
      lc.on("pointerup", () => { sfx.click(); openLives(); });
      this.header.add(lc);
    }

    // v0.8/v0.9: Right-side quick buttons: Trophy Hall + Arcane Pass + Shop (neatly stacked, never overlapping road)
    {
      const ow = ownedRelics();
      const tb = iconButton(this, W - M - 22, ry + 42, 18, ow.length ? ow[ow.length - 1].icon : "relic_dragon", () => { if (!this.popup) this.go("Trophy", { chapter: this.chapter }); });
      if (!ow.length) ((tb as any).icon as Phaser.GameObjects.Image).setTint(0x3a3050);
      this.header.add(tb);
      if (unclaimedRelics().length) { const dot = this.add.circle(14, -14, 6, 0xff3b3b).setStrokeStyle(2, 0xffffff); tb.add(dot); this.tweens.add({ targets: dot, scale: 1.3, duration: 500, yoyo: true, repeat: -1 }); }

      const passBtn = button(this, W - M - 36, ry + 84, 72, 30, "PASS", () => openPass(), "purple", 11.5);
      this.passDot = this.add.circle(31, -11, 5.5, 0xff3b3b).setStrokeStyle(1.8, 0xffffff).setVisible(unclaimedPassCount() > 0);
      passBtn.add(this.passDot);
      this.header.add(passBtn);

      const shopBtn = button(this, W - M - 36, ry + 120, 72, 30, "SHOP", () => openShop("bundles"), "gold", 11.5);
      this.header.add(shopBtn);
    }

    // bottom bar: [gold (tappable -> Shop)] [HEROES] [DAILY] on the same grid, above the home indicator
    const BBH = 64, by = H - Math.max(this.v.bottom, 10) - 6 - BBH / 2;
    const bp = panel(this, M - 2, by - BBH / 2 + 2, W - 2 * (M - 2), BBH, "topbar", 0.2);
    ensureCoin(this);
    const gw = 104, gx = M + 12;
    const gpl = this.add.graphics(); gpl.fillStyle(0x0d0818, 0.85).fillRoundedRect(gx, by - 15, gw, 30, 15); gpl.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(gx, by - 15, gw, 30, 15);
    const coin = this.add.image(gx + 15, by, "coin_ui").setDisplaySize(22, 22);
    this.goldText = alignInk(text(this, gx + 32, by, save.gold.toLocaleString(), 15, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5));
    if (this.goldText.width > gw - 40) this.goldText.setScale((gw - 40) / this.goldText.width);
    const goldHit = this.add.zone(gx + gw / 2, by, gw, 34).setInteractive({ useHandCursor: true });
    goldHit.on("pointerup", () => { sfx.click(); openShop("gold"); });
    this.header.add(goldHit);
    this.goldCoin = coin;
    this.refreshHudBalances();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refreshHudBalances() });
    const hbw = 132;
    const heroes = button(this, W / 2 + 6, by, hbw, 44, "HEROES", () => this.go("Heroes", { chapter: this.chapter }), "purple", 16);
    // portrait sits inside the button's left end, label shifted right to balance it
    const pr = this.add.graphics(); pr.fillStyle(0x140a24, 1).fillCircle(-hbw / 2 + 22, -1, 15); pr.lineStyle(2, GOLD, 1).strokeCircle(-hbw / 2 + 22, -1, 15);
    const face = this.add.image(-hbw / 2 + 22, -1, circleTexture(this, "hero_aldric")).setDisplaySize(26, 26);
    heroes.add([pr, face]);
    const heroLabel = heroes.list[3] as Phaser.GameObjects.Text;
    const heroStart = -(30 + 8 + inkWidth(heroLabel)) / 2;
    const heroCenter = heroStart + 15;
    pr.setPosition(heroCenter - (-hbw / 2 + 22), heroLabel.y + 1);
    face.setPosition(heroCenter, heroLabel.y);
    heroLabel.x = heroStart + 38 + inkWidth(heroLabel) / 2;
    const daily = button(this, W - M - 12 - 50, by, 100, 44, "DAILY", () => this.openDaily(), "gold", 16);
    this.header.add([bp, gpl, coin, this.goldText, heroes, daily]);
    if (dailyAvailable()) { const dot = this.add.circle(42, -15, 7, 0xff3b3b).setStrokeStyle(2, 0xffffff); daily.add(dot); this.tweens.add({ targets: dot, scale: 1.3, duration: 500, yoyo: true, repeat: -1 }); }
    void drawSword;

    // scrolling
    const lowY = Math.max(...pts.map((p) => p.y));
    this.scrollMax = Math.max(WH - H, lowY - (H - Math.max(this.v.bottom, 10) - 150));
    const anchor = stayIdx >= 0 ? pts[stayIdx] : cur;
    this.scrollY = Phaser.Math.Clamp(anchor.y - H * 0.55, 0, this.scrollMax);
    this.applyScroll();
    installMapInput(this, {
      header: this.header,
      popup: () => this.popup,
      zoom: () => this.v.z,
      scroll: () => this.scrollY,
      setScroll: (y) => { this.scrollY = Phaser.Math.Clamp(y, 0, this.scrollMax); this.applyScroll(); },
      tap: (x, y) => this.tap(x, y),
      hudPanels: [
        new Phaser.Geom.Rectangle(-200, -400, W + 400, 400 + this.headerCut),
        new Phaser.Geom.Rectangle(-200, by - BBH / 2, W + 400, H - (by - BBH / 2) + 400),
      ],
    });
    this.cameras.main.fadeIn(400, 5, 3, 12);
    if (this.previewComplete) {
      this.previewComplete = false;
      this.time.delayedCall(420, () => this.toast("Beta preview complete. No progress or rewards saved."));
    }
    const wr = this.winReturn; this.winReturn = null;
    if (wr) this.time.delayedCall(420, () => this.celebrateWin(wr, LEVELS, pts));
    const auto = (this as any).autostart as number | undefined;
    if (auto) { const d = levelById(auto); if (d && canOpenLevel(d.id)) this.time.delayedCall(350, () => this.openPopup(d)); }
  }

  update(time: number, delta: number) { settleCam(this); if (this.layeredMap) this.layeredMap.update(time, delta, this.scrollY, this.v.H); this.updateAmbience(time, delta); }

  private openChapterPicker() {
    if (!save.betaUnlimitedLives) return;
    const { W, H } = this.v;
    const pw = Math.min(344, W - 24);
    const ph = Math.min(606, H - this.v.top - this.v.bottom - 16);
    const m = modal(this, W, H, pw, ph);
    const c = m.c; c.y = this.scrollY; c.setDepth(120); this.popup = c;
    const well = modalWell(m.py, pw, ph);
    const bh = Math.min(38, Math.floor((well.bottom - well.top - 24 - 18 - 38 - 11 * 5) / CHAPTERS.length));
    const rows = stackRows(m.py, pw, ph, [24, 18, ...CHAPTERS.map(() => bh), 38], 5);
    c.add(alignInk(goldText(text(this, W / 2, rows[0], "Beta Chapters", 24, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }))));
    const sub = alignInk(text(this, W / 2, rows[1], "Previews don't change your progress", 12, { color: "#e7d3a3" }));
    if (sub.width > pw - 80) sub.setScale((pw - 80) / sub.width);
    c.add(sub);
    CHAPTERS.forEach((chapter, i) => {
      c.add(button(this, W / 2, rows[i + 2], pw - 76, bh, chapter.id + "  ·  " + chapter.name, () => {
        if (this.popup !== c) return;
        if (chapter.id === this.chapter) { m.close(() => { this.popup = null; }); return; }
        this.popup = null;
        this.go("Map", { chapter: chapter.id });
      }, chapter.id === this.chapter ? "gold" : "purple", 14));
    });
    c.add(button(this, W / 2, rows[rows.length - 1], 150, 38, "CLOSE", () => {
      if (this.popup !== c) return;
      m.close(() => { this.popup = null; });
    }, "purple", 14));
  }

  private arrowBtn(x: number, y: number, w: number, label: string, cb: () => void) {
    return button(this, x, y, w, 32, label, cb, "purple", 13);
  }
  /** Gold coin icon (drawn once) so gold never reads as stars. */
  private ensureCoin() {
    if (this.textures.exists("coin_ui")) return;
    const g = this.make.graphics({}, false);
    g.fillStyle(0x7a4a08, 1).fillCircle(32, 34, 28);
    g.fillStyle(0xe0a020, 1).fillCircle(32, 31, 28);
    g.fillStyle(0xffd76a, 1).fillCircle(32, 29, 23);
    g.lineStyle(3, 0xb87a10, 1).strokeCircle(32, 30, 19);
    g.fillStyle(0xfff2b0, 0.9).fillEllipse(24, 20, 14, 8);
    g.fillStyle(0xb87a10, 1).fillRect(29, 19, 6, 22); g.fillRect(24, 24, 16, 4); g.fillRect(24, 32, 16, 4);
    g.generateTexture("coin_ui", 64, 64); g.destroy();
  }
  private go(scene: string, data?: object) { goScene(this, scene, data); }
  private dots: { L: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; lit?: boolean }[] = [];
  private headerCut = 0;
  /** Test/debug: how many trail dots are lit. */
  litDots() { return this.dots.filter((d) => d.lit).length; }
  private ensureDot() {
    if (this.textures.exists("mapdot")) return;
    const g = this.make.graphics({}, false);
    g.fillStyle(0x000000, 0.45).fillCircle(9, 10, 6.5);
    g.fillStyle(0xffffff, 1).fillCircle(9, 9, 5.2);
    g.generateTexture("mapdot", 18, 19); g.destroy();
  }
  private lightDots(upTo: number, pop = false) {
    for (const d of this.dots) {
      const on = d.L <= upTo + 0.5;
      if (on === d.lit) continue;
      d.lit = on;
      if (on) {
        d.img.setTint(0xffd56a).setScale(1.05).setAlpha(1); d.glow.setAlpha(0.85);
        if (pop) { d.img.setScale(1.9); this.tweens.add({ targets: d.img, scale: 1.05, duration: 260, ease: "Back.out" }); }
      } else { d.img.setTint(0x3a3050).setScale(0.8).setAlpha(0.75); d.glow.setAlpha(0); }
    }
  }
  private pinBanner() {
    const c = (this as any).rewardBanner as Phaser.GameObjects.Container | null;
    if (c && c.active) c.y = this.scrollY + (c as any).pinY + ((c as any).slide ?? 0);
  }
  private applyScroll() {
    setupView(this, this.scrollY);
    if (this.header) this.header.y = this.scrollY;
    if (this.backdrop) this.backdrop.y = this.scrollY;
    for (const cn of this.chestNodes) cn.c.setVisible(cn.y + 50 - this.scrollY > this.headerCut);
    this.pinBanner();
  }

  private makeNode(x: number, y: number, def: LevelDef, unlocked: boolean, isCurrent: boolean) {
    const boss = !!def.boss;
    const r = (boss ? 38 : 25) * this.nodeScale;
    this.nodes.push({ x, y, id: def.id, r });
    const c = this.add.container(x, y).setDepth(14);
    const sh = this.add.image(2, 6, "glow").setDisplaySize(r * 2.6, r * 1.2).setTint(0x000000).setAlpha(0.6);
    c.add(sh);
    if (boss) {
      const ring = this.add.image(0, 0, "glow").setDisplaySize(r * 3.4, r * 3.4).setTint(0xb26cff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6);
      const frame = this.add.image(0, 0, bossRingTexture(this)).setDisplaySize(r * 2.5, r * 2.5);
      // The circular portrait extends beneath the inner edge of the gold ring.
      const img = this.add.image(0, 0, bossPortraitTexture(this, def.boss?.icon ?? "boss_icon")).setDisplaySize(r * 2.5 * 0.79, r * 2.5 * 0.79);
      if (!unlocked) { img.setTint(0x555060); frame.setTint(0x777777); }
      c.add([ring, img, frame]);
      this.tweens.add({ targets: ring, alpha: 0.15, duration: 1100, yoyo: true, repeat: -1 });
      // v0.8: BOSS ribbon sits under the portrait (below its stars) so the hero marker above never stacks on it
      const rib = this.add.graphics(); rib.fillStyle(0x2a0040, 0.92).fillRoundedRect(-28, r + 22, 56, 20, 10); rib.lineStyle(1.5, 0xd9a0ff, 1).strokeRoundedRect(-28, r + 22, 56, 20, 10);
      c.add([rib, alignInk(text(this, 0, r + 32, "BOSS", 12, { fontStyle: "900", color: "#ffd0ff", stroke: "#2a0040", strokeThickness: 3 }))]);
    } else {
      const done = (save.stars[def.id] ?? 0) > 0;
      const img = this.add.image(0, 0, unlocked ? "node" : "node_locked").setDisplaySize(r * 2.3, r * 2.3);
      if (def.difficulty === "super") img.setTint(unlocked ? 0xff7088 : 0x6b3545);
      else if (def.difficulty === "hard") img.setTint(unlocked ? 0xc78cff : 0x523b6b);
      else if (done) img.setTint(0xe0c8ff);
      c.add(img);
      if (unlocked) {
        const nt = goldText(text(this, 0, 0, String(def.id), def.id >= 100 ? 15 : 17, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
        c.add(alignInk(nt));
      }
      if (def.difficulty && unlocked) {
        const bgCol = def.difficulty === "super" ? 0xa81232 : 0x5a1f96;
        const bd = this.add.graphics();
        bd.fillStyle(bgCol, 0.95).fillRoundedRect(-20, -r - 9, 40, 14, 7);
        bd.lineStyle(1.2, 0xffe08a, 0.95).strokeRoundedRect(-20, -r - 9, 40, 14, 7);
        c.add([bd, alignInk(text(this, 0, -r - 2, def.difficulty === "super" ? "SUPER" : "HARD", 8, { fontStyle: "900", color: "#fff2d0", stroke: "#000", strokeThickness: 2 }))]);
      }
    }
    const st = save.stars[def.id] ?? 0;
    if (unlocked) {
      const stars: Phaser.GameObjects.Image[] = [];
      for (let i = 0; i < 3; i++) {
        const s = this.add.image((i - 1) * 15, r + 8 + (i === 1 ? 3 : 0), "ustar_p").setDisplaySize(17, 17);
        if (i >= st) s.setTint(0x2a2238);
        c.add(s); stars.push(s);
      }
      this.nodeStars.set(def.id, stars);
    }
    if (isCurrent) {
      const glow = this.add.image(x, y, "glow").setDisplaySize(r * 3.4, r * 3.4).setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7).setDepth(13);
      this.tweens.add({ targets: glow, alpha: 0.2, scale: glow.scale * 1.2, duration: 900, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: c, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }

  private makeChest(x: number, y: number, id: string, need: number) {
    const state = chestState(id);
    const c = this.add.container(x, y).setDepth(14);
    const glow = this.add.image(0, 0, "glow").setDisplaySize(110, 110).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(state === "ready" ? 0.8 : 0);
    const img = this.add.image(0, 0, state === "open" ? "chest_open" : "chest").setDisplaySize(state === "open" ? 50 : 56, state === "open" ? 50 : 48);
    if (state === "locked") img.setTint(0x8a8090);
    // requirement label on a dark backing plate so it reads over the painted map
    const lbl = alignInk(text(this, 0, 35, state === "open" ? "OPENED" : String(need), state === "open" ? 11 : 14, { fontStyle: "900", color: state === "ready" ? "#ffe08a" : "#f3eaff", stroke: "#000", strokeThickness: 3 }));
    const si = this.add.image(0, 35, "ustar_p").setDisplaySize(16, 16).setVisible(state !== "open");
    const labelW = inkWidth(lbl);
    const lw = labelW + (state === "open" ? 18 : 34);
    if (state !== "open") { si.x = -lw / 2 + 15; lbl.x = si.x + 10 + labelW / 2; }
    const plate = this.add.graphics(); plate.fillStyle(0x0d0818, 0.88).fillRoundedRect(-lw / 2, 35 - 12, lw, 24, 12); plate.lineStyle(1.5, state === "ready" ? 0xffe08a : GOLD, 0.95).strokeRoundedRect(-lw / 2, 35 - 12, lw, 24, 12);
    c.add([glow, img, plate, si, lbl]);
    if (state === "ready") {
      this.tweens.add({ targets: img, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: -1, repeatDelay: 900 });
      this.tweens.add({ targets: glow, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
    }
    this.chestNodes.push({ x, y, id, c });
  }

  private tap(x: number, y: number) {
    const ch = this.chestNodes.find((cn) => Phaser.Math.Distance.Between(x, y, cn.x, cn.y) < 36);
    if (ch) { this.tapChest(ch); return; }
    const hit = this.nodes.find((nd) => Phaser.Math.Distance.Between(x, y, nd.x, nd.y) < nd.r + 12);
    if (!hit) return;
    if (!canOpenLevel(hit.id)) { sfx.invalid(); return; }
    sfx.select();
    const def = levelById(hit.id); if (def) this.openPopup(def);
  }

  private tapChest(cn: { x: number; y: number; id: string; c: Phaser.GameObjects.Container }) {
    const st = chestState(cn.id);
    const need = CHESTS.find((c) => c.id === cn.id)!.stars;
    if (st === "locked") { sfx.invalid(); this.toast("Collect " + need + " stars to open this chest (" + totalStars() + " so far)"); return; }
    if (st === "open") { this.toast("Already opened"); return; }
    const res = openChest(cn.id); if (!res) return;
    sfx.chest(); shakeCam(this, 200, 0.006);
    const { W, H } = this.v;
    const m = modal(this, W, H, 320, 396);
    m.c.y = this.scrollY; m.c.setDepth(120); this.popup = m.c;
    const py = m.py;
    const chestTitle = alignInk(goldText(text(this, W / 2, 0, "Star Chest!", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    const chestGold = alignInk(text(this, W / 2, 0, "+" + res.gold + " gold", 15, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }));
    const chestLabels = res.boosters.map((b) => alignInk(text(this, 0, 0, BOOSTERS[b].name, 11, { color: "#f7ead0" })));
    const labelH = Math.max(0, ...chestLabels.map((l) => inkHeight(l)));
    const rewardH = 46 + 5 + labelH;
    const chestRows = stackRows(py, 320, 396, [inkHeight(chestTitle), 96, rewardH, inkHeight(chestGold), 42], 10);
    chestTitle.setY(chestRows[0]); chestGold.setY(chestRows[3]);
    m.c.add(chestTitle);
    const glow = this.add.image(W / 2, chestRows[1], "glow").setDisplaySize(220, 220).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD);
    const chest = this.add.image(W / 2, chestRows[1], "chest_open").setDisplaySize(96, 96);
    m.c.add([glow, chest]);
    this.tweens.add({ targets: glow, angle: 360, duration: 6000, repeat: -1 });
    chest.setScale(0); this.tweens.add({ targets: chest, scale: 96 / 241, duration: 450, ease: "Back.out" });
    const em = this.add.particles(W / 2, chestRows[1], "ustar", { speed: { min: 120, max: 300 }, lifespan: 1000, scale: { start: 0.45, end: 0.1 }, gravityY: 500, emitting: false });
    m.c.add(em); em.explode(24);
    res.boosters.forEach((b, i) => {
      const x = W / 2 + (i - (res.boosters.length - 1) / 2) * 76, y = chestRows[2] - rewardH / 2 + 23;
      const ic = this.add.image(x, y, BOOSTERS[b].icon).setDisplaySize(46, 46).setScale(0);
      m.c.add(ic);
      this.tweens.add({ targets: ic, scale: 46 / (ic.width || 160), delay: 400 + i * 200, duration: 300, ease: "Back.out", onStart: () => sfx.star(i) });
      m.c.add(chestLabels[i].setPosition(x, y + 23 + 5 + labelH / 2));
    });
    m.c.add(chestGold);
    m.c.add(button(this, W / 2, chestRows[4], 170, 42, "GREAT!", () => m.close(() => { this.popup = null; this.scene.restart({ chapter: this.chapter }); }), "gold", 17));
  }

  private openDaily() {
    const { W, H } = this.v;
    const m = modal(this, W, H, 344, 320);
    m.c.y = this.scrollY; m.c.setDepth(120); this.popup = m.c;
    const py = m.py;
    const dailyTitle = alignInk(goldText(text(this, W / 2, 0, "Daily Trial", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    m.c.add(dailyTitle);
    const avail = dailyAvailable();
    const dailyDesc = alignInk(text(this, W / 2, 0, avail ? "A new challenge board every day.\nWin it for 200 gold\nand a random booster!" : "You've conquered today's trial.\nCome back tomorrow for a new one!", 13, { color: "#f7ead0", align: "center", wordWrap: { width: 260 }, lineSpacing: 4 }));
    m.c.add(dailyDesc);
    const d = levelById(DAILY_ID)!;
    const dailyGoals = alignInk(text(this, W / 2, 0, d.goals.map((g) => g.type === "collect" ? "Collect " + g.count + " " + COLORS[g.color] : g.type === "ice" ? "Shatter all ice" : g.type === "stone" ? "Break every stone" : g.type === "chain" ? "Break the chains" : g.type === "corrupt" ? "Purge the corruption" : "").filter(Boolean).join("  ·  "), 12, { color: "#cbb7e8", wordWrap: { width: 244 }, align: "center" }));
    m.c.add(dailyGoals);
    const dailyRows = stackRows(py, 344, 320, [inkHeight(dailyTitle), inkHeight(dailyDesc), inkHeight(dailyGoals), 44], 10);
    dailyTitle.setY(dailyRows[0]); dailyDesc.setY(dailyRows[1]); dailyGoals.setY(dailyRows[2]);
    const close = () => m.close(() => (this.popup = null));
    if (avail) m.c.add(button(this, W / 2 + 57, dailyRows[3], 106, 44, "PLAY", () => { this.popup = null; this.go("Level", { id: DAILY_ID }); }, "gold", 19));
    m.c.add(button(this, avail ? W / 2 - 57 : W / 2, dailyRows[3], 106, 44, "CLOSE", close, "purple", 16));
  }

  private markerOffset(def: LevelDef) { const nr = def.boss ? 38 : 25; return nr + 30 + (def.boss ? 18 : 0); }

  /** v0.7.1: after a win, pop the new stars on the completed node, walk the hero marker to the next level and show the rewards toast. */
  private celebrateWin(wr: WinReturn, LEVELS: readonly LevelDef[], pts: Phaser.Math.Vector2[]) {
    const state = { from: wr.id, to: Math.min(save.unlocked, LEVELS[LEVELS.length - 1].id), moved: false, toast: false, starsPopped: 0 };
    this.winReturnState = state;
    const fi = LEVELS.findIndex((l) => l.id === wr.id);
    const stars = this.nodeStars.get(wr.id);
    if (fi >= 0 && stars) {
      for (let i = 0; i < Math.min(wr.stars, stars.length); i++) {
        const st = stars[i]; const sc = st.scaleX;
        st.clearTint().setScale(sc * 3.2).setAlpha(0).setAngle(-50);
        this.tweens.add({ targets: st, scale: sc, alpha: 1, angle: 0, delay: 150 + i * 220, duration: 320, ease: "Back.out", onComplete: () => {
          sfx.star(i);
          const wp = pts[fi];
          const b = this.add.image(wp.x + st.x, wp.y + st.y, "glow").setDisplaySize(40, 40).setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({ targets: b, alpha: 0, scale: b.scale * 1.8, duration: 450, onComplete: () => b.destroy() });
        } });
        state.starsPopped++;
      }
    }
    // walk the marker from the completed node to the current (next) node when both are on this map
    const marker = this.marker;
    const ti = LEVELS.findIndex((l) => l.id === state.to);
    // map-replay-scroll: replaying an already-completed level must not walk the camera up to the furthest level
    const replayStay = this.focusLevel !== null && !this.advancedFrontier;
    if (marker && fi >= 0 && ti >= 0 && ti !== fi && !wr.daily && !replayStay) {
      const from = pts[fi], to = pts[ti];
      const fy = from.y - this.markerOffset(LEVELS[fi]), ty = to.y - this.markerOffset(LEVELS[ti]);
      this.tweens.killTweensOf(marker);
      marker.setPosition(from.x, fy);
      const roadAt = this.roadAt, L0 = this.nodeLen[fi], L1 = this.nodeLen[ti];
      const offA = this.markerOffset(LEVELS[fi]), offB = this.markerOffset(LEVELS[ti]);
      // follow the painted road between the two nodes (arc-length), with the marker hovering above it
      const curve = { getPoint: (v: number) => { const q = roadAt ? roadAt(L0 + (L1 - L0) * v) : new Phaser.Math.Vector2(Phaser.Math.Linear(from.x, to.x, v), Phaser.Math.Linear(from.y, to.y, v)); return new Phaser.Math.Vector2(q.x, q.y - Phaser.Math.Linear(offA, offB, v)); } };
      // start the camera on the node we are leaving, then follow the marker
      this.scrollY = Phaser.Math.Clamp(from.y - this.v.H * 0.55, 0, this.scrollMax); this.applyScroll();
      const delay = 250 + state.starsPopped * 220;
      this.lightDots(L0);
      this.tweens.addCounter({ from: 0, to: 1, delay, duration: 900, ease: "Sine.inOut", onStart: () => sfx.whoosh(), onUpdate: (tw) => { const v = tw.getValue() ?? 0; const q = curve.getPoint(v); this.lightDots(L0 + (L1 - L0) * v, true); marker.setPosition(q.x, q.y - Math.abs(Math.sin(v * Math.PI * 3)) * 6); const tgt = Phaser.Math.Clamp(q.y - this.v.H * 0.5, 0, this.scrollMax); this.scrollY += (tgt - this.scrollY) * 0.12; this.applyScroll(); },
        onComplete: () => { marker.setPosition(to.x, ty); state.moved = true; sfx.star(1); this.tweens.add({ targets: marker, y: ty - 6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" }); } });
    } else if (marker && wr.chapterDone) {
      // arrived in a new chapter: the marker drops onto the first node
      const ty = marker.y; marker.y = ty - 60; marker.setAlpha(0);
      this.tweens.add({ targets: marker, y: ty, alpha: 1, delay: 300, duration: 500, ease: "Bounce.out", onComplete: () => { state.moved = true; } });
    }
    this.rewardToast(wr);
    state.toast = true;
  }

  private rewardToast(wr: WinReturn) {
    const { W } = this.v;
    const rankLine = wr.rankUp > 0;
    const note = !rankLine && (wr.chapterDone || wr.allDone);
    const extras = [
      wr.monsterKills ? `${wr.monsterKills} monster${wr.monsterKills === 1 ? "" : "s"} slain: +${wr.monsterGold ?? 0} gold included` : "",
      wr.relic ? "Relic won: " + wr.relic + "!" : "", wr.hero ? wr.hero + " joins your party!" : ""
    ].filter(Boolean);
    const tw = 330, th = (rankLine || note ? 108 : 80) + extras.length * 24;
    const top = this.v.top + 6 + 54 + 22 + 15 + 10; // just under the chapter/star pill
    // scene-level (not inside the header container, whose panels would draw over it), pinned below the header while scrolling
    const c = this.add.container(W / 2, this.scrollY + top + th / 2 - 30).setDepth(140).setAlpha(0);
    (c as any).pinY = top + th / 2;
    // v0.7.4: ornate carved-gold frame (same art as the level HUD) instead of a thin-line box
    const g = ornateFrame(this, -tw / 2, -th / 2, tw, th, "hud");
    c.add(g);
    const titleStr = wr.daily ? "Trial Complete!" : wr.boss ? "Boss Defeated!" : "Level " + wr.id + " Complete!";
    const title = alignInk(goldText(text(this, 0, -th / 2 + 20, titleStr, 17, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    if (title.width > (wr.daily ? tw - 30 : 190)) title.setScale((wr.daily ? tw - 30 : 190) / title.width);
    c.add(title);
    const toastStars: Phaser.GameObjects.Image[] = [];
    if (!wr.daily) {
      const titleW = inkWidth(title), starsW = 66, groupW = titleW + 12 + starsW;
      title.x = -groupW / 2 + titleW / 2;
      for (let i = 0; i < 3; i++) {
        const sx = -groupW / 2 + titleW + 12 + 11 + i * 22, sy = -th / 2 + 20 - (i === 1 ? 2 : 0);
        const star = this.add.image(sx, sy, "ustar_p").setDisplaySize(i === 1 ? 22 : 19, i === 1 ? 22 : 19).setTint(i < wr.stars ? 0xffffff : 0x2a2238);
        c.add(star); toastStars.push(star);
      }
    }
    this.ensureCoin();
    const ry = -th / 2 + 50;
    const scoreT = text(this, 0, ry, "Score " + wr.score.toLocaleString(), 13, { fontStyle: "900", color: "#f7ead0", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const coin = this.add.image(0, ry, "coin_ui").setDisplaySize(18, 18);
    const goldT = text(this, 0, ry, "+" + wr.gold, 14, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const xpT = text(this, 0, ry, wr.xp ? "+" + wr.xp + " XP" : wr.booster ? "+1 " + wr.booster : "", 13, { fontStyle: "900", color: "#b6e3ff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    [scoreT, goldT, xpT].forEach((o) => alignInk(o));
    const gap = 12, total = inkWidth(scoreT) + gap + 18 + 3 + inkWidth(goldT) + (xpT.text ? gap + inkWidth(xpT) : 0);
    let x = -total / 2;
    scoreT.x = x; x += inkWidth(scoreT) + gap;
    coin.x = x + 9; x += 18 + 3;
    goldT.x = x; x += inkWidth(goldT) + gap;
    xpT.x = x;
    c.add([scoreT, coin, goldT, xpT]);
    if (rankLine) c.add(goldText(text(this, 0, th / 2 - 18, "★ Party Rank " + wr.rankUp + "! ★", 15, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    else if (wr.allDone || wr.chapterDone) {
      // v0.7.4: the unlock line now sits inside the frame, on its own gold-lettered strip, instead of loose text over the map
      const msg = wr.allDone ? "All chapters complete! More regions coming soon." : "New chapter unlocked: " + CHAPTERS[this.chapter - 1].name + "!";
      const lt = goldText(text(this, 0, th / 2 - 20, msg, 13, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
      if (lt.width > tw - 56) lt.setScale((tw - 56) / lt.width);
      c.add(lt);
    }
    extras.forEach((m, i) => {
      const y = (rankLine || note ? th / 2 - 44 : th / 2 - 20) - (extras.length - 1 - i) * 24;
      const lt = text(this, 0, y, m, 13, { fontStyle: "900", color: m.startsWith("Relic won:") ? "#ffd0ff" : m.includes(" slain:") ? "#ffe08a" : "#ffb98a", stroke: "#1a0b04", strokeThickness: 4 });
      if (lt.width > tw - 56) lt.setScale((tw - 56) / lt.width);
      c.add(lt);
    });
    alignContainerText(c);
    const extraLabels = c.list.filter((o): o is Phaser.GameObjects.Text =>
      o instanceof Phaser.GameObjects.Text && o !== title && o !== scoreT && o !== goldT && o !== xpT);
    const toastRows = distributeRows(-th / 2 + 10, th / 2 - 10, [22, 18, ...extraLabels.map((o) => inkHeight(o))]);
    title.setY(toastRows[0]);
    toastStars.forEach((star, i) => star.setY(toastRows[0] - (i === 1 ? 1 : 0)));
    [scoreT, coin, goldT, xpT].forEach((o) => o.setY(toastRows[1]));
    extraLabels.sort((a, b) => a.y - b.y).forEach((o, i) => o.setY(toastRows[i + 2]));
    (this as any).rewardBanner = c;
    c.setScale(0.85);
    this.tweens.add({ targets: c, alpha: 1, scale: 1, duration: 280, ease: "Back.out" });
    const slide = { v: -30 };
    this.tweens.add({ targets: slide, v: 0, duration: 280, ease: "Back.out", onUpdate: () => { (c as any).slide = slide.v; this.pinBanner(); } });
    if (wr.gold) this.time.delayedCall(350, () => sfx.coins());
    this.tweens.add({ targets: c, alpha: 0, delay: extras.length ? 3800 : 2300, duration: 400, onComplete: () => { c.destroy(); (this as any).rewardBanner = null; } });
  }

  private toast(msg: string) {
    const { W, H } = this.v;
    const t = text(this, W / 2, this.scrollY + H * 0.5, msg, 13, { color: "#fff4dc", backgroundColor: "#1a0f2ecc", padding: { x: 14, y: 10 }, wordWrap: { width: 300 }, align: "center" }).setDepth(130);
    t.setAlpha(0); this.tweens.add({ targets: t, alpha: 1, duration: 150 });
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 300, onComplete: () => t.destroy() });
  }

  private openPopup(def: LevelDef) {
    const { W, H } = this.v;
    const pw = 336, ph = 420;
    const m = modal(this, W, H, pw, ph);
    const c = m.c; c.y = this.scrollY; c.setDepth(100);
    this.popup = c;
    const { px, py } = m;
    const t1 = alignInk(goldText(text(this, W / 2, py + 44, def.boss ? "Boss Battle" : "Level " + def.id, 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    const diffTag = def.difficulty === "super" ? " · SUPER HARD" : def.difficulty === "hard" ? " · HARD" : "";
    const t2 = alignInk(text(this, W / 2, py + 76, def.name + diffTag, 14, { color: def.difficulty === "super" ? "#ff98a8" : def.difficulty === "hard" ? "#d9b0ff" : "#e7d3a3" }));
    if (t2.width > pw - 96) t2.setScale((pw - 96) / t2.width);
    c.add([t1, t2]);
    const st = save.stars[def.id] ?? 0;
    const startStars: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 3; i++) { const s = this.add.image(W / 2 + (i - 1) * 40, 0, "ustar_p").setDisplaySize(i === 1 ? 40 : 32, i === 1 ? 40 : 32); if (i >= st) s.setTint(0x2a2238); c.add(s); startStars.push(s); }
    const goals = def.goals.map((gd) => {
      switch (gd.type) {
        case "score": return "Reach " + gd.target.toLocaleString() + " points";
        case "collect": return "Collect " + gd.count + " " + COLORS[gd.color];
        case "ice": return "Shatter all the ice";
        case "stone": return def.chapter === 7 ? "Break all the coral" : "Break every stone";
        case "chain": return "Break all the chains";
        case "corrupt": return def.chapter === 6 ? "Sweep away every sand drift" : "Purge all corruption";
        case "web": return "Tear down every web";
        case "cocoon": return "Burst every cocoon";
        case "armor": return "Break all armored plates";
        case "swamp": return "Drain all swamp water";
        case "cloud": return "Blow away every storm cloud";
        case "lantern": return "Collect " + gd.count + " sea lanterns";
        case "golden": return "Collect " + gd.count + " golden gems";
        case "boss": return "Defeat " + (def.boss?.name ?? "the boss");
      }
    });
    const goalTexts = goals.map((s) => { const t = alignInk(text(this, W / 2, 0, s, 14, { color: "#fff1d0" })); if (t.width > pw - 80) t.setScale((pw - 80) / t.width); c.add(t); return t; });
    const preview = def.id > save.unlocked && !!save.betaUnlimitedLives;
    const movesT = alignInk(text(this, W / 2, 0, def.moves + " moves" + (preview ? " · Beta preview, not saved" : ""), 12, { color: preview ? "#9fe3ff" : "#b9a2e0" }));
    if (preview && movesT.width > pw - 80) movesT.setScale((pw - 80) / movesT.width);
    c.add(movesT);
    // pre-level boosters
    const boosterTitle = alignInk(text(this, W / 2, 0, "BOOSTERS", 12, { color: "#b9a2e0" }));
    c.add(boosterTitle);
    const h1 = inkHeight(t1), h2 = inkHeight(t2);
    const headerH = h1 + 9 + h2;
    const goalH = goalTexts.length * 20 + inkHeight(movesT);
    const boosterH = 12 + 10 + 56 + 6 + 10;
    const rows = stackRows(py, pw, ph, [headerH, 40, goalH, boosterH, 48], 9);
    const headerTop = rows[0] - headerH / 2;
    t1.setY(headerTop + h1 / 2);
    t2.setY(headerTop + h1 + 9 + h2 / 2);
    startStars.forEach((star, i) => star.setY(rows[1] + (i === 1 ? 0 : 4)));
    const goalTop = rows[2] - goalH / 2;
    goalTexts.forEach((t, i) => t.setY(goalTop + inkHeight(t) / 2 + i * 20));
    movesT.setY(rows[2] + goalH / 2 - inkHeight(movesT) / 2);
    const boosterTop = rows[3] - boosterH / 2;
    boosterTitle.setY(boosterTop + 6);
    const boosterY = boosterTop + 12 + 10 + 28;
    const chosen = new Set<BoosterId>();
    PRE_BOOSTERS.forEach((b, i) => {
      const x = W / 2 + (i - (PRE_BOOSTERS.length - 1) / 2) * 84, y = boosterY;
      const n = economy.boosters.count(b);
      const bc = this.add.container(x, y);
      const ring = this.add.image(0, 0, "iconbtn").setDisplaySize(56, 56);
      const sel = this.add.image(0, 0, "glow").setDisplaySize(90, 90).setTint(0x7dff9a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const ic = this.add.image(0, 0, BOOSTERS[b].icon).setDisplaySize(b === "extraMoves" ? 34 : 38, b === "extraMoves" ? 34 : 38);
      const cnt = text(this, 18, 18, String(n), 12, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
      const lbl = text(this, 0, 39, BOOSTERS[b].name, 10, { color: "#e7d3a3" });
      const check = text(this, -18, -18, "✓", 16, { fontStyle: "900", color: "#7dff9a", stroke: "#000", strokeThickness: 3 }).setVisible(false);
      bc.add([sel, ring, ic, cnt, lbl, check]);
      if (b === "extraMoves") bc.add(text(this, 0, 1, "+3", 14, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }));
      if (!n) bc.setAlpha(0.45);
      bc.setSize(60, 60).setInteractive({ useHandCursor: true });
      bc.on("pointerup", () => {
        if (!n) { sfx.invalid(); return; }
        sfx.click();
        if (chosen.has(b)) chosen.delete(b); else chosen.add(b);
        const on = chosen.has(b); sel.setAlpha(on ? 0.8 : 0); check.setVisible(on);
        this.tweens.add({ targets: bc, scale: 1.12, duration: 80, yoyo: true });
      });
      c.add(bc);
    });
    const play = button(this, W / 2, rows[4], 200, 48, "PLAY", () => {
      if (preview && !canOpenLevel(def.id)) { sfx.invalid(); m.close(() => { this.popup = null; this.scene.restart({ chapter: this.chapter }); }); return; }
      if (!canStartLevel()) {
        sfx.invalid();
        m.close(() => {
          const lm = openLivesModal(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => (this.popup = null), onChanged: () => this.refreshHudBalances() });
          this.popup = lm.c;
        });
        return;
      }
      sfx.whoosh();
      this.popup = null;
      this.go("Level", { id: def.id, boosters: [...chosen] });
    }, "gold", 24);
    this.tweens.add({ targets: play, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const close = this.add.container(px + pw - 64, t1.y);
    const cg = this.add.graphics(); cg.fillStyle(0x5e1020, 1).fillCircle(0, 0, 15); cg.lineStyle(2.5, GOLD, 1).strokeCircle(0, 0, 15); cg.lineStyle(3, 0xffffff, 1).lineBetween(-5, -5, 5, 5).lineBetween(5, -5, -5, 5);
    close.add(cg); close.setSize(34, 34).setInteractive({ useHandCursor: true });
    close.on("pointerup", () => { sfx.click(); m.close(() => (this.popup = null)); });
    c.add([play, close]);
  }

  private refreshHudBalances() {
    if (this.goldText && this.goldText.active) {
      this.goldText.setText(save.gold.toLocaleString());
      this.goldText.setScale(1);
      if (this.goldText.width > 64) this.goldText.setScale(64 / this.goldText.width);
      if (this.goldCoin?.active) {
        const gw = 104, gx = 8 + 12, icon = 22, gap = 5;
        const total = icon + gap + inkWidth(this.goldText);
        this.goldCoin.x = gx + gw / 2 - total / 2 + icon / 2;
        this.goldText.x = gx + gw / 2 - total / 2 + icon + gap;
      }
    }
    const st = getLives();
    if (this.livesText && this.livesText.active) {
      this.livesText.setText(st.unlimited ? "∞" : String(st.count));
    }
    if (this.livesTimerText && this.livesTimerText.active) {
      if (st.beta) this.livesTimerText.setText("BETA").setColor("#9fe3ff");
      else if (st.unlimited) this.livesTimerText.setText(formatTimer(st.unlimitedMs)).setColor("#88ffbe");
      else if (st.count >= st.max) this.livesTimerText.setText("FULL").setColor("#a8ffb8");
      else this.livesTimerText.setText(formatTimer(st.nextInMs)).setColor("#ffe08a");
    }
    if (this.passDot && this.passDot.active) {
      this.passDot.setVisible(unclaimedPassCount() > 0);
    }
  }

  /**
   * v0.9.5: rich, GPU-light chapter ambience.
   * Everything is a pooled sprite moved by closed-form math in updateAmbience() (no per-frame Graphics redraws,
   * no allocations, no tweens per particle). Sprites outside the camera viewport are hidden and skipped, so the
   * cost per frame is bounded by what is on screen regardless of map height.
   */
  private amb: AmbP[] = [];
  private ambBolts: Phaser.GameObjects.Image[] = [];
  private ambNextBolt = 0;
  private ambChapter = 1;
  private ensureAmbTextures() {
    const mk = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) return;
      const cv = this.textures.createCanvas(key, w, h); if (!cv) return;
      draw(cv.getContext()); cv.refresh();
    };
    mk("map_mist", 256, 96, (ctx) => {
      const g = ctx.createRadialGradient(128, 48, 8, 128, 48, 118);
      g.addColorStop(0, "rgba(255,255,255,0.22)"); g.addColorStop(0.55, "rgba(230,235,255,0.10)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 96);
    });
    mk("amb_leaf", 32, 32, (ctx) => {
      ctx.translate(16, 16); ctx.rotate(-0.6);
      const g = ctx.createLinearGradient(-12, 0, 12, 0); g.addColorStop(0, "#ffcf5a"); g.addColorStop(0.5, "#f08a2a"); g.addColorStop(1, "#b8421a");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(11, -4, 0, 14); ctx.quadraticCurveTo(-11, -4, 0, -14); ctx.fill();
      ctx.strokeStyle = "rgba(90,40,10,0.7)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.stroke();
    });
    mk("amb_flake", 24, 24, (ctx) => {
      const g = ctx.createRadialGradient(12, 12, 0, 12, 12, 12); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(235,248,255,0.8)"); g.addColorStop(1, "rgba(220,240,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(12, 12, 12, 0, Math.PI * 2); ctx.fill();
    });
    mk("amb_bubble", 32, 32, (ctx) => {
      ctx.lineWidth = 2.2; ctx.strokeStyle = "rgba(220,250,255,0.9)"; ctx.beginPath(); ctx.arc(16, 16, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(180,240,255,0.14)"; ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.beginPath(); ctx.ellipse(11.5, 11, 3.4, 2.2, -0.7, 0, Math.PI * 2); ctx.fill();
    });
    mk("amb_silk", 96, 24, (ctx) => {
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(2, 14); ctx.bezierCurveTo(26, 2, 60, 24, 94, 8); ctx.stroke();
      ctx.strokeStyle = "rgba(220,200,255,0.45)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8, 20); ctx.bezierCurveTo(36, 10, 64, 22, 90, 16); ctx.stroke();
    });
    mk("amb_bolt", 64, 256, (ctx) => {
      let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const pts: [number, number][] = []; let x = 34;
      for (let y = 0; y <= 256; y += 22) { pts.push([x, y]); x += (rnd() - 0.5) * 26; }
      for (const [lw, col, blur] of [[9, "rgba(120,150,255,0.45)", 18], [4, "rgba(190,210,255,0.9)", 10], [1.8, "#ffffff", 0]] as const) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.shadowColor = "#9fb8ff"; ctx.shadowBlur = blur; ctx.lineJoin = "round";
        ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke();
      }
    });
    mk("amb_caustic", 128, 128, (ctx) => {
      ctx.strokeStyle = "rgba(200,250,255,0.55)"; ctx.lineWidth = 2.2; ctx.shadowColor = "#aef"; ctx.shadowBlur = 6;
      for (let k = 0; k < 7; k++) { ctx.beginPath(); const y = 12 + k * 17; ctx.moveTo(0, y); for (let x = 0; x <= 128; x += 16) ctx.quadraticCurveTo(x + 8, y + ((x / 16 + k) % 2 ? 7 : -7), x + 16, y); ctx.stroke(); }
    });
  }

  private addChapterAmbience(chId: number, W: number, WH: number, motes: number[]) {
    this.ambChapter = chId;
    this.amb = []; this.ambBolts = [];
    this.ensureAmbTextures();
    const depth = 6; // above the painted strips and vignette, below nodes/dots/HUD
    let seed = 1234 + chId * 77; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const add = (p: Partial<AmbP> & { img: Phaser.GameObjects.Image }) => {
      const full: AmbP = { kind: "drift", x0: p.img.x, y0: p.img.y, vx: 0, vy: 0, ax: 0, ay: 0, ph: rnd() * 6.28, sp: 1, a0: p.img.alpha, a1: p.img.alpha, s0: p.img.scaleX, rot: 0, wrapX: 0, span: 0, ...p } as AmbP;
      full.img.setDepth(depth);
      this.amb.push(full);
    };

    // 1) Drifting translucent mist / cloud wisps spread down the whole map
    const mistTint: Record<number, number> = { 1: 0xffe4b8, 2: 0xdaf2ff, 3: 0xc9b0ff, 4: 0xffcfa0, 5: 0xb8ffaa, 6: 0xffe3a6, 7: 0x9ef4ff, 8: 0xb8cbff };
    const mistN = Math.max(6, Math.floor(WH / 380));
    for (let i = 0; i < mistN; i++) {
      const my = (WH / mistN) * (i + 0.5) + (rnd() - 0.5) * 120;
      const img = this.add.image(rnd() * W, my, "map_mist").setDisplaySize(W * (0.7 + rnd() * 0.5), 90 + rnd() * 50)
        .setTint(mistTint[chId] ?? 0xffffff).setAlpha(chId === 5 ? 0.3 : 0.2).setBlendMode(Phaser.BlendModes.SCREEN);
      add({ img, kind: "mist", vx: (i % 2 ? -1 : 1) * (6 + rnd() * 8), ax: 0, sp: 0.25 + rnd() * 0.2, a0: img.alpha * 0.55, a1: img.alpha * 1.3, wrapX: W + 300 });
    }

    // 2) Chapter-specific ambient particles (world-anchored, wrap vertically within a band around their start)
    type Spec = { tex: string; n: number; size: [number, number]; vx: [number, number]; vy: [number, number]; tint?: number[]; add?: boolean; alpha: number; sway: number; rot?: number; kind?: AmbP["kind"] };
    const specs: Record<number, Spec[]> = {
      1: [
        { tex: "spark", n: 34, size: [7, 13], vx: [-6, 6], vy: [-7, 3], tint: [0xfff1a8, 0xd8ff9a, 0xffe08a], add: true, alpha: 0.95, sway: 10, kind: "twinkle" },
        { tex: "amb_leaf", n: 12, size: [12, 20], vx: [6, 18], vy: [16, 30], alpha: 0.9, sway: 22, rot: 1.2 },
      ],
      2: [
        { tex: "amb_flake", n: 46, size: [4, 10], vx: [-10, 4], vy: [18, 40], alpha: 0.9, sway: 14 },
        { tex: "spark", n: 16, size: [5, 9], vx: [-3, 3], vy: [-2, 2], tint: [0xcff2ff, 0xffffff], add: true, alpha: 0.9, sway: 4, kind: "twinkle" },
      ],
      3: [
        { tex: "spark", n: 30, size: [6, 12], vx: [-5, 5], vy: [-9, -2], tint: [0xb89aff, 0x8affd8, 0xd8c8ff], add: true, alpha: 0.9, sway: 9, kind: "twinkle" },
        { tex: "amb_silk", n: 9, size: [40, 70], vx: [4, 12], vy: [3, 8], alpha: 0.45, sway: 16, rot: 0.3 },
      ],
      4: [
        { tex: "spark", n: 40, size: [5, 11], vx: [-8, 8], vy: [-40, -16], tint: [0xffa030, 0xffe08a, 0xff5a2a], add: true, alpha: 0.95, sway: 8, kind: "twinkle" },
      ],
      5: [
        { tex: "spark", n: 26, size: [8, 16], vx: [-5, 5], vy: [-6, 2], tint: [0xb6ff6a, 0xe8ffb0, 0x9dffea], add: true, alpha: 0.8, sway: 12, kind: "twinkle" },
      ],
      6: [
        { tex: "spark", n: 40, size: [3, 7], vx: [22, 48], vy: [-6, 6], tint: [0xffe08a, 0xffc75a, 0xfff1c0], add: true, alpha: 0.8, sway: 6 },
        { tex: "star4", n: 8, size: [8, 14], vx: [0, 0], vy: [0, 0], tint: [0xfff6c8], add: true, alpha: 0.8, sway: 0, kind: "twinkle", rot: 0.4 },
      ],
      7: [
        { tex: "amb_bubble", n: 26, size: [6, 16], vx: [-4, 4], vy: [-30, -12], alpha: 0.8, sway: 9 },
        { tex: "spark", n: 14, size: [5, 10], vx: [-3, 3], vy: [-6, 0], tint: [0x88f4ff, 0x7fffe0], add: true, alpha: 0.85, sway: 5, kind: "twinkle" },
      ],
      8: [
        { tex: "spark", n: 34, size: [5, 11], vx: [-14, 14], vy: [-18, 18], tint: [0xbfd8ff, 0x8fb0ff, 0xffffff], add: true, alpha: 0.95, sway: 7, kind: "twinkle" },
      ],
    };
    for (const sp of specs[chId] ?? specs[1]) {
      for (let i = 0; i < sp.n; i++) {
        const size = sp.size[0] + rnd() * (sp.size[1] - sp.size[0]);
        const img = this.add.image(rnd() * W, rnd() * WH, sp.tex).setAlpha(sp.alpha);
        const src = this.textures.get(sp.tex).getSourceImage();
        img.setDisplaySize(size, size * (src.height / src.width));
        if (sp.tint) img.setTint(sp.tint[Math.floor(rnd() * sp.tint.length)]);
        if (sp.add) img.setBlendMode(Phaser.BlendModes.ADD);
        add({ img, kind: sp.kind ?? "drift", vx: sp.vx[0] + rnd() * (sp.vx[1] - sp.vx[0]), vy: sp.vy[0] + rnd() * (sp.vy[1] - sp.vy[0]), ax: sp.sway, ay: sp.sway * 0.4, sp: 0.6 + rnd() * 1.2, rot: (sp.rot ?? 0) * (rnd() < 0.5 ? -1 : 1), a0: sp.alpha * 0.25, a1: sp.alpha, wrapX: W + 40, span: 520 });
      }
    }

    // 3) Shimmering glints: water/crystal (2, 7), lava/forge heat (4), sun glints on sand (6), arcane glints (8), river glints (1, 3, 5)
    const glintTint: Record<number, number> = { 1: 0xbfe8ff, 2: 0xdff6ff, 3: 0xc8ffe8, 4: 0xffb060, 5: 0xc8ffb0, 6: 0xfff1c0, 7: 0xa8f4ff, 8: 0xc8d8ff };
    const glints = Math.max(8, Math.floor(WH / 420));
    for (let i = 0; i < glints; i++) {
      const img = this.add.image(20 + rnd() * (W - 40), rnd() * WH, "star4").setTint(glintTint[chId] ?? 0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      img.setDisplaySize(10 + rnd() * 8, 10 + rnd() * 8);
      add({ img, kind: "glint", sp: 0.5 + rnd() * 0.8, a0: 0, a1: 0.85, rot: 0.2 });
    }
    if (chId === 7) {
      for (let i = 0; i < Math.floor(WH / 520); i++) {
        const img = this.add.image(rnd() * W, (WH / Math.floor(WH / 520)) * (i + 0.5), "amb_caustic").setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.12).setDisplaySize(W * 0.9, 160);
        add({ img, kind: "mist", vx: 5, sp: 0.35, a0: 0.05, a1: 0.16, wrapX: W + 500 });
      }
    }

    // 4) Warm pulsing lantern / torch glows placed just off the road, alternating sides
    if (this.roadAt && this.nodeLen.length > 2) {
      const lampTint: Record<number, number> = { 1: 0xffb85a, 2: 0x9fd8ff, 3: 0xc8a0ff, 4: 0xff8a3a, 5: 0xa8ff7a, 6: 0xffc85a, 7: 0x7fffe0, 8: 0x9fb8ff };
      const L0 = this.nodeLen[0], L1 = this.nodeLen[this.nodeLen.length - 1];
      const count = 14;
      for (let i = 0; i < count; i++) {
        const L = L0 + ((L1 - L0) * (i + 0.5)) / count;
        const p = this.roadAt(L), q = this.roadAt(Math.min(L1, L + 6));
        let tx = q.x - p.x, ty = q.y - p.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const side = i % 2 ? 1 : -1;
        const lx = p.x + -ty * side * 46, ly = p.y + tx * side * 46;
        if (lx < 8 || lx > W - 8) continue;
        const img = this.add.image(lx, ly, "glow").setTint(lampTint[chId] ?? 0xffb85a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3).setDisplaySize(54, 54);
        add({ img, kind: "lamp", sp: 1.6 + rnd() * 1.4, a0: 0.16, a1: 0.42, s0: img.scaleX });
      }
    }

    // 5) Animated boss aura: rotating rune ring + breathing glow behind the top (boss) node
    const bossNode = this.nodes[this.nodes.length - 1];
    if (bossNode) {
      const accent = (CHAPTER_STYLE[chId] ?? CHAPTER_STYLE[1]).accent;
      const halo = this.add.image(bossNode.x, bossNode.y, "glow").setTint(accent).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDisplaySize(190, 190);
      add({ img: halo, kind: "lamp", sp: 1.3, a0: 0.2, a1: 0.5, s0: halo.scaleX });
      const ring = this.add.image(bossNode.x, bossNode.y, "ring").setTint(accent).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setDisplaySize(132, 132);
      add({ img: ring, kind: "spin", rot: 0.35, a0: 0.35, a1: 0.7, sp: 0.9 });
      const ring2 = this.add.image(bossNode.x, bossNode.y, "ring").setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25).setDisplaySize(160, 160);
      add({ img: ring2, kind: "spin", rot: -0.22, a0: 0.12, a1: 0.32, sp: 0.7 });
    }

    // 6) Ch8 crackling storm lightning bolts (pooled, repositioned within the viewport when re-struck)
    if (chId === 8) {
      for (let i = 0; i < 2; i++) this.ambBolts.push(this.add.image(0, 0, "amb_bolt").setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(depth + 1).setDisplaySize(70, 300));
      this.ambNextBolt = 2500;
    }
    void motes;
  }

  /** Per-frame ambience: closed-form motion, viewport culling, zero allocations. */
  private updateAmbience(time: number, delta: number) {
    const t = time / 1000;
    const top = this.scrollY - 80, bot = this.scrollY + this.v.H + 80;
    const H = this.v.H;
    for (let i = 0; i < this.amb.length; i++) {
      const p = this.amb[i], img = p.img;
      let x = p.x0, y = p.y0;
      if (p.kind === "mist") {
        x = p.x0 + p.vx * t;
        if (p.wrapX) { x = ((x + p.wrapX / 2) % p.wrapX + p.wrapX) % p.wrapX - p.wrapX / 2; }
        y = p.y0 + Math.sin(t * p.sp + p.ph) * 6;
      } else if (p.kind === "drift" || p.kind === "twinkle") {
        x = p.x0 + p.vx * t + Math.sin(t * p.sp + p.ph) * p.ax;
        y = p.y0 + p.vy * t + Math.cos(t * p.sp * 0.8 + p.ph) * p.ay;
        if (p.wrapX) x = ((x % p.wrapX) + p.wrapX) % p.wrapX - 20;
        if (p.span) {
          // wrap within a vertical band centred on the spawn point so particles stay spread along the map
          const lo = p.y0 - p.span / 2;
          y = lo + ((((y - lo) % p.span) + p.span) % p.span);
        } else {
          const span = this.WH + 60;
          y = ((y % span) + span) % span - 30;
        }
      }
      // cull anything outside the visible viewport
      if (y < top - 120 || y > bot + 120) { if (img.visible) img.setVisible(false); continue; }
      if (!img.visible) img.setVisible(true);
      img.x = x; img.y = y;
      const w = Math.sin(t * p.sp + p.ph) * 0.5 + 0.5;
      if (p.kind === "twinkle" || p.kind === "glint" || p.kind === "lamp" || p.kind === "mist" || p.kind === "spin") img.alpha = p.a0 + (p.a1 - p.a0) * (p.kind === "glint" ? w * w * w : w);
      if (p.kind === "lamp") img.setScale(p.s0 * (0.92 + 0.12 * w));
      if (p.rot) img.rotation += p.rot * (delta / 1000);
    }
    if (this.ambBolts.length) {
      this.ambNextBolt -= delta;
      for (const b of this.ambBolts) if (b.alpha > 0) b.alpha = Math.max(0, b.alpha - delta / 220);
      if (this.ambNextBolt <= 0) {
        this.ambNextBolt = 3200 + Math.random() * 3800;
        const b = this.ambBolts[Math.floor(Math.random() * this.ambBolts.length)];
        b.setPosition(30 + Math.random() * (this.v.W - 60), this.scrollY + 120 + Math.random() * (H * 0.35)).setAlpha(0.95);
      }
    }
  }
}
