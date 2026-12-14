import Phaser from "phaser";
import { setupView, text, goldText, View, tween, wait, buzz } from "../ui/view";
import { drawPanel, button, iconButton, drawBars, GOLD } from "../ui/widgets";
import { GEM_PAL } from "../ui/textures";
import { sfx } from "../audio/sfx";
import { save, persist, recordWin } from "../meta/save";
import { hooks } from "../meta/economy";
import chapter from "../data/chapter1.json";
import { Game, HEROES, CHARGE_MAX } from "../engine/game";
import { StepResult, GravityResult, Blast } from "../engine/board";
import { makeRng } from "../engine/rng";
import { Gem, LevelDef, Pos, Special, key, COLORS } from "../engine/types";
import { hexPixel, axisAngle, hexDist, RING } from "../engine/hex";

const LEVELS = chapter.levels as LevelDef[];
const SQ3 = Math.sqrt(3);
const HERO_KEYS = ["hero_aldric", "hero_lumi", "hero_borin"];

const TUTORIALS: Record<string, { title: string; body: string }> = {
  swap: { title: "Welcome, Hero!", body: "Swipe a gem toward any of its six neighbours to swap them.\n\nLine up 3 or more of a kind along any of the three hex directions to match." },
  line: { title: "Line Blaster", body: "Match 4 in a row to forge a Line Blaster.\n\nWhen it's matched or blasted it clears its entire line, along the direction its arrows point." },
  heroes: { title: "Your Party", body: "Matches charge your heroes:\nSapphire → Sir Aldric\nAmethyst → Lumi Foxheart\nEmerald → Borin Stonebow\nRuby, Gold and Pearl charge everyone.\n\nWhen a hero glows, tap them to cast!" },
  ice: { title: "Frozen Tiles", body: "Ice coats some tiles. Match or blast gems on top of it to crack it.\n\nThick ice takes two hits." },
  bomb: { title: "Bombs", body: "Match in two directions at once (an L, T or Y shape), or make a diamond cluster of 4, to create a Bomb.\n\nIt blasts everything around it." },
  prism: { title: "Prism", body: "Match 5 in a row to create a Prism.\n\nSwap it with any gem to destroy every gem of that colour. Swap two specials together for a combo!" },
  stone: { title: "Stone Blocks", body: "Stone doesn't move. Make matches right next to it, or blast it, to break it.\n\nRune stones need two hits." },
  chain: { title: "Chains", body: "Chained gems can't be swapped and won't fall.\n\nInclude them in a match, or blast them, to break the chains." },
  boss: { title: "The Shadow Dragon", body: "Every match damages the dragon.\n\nEvery few turns it breathes shadowfire and turns gems to stone. Sir Aldric's Glacier Cleave freezes its next attacks." },
};

interface GemView { box: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; ov?: Phaser.GameObjects.Image; gem: Gem; }
interface HeroCard { box: Phaser.GameObjects.Container; fill: Phaser.GameObjects.Rectangle; glow: Phaser.GameObjects.Graphics; tap: Phaser.GameObjects.Text; ready: boolean; w: number; h: number; barW: number; baseY: number; }

export class LevelScene extends Phaser.Scene {
  private def!: LevelDef;
  private g!: Game;
  private v!: View;
  private S = 28; private ox = 0; private oy = 0;
  private views = new Map<number, GemView>();
  private iceV = new Map<number, Phaser.GameObjects.Image>();
  private stoneV = new Map<number, Phaser.GameObjects.Image>();
  private chainV = new Map<number, Phaser.GameObjects.Image>();
  private lSlots!: Phaser.GameObjects.Layer; private lIce!: Phaser.GameObjects.Layer; private lGems!: Phaser.GameObjects.Layer; private lOver!: Phaser.GameObjects.Layer; private lFx!: Phaser.GameObjects.Layer; private lUi!: Phaser.GameObjects.Layer;
  private busy = true;
  private ended = false;
  private selected: Pos | null = null;
  private selRing!: Phaser.GameObjects.Image;
  private downCell: Pos | null = null; private downX = 0; private downY = 0; private swiped = false;
  private idleTimer?: Phaser.Time.TimerEvent;
  private hintTweens: Phaser.Tweens.Tween[] = [];
  private hud: any = {};
  private heroes: HeroCard[] = [];
  private emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private boss?: { img: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Rectangle; barW: number; hpText: Phaser.GameObjects.Text; timer: Phaser.GameObjects.Text; baseY: number };
  private shownScore = 0;

