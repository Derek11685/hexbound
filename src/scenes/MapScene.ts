import Phaser from "phaser";
import { setupView, text, goldText, View, shakeCam, setCamFree } from "../ui/view";
import { button, iconButton, drawBack, drawGear, drawSword, panel, modal, GOLD } from "../ui/widgets";
import { openSettings } from "../ui/settings";
import { save, totalStars, persist } from "../meta/save";
import { sfx } from "../audio/sfx";
import { economy, BoosterId } from "../meta/economy";
import { CHAPTERS, CHESTS, chestState, openChest, BOOSTERS, PRE_BOOSTERS, dailyAvailable, DAILY_ID, levelById } from "../meta/progression";
import { LevelDef, COLORS } from "../engine/types";

export class MapScene extends Phaser.Scene {
  private v!: View;
  private WH = 1600;
  private scrollY = 0;
  private header!: Phaser.GameObjects.Container;
  private popup: Phaser.GameObjects.Container | null = null;
  private nodes: { x: number; y: number; id: number; r: number }[] = [];
  private chestNodes: { x: number; y: number; id: string; c: Phaser.GameObjects.Container }[] = [];
  private chapter = 1;
  private goldText!: Phaser.GameObjects.Text;
  constructor() { super("Map"); }

  init(data: { chapter?: number; autostart?: number }) {
    const maxCh = save.unlocked >= CHAPTERS[1].levels[0].id ? 2 : 1;
    this.chapter = Math.min(maxCh, data?.chapter ?? save.chapter ?? 1) || 1;
    (this as any).autostart = data?.autostart;
  }

  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    const ch = CHAPTERS[this.chapter - 1];
    const LEVELS = ch.levels;
    save.chapter = this.chapter; persist();
    sfx.musicFor(ch.id, "map");
    this.WH = Math.max(H, 1750);
    const WH = this.WH;
    this.popup = null; this.nodes = []; this.chestNodes = [];
    const bg = this.add.image(W / 2, WH / 2, ch.map);
    bg.setScale(Math.max(W / bg.width, WH / bg.height));
    const vign = this.add.image(W / 2, WH / 2, "vignette").setDisplaySize(W * 1.2, WH * 1.05).setAlpha(0.7);
    void vign;

    // node positions along a winding road, bottom -> top
    const pts: Phaser.Math.Vector2[] = [];
    const n = LEVELS.length;
    for (let i = 0; i < n; i++) {
      const y = WH - 170 - i * ((WH - 380) / (n - 1));
      const x = i === n - 1 ? W / 2 : W / 2 + Math.sin(i * 0.9 + (this.chapter - 1) * 1.7) * 110;
      pts.push(new Phaser.Math.Vector2(x, y));
    }
    const curve = new Phaser.Curves.Spline(pts);
    const road = this.add.graphics();
    const samples = curve.getSpacedPoints(Math.floor(curve.getLength() / 6));
    samples.forEach((p) => road.fillStyle(0x140a04, 0.55).fillCircle(p.x + 1, p.y + 3, 9));
    samples.forEach((p) => road.fillStyle(this.chapter === 2 ? 0xbfd8e8 : 0xc9a467, 1).fillCircle(p.x, p.y, 7));
    samples.forEach((p, i) => { if (i % 3 === 0) road.fillStyle(0xfff2c4, 0.9).fillCircle(p.x, p.y, 2.2); });
    const unlockedUpTo = save.unlocked;
    // glowing trail over the completed part of the road
    const doneIdx = LEVELS.findIndex((l) => l.id === Math.min(unlockedUpTo, LEVELS[n - 1].id));
    if (doneIdx > 0) {
      const glow = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
      const sub = curve.getSpacedPoints(Math.floor(curve.getLength() / 6)).filter((_, i, arr) => i / arr.length <= doneIdx / (n - 1));
      sub.forEach((p) => glow.fillStyle(0xffd36b, 0.18).fillCircle(p.x, p.y, 8));
    }

