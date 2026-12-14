import Phaser from "phaser";
import { setupView, text, goldText, View, wait } from "../ui/view";
import { button, drawPanel, iconButton, drawBack, drawSpeaker, GOLD } from "../ui/widgets";
import { save, totalStars } from "../meta/save";
import { sfx } from "../audio/sfx";
import chapter from "../data/chapter1.json";
import { LevelDef, COLORS } from "../engine/types";

const LEVELS = chapter.levels as LevelDef[];

export class MapScene extends Phaser.Scene {
  private v!: View;
  private WH = 1600;
  private scrollY = 0;
  private header!: Phaser.GameObjects.Container;
  private popup: Phaser.GameObjects.Container | null = null;
  private nodes: { x: number; y: number; id: number; r: number }[] = [];
  constructor() { super("Map"); }

  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    this.WH = Math.max(H, 1650);
    const WH = this.WH;
    this.popup = null; this.nodes = [];
    const bg = this.add.image(W / 2, WH / 2, "map_bg");
    bg.setScale(Math.max(W / bg.width, WH / bg.height));
    const vign = this.add.graphics();
    vign.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.0, 0.0, 0.35, 0.35).fillRect(0, WH * 0.5, W, WH * 0.5);

    // node positions along a winding road, bottom -> top
    const pts: Phaser.Math.Vector2[] = [];
    const n = LEVELS.length;
    for (let i = 0; i < n; i++) {
      const y = WH - 150 - i * ((WH - 330) / (n - 1));
      const x = i === n - 1 ? W / 2 : W / 2 + Math.sin(i * 0.9) * 112;
      pts.push(new Phaser.Math.Vector2(x, y));
    }
    const curve = new Phaser.Curves.Spline(pts);
    const road = this.add.graphics();
    const samples = curve.getSpacedPoints(Math.floor(curve.getLength() / 13));
    samples.forEach((p) => { road.fillStyle(0x1a0f06, 0.7).fillCircle(p.x, p.y + 1.5, 4.2); road.fillStyle(0xf2cf7a, 0.95).fillCircle(p.x, p.y, 3); });

    // fireflies drifting over the map
    this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: { min: 0, max: WH }, lifespan: 4000, speed: { min: 4, max: 14 }, scale: { start: 0.25, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xfff1a8, 0xb6ff9a], blendMode: "ADD", frequency: 90 });

    const current = Math.min(save.unlocked, n);
    pts.forEach((p, i) => this.makeNode(p.x, p.y, LEVELS[i], i + 1 <= save.unlocked, i + 1 === current));

    // little Lumi marker above the current level
    const cur = pts[current - 1];
    const marker = this.add.container(cur.x, cur.y - (current === n ? 72 : 52));
    const mg = this.add.graphics(); mg.fillStyle(GOLD, 1).fillCircle(0, 0, 21).fillTriangle(-8, 16, 8, 16, 0, 28);
    const face = this.add.image(0, 0, "hero_lumi").setDisplaySize(36, 36);
    marker.add([mg, face]);
    this.tweens.add({ targets: marker, y: marker.y - 8, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });

    // header (re-pinned to the camera each frame)
    this.header = this.add.container(0, 0).setDepth(50);
    const hg = this.add.graphics();
    drawPanel(hg, 58, this.v.top + 8, W - 116, 58, 14);
    const title = goldText(text(this, W / 2, this.v.top + 30, "Emberwood Vale", 20, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    const sub = text(this, W / 2, this.v.top + 52, "Chapter 1  ·  ★ " + totalStars() + " / " + n * 3, 12, { color: "#e7d3a3" });
    const back = iconButton(this, 30, this.v.top + 37, 18, drawBack, () => this.scene.start("Title"));
    const snd = iconButton(this, W - 30, this.v.top + 37, 18, (g) => drawSpeaker(g, sfx.sfxOn), () => { sfx.setSfx(!sfx.sfxOn); drawSpeaker((snd as any).icon, sfx.sfxOn); });
    this.header.add([hg, title, sub, back, snd]);

    // scrolling
    this.scrollY = Phaser.Math.Clamp(cur.y - H * 0.6, 0, WH - H);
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
    this.cameras.main.fadeIn(400, 10, 6, 20);
    this.input.once("pointerdown", () => sfx.unlock());
  }

  private applyScroll() {
    setupView(this, this.scrollY);
    if (this.header) this.header.y = this.scrollY;
  }

  private makeNode(x: number, y: number, def: LevelDef, unlocked: boolean, isCurrent: boolean) {
    const boss = !!def.boss;
    const r = boss ? 34 : 22;
    this.nodes.push({ x, y, id: def.id, r });
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.5).fillCircle(2, 4, r + 4);
    g.fillStyle(0x3a2208, 1).fillCircle(0, 0, r + 4);
    g.lineStyle(3, unlocked ? 0xffd77a : 0x7a6a50, 1).strokeCircle(0, 0, r + 3);
    if (boss) {
      const img = this.add.image(0, 0, "boss_icon").setDisplaySize(r * 2, r * 2);
      if (!unlocked) img.setTint(0x555060);
      c.add([g, img]);
      const ring = this.add.graphics(); ring.lineStyle(3, 0xb26cff, 0.9).strokeCircle(0, 0, r + 8); c.add(ring);
      this.tweens.add({ targets: ring, alpha: 0.2, duration: 1100, yoyo: true, repeat: -1 });
    } else {
      const done = (save.stars[def.id] ?? 0) > 0;
      const top = unlocked ? (done ? 0x9a5cff : 0xffd35a) : 0x4a4458;
      const bot = unlocked ? (done ? 0x3a1580 : 0xb5730f) : 0x24202e;
      g.fillGradientStyle(top, top, bot, bot, 1).fillCircle(0, 0, r);
      g.fillStyle(0xffffff, 0.25).fillEllipse(-r * 0.25, -r * 0.4, r * 1.0, r * 0.5);
      c.add(g);
      if (unlocked) c.add(text(this, 0, 1, String(def.id), 18, { fontStyle: "900", color: done ? "#fff3d6" : "#3a1f00", stroke: done ? "#2a0b55" : "#fff1b8", strokeThickness: 2 }));
      else c.add(this.add.image(0, 0, "lock").setDisplaySize(24, 24));
    }
    const st = save.stars[def.id] ?? 0;
    if (unlocked) for (let i = 0; i < 3; i++) {
      const s = this.add.image((i - 1) * 15, r + 9 + (i === 1 ? 3 : 0), i < st ? "ustar" : "ustar_off").setDisplaySize(16, 16);
      c.add(s);
    }
    if (boss) c.add(text(this, 0, -r - 16, "BOSS", 13, { fontStyle: "900", color: "#ffd0ff", stroke: "#2a0040", strokeThickness: 4 }));
    if (isCurrent) {
      const glow = this.add.image(x, y, "spark").setScale(r / 5).setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.6);
      this.children.moveBelow(glow as any, c as any);
      this.tweens.add({ targets: glow, alpha: 0.15, scale: r / 4, duration: 900, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: c, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }
  }

  private tap(x: number, y: number) {
    const hit = this.nodes.find((nd) => Phaser.Math.Distance.Between(x, y, nd.x, nd.y) < nd.r + 12);
    if (!hit) return;
    if (hit.id > save.unlocked) { sfx.invalid(); return; }
    sfx.select();
    this.openPopup(LEVELS[hit.id - 1]);
  }

  private async openPopup(def: LevelDef) {
    const { W, H } = this.v;
    const c = this.add.container(0, this.scrollY).setDepth(100);
    this.popup = c;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setInteractive();
    const pw = 320, ph = 300, px = (W - pw) / 2, py = (H - ph) / 2;
    const g = this.add.graphics(); drawPanel(g, px, py, pw, ph, 18);
    const t1 = goldText(text(this, W / 2, py + 34, def.boss ? "Boss Battle" : "Level " + def.id, 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    const t2 = text(this, W / 2, py + 66, def.name, 16, { color: "#e7d3a3" });
    c.add([dim, g, t1, t2]);
    const st = save.stars[def.id] ?? 0;
    for (let i = 0; i < 3; i++) c.add(this.add.image(W / 2 + (i - 1) * 40, py + 104 - (i === 1 ? 6 : 0), i < st ? "ustar" : "ustar_off").setDisplaySize(i === 1 ? 40 : 32, i === 1 ? 40 : 32));
    c.add(text(this, W / 2, py + 140, "GOALS", 12, { color: "#b9a2e0" }));
    const goals = def.goals.map((gd) => {
      switch (gd.type) {
        case "score": return "Reach " + gd.target.toLocaleString() + " points";
        case "collect": return "Collect " + gd.count + " " + COLORS[gd.color];
        case "ice": return "Shatter all the ice";
        case "stone": return "Break every stone";
        case "chain": return "Break all the chains";
        case "boss": return "Defeat " + (def.boss?.name ?? "the boss");
      }
    });
    goals.forEach((s, i) => c.add(text(this, W / 2, py + 162 + i * 20, s, 14, { color: "#fff1d0" })));
    c.add(text(this, W / 2, py + ph - 92, def.moves + " moves", 12, { color: "#b9a2e0" }));
    const play = button(this, W / 2, py + ph - 48, 180, 54, "PLAY", () => {
      sfx.unlock(); sfx.whoosh();
      this.cameras.main.fadeOut(300, 10, 6, 20);
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("Level", { id: def.id }));
    }, "gold", 24);
    const close = this.add.container(px + pw - 14, py + 14);
    const cg = this.add.graphics(); cg.fillStyle(0x5e1020, 1).fillCircle(0, 0, 15); cg.lineStyle(2.5, GOLD, 1).strokeCircle(0, 0, 15); cg.lineStyle(3, 0xffffff, 1).lineBetween(-5, -5, 5, 5).lineBetween(5, -5, -5, 5);
    close.add(cg); close.setSize(34, 34).setInteractive({ useHandCursor: true });
    const shut = () => { sfx.click(); this.popup = null; this.tweens.add({ targets: c, alpha: 0, duration: 160, onComplete: () => c.destroy() }); };
    close.on("pointerup", shut);
    dim.on("pointerup", shut);
    c.add([play, close]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 180 });
    await wait(this, 10);
  }
}
