import Phaser from "phaser";
import { setupView, text, goldText, View, tween, wait, buzz, shakeCam, punchCam, setCamFree, setCamRest, settleCam, camRest, camBusy, stopCamFx } from "../ui/view";
import { openSettings } from "../ui/settings";
import { panel, button, iconButton, drawBars, drawPanel, modal, GOLD } from "../ui/widgets";
import { GEM_PAL } from "../ui/textures";
import { sfx } from "../audio/sfx";
import { save, persist, recordWin } from "../meta/save";
import { hooks, economy, BoosterId } from "../meta/economy";
import { levelById, chapterOf, ALL_LEVELS, levelRewards, partyRank, BOOSTERS, IN_BOOSTERS, DAILY_ID, claimDaily, rankXp } from "../meta/progression";
import { Game, HEROES, CHARGE_MAX, ENEMIES, heroPower, AfterMove } from "../engine/game";
import { StepResult, GravityResult, Blast } from "../engine/board";
import { makeRng } from "../engine/rng";
import { Gem, LevelDef, Pos, Special, key, COLORS, COLOR_ELEMENT } from "../engine/types";
import { hexPixel, axisAngle, hexDist, RING, step as hexStep } from "../engine/hex";

const SQ3 = Math.sqrt(3);
const HERO_KEYS = ["hero_aldric", "hero_lumi", "hero_borin"];
const PORTAL_TINT = [0, 0x5fc8ff, 0xff8a3d, 0x9dff7a, 0xff6ad5];
const MAX_PARTICLES_PER_STEP = 90;

const TUTORIALS: Record<string, { title: string; body: string }> = {
  swap: { title: "Welcome, Hero!", body: "Swipe a gem toward any of its six neighbours to swap them. Line up 3 or more of a kind along any hex direction.\n\nEvery match also strikes the enemy above the board. Gems of its weakness element hit twice as hard!" },
  line: { title: "Line Blaster", body: "Match 4 in a row to forge a Line Blaster.\n\nWhen it's matched or blasted it clears its entire line, along the direction its arrows point." },
  heroes: { title: "Your Party", body: "Matches charge your heroes:\nSapphire → Sir Aldric\nAmethyst → Lumi Foxheart\nEmerald → Borin Stonebow\nRuby, Gold and Pearl charge everyone.\n\nWhen a card glows, tap it to cast! Level heroes up on the map to make spells stronger." },
  ice: { title: "Frozen Tiles", body: "Ice coats some tiles. Match or blast gems on top of it to crack it.\n\nThick ice takes two hits." },
  bomb: { title: "Bombs", body: "Match in two directions at once (an L, T or Y shape), or make a diamond cluster of 4, to create a Bomb.\n\nIt blasts everything around it." },
  prism: { title: "Prism", body: "Match 5 in a row to create a Prism.\n\nSwap it with any gem to destroy every gem of that colour. Swap two specials together for a combo!" },
  stone: { title: "Stone Blocks", body: "Stone doesn't move. Make matches right next to it, or blast it, to break it.\n\nRune stones need two hits." },
  chain: { title: "Chains", body: "Chained gems can't be swapped and won't fall.\n\nInclude them in a match, or blast them, to break the chains." },
  boss: { title: "The Shadow Dragon", body: "Every match damages the dragon, and Sapphire frost hurts it most.\n\nEvery few turns it breathes shadowfire and turns gems to stone. Sir Aldric's Glacier Cleave freezes its next attacks." },
  corrupt: { title: "Shadow Corruption", body: "Corruption devours a neighbouring gem after every move in which you don't touch it.\n\nMatch right next to it, or blast it, to purge it. Clear it all to win!" },
  portal: { title: "Portals", body: "Gems standing on two linked portals trade places after every move.\n\nUse them to set up matches on the far side of the board." },
  runebomb: { title: "Rune Bombs", body: "Rune bombs count down with every move. If one reaches zero it explodes and costs you 5 moves!\n\nMatch the gem to defuse it for bonus points." },
  wyrm: { title: "The Frost Wyrm", body: "The Wyrm of Frostfang hates fire: Ruby matches burn it badly.\n\nEvery few turns it breathes frost and turns gems to stone. Freeze its breath with Glacier Cleave." },
};

interface GemView { box: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; glow?: Phaser.GameObjects.Image; badge?: Phaser.GameObjects.Container; gem: Gem; }
interface HeroCard { box: Phaser.GameObjects.Container; fill: Phaser.GameObjects.Rectangle; glow: Phaser.GameObjects.Image; aura: Phaser.GameObjects.Image; por: Phaser.GameObjects.Image; tap: Phaser.GameObjects.Text; ready: boolean; w: number; h: number; barW: number; baseY: number; cx: number; }

export class LevelScene extends Phaser.Scene {
  private def!: LevelDef;
  private g!: Game;
  private v!: View;
  private S = 28; private ox = 0; private oy = 0;
  private views = new Map<number, GemView>();
  private iceV = new Map<number, Phaser.GameObjects.Image>();
  private stoneV = new Map<number, Phaser.GameObjects.Image>();
  private chainV = new Map<number, Phaser.GameObjects.Image>();
  private corruptV = new Map<number, Phaser.GameObjects.Container>();
  private lBg!: Phaser.GameObjects.Layer; private lSlots!: Phaser.GameObjects.Layer; private lIce!: Phaser.GameObjects.Layer; private lGems!: Phaser.GameObjects.Layer; private lOver!: Phaser.GameObjects.Layer; private lFx!: Phaser.GameObjects.Layer; private lUi!: Phaser.GameObjects.Layer; private lTop!: Phaser.GameObjects.Layer;
  busy = true;
  private ended = false;
  private selected: Pos | null = null;
  private selRing!: Phaser.GameObjects.Image;
  private downCell: Pos | null = null; private downX = 0; private downY = 0; private swiped = false;
  private idleTimer?: Phaser.Time.TimerEvent;
  private hintTweens: Phaser.Tweens.Tween[] = [];
  private hud: any = {};
  private heroes: HeroCard[] = [];
  private fx: Record<string, Phaser.GameObjects.Particles.ParticleEmitter> = {};
  private colorFx: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private enemy!: { box: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Rectangle; barW: number; hpText: Phaser.GameObjects.Text; name: Phaser.GameObjects.Text; info: Phaser.GameObjects.Text; x: number; y: number; h: number; id: string; idle: Phaser.Tweens.Tween[] };
  private shownScore = 0;
  private boardRect = { x: 0, y: 0, w: 0, h: 0 };
  private mode: "none" | "hammer" | "swap" = "none";
  private boosterBtns: Record<string, { c: Phaser.GameObjects.Container; n: Phaser.GameObjects.Text }> = {};
  private modeText?: Phaser.GameObjects.Container;
  private preBoosters: BoosterId[] = [];
  private particleBudget = MAX_PARTICLES_PER_STEP;
  private hpShown = 0;

  constructor() { super("Level"); }
  init(data: { id: number; boosters?: BoosterId[] }) {
    this.def = levelById(data.id ?? 1) ?? ALL_LEVELS[0];
    this.preBoosters = data.boosters ?? [];
    this.views = new Map(); this.iceV = new Map(); this.stoneV = new Map(); this.chainV = new Map(); this.corruptV = new Map();
    this.heroes = []; this.fx = {}; this.colorFx = []; this.hud = {}; this.busy = true; this.ended = false; this.selected = null; this.shownScore = 0; this.hintTweens = [];
    this.mode = "none"; this.boosterBtns = {}; this.modeText = undefined;
  }

  get isBoss() { return !!this.def.boss; }

  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    this.g = new Game(this.def, makeRng((Date.now() ^ (this.def.id * 7919)) >>> 0), save.heroLevels.slice());
    hooks.levelStart(this.def.id);
    const ch = chapterOf(this.def);
    sfx.music((this.isBoss ? ch.bossMusic : ch.music) as any);

    this.lBg = this.add.layer(); this.lSlots = this.add.layer(); this.lIce = this.add.layer(); this.lGems = this.add.layer(); this.lOver = this.add.layer(); this.lFx = this.add.layer(); this.lUi = this.add.layer(); this.lTop = this.add.layer();

    // ----- layout -----
    const top = this.v.top + 4;
    const barH = 66;
    const heroH = 124;
    const bottomY = H - this.v.bottom - 4;
    const heroTop = bottomY - heroH;
    const ez = this.isBoss ? 128 : 100;
    const boardTop = top + barH + ez;
    const rim = 15;
    const b = this.g.board;
    const availH = heroTop - boardTop - 2 * rim - 10;
    const S = Math.min(30, (W - 2 * rim - 14) / (1.5 * (b.cols - 1) + 2), availH / (SQ3 * (b.rows + 0.5)));
    this.S = S;
    const bw = S * (1.5 * (b.cols - 1) + 2), bh = S * SQ3 * (b.rows + 0.5);
    this.ox = (W - bw) / 2 + S;
    this.oy = boardTop + rim + 4 + (availH - bh) / 2 + (SQ3 / 2) * S;
    this.boardRect = { x: (W - bw) / 2 - rim - 6, y: this.oy - (SQ3 / 2) * S - rim - 6, w: bw + 2 * rim + 12, h: bh + 2 * rim + 12 };

    this.buildBackground(ch.bg);
    this.buildEnemy(top + barH, boardTop);
    this.buildTablet();
    this.buildBoard();
    this.buildHud(top, barH);
    this.buildBoosters(top + barH, boardTop);
    this.buildHeroes(heroTop, heroH);
    this.buildEmitters();

    this.selRing = this.add.image(0, 0, "hexglow").setDisplaySize(S * 2.2, S * SQ3 * 1.1).setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.lFx.add(this.selRing);
    this.tweens.add({ targets: this.selRing, alpha: 0.45, duration: 450, yoyo: true, repeat: -1 });

    this.input.on("pointerdown", this.onDown, this);
    this.input.on("pointermove", this.onMove, this);
    this.input.on("pointerup", this.onUp, this);
    this.time.addEvent({ delay: 260, loop: true, callback: () => this.twinkle() });
    (window as any).__level = this;