    this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 4000, speed: { min: 4, max: 14 }, scale: { start: 0.3, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: this.chapter === 2 ? [0xffffff, 0xbfe8ff] : [0xfff1a8, 0xb6ff9a], blendMode: "ADD", frequency: 90 });

    const currentId = Math.min(unlockedUpTo, LEVELS[n - 1].id);
    pts.forEach((p, i) => this.makeNode(p.x, p.y, LEVELS[i], LEVELS[i].id <= unlockedUpTo, LEVELS[i].id === currentId));

    // star chests beside the road
    for (const cdef of CHESTS.filter((c) => c.chapter === this.chapter)) {
      const idx = LEVELS.findIndex((l) => l.id === cdef.at); if (idx < 0) continue;
      const p = pts[idx]; const side = p.x > W / 2 ? -1 : 1;
      this.makeChest(p.x + side * 78, p.y + 10, cdef.id, cdef.stars);
    }

    // Lumi marker above the current level
    const ci = LEVELS.findIndex((l) => l.id === currentId);
    const cur = pts[Math.max(0, ci)];
    if (ci >= 0) {
      const marker = this.add.container(cur.x, cur.y - (LEVELS[ci].boss ? 76 : 58));
      const ring = this.add.image(0, 0, "iconbtn").setDisplaySize(50, 50);
      const face = this.add.image(0, 0, "hero_lumi").setDisplaySize(34, 34);
      const pin = this.add.graphics(); pin.fillStyle(GOLD, 1).fillTriangle(-7, 20, 7, 20, 0, 31);
      marker.add([pin, ring, face]);
      this.tweens.add({ targets: marker, y: marker.y - 8, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }

    // header (pinned to the camera)
    this.header = this.add.container(0, 0).setDepth(50);
    const top = this.v.top + 4;
    const hp = panel(this, 52, top, W - 104, 64, "topbar");
    const title = goldText(text(this, W / 2, top + 24, ch.name, 19, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    const totalMax = CHAPTERS.reduce((a, c) => a + c.levels.length * 3, 0);
    const sub = text(this, W / 2, top + 46, "Chapter " + this.chapter + "   ★ " + totalStars() + "/" + totalMax, 11, { color: "#e7d3a3" });
    const back = iconButton(this, 28, top + 32, 17, drawBack, () => this.go("Title"));
    const snd = iconButton(this, W - 28, top + 32, 17, drawGear, () => { if (this.popup) return; const mm = openSettings(this, W, H, { yOff: this.scrollY, depth: 120, onClose: () => (this.popup = null) }); this.popup = mm.c; });
    this.header.add([hp, title, sub, back, snd]);
    // chapter arrows
    const maxCh = save.unlocked >= CHAPTERS[1].levels[0].id ? 2 : 1;
    if (this.chapter > 1) this.header.add(this.arrowBtn(76, top + 92, "◂ Ch " + (this.chapter - 1), () => this.go("Map", { chapter: this.chapter - 1 })));
    if (this.chapter < CHAPTERS.length) {
      const locked = this.chapter + 1 > maxCh;
      this.header.add(this.arrowBtn(W - 76, top + 92, locked ? "🔒 Ch " + (this.chapter + 1) : "Ch " + (this.chapter + 1) + " ▸", () => locked ? this.toast("Defeat the boss to reach " + CHAPTERS[this.chapter].name) : this.go("Map", { chapter: this.chapter + 1 })));
    }
    // bottom bar: gold, heroes, daily
    const by = H - this.v.bottom - 44;
    const bp = panel(this, 6, by - 30, W - 12, 68, "topbar");
    const coin = this.add.image(34, by + 4, "ustar_p").setDisplaySize(26, 26).setTint(0xffd36b);
    this.goldText = text(this, 52, by + 4, String(save.gold), 17, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const heroes = button(this, W / 2 + 18, by + 4, 120, 44, "HEROES", () => this.go("Heroes", { chapter: this.chapter }), "purple", 16);
    const heroIcon = this.add.image(W / 2 - 34, by + 2, "hero_aldric").setDisplaySize(30, 30);
    const daily = button(this, W - 66, by + 4, 104, 44, "DAILY", () => this.openDaily(), "gold", 16);
    this.header.add([bp, coin, this.goldText, heroes, daily]);
    void heroIcon; heroIcon.destroy();
    heroes.add(this.add.image(-44, -2, "hero_aldric").setDisplaySize(26, 26));
    if (dailyAvailable()) { const dot = this.add.circle(46, -16, 7, 0xff3b3b).setStrokeStyle(2, 0xffffff); daily.add(dot); this.tweens.add({ targets: dot, scale: 1.3, duration: 500, yoyo: true, repeat: -1 }); }
    void drawSword;

    // scrolling
    this.scrollY = Phaser.Math.Clamp(cur.y - H * 0.55, 0, WH - H);
    this.applyScroll();
    let downY = 0, startScroll = 0, moved = 0, vel = 0, lastY = 0, dragging = false;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => { if (this.popup) return; dragging = true; downY = p.y; lastY = p.y; startScroll = this.scrollY; moved = 0; vel = 0; });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!dragging || !p.isDown) return;
      const dy = (p.y - downY) / this.v.z; moved = Math.max(moved, Math.abs(dy));
      vel = (p.y - lastY) / this.v.z; lastY = p.y;
      this.scrollY = Phaser.Math.Clamp(startScroll - dy, 0, WH - H); this.applyScroll();
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (!dragging) return; dragging = false;
      if (moved < 8) { this.tap(p.worldX, p.worldY); return; }
      this.tweens.addCounter({ from: vel * 14, to: 0, duration: 500, ease: "Quad.out", onUpdate: (tw) => { this.scrollY = Phaser.Math.Clamp(this.scrollY - (tw.getValue() ?? 0) * 0.12, 0, WH - H); this.applyScroll(); } });
    });
    this.cameras.main.fadeIn(400, 5, 3, 12);
    const auto = (this as any).autostart as number | undefined;
    if (auto) { const d = levelById(auto); if (d && d.id <= save.unlocked) this.time.delayedCall(350, () => this.openPopup(d)); }
  }

  private arrowBtn(x: number, y: number, label: string, cb: () => void) {
    return button(this, x, y, 104, 34, label, cb, "purple", 13);
  }
  private go(scene: string, data?: object) {
    setCamFree(this, true);
    this.tweens.add({ targets: this.cameras.main, zoom: this.cameras.main.zoom * 1.05, duration: 300, ease: "Sine.easeIn" });
    this.cameras.main.fadeOut(300, 5, 3, 12);
    this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start(scene, data));
  }
  private applyScroll() {
    setupView(this, this.scrollY);
    if (this.header) this.header.y = this.scrollY;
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
      c.add(text(this, 0, -r - 18, "BOSS", 13, { fontStyle: "900", color: "#ffd0ff", stroke: "#2a0040", strokeThickness: 4 }));
    } else {
      const done = (save.stars[def.id] ?? 0) > 0;
      const img = this.add.image(0, 0, unlocked ? "node" : "node_locked").setDisplaySize(r * 2.3, r * 2.3);
      if (done) img.setTint(0xe0c8ff);
      c.add(img);
      if (unlocked) c.add(goldText(text(this, 0, 1, String(def.id), 17, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    }
    const st = save.stars[def.id] ?? 0;
    if (unlocked) for (let i = 0; i < 3; i++) {
      const s = this.add.image((i - 1) * 15, r + 8 + (i === 1 ? 3 : 0), "ustar_p").setDisplaySize(17, 17);
      if (i >= st) s.setTint(0x2a2238);
      c.add(s);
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
    const lbl = text(this, 0, 34, state === "open" ? "opened" : "★ " + need, 12, { fontStyle: "900", color: state === "ready" ? "#ffe08a" : "#d8cce8", stroke: "#000", strokeThickness: 3 });
    c.add([glow, img, lbl]);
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
    const t2 = text(this, W / 2, py + 76, def.name, 15, { color: "#e7d3a3" });
    c.add([t1, t2]);
    const st = save.stars[def.id] ?? 0;
    for (let i = 0; i < 3; i++) { const s = this.add.image(W / 2 + (i - 1) * 40, py + 112 - (i === 1 ? 6 : 0), "ustar_p").setDisplaySize(i === 1 ? 40 : 32, i === 1 ? 40 : 32); if (i >= st) s.setTint(0x2a2238); c.add(s); }
    const goals = def.goals.map((gd) => {
      switch (gd.type) {
        case "score": return "Reach " + gd.target.toLocaleString() + " points";
        case "collect": return "Collect " + gd.count + " " + COLORS[gd.color];
        case "ice": return "Shatter all the ice";
        case "stone": return "Break every stone";
        case "chain": return "Break all the chains";
        case "corrupt": return "Purge all corruption";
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
}