  constructor() { super("Level"); }
  init(data: { id: number }) {
    this.def = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, (data.id ?? 1) - 1))];
    this.views = new Map(); this.iceV = new Map(); this.stoneV = new Map(); this.chainV = new Map();
    this.heroes = []; this.emitters = []; this.hud = {}; this.boss = undefined; this.busy = true; this.ended = false; this.selected = null; this.shownScore = 0; this.hintTweens = [];
  }

  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    this.g = new Game(this.def, makeRng((Date.now() ^ (this.def.id * 7919)) >>> 0));
    hooks.levelStart(this.def.id);

    const bg = this.add.image(W / 2, H / 2, "level_bg");
    bg.setScale(Math.max(W / bg.width, H / bg.height));
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0614, 0.25);
    this.lSlots = this.add.layer(); this.lIce = this.add.layer(); this.lGems = this.add.layer(); this.lOver = this.add.layer(); this.lFx = this.add.layer(); this.lUi = this.add.layer();

    // ----- layout -----
    const top = this.v.top + 6;
    const heroH = 132;
    const bottomY = H - this.v.bottom - 6;
    const heroTop = bottomY - heroH;
    let boardTop = top + 104;
    if (this.g.isBoss) boardTop = top + 196;
    const availH = heroTop - boardTop - 12;
    const b = this.g.board;
    const S = Math.min(30, (W - 26) / (1.5 * (b.cols - 1) + 2), availH / (SQ3 * (b.rows + 0.5)));
    this.S = S;
    const bw = S * (1.5 * (b.cols - 1) + 2), bh = S * SQ3 * (b.rows + 0.5);
    this.ox = (W - bw) / 2 + S; this.oy = boardTop + (availH - bh) / 2 + (SQ3 / 2) * S + 6;

    if (this.g.isBoss) this.buildBoss(top);
    this.buildFrame(bw, bh);
    this.buildBoard();
    this.buildHud(top);
    this.buildHeroes(heroTop, heroH);
    this.buildEmitters();

    this.selRing = this.add.image(0, 0, "ring").setDisplaySize(S * 1.9, S * 1.9).setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.lFx.add(this.selRing);
    this.tweens.add({ targets: this.selRing, alpha: 0.4, duration: 450, yoyo: true, repeat: -1 });

    this.input.on("pointerdown", this.onDown, this);
    this.input.on("pointermove", this.onMove, this);
    this.input.on("pointerup", this.onUp, this);

    // ambient shimmer: random gems twinkle
    this.time.addEvent({ delay: 220, loop: true, callback: () => this.twinkle() });

    this.cameras.main.fadeIn(350, 10, 6, 20);
    this.intro();
  }

  // ================= building =================
  private pos(c: number, r: number) { const p = hexPixel(c, r, this.S); return { x: this.ox + p.x, y: this.oy + p.y }; }

  private buildFrame(bw: number, bh: number) {
    const { W } = this.v;
    const g = this.add.graphics();
    const x = (W - bw) / 2 - 10, y = this.oy - (SQ3 / 2) * this.S - 10, w = bw + 20, h = bh + 20;
    g.fillStyle(0x000000, 0.5).fillRoundedRect(x + 3, y + 6, w, h, 22);
    g.fillGradientStyle(0x1d1436, 0x1d1436, 0x0c0818, 0x0c0818, 0.88).fillRoundedRect(x, y, w, h, 22);
    g.lineStyle(4, 0x3b2b18, 1).strokeRoundedRect(x - 2, y - 2, w + 4, h + 4, 24);
    g.lineStyle(2.5, GOLD, 1).strokeRoundedRect(x, y, w, h, 22);
    g.lineStyle(1.5, 0x4fb4ff, 0.55).strokeRoundedRect(x + 6, y + 6, w - 12, h - 12, 17);
    // runic studs
    for (let i = 0; i < 9; i++) {
      const sx = x + 22 + (i * (w - 44)) / 8;
      for (const sy of [y + 6, y + h - 6]) { g.fillStyle(0x7cc4ff, 0.75).fillRect(sx - 3, sy - 1, 6, 2); }
    }
    for (const [cx, cy] of [[x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2]]) {
      g.fillStyle(GOLD, 1).fillPoints([{ x: cx, y: cy - 8 }, { x: cx + 8, y: cy }, { x: cx, y: cy + 8 }, { x: cx - 8, y: cy }], true);
      g.fillStyle(0x4fb4ff, 1).fillCircle(cx, cy, 3);
    }
    this.lSlots.add(g);
    // mask so spawning gems above the board are hidden
    const m = this.make.graphics({}, false);
    m.fillStyle(0xffffff).fillRect(0, y + 4, W, h + 400);
    this.lGems.setMask(m.createGeometryMask());
  }

  private buildBoard() {
    const b = this.g.board, S = this.S;
    for (const cell of b.all()) {
      const p = this.pos(cell.c, cell.r);
      this.lSlots.add(this.add.image(p.x, p.y, "slot").setDisplaySize(S * 2 * 0.97, S * SQ3 * 0.97));
      const k = key(cell.c, cell.r);
      if (cell.ice) this.iceV.set(k, this.lIce.add(this.add.image(p.x, p.y, "ice" + cell.ice).setDisplaySize(S * 2 * 0.97, S * SQ3 * 0.97)) as any);
      if (cell.stone) this.stoneV.set(k, this.lOver.add(this.add.image(p.x, p.y, "stone" + Math.min(2, cell.stone)).setDisplaySize(S * 2 * 0.98, S * SQ3 * 0.98)) as any);
      if (cell.chain) this.chainV.set(k, this.lOver.add(this.add.image(p.x, p.y, "chain").setDisplaySize(S * 1.7, S * 1.7)) as any);
      if (cell.gem) this.makeGemView(cell.gem, p.x, p.y);
    }
  }

  private makeGemView(gem: Gem, x: number, y: number): GemView {
    const box = this.add.container(x, y);
    const img = this.add.image(0, 0, "gem0");
    box.add(img);
    const v: GemView = { box, img, gem };
    this.styleGem(v);
    this.lGems.add(box);
    this.views.set(gem.id, v);
    return v;
  }
  private styleGem(v: GemView) {
    const S = this.S, gem = v.gem;
    v.img.setTexture(gem.special === Special.Prism ? "gem_prism" : "gem" + gem.color).setDisplaySize(S * 1.62, S * 1.62);
    if (v.ov) { this.tweens.killTweensOf(v.ov); v.ov.destroy(); v.ov = undefined; }
    if (gem.special === Special.Line) {
      v.ov = this.add.image(0, 0, "ov_line").setDisplaySize(S * 1.9, S * 1.9).setRotation(axisAngle(gem.axis)).setBlendMode(Phaser.BlendModes.ADD).setTint(GEM_PAL[gem.color].hex);
      this.tweens.add({ targets: v.ov, alpha: 0.45, duration: 500, yoyo: true, repeat: -1 });
    } else if (gem.special === Special.Bomb) {
      v.ov = this.add.image(0, 0, "ov_bomb").setDisplaySize(S * 2, S * 2).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: v.ov, angle: 360, duration: 3000, repeat: -1 });
      this.tweens.add({ targets: v.img, scale: v.img.scale * 1.08, duration: 420, yoyo: true, repeat: -1 });
    } else if (gem.special === Special.Prism) {
      v.ov = this.add.image(0, 0, "spark").setDisplaySize(S * 2.4, S * 2.4).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
      this.tweens.add({ targets: v.img, angle: 360, duration: 4000, repeat: -1 });
      this.tweens.add({ targets: v.ov, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
    }
    if (v.ov) v.box.addAt(v.ov, gem.special === Special.Prism ? 0 : 1);
  }

  private buildEmitters() {
    for (let i = 0; i < 6; i++) {
      const e = this.add.particles(0, 0, "spark", { speed: { min: 50, max: 210 }, lifespan: { min: 300, max: 650 }, scale: { start: 0.55, end: 0 }, alpha: { start: 1, end: 0 }, tint: [GEM_PAL[i].hex, 0xffffff], blendMode: "ADD", emitting: false, gravityY: 160 });
      this.lFx.add(e); this.emitters.push(e);
    }
    const shards = this.add.particles(0, 0, "shard", { speed: { min: 80, max: 220 }, lifespan: 600, rotate: { min: 0, max: 360 }, scale: { start: 0.5, end: 0.1 }, alpha: { start: 1, end: 0 }, gravityY: 500, emitting: false });
    const dust = this.add.particles(0, 0, "spark", { speed: { min: 20, max: 90 }, lifespan: 700, scale: { start: 0.9, end: 0 }, alpha: { start: 0.6, end: 0 }, tint: 0x9a8f86, emitting: false });
    const stars = this.add.particles(0, 0, "star4", { speed: { min: 60, max: 260 }, lifespan: 800, scale: { start: 0.45, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xffffff, 0xffe08a, 0xc77dff], blendMode: "ADD", emitting: false });
    const leaves = this.add.particles(0, 0, "leaf", { speed: { min: 60, max: 180 }, lifespan: 900, rotate: { min: 0, max: 360 }, scale: { start: 0.5, end: 0.1 }, alpha: { start: 1, end: 0 }, tint: [0x6ee06a, 0xb7ff8a], gravityY: 120, emitting: false });
    for (const e of [shards, dust, stars, leaves]) { this.lFx.add(e); this.emitters.push(e); }
  }
  private get shards() { return this.emitters[6]; }
  private get dust() { return this.emitters[7]; }
  private get starsFx() { return this.emitters[8]; }
  private get leaves() { return this.emitters[9]; }

  private buildHud(top: number) {
    const { W } = this.v;
    const g = this.add.graphics();
    drawPanel(g, 8, top, W - 16, 92, 16);
    this.lUi.add(g);
    const menu = iconButton(this, 32, top + 26, 16, drawBars, () => this.openMenu());
    this.lUi.add(menu);
    const title = text(this, 54, top + 26, this.def.boss ? "Boss" : "Level " + this.def.id, 17, { fontStyle: "900", color: "#ffe7a6", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5);
    const name = text(this, 54 + title.width + 8, top + 27, "· " + this.def.name, 12, { color: "#cbb7e8" }).setOrigin(0, 0.5);
    this.lUi.add([title, name]);
    // moves box
    const mg = this.add.graphics();
    const mx = W - 92, my = top + 8;
    mg.fillGradientStyle(0x3a2a14, 0x3a2a14, 0x1a1208, 0x1a1208, 1).fillRoundedRect(mx, my, 76, 76, 12);
    mg.lineStyle(2.5, GOLD, 1).strokeRoundedRect(mx, my, 76, 76, 12);
    mg.lineStyle(1, 0xffe08a, 0.4).strokeRoundedRect(mx + 4, my + 4, 68, 68, 9);
    this.lUi.add(mg);
    this.lUi.add(text(this, mx + 38, my + 16, "MOVES", 11, { color: "#e7d3a3" }));
    this.hud.moves = goldText(text(this, mx + 38, my + 46, String(this.g.movesLeft), 32, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    this.lUi.add(this.hud.moves);
    // goals
    this.hud.goals = [];
    const goals = this.g.goalProgress().filter((gp) => gp.icon !== "boss");
    let gx = 22;
    for (const gp of goals) {
      const c = this.add.container(gx, top + 64);
      let icon: Phaser.GameObjects.GameObject;
      if (gp.icon === "score") icon = this.add.image(10, 0, "ustar").setDisplaySize(24, 24);
      else if (gp.icon.startsWith("gem")) icon = this.add.image(10, 0, gp.icon).setDisplaySize(28, 28);
      else if (gp.icon === "chain") icon = this.add.image(10, 0, "chain").setDisplaySize(28, 28);
      else icon = this.add.image(10, 0, gp.icon + "1").setDisplaySize(30, 26);
      const t = text(this, 26, 1, "", 17, { fontStyle: "900", color: "#fff4dc", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5);
      const check = text(this, 26, 1, "✓", 20, { fontStyle: "900", color: "#7dff9a", stroke: "#0a3010", strokeThickness: 3 }).setOrigin(0, 0.5).setVisible(false);
      c.add([icon, t, check]);
      this.lUi.add(c);
      this.hud.goals.push({ c, t, check, gp, icon });
      gx += gp.icon === "score" ? 92 : 74;
    }
    // score bar with stars
    const sbx = 22, sby = top + 98, sbw = W - 44;
    if (!this.g.isBoss) {
      const sb = this.add.graphics();
      sb.fillStyle(0x000000, 0.6).fillRoundedRect(sbx, sby - 5, sbw, 10, 5);
      sb.lineStyle(1.5, GOLD, 0.8).strokeRoundedRect(sbx, sby - 5, sbw, 10, 5);
      this.lUi.add(sb);
      this.hud.sbar = this.add.rectangle(sbx + 2, sby, 0, 6, 0xffcc33).setOrigin(0, 0.5);
      this.lUi.add(this.hud.sbar);
      this.hud.sbw = sbw - 4; this.hud.sbx = sbx;
      this.hud.stars = this.def.stars.map((s, i) => {
        const x = sbx + 2 + (this.hud.sbw * s) / this.def.stars[2];
        const st = this.add.image(Math.min(x, sbx + sbw - 4), sby, "ustar_off").setDisplaySize(18, 18);
        this.lUi.add(st);
        return { st, on: false, i };
      });
    }
    this.hud.score = text(this, W - 104, top + 64, "0", 15, { fontStyle: "900", color: "#ffe7a6", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(1, 0.5);
    this.lUi.add(this.hud.score);
    this.refreshHud(true);
  }

  private buildBoss(top: number) {
    const { W } = this.v;
    const img = this.add.image(W / 2, top + 140, "boss_dragon");
    img.setScale(W / img.width * 1.02);
    this.lSlots.add(img);
    this.tweens.add({ targets: img, y: img.y - 4, scale: img.scale * 1.015, duration: 2200, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const by = top + 178, bw = W - 80;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.7).fillRoundedRect(40, by - 9, bw, 18, 9);
    g.lineStyle(2.5, GOLD, 1).strokeRoundedRect(40, by - 9, bw, 18, 9);
    for (const x of [40, 40 + bw]) { g.fillStyle(0x2a1240, 1).fillCircle(x, by, 13); g.lineStyle(2.5, GOLD, 1).strokeCircle(x, by, 13); g.fillStyle(0xc77dff, 1).fillCircle(x, by, 5); }
    this.lUi.add(g);
    const bar = this.add.rectangle(42, by, bw - 4, 12, 0xd02a3a).setOrigin(0, 0.5);
    this.lUi.add(bar);
    const hpText = text(this, W / 2, by, "", 12, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
    this.lUi.add(hpText);
    const timer = text(this, W / 2, by - 22, "", 12, { color: "#e8c8ff", stroke: "#1a0030", strokeThickness: 3 });
    this.lUi.add(timer);
    this.boss = { img, bar, barW: bw - 4, hpText, timer, baseY: img.y };
    this.refreshBoss();
  }

  private buildHeroes(y: number, h: number) {
    const { W } = this.v;
    const w = (W - 16 - 16) / 3;
    HEROES.forEach((hero, i) => {
      const x = 8 + i * (w + 8);
      const box = this.add.container(x, y);
      const glow = this.add.graphics();
      glow.fillStyle(hero.tint, 0.55).fillRoundedRect(-5, -5, w + 10, h + 10, 16);
      glow.setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
      const g = this.add.graphics();
      drawPanel(g, 0, 0, w, h, 12);
      const por = this.add.image(w / 2, 46, HERO_KEYS[i]).setDisplaySize(74, 74);
      const pf = this.add.graphics(); pf.lineStyle(2.5, GOLD, 1).strokeRoundedRect(w / 2 - 38, 9, 76, 76, 8);
      const nm = text(this, w / 2, 96, hero.name, 11.5, { fontStyle: "900", color: "#ffe7a6", stroke: "#1a0b04", strokeThickness: 3 });
      const barW = w - 26;
      const bg = this.add.graphics(); bg.fillStyle(0x000000, 0.7).fillRoundedRect(13, 109, barW, 11, 5); bg.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(13, 109, barW, 11, 5);
      const fill = this.add.rectangle(15, 114.5, 0, 7, hero.tint).setOrigin(0, 0.5);
      const tap = text(this, w / 2, 46, "TAP!", 20, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 5 }).setVisible(false);
      box.add([glow, g, por, pf, nm, bg, fill, tap]);
      box.setSize(w, h);
      box.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains);
      box.on("pointerup", () => this.castHero(i));
      this.lUi.add(box);
      this.heroes.push({ box, fill, glow, tap, ready: false, w, h, barW, baseY: y });
    });
    this.refreshHeroes();
  }

  // ================= HUD refresh =================
  private refreshHud(instant = false) {
    this.hud.moves.setText(String(this.g.movesLeft));
    if (this.g.movesLeft <= 5 && this.g.movesLeft > 0) this.hud.moves.setColor("#ff8a7a"); 
    const prog = this.g.goalProgress();
    let gi = 0;
    for (const gp of prog) {
      if (gp.icon === "boss") continue;
      const hg = this.hud.goals[gi++];
      if (!hg) continue;
      hg.t.setText(gp.icon === "score" ? gp.left.toLocaleString() : String(gp.left));
      hg.t.setVisible(!gp.done); hg.check.setVisible(gp.done);
      if (gp.done && !hg.doneShown) { hg.doneShown = true; this.tweens.add({ targets: hg.c, scale: 1.3, duration: 160, yoyo: true }); }
    }
    // score count-up
    const target = this.g.score;
    if (instant) this.shownScore = target;
    this.tweens.addCounter({ from: this.shownScore, to: target, duration: instant ? 0 : 400, onUpdate: (tw) => { const v = Math.round(tw.getValue() ?? 0); this.hud.score.setText(v.toLocaleString()); this.updateStarBar(v); } });
    this.shownScore = target;
    this.refreshBoss();
  }
  private updateStarBar(score: number) {
    if (!this.hud.sbar) return;
    this.hud.sbar.width = Math.min(1, score / this.def.stars[2]) * this.hud.sbw;
    for (const s of this.hud.stars) if (!s.on && score >= this.def.stars[s.i]) {
      s.on = true; s.st.setTexture("ustar");
      this.tweens.add({ targets: s.st, scale: s.st.scale * 1.6, duration: 180, yoyo: true });
      this.starsFx.explode(8, s.st.x, s.st.y);
    }
  }
  private refreshBoss() {
    if (!this.boss) return;
    const g = this.g;
    this.tweens.add({ targets: this.boss.bar, width: Math.max(0, (g.bossHp / g.bossMax) * this.boss.barW), duration: 350, ease: "Quad.out" });
    this.boss.hpText.setText(g.bossHp + " / " + g.bossMax);
    this.boss.timer.setText(g.bossHp <= 0 ? "" : g.frozenTurns > 0 ? "❄ Frozen for " + g.frozenTurns + " turn" + (g.frozenTurns > 1 ? "s" : "") : "Shadowfire in " + g.bossTimer + (g.bossTimer === 1 ? " turn!" : " turns"));
    this.boss.timer.setColor(g.bossTimer === 1 && g.frozenTurns === 0 ? "#ff8a8a" : "#e8c8ff");
  }
  private refreshHeroes() {
    this.heroes.forEach((hc, i) => {
      const v = this.g.charge[i] / CHARGE_MAX;
      this.tweens.add({ targets: hc.fill, width: v * (hc.barW - 4), duration: 300, ease: "Quad.out" });
      const ready = this.g.heroReady(i);
      if (ready && !hc.ready) {
        hc.ready = true; sfx.ready(); buzz(20);
        hc.tap.setVisible(true);
        this.tweens.add({ targets: hc.glow, alpha: 1, duration: 500, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: hc.tap, scale: 1.2, duration: 420, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: hc.box, y: hc.box.y - 4, duration: 420, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      } else if (!ready && hc.ready) {
        hc.ready = false; this.tweens.killTweensOf([hc.glow, hc.tap, hc.box]);
        hc.glow.setAlpha(0); hc.tap.setVisible(false).setScale(1); hc.box.y = hc.baseY;
      }
    });
  }

  // ================= input =================
  private cellAt(x: number, y: number): Pos | null {
    let best: Pos | null = null, bd = this.S * 0.95;
    for (const cell of this.g.board.all()) { const p = this.pos(cell.c, cell.r); const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = { c: cell.c, r: cell.r }; } }
    return best;
  }
  private onDown(p: Phaser.Input.Pointer) {
    sfx.unlock();
    this.resetIdle();
    if (this.busy) return;
    const cell = this.cellAt(p.worldX, p.worldY);
    this.downCell = cell; this.downX = p.worldX; this.downY = p.worldY; this.swiped = false;
  }
  private onMove(p: Phaser.Input.Pointer) {
    if (!this.downCell || this.swiped || this.busy || !p.isDown) return;
    const dx = p.worldX - this.downX, dy = p.worldY - this.downY;
    if (Math.hypot(dx, dy) < this.S * 0.45) return;
    // nearest of the six neighbour directions
    const a = this.downCell; const pa = this.pos(a.c, a.r);
    let best: Pos | null = null, bdot = -Infinity;
    for (const d of RING) {
      const [nc, nr] = stepCell(a.c, a.r, d);
      if (!this.g.board.get(nc, nr)) continue;
      const pb = this.pos(nc, nr); const vx = pb.x - pa.x, vy = pb.y - pa.y; const len = Math.hypot(vx, vy);
      const dot = (vx * dx + vy * dy) / len / Math.hypot(dx, dy);
      if (dot > bdot) { bdot = dot; best = { c: nc, r: nr }; }
    }
    this.swiped = true;
    if (best && bdot > 0.6) { this.clearSelection(); this.attemptSwap(a, best); }
  }
  private onUp(p: Phaser.Input.Pointer) {
    if (this.busy || this.swiped || !this.downCell) { this.downCell = null; return; }
    const cell = this.cellAt(p.worldX, p.worldY);
    this.downCell = null;
    if (!cell) return;
    if (this.selected && (this.selected.c !== cell.c || this.selected.r !== cell.r)) {
      if (hexDist(this.selected.c, this.selected.r, cell.c, cell.r) === 1) { const a = this.selected; this.clearSelection(); this.attemptSwap(a, cell); return; }
    }
    if (this.selected && this.selected.c === cell.c && this.selected.r === cell.r) { this.clearSelection(); return; }
    if (!this.g.board.movable(this.g.board.get(cell.c, cell.r))) { sfx.invalid(); return; }
    this.selected = cell; sfx.select();
    const pp = this.pos(cell.c, cell.r); this.selRing.setPosition(pp.x, pp.y).setVisible(true);
  }
  private clearSelection() { this.selected = null; this.selRing.setVisible(false); }

  // ================= core flow =================
  private async attemptSwap(a: Pos, b: Pos) {
    if (this.busy || this.ended) return;
    const board = this.g.board;
    if (!board.canSwap(a, b)) { sfx.invalid(); this.nudge(a, b); return; }
    this.busy = true; this.stopHint();
    const ca = board.get(a.c, a.r)!, cb = board.get(b.c, b.r)!;
    const va = this.views.get(ca.gem!.id)!, vb = this.views.get(cb.gem!.id)!;
    const pa = this.pos(a.c, a.r), pb = this.pos(b.c, b.r);
    sfx.swap();
    this.lGems.bringToTop(va.box);
    await Promise.all([
      tween(this, { targets: va.box, x: pb.x, y: pb.y, duration: 150, ease: "Quad.inOut" }),
      tween(this, { targets: vb.box, x: pa.x, y: pa.y, duration: 150, ease: "Quad.inOut" }),
    ]);
    const out = board.trySwap(a, b);
    if (!out) {
      sfx.invalid(); buzz(15);
      await Promise.all([
        tween(this, { targets: va.box, x: pa.x, y: pa.y, duration: 160, ease: "Back.out" }),
        tween(this, { targets: vb.box, x: pb.x, y: pb.y, duration: 160, ease: "Back.out" }),
      ]);
      this.busy = false; this.resetIdle();
      return;
    }
    this.g.movesLeft--; this.g.movesMade++;
    this.refreshHud();
    await this.resolve(out.special, [b, a]);
    await this.afterMove();
  }

  private nudge(a: Pos, b: Pos) {
    const ca = this.g.board.get(a.c, a.r);
    if (!ca?.gem) return;
    const v = this.views.get(ca.gem.id); if (!v) return;
    const pa = this.pos(a.c, a.r), pb = this.pos(b.c, b.r);
    this.tweens.add({ targets: v.box, x: pa.x + (pb.x - pa.x) * 0.15, y: pa.y + (pb.y - pa.y) * 0.15, duration: 80, yoyo: true });
  }

  private async resolve(first: StepResult | null, preferred: Pos[], fromSpell = false) {
    let cascade = 1;
    let step = first ?? this.g.board.step(cascade, preferred);
    while (step) {
      const { points, damage } = this.g.applyStep(step, cascade, fromSpell);
      await this.animateStep(step, cascade, points, damage);
      const grav = this.g.board.gravity();
      await this.animateGravity(grav);
      cascade++;
      step = this.g.board.step(cascade);
    }
    this.refreshHud(); this.refreshHeroes();
  }

  private async afterMove() {
    if (this.g.isBoss && this.g.bossHp > 0) {
      const pet = this.g.bossTick();
      this.refreshBoss();
      if (pet) await this.bossAttack(pet);
    }
    if (this.g.goalsDone()) return this.win();
    if (this.g.movesLeft <= 0) return this.lose();
    if (!this.g.board.findMove()) await this.reshuffle();
    this.busy = false; this.resetIdle();
  }

  // ================= animation =================
  private async animateStep(s: StepResult, cascade: number, points: number, damage: number) {
    const S = this.S;
    for (const t of s.transformed) { const v = this.views.get(t.gem.id); if (v) { this.styleGem(v); this.tweens.add({ targets: v.box, scale: 1.3, duration: 120, yoyo: true }); } }
    if (s.transformed.length) { sfx.create(); await wait(this, 380); }

    let origin: Pos | null = null;
    for (const b of s.blasts) { this.fxBlast(b); if (!origin) origin = { c: b.c, r: b.r }; }
    const kinds = new Set(s.blasts.map((b) => b.kind));
    if (kinds.has("bomb") || kinds.has("bigbomb") || kinds.has("all")) { sfx.bomb(); buzz(40); }
    else if (kinds.has("line") || kinds.has("cross") || kinds.has("thickcross")) { sfx.line(); buzz(25); }
    if (kinds.has("prism") || kinds.has("all")) sfx.prism();
    if (!s.blasts.length || kinds.has("spell")) sfx.match(cascade);
    else if (s.matchCells.length) sfx.match(cascade);

    let maxDelay = 0;
    const many = s.removed.length > 24;
    for (const r of s.removed) {
      const v = this.views.get(r.gem.id);
      if (!v) continue;
      this.views.delete(r.gem.id);
      const delay = origin && s.blasts.length ? Math.min(360, hexDist(origin.c, origin.r, r.c, r.r) * 32) : 0;
      maxDelay = Math.max(maxDelay, delay);
      const p = this.pos(r.c, r.r);
      this.time.delayedCall(delay, () => {
        this.emitters[r.gem.color]?.explode(many ? 3 : 7, p.x, p.y);
        if (r.gem.special !== Special.None) this.starsFx.explode(6, p.x, p.y);
      });
      this.tweens.add({ targets: v.box, scale: 1.25, duration: 90, delay, yoyo: false, onComplete: () => {
        this.tweens.add({ targets: v.box, scale: 0, alpha: 0, angle: 40, duration: 150, onComplete: () => { this.tweens.killTweensOf([v.img, v.ov].filter(Boolean) as any); v.box.destroy(); } });
      } });
      // charge orbs fly to the heroes
      const hi = HEROES.findIndex((h) => h.color === r.gem.color);
      if (hi >= 0 && Math.random() < (many ? 0.25 : 0.7)) this.flyOrb(p.x, p.y, hi, GEM_PAL[r.gem.color].hex, delay);
      // collect goals: a gem flies to the goal icon
      const goal = this.hud.goals.find((hg: any) => hg.gp.color === r.gem.color);
      if (goal && Math.random() < (many ? 0.3 : 0.8)) this.flyCollect(p.x, p.y, r.gem.color, goal.c, delay);
    }
    for (const h of s.iceHits) this.time.delayedCall(origin ? Math.min(360, hexDist(origin.c, origin.r, h.c, h.r) * 32) : 0, () => this.hitIce(h.c, h.r, h.left));
    for (const h of s.stoneHits) this.time.delayedCall(origin ? Math.min(360, hexDist(origin.c, origin.r, h.c, h.r) * 32) : 60, () => this.hitStone(h.c, h.r, h.left));
    for (const h of s.chainHits) this.time.delayedCall(origin ? Math.min(360, hexDist(origin.c, origin.r, h.c, h.r) * 32) : 0, () => this.hitChain(h.c, h.r, h.left));

    for (const c of s.created) {
      this.time.delayedCall(maxDelay + 160, () => {
        const p = this.pos(c.c, c.r);
        const v = this.makeGemView(c.gem, p.x, p.y);
        v.box.setScale(0);
        this.tweens.add({ targets: v.box, scale: 1, duration: 300, ease: "Back.out" });
        const flash = this.add.image(p.x, p.y, "star4").setDisplaySize(S * 3, S * 3).setBlendMode(Phaser.BlendModes.ADD).setTint(GEM_PAL[c.gem.color].hex);
        this.lFx.add(flash);
        this.tweens.add({ targets: flash, angle: 90, alpha: 0, scale: flash.scale * 1.6, duration: 450, onComplete: () => flash.destroy() });
        sfx.create();
      });
    }

    // floating score
    const src = s.matchCells.length ? s.matchCells : s.removed;
    if (src.length && points > 0) {
      const cx = src.reduce((a, p) => a + this.pos(p.c, p.r).x, 0) / src.length;
      const cy = src.reduce((a, p) => a + this.pos(p.c, p.r).y, 0) / src.length;
      this.floatText(cx, cy, "+" + points, 16 + Math.min(10, cascade * 2), GEM_PAL[s.removed[0]?.gem.color ?? 4].hex);
    }
    if (cascade >= 3) {
      const words = ["", "", "", "Great!", "Amazing!", "Spectacular!", "Legendary!"];
      this.praise(words[Math.min(6, cascade)]);
    }
    if (s.removed.length >= 14 || kinds.has("bigbomb") || kinds.has("all") || cascade >= 4) this.cameras.main.shake(260, Math.min(0.012, 0.004 + s.removed.length * 0.0002));
    if (damage > 0) this.bossHit(damage);

    await wait(this, maxDelay + (s.created.length ? 300 : 230));
    this.refreshHud(); this.refreshHeroes();
  }

  private async animateGravity(gr: GravityResult) {
    let longest = 0;
    for (const m of gr.moves) {
      const v = this.views.get(m.gem.id); if (!v) continue;
      const to = this.pos(m.to.c, m.to.r);
      const dist = Math.abs(m.to.r - m.from.r);
      const dur = 110 + 55 * Math.sqrt(dist) * 1.6;
      longest = Math.max(longest, dur);
      this.tweens.add({ targets: v.box, x: to.x, y: to.y, duration: dur, ease: "Quad.in", onComplete: () => this.land(v) });
    }
    const perCol = new Map<number, number>();
    for (const sp of gr.spawns) {
      const to = this.pos(sp.to.c, sp.to.r);
      const from = this.pos(sp.to.c, sp.fromRow);
      const v = this.makeGemView(sp.gem, from.x, from.y);
      const n = (perCol.get(sp.to.c) ?? 0); perCol.set(sp.to.c, n + 1);
      const dist = Math.abs(sp.to.r - sp.fromRow);
      const dur = 110 + 55 * Math.sqrt(dist) * 1.6;
      longest = Math.max(longest, dur + 20);
      this.tweens.add({ targets: v.box, y: to.y, duration: dur, ease: "Quad.in", onComplete: () => this.land(v) });
      if (sp.fromRow >= 0) { v.box.setAlpha(0); this.tweens.add({ targets: v.box, alpha: 1, duration: dur * 0.6 }); }
    }
    if (longest) await wait(this, longest + 60);
  }
  private land(v: GemView) {
    if (!v.box.active) return;
    this.tweens.add({ targets: v.box, scaleY: 0.86, scaleX: 1.08, duration: 60, yoyo: true, ease: "Quad.out" });
  }

  private fxBlast(b: Blast) {
    const S = this.S, p = this.pos(b.c, b.r);
    const add = (o: Phaser.GameObjects.GameObject) => { this.lFx.add(o); return o; };
    if (b.kind === "line" || b.kind === "cross" || b.kind === "thickcross") {
      const axes = b.kind === "line" ? [b.axis ?? 0] : [0, 1, 2];
      const col = b.kind === "line" ? 0xfff1c0 : 0xffd27a;
      for (const a of axes) {
        const beam = add(this.add.image(p.x, p.y, "beam").setRotation(axisAngle(a)).setDisplaySize(10, S * (b.kind === "thickcross" ? 4 : 1.6)).setTint(col).setBlendMode(Phaser.BlendModes.ADD)) as Phaser.GameObjects.Image;
        this.tweens.add({ targets: beam, displayWidth: 900, duration: 220, ease: "Cubic.out" });
        this.tweens.add({ targets: beam, alpha: 0, delay: 200, duration: 260, onComplete: () => beam.destroy() });
      }
      this.starsFx.explode(10, p.x, p.y);
    } else if (b.kind === "bomb" || b.kind === "bigbomb") {
      const rad = (b.radius ?? 1) + 0.6;
      const ring = add(this.add.image(p.x, p.y, "ring").setDisplaySize(S, S).setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD)) as Phaser.GameObjects.Image;
      this.tweens.add({ targets: ring, displayWidth: S * SQ3 * rad * 2.2, displayHeight: S * SQ3 * rad * 2.2, alpha: 0, duration: 420, ease: "Cubic.out", onComplete: () => ring.destroy() });
      const flash = add(this.add.image(p.x, p.y, "spark").setDisplaySize(S * 6 * rad / 2, S * 6 * rad / 2).setTint(0xffe1a0).setBlendMode(Phaser.BlendModes.ADD)) as Phaser.GameObjects.Image;
      this.tweens.add({ targets: flash, alpha: 0, duration: 380, onComplete: () => flash.destroy() });
      this.emitters[0].explode(18, p.x, p.y); this.emitters[4].explode(14, p.x, p.y);
    } else if (b.kind === "prism" && b.targets) {
      const g = add(this.add.graphics().setBlendMode(Phaser.BlendModes.ADD)) as Phaser.GameObjects.Graphics;
      const col = GEM_PAL[b.color ?? 2].hex;
      for (const t of b.targets) { const q = this.pos(t.c, t.r); g.lineStyle(4, col, 0.9).lineBetween(p.x, p.y, q.x, q.y); g.lineStyle(1.5, 0xffffff, 1).lineBetween(p.x, p.y, q.x, q.y); }
      this.tweens.add({ targets: g, alpha: 0, duration: 520, onComplete: () => g.destroy() });
      this.starsFx.explode(24, p.x, p.y);
    } else if (b.kind === "all") {
      const flash = add(this.add.rectangle(this.v.W / 2, this.v.H / 2, this.v.W, this.v.H, 0xffffff, 0.9)) as Phaser.GameObjects.Rectangle;
      this.tweens.add({ targets: flash, alpha: 0, duration: 600, onComplete: () => flash.destroy() });
    }
  }

  private flyOrb(x: number, y: number, hero: number, tint: number, delay: number) {
    const hc = this.heroes[hero];
    const orb = this.add.image(x, y, "spark").setDisplaySize(16, 16).setTint(tint).setBlendMode(Phaser.BlendModes.ADD);
    this.lFx.add(orb);
    const tx = hc.box.x + hc.w / 2, ty = hc.baseY + 114;
    const cx = (x + tx) / 2 + (Math.random() - 0.5) * 120, cy = Math.min(y, ty) - 40;
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(x, y), new Phaser.Math.Vector2(cx, cy), new Phaser.Math.Vector2(tx, ty));
    this.tweens.addCounter({ from: 0, to: 1, delay, duration: 520 + Math.random() * 200, ease: "Quad.in", onUpdate: (tw) => { const pt = curve.getPoint(tw.getValue() ?? 0); orb.setPosition(pt.x, pt.y); }, onComplete: () => orb.destroy() });
  }
  private flyCollect(x: number, y: number, color: number, target: Phaser.GameObjects.Container, delay: number) {
    const img = this.add.image(x, y, "gem" + color).setDisplaySize(this.S * 1.4, this.S * 1.4);
    this.lFx.add(img);
    this.tweens.add({ targets: img, x: target.x + 10, y: target.y, displayWidth: 22, displayHeight: 22, delay: delay + 80, duration: 520, ease: "Cubic.in", onComplete: () => { img.destroy(); this.tweens.add({ targets: target, scale: 1.15, duration: 70, yoyo: true }); } });
  }

  private hitIce(c: number, r: number, left: number) {
    const k = key(c, r), img = this.iceV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.shards.setParticleTint(0xdff6ff); this.shards.explode(8, p.x, p.y);
    sfx.iceHit();
    if (left <= 0) { this.iceV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.3, duration: 220, onComplete: () => img.destroy() }); }
    else { img.setTexture("ice" + left); this.tweens.add({ targets: img, scale: img.scale * 1.12, duration: 90, yoyo: true }); }
  }
  private hitStone(c: number, r: number, left: number) {
    const k = key(c, r), img = this.stoneV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.shards.setParticleTint(0x9a8f86); this.shards.explode(10, p.x, p.y); this.dust.explode(6, p.x, p.y);
    sfx.stoneHit(); buzz(15);
    if (left <= 0) { this.stoneV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.6, angle: 25, duration: 260, onComplete: () => img.destroy() }); }
    else { img.setTexture("stone" + left); this.tweens.add({ targets: img, x: p.x + 3, duration: 40, yoyo: true, repeat: 2 }); }
  }
  private hitChain(c: number, r: number, left: number) {
    const k = key(c, r), img = this.chainV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.shards.setParticleTint(0xcfc6b8); this.shards.explode(8, p.x, p.y);
    sfx.chainHit();
    if (left <= 0) { this.chainV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.5, angle: -30, duration: 280, onComplete: () => img.destroy() }); }
  }

  private floatText(x: number, y: number, s: string, size: number, tint: number) {
    const t = text(this, x, y, s, size, { fontStyle: "900", color: "#ffffff", stroke: "#" + tint.toString(16).padStart(6, "0"), strokeThickness: 4, shadow: { offsetX: 0, offsetY: 2, color: "#000", blur: 4, fill: true, stroke: true } });
    this.lFx.add(t);
    t.setScale(0.5);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: "Back.out" });
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, delay: 350, duration: 650, onComplete: () => t.destroy() });
  }
  private praise(word: string) {
    const { W } = this.v;
    const t = goldText(text(this, W / 2, this.oy + this.S * 7, word, 40, { deco: true, fontStyle: "900", stroke: "#2a0a40", strokeThickness: 7, shadow: { offsetX: 0, offsetY: 4, color: "#000", blur: 10, fill: true, stroke: true } }));
    this.lFx.add(t);
    t.setScale(0.2).setAngle(-8);
    this.tweens.add({ targets: t, scale: 1, angle: 0, duration: 380, ease: "Back.out" });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 30, delay: 800, duration: 400, onComplete: () => t.destroy() });
    this.starsFx.explode(14, W / 2, t.y);
  }
  private async banner(main: string, sub = "", hold = 1100) {
    const { W } = this.v;
    const y = this.oy + this.S * 6.5;
    const c = this.add.container(0, 0);
    const band = this.add.graphics();
    band.fillGradientStyle(0x1a0b30, 0x1a0b30, 0x1a0b30, 0x1a0b30, 0, 0.92, 0.92, 0).fillRect(0, y - 46, W, 92);
    band.fillStyle(0x1a0b30, 0.92).fillRect(0, y - 46, W, 92);
    band.lineStyle(2, GOLD, 1).lineBetween(0, y - 46, W, y - 46).lineBetween(0, y + 46, W, y + 46);
    const t = goldText(text(this, W / 2, y - (sub ? 10 : 0), main, 32, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 6 }));
    c.add([band, t]);
    if (sub) c.add(text(this, W / 2, y + 26, sub, 14, { color: "#e7d3a3" }));
    this.lUi.add(c);
    c.x = -W;
    await tween(this, { targets: c, x: 0, duration: 320, ease: "Cubic.out" });
    await wait(this, hold);
    await tween(this, { targets: c, x: W, duration: 280, ease: "Cubic.in" });
    c.destroy();
  }

  private twinkle() {
    if (!this.views.size) return;
    const arr = [...this.views.values()];
    const v = arr[Math.floor(Math.random() * arr.length)];
    if (!v.box.active) return;
    const st = this.add.image(v.box.x - this.S * 0.35, v.box.y - this.S * 0.38, "star4").setDisplaySize(1, 1).setBlendMode(Phaser.BlendModes.ADD);
    this.lFx.add(st);
    this.tweens.add({ targets: st, displayWidth: this.S * 0.8, displayHeight: this.S * 0.8, angle: 90, duration: 260, yoyo: true, onComplete: () => st.destroy() });
  }

  // ================= hints =================
  private resetIdle() {
    this.stopHint();
    this.idleTimer?.remove();
    this.idleTimer = this.time.delayedCall(5000, () => this.showHint());
  }
  private stopHint() {
    for (const t of this.hintTweens) t.stop();
    this.hintTweens = [];
    for (const v of this.views.values()) if (v.box.active) v.box.setScale(1);
  }
  private showHint() {
    if (this.busy || this.ended) return;
    const m = this.g.board.findMove(); if (!m) return;
    for (const p of m) {
      const cell = this.g.board.get(p.c, p.r); const v = cell?.gem && this.views.get(cell.gem.id);
      if (v) this.hintTweens.push(this.tweens.add({ targets: v.box, scale: 1.18, duration: 380, yoyo: true, repeat: -1, ease: "Sine.inOut" }));
    }
  }

  // ================= heroes & boss =================
  private async castHero(i: number) {
    if (this.busy || this.ended || !this.g.heroReady(i)) return;
    this.busy = true; this.stopHint(); this.clearSelection();
    sfx.spell(i); buzz([30, 40, 30]);
    await this.heroSplash(i);
    const res = this.g.cast(i);
    this.refreshHeroes();
    await this.spellFx(i, res.order, res.targets);
    await this.resolve(res.step, [], true);
    if (this.g.goalsDone()) return this.win();
    if (!this.g.board.findMove()) await this.reshuffle();
    this.busy = false; this.resetIdle();
  }
  private async heroSplash(i: number) {
    const { W } = this.v; const hero = HEROES[i];
    const y = this.oy + this.S * 6;
    const c = this.add.container(0, 0);
    const band = this.add.graphics();
    band.fillStyle(0x000000, 0.6).fillRect(0, y - 70, W, 140);
    band.fillStyle(hero.tint, 0.25).fillRect(0, y - 70, W, 140);
    band.lineStyle(3, hero.tint, 1).lineBetween(0, y - 70, W, y - 70).lineBetween(0, y + 70, W, y + 70);
    const por = this.add.image(-120, y, HERO_KEYS[i]).setDisplaySize(150, 150);
    const t = text(this, W + 160, y - 12, hero.spell.toUpperCase() + "!", 24, { deco: true, fontStyle: "900", color: "#ffffff", stroke: "#" + hero.tint.toString(16), strokeThickness: 6 });
    const maxW = W - 180; if (t.width > maxW) t.setScale(maxW / t.width);
    const t2 = text(this, W + 160, y + 22, hero.name, 14, { color: "#ffe7a6", stroke: "#000", strokeThickness: 3 });
    c.add([band, por, t, t2]);
    this.lUi.add(c);
    band.setAlpha(0);
    this.tweens.add({ targets: band, alpha: 1, duration: 150 });
    this.tweens.add({ targets: por, x: 86, duration: 320, ease: "Back.out" });
    this.tweens.add({ targets: [t, t2], x: 170 + (W - 180) / 2, duration: 340, ease: "Back.out" });
    await wait(this, 900);
    await tween(this, { targets: c, alpha: 0, duration: 200 });
    c.destroy();
  }
  private async spellFx(i: number, order: Pos[], targets: Pos[]) {
    const S = this.S;
    if (i === 0) {
      const cols = [...new Set(targets.map((t) => t.c))];
      for (const c of cols) {
        const top = this.pos(c, 0), bot = this.pos(c, this.g.board.rows - 1);
        const beam = this.add.image(top.x, (top.y + bot.y) / 2, "beam").setRotation(Math.PI / 2).setDisplaySize(10, S * 2).setTint(0x9fdcff).setBlendMode(Phaser.BlendModes.ADD);
        this.lFx.add(beam);
        this.tweens.add({ targets: beam, displayWidth: bot.y - top.y + S * 4, duration: 260, ease: "Cubic.out" });
        this.tweens.add({ targets: beam, alpha: 0, delay: 420, duration: 300, onComplete: () => beam.destroy() });
      }
      for (const t of targets) { const p = this.pos(t.c, t.r); this.shards.setParticleTint(0xcff2ff); this.shards.explode(3, p.x, p.y); }
      this.cameras.main.flash(200, 180, 230, 255);
      this.cameras.main.shake(300, 0.008);
      await wait(this, 420);
    } else if (i === 1) {
      const g = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD); this.lFx.add(g);
      const pts = order.map((p) => this.pos(p.c, p.r));
      for (let f = 0; f < 6; f++) {
        g.clear();
        for (let k = 0; k < pts.length - 1; k++) {
          const a = pts[k], b = pts[k + 1];
          const segs = 5; let px = a.x, py = a.y;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs; const jx = s === segs ? 0 : (Math.random() - 0.5) * S * 0.8; const jy = s === segs ? 0 : (Math.random() - 0.5) * S * 0.8;
            const nx = a.x + (b.x - a.x) * t + jx, ny = a.y + (b.y - a.y) * t + jy;
            g.lineStyle(6, 0xffd23f, 0.5).lineBetween(px, py, nx, ny);
            g.lineStyle(2, 0xffffff, 1).lineBetween(px, py, nx, ny);
            px = nx; py = ny;
          }
        }
        if (f < pts.length) this.emitters[4].explode(10, pts[Math.min(f * 2, pts.length - 1)].x, pts[Math.min(f * 2, pts.length - 1)].y);
        await wait(this, 70);
      }
      this.cameras.main.flash(120, 255, 240, 160);
      this.tweens.add({ targets: g, alpha: 0, duration: 250, onComplete: () => g.destroy() });
    } else {
      const hc = this.heroes[2];
      const sx = hc.box.x + hc.w / 2, sy = hc.box.y + 30;
      await Promise.all(order.map((t, k) => new Promise<void>((res) => {
        const p = this.pos(t.c, t.r);
        const arrow = this.add.image(sx, sy, "arrow").setDisplaySize(44, 11); this.lFx.add(arrow);
        const ctrl = new Phaser.Math.Vector2((sx + p.x) / 2, Math.min(sy, p.y) - 120);
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(sx, sy), ctrl, new Phaser.Math.Vector2(p.x, p.y));
        let last = new Phaser.Math.Vector2(sx, sy);
        this.tweens.addCounter({ from: 0, to: 1, delay: k * 90, duration: 420, ease: "Quad.in", onUpdate: (tw) => { const pt = curve.getPoint(tw.getValue() ?? 0); arrow.setRotation(Math.atan2(pt.y - last.y, pt.x - last.x)); arrow.setPosition(pt.x, pt.y); last = pt; },
          onComplete: () => { arrow.destroy(); this.leaves.explode(12, p.x, p.y); this.emitters[3].explode(10, p.x, p.y); sfx.stoneHit(); res(); } });
      })));
      this.cameras.main.shake(200, 0.006);
    }
  }

  private bossHit(damage: number) {
    if (!this.boss) return;
    const img = this.boss.img;
    sfx.bossHit();
    img.setTintFill(0xffffff);
    this.time.delayedCall(70, () => img.setTint(0xff7070));
    this.time.delayedCall(180, () => img.clearTint());
    this.tweens.add({ targets: img, x: this.v.W / 2 + 6, duration: 45, yoyo: true, repeat: 2, onComplete: () => (img.x = this.v.W / 2) });
    const t = text(this, this.v.W / 2 + (Math.random() - 0.5) * 120, this.boss.baseY - 30, "-" + damage, 22, { fontStyle: "900", color: "#ffdddd", stroke: "#8a0010", strokeThickness: 5 });
    this.lUi.add(t);
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 900, onComplete: () => t.destroy() });
    this.refreshBoss();
  }
  private async bossAttack(cells: { gem: Gem; c: number; r: number }[]) {
    if (!this.boss) return;
    const img = this.boss.img;
    sfx.roar(); buzz([60, 40, 80]);
    this.cameras.main.shake(600, 0.01);
    img.setTint(0xd6a0ff);
    await tween(this, { targets: img, scale: img.scale * 1.08, duration: 300, yoyo: true });
    img.clearTint();
    await this.banner("Shadowfire!", "The dragon turns gems to stone", 500);
    await Promise.all(cells.map((cl, k) => new Promise<void>((res) => {
      const p = this.pos(cl.c, cl.r);
      const orb = this.add.image(this.v.W / 2, this.boss!.baseY - 10, "spark").setDisplaySize(40, 40).setTint(0x9b3dff).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add(orb);
      this.tweens.add({ targets: orb, x: p.x, y: p.y, delay: k * 120, duration: 420, ease: "Quad.in", onComplete: () => {
        orb.destroy(); sfx.petrify();
        const v = this.views.get(cl.gem.id); if (v) { this.views.delete(cl.gem.id); v.box.destroy(); }
        const st = this.add.image(p.x, p.y, "stone1").setDisplaySize(this.S * 2 * 0.98, this.S * SQ3 * 0.98);
        this.lOver.add(st); this.stoneV.set(key(cl.c, cl.r), st);
        st.setScale(st.scale * 1.4).setAlpha(0);
        this.tweens.add({ targets: st, scale: st.scale / 1.4, alpha: 1, duration: 200 });
        this.emitters[2].explode(12, p.x, p.y); this.dust.explode(8, p.x, p.y);
        res();
      } });
    })));
    this.refreshBoss();
  }

  private async reshuffle() {
    await this.banner("No Moves", "Shuffling the board...", 500);
    const moved = this.g.board.shuffle();
    sfx.whoosh();
    const { W } = this.v; const cy = this.oy + this.S * 7;
    await Promise.all(moved.map((m) => { const v = this.views.get(m.gem.id); return v ? tween(this, { targets: v.box, x: W / 2, y: cy, duration: 260, ease: "Quad.in" }) : Promise.resolve(); }));
    await Promise.all(moved.map((m, k) => { const v = this.views.get(m.gem.id); const p = this.pos(m.to.c, m.to.r); return v ? tween(this, { targets: v.box, x: p.x, y: p.y, duration: 340, delay: k * 4, ease: "Back.out" }) : Promise.resolve(); }));
  }

  // ================= level start / end =================
  private async intro() {
    this.busy = true;
    const tut = this.def.tutorial && TUTORIALS[this.def.tutorial];
    const goalsText = this.g.goalProgress().map((gp) => gp.icon === "score" ? "Score " + (this.def.goals.find((x) => x.type === "score") as any).target.toLocaleString() : gp.icon.startsWith("gem") ? "Collect " + gp.left + " " + COLORS[gp.color!] : gp.icon === "boss" ? "Defeat the Shadow Dragon" : "Clear all " + gp.label.toLowerCase()).join("  ·  ");
    await this.banner(this.def.boss ? "Boss Battle" : "Level " + this.def.id, goalsText, 1000);
    if (tut && !save.seenTutorials.includes(this.def.tutorial!)) {
      await this.showTutorial(tut.title, tut.body);
      save.seenTutorials.push(this.def.tutorial!); persist();
    }
    if (this.g.isBoss) { sfx.roar(); this.cameras.main.shake(500, 0.006); }
    this.busy = false; this.resetIdle();
  }
  private showTutorial(title: string, body: string): Promise<void> {
    return new Promise((done) => {
      const { W, H } = this.v;
      const c = this.add.container(0, 0); this.lUi.add(c);
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
      const pw = 330, ph = 330, px = (W - pw) / 2, py = (H - ph) / 2;
      const g = this.add.graphics(); drawPanel(g, px, py, pw, ph, 18);
      const lumi = this.add.image(px + 40, py + 40, "hero_lumi").setDisplaySize(70, 70);
      const t = goldText(text(this, W / 2 + 26, py + 40, title, 22, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
      const b = text(this, W / 2, py + 170, body, 15, { color: "#f7ead0", align: "center", wordWrap: { width: pw - 44 }, lineSpacing: 4, fontStyle: "700" });
      const ok = button(this, W / 2, py + ph - 40, 160, 48, "GOT IT", () => { this.tweens.add({ targets: c, alpha: 0, duration: 180, onComplete: () => { c.destroy(); done(); } }); }, "gold", 20);
      c.add([dim, g, lumi, t, b, ok]);
      c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 200 });
    });
  }

  private async win() {
    if (this.ended) return; this.ended = true; this.busy = true; this.stopHint();
    sfx.win(); buzz([40, 60, 40]);
    if (this.g.isBoss && this.boss) {
      this.tweens.killTweensOf(this.boss.img);
      this.emitters[2].explode(40, this.v.W / 2, this.boss.baseY); this.starsFx.explode(30, this.v.W / 2, this.boss.baseY);
      this.tweens.add({ targets: this.boss.img, alpha: 0, scale: this.boss.img.scale * 1.2, duration: 900 });
      this.cameras.main.shake(800, 0.012);
    }
    await this.banner(this.g.isBoss ? "Dragon Slain!" : "Level Complete!", this.g.movesLeft > 0 ? "Hero Finale: leftover moves become blasters!" : "", 900);
    // Hero Finale
    let n = 0;
    while (this.g.movesLeft > 0 && n < 40) {
      const conv = this.g.finaleConvert(); if (!conv) break; n++;
      const v = this.views.get(conv.gem.id); if (v) { this.styleGem(v); this.tweens.add({ targets: v.box, scale: 1.35, duration: 100, yoyo: true }); }
      const p = this.pos(conv.c, conv.r); this.starsFx.explode(5, p.x, p.y);
      sfx.match(Math.min(12, n));
      this.refreshHud();
      await wait(this, 110);
    }
    let guard = 0;
    while (this.g.pendingSpecials().length && guard++ < 15) {
      const step = this.g.board.trigger(this.g.pendingSpecials());
      await this.resolve(step, [], true);
    }
    this.refreshHud();
    const stars = this.g.stars();
    recordWin(this.def.id, stars, this.g.score, LEVELS.length);
    hooks.levelWin(this.def.id, stars);
    await wait(this, 300);
    this.resultPanel(true, stars);
  }
  private async lose() {
    if (this.ended) return; this.ended = true; this.busy = true; this.stopHint();
    sfx.lose(); hooks.levelLose(this.def.id);
    // MONETIZATION HOOK: hooks.canOfferContinue() would offer +5 moves here at launch (disabled now).
    await this.banner("Out of Moves", "", 700);
    this.resultPanel(false, 0);
  }
  private resultPanel(won: boolean, stars: number) {
    const { W, H } = this.v;
    const c = this.add.container(0, 0); this.lUi.add(c);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setInteractive();
    const pw = 330, ph = won ? 360 : 330, px = (W - pw) / 2, py = (H - ph) / 2;
    const g = this.add.graphics(); drawPanel(g, px, py, pw, ph, 20);
    c.add([dim, g]);
    const title = goldText(text(this, W / 2, py + 42, won ? (this.g.isBoss ? "Victory!" : "Level " + this.def.id + " Complete") : "So Close!", won ? 26 : 30, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    c.add(title);
    if (won) {
      for (let i = 0; i < 3; i++) {
        const big = i === 1; const sx = W / 2 + (i - 1) * 78, sy = py + 118 - (big ? 12 : 0);
        c.add(this.add.image(sx, sy, "ustar_off").setDisplaySize(big ? 80 : 64, big ? 80 : 64));
        if (i < stars) {
          const st = this.add.image(sx, sy, "ustar").setDisplaySize(big ? 80 : 64, big ? 80 : 64).setScale(0);
          c.add(st);
          const sc = (big ? 80 : 64) / 64;
          this.tweens.add({ targets: st, scale: sc, delay: 300 + i * 320, duration: 380, ease: "Back.out", onStart: () => { sfx.star(i); buzz(20); this.starsFx.explode(14, sx, sy); } });
        }
      }
      c.add(text(this, W / 2, py + 180, "SCORE", 13, { color: "#b9a2e0" }));
      const sc = goldText(text(this, W / 2, py + 210, "0", 34, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
      c.add(sc);
      this.tweens.addCounter({ from: 0, to: this.g.score, duration: 1200, ease: "Quad.out", onUpdate: (tw) => sc.setText(Math.round(tw.getValue() ?? 0).toLocaleString()) });
      const best = save.best[this.def.id] ?? 0;
      c.add(text(this, W / 2, py + 240, "Best: " + best.toLocaleString(), 12, { color: "#cbb7e8" }));
      const hasNext = this.def.id < LEVELS.length;
      if (hasNext) c.add(button(this, W / 2 + 70, py + ph - 52, 130, 52, "NEXT ▸", () => this.go("Level", { id: this.def.id + 1 }), "gold", 20));
      c.add(button(this, hasNext ? W / 2 - 70 : W / 2, py + ph - 52, 120, 52, "MAP", () => this.go("Map"), "purple", 19));
      if (!hasNext) c.add(text(this, W / 2, py + 270, "Chapter 1 complete! More regions coming soon.", 13, { color: "#ffe7a6", wordWrap: { width: pw - 40 }, align: "center" }));
    } else {
      c.add(text(this, W / 2, py + 92, "You ran out of moves.", 15, { color: "#f7ead0" }));
      const prog = this.g.goalProgress();
      prog.forEach((gp, i) => c.add(text(this, W / 2, py + 130 + i * 24, (gp.done ? "✓ " : "✗ ") + (gp.icon === "boss" ? "Dragon HP left: " + gp.left : gp.label + (gp.done ? " done" : ": " + gp.left.toLocaleString() + " to go")), 15, { color: gp.done ? "#9dffb0" : "#ffb0a0" })));
      c.add(button(this, W / 2 + 70, py + ph - 52, 130, 52, "RETRY", () => this.go("Level", { id: this.def.id }), "gold", 20));
      c.add(button(this, W / 2 - 70, py + ph - 52, 120, 52, "MAP", () => this.go("Map"), "purple", 19));
    }
    c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 260 });
  }
  private go(scene: string, data?: object) {
    this.cameras.main.fadeOut(280, 10, 6, 20);
    this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start(scene, data));
  }
  private openMenu() {
    if (this.ended) return;
    const wasBusy = this.busy; this.busy = true;
    const { W, H } = this.v;
    const c = this.add.container(0, 0); this.lUi.add(c);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
    const pw = 280, ph = 330, px = (W - pw) / 2, py = (H - ph) / 2;
    const g = this.add.graphics(); drawPanel(g, px, py, pw, ph, 18);
    const t = goldText(text(this, W / 2, py + 36, "Paused", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    c.add([dim, g, t]);
    const close = () => { c.destroy(); this.busy = wasBusy; this.resetIdle(); };
    c.add(button(this, W / 2, py + 90, 200, 46, "RESUME", close, "gold", 19));
    c.add(button(this, W / 2, py + 146, 200, 46, "RESTART", () => this.go("Level", { id: this.def.id }), "purple", 18));
    c.add(button(this, W / 2, py + 202, 200, 46, "WORLD MAP", () => this.go("Map"), "purple", 18));
    const sl = () => "SOUND: " + (sfx.sfxOn ? "ON" : "OFF") + "   MUSIC: " + (sfx.musicOn ? "ON" : "OFF");
    const st = text(this, W / 2, py + 262, sl(), 13, { color: "#e7d3a3" });
    const sb = this.add.zone(W / 2 - 60, py + 262, 110, 30).setInteractive();
    const mb = this.add.zone(W / 2 + 60, py + 262, 110, 30).setInteractive();
    sb.on("pointerup", () => { sfx.setSfx(!sfx.sfxOn); st.setText(sl()); sfx.click(); });
    mb.on("pointerup", () => { sfx.setMusic(!sfx.musicOn); st.setText(sl()); });
    c.add([st, sb, mb]);
    c.add(text(this, W / 2, py + 290, "tap to toggle", 10, { color: "#8a7aa8" }));
  }
}

import { step as hexStep } from "../engine/hex";
function stepCell(c: number, r: number, d: readonly [number, number]) { return hexStep(c, r, d); }