    this.cameras.main.fadeIn(400, 5, 3, 12);
    this.intro();
  }

  // ================= building =================
  private pos(c: number, r: number) { const p = hexPixel(c, r, this.S); return { x: this.ox + p.x, y: this.oy + p.y }; }

  private buildBackground(bgKey: string) {
    const { W, H } = this.v;
    const k = this.isBoss ? (this.def.boss?.art === "boss_wyrm" ? "frost_bg" : "level_bg") : bgKey;
    const bg = this.add.image(W / 2, H / 2, k);
    bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.04);
    this.lBg.add(bg);
    this.tweens.add({ targets: bg, scale: bg.scale * 1.03, x: W / 2 + 4, duration: 9000, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // drifting motes for depth
    const motes = this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: { min: 0, max: H }, lifespan: 5000, speedY: { min: -12, max: -4 }, speedX: { min: -6, max: 6 }, scale: { start: 0.25, end: 0 }, alpha: { start: 0.6, end: 0 }, frequency: 260, blendMode: "ADD", tint: (this.def.chapter ?? 1) === 2 ? [0xcff2ff, 0xffffff] : [0xffb36b, 0xc77dff] });
    this.lBg.add(motes);
    const vig = this.add.image(W / 2, H / 2, "vignette").setDisplaySize(W * 1.1, H * 1.06);
    this.lBg.add(vig);
  }

  /** Builds the carved tablet from the painted source: corners stay crisp, rims tile, the floor stretches. */
  private buildTablet() {
    const r = this.boardRect, PX = 4;
    const cw = Math.round(r.w * PX), chh = Math.round(r.h * PX);
    const keyT = "tablet_" + cw + "x" + chh;
    if (!this.textures.exists(keyT)) {
      const src = this.textures.get("tablet").getSourceImage() as HTMLImageElement;
      const sw = src.width, sh = src.height, C = 108;
      const tex = this.textures.createCanvas(keyT, cw, chh)!;
      const ctx = tex.getContext();
      ctx.drawImage(src, C, C, sw - 2 * C, sh - 2 * C, C, C, cw - 2 * C, chh - 2 * C);
      const segW = 90, segH = 160;
      for (let x = C; x < cw - C; x += segW) { const w = Math.min(segW, cw - C - x); ctx.drawImage(src, C, 0, w, C, x, 0, w, C); ctx.drawImage(src, C, sh - C, w, C, x, chh - C, w, C); }
      for (let y = C; y < chh - C; y += segH) { const h = Math.min(segH, chh - C - y); ctx.drawImage(src, 0, C + 20, C, h, 0, y, C, h); ctx.drawImage(src, sw - C, C + 20, C, h, cw - C, y, C, h); }
      ctx.drawImage(src, 0, 0, C, C, 0, 0, C, C); ctx.drawImage(src, sw - C, 0, C, C, cw - C, 0, C, C);
      ctx.drawImage(src, 0, sh - C, C, C, 0, chh - C, C, C); ctx.drawImage(src, sw - C, sh - C, C, C, cw - C, chh - C, C, C);
      // darker carved floor with an inset shadow along the rim
      const IN = 60;
      ctx.fillStyle = "rgba(3,5,12,0.42)"; ctx.fillRect(IN, IN, cw - 2 * IN, chh - 2 * IN);
      const sd = 46;
      const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => { const gr = ctx.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, "rgba(0,0,0,0.75)"); gr.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = gr; ctx.fillRect(rx, ry, rw, rh); };
      edge(0, IN, 0, IN + sd, IN, IN, cw - 2 * IN, sd);
      edge(0, chh - IN, 0, chh - IN - sd, IN, chh - IN - sd, cw - 2 * IN, sd);
      edge(IN, 0, IN + sd, 0, IN, IN, sd, chh - 2 * IN);
      edge(cw - IN, 0, cw - IN - sd, 0, cw - IN - sd, IN, sd, chh - 2 * IN);
      tex.refresh();
    }
    // glowing rune engravings along the rim (separate additive layer so they can pulse)
    const keyR = "runes_" + cw + "x" + chh;
    if (!this.textures.exists(keyR)) {
      const rt = this.textures.createCanvas(keyR, cw, chh)!;
      const c2 = rt.getContext();
      const C = 104, inset = 33, step = 34, gh = 9;
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const glyph = (x: number, y: number, rot: number) => {
        c2.save(); c2.translate(x, y); c2.rotate(rot);
        c2.beginPath();
        const k = Math.floor(rnd() * 7);
        if (k === 0) { c2.moveTo(-gh * 0.5, -gh); c2.lineTo(0, gh); c2.lineTo(gh * 0.5, -gh); }
        else if (k === 1) { c2.moveTo(0, -gh); c2.lineTo(0, gh); c2.moveTo(0, -gh * 0.3); c2.lineTo(gh * 0.6, -gh); c2.moveTo(0, gh * 0.2); c2.lineTo(gh * 0.6, -gh * 0.4); }
        else if (k === 2) { c2.moveTo(-gh * 0.6, -gh * 0.6); c2.lineTo(gh * 0.6, gh * 0.6); c2.moveTo(gh * 0.6, -gh * 0.6); c2.lineTo(-gh * 0.6, gh * 0.6); }
        else if (k === 3) { c2.moveTo(0, -gh); c2.lineTo(gh * 0.7, 0); c2.lineTo(0, gh); c2.lineTo(-gh * 0.7, 0); c2.closePath(); }
        else if (k === 4) { c2.moveTo(-gh * 0.5, gh); c2.lineTo(-gh * 0.5, -gh); c2.lineTo(gh * 0.5, -gh * 0.3); c2.lineTo(-gh * 0.5, gh * 0.2); }
        else if (k === 5) { c2.moveTo(-gh * 0.7, gh * 0.6); c2.lineTo(0, -gh * 0.6); c2.lineTo(gh * 0.7, gh * 0.6); c2.moveTo(0, -gh); c2.lineTo(0, gh); }
        else { c2.moveTo(-gh * 0.6, -gh); c2.lineTo(gh * 0.6, -gh); c2.moveTo(0, -gh); c2.lineTo(0, gh); c2.moveTo(-gh * 0.4, gh); c2.lineTo(gh * 0.4, gh); }
        c2.stroke(); c2.restore();
      };
      c2.lineCap = "round"; c2.lineJoin = "round";
      for (const pass of [{ w: 7, col: "rgba(40,140,255,0.35)", blur: 14 }, { w: 3, col: "#7fd4ff", blur: 8 }, { w: 1.2, col: "#e8f8ff", blur: 0 }]) {
        seed = 7; c2.lineWidth = pass.w; c2.strokeStyle = pass.col; c2.shadowColor = "#3aa0ff"; c2.shadowBlur = pass.blur;
        for (let x = C; x < cw - C; x += step) { if (Math.abs(x - cw / 2) < 40) { rnd(); rnd(); continue; } glyph(x, inset, 0); glyph(x, chh - inset, Math.PI); }
        for (let y = C; y < chh - C; y += step) { glyph(inset, y, -Math.PI / 2); glyph(cw - inset, y, Math.PI / 2); }
        // chamfered corners
        for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [cw, 0, -1, 1], [0, chh, 1, -1], [cw, chh, -1, -1]] as const) {
          for (let t = 0; t < 3; t++) { const ox = cx + dx * (inset + 18 + t * 24), oy = cy + dy * (C - t * 24 - 6); if (t === 0) glyph(ox, oy, 0); else glyph(ox, oy, 0); }
        }
        // thin glowing channel lines framing the rune band
        c2.lineWidth = pass.w * 0.3; c2.globalAlpha = 0.55;
        c2.strokeRect(inset - 16, inset - 16, cw - 2 * (inset - 16), chh - 2 * (inset - 16));
        c2.strokeRect(inset + 16, inset + 16, cw - 2 * (inset + 16), chh - 2 * (inset + 16));
        c2.globalAlpha = 1;
      }
      rt.refresh();
    }
    const sh = this.add.image(r.x + r.w / 2 + 2, r.y + r.h / 2 + 12, keyT).setDisplaySize(r.w + 10, r.h + 8).setTintFill(0x000000).setAlpha(0.65);
    const sh2 = this.add.image(r.x + r.w / 2, r.y + r.h / 2 + 4, "glow").setDisplaySize(r.w * 1.5, r.h * 1.25).setTint(0x000000).setAlpha(0.55);
    const t = this.add.image(r.x + r.w / 2, r.y + r.h / 2, keyT).setDisplaySize(r.w, r.h);
    const runes = this.add.image(r.x + r.w / 2, r.y + r.h / 2, keyR).setDisplaySize(r.w, r.h).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.75);
    this.tweens.add({ targets: runes, alpha: 1, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const runeGlow = this.add.image(r.x + r.w / 2, r.y + r.h / 2, keyR).setDisplaySize(r.w, r.h).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setTint(0x66ccff);
    this.tweens.add({ targets: runeGlow, alpha: 0.6, duration: 2300, yoyo: true, repeat: -1, ease: "Sine.inOut", delay: 400 });
    const glow = this.add.image(r.x + r.w / 2, r.y + r.h / 2, keyR).setDisplaySize(r.w, r.h).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const g1 = this.add.image(r.x + r.w / 2, r.y + 6, "tablet_gem").setDisplaySize(26, 22);
    const g2 = this.add.image(r.x + r.w / 2, r.y + r.h - 6, "tablet_gem").setDisplaySize(26, 22);
    this.lSlots.add([sh2, sh, t, runes, runeGlow, glow, g1, g2]);
    this.hud.tabletGlow = glow;
    // mask so spawning gems above the board are hidden
    const m = this.make.graphics({}, false);
    m.fillStyle(0xffffff).fillRect(0, r.y + 10, this.v.W, r.h + 600);
    this.lGems.setMask(m.createGeometryMask());
  }

  private cellSize() { return { w: this.S * 2 * 0.99, h: this.S * SQ3 * 0.99 }; }
  private buildBoard() {
    const b = this.g.board; const cs = this.cellSize();
    for (const cell of b.all()) {
      const p = this.pos(cell.c, cell.r);
      this.lSlots.add(this.add.image(p.x, p.y + 1.5, "socket").setDisplaySize(cs.w, cs.h).setTintFill(0x000000).setAlpha(0.55));
      this.lSlots.add(this.add.image(p.x, p.y, "socket").setDisplaySize(cs.w * 0.97, cs.h * 0.97).setTint(0x8790ad));
      const k = key(cell.c, cell.r);
      if (cell.portal) this.makePortal(cell.c, cell.r, cell.portal);
      if (cell.ice) this.iceV.set(k, this.makeIce(p.x, p.y, cell.ice));
      if (cell.stone) this.stoneV.set(k, this.lOver.add(this.add.image(p.x, p.y, "stone" + Math.min(2, cell.stone)).setDisplaySize(cs.w * 1.02, cs.h * 1.02)) as any);
      if (cell.chain) this.chainV.set(k, this.lOver.add(this.add.image(p.x, p.y, "chain").setDisplaySize(this.S * 1.7, this.S * 1.7)) as any);
      if (cell.corrupt) this.corruptV.set(k, this.makeCorrupt(p.x, p.y));
      if (cell.gem) this.makeGemView(cell.gem, p.x, p.y);
    }
  }
  private makeIce(x: number, y: number, layers: number) {
    const cs = this.cellSize();
    // frosted glaze over the gem so ice reads clearly
    const img = this.add.image(x, y, "ice_p").setDisplaySize(cs.w, cs.h).setAlpha(layers >= 2 ? 0.72 : 0.5);
    if (layers >= 2) img.setTint(0xf2fcff); else img.setTint(0xbfe8ff);
    this.lOver.add(img);
    return img;
  }
  private makeCorrupt(x: number, y: number) {
    const cs = this.cellSize();
    const c = this.add.container(x, y);
    const glow = this.add.image(0, 0, "glow").setDisplaySize(this.S * 2.6, this.S * 2.6).setTint(0x8a2be2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    const img = this.add.image(0, 0, "corrupt").setDisplaySize(cs.w * 1.02, cs.h * 1.02);
    c.add([glow, img]);
    this.tweens.add({ targets: glow, alpha: 0.15, scale: glow.scale * 0.85, duration: 900 + Math.random() * 400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.lOver.add(c);
    return c;
  }
  private makePortal(c: number, r: number, id: number) {
    const p = this.pos(c, r), cs = this.cellSize();
    const img = this.add.image(p.x, p.y, "portal").setDisplaySize(cs.w * 1.04, cs.h * 1.04).setTint(PORTAL_TINT[id % PORTAL_TINT.length] || 0xffffff);
    const glow = this.add.image(p.x, p.y, "glow").setDisplaySize(this.S * 2.4, this.S * 2.4).setTint(PORTAL_TINT[id % PORTAL_TINT.length] || 0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    const tint = PORTAL_TINT[id % PORTAL_TINT.length] || 0xffffff;
    const rim = this.add.image(p.x, p.y, "ring").setDisplaySize(this.S * 1.95, this.S * 1.95).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.85);
    this.lIce.add([img, glow]); this.lOver.add(rim);
    glow.setAlpha(0.6);
    this.tweens.add({ targets: glow, alpha: 0.25, duration: 800, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: rim, alpha: 0.4, scale: rim.scale * 0.9, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: img, scale: img.scale * 0.93, duration: 1200, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // spinning swirl + a pair letter so linked portals are easy to match up (also helps colour-blind players)
    const swirl = this.add.image(p.x, p.y, "ring").setDisplaySize(this.S * 1.5, this.S * 1.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    this.lOver.add(swirl); this.tweens.add({ targets: swirl, angle: 360, duration: 2600, repeat: -1 });
    const tag = text(this, p.x - this.S * 0.78, p.y + this.S * 0.5, "ABCD"[(id - 1) % 4] ?? "", Math.max(11, this.S * 0.5), { fontStyle: "900", color: "#ffffff", stroke: "#" + tint.toString(16).padStart(6, "0"), strokeThickness: 3 });
    this.lOver.add(tag);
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
    this.tweens.killTweensOf(v.img);
    v.img.setScale(1).setAngle(0);
    const tex = gem.special === Special.Prism ? "gem_prism" : gem.special === Special.Line ? "line" + gem.color : gem.special === Special.Bomb ? "bomb" + gem.color : "gem" + gem.color;
    v.img.setTexture(tex).setDisplaySize(S * 1.7, S * 1.7).setRotation(gem.special === Special.Line ? axisAngle(gem.axis) : 0);
    if (v.glow) { this.tweens.killTweensOf(v.glow); v.glow.destroy(); v.glow = undefined; }
    if (gem.special !== Special.None) {
      const col = gem.special === Special.Prism ? 0xffffff : GEM_PAL[gem.color].hex;
      v.glow = this.add.image(0, 0, "glow").setDisplaySize(S * 2.8, S * 2.8).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55);
      v.box.addAt(v.glow, 0);
      this.tweens.add({ targets: v.glow, alpha: 0.2, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      if (gem.special === Special.Bomb) this.tweens.add({ targets: v.img, scaleX: v.img.scaleX * 1.07, scaleY: v.img.scaleY * 1.07, duration: 420, yoyo: true, repeat: -1 });
      if (gem.special === Special.Prism) this.tweens.add({ targets: v.img, angle: 360, duration: 5000, repeat: -1 });
    }
    this.styleBadge(v);
  }
  /** Rune-bomb countdown on the gem. */
  private styleBadge(v: GemView) {
    const t = v.gem.timer ?? 0;
    if (!t) { if (v.badge) { this.tweens.killTweensOf(v.badge); v.badge.destroy(); v.badge = undefined; } return; }
    const S = this.S;
    if (!v.badge) {
      const sz = Math.max(S * 1.3, 30);
      const b = this.add.container(S * 0.42, S * 0.4);
      const halo = this.add.image(0, 0, "glow").setDisplaySize(sz * 1.7, sz * 1.7).setTint(0xff5a2d).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
      const bg = this.add.graphics();
      bg.fillStyle(0x1b0a06, 0.95).fillCircle(0, 0, sz * 0.46); bg.lineStyle(2.5, 0xff8a3d, 1).strokeCircle(0, 0, sz * 0.46); bg.lineStyle(1, 0xffe0a0, 0.7).strokeCircle(0, 0, sz * 0.38);
      const n = text(this, 0, 1, "", Math.max(S * 0.82, 15), { fontStyle: "900", color: "#ffdd88", stroke: "#000", strokeThickness: 4 });
      b.add([halo, bg, n]); v.box.add(b); v.badge = b;
    }
    if (v.box.parentContainer === null && this.lGems.exists(v.box)) this.lGems.bringToTop(v.box);
    const n = v.badge.list[2] as Phaser.GameObjects.Text;
    n.setText(String(t)).setColor(t <= 3 ? "#ff6a5a" : "#ffdd88");
    this.tweens.killTweensOf(v.badge); v.badge.setScale(1);
    (v.badge.list[0] as Phaser.GameObjects.Image).setAlpha(t <= 3 ? 0.95 : 0.45);
    if (t <= 3) this.tweens.add({ targets: v.badge, scale: 1.2, duration: 260, yoyo: true, repeat: -1 });
  }

  private buildEmitters() {
    for (let i = 0; i < 6; i++) {
      const e = this.add.particles(0, 0, "shard", { speed: { min: 90, max: 260 }, lifespan: { min: 380, max: 700 }, rotate: { min: 0, max: 360 }, scale: { start: 0.55, end: 0.05 }, alpha: { start: 1, end: 0 }, tint: [GEM_PAL[i].hex, 0xffffff, GEM_PAL[i].hex], gravityY: 520, emitting: false });
      this.lFx.add(e); this.colorFx.push(e);
    }
    const mk = (name: string, tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) => { const e = this.add.particles(0, 0, tex, { emitting: false, ...cfg }); this.lFx.add(e); this.fx[name] = e; };
    mk("glow", "spark", { speed: { min: 30, max: 140 }, lifespan: { min: 250, max: 520 }, scale: { start: 0.9, end: 0 }, alpha: { start: 0.9, end: 0 }, blendMode: "ADD" });
    mk("shards", "shard", { speed: { min: 80, max: 240 }, lifespan: 650, rotate: { min: 0, max: 360 }, scale: { start: 0.55, end: 0.1 }, alpha: { start: 1, end: 0 }, gravityY: 520 });
    mk("dust", "smoke", { speed: { min: 15, max: 70 }, lifespan: 800, scale: { start: 0.5, end: 1.3 }, alpha: { start: 0.45, end: 0 }, tint: 0x9a8f86 });
    mk("stars", "star4", { speed: { min: 60, max: 280 }, lifespan: 820, scale: { start: 0.45, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xffffff, 0xffe08a, 0xc77dff], blendMode: "ADD" });
    mk("leaves", "leaf", { speed: { min: 60, max: 200 }, lifespan: 950, rotate: { min: 0, max: 360 }, scale: { start: 0.5, end: 0.1 }, alpha: { start: 1, end: 0 }, tint: [0x6ee06a, 0xb7ff8a, 0x3f9a3a], gravityY: 140 });
    mk("frost", "shard", { speed: { min: 40, max: 180 }, lifespan: 900, rotate: { min: 0, max: 360 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 1, end: 0 }, tint: [0xe8fbff, 0x9fdcff], blendMode: "ADD", gravityY: 200 });
    mk("shadow", "smoke", { speed: { min: 20, max: 110 }, lifespan: 900, scale: { start: 0.6, end: 1.4 }, alpha: { start: 0.7, end: 0 }, tint: [0x5a1a8a, 0x2a0a40] });
    mk("fire", "spark", { speed: { min: 60, max: 260 }, lifespan: { min: 300, max: 700 }, scale: { start: 1.1, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xffe1a0, 0xff8a3d, 0xff4d2d], blendMode: "ADD" });
    mk("coins", "ustar", { speed: { min: 120, max: 320 }, lifespan: 1000, scale: { start: 0.4, end: 0.15 }, rotate: { min: 0, max: 360 }, gravityY: 600 });
  }
  /** Emit with a global per-step budget so huge cascades stay at 60fps on phones. */
  private burst(e: Phaser.GameObjects.Particles.ParticleEmitter | undefined, n: number, x: number, y: number) {
    if (!e) return;
    const k = Math.min(n, Math.max(1, this.particleBudget));
    this.particleBudget -= k;
    e.explode(k, x, y);
  }

  // ================= enemy =================
  private buildEnemy(y0: number, boardTop: number) {
    const { W } = this.v;
    const box = this.add.container(0, 0);
    this.lBg.add(box);
    let img: Phaser.GameObjects.Image, shadow: Phaser.GameObjects.Image, x = W / 2, y: number, h: number;
    if (this.isBoss) {
      const art = this.def.boss?.art ?? "boss_dragon";
      img = this.add.image(x, 0, art);
      const sc = (W * 1.08) / img.width; img.setScale(sc);
      h = img.displayHeight; y = y0 + (boardTop - y0) / 2 + 6;
      img.setY(y);
      shadow = this.add.image(x, y + h * 0.4, "glow").setDisplaySize(W, 40).setTint(0x000000).setAlpha(0);
    } else {
      const id = this.g.enemyId;
      img = this.add.image(x, 0, ENEMIES[id]?.art ?? "goblin").setOrigin(0.5, 1);
      h = boardTop - y0 + 6;
      img.setScale(h / img.height);
      y = boardTop + 14;
      img.setY(y);
      shadow = this.add.image(x, y - 4, "glow").setDisplaySize(h * 0.9, 22).setTint(0x000000).setAlpha(0.55);
    }
    box.add([shadow, img]);
    // HP bar sits on the tablet's top rim, like the concept art
    const by = this.boardRect.y - 2, bw = W - 110;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.75).fillRoundedRect(55, by - 9, bw, 18, 9);
    g.lineStyle(2.5, GOLD, 1).strokeRoundedRect(55, by - 9, bw, 18, 9);
    g.lineStyle(1, 0xffe08a, 0.5).strokeRoundedRect(57, by - 7, bw - 4, 14, 7);
    this.lUi.add(g);
    const icon = this.isBoss ? (this.def.boss?.icon ?? "boss_icon") : "iconbtn";
    for (const ix of [55, 55 + bw]) { const ic = this.add.image(ix, by, icon).setDisplaySize(30, 30); this.lUi.add(ic); }
    const bar = this.add.rectangle(57, by, bw - 4, 12, 0xd02a3a).setOrigin(0, 0.5);
    const barHi = this.add.rectangle(57, by - 3, bw - 4, 3, 0xff9a8a, 0.6).setOrigin(0, 0.5);
    this.lUi.add([bar, barHi]); this.hud.barHi = barHi;
    const hpText = text(this, W / 2, by + 0.5, "", 11, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
    const name = text(this, 12, y0 + 14, "", 13, { fontStyle: "900", color: "#ffe7a6", stroke: "#000", strokeThickness: 4 }).setOrigin(0, 0.5);
    const info = text(this, 12, y0 + 33, "", 11, { color: "#e8d8ff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    this.lUi.add([hpText, name, info]);
    const weakIcon = this.add.image(0, y0 + 33, "gem" + this.g.weak).setDisplaySize(20, 20);
    this.lUi.add(weakIcon); this.hud.weakIcon = weakIcon;
    this.tweens.add({ targets: weakIcon, scale: weakIcon.scale * 1.2, duration: 600, yoyo: true, repeat: -1 });
    this.enemy = { box, img, shadow, bar, barW: bw - 4, hpText, name, info, x, y, h, id: this.isBoss ? "boss" : this.g.enemyId, idle: [] };
    this.startIdle();
    this.refreshEnemy(true);
  }
  private startIdle() {
    const e = this.enemy;
    for (const t of e.idle) t.stop();
    const sx = e.img.scaleX, sy = e.img.scaleY;
    e.idle = [
      this.tweens.add({ targets: e.img, scaleY: sy * (this.isBoss ? 1.03 : 1.06), scaleX: sx * (this.isBoss ? 0.99 : 0.96), duration: 900 + Math.random() * 300, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
      this.tweens.add({ targets: e.img, y: e.y - (this.isBoss ? 5 : 5), angle: this.isBoss ? 0 : 1.6, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
    ];
  }
  private refreshEnemy(instant = false) {
    const g = this.g, e = this.enemy;
    const hp = this.isBoss ? g.bossHp : g.enemyHp, max = this.isBoss ? g.bossMax : g.enemyMax;
    const w = Math.max(0, (hp / max) * e.barW);
    if (instant) { e.bar.width = w; this.hud.barHi.width = w; }
    else { this.tweens.add({ targets: [e.bar, this.hud.barHi], width: w, duration: 380, ease: "Quad.out" }); }
    e.hpText.setText(Math.max(0, hp) + " / " + max);
    const nm = this.isBoss ? this.def.boss!.name : (ENEMIES[g.enemyId]?.name ?? "Enemy") + (g.kills ? "  ×" + (g.kills + 1) : "");
    e.name.setText(nm);
    let info = "Weak:";
    if (this.isBoss && hp > 0) info = g.frozenTurns > 0 ? "❄ Frozen " + g.frozenTurns + "   Weak:" : "Attacks in " + g.bossTimer + "   Weak:";
    e.info.setText(info).setColor(this.isBoss && g.bossTimer === 1 && g.frozenTurns === 0 ? "#ff9a8a" : "#e8d8ff");
    this.hud.weakIcon.setX(e.info.x + e.info.width + 12);
  }
  /** Gem-coloured bolts fly from the match to the enemy; damage lands when they arrive. */
  private strikeEnemy(from: { x: number; y: number }, color: number, damage: number, weak: boolean, killed: boolean, delay: number) {
    const e = this.enemy;
    const tx = e.x + (Math.random() - 0.5) * 40, ty = this.isBoss ? e.y : e.y - e.h * 0.5;
    const n = Math.min(4, 1 + Math.floor(damage / 60));
    for (let i = 0; i < n; i++) {
      const orb = this.add.image(from.x, from.y, "glow").setDisplaySize(26, 26).setTint(GEM_PAL[color]?.hex ?? 0xffffff).setBlendMode(Phaser.BlendModes.ADD);
      const core = this.add.image(from.x, from.y, "spark").setDisplaySize(10, 10).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add([orb, core]);
      const cx = (from.x + tx) / 2 + (Math.random() - 0.5) * 140, cy = Math.min(from.y, ty) - 30 - Math.random() * 40;
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(from.x, from.y), new Phaser.Math.Vector2(cx, cy), new Phaser.Math.Vector2(tx, ty));
      this.tweens.addCounter({ from: 0, to: 1, delay: delay + i * 45, duration: 380, ease: "Quad.in", onUpdate: (tw) => { const p = curve.getPoint(tw.getValue() ?? 0); orb.setPosition(p.x, p.y); core.setPosition(p.x, p.y); },
        onComplete: () => { orb.destroy(); core.destroy(); if (i === 0) this.enemyHit(damage, weak, killed, color); } });
    }
  }
  private enemyHit(damage: number, weak: boolean, killed: boolean, color: number) {
    const e = this.enemy;
    sfx.enemyHit(weak);
    const img = e.img;
    img.setTintFill(0xffffff);
    this.time.delayedCall(60, () => img.active && img.setTint(weak ? 0xff9a7a : 0xffb0b0));
    this.time.delayedCall(170, () => img.active && img.clearTint());
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.tweens.add({ targets: e.box, x: dir * (weak ? 9 : 5), y: -4, angle: dir * (this.isBoss ? 0.8 : 3), duration: 60, yoyo: true, ease: "Quad.out", onComplete: () => { e.box.setPosition(0, 0).setAngle(0); } });
    const hx = e.x + (Math.random() - 0.5) * 80, hy = this.isBoss ? e.y - 10 : e.y - e.h * 0.6;
    this.burst(this.colorFx[color], 6, hx, hy);
    this.burst(this.fx.glow, 4, hx, hy);
    const t = text(this, hx, hy, (weak ? "" : "") + "-" + damage, weak ? 26 : 20, { fontStyle: "900", color: weak ? "#ffe066" : "#ffffff", stroke: weak ? "#a02000" : "#5a0010", strokeThickness: 5, shadow: { offsetX: 0, offsetY: 2, color: "#000", blur: 4, fill: true, stroke: true } });
    this.lTop.add(t); t.setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 180, ease: "Back.out" });
    this.tweens.add({ targets: t, y: hy - 44, alpha: 0, delay: 380, duration: 600, onComplete: () => t.destroy() });
    if (weak) {
      const w = text(this, hx, hy - 26, "WEAK!", 14, { fontStyle: "900", color: "#ffcf5a", stroke: "#3a0a00", strokeThickness: 4 });
      this.lTop.add(w); this.tweens.add({ targets: w, y: hy - 60, alpha: 0, duration: 900, onComplete: () => w.destroy() });
    }
    if (killed) this.enemyDeath(); else this.refreshEnemy();
  }
  private enemyDeath() {
    const e = this.enemy;
    const old = e.img, oldShadow = e.shadow;
    for (const t of e.idle) t.stop();
    sfx.enemyDie(); buzz(30);
    this.burst(this.fx.shadow, 14, e.x, e.y - e.h * 0.5);
    this.burst(this.fx.coins, 10, e.x, e.y - e.h * 0.5);
    this.burst(this.fx.stars, 10, e.x, e.y - e.h * 0.5);
    old.setTintFill(0xffffff);
    old.setOrigin(0.5, 1);
    this.time.delayedCall(70, () => { if (old.active) old.setTintFill(0x8a4fd0); });
    for (let k = 0; k < 4; k++) this.time.delayedCall(k * 90, () => { this.burst(this.fx.shadow, 5, e.x + (Math.random() - 0.5) * e.h * 0.4, e.y - e.h * (0.15 + k * 0.22)); this.burst(this.fx.glow, 3, e.x + (Math.random() - 0.5) * e.h * 0.4, e.y - e.h * (0.15 + k * 0.22)); });
    this.tweens.add({ targets: old, alpha: 0, y: old.y - 22, scaleY: old.scaleY * 0.55, scaleX: old.scaleX * 1.12, angle: 6, duration: 520, ease: "Quad.in", onComplete: () => old.destroy() });
    this.tweens.add({ targets: oldShadow, alpha: 0, duration: 300, onComplete: () => oldShadow.destroy() });
    const t = goldText(text(this, e.x, e.y - e.h * 0.55, "DEFEATED!", 24, { deco: true, fontStyle: "900", stroke: "#2a0a00", strokeThickness: 6 }));
    this.lTop.add(t); t.setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 260, ease: "Back.out" });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 20, delay: 700, duration: 300, onComplete: () => t.destroy() });
    // the next minion charges in from the side
    this.time.delayedCall(650, () => {
      if (this.ended) return;
      const id = this.g.enemyId;
      const img = this.add.image(this.v.W + 120, e.y, ENEMIES[id]?.art ?? "goblin").setOrigin(0.5, 1);
      img.setScale(e.h / img.height);
      const shadow = this.add.image(e.x, e.y - 4, "glow").setDisplaySize(e.h * 0.9, 22).setTint(0x000000).setAlpha(0);
      e.box.add([shadow, img]); e.img = img; e.shadow = shadow; e.id = id;
      sfx.roar(ENEMIES[id]?.roar ?? "roar_beast");
      this.tweens.add({ targets: img, x: e.x, duration: 420, ease: "Back.out", onComplete: () => this.startIdle() });
      this.tweens.add({ targets: shadow, alpha: 0.55, duration: 420 });
      this.refreshEnemy(true);
    });
  }

  // ================= HUD =================
  private buildHud(top: number, barH: number) {
    const { W } = this.v;
    this.lUi.add(panel(this, 3, top, W - 6, barH, "topbar"));
    this.lUi.add(iconButton(this, 31, top + barH / 2, 15, drawBars, () => this.openMenu()));
    const lvlName = this.def.id === DAILY_ID ? "Daily Trial" : this.isBoss ? "Boss" : "Level " + this.def.id;
    const title = goldText(text(this, 56, top + 19, lvlName, 16, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
    const nm = text(this, 56 + title.width + 6, top + 20, "· " + this.def.name, 11, { color: "#cbb7e8", stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
    if (nm.x + nm.width > W - 140) nm.setVisible(false);
    this.lUi.add([title, nm]);
    // moves box (painted)
    const mx = W - 40, my = top + barH / 2;
    this.lUi.add(this.add.image(mx, my, "box").setDisplaySize(62, 62));
    this.lUi.add(text(this, mx, my - 15, "MOVES", 9, { color: "#e7d3a3" }));
    this.hud.moves = goldText(text(this, mx, my + 6, String(this.g.movesLeft), 25, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    this.lUi.add(this.hud.moves);
    // goals
    this.hud.goals = [];
    const goals = this.g.goalProgress().filter((gp) => gp.icon !== "boss");
    let gx = 56;
    for (const gp of goals) {
      const c = this.add.container(gx, top + 45);
      let icon: Phaser.GameObjects.Image;
      if (gp.icon === "score") icon = this.add.image(9, 0, "ustar_p").setDisplaySize(20, 20);
      else if (gp.icon.startsWith("gem")) icon = this.add.image(9, 0, gp.icon).setDisplaySize(24, 24);
      else if (gp.icon === "chain") icon = this.add.image(9, 0, "chain").setDisplaySize(24, 24);
      else if (gp.icon === "ice") icon = this.add.image(9, 0, "ice_p").setDisplaySize(26, 22);
      else if (gp.icon === "corrupt") icon = this.add.image(9, 0, "corrupt").setDisplaySize(26, 22);
      else icon = this.add.image(9, 0, "stone1").setDisplaySize(26, 22);
      const t = text(this, 24, 1, "", 15, { fontStyle: "900", color: "#fff4dc", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5);
      const check = text(this, 24, 1, "✓", 17, { fontStyle: "900", color: "#7dff9a", stroke: "#0a3010", strokeThickness: 3 }).setOrigin(0, 0.5).setVisible(false);
      c.add([icon, t, check]);
      this.lUi.add(c);
      this.hud.goals.push({ c, t, check, gp, icon });
      gx += gp.icon === "score" ? 80 : 62;
    }
    // score + star meter
    this.hud.score = text(this, W - 78, top + 20, "0", 13, { fontStyle: "900", color: "#ffe7a6", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(1, 0.5);
    this.lUi.add(this.hud.score);
    if (!this.isBoss) {
      const sbx = Math.max(gx + 6, W - 170), sby = top + 45, sbw = W - 82 - sbx;
      if (sbw > 40) {
        const sb = this.add.graphics();
        sb.fillStyle(0x000000, 0.6).fillRoundedRect(sbx, sby - 4, sbw, 8, 4);
        sb.lineStyle(1.2, GOLD, 0.8).strokeRoundedRect(sbx, sby - 4, sbw, 8, 4);
        this.lUi.add(sb);
        this.hud.sbar = this.add.rectangle(sbx + 1, sby, 0, 5, 0xffcc33).setOrigin(0, 0.5);
        this.lUi.add(this.hud.sbar);
        this.hud.sbw = sbw - 2;
        this.hud.stars = this.def.stars.map((s, i) => {
          const x = sbx + 1 + (this.hud.sbw * s) / this.def.stars[2];
          const st = this.add.image(Math.min(x, sbx + sbw - 3), sby, "ustar_p").setDisplaySize(15, 15).setTint(0x333344);
          this.lUi.add(st);
          return { st, on: false, i };
        });
      }
    }
    this.refreshHud(true);
  }

  private buildBoosters(y0: number, _boardTop: number) {
    const { W } = this.v;
    IN_BOOSTERS.forEach((b, i) => {
      const x = W - 24 - i * 40, y = y0 + 22;
      const c = iconButton(this, x, y, 15, BOOSTERS[b].icon, () => this.useBooster(b));
      const n = text(this, 12, 12, "", 10, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
      c.add(n);
      this.lUi.add(c);
      this.boosterBtns[b] = { c, n };
    });
    this.refreshBoosters();
  }
  private refreshBoosters() {
    for (const [b, v] of Object.entries(this.boosterBtns)) {
      const n = economy.boosters.count(b as BoosterId);
      v.n.setText(n ? String(n) : "0");
      v.c.setAlpha(n ? 1 : 0.45);
      const glowOn = this.mode === b;
      (v.c.list[0] as Phaser.GameObjects.Image).setTint(glowOn ? 0xfff0a0 : 0xffffff);
      v.c.setScale(glowOn ? 1.15 : 1);
    }
  }

  private buildHeroes(y: number, h: number) {
    const { W } = this.v;
    const w = (W - 24) / 3;
    HEROES.forEach((hero, i) => {
      const x = 6 + i * (w + 6);
      const box = this.add.container(x + w / 2, y + h / 2);
      const glow = this.add.image(0, 0, "glow").setDisplaySize(w * 1.8, h * 1.6).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const fr = panel(this, -w / 2, -h / 2, w, h, "card");
      const por = this.add.image(0, -h / 2 + 46, HERO_KEYS[i]).setDisplaySize(w - 20, w - 20);
      por.setCrop(0, 0, por.width, por.height * 0.86);
      const aura = this.add.image(0, 0, "glow").setDisplaySize(w * 1.1, h * 1.1).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const lvl = text(this, -w / 2 + 14, -h / 2 + 13, "" + save.heroLevels[i], 11, { fontStyle: "900", color: "#ffe7a6", stroke: "#000", strokeThickness: 3 });
      const lvBg = this.add.image(-w / 2 + 14, -h / 2 + 13, "iconbtn").setDisplaySize(22, 22);
      const nm = text(this, 0, h / 2 - 30, hero.name, 10.5, { fontStyle: "900", color: "#3a2104", stroke: "#ffe9b0", strokeThickness: 1.5 });
      if (nm.width > w - 18) nm.setScale((w - 18) / nm.width);
      const barW = w - 22;
      const bg = this.add.graphics(); bg.fillStyle(0x000000, 0.8).fillRoundedRect(-barW / 2, h / 2 - 16, barW, 9, 4); bg.lineStyle(1.2, GOLD, 0.9).strokeRoundedRect(-barW / 2, h / 2 - 16, barW, 9, 4);
      const fill = this.add.rectangle(-barW / 2 + 1.5, h / 2 - 11.5, 0, 6, hero.tint).setOrigin(0, 0.5);
      const tap = text(this, 0, -h / 2 + 46, "CAST!", 18, { fontStyle: "900", color: "#ffffff", stroke: "#" + hero.tint.toString(16).padStart(6, "0"), strokeThickness: 5, shadow: { offsetX: 0, offsetY: 2, color: "#000", blur: 6, fill: true, stroke: true } }).setVisible(false);
      box.add([glow, fr, por, aura, nm, bg, fill, lvBg, lvl, tap]);
      box.setSize(w, h);
      box.setInteractive();
      box.on("pointerup", () => this.castHero(i));
      this.lUi.add(box);
      this.heroes.push({ box, fill, glow, aura, por, tap, ready: false, w, h, barW, baseY: y + h / 2, cx: x + w / 2 });
    });
    this.refreshHeroes();
  }

  // ================= HUD refresh =================
  private refreshHud(instant = false) {
    this.hud.moves.setText(String(this.g.movesLeft));
    if (this.g.movesLeft <= 5) this.hud.moves.setTint(0xff8a7a); else this.hud.moves.clearTint();
    const prog = this.g.goalProgress();
    let gi = 0;
    for (const gp of prog) {
      if (gp.icon === "boss") continue;
      const hg = this.hud.goals[gi++];
      if (!hg) continue;
      hg.t.setText(gp.icon === "score" ? gp.left.toLocaleString() : String(gp.left));
      hg.t.setVisible(!gp.done); hg.check.setVisible(gp.done);
      if (gp.done && !hg.doneShown) { hg.doneShown = true; this.tweens.add({ targets: hg.c, scale: 1.35, duration: 160, yoyo: true }); this.burst(this.fx.stars, 8, hg.c.x + 10, hg.c.y); }
    }
    const target = this.g.score;
    if (instant) this.shownScore = target;
    this.tweens.addCounter({ from: this.shownScore, to: target, duration: instant ? 0 : 450, onUpdate: (tw) => { const v = Math.round(tw.getValue() ?? 0); this.hud.score.setText(v.toLocaleString()); this.updateStarBar(v); } });
    this.shownScore = target;
  }
  private updateStarBar(score: number) {
    if (!this.hud.sbar) return;
    this.hud.sbar.width = Math.min(1, score / this.def.stars[2]) * this.hud.sbw;
    for (const s of this.hud.stars) if (!s.on && score >= this.def.stars[s.i]) {
      s.on = true; s.st.clearTint();
      this.tweens.add({ targets: s.st, scale: s.st.scale * 1.8, duration: 180, yoyo: true });
      this.burst(this.fx.stars, 8, s.st.x, s.st.y);
      sfx.star(s.i);
    }
  }
  private refreshHeroes() {
    this.heroes.forEach((hc, i) => {
      const v = this.g.charge[i] / CHARGE_MAX;
      this.tweens.add({ targets: hc.fill, width: v * (hc.barW - 3), duration: 300, ease: "Quad.out" });
      const ready = this.g.heroReady(i);
      if (ready && !hc.ready) {
        hc.ready = true; sfx.ready(); buzz(20);
        hc.tap.setVisible(true);
        this.burst(this.fx.stars, 12, hc.cx, hc.baseY);
        this.tweens.add({ targets: hc.glow, alpha: 0.85, duration: 520, yoyo: true, repeat: -1, ease: "Sine.inOut" });
        this.tweens.add({ targets: hc.aura, alpha: 0.5, duration: 520, yoyo: true, repeat: -1, ease: "Sine.inOut" });
        this.tweens.add({ targets: hc.tap, scale: 1.18, duration: 420, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: hc.box, scale: 1.04, y: hc.baseY - 5, duration: 520, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      } else if (!ready && hc.ready) {
        hc.ready = false; this.tweens.killTweensOf([hc.glow, hc.tap, hc.box, hc.aura]);
        hc.glow.setAlpha(0); hc.aura.setAlpha(0); hc.tap.setVisible(false).setScale(1); hc.box.setScale(1); hc.box.y = hc.baseY;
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
    this.resetIdle();
    if (this.busy) return;
    const cell = this.cellAt(p.worldX, p.worldY);
    this.downCell = cell; this.downX = p.worldX; this.downY = p.worldY; this.swiped = false;
    if (cell && this.mode === "hammer") { this.downCell = null; this.useHammer(cell); return; }
    if (cell) { const gc = this.g.board.get(cell.c, cell.r); const v = gc?.gem && this.views.get(gc.gem.id); if (v) this.tweens.add({ targets: v.box, scale: 1.12, duration: 80, yoyo: true }); }
  }
  private onMove(p: Phaser.Input.Pointer) {
    if (!this.downCell || this.swiped || this.busy || !p.isDown) return;
    const dx = p.worldX - this.downX, dy = p.worldY - this.downY;
    if (Math.hypot(dx, dy) < this.S * 0.45) return;
    const a = this.downCell; const pa = this.pos(a.c, a.r);
    let best: Pos | null = null, bdot = -Infinity;
    for (const d of RING) {
      const [nc, nr] = hexStep(a.c, a.r, d);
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

  // ================= boosters =================
  private useBooster(b: BoosterId) {
    if (this.busy || this.ended) return;
    if (this.mode === b) { this.setMode("none"); return; }
    if (economy.boosters.count(b) <= 0) { this.toast("No " + BOOSTERS[b].name + " left. Earn more from star chests and daily trials!"); return; }
    if (b === "shuffle") { economy.boosters.consume(b); this.refreshBoosters(); this.busy = true; this.reshuffle(true).then(() => { this.busy = false; this.resetIdle(); }); return; }
    this.setMode(b as "hammer" | "swap");
  }
  private setMode(m: "none" | "hammer" | "swap") {
    this.mode = m; this.refreshBoosters();
    this.modeText?.destroy(); this.modeText = undefined;
    if (m === "none") return;
    const { W } = this.v;
    const c = this.add.container(W / 2, this.boardRect.y + this.boardRect.h + 2);
    const g = this.add.graphics(); drawPanel(g, -130, -14, 260, 28, 14);
    const t = text(this, 0, 0, m === "hammer" ? "Tap any tile to smash it" : "Swap any two neighbouring gems", 12, { color: "#ffe7a6" });
    c.add([g, t]); this.lTop.add(c); this.modeText = c;
    this.tweens.add({ targets: c, alpha: 0.6, duration: 500, yoyo: true, repeat: -1 });
  }
  private async useHammer(cell: Pos) {
    if (!economy.boosters.consume("hammer")) return;
    this.setMode("none"); this.busy = true; this.stopHint();
    const p = this.pos(cell.c, cell.r);
    const ham = this.add.image(p.x + 60, p.y - 90, "hammer").setDisplaySize(70, 70).setAngle(40);
    this.lTop.add(ham);
    await tween(this, { targets: ham, x: p.x + 14, y: p.y - 18, angle: -30, duration: 220, ease: "Back.in" });
    sfx.stoneHit(true); sfx.bomb(); buzz(40); this.punch(0.025, 6);
    this.tweens.add({ targets: ham, alpha: 0, y: ham.y - 30, duration: 300, onComplete: () => ham.destroy() });
    this.burst(this.fx.fire, 14, p.x, p.y); this.burst(this.fx.dust, 8, p.x, p.y);
    const step = this.g.board.trigger([cell]);
    await this.resolve(step, [], true);
    await this.finishTurn(false);
  }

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
    // squash & stretch along the swap
    const swapAnim = (v: GemView, to: { x: number; y: number }, lead: boolean) => {
      this.tweens.add({ targets: v.box, scaleX: lead ? 1.18 : 0.9, scaleY: lead ? 0.86 : 1.08, duration: 90, yoyo: true, ease: "Sine.inOut" });
      return tween(this, { targets: v.box, x: to.x, y: to.y, duration: 170, ease: "Cubic.inOut" });
    };
    await Promise.all([swapAnim(va, pb, true), swapAnim(vb, pa, false)]);
    if (this.mode === "swap") {
      economy.boosters.consume("swap"); this.setMode("none");
      board.forceSwap(a, b);
      this.landBounce(va); this.landBounce(vb);
      this.burst(this.fx.stars, 10, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2);
      const step = board.step(1, [b, a]);
      if (step) await this.resolve(step, [b, a]);
      await this.finishTurn(false);
      return;
    }
    const out = board.trySwap(a, b);
    if (!out) {
      sfx.invalid(); buzz(15);
      await Promise.all([
        tween(this, { targets: va.box, x: pa.x, y: pa.y, duration: 190, ease: "Back.out" }),
        tween(this, { targets: vb.box, x: pb.x, y: pb.y, duration: 190, ease: "Back.out" }),
      ]);
      this.busy = false; this.resetIdle();
      return;
    }
    this.g.movesLeft--; this.g.movesMade++;
    this.refreshHud();
    await this.resolve(out.special, [b, a]);
    await this.finishTurn(true);
  }

  private nudge(a: Pos, b: Pos) {
    const ca = this.g.board.get(a.c, a.r);
    if (!ca?.gem) return;
    const v = this.views.get(ca.gem.id); if (!v) return;
    const pa = this.pos(a.c, a.r), pb = this.pos(b.c, b.r);
    this.tweens.add({ targets: v.box, x: pa.x + (pb.x - pa.x) * 0.15, y: pa.y + (pb.y - pa.y) * 0.15, duration: 80, yoyo: true });
  }

  private async resolve(first: StepResult | null, preferred: Pos[], fromSpell = false, spellBonus = 0) {
    let cascade = 1;
    let step = first ?? this.g.board.step(cascade, preferred);
    while (step) {
      this.particleBudget = MAX_PARTICLES_PER_STEP;
      const res = this.g.applyStep(step, cascade, fromSpell, cascade === 1 ? spellBonus : 0);
      await this.animateStep(step, cascade, res);
      const grav = this.g.board.gravity();
      await this.animateGravity(grav);
      cascade++;
      step = this.g.board.step(cascade);
      if (this.ended) break;
    }
    this.refreshHud(); this.refreshHeroes();
  }

  /** After a player move: boss attack, board hazards, then win / lose / reshuffle checks. */
  private async finishTurn(consumedMove: boolean) {
    if (consumedMove) {
      if (this.isBoss && this.g.bossHp > 0) {
        const pet = this.g.bossTick();
        this.refreshEnemy();
        if (pet) await this.bossAttack(pet);
      }
      if (!this.isBoss && this.g.movesMade % 4 === 0 && this.g.enemyHp > 0) this.lunge();
      const am = this.g.afterMove();
      await this.animateHazards(am);
      if (am.portals.length) await this.resolve(null, []);
    }
    if (this.g.goalsDone()) return this.win();
    if (this.g.movesLeft <= 0) return this.lose();
    if (!this.g.board.findMove()) await this.reshuffle();
    this.busy = false; this.resetIdle();
  }

  private async animateHazards(am: AfterMove) {
    // portals: gems sink into one portal and rise from its twin
    if (am.portals.length) {
      sfx.portal();
      await Promise.all(am.portals.flatMap((sw) => [sw.ga, sw.gb].map((gem) => { const v = this.views.get(gem.id); return v ? tween(this, { targets: v.box, scale: 0, angle: 180, duration: 200, ease: "Quad.in" }) : Promise.resolve(); })));
      for (const sw of am.portals) {
        const va = this.views.get(sw.ga.id), vb = this.views.get(sw.gb.id);
        const pa = this.pos(sw.a.c, sw.a.r), pb = this.pos(sw.b.c, sw.b.r);
        va?.box.setPosition(pb.x, pb.y); vb?.box.setPosition(pa.x, pa.y);
        this.burst(this.fx.glow, 6, pa.x, pa.y); this.burst(this.fx.glow, 6, pb.x, pb.y);
      }
      await Promise.all(am.portals.flatMap((sw) => [sw.ga, sw.gb].map((gem) => { const v = this.views.get(gem.id); return v ? tween(this, { targets: v.box, scale: 1, angle: 360, duration: 260, ease: "Back.out" }) : Promise.resolve(); })));
      for (const sw of am.portals) for (const gem of [sw.ga, sw.gb]) { const v = this.views.get(gem.id); if (v) v.box.setAngle(0); }
    }
    // corruption devours a neighbour
    if (am.spread) {
      const s = am.spread; const p = this.pos(s.c, s.r);
      sfx.corrupt();
      const v = this.views.get(s.gem.id);
      if (v) { this.views.delete(s.gem.id); v.img.setTint(0x6a2a9a); this.tweens.add({ targets: v.box, scale: 0.2, alpha: 0, angle: -90, duration: 380, ease: "Quad.in", onComplete: () => v.box.destroy() }); }
      this.burst(this.fx.shadow, 12, p.x, p.y);
      const cv = this.makeCorrupt(p.x, p.y); this.corruptV.set(key(s.c, s.r), cv);
      cv.setScale(0); await tween(this, { targets: cv, scale: 1, duration: 420, ease: "Back.out" });
      this.refreshHud();
    }
    // rune bombs tick down (and some go off)
    for (const v of this.views.values()) if (v.gem.timer !== undefined) this.styleBadge(v);
    let ticking = false; for (const v of this.views.values()) if (v.gem.timer) ticking = true;
    if (ticking) sfx.runeTick();
    for (const b of am.bombs) {
      const p = this.pos(b.c, b.r);
      const v = this.views.get(b.gem.id); if (v) this.styleBadge(v);
      sfx.runeBoom(); buzz([60, 30, 60]);
      this.punch(0.04, 10);
      const ring = this.add.image(p.x, p.y, "ring").setDisplaySize(this.S, this.S).setTint(0xff6a3d).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add(ring);
      this.tweens.add({ targets: ring, displayWidth: this.S * 8, displayHeight: this.S * 8, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
      this.burst(this.fx.fire, 30, p.x, p.y); this.burst(this.fx.dust, 10, p.x, p.y);
      this.floatText(p.x, p.y - 10, "-5 MOVES", 22, 0xff3b2d);
      this.refreshHud();
      this.tweens.add({ targets: this.hud.moves, scale: 1.6, duration: 160, yoyo: true });
      await wait(this, 450);
    }
  }

  // ================= animation =================
  private async animateStep(s: StepResult, cascade: number, res: { points: number; damage: number; weakHit: boolean; killed: boolean }) {
    const S = this.S;
    for (const t of s.transformed) { const v = this.views.get(t.gem.id); if (v) { this.styleGem(v); this.tweens.add({ targets: v.box, scale: 1.35, duration: 130, yoyo: true, ease: "Quad.out" }); } }
    if (s.transformed.length) { sfx.create(); await wait(this, 360); }

    // anticipation: matched gems swell and flash before they burst
    const ant: GemView[] = [];
    for (const r of s.removed) { const v = this.views.get(r.gem.id); if (v && s.matchCells.some((m) => m.c === r.c && m.r === r.r)) ant.push(v); }
    if (ant.length && !s.blasts.length) {
      for (const v of ant) { v.img.setTintFill(0xffffff); this.tweens.add({ targets: v.box, scale: 1.22, duration: 110, ease: "Back.out" }); }
      await wait(this, 115);
      for (const v of ant) v.img.clearTint();
    }

    let origin: Pos | null = null;
    for (const b of s.blasts) { this.fxBlast(b); if (!origin) origin = { c: b.c, r: b.r }; }
    const kinds = new Set(s.blasts.map((b) => b.kind));
    if (kinds.has("bomb") || kinds.has("bigbomb") || kinds.has("all")) { sfx.bomb(); buzz(40); }
    else if (kinds.has("line") || kinds.has("cross") || kinds.has("thickcross")) { sfx.line(); buzz(25); }
    if (kinds.has("prism") || kinds.has("all")) sfx.prism();
    if (s.matchCells.length || !s.blasts.length) sfx.match(cascade);

    let maxDelay = 0;
    const many = s.removed.length > 18;
    const center = { x: 0, y: 0 }; let cn = 0;
    const colorCount = [0, 0, 0, 0, 0, 0];
    for (const r of s.removed) {
      const v = this.views.get(r.gem.id);
      const p = this.pos(r.c, r.r);
      center.x += p.x; center.y += p.y; cn++; colorCount[r.gem.color]++;
      if (!v) continue;
      this.views.delete(r.gem.id);
      const delay = origin && s.blasts.length ? Math.min(380, hexDist(origin.c, origin.r, r.c, r.r) * 34) : 0;
      maxDelay = Math.max(maxDelay, delay);
      this.time.delayedCall(delay, () => {
        this.burst(this.colorFx[r.gem.color], many ? 3 : 7, p.x, p.y);
        this.burst(this.fx.glow, many ? 1 : 2, p.x, p.y);
        const flash = this.add.image(p.x, p.y, "glow").setDisplaySize(S * 2.6, S * 2.6).setTint(GEM_PAL[r.gem.color].hex).setBlendMode(Phaser.BlendModes.ADD);
        this.lFx.add(flash);
        this.tweens.add({ targets: flash, alpha: 0, scale: flash.scale * 1.5, duration: 320, onComplete: () => flash.destroy() });
        if (r.gem.special !== Special.None) this.burst(this.fx.stars, 6, p.x, p.y);
      });
      this.tweens.killTweensOf(v.box);
      this.tweens.add({ targets: v.box, scale: v.box.scale * 1.15, duration: 70, delay, onComplete: () => {
        this.tweens.add({ targets: v.box, scale: 0, alpha: 0, angle: 30, duration: 140, ease: "Quad.in", onComplete: () => { this.tweens.killTweensOf([v.img, v.glow, v.badge].filter(Boolean) as any); v.box.destroy(); } });
      } });
      const hi = HEROES.findIndex((h) => h.color === r.gem.color);
      if (hi >= 0 && Math.random() < (many ? 0.25 : 0.65)) this.flyOrb(p.x, p.y, hi, GEM_PAL[r.gem.color].hex, delay);
      const goal = this.hud.goals.find((hg: any) => hg.gp.color === r.gem.color);
      if (goal && Math.random() < (many ? 0.3 : 0.8)) this.flyCollect(p.x, p.y, r.gem.color, goal.c, delay);
    }
    const dly = (c: number, r: number, base = 0) => origin ? Math.min(380, hexDist(origin.c, origin.r, c, r) * 34) : base;
    for (const h of s.iceHits) this.time.delayedCall(dly(h.c, h.r), () => this.hitIce(h.c, h.r, h.left));
    for (const h of s.stoneHits) this.time.delayedCall(dly(h.c, h.r, 60), () => this.hitStone(h.c, h.r, h.left));
    for (const h of s.chainHits) this.time.delayedCall(dly(h.c, h.r), () => this.hitChain(h.c, h.r, h.left));
    for (const h of s.corruptHits) this.time.delayedCall(dly(h.c, h.r, 40), () => this.hitCorrupt(h.c, h.r));
    if (s.defused) { sfx.create(); }

    for (const c of s.created) {
      this.time.delayedCall(maxDelay + 150, () => {
        const p = this.pos(c.c, c.r);
        const v = this.makeGemView(c.gem, p.x, p.y);
        v.box.setScale(0);
        this.tweens.add({ targets: v.box, scale: 1, duration: 340, ease: "Back.out" });
        const flash = this.add.image(p.x, p.y, "star4").setDisplaySize(S * 3.2, S * 3.2).setBlendMode(Phaser.BlendModes.ADD).setTint(GEM_PAL[c.gem.color].hex);
        this.lFx.add(flash);
        this.tweens.add({ targets: flash, angle: 90, alpha: 0, scale: flash.scale * 1.6, duration: 480, onComplete: () => flash.destroy() });
        sfx.create();
      });
    }

    if (cn) {
      center.x /= cn; center.y /= cn;
      if (res.points > 0) this.floatText(center.x, center.y, "+" + res.points, 15 + Math.min(12, cascade * 2), GEM_PAL[s.removed[0]?.gem.color ?? 4].hex);
      if (res.damage > 0) {
        const main = colorCount.indexOf(Math.max(...colorCount));
        this.strikeEnemy(center, res.weakHit ? this.g.weak : main, res.damage, res.weakHit, res.killed, maxDelay * 0.5);
      }
    }
    if (cascade >= 3) {
      const words = ["", "", "", "Great!", "Amazing!", "Spectacular!", "Legendary!"];
      this.praise(words[Math.min(6, cascade)]);
    }
    const big = s.removed.length >= 14 || kinds.has("bigbomb") || kinds.has("all");
    if (big || cascade >= 2 || kinds.size) this.punch(Math.min(0.05, 0.008 + cascade * 0.006 + (big ? 0.02 : 0)), Math.min(14, 2 + cascade * 2 + (big ? 6 : 0)));
    this.tweens.killTweensOf(this.hud.tabletGlow); this.hud.tabletGlow.setAlpha(Math.min(1, 0.3 + cascade * 0.2)); this.tweens.add({ targets: this.hud.tabletGlow, alpha: 0, duration: 900, delay: 200 });

    await wait(this, maxDelay + (s.created.length ? 300 : 220));
    this.refreshHud(); this.refreshHeroes();
  }

  /** Camera punch-zoom + shake, scaled to the combo. */
  private punch(zoom: number, shake: number) {
    punchCam(this, zoom);
    if (shake > 3) shakeCam(this, 120 + shake * 18, Math.min(0.014, shake * 0.0009));
  }

  /** Safety net: whenever no camera effect is running, the camera sits exactly on its rest pose. */
  update() { settleCam(this); }

  /** Called when the real screen size changes mid-level. */
  relayout() {
    if (!this.v) return;
    if (this.g && this.g.movesMade === 0 && !this.ended && !this.busy) { this.scene.restart({ id: this.def.id, boosters: this.preBoosters }); return; }
    // keep the board state: refit the design space to the new width and keep the layout centred
    const z = this.scale.width / 390;
    this.v.z = z;
    stopCamFx(this);
    setCamRest(this, z, this.v.W / 2, this.v.H / 2);
  }
  /** Test hook: camera vs. its rest pose. */
  camState() {
    const c = this.cameras.main, r = camRest(this);
    return { zoom: c.zoom, restZoom: r.z, scrollX: c.scrollX, scrollY: c.scrollY, restScrollX: r.cx - c.width / 2, restScrollY: r.cy - c.height / 2, busy: camBusy(this), w: c.width, h: c.height };
  }

  private async animateGravity(gr: GravityResult) {
    let longest = 0;
    const colOrder = new Map<number, number>();
    for (const m of gr.moves) {
      const v = this.views.get(m.gem.id); if (!v) continue;
      const to = this.pos(m.to.c, m.to.r);
      const dist = Math.max(1, Math.hypot(to.x - v.box.x, to.y - v.box.y) / (this.S * SQ3));
      const n = colOrder.get(m.to.c) ?? 0; colOrder.set(m.to.c, n + 1);
      const delay = m.to.c * 14 + n * 10;
      const dur = 120 + 70 * Math.sqrt(dist);
      longest = Math.max(longest, dur + delay);
      this.tweens.add({ targets: v.box, x: to.x, y: to.y, delay, duration: dur, ease: "Quad.in", onComplete: () => this.landBounce(v) });
    }
    const perCol = new Map<number, number>();
    const sorted = [...gr.spawns].sort((a, b) => b.to.r - a.to.r);
    for (const sp of sorted) {
      const to = this.pos(sp.to.c, sp.to.r);
      const n = perCol.get(sp.to.c) ?? 0; perCol.set(sp.to.c, n + 1);
      const fromY = this.boardRect.y - this.S * (1 + n * 1.7);
      const v = this.makeGemView(sp.gem, to.x, fromY);
      const dist = Math.max(1, (to.y - fromY) / (this.S * SQ3));
      const delay = sp.to.c * 14 + n * 55 + 40;
      const dur = 120 + 70 * Math.sqrt(dist);
      longest = Math.max(longest, dur + delay);
      this.tweens.add({ targets: v.box, y: to.y, delay, duration: dur, ease: "Quad.in", onComplete: () => this.landBounce(v) });
    }
    if (longest) await wait(this, longest + 90);
  }
  private landBounce(v: GemView) {
    if (!v.box.active) return;
    this.tweens.chain({ targets: v.box, tweens: [
      { scaleY: 0.78, scaleX: 1.16, duration: 70, ease: "Quad.out" },
      { scaleY: 1.07, scaleX: 0.95, duration: 80, ease: "Quad.inOut" },
      { scaleY: 1, scaleX: 1, duration: 90, ease: "Quad.out" },
    ] });
  }

  private fxBlast(b: Blast) {
    const S = this.S, p = this.pos(b.c, b.r);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { this.lFx.add(o); return o; };
    if (b.kind === "line" || b.kind === "cross" || b.kind === "thickcross") {
      const axes = b.kind === "line" ? [b.axis ?? 0] : [0, 1, 2];
      const col = b.color !== undefined ? GEM_PAL[b.color].hex : 0xfff1c0;
      for (const a of axes) {
        const beam = add(this.add.image(p.x, p.y, "beam").setRotation(axisAngle(a)).setDisplaySize(10, S * (b.kind === "thickcross" ? 4 : 1.7)).setTint(col).setBlendMode(Phaser.BlendModes.ADD));
        const core = add(this.add.image(p.x, p.y, "beam").setRotation(axisAngle(a)).setDisplaySize(10, S * 0.6).setBlendMode(Phaser.BlendModes.ADD));
        this.tweens.add({ targets: [beam, core], displayWidth: 900, duration: 200, ease: "Cubic.out" });
        this.tweens.add({ targets: [beam, core], alpha: 0, delay: 200, duration: 280, onComplete: () => { beam.destroy(); core.destroy(); } });
        for (const sgn of [-1, 1]) { const e = this.fx.glow; const ang = axisAngle(a); for (let k = 1; k <= 4; k++) this.burst(e, 1, p.x + Math.cos(ang) * sgn * k * S * 1.6, p.y + Math.sin(ang) * sgn * k * S * 1.6); }
      }
      this.burst(this.fx.stars, 10, p.x, p.y);
    } else if (b.kind === "bomb" || b.kind === "bigbomb") {
      const rad = (b.radius ?? 1) + 0.6;
      const ring = add(this.add.image(p.x, p.y, "ring").setDisplaySize(S, S).setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD));
      this.tweens.add({ targets: ring, displayWidth: S * SQ3 * rad * 2.4, displayHeight: S * SQ3 * rad * 2.4, alpha: 0, duration: 440, ease: "Cubic.out", onComplete: () => ring.destroy() });
      const flash = add(this.add.image(p.x, p.y, "glow").setDisplaySize(S * 4 * rad, S * 4 * rad).setTint(0xffe1a0).setBlendMode(Phaser.BlendModes.ADD));
      this.tweens.add({ targets: flash, alpha: 0, duration: 420, onComplete: () => flash.destroy() });
      this.burst(this.fx.fire, 22, p.x, p.y); this.burst(this.fx.dust, 8, p.x, p.y);
    } else if (b.kind === "prism" && b.targets) {
      const g = add(this.add.graphics().setBlendMode(Phaser.BlendModes.ADD));
      const col = GEM_PAL[b.color ?? 2].hex;
      for (const t of b.targets) { const q = this.pos(t.c, t.r); g.lineStyle(5, col, 0.8).lineBetween(p.x, p.y, q.x, q.y); g.lineStyle(1.5, 0xffffff, 1).lineBetween(p.x, p.y, q.x, q.y); }
      this.tweens.add({ targets: g, alpha: 0, duration: 520, onComplete: () => g.destroy() });
      const orb = add(this.add.image(p.x, p.y, "glow").setDisplaySize(S * 5, S * 5).setBlendMode(Phaser.BlendModes.ADD));
      this.tweens.add({ targets: orb, alpha: 0, scale: orb.scale * 1.6, duration: 600, onComplete: () => orb.destroy() });
      this.burst(this.fx.stars, 24, p.x, p.y);
    } else if (b.kind === "all") {
      const flash = add(this.add.rectangle(this.v.W / 2, this.v.H / 2, this.v.W, this.v.H, 0xffffff, 0.9));
      this.tweens.add({ targets: flash, alpha: 0, duration: 600, onComplete: () => flash.destroy() });
    }
  }

  private flyOrb(x: number, y: number, hero: number, tint: number, delay: number) {
    const hc = this.heroes[hero];
    const orb = this.add.image(x, y, "glow").setDisplaySize(20, 20).setTint(tint).setBlendMode(Phaser.BlendModes.ADD);
    this.lFx.add(orb);
    const tx = hc.cx, ty = hc.baseY + hc.h / 2 - 12;
    const cx = (x + tx) / 2 + (Math.random() - 0.5) * 120, cy = Math.max(y, ty) + 10;
    const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(x, y), new Phaser.Math.Vector2(cx, cy), new Phaser.Math.Vector2(tx, ty));
    this.tweens.addCounter({ from: 0, to: 1, delay, duration: 480 + Math.random() * 200, ease: "Quad.in", onUpdate: (tw) => { const pt = curve.getPoint(tw.getValue() ?? 0); orb.setPosition(pt.x, pt.y); }, onComplete: () => { orb.destroy(); this.tweens.add({ targets: hc.fill, alpha: 0.5, duration: 60, yoyo: true }); } });
  }
  private flyCollect(x: number, y: number, color: number, target: Phaser.GameObjects.Container, delay: number) {
    const img = this.add.image(x, y, "gem" + color).setDisplaySize(this.S * 1.4, this.S * 1.4);
    this.lTop.add(img);
    this.tweens.add({ targets: img, x: target.x + 9, y: target.y, displayWidth: 20, displayHeight: 20, delay: delay + 80, duration: 520, ease: "Cubic.in", onComplete: () => { img.destroy(); this.tweens.add({ targets: target, scale: 1.15, duration: 70, yoyo: true }); } });
  }

  private hitIce(c: number, r: number, left: number) {
    const k = key(c, r), img = this.iceV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.fx.frost.explode(6, p.x, p.y);
    sfx.iceHit();
    if (left <= 0) { this.iceV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.3, duration: 240, onComplete: () => img.destroy() }); }
    else { img.setTint(0xbfe8ff).setAlpha(0.5); this.tweens.add({ targets: img, scale: img.scale * 1.12, duration: 90, yoyo: true }); }
  }
  private hitStone(c: number, r: number, left: number) {
    const k = key(c, r), img = this.stoneV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.fx.shards.setParticleTint(0x9a8f86); this.fx.shards.explode(9, p.x, p.y); this.fx.dust.explode(5, p.x, p.y);
    sfx.stoneHit(left <= 0); buzz(15);
    if (left <= 0) { this.stoneV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.6, angle: 25, duration: 260, onComplete: () => img.destroy() }); }
    else { img.setTexture("stone" + left); this.tweens.add({ targets: img, x: p.x + 3, duration: 40, yoyo: true, repeat: 2 }); }
  }
  private hitChain(c: number, r: number, left: number) {
    const k = key(c, r), img = this.chainV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.fx.shards.setParticleTint(0xcfc6b8); this.fx.shards.explode(8, p.x, p.y);
    sfx.chainHit();
    if (left <= 0) { this.chainV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.5, angle: -30, duration: 280, onComplete: () => img.destroy() }); }
  }
  private hitCorrupt(c: number, r: number) {
    const k = key(c, r), cv = this.corruptV.get(k); if (!cv) return;
    const p = this.pos(c, r);
    this.corruptV.delete(k);
    sfx.corrupt(); this.burst(this.fx.shadow, 10, p.x, p.y); this.burst(this.fx.stars, 6, p.x, p.y);
    this.tweens.killTweensOf(cv.list);
    this.tweens.add({ targets: cv, alpha: 0, scale: 1.4, duration: 300, onComplete: () => cv.destroy() });
  }

  private floatText(x: number, y: number, s: string, size: number, tint: number) {
    const t = text(this, x, y, s, size, { fontStyle: "900", color: "#ffffff", stroke: "#" + tint.toString(16).padStart(6, "0"), strokeThickness: 4, shadow: { offsetX: 0, offsetY: 2, color: "#000", blur: 4, fill: true, stroke: true } });
    this.lTop.add(t);
    t.setScale(0.5);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: "Back.out" });
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, delay: 350, duration: 650, onComplete: () => t.destroy() });
  }
  private praise(word: string) {
    const { W } = this.v;
    const t = goldText(text(this, W / 2, this.boardRect.y + this.boardRect.h * 0.45, word, 40, { deco: true, fontStyle: "900", stroke: "#2a0a40", strokeThickness: 7, shadow: { offsetX: 0, offsetY: 4, color: "#000", blur: 10, fill: true, stroke: true } }));
    this.lTop.add(t);
    t.setScale(2.2).setAlpha(0).setAngle(-8);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, angle: 0, duration: 260, ease: "Back.out" });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 30, delay: 800, duration: 400, onComplete: () => t.destroy() });
    this.burst(this.fx.stars, 14, W / 2, t.y);
  }
  private async banner(main: string, sub = "", hold = 1100) {
    const { W } = this.v;
    const y = this.boardRect.y + this.boardRect.h * 0.45;
    const c = this.add.container(0, 0);
    const band = this.add.graphics();
    band.fillStyle(0x0d0618, 0.9).fillRect(0, y - 48, W, 96);
    band.lineStyle(2.5, GOLD, 1).lineBetween(0, y - 48, W, y - 48).lineBetween(0, y + 48, W, y + 48);
    band.lineStyle(1, 0xffe08a, 0.5).lineBetween(0, y - 44, W, y - 44).lineBetween(0, y + 44, W, y + 44);
    const t = goldText(text(this, W / 2, y - (sub ? 10 : 0), main, 30, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 6 }));
    if (t.width > W - 30) t.setScale((W - 30) / t.width);
    c.add([band, t]);
    if (sub) { const st = text(this, W / 2, y + 26, sub, 13, { color: "#e7d3a3", wordWrap: { width: W - 40 }, align: "center" }); c.add(st); }
    this.lTop.add(c);
    c.x = -W; sfx.whoosh();
    await tween(this, { targets: c, x: 0, duration: 320, ease: "Cubic.out" });
    await wait(this, hold);
    await tween(this, { targets: c, x: W, duration: 260, ease: "Cubic.in" });
    c.destroy();
  }
  private toast(msg: string) {
    const { W } = this.v;
    const c = this.add.container(W / 2, this.boardRect.y + this.boardRect.h * 0.5);
    const t = text(this, 0, 0, msg, 13, { color: "#fff4dc", wordWrap: { width: 280 }, align: "center" });
    const g = this.add.graphics(); drawPanel(g, -t.width / 2 - 16, -t.height / 2 - 10, t.width + 32, t.height + 20, 12);
    c.add([g, t]); this.lTop.add(c);
    c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 150 });
    this.tweens.add({ targets: c, alpha: 0, delay: 1800, duration: 300, onComplete: () => c.destroy() });
  }

  private twinkle() {
    if (!this.views.size) return;
    const arr = [...this.views.values()];
    const v = arr[Math.floor(Math.random() * arr.length)];
    if (!v.box.active) return;
    const st = this.add.image(v.box.x - this.S * 0.3, v.box.y - this.S * 0.35, "star4").setDisplaySize(1, 1).setBlendMode(Phaser.BlendModes.ADD);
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
    const [a, b] = m; const pa = this.pos(a.c, a.r), pb = this.pos(b.c, b.r);
    for (const [p, q] of [[a, pb], [b, pa]] as const) {
      const cell = this.g.board.get(p.c, p.r); const v = cell?.gem && this.views.get(cell.gem.id);
      if (!v) continue;
      const ox = v.box.x, oy = v.box.y;
      this.hintTweens.push(this.tweens.add({ targets: v.box, x: ox + (q.x - ox) * 0.12, y: oy + (q.y - oy) * 0.12, scale: 1.12, duration: 380, yoyo: true, repeat: -1, ease: "Sine.inOut", onStop: () => v.box.setPosition(ox, oy) }));
    }
  }

  // ================= heroes & boss =================
  private async castHero(i: number) {
    if (this.busy || this.ended || !this.g.heroReady(i)) return;
    this.busy = true; this.stopHint(); this.clearSelection(); this.setMode("none");
    buzz([30, 40, 30]);
    await this.heroSplash(i);
    sfx.spell(i);
    const res = this.g.cast(i);
    this.refreshHeroes();
    await this.spellFx(i, res.order, res.targets);
    await this.resolve(res.step, [], true, res.bonus);
    if (i === 0 && this.isBoss) this.freezeBoss();
    this.refreshEnemy();
    if (this.g.goalsDone()) return this.win();
    if (!this.g.board.findMove()) await this.reshuffle();
    this.busy = false; this.resetIdle();
  }
  /** Card zooms up into a cast pose, then a full-width splash. */
  private async heroSplash(i: number) {
    const { W } = this.v; const hero = HEROES[i]; const hc = this.heroes[i];
    this.tweens.killTweensOf([hc.box, hc.glow]);
    hc.glow.setAlpha(1);
    await tween(this, { targets: hc.box, scale: 1.18, y: hc.baseY - 26, duration: 200, ease: "Back.out" });
    this.burst(this.fx.stars, 16, hc.cx, hc.baseY - 26);
    const y = this.boardRect.y + this.boardRect.h * 0.45;
    const c = this.add.container(0, 0);
    const band = this.add.graphics();
    band.fillStyle(0x000000, 0.7).fillRect(0, y - 78, W, 156);
    band.fillStyle(hero.tint, 0.28).fillRect(0, y - 78, W, 156);
    band.lineStyle(3, hero.tint, 1).lineBetween(0, y - 78, W, y - 78).lineBetween(0, y + 78, W, y + 78);
    const rays = this.add.image(96, y, "glow").setDisplaySize(260, 260).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD);
    const por = this.add.image(-140, y, HERO_KEYS[i]).setDisplaySize(160, 160);
    const t = text(this, W + 160, y - 14, hero.spell.toUpperCase() + "!", 24, { deco: true, fontStyle: "900", color: "#ffffff", stroke: "#" + hero.tint.toString(16).padStart(6, "0"), strokeThickness: 6 });
    const maxW = W - 190; if (t.width > maxW) t.setScale(maxW / t.width);
    const pw = heroPower(i, save.heroLevels[i]);
    const t2 = text(this, W + 160, y + 20, hero.name + "  ·  Lv " + save.heroLevels[i] + "  ·  " + pw.damage + " dmg", 12, { color: "#ffe7a6", stroke: "#000", strokeThickness: 3 });
    c.add([band, rays, por, t, t2]);
    this.lTop.add(c);
    band.setAlpha(0);
    this.tweens.add({ targets: band, alpha: 1, duration: 150 });
    this.tweens.add({ targets: rays, angle: 90, scale: rays.scale * 1.2, duration: 900 });
    this.tweens.add({ targets: por, x: 96, duration: 320, ease: "Back.out" });
    this.tweens.add({ targets: [t, t2], x: 182 + (W - 190) / 2, duration: 340, ease: "Back.out" });
    this.punch(0.02, 4);
    await wait(this, 850);
    this.tweens.add({ targets: hc.box, scale: 1, y: hc.baseY, duration: 260, ease: "Quad.out" });
    hc.glow.setAlpha(0);
    await tween(this, { targets: c, alpha: 0, duration: 200 });
    c.destroy();
  }
  private async spellFx(i: number, order: Pos[], targets: Pos[]) {
    const S = this.S;
    const r = this.boardRect;
    if (i === 0) {
      // Glacier Cleave: frost overlay + falling ice shards down the columns
      const frost = this.add.image(this.v.W / 2, this.v.H / 2, "frostedge").setDisplaySize(this.v.W * 1.1, this.v.H * 1.05).setAlpha(0);
      this.lTop.add(frost);
      this.tweens.add({ targets: frost, alpha: 0.9, duration: 200, yoyo: true, hold: 500, onComplete: () => frost.destroy() });
      const cols = [...new Set(targets.map((t) => t.c))];
      for (const c of cols) {
        const top = this.pos(c, 0), bot = this.pos(c, this.g.board.rows - 1);
        const beam = this.add.image(top.x, (top.y + bot.y) / 2, "beam").setRotation(Math.PI / 2).setDisplaySize(10, S * 2.2).setTint(0x9fdcff).setBlendMode(Phaser.BlendModes.ADD);
        this.lFx.add(beam);
        this.tweens.add({ targets: beam, displayWidth: bot.y - top.y + S * 4, duration: 260, ease: "Cubic.out" });
        this.tweens.add({ targets: beam, alpha: 0, delay: 420, duration: 300, onComplete: () => beam.destroy() });
        for (let k = 0; k < 5; k++) {
          const sh = this.add.image(top.x + (Math.random() - 0.5) * S, r.y - 20 - k * 30, "shard").setDisplaySize(14, 26).setTint(0xe8fbff).setBlendMode(Phaser.BlendModes.ADD).setAngle(180);
          this.lFx.add(sh);
          this.tweens.add({ targets: sh, y: top.y + (bot.y - top.y) * Math.random(), duration: 260 + k * 40, ease: "Quad.in", onComplete: () => { this.fx.frost.explode(4, sh.x, sh.y); sh.destroy(); } });
        }
      }
      for (const t of targets) { const p = this.pos(t.c, t.r); const ice = this.add.image(p.x, p.y, "ice_p").setDisplaySize(S * 2, S * SQ3).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD); this.lFx.add(ice); this.tweens.add({ targets: ice, alpha: 0.9, duration: 160, yoyo: true, hold: 160, onComplete: () => ice.destroy() }); }
      this.cameras.main.flash(220, 180, 230, 255);
      this.punch(0.03, 8);
      await wait(this, 520);
    } else if (i === 1) {
      // Chain Lightning: flickering jagged arcs + glow nodes
      const g = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD); this.lFx.add(g);
      const pts = order.map((p) => this.pos(p.c, p.r));
      const nodes = pts.map((p) => { const n = this.add.image(p.x, p.y, "glow").setDisplaySize(S * 2.4, S * 2.4).setTint(0xffe066).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0); this.lFx.add(n); return n; });
      for (let f = 0; f < 9; f++) {
        g.clear();
        const upto = Math.min(pts.length, 2 + f * 2);
        for (let k = 0; k < upto - 1; k++) {
          const a = pts[k], b = pts[k + 1];
          const segs = 6; let px = a.x, py = a.y;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs; const jx = s === segs ? 0 : (Math.random() - 0.5) * S * 0.9; const jy = s === segs ? 0 : (Math.random() - 0.5) * S * 0.9;
            const nx = a.x + (b.x - a.x) * t + jx, ny = a.y + (b.y - a.y) * t + jy;
            g.lineStyle(9, 0xffc23f, 0.25).lineBetween(px, py, nx, ny);
            g.lineStyle(4, 0xffe066, 0.7).lineBetween(px, py, nx, ny);
            g.lineStyle(1.5, 0xffffff, 1).lineBetween(px, py, nx, ny);
            px = nx; py = ny;
          }
        }
        for (let k = 0; k < upto; k++) nodes[k].setAlpha(0.4 + Math.random() * 0.6);
        g.setAlpha(f % 2 ? 0.55 : 1);
        if (f % 2 === 0) { const q = pts[Math.min(upto - 1, pts.length - 1)]; this.fx.glow.explode(6, q.x, q.y); this.colorFx[4].explode(4, q.x, q.y); }
        await wait(this, 55);
      }
      this.cameras.main.flash(140, 255, 240, 160);
      this.punch(0.025, 6);
      this.tweens.add({ targets: [g, ...nodes], alpha: 0, duration: 260, onComplete: () => { g.destroy(); nodes.forEach((n) => n.destroy()); } });
    } else {
      // Rootshot Volley: arcing arrows, then roots burst from each target
      const hc = this.heroes[2];
      const sx = hc.cx, sy = hc.baseY - 30;
      await Promise.all(order.map((t, k) => new Promise<void>((res) => {
        const p = this.pos(t.c, t.r);
        const arrow = this.add.image(sx, sy, "arrow").setDisplaySize(46, 12); this.lFx.add(arrow);
        const trail = this.add.particles(0, 0, "spark", { follow: arrow, lifespan: 260, scale: { start: 0.5, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: 0x9dff7a, blendMode: "ADD", frequency: 18 });
        this.lFx.add(trail);
        const ctrl = new Phaser.Math.Vector2((sx + p.x) / 2 + (Math.random() - 0.5) * 60, Math.min(sy, p.y) - 140);
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(sx, sy), ctrl, new Phaser.Math.Vector2(p.x, p.y));
        let last = new Phaser.Math.Vector2(sx, sy);
        this.tweens.addCounter({ from: 0, to: 1, delay: k * 85, duration: 440, ease: "Quad.in", onUpdate: (tw) => { const pt = curve.getPoint(tw.getValue() ?? 0); arrow.setRotation(Math.atan2(pt.y - last.y, pt.x - last.x)); arrow.setPosition(pt.x, pt.y); last = pt; },
          onComplete: () => { arrow.destroy(); trail.stop(); this.time.delayedCall(300, () => trail.destroy()); this.fx.leaves.explode(10, p.x, p.y); this.colorFx[3].explode(6, p.x, p.y); sfx.arrowHit();
            const root = this.add.image(p.x, p.y, "glow").setDisplaySize(S * 3, S * 3).setTint(0x6ee06a).setBlendMode(Phaser.BlendModes.ADD); this.lFx.add(root); this.tweens.add({ targets: root, alpha: 0, scale: root.scale * 1.4, duration: 380, onComplete: () => root.destroy() });
            res(); } });
      })));
      this.punch(0.02, 6);
    }
  }
  /** Minion lunges toward the board (idle menace / when the player is losing). */
  private lunge() {
    const e = this.enemy; if (!e || this.isBoss || this.ended) return;
    for (const t of e.idle) t.pause();
    const img = e.img, sy = img.scaleY, sx = img.scaleX;
    this.tweens.chain({ targets: img, tweens: [
      { scaleY: sy * 0.86, scaleX: sx * 1.1, duration: 140, ease: "Sine.easeOut" },
      { scaleY: sy * 1.2, scaleX: sx * 1.18, y: e.y + 12, duration: 120, ease: "Back.easeOut" },
      { scaleY: sy, scaleX: sx, y: e.y, duration: 260, ease: "Sine.easeInOut" },
    ], onComplete: () => { for (const t of e.idle) t.resume(); } });
    if (this.g.movesMade % 8 === 0) sfx.roar(ENEMIES[this.g.enemyId]?.roar ?? "roar_beast"); else sfx.play("whoosh", { vol: 0.3, rate: 0.7 });
  }
  private freezeBoss() {
    const img = this.enemy.img;
    img.setTint(0x9fdcff);
    this.fx.frost.explode(20, this.enemy.x, this.enemy.y);
    this.time.delayedCall(900, () => img.active && img.clearTint());
  }

  private async bossAttack(cells: { gem: Gem; c: number; r: number }[]) {
    const e = this.enemy, img = e.img;
    const wyrm = this.def.boss?.art === "boss_wyrm";
    sfx.roar(this.def.boss?.roar ?? "roar_dragon"); buzz([60, 40, 80]);
    shakeCam(this, 600, 0.01);
    img.setTint(wyrm ? 0x9fdcff : 0xd6a0ff);
    await tween(this, { targets: e.box, y: -10, duration: 260, yoyo: true, ease: "Quad.out" });
    img.clearTint();
    await this.banner(wyrm ? "Frost Breath!" : "Shadowfire!", (wyrm ? "The Wyrm" : "The dragon") + " turns gems to stone", 450);
    await Promise.all(cells.map((cl, k) => new Promise<void>((res) => {
      const p = this.pos(cl.c, cl.r);
      const orb = this.add.image(e.x, e.y, "glow").setDisplaySize(44, 44).setTint(wyrm ? 0x7fd0ff : 0x9b3dff).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add(orb);
      this.tweens.add({ targets: orb, x: p.x, y: p.y, delay: k * 120, duration: 420, ease: "Quad.in", onComplete: () => {
        orb.destroy(); sfx.petrify();
        const v = this.views.get(cl.gem.id); if (v) { this.views.delete(cl.gem.id); v.box.destroy(); }
        const cs = this.cellSize();
        const st = this.add.image(p.x, p.y, "stone1").setDisplaySize(cs.w * 1.02, cs.h * 1.02);
        this.lOver.add(st); this.stoneV.set(key(cl.c, cl.r), st);
        const sc = st.scale; st.setScale(sc * 1.4).setAlpha(0);
        this.tweens.add({ targets: st, scale: sc, alpha: 1, duration: 200 });
        this.burst(wyrm ? this.fx.frost : this.colorFx[2], 12, p.x, p.y); this.fx.dust.explode(6, p.x, p.y);
        res();
      } });
    })));
    this.refreshEnemy();
  }

  private async reshuffle(booster = false) {
    if (!booster) await this.banner("No Moves", "Shuffling the board...", 500);
    const moved = this.g.board.shuffle();
    sfx.whoosh();
    const { W } = this.v; const cy = this.boardRect.y + this.boardRect.h / 2;
    await Promise.all(moved.map((m, k) => { const v = this.views.get(m.gem.id); if (!v) return Promise.resolve(); const a = (k / moved.length) * Math.PI * 2; return tween(this, { targets: v.box, x: W / 2 + Math.cos(a) * 50, y: cy + Math.sin(a) * 50, angle: 180, duration: 300, ease: "Quad.in" }); }));
    await Promise.all(moved.map((m, k) => { const v = this.views.get(m.gem.id); const p = this.pos(m.to.c, m.to.r); return v ? tween(this, { targets: v.box, x: p.x, y: p.y, angle: 360, duration: 360, delay: k * 4, ease: "Back.out" }) : Promise.resolve(); }));
    for (const v of this.views.values()) v.box.setAngle(0);
  }

  // ================= level start / end =================
  private async intro() {
    this.busy = true;
    if (this.isBoss) await this.bossIntro();
    const goalsText = this.g.goalProgress().map((gp) => gp.icon === "score" ? "Score " + (this.def.goals.find((x) => x.type === "score") as any).target.toLocaleString() : gp.icon.startsWith("gem") ? "Collect " + gp.left + " " + COLORS[gp.color!] : gp.icon === "boss" ? "Defeat " + this.def.boss!.name : "Clear all " + gp.label.toLowerCase()).join("  ·  ");
    if (!this.isBoss) await this.banner(this.def.id === DAILY_ID ? "Daily Trial" : "Level " + this.def.id, goalsText, 900);
    await this.applyPreBoosters();
    const tutKey = this.def.tutorial;
    const tut = tutKey && TUTORIALS[tutKey];
    if (tut && !save.seenTutorials.includes(tutKey!)) {
      await this.showTutorial(tut.title, tut.body);
      save.seenTutorials.push(tutKey!); persist();
    }
    if (!this.isBoss) { sfx.roar(ENEMIES[this.g.enemyId]?.roar ?? "goblin"); this.tweens.add({ targets: this.enemy.box, y: -8, duration: 140, yoyo: true, repeat: 1 }); }
    this.busy = false; this.resetIdle();
  }
  /** Boss intro: lights dim, the camera pushes in on the boss, it roars, its name slams in and the HP bar fills. */
  private async bossIntro() {
    const { W, H } = this.v; const e = this.enemy; const cam = this.cameras.main; const z = this.v.z;
    stopCamFx(this); setCamFree(this, true);
    const dark = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.85); this.lTop.add(dark);
    e.bar.width = 0; this.hud.barHi.width = 0;
    await wait(this, 250);
    // move the boss above the overlay for the reveal
    const spot = this.add.image(e.x, e.y, e.img.texture.key).setScale(e.img.scaleX).setTint(0x000000);
    this.lTop.add(spot);
    cam.pan(W / 2, e.y, 700, "Sine.easeInOut"); this.tweens.add({ targets: cam, zoom: z * 1.25, duration: 700, ease: "Sine.inOut" });
    await wait(this, 500);
    this.tweens.addCounter({ from: 0, to: 1, duration: 700, onUpdate: (tw) => { const v = tw.getValue() ?? 0; const c = Math.round(v * 255); spot.setTint(Phaser.Display.Color.GetColor(c, c, c)); } });
    await wait(this, 500);
    sfx.roar(this.def.boss?.roar ?? "roar_dragon"); buzz([80, 40, 120]);
    shakeCam(this, 900, 0.012);
    this.burst(this.fx.shadow, 30, e.x, e.y);
    const name = goldText(text(this, W / 2, e.y + 50, this.def.boss!.name.toUpperCase(), 28, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 7, shadow: { offsetX: 0, offsetY: 4, color: "#000", blur: 10, fill: true, stroke: true } }));
    if (name.width > W - 20) name.setScale((W - 20) / name.width);
    const ns = name.scale; name.setScale(ns * 3).setAlpha(0);
    this.lTop.add(name);
    this.tweens.add({ targets: name, scale: ns, alpha: 1, duration: 300, ease: "Back.out" });
    const sub = text(this, W / 2, e.y + 84, "Weak to " + COLOR_ELEMENT[this.g.weak], 14, { color: "#ffcf9a", stroke: "#000", strokeThickness: 4 }).setAlpha(0);
    this.lTop.add(sub); this.tweens.add({ targets: sub, alpha: 1, delay: 300, duration: 300 });
    await wait(this, 1500);
    cam.pan(W / 2, H / 2, 500, "Sine.easeInOut"); this.tweens.add({ targets: cam, zoom: z, duration: 500, ease: "Sine.inOut" });
    this.tweens.add({ targets: [dark, spot, name, sub], alpha: 0, duration: 500, onComplete: () => { dark.destroy(); spot.destroy(); name.destroy(); sub.destroy(); } });
    await wait(this, 520);
    setCamFree(this, false); // kills pan/zoom tweens and snaps exactly to the rest pose
    this.refreshEnemy();
    await wait(this, 300);
  }
  private async applyPreBoosters() {
    const made: { c: number; r: number; gem: Gem }[] = [];
    for (const b of this.preBoosters) {
      if (!economy.boosters.consume(b)) continue;
      if (b === "startLine") made.push(...this.g.board.seedSpecials(Special.Line, 2));
      else if (b === "startBomb") made.push(...this.g.board.seedSpecials(Special.Bomb, 1));
      else if (b === "extraMoves") { this.g.movesLeft += 3; this.refreshHud(); this.floatText(this.v.W - 40, this.v.top + 60, "+3", 22, 0x2a7a2a); }
    }
    for (const m of made) {
      const v = this.views.get(m.gem.id); if (!v) continue;
      this.styleGem(v);
      this.burst(this.fx.stars, 10, v.box.x, v.box.y);
      this.tweens.add({ targets: v.box, scale: 1.5, duration: 200, yoyo: true, ease: "Quad.out" });
    }
    if (made.length || this.preBoosters.length) { sfx.create(); await wait(this, 400); }
  }
  private showTutorial(title: string, body: string): Promise<void> {
    return new Promise((done) => {
      const { W, H } = this.v;
      const pw = 336, ph = 350;
      const m = modal(this, W, H, pw, ph, this.lTop);
      const { px, py } = m;
      const lumi = this.add.image(px + 46, py + 50, "hero_lumi").setDisplaySize(62, 62);
      const t = goldText(text(this, W / 2 + 28, py + 50, title, 20, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
      if (t.width > pw - 120) t.setScale((pw - 120) / t.width);
      const b = text(this, W / 2, py + 178, body, 14, { color: "#f7ead0", align: "center", wordWrap: { width: pw - 60 }, lineSpacing: 4, fontStyle: "700" });
      const ok = button(this, W / 2, py + ph - 46, 160, 46, "GOT IT", () => m.close(done), "gold", 19);
      m.c.add([lumi, t, b, ok]);
    });
  }

  private async win() {
    if (this.ended) return; this.ended = true; this.busy = true; this.stopHint(); this.setMode("none");
    sfx.win(this.isBoss); buzz([40, 60, 40]);
    const e = this.enemy;
    if (this.isBoss) {
      for (const t of e.idle) t.stop();
      this.burst(this.fx.shadow, 40, e.x, e.y); this.burst(this.fx.stars, 30, e.x, e.y); this.burst(this.fx.fire, 30, e.x, e.y);
      e.img.setTintFill(0xffffff);
      this.tweens.add({ targets: e.img, alpha: 0, scale: e.img.scale * 1.2, duration: 1000 });
      shakeCam(this, 900, 0.014);
      sfx.enemyDie();
    }
    await this.banner(this.isBoss ? this.def.boss!.name.replace(/^The /, "") + " Slain!" : "Level Complete!", this.g.movesLeft > 0 ? "Hero Finale: leftover moves become blasters!" : "", 800);
    let n = 0;
    while (this.g.movesLeft > 0 && n < 40) {
      const conv = this.g.finaleConvert(); if (!conv) break; n++;
      const v = this.views.get(conv.gem.id); if (v) { this.styleGem(v); this.tweens.add({ targets: v.box, scale: 1.4, duration: 100, yoyo: true }); }
      const p = this.pos(conv.c, conv.r);
      const zap = this.add.image(this.v.W - 40, this.v.top + 37, "glow").setDisplaySize(18, 18).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe08a); this.lFx.add(zap);
      this.tweens.add({ targets: zap, x: p.x, y: p.y, duration: 200, onComplete: () => { zap.destroy(); this.burst(this.fx.stars, 5, p.x, p.y); } });
      sfx.match(Math.min(7, 1 + (n >> 1)));
      this.refreshHud();
      await wait(this, 100);
    }
    let guard = 0;
    while (this.g.pendingSpecials().length && guard++ < 15) {
      const step = this.g.board.trigger(this.g.pendingSpecials());
      this.ended = false; await this.resolve(step, [], true); this.ended = true;
    }
    this.refreshHud();
    const stars = this.g.stars();
    let rewards = { gold: 0, xp: 0 };
    let daily: { gold: number } | null = null;
    if (this.def.id === DAILY_ID) daily = claimDaily();
    else {
      const first = !(save.stars[this.def.id] > 0);
      recordWin(this.def.id, stars, this.g.score, ALL_LEVELS[ALL_LEVELS.length - 1].id);
      rewards = levelRewards(this.def, stars, this.g.kills, first);
    }
    hooks.levelWin(this.def.id, stars);
    await wait(this, 300);
    this.resultPanel(true, stars, daily ? { gold: daily.gold, xp: 0 } : rewards);
  }
  private async lose() {
    if (this.ended) return; this.ended = true; this.busy = true; this.stopHint();
    sfx.lose(); hooks.levelLose(this.def.id);
    // MONETIZATION HOOK: hooks.canOfferContinue() would offer +5 moves here at launch (disabled now).
    this.tweens.add({ targets: this.enemy.box, y: -12, duration: 160, yoyo: true, repeat: 2 });
    await this.banner("Out of Moves", "", 700);
    this.resultPanel(false, 0, { gold: 0, xp: 0 });
  }
  private resultPanel(won: boolean, stars: number, rw: { gold: number; xp: number }) {
    const { W, H } = this.v;
    const pw = 340, ph = won ? 420 : 340;
    const m = modal(this, W, H, pw, ph, this.lTop);
    const { c, px, py } = m;
    const titleStr = won ? (this.def.id === DAILY_ID ? "Trial Complete!" : this.isBoss ? "Victory!" : "Level " + this.def.id + " Complete") : "So Close!";
    const title = goldText(text(this, W / 2, py + 46, titleStr, won ? 24 : 28, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    if (title.width > pw - 60) title.setScale((pw - 60) / title.width);
    c.add(title);
    if (won) {
      const rays = this.add.image(W / 2, py + 122, "glow").setDisplaySize(300, 200).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
      c.add(rays); this.tweens.add({ targets: rays, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
      for (let i = 0; i < 3; i++) {
        const big = i === 1; const sx = W / 2 + (i - 1) * 82, sy = py + 122 - (big ? 12 : 0); const size = big ? 84 : 66;
        c.add(this.add.image(sx, sy, "ustar_p").setDisplaySize(size, size).setTint(0x2a2238).setAlpha(0.9));
        if (i < stars) {
          const st = this.add.image(sx, sy, "ustar_p").setDisplaySize(size, size);
          const sc = st.scale; st.setScale(sc * 3.5).setAlpha(0).setAngle(-40);
          c.add(st);
          this.tweens.add({ targets: st, scale: sc, alpha: 1, angle: 0, delay: 450 + i * 380, duration: 300, ease: "Cubic.in", onComplete: () => {
            sfx.star(i); buzz(25); this.burst(this.fx.stars, 18, sx, sy); this.burst(this.fx.fire, 8, sx, sy);
            shakeCam(this, 140, 0.006);
            this.tweens.add({ targets: st, scale: sc * 1.15, duration: 90, yoyo: true });
          } });
        }
      }
      c.add(text(this, W / 2, py + 186, "SCORE", 12, { color: "#b9a2e0" }));
      const sc = goldText(text(this, W / 2, py + 214, "0", 32, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
      c.add(sc);
      this.tweens.addCounter({ from: 0, to: this.g.score, duration: 1200, ease: "Quad.out", onUpdate: (tw) => sc.setText(Math.round(tw.getValue() ?? 0).toLocaleString()) });
      // rewards
      const ry = py + 262;
      const goldIcon = this.add.image(W / 2 - 70, ry, "ustar_p").setDisplaySize(22, 22).setTint(0xffd36b);
      const goldT = text(this, W / 2 - 54, ry, "+0 gold", 15, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
      const xpT = text(this, W / 2 + 40, ry, rw.xp ? "+0 XP" : "", 15, { fontStyle: "900", color: "#b6e3ff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
      c.add([goldIcon, goldT, xpT]);
      this.time.delayedCall(1500, () => { if (rw.gold) sfx.coins(); });
      this.tweens.addCounter({ from: 0, to: 1, delay: 1500, duration: 900, onUpdate: (tw) => { const v = tw.getValue() ?? 0; goldT.setText("+" + Math.round(rw.gold * v) + " gold"); if (rw.xp) xpT.setText("+" + Math.round(rw.xp * v) + " XP"); } });
      const rank = partyRank();
      const lo = rankXp(rank), hi = rankXp(rank + 1);
      const frac = rank >= 10 ? 1 : (save.xp - lo) / (hi - lo);
      const bx = px + 50, bw = pw - 100, by = ry + 30;
      const bar = this.add.graphics(); bar.fillStyle(0x000000, 0.7).fillRoundedRect(bx, by - 5, bw, 10, 5); bar.lineStyle(1.2, GOLD, 0.9).strokeRoundedRect(bx, by - 5, bw, 10, 5);
      const fill = this.add.rectangle(bx + 1, by, 0, 7, 0x6fc6ff).setOrigin(0, 0.5);
      const rk = text(this, W / 2, by + 16, "Party Rank " + rank + (rank >= 10 ? " (max)" : ""), 11, { color: "#cbb7e8" });
      c.add([bar, fill, rk]);
      this.tweens.add({ targets: fill, width: (bw - 2) * Math.max(0, Math.min(1, frac)), delay: 1600, duration: 700, ease: "Quad.out" });
      const nextDef = this.nextLevel();
      if (nextDef) c.add(button(this, W / 2 + 72, py + ph - 52, 136, 50, "NEXT ▸", () => this.go("Map", { chapter: nextDef.chapter ?? 1, autostart: nextDef.id }), "gold", 19));
      c.add(button(this, nextDef ? W / 2 - 72 : W / 2, py + ph - 52, 124, 50, "MAP", () => this.go("Map", { chapter: this.def.chapter ?? 1 }), "purple", 18));
      if (!nextDef && this.def.id !== DAILY_ID) c.add(text(this, W / 2, py + ph - 90, "All chapters complete! More regions coming soon.", 12, { color: "#ffe7a6", wordWrap: { width: pw - 60 }, align: "center" }));
    } else {
      c.add(text(this, W / 2, py + 96, "You ran out of moves.", 15, { color: "#f7ead0" }));
      const prog = this.g.goalProgress();
      prog.forEach((gp, i) => c.add(text(this, W / 2, py + 134 + i * 24, (gp.done ? "✓ " : "✗ ") + (gp.icon === "boss" ? "Boss HP left: " + gp.left : gp.label + (gp.done ? " done" : ": " + gp.left.toLocaleString() + " to go")), 14, { color: gp.done ? "#9dffb0" : "#ffb0a0" })));
      c.add(text(this, W / 2, py + ph - 100, "Tip: level up heroes and bring boosters!", 12, { color: "#cbb7e8" }));
      c.add(button(this, W / 2 + 72, py + ph - 52, 136, 50, "RETRY", () => this.go("Map", { chapter: this.def.chapter ?? 1, autostart: this.def.id }), "gold", 19));
      c.add(button(this, W / 2 - 72, py + ph - 52, 124, 50, "MAP", () => this.go("Map", { chapter: this.def.chapter ?? 1 }), "purple", 18));
    }
  }
  private nextLevel(): LevelDef | undefined {
    if (this.def.id === DAILY_ID) return undefined;
    const i = ALL_LEVELS.findIndex((l) => l.id === this.def.id);
    return ALL_LEVELS[i + 1];
  }
  private go(scene: string, data?: object) {
    stopCamFx(this); setCamFree(this, true);
    this.tweens.add({ targets: this.cameras.main, zoom: this.cameras.main.zoom * 1.05, duration: 300, ease: "Sine.easeIn" });
    this.cameras.main.fadeOut(300, 5, 3, 12);
    this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start(scene, data));
  }
  private openMenu() {
    if (this.ended) return;
    const wasBusy = this.busy; this.busy = true;
    const { W, H } = this.v;
    const pw = 290, ph = 340;
    const m = modal(this, W, H, pw, ph, this.lTop);
    const { c, py } = m;
    const t = goldText(text(this, W / 2, py + 46, "Paused", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    c.add(t);
    const close = () => m.close(() => { this.busy = wasBusy; this.resetIdle(); });
    c.add(button(this, W / 2, py + 104, 210, 46, "RESUME", close, "gold", 18));
    c.add(button(this, W / 2, py + 160, 210, 46, "SETTINGS", () => openSettings(this, W, H, { layer: this.lTop }), "purple", 17));
    c.add(button(this, W / 2, py + 216, 210, 46, "RESTART", () => this.go("Level", { id: this.def.id }), "purple", 17));
    c.add(button(this, W / 2, py + 272, 210, 46, "WORLD MAP", () => this.go("Map", { chapter: this.def.chapter ?? 1 }), "purple", 17));
  }
}
