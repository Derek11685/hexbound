import Phaser from "phaser";
import { setupView, text, goldText, View, shakeCam, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawBack, drawGear, drawSword, panel, modal, ornateFrame, GOLD, ensureCoin, circleTexture } from "../ui/widgets";
import { openSettings } from "../ui/settings";
import { save, totalStars, persist } from "../meta/save";
import { sfx } from "../audio/sfx";
import { economy, BoosterId } from "../meta/economy";
import { CHAPTERS, CHESTS, chestState, openChest, BOOSTERS, PRE_BOOSTERS, dailyAvailable, DAILY_ID, levelById, maxChapter, CHAPTER_STYLE, CHAPTER_ROADS, CHAPTER_NODES, CHAPTER_WORLD } from "../meta/progression";
import { LevelDef, COLORS } from "../engine/types";
import { ownedRelics, unclaimedRelics } from "../meta/relics";
import { getLives, canStartLevel, formatTimer } from "../meta/lives";
import { unclaimedPassCount } from "../meta/pass";
import { openLivesModal } from "../ui/livesModal";
import { openShopModal } from "../ui/shopModal";
import { openPassModal } from "../ui/passModal";

/** Passed from a won level (v0.7.1) so the map can celebrate without a popup. */
export interface WinReturn { id: number; stars: number; score: number; gold: number; xp: number; booster?: string; rankUp: number; boss: boolean; daily: boolean; chapterDone: boolean; allDone: boolean; relic?: string; hero?: string; }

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
  private roadAt: ((L: number) => Phaser.Math.Vector2) | null = null;
  private nodeLen: number[] = [];
  private goldText!: Phaser.GameObjects.Text;
  private livesText?: Phaser.GameObjects.Text;
  private livesTimerText?: Phaser.GameObjects.Text;
  private passDot?: Phaser.GameObjects.Arc;
  constructor() { super("Map"); }

  init(data: { chapter?: number; autostart?: number; winReturn?: WinReturn }) {
    const maxCh = maxChapter(save.unlocked);
    this.chapter = Math.max(1, Math.min(maxCh, data?.chapter ?? save.chapter ?? 1) || 1);
    (this as any).autostart = data?.autostart;
    this.winReturn = data?.winReturn ?? null;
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
    for (const c of Object.keys(CHAPTER_WORLD).map(Number)) if (c !== this.chapter) for (const k of this.stripKeysFor(c)) if (this.textures.exists(k)) this.textures.remove(k);
    for (const k of this.stripKeysFor(this.chapter)) if (!this.textures.exists(k)) this.load.image(k, "assets/v2/" + k + ".webp");
  }

  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    const ch = CHAPTERS[this.chapter - 1];
    const LEVELS = ch.levels;
    const style = CHAPTER_STYLE[ch.id] ?? CHAPTER_STYLE[1];
    save.chapter = this.chapter; persist();
    sfx.musicFor(ch.id, "map");
    // v0.7.4: tall painted world per chapter (road ~2x longer than before), scaled so the whole road fits the screen width
    const world = CHAPTER_WORLD[ch.id] ?? CHAPTER_WORLD[1];
    const texKeys = this.stripKeysFor(ch.id);
    const keys = texKeys.every((k) => this.textures.exists(k)) ? texKeys : [ch.map];
    const srcs = keys.map((k) => this.textures.get(k).getSourceImage() as HTMLImageElement);
    const srcW = srcs[0].width, srcH = srcs.reduce((a, im) => a + im.height, 0);
    const bgS = Math.max(world.scale, W / srcW);
    this.WH = Math.max(H, Math.ceil(srcH * bgS));
    const WH = this.WH;
    this.popup = null; this.nodes = []; this.chestNodes = []; this.nodeStars = new Map(); this.marker = null; this.dots = [];
    // v0.9: seamless multi-strip stacking (supports 2, 3, 4+ strips <= 2048px each under iOS WebGL 4096px limit) with 1px overlap so zero subpixel seams ever appear
    const parts: Phaser.GameObjects.Image[] = [];
    {
      let y0 = Math.round(WH / 2 - (srcH * bgS) / 2);
      for (let i = 0; i < keys.length; i++) {
        const im = this.add.image(W / 2, y0, keys[i]).setOrigin(0.5, 0).setScale(bgS);
        parts.push(im);
        y0 += Math.round(srcs[i].height * bgS) - 1;
      }
    }
    const bg = { x: W / 2, y: WH / 2, width: srcW, height: srcH, scaleX: bgS };
    const vign = this.add.image(W / 2, WH / 2, "vignette").setDisplaySize(W * 1.2, WH * 1.05).setAlpha(0.7);
    void vign;

    // node positions along a winding road, bottom -> top
    const pts: Phaser.Math.Vector2[] = [];
    const n = LEVELS.length;
    // v0.7.2: follow the road painted into the chapter's background art.
    const bgScale = bg.scaleX;
    const toWorld = ([nx, ny]: [number, number]) => new Phaser.Math.Vector2(bg.x + (nx - 0.5) * bg.width * bgScale, bg.y + (ny - 0.5) * bg.height * bgScale);
    const roadPts = (CHAPTER_ROADS[ch.id] ?? CHAPTER_ROADS[1]).map(toWorld);
    // shift the background sideways (within its overflow) so the whole painted road stays on screen
    {
      const xs = roadPts.map((p) => p.x), lo = Math.min(...xs) - 34, hi = Math.max(...xs) + 34;
      const half = (bg.width * bgScale) / 2;
      let dx = 0;
      if (hi - lo <= W - 8) dx = (W / 2) - (lo + hi) / 2; else dx = (W / 2) - (lo + hi) / 2;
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
    // v0.9.0: the 40 level nodes sit at the exact nodePoints from roads_v090.json, snapped onto the traced centerline
    // so every node is dead-centre on the painted road (the supplied points are within a few px of it).
    const nodeSrc = CHAPTER_NODES[ch.id];
    this.nodeLen = [];
    if (nodeSrc && nodeSrc.length === n) {
      for (const np of nodeSrc) {
        const q = toWorld(np); // bg.x already includes the sideways shift
        const pr = lenOf(q);
        this.nodeLen.push(pr.L);
        pts.push(atLen(pr.L));
      }
    } else {
      for (let i = 0; i < n; i++) { const L = (total * i) / (n - 1); this.nodeLen.push(L); pts.push(atLen(L)); }
    }
    // v0.7.4: remember the road so the marker can walk along it (not a straight/arced shortcut) between nodes
    this.roadAt = atLen;
    // v0.8: no glow line any more - a dotted trail along the painted road; dots up to the current level glow gold
    this.ensureDot();
    const unlockedUpTo = save.unlocked;
    const curIdx0 = LEVELS.findIndex((l) => l.id === Math.min(unlockedUpTo, LEVELS[n - 1].id));
    const litTo = curIdx0 >= 0 ? this.nodeLen[curIdx0] : 0;
    for (let L = 0; L <= total + 0.1; L += 17) {
      const p = atLen(L);
      if (pts.some((q, qi) => Math.hypot(q.x - p.x, q.y - p.y) < (qi === n - 1 ? 44 : 29))) continue; // never under a node
      const glow = this.add.image(p.x, p.y, "glow").setDisplaySize(20, 20).setTint(0xffc94a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const img = this.add.image(p.x, p.y, "mapdot");
      this.dots.push({ L, img, glow });
    }
    this.lightDots(litTo);

    this.addChapterAmbience(ch.id, W, WH, style.motes);

    const currentId = Math.min(unlockedUpTo, LEVELS[n - 1].id);
    pts.forEach((p, i) => this.makeNode(p.x, p.y, LEVELS[i], LEVELS[i].id <= unlockedUpTo, LEVELS[i].id === currentId));

    // star chests beside the road
    for (const cdef of CHESTS.filter((c) => c.chapter === this.chapter)) {
      const idx = LEVELS.findIndex((l) => l.id === cdef.at); if (idx < 0) continue;
      // pick the spot beside the node that stays clearest of every node (chest + its label plate below)
      const p = pts[idx]; let best = { x: p.x + (p.x > W / 2 ? -78 : 78), y: p.y + 10, d: -1 };
      for (const dx of [-110, -90, -78, 78, 90, 110]) for (const dy of [-20, 0, 15]) {
        const x = Phaser.Math.Clamp(p.x + dx, 52, W - 52), y = p.y + dy;
        let d = 1e9;
        for (const q of pts) d = Math.min(d, Math.hypot(q.x - x, q.y - y), Math.hypot(q.x - x, q.y - (y + 36)));
        if (d > best.d) best = { x, y, d };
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
      const nr = LEVELS[ci].boss ? 38 : 25;
      const marker = this.add.container(cur.x, cur.y - nr - 30 - (LEVELS[ci].boss ? 18 : 0));
      this.marker = marker;
      const ring = this.add.image(0, 0, "iconbtn").setDisplaySize(44, 44);
      const face = this.add.image(0, 0, circleTexture(this, "hero_lumi")).setDisplaySize(31, 31);
      const pin = this.add.graphics(); pin.fillStyle(0x000000, 0.35).fillTriangle(-6, 18, 6, 18, 0, 30); pin.fillStyle(GOLD, 1).fillTriangle(-6, 17, 6, 17, 0, 28);
      marker.add([pin, ring, face]);
      this.tweens.add({ targets: marker, y: marker.y - 6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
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
    const hp = panel(this, bx0, top, bw, BH, "topbar");
    const title = goldText(text(this, W / 2, top + BH / 2, ch.name.toUpperCase(), 18, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    if (title.width > bw - 70) title.setScale((bw - 70) / title.width);
    const back = iconButton(this, bcx, top + BH / 2, br, drawBack, () => this.go("Title"));
    const snd = iconButton(this, W - bcx, top + BH / 2, br, drawGear, () => { if (this.popup) return; const mm = openSettings(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => (this.popup = null) }); this.popup = mm.c; });
    this.header.add([hp, title, back, snd]);
    // chapter + star pill
    const totalMax = CHAPTERS.reduce((a, c) => a + c.levels.length * 3, 0);
    const ry = top + BH + 22;
    const pill = this.add.container(W / 2, ry);
    const chT = text(this, 0, 0.5, "CHAPTER " + this.chapter, 12, { fontStyle: "900", color: "#e9dcff" }).setOrigin(0, 0.5);
    const stI = this.add.image(0, 0, "ustar_p").setDisplaySize(20, 20);
    const stT = text(this, 0, 0.5, totalStars() + " / " + totalMax, 15, { fontStyle: "900", color: "#ffe08a", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5);
    const pw = 14 + chT.width + 16 + 20 + 5 + stT.width + 14;
    chT.x = -pw / 2 + 14; stI.x = chT.x + chT.width + 16 + 10; stT.x = stI.x + 15;
    const pg = this.add.graphics();
    pg.fillStyle(0x000000, 0.4).fillRoundedRect(-pw / 2 + 1, -15 + 2, pw, 30, 15);
    pg.fillStyle(0x140a24, 0.94).fillRoundedRect(-pw / 2, -15, pw, 30, 15);
    pg.lineStyle(2, GOLD, 1).strokeRoundedRect(-pw / 2, -15, pw, 30, 15);
    pg.lineStyle(1, 0xffffff, 0.18).lineBetween(chT.x + chT.width + 8, -8, chT.x + chT.width + 8, 8);
    pill.add([pg, chT, stI, stT]);
    this.header.add(pill);
    // chapter arrows, clear of the pill
    const maxCh = maxChapter(save.unlocked);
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
      settings: () => { if (this.popup) return; const mm = openSettings(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => (this.popup = null) }); this.popup = mm.c; },
    };

    {
      const lw = 96, lh = 34, lx = M + lw / 2, ly = ry + 42;
      const lc = this.add.container(lx, ly);
      const lg = this.add.graphics();
      lg.fillStyle(0x000000, 0.42).fillRoundedRect(-lw / 2 + 1, -lh / 2 + 2, lw, lh, 17);
      lg.fillStyle(0x1a0b2e, 0.94).fillRoundedRect(-lw / 2, -lh / 2, lw, lh, 17);
      lg.lineStyle(1.8, GOLD, 0.95).strokeRoundedRect(-lw / 2, -lh / 2, lw, lh, 17);
      const heart = text(this, -lw / 2 + 16, 0, "♥", 17, { fontStyle: "900", color: "#ff5c84", stroke: "#2b0512", strokeThickness: 3 });
      this.livesText = text(this, -lw / 2 + 30, -5, "5", 13, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 2.5 }).setOrigin(0, 0.5);
      this.livesTimerText = text(this, -lw / 2 + 30, 8, "FULL", 9, { fontStyle: "900", color: "#a8ffb8", stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
      const plus = text(this, lw / 2 - 13, 0, "+", 15, { fontStyle: "900", color: "#ffe08a", stroke: "#1a0b04", strokeThickness: 2.5 });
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
    const bp = panel(this, M - 2, by - BBH / 2, W - 2 * (M - 2), BBH, "topbar");
    ensureCoin(this);
    const gw = 104, gx = M + 12;
    const gpl = this.add.graphics(); gpl.fillStyle(0x0d0818, 0.85).fillRoundedRect(gx, by - 15, gw, 30, 15); gpl.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(gx, by - 15, gw, 30, 15);
    const coin = this.add.image(gx + 15, by, "coin_ui").setDisplaySize(24, 24);
    this.goldText = text(this, gx + 32, by, save.gold.toLocaleString(), 15, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    if (this.goldText.width > gw - 40) this.goldText.setScale((gw - 40) / this.goldText.width);
    const goldHit = this.add.zone(gx + gw / 2, by, gw, 34).setInteractive({ useHandCursor: true });
    goldHit.on("pointerup", () => { sfx.click(); openShop("gold"); });
    this.header.add(goldHit);
    this.refreshHudBalances();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refreshHudBalances() });
    const hbw = 132;
    const heroes = button(this, W / 2 + 6, by, hbw, 44, "HEROES", () => this.go("Heroes", { chapter: this.chapter }), "purple", 16);
    // portrait sits inside the button's left end, label shifted right to balance it
    const pr = this.add.graphics(); pr.fillStyle(0x140a24, 1).fillCircle(-hbw / 2 + 22, -1, 15); pr.lineStyle(2, GOLD, 1).strokeCircle(-hbw / 2 + 22, -1, 15);
    const face = this.add.image(-hbw / 2 + 22, -1, circleTexture(this, "hero_aldric")).setDisplaySize(26, 26);
    heroes.add([pr, face]);
    (heroes.list[3] as Phaser.GameObjects.Text).x = 14;
    const daily = button(this, W - M - 12 - 50, by, 100, 44, "DAILY", () => this.openDaily(), "gold", 16);
    this.header.add([bp, gpl, coin, this.goldText, heroes, daily]);
    if (dailyAvailable()) { const dot = this.add.circle(42, -15, 7, 0xff3b3b).setStrokeStyle(2, 0xffffff); daily.add(dot); this.tweens.add({ targets: dot, scale: 1.3, duration: 500, yoyo: true, repeat: -1 }); }
    void drawSword;

    // scrolling
    const lowY = Math.max(...pts.map((p) => p.y));
    this.scrollMax = Math.max(WH - H, lowY - (H - Math.max(this.v.bottom, 10) - 150));
    this.scrollY = Phaser.Math.Clamp(cur.y - H * 0.55, 0, this.scrollMax);
    this.applyScroll();
    let downY = 0, startScroll = 0, moved = 0, vel = 0, lastY = 0, dragging = false;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { if (this.popup) return; dragging = true; downY = p.y; lastY = p.y; startScroll = this.scrollY; moved = 0; vel = 0; });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!dragging || !p.isDown) return;
      const dy = (p.y - downY) / this.v.z; moved = Math.max(moved, Math.abs(dy));
      vel = (p.y - lastY) / this.v.z; lastY = p.y;
      this.scrollY = Phaser.Math.Clamp(startScroll - dy, 0, this.scrollMax); this.applyScroll();
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (!dragging) return; dragging = false;
      if (moved < 8) { this.tap(p.worldX, p.worldY); return; }
      this.tweens.addCounter({ from: vel * 14, to: 0, duration: 500, ease: "Quad.out", onUpdate: (tw) => { this.scrollY = Phaser.Math.Clamp(this.scrollY - (tw.getValue() ?? 0) * 0.12, 0, this.scrollMax); this.applyScroll(); } });
    });
    this.cameras.main.fadeIn(400, 5, 3, 12);
    const wr = this.winReturn; this.winReturn = null;
    if (wr) this.time.delayedCall(420, () => this.celebrateWin(wr, LEVELS, pts));
    const auto = (this as any).autostart as number | undefined;
    if (auto) { const d = levelById(auto); if (d && d.id <= save.unlocked) this.time.delayedCall(350, () => this.openPopup(d)); }
  }

  update() { settleCam(this); }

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
    const r = boss ? 38 : 25;
    this.nodes.push({ x, y, id: def.id, r });
    const c = this.add.container(x, y);
    const sh = this.add.image(2, 6, "glow").setDisplaySize(r * 2.6, r * 1.2).setTint(0x000000).setAlpha(0.6);
    c.add(sh);
    if (boss) {
      const ring = this.add.image(0, 0, "glow").setDisplaySize(r * 3.4, r * 3.4).setTint(0xb26cff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6);
      const frame = this.add.image(0, 0, "iconbtn").setDisplaySize(r * 2.5, r * 2.5);
      const img = this.add.image(0, 0, def.boss?.icon ?? "boss_icon").setDisplaySize(r * 1.75, r * 1.75);
      if (!unlocked) { img.setTint(0x555060); frame.setTint(0x777777); }
      c.add([ring, frame, img]);
      this.tweens.add({ targets: ring, alpha: 0.15, duration: 1100, yoyo: true, repeat: -1 });
      // v0.8: BOSS ribbon sits under the portrait (below its stars) so the hero marker above never stacks on it
      const rib = this.add.graphics(); rib.fillStyle(0x2a0040, 0.92).fillRoundedRect(-28, r + 22, 56, 20, 10); rib.lineStyle(1.5, 0xd9a0ff, 1).strokeRoundedRect(-28, r + 22, 56, 20, 10);
      c.add([rib, text(this, 0, r + 32, "BOSS", 12, { fontStyle: "900", color: "#ffd0ff", stroke: "#2a0040", strokeThickness: 3 })]);
    } else {
      const done = (save.stars[def.id] ?? 0) > 0;
      const img = this.add.image(0, 0, unlocked ? "node" : "node_locked").setDisplaySize(r * 2.3, r * 2.3);
      if (def.difficulty === "super") img.setTint(unlocked ? 0xff7088 : 0x6b3545);
      else if (def.difficulty === "hard") img.setTint(unlocked ? 0xc78cff : 0x523b6b);
      else if (done) img.setTint(0xe0c8ff);
      c.add(img);
      if (unlocked) {
        const nt = goldText(text(this, 0, 0, String(def.id), def.id >= 100 ? 15 : 17, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
        c.add(nt);
      }
      if (def.difficulty && unlocked) {
        const bgCol = def.difficulty === "super" ? 0xa81232 : 0x5a1f96;
        const bd = this.add.graphics();
        bd.fillStyle(bgCol, 0.95).fillRoundedRect(-20, -r - 9, 40, 14, 7);
        bd.lineStyle(1.2, 0xffe08a, 0.95).strokeRoundedRect(-20, -r - 9, 40, 14, 7);
        c.add([bd, text(this, 0, -r - 2, def.difficulty === "super" ? "SUPER" : "HARD", 8, { fontStyle: "900", color: "#fff2d0", stroke: "#000", strokeThickness: 2 })]);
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
      const glow = this.add.image(x, y, "glow").setDisplaySize(r * 3.4, r * 3.4).setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
      this.children.moveBelow(glow as any, c as any);
      this.tweens.add({ targets: glow, alpha: 0.2, scale: glow.scale * 1.2, duration: 900, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: c, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }

  private makeChest(x: number, y: number, id: string, need: number) {
    const state = chestState(id);
    const c = this.add.container(x, y);
    const glow = this.add.image(0, 0, "glow").setDisplaySize(110, 110).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(state === "ready" ? 0.8 : 0);
    const img = this.add.image(0, 0, state === "open" ? "chest_open" : "chest").setDisplaySize(state === "open" ? 50 : 56, state === "open" ? 50 : 48);
    if (state === "locked") img.setTint(0x8a8090);
    // requirement label on a dark backing plate so it reads over the painted map
    const lbl = text(this, 0, 35, state === "open" ? "OPENED" : String(need), state === "open" ? 11 : 14, { fontStyle: "900", color: state === "ready" ? "#ffe08a" : "#f3eaff", stroke: "#000", strokeThickness: 3 });
    const si = this.add.image(0, 35, "ustar_p").setDisplaySize(16, 16).setVisible(state !== "open");
    const lw = lbl.width + (state === "open" ? 18 : 34);
    if (state !== "open") { si.x = -lw / 2 + 15; lbl.x = si.x + 10 + lbl.width / 2; }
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
    if (hit.id > save.unlocked) { sfx.invalid(); return; }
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
    const m = modal(this, W, H, 320, 330);
    m.c.y = this.scrollY; m.c.setDepth(120); this.popup = m.c;
    const py = m.py;
    m.c.add(goldText(text(this, W / 2, py + 44, "Star Chest!", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    const glow = this.add.image(W / 2, py + 120, "glow").setDisplaySize(220, 220).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD);
    const chest = this.add.image(W / 2, py + 120, "chest_open").setDisplaySize(110, 110);
    m.c.add([glow, chest]);
    this.tweens.add({ targets: glow, angle: 360, duration: 6000, repeat: -1 });
    chest.setScale(0); this.tweens.add({ targets: chest, scale: 110 / 241, duration: 450, ease: "Back.out" });
    const em = this.add.particles(W / 2, py + 110, "ustar", { speed: { min: 120, max: 300 }, lifespan: 1000, scale: { start: 0.45, end: 0.1 }, gravityY: 500, emitting: false });
    m.c.add(em); em.explode(24);
    res.boosters.forEach((b, i) => {
      const x = W / 2 + (i - 1) * 76, y = py + 214;
      const ic = this.add.image(x, y, BOOSTERS[b].icon).setDisplaySize(46, 46).setScale(0);
      m.c.add(ic);
      this.tweens.add({ targets: ic, scale: 46 / (ic.width || 160), delay: 400 + i * 200, duration: 300, ease: "Back.out", onStart: () => sfx.star(i) });
      m.c.add(text(this, x, y + 32, BOOSTERS[b].name, 11, { color: "#f7ead0" }));
    });
    m.c.add(text(this, W / 2, py + 262, "+" + res.gold + " gold", 15, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }));
    m.c.add(button(this, W / 2, py + 300, 150, 42, "GREAT!", () => m.close(() => { this.popup = null; this.scene.restart({ chapter: this.chapter }); }), "gold", 17));
  }

  private openDaily() {
    const { W, H } = this.v;
    const m = modal(this, W, H, 320, 300);
    m.c.y = this.scrollY; m.c.setDepth(120); this.popup = m.c;
    const py = m.py;
    m.c.add(goldText(text(this, W / 2, py + 44, "Daily Trial", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    const avail = dailyAvailable();
    m.c.add(text(this, W / 2, py + 110, avail ? "A new challenge board every day.\nWin it for 200 gold and a random booster!" : "You've conquered today's trial.\nCome back tomorrow for a new one!", 14, { color: "#f7ead0", align: "center", wordWrap: { width: 260 }, lineSpacing: 4 }));
    const d = levelById(DAILY_ID)!;
    m.c.add(text(this, W / 2, py + 170, d.goals.map((g) => g.type === "collect" ? "Collect " + g.count + " " + COLORS[g.color] : g.type === "ice" ? "Shatter all ice" : g.type === "stone" ? "Break every stone" : g.type === "chain" ? "Break the chains" : g.type === "corrupt" ? "Purge the corruption" : "").filter(Boolean).join("  ·  "), 12, { color: "#cbb7e8", wordWrap: { width: 280 }, align: "center" }));
    const close = () => m.close(() => (this.popup = null));
    if (avail) m.c.add(button(this, W / 2 + 64, py + 244, 130, 48, "PLAY", () => { this.popup = null; this.go("Level", { id: DAILY_ID }); }, "gold", 19));
    m.c.add(button(this, avail ? W / 2 - 70 : W / 2, py + 244, 110, 48, "CLOSE", close, "purple", 16));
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
    if (marker && fi >= 0 && ti >= 0 && ti !== fi && !wr.daily) {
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
    const extras = [wr.relic ? "Relic won: " + wr.relic + "!" : "", wr.hero ? wr.hero + " joins your party!" : ""].filter(Boolean);
    const tw = 330, th = (rankLine || note ? 108 : 80) + extras.length * 24;
    const top = this.v.top + 6 + 54 + 22 + 15 + 10; // just under the chapter/star pill
    // scene-level (not inside the header container, whose panels would draw over it), pinned below the header while scrolling
    const c = this.add.container(W / 2, this.scrollY + top + th / 2 - 30).setDepth(140).setAlpha(0);
    (c as any).pinY = top + th / 2;
    // v0.7.4: ornate carved-gold frame (same art as the level HUD) instead of a thin-line box
    const g = ornateFrame(this, -tw / 2, -th / 2, tw, th, "hud");
    c.add(g);
    const titleStr = wr.daily ? "Trial Complete!" : wr.boss ? "Boss Defeated!" : "Level " + wr.id + " Complete!";
    const title = goldText(text(this, wr.daily ? 0 : -34, -th / 2 + 20, titleStr, 17, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    if (title.width > (wr.daily ? tw - 30 : 190)) title.setScale((wr.daily ? tw - 30 : 190) / title.width);
    c.add(title);
    if (!wr.daily) for (let i = 0; i < 3; i++) {
      const sx = tw / 2 - 66 + i * 22, sy = -th / 2 + 20 - (i === 1 ? 2 : 0);
      c.add(this.add.image(sx, sy, "ustar_p").setDisplaySize(i === 1 ? 22 : 19, i === 1 ? 22 : 19).setTint(i < wr.stars ? 0xffffff : 0x2a2238));
    }
    this.ensureCoin();
    const ry = -th / 2 + 50;
    const scoreT = text(this, 0, ry, "Score " + wr.score.toLocaleString(), 13, { fontStyle: "900", color: "#f7ead0", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const coin = this.add.image(0, ry, "coin_ui").setDisplaySize(18, 18);
    const goldT = text(this, 0, ry, "+" + wr.gold, 14, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const xpT = text(this, 0, ry, wr.xp ? "+" + wr.xp + " XP" : wr.booster ? "+1 " + wr.booster : "", 13, { fontStyle: "900", color: "#b6e3ff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const gap = 12, total = scoreT.width + gap + 18 + 3 + goldT.width + (xpT.text ? gap + xpT.width : 0);
    let x = -total / 2;
    scoreT.x = x; x += scoreT.width + gap;
    coin.x = x + 9; x += 18 + 3;
    goldT.x = x; x += goldT.width + gap;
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
      const lt = text(this, 0, y, m, 13, { fontStyle: "900", color: i === 0 && wr.relic ? "#ffd0ff" : "#ffb98a", stroke: "#1a0b04", strokeThickness: 4 });
      if (lt.width > tw - 56) lt.setScale((tw - 56) / lt.width);
      c.add(lt);
    });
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
    const t1 = goldText(text(this, W / 2, py + 44, def.boss ? "Boss Battle" : "Level " + def.id, 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    const diffTag = def.difficulty === "super" ? " · SUPER HARD" : def.difficulty === "hard" ? " · HARD" : "";
    const t2 = text(this, W / 2, py + 76, def.name + diffTag, 14, { color: def.difficulty === "super" ? "#ff98a8" : def.difficulty === "hard" ? "#d9b0ff" : "#e7d3a3" });
    if (t2.width > pw - 44) t2.setScale((pw - 44) / t2.width);
    c.add([t1, t2]);
    const st = save.stars[def.id] ?? 0;
    for (let i = 0; i < 3; i++) { const s = this.add.image(W / 2 + (i - 1) * 40, py + 112 - (i === 1 ? 6 : 0), "ustar_p").setDisplaySize(i === 1 ? 40 : 32, i === 1 ? 40 : 32); if (i >= st) s.setTint(0x2a2238); c.add(s); }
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
    goals.forEach((s, i) => c.add(text(this, W / 2, py + 150 + i * 20, s, 14, { color: "#fff1d0" })));
    c.add(text(this, W / 2, py + 152 + goals.length * 20, def.moves + " moves", 12, { color: "#b9a2e0" }));
    // pre-level boosters
    c.add(text(this, W / 2, py + 228, "BOOSTERS", 12, { color: "#b9a2e0" }));
    const chosen = new Set<BoosterId>();
    PRE_BOOSTERS.forEach((b, i) => {
      const x = W / 2 + (i - 1) * 84, y = py + 272;
      const n = economy.boosters.count(b);
      const bc = this.add.container(x, y);
      const ring = this.add.image(0, 0, "iconbtn").setDisplaySize(56, 56);
      const sel = this.add.image(0, 0, "glow").setDisplaySize(90, 90).setTint(0x7dff9a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const ic = this.add.image(0, 0, BOOSTERS[b].icon).setDisplaySize(b === "extraMoves" ? 34 : 38, b === "extraMoves" ? 34 : 38);
      const cnt = text(this, 18, 18, String(n), 12, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
      const lbl = text(this, 0, 38, BOOSTERS[b].name, 10, { color: "#e7d3a3" });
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
    const play = button(this, W / 2, py + ph - 52, 190, 56, "PLAY", () => {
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
    const close = this.add.container(px + pw - 18, py + 18);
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

  /** v0.9: Rich chapter-specific ambient map animations (drifting mist/clouds + embers/snow/spores/sand/bubbles/lightning). */
  private addChapterAmbience(chId: number, W: number, WH: number, motes: number[]) {
    // 1) Soft procedural mist cloud texture (created once)
    if (!this.textures.exists("map_mist")) {
      const cv = this.textures.createCanvas("map_mist", 256, 96);
      if (cv) {
        const ctx = cv.getContext();
        const g = ctx.createRadialGradient(128, 48, 8, 128, 48, 118);
        g.addColorStop(0, "rgba(255,255,255,0.22)");
        g.addColorStop(0.55, "rgba(230,235,255,0.10)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 96);
        cv.refresh();
      }
    }
    const mistTint: Record<number, number> = {
      1: 0xffe4b8, 2: 0xdaf2ff, 3: 0xc9b0ff, 4: 0xffcfa0,
      5: 0xb8ffaa, 6: 0xffe3a6, 7: 0x9ef4ff, 8: 0xb8cbff,
    };
    const mistCount = Math.min(8, Math.max(4, Math.floor(WH / 520)));
    for (let i = 0; i < mistCount; i++) {
      const my = (WH / (mistCount + 1)) * (i + 1) + ((i % 2) * 80 - 40);
      const mist = this.add.image(W * ((i * 0.37) % 1), my, "map_mist")
        .setDisplaySize(W * 0.95, 110)
        .setTint(mistTint[chId] ?? 0xffffff)
        .setAlpha(chId === 8 ? 0.34 : 0.22)
        .setBlendMode(Phaser.BlendModes.SCREEN);
      const dir = i % 2 === 0 ? 1 : -1;
      this.tweens.add({
        targets: mist,
        x: mist.x + dir * 90,
        alpha: { from: mist.alpha * 0.65, to: mist.alpha * 1.25 },
        duration: 9000 + i * 1400,
        yoyo: true,
        repeat: -1,
        ease: "Sine.inOut",
      });
    }

    // 2) Chapter-specific ambient particles
    if (chId === 2) {
      // Frostfang Peaks: drifting snow
      this.add.particles(0, 0, "spark", {
        x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 5200,
        speedY: { min: 18, max: 42 }, speedX: { min: -14, max: 10 },
        scale: { start: 0.34, end: 0.08 }, alpha: { start: 0.9, end: 0 },
        tint: [0xffffff, 0xcff2ff, 0xa8e0ff], blendMode: "ADD", frequency: 55,
      });
    } else if (chId === 4) {
      // Clockwork Foundry: rising forge embers
      this.add.particles(0, 0, "spark", {
        x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 3600,
        speedY: { min: -38, max: -16 }, speedX: { min: -12, max: 12 },
        scale: { start: 0.36, end: 0 }, alpha: { start: 0.95, end: 0 },
        tint: [0xffa030, 0xffe08a, 0xff5a2a], blendMode: "ADD", frequency: 65,
      });
    } else if (chId === 6) {
      // Sunscorch Dunes: drifting golden sand motes
      this.add.particles(0, 0, "spark", {
        x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 4000,
        speedX: { min: 22, max: 48 }, speedY: { min: -8, max: 8 },
        scale: { start: 0.28, end: 0.04 }, alpha: { start: 0.78, end: 0 },
        tint: [0xffe08a, 0xffc75a, 0xfff1c0], blendMode: "ADD", frequency: 65,
      });
    } else if (chId === 7) {
      // Sunken Tides: rising sea bubbles & bioluminescent glints
      this.add.particles(0, 0, "spark", {
        x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 4800,
        speedY: { min: -32, max: -14 }, speedX: { min: -8, max: 8 },
        scale: { start: 0.32, end: 0.12 }, alpha: { start: 0.85, end: 0 },
        tint: [0x88f4ff, 0x7fffe0, 0xffffff], blendMode: "ADD", frequency: 70,
      });
    } else if (chId === 8) {
      // Stormspire Citadel: arcane sparks + subtle periodic sky lightning flash
      this.add.particles(0, 0, "spark", {
        x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 3000,
        speedY: { min: -24, max: 24 }, speedX: { min: -20, max: 20 },
        scale: { start: 0.36, end: 0 }, alpha: { start: 0.95, end: 0 },
        tint: [0xbfd8ff, 0x8fb0ff, 0xffffff], blendMode: "ADD", frequency: 60,
      });
      const flash = this.add.rectangle(W / 2, WH / 2, W * 1.1, WH, 0xd8ecff, 0).setBlendMode(Phaser.BlendModes.ADD);
      this.time.addEvent({
        delay: 4800,
        loop: true,
        callback: () => {
          if (!flash.active) return;
          this.tweens.add({ targets: flash, alpha: { from: 0.22, to: 0 }, duration: 240, ease: "Quad.out" });
        },
      });
    } else {
      // Ch1 (Emberwood fireflies), Ch3 (Webwood wisps), Ch5 (Mirefen marsh glow)
      this.add.particles(0, 0, "spark", {
        x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 4400,
        speedY: { min: -16, max: 8 }, speedX: { min: -12, max: 12 },
        scale: { start: 0.34, end: 0 }, alpha: { start: 0.92, end: 0 },
        tint: motes, blendMode: "ADD", frequency: 70,
      });
    }
  }
}
