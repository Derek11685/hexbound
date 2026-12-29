import Phaser from "phaser";
import { setupView, text, goldText, View, tween, wait, buzz, shakeCam, punchCam, setCamFree, setCamRest, settleCam, camRest, camBusy, stopCamFx, goScene } from "../ui/view";
import { openSettings } from "../ui/settings";
import { panel, button, iconButton, drawPause, modal, ornateFrame, innerCard, GOLD, circleTexture } from "../ui/widgets";
import { addJaggedIceTrim, addRaggedWebTrim } from "../ui/frameTrim";
import { alignInk, inkHeight, inkWidth, stackRows, modalWell, alignContainerText, distributeRows } from "../ui/textAlign";
import { GEM_PAL } from "../ui/textures";
import { sfx } from "../audio/sfx";
import { save, persist, recordWin, flushSave, beginPreviewSave, endPreviewSave, betaMap } from "../meta/save";
import { canStartLevel, consumeLife, getLives } from "../meta/lives";
import { AdService } from "../services/ads";
import { openLivesModal } from "../ui/livesModal";

import { hooks, economy, BoosterId } from "../meta/economy";
import { levelById, chapterOf, ALL_LEVELS, levelRewards, partyRank, BOOSTERS, IN_BOOSTERS, DAILY_ID, claimDaily, rankXp, CHAPTER_STYLE } from "../meta/progression";
import { relicMods, relicByBoss, claimRelic } from "../meta/relics";
import { monsterBonus } from "../engine/monsterBonus";
import { Game, HEROES, CHARGE_MAX, ENEMIES, heroPower, AfterMove, BossAttack, HERO_UNLOCK } from "../engine/game";
import { StepResult, GravityResult, Blast } from "../engine/board";
import { makeRng } from "../engine/rng";
import { Gem, LevelDef, Pos, Special, key, COLORS, COLOR_ELEMENT, BossPhase } from "../engine/types";
import { hexPixel, axisAngle, hexDist, RING, step as hexStep } from "../engine/hex";

const SQ3 = Math.sqrt(3);
const HERO_KEYS = ["hero_aldric", "hero_lumi", "hero_borin", "hero_valka"];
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
  web: { title: "Spider Webs", body: "Webs trap a gem: it can't be swapped and won't fall.\n\nMatch right next to a web (or match the trapped gem, or blast it) to tear the web away. Clear every web to win!" },
  cocoon: { title: "Silk Cocoons", body: "Cocoons block the board, but something good is wrapped inside.\n\nMatch next to a cocoon or blast it and it bursts open, dropping a free Line Blaster or Bomb!" },
  widow: { title: "Widow of the Webwood", body: "The Widow hates fire: Ruby matches burn her badly.\n\nEvery few turns she spins webs over your gems. Below half health she enters a Brood Frenzy and spins faster. Tear webs by matching beside them." },
  rotor: { title: "Hex Rotors", body: "A brass gear sits under some gems. After every move, the six gems around its hub turn one step around the ring.\n\nWatch the ring and plan matches for where the gems will land!" },
  armor: { title: "Armored Plates", body: "Riveted plates block the board.\n\nMatches next to a plate dent it (two hits to break). Any special blast or hero spell breaks a plate outright!" },
  golem: { title: "The Clockwork Golem", body: "The Golem's armor shrugs off plain matches (only a third of the damage gets through).\n\nHit it with a special gem or a hero spell to pry its plates open, then pile on damage while they're open! Sapphire frost hurts it most." },
  swamp: { title: "Swamp Water", body: "Swamp water drowns a gem so it can't be moved or matched.\n\nAfter every move where you don't clear water, it spreads to a neighbour. Match right next to it, or blast it, to drain it. Drain it all to win!" },
  bogbomb: { title: "Bog Bombs", body: "Bog bombs count down with every move. If one reaches zero it bursts and costs you 5 moves!\n\nMatch the gem to defuse it for bonus points." },
  witch: { title: "Morwenna the Bog Witch", body: "Morwenna fears nature: Emerald matches hurt her most.\n\nShe plants bog bombs, and as she weakens she swaps where the portals lead and makes the swamp rise. Defuse bombs fast!" },
  // ---- v0.8: chapters 6-8 ----
  sand: { title: "Sand Drifts", body: "Desert sand piles up in drifts that bury gems.\n\nAfter every move where you don't clear a drift, the sand creeps over a neighbouring gem. Match right next to a drift, or blast it, to sweep it away. Clear every drift to win!" },
  golden: { title: "Golden Gems", body: "Some gems glitter with real gold.\n\nMatch a Golden Gem to collect it: each one pays bonus gold after the level, and some levels ask you to collect them." },
  sphinx: { title: "The Sand Sphinx", body: "The Sphinx guards the pyramid, and Sapphire water hurts it most.\n\nEvery few turns it buries gems in sand drifts. As it weakens it calls a sandstorm and turns gems to stone. Keep the board clear!" },
  current: { title: "Tidal Currents", body: "Glowing arrows mark a current. After every move, the gems in that row drift one cell along the tide (the last one wraps around to the start).\n\nPlan your matches for where the gems will land!" },
  coral: { title: "Coral Reefs", body: "Coral grows over the board like stone.\n\nMake matches right next to it, or blast it, to break it. Thick coral takes two hits." },
  lantern: { title: "Sea Lanterns", body: "Glowing Sea Lanterns drift among your gems.\n\nMatch a lantern with gems of its colour to collect it. Collect the number the level asks for to win!" },
  kraken: { title: "The Kraken Queen", body: "The Queen of the drowned city hates Gold lightning: Gold matches shock her most.\n\nShe grows coral over your gems, then fills the board with ink bombs. Defuse them before they burst!" },
  cloud: { title: "Storm Clouds", body: "Storm clouds hide the colour of the gem underneath. The gem still swaps and matches as normal.\n\nMatch the hidden gem, match right next to the cloud, or blast it, to blow the cloud away. Clear every cloud to win!" },
  mimic: { title: "Mimic Gems", body: "Mimic gems have a swirling rune. After every move they change to a different colour (never into a ready-made match).\n\nMatch them before they shift!" },
  lich: { title: "The Storm Lich", body: "The Lich rules the storm, and Emerald nature hurts him most.\n\nHe smothers your gems in storm clouds, then strikes with lightning and rune bombs. Blasts clear clouds fast!" },
  wyrm: { title: "The Frost Wyrm", body: "The Wyrm of Frostfang hates fire: Ruby matches burn it badly.\n\nEvery few turns it breathes frost and turns gems to stone. Freeze its breath with Glacier Cleave." },
};

interface GemView { box: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; glow?: Phaser.GameObjects.Image; badge?: Phaser.GameObjects.Container; kindFx?: Phaser.GameObjects.Container; gem: Gem; }
interface HeroCard { box: Phaser.GameObjects.Container; fill: Phaser.GameObjects.Rectangle; fillHi?: Phaser.GameObjects.Rectangle; glow: Phaser.GameObjects.Image; aura: Phaser.GameObjects.Image; por: Phaser.GameObjects.Image; tap: Phaser.GameObjects.Text; ready: boolean; w: number; h: number; barW: number; baseY: number; cx: number; }

export class LevelScene extends Phaser.Scene {
  private def!: LevelDef;
  private betaPreview = false;
  private enemyInfoY = 0;
  private dragon?: {
    rig: Phaser.GameObjects.Container;
    parts: Phaser.GameObjects.Image[];
    wings: Phaser.GameObjects.Image[];
    eyes: Phaser.GameObjects.Image[];
    aura: Phaser.GameObjects.Image;
    shadow: Phaser.GameObjects.Image;
    base: number; x: number; y: number; top: number; bottom: number;
    time: number; particleTime: number;
    attack: number; hit: number; hitDir: number; death: number;
    dead: boolean; flash: number; frozen: number;
  };
  private monsterCallout?: Phaser.GameObjects.Container;
  private monsterBonusState?: { count: number; phase: "in" | "hold" | "out"; elapsed: number; from: number };
  private pendingMonsterKills = 0;
  private monsterBonusLastFrame?: number;
  private pendingMinion?: Phaser.Time.TimerEvent;
  private minionEntering = false;
  private minionAttacking = false;
  private enemyTintVersion = 0;
  private g!: Game;
  private v!: View;
  private S = 28; private ox = 0; private oy = 0;
  private views = new Map<number, GemView>();
  private iceV = new Map<number, Phaser.GameObjects.Image>();
  private stoneV = new Map<number, Phaser.GameObjects.Image>();
  private chainV = new Map<number, Phaser.GameObjects.Image>();
  private corruptV = new Map<number, Phaser.GameObjects.Container>();
  private webV = new Map<number, Phaser.GameObjects.Image>();
  private cocoonV = new Map<number, Phaser.GameObjects.Image>();
  private armorV = new Map<number, Phaser.GameObjects.Image>();
  private swampV = new Map<number, Phaser.GameObjects.Container>();
  private gearV: { hub: Pos; img: Phaser.GameObjects.Image }[] = [];
  private portalV: Phaser.GameObjects.GameObject[] = [];
  private movesPos = { x: 0, y: 0 };
  private lBg!: Phaser.GameObjects.Layer; private lSlots!: Phaser.GameObjects.Layer; private lIce!: Phaser.GameObjects.Layer; private lGems!: Phaser.GameObjects.Layer; private lOver!: Phaser.GameObjects.Layer; private lFx!: Phaser.GameObjects.Layer; private lUi!: Phaser.GameObjects.Layer; private lTop!: Phaser.GameObjects.Layer;
  busy = true;
  private ended = false;
  private continueCount = 0;
  private adContinueUsed = false;
  private winExtra: { relic?: string; hero?: string } = {};
  /** map-replay-scroll: true only when this win pushed save.unlocked past a brand-new highest level */
  private advancedFrontier = false;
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
  /** v0.8: hero index (into HEROES) in each of the three party slots */
  private party: number[] = [0, 1, 2];
  private cloudV = new Map<number, Phaser.GameObjects.Container>();
  private currentV: Phaser.GameObjects.GameObject[] = [];

  constructor() { super("Level"); }
  init(data: { id: number; boosters?: BoosterId[]; betaPreview?: boolean }) {
    endPreviewSave();
    this.def = levelById(data.id ?? 1) ?? ALL_LEVELS[0];
    // Keep a restarted preview a preview even if Beta Mode was switched off during the run.
    this.betaPreview = this.def.id !== DAILY_ID && this.def.id > save.unlocked && (!!save.betaUnlimitedLives || !!data.betaPreview);
    if (this.betaPreview) {
      beginPreviewSave();
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, endPreviewSave);
    }
    this.preBoosters = data.boosters ?? [];
    this.views = new Map(); this.iceV = new Map(); this.stoneV = new Map(); this.chainV = new Map(); this.corruptV = new Map(); this.webV = new Map(); this.cocoonV = new Map(); this.armorV = new Map(); this.swampV = new Map(); this.gearV = []; this.portalV = [];
    this.heroes = []; this.fx = {}; this.colorFx = []; this.hud = {}; this.busy = true; this.ended = false; this.selected = null; this.shownScore = 0; this.hintTweens = [];
    this.mode = "none"; this.boosterBtns = {}; this.modeText = undefined;
    this.dragon = undefined; this.monsterCallout = undefined; this.monsterBonusState = undefined; this.pendingMonsterKills = 0; this.monsterBonusLastFrame = undefined; this.pendingMinion = undefined; this.minionEntering = false; this.minionAttacking = false; this.enemyTintVersion = 0;
    this.party = (save.party ?? [0, 1, 2]).slice(0, 3); this.cloudV = new Map(); this.currentV = []; this.winExtra = {}; this.advancedFrontier = false;
  }

  get isBoss() { return !!this.def.boss; }
  private get unifiedDragon() { return this.isBoss && (this.def.boss?.art ?? "boss_dragon") === "boss_dragon" && this.textures.exists("arena_boss_ch1") && this.textures.exists("boss_shadow_dragon"); }

  /** Soft light over the painted dragon; the unified arena itself remains opaque and full-bleed. */
  private dragonGlow(color: number, alpha = 0.32, duration = 260) {
    const e = this.enemy;
    if (!e) return;
    const glow = this.add.image(e.x, e.y + 8, "glow").setDisplaySize(210, 130).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha);
    e.box.add(glow);
    this.tweens.add({ targets: glow, alpha: 0, duration, ease: "Quad.out", onComplete: () => glow.destroy() });
  }

  create() {
    // se-compact-scale-v12: on short/compact screens (e.g. iPhone SE 375x667, rawH ~694), zoom out the
    // entire gameplay layout proportionally so H >= 800 design units, giving the monster clearing the same
    // generous room as modern tall iPhones while full-bleed scenery fills the extra horizontal margin.
    // Tall iPhones (Pro Max rawH ~845, iPhone 15/16 rawH ~846) are completely untouched.
    this.v = setupView(this, 0, 800);
    const { W, H } = this.v;
    this.g = new Game(this.def, makeRng((Date.now() ^ (this.def.id * 7919)) >>> 0), this.party.map((h) => save.heroLevels[h] ?? 1), this.party, this.def.id === DAILY_ID ? {} : relicMods.party());
    if (this.def.id !== DAILY_ID) this.g.movesLeft += relicMods.extraMoves(!!this.def.boss);
    hooks.levelStart(this.def.id);
    const ch = chapterOf(this.def);
    sfx.musicFor(ch.id, this.isBoss ? "boss" : "battle");

    this.lBg = this.add.layer(); this.lSlots = this.add.layer(); this.lIce = this.add.layer(); this.lGems = this.add.layer(); this.lOver = this.add.layer(); this.lFx = this.add.layer(); this.lUi = this.add.layer(); this.lTop = this.add.layer();

    // ----- layout -----
    // margin grid: 8 units at the sides; top HUD, enemy zone, board, hero cards; everything inside the safe area
    const top = this.v.top + 6;
    const barH = 58;
    const compact = H < 720;
    const tall = H >= 800;
    // gameplay-polish-v10: bigger hero cards (Derek: "bigger hero cards")
    const heroH = compact ? 112 : tall ? 128 : 122;
    // hero cards sit fully above the home indicator (safeArea() trims 10 off the real inset; add it back here)
    const bottomY = H - (this.v.bottom > 0 ? this.v.bottom + 10 : 10) - 4;
    const heroTop = bottomY - heroH;
    const statusH = compact ? 32 : 34;
    const rim = 13;
    const b = this.g.board;
    const span = 1.5 * (b.cols - 1) + 2;
    // gameplay-polish-v10: the 7-row board is sized by WIDTH so the carved stone frame fills ~94% of the
    // viewport width (Derek: "the gems and board fill up the whole area below"). The monster clearing above
    // takes whatever vertical room is left, so it becomes slightly more compact instead of the board shrinking.
    const framePad = 2 * rim + 12; // stone frame + breathing room added around the gem area
    const sFill = (W * 0.94 - framePad) / span;
    const sWidth = (W - 2 * rim - 10) / span; // never let the frame touch the screen edges
    // keep a minimum grounded clearing for the monster on short screens
    const minArena = compact ? 100 : tall ? 132 : 120;
    const minBoardTop = top + barH + minArena + statusH;
    const gapBelow = 6; // gap between the board frame bottom and the hero cards
    const maxFrameH = heroTop - gapBelow - minBoardTop;
    const sHeight = (maxFrameH - framePad) / (SQ3 * (b.rows + 0.5));
    const S = Math.max(12, Math.min(32, sFill, sWidth, sHeight));
    this.S = S;
    const bw = S * span, bh = S * SQ3 * (b.rows + 0.5);
    const frameH = bh + framePad;
    // anchor the board frame just above the hero cards
    const frameTop = heroTop - gapBelow - frameH;
    this.ox = (W - bw) / 2 + S;
    this.oy = frameTop + rim + 6 + (SQ3 / 2) * S;
    this.boardRect = { x: (W - bw) / 2 - rim - 6, y: frameTop, w: bw + framePad, h: frameH };
    const boardTop = frameTop;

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
    (window as any).__openContinue = () => { this.ended = true; this.busy = true; this.openContinueModal(); };

    this.cameras.main.fadeIn(400, 5, 3, 12);
    this.intro();
  }

  // ================= building =================
  private pos(c: number, r: number) { const p = hexPixel(c, r, this.S); return { x: this.ox + p.x, y: this.oy + p.y }; }

  private buildBackground(bgKey: string) {
    const { W, H } = this.v;
    const bx = this.v.bleedX ?? 0;
    const fullW = W + 2 * bx;
    const k = this.unifiedDragon ? "arena_forest" : this.isBoss ? (this.def.boss?.bg ?? (this.def.boss?.art === "boss_wyrm" ? "frost_bg" : "level_bg")) : bgKey;
    // Lower full-screen backdrop (behind the board and hero cards)
    const bg = this.add.image(W / 2, H / 2, k);
    bg.setScale(Math.max(fullW / bg.width, H / bg.height) * 1.04);
    this.lBg.add(bg);
    const lowerShade = this.add.rectangle(W / 2, H * 0.72, fullW, H * 0.62, 0x070411, 0.36);
    this.lBg.add(lowerShade);

    // gameplay-redesign-v3: dedicated grounded scenic battle arena in the upper stage so the clearing floor/path
    // sits directly beneath the monster's feet (just above the nameplate/HP divider row), matching Reference 1!
    const arenaH = this.boardRect.y + 4;
    const useForestArena = !this.isBoss && k === "forest_bg2" && this.textures.exists("arena_forest");
    const arenaKey = useForestArena ? "arena_forest" : k;
    const arenaImg = this.add.image(W / 2, arenaH + (useForestArena ? 18 : 42), arenaKey).setOrigin(0.5, 1);
    const aScale = useForestArena
      ? Math.max(fullW / arenaImg.width, (arenaH + 22) / arenaImg.height)
      : Math.max(fullW / arenaImg.width, (arenaH + 46) / arenaImg.height);
    arenaImg.setScale(aScale);
    const arenaMaskG = this.make.graphics({}, false);
    arenaMaskG.fillStyle(0xffffff).fillRect(-bx, 0, fullW, arenaH);
    arenaImg.setMask(arenaMaskG.createGeometryMask());
    this.lBg.add(arenaImg);

    // Soft atmospheric ground-edge transition right behind the nameplate/HP divider row
    const edgeGrad = this.add.graphics();
    edgeGrad.fillGradientStyle(0x070411, 0x070411, 0x070411, 0x070411, 0, 0, 0.82, 0.82);
    edgeGrad.fillRect(-bx, arenaH - 26, fullW, 28);
    this.lBg.add(edgeGrad);

    // drifting motes for depth
    const motes = this.add.particles(0, 0, "spark", { x: { min: -bx, max: W + bx }, y: { min: 0, max: H }, lifespan: 5000, speedY: { min: -12, max: -4 }, speedX: { min: -6, max: 6 }, scale: { start: 0.25, end: 0 }, alpha: { start: 0.6, end: 0 }, frequency: 260, blendMode: "ADD", tint: (CHAPTER_STYLE[this.def.chapter ?? 1] ?? CHAPTER_STYLE[1]).levelMotes });
    this.lBg.add(motes);
    const vig = this.add.image(W / 2, H / 2, "vignette").setDisplaySize(fullW * 1.1, H * 1.06).setAlpha(0.75);
    if (this.unifiedDragon) vig.setAlpha(0.4);
    this.lBg.add(vig);
  }

  /** gameplay-redesign-v4: weathered dark-fantasy carved stone tablet frame (charcoal/slate rock, bevels, grain,
   *  cracks, recessed engraved pale-slate runes, inset cyan crystal diamonds) replacing the neon-blue rune border. */
  /** hud-stone-polish-v11: weathered, worn-down ancient dark-fantasy stone frame — chipped eroded blocks,
   *  deep cracks & pits, moss / lichen and arcane patina in the crevices, sculpted 3D bevels, aged etched runes
   *  with a faint arcane glimmer, and worn tarnished-bronze / dark-iron corner clasps with rivets. */
  private buildTablet() {
    const r = this.boardRect, PX = 4;
    const cw = Math.round(r.w * PX), chh = Math.round(r.h * PX);
    const keyT = "stoneframe_worn11_" + cw + "x" + chh;
    if (!this.textures.exists(keyT)) {
      const tex = this.textures.createCanvas(keyT, cw, chh)!;
      const ctx = tex.getContext();
      ctx.scale(PX, PX);
      const W = cw / PX, H = chh / PX;
      let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const CH = 16;      // outer chamfer
      const FI = 15;      // inner floor inset (frame thickness)
      const FI_CH = 7;
      const outer = (inset: number) => {
        const k = Math.max(2, CH - inset * 0.6), x0 = inset, y0 = inset, x1 = W - inset, y1 = H - inset;
        ctx.beginPath();
        ctx.moveTo(x0 + k, y0); ctx.lineTo(x1 - k, y0); ctx.lineTo(x1, y0 + k); ctx.lineTo(x1, y1 - k);
        ctx.lineTo(x1 - k, y1); ctx.lineTo(x0 + k, y1); ctx.lineTo(x0, y1 - k); ctx.lineTo(x0, y0 + k); ctx.closePath();
      };
      const inner = (inset: number) => {
        const k = FI_CH, x0 = FI - inset, y0 = FI - inset, x1 = W - FI + inset, y1 = H - FI + inset;
        ctx.moveTo(x0 + k, y0); ctx.lineTo(x1 - k, y0); ctx.lineTo(x1, y0 + k); ctx.lineTo(x1, y1 - k);
        ctx.lineTo(x1 - k, y1); ctx.lineTo(x0 + k, y1); ctx.lineTo(x0, y1 - k); ctx.lineTo(x0, y0 + k); ctx.closePath();
      };
      const bandPoint = (m = 1) => {
        const side = Math.floor(rnd() * 4);
        if (side === 0) return { x: 18 + rnd() * (W - 36), y: m + rnd() * (FI - 2 * m) };
        if (side === 1) return { x: 18 + rnd() * (W - 36), y: H - FI + m + rnd() * (FI - 2 * m) };
        if (side === 2) return { x: m + rnd() * (FI - 2 * m), y: 18 + rnd() * (H - 36) };
        return { x: W - FI + m + rnd() * (FI - 2 * m), y: 18 + rnd() * (H - 36) };
      };
      // 1) aged stone body: darker, warmer charcoal slate
      ctx.save();
      outer(0); inner(0);
      ctx.clip("evenodd");
      const base = ctx.createLinearGradient(0, 0, W * 0.6, H);
      base.addColorStop(0, "#565a63"); base.addColorStop(0.35, "#42454e"); base.addColorStop(0.7, "#363841"); base.addColorStop(1, "#282a31");
      ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
      // large uneven tonal patches (centuries of uneven wear)
      for (let i = 0; i < 70; i++) {
        const p = bandPoint(-6), rr = 8 + rnd() * 22;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
        const k = rnd();
        g.addColorStop(0, k < 0.45 ? "rgba(10,10,14,0.34)" : k < 0.75 ? "rgba(120,118,112,0.13)" : "rgba(58,52,44,0.30)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill();
      }
      // coarse stone grain
      for (let i = 0; i < 4200; i++) {
        const x = rnd() * W, y = rnd() * H, s = 0.4 + rnd() * 1.3;
        ctx.fillStyle = rnd() < 0.45 ? "rgba(225,222,210," + (0.03 + rnd() * 0.07) + ")" : "rgba(0,0,0," + (0.08 + rnd() * 0.16) + ")";
        ctx.fillRect(x, y, s, s * (0.6 + rnd() * 0.8));
      }
      // pits: small eroded holes with a lit lower lip
      for (let i = 0; i < 220; i++) {
        const p = bandPoint(1.5), rr = 0.5 + rnd() * 1.3;
        ctx.fillStyle = "rgba(6,6,9," + (0.45 + rnd() * 0.35) + ")"; ctx.beginPath(); ctx.ellipse(p.x, p.y, rr, rr * 0.8, rnd() * 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(200,198,190,0.22)"; ctx.beginPath(); ctx.ellipse(p.x + 0.3, p.y + rr * 0.8, rr * 0.8, rr * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      }
      // block joints: worn, slightly wandering seams across the frame, with chipped edges
      const joint = (x1: number, y1: number, x2: number, y2: number) => {
        ctx.lineWidth = 1.3; ctx.strokeStyle = "rgba(0,0,0,0.72)"; ctx.beginPath(); ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo((x1 + x2) / 2 + (rnd() - 0.5) * 2.2, (y1 + y2) / 2 + (rnd() - 0.5) * 2.2, x2, y2); ctx.stroke();
        ctx.lineWidth = 0.7; ctx.strokeStyle = "rgba(200,198,190,0.20)"; ctx.beginPath(); ctx.moveTo(x1 + 1.0, y1 + 0.9); ctx.lineTo(x2 + 1.0, y2 + 0.9); ctx.stroke();
        for (let k = 0; k < 3; k++) { const t = 0.15 + rnd() * 0.7; ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.beginPath(); ctx.arc(x1 + (x2 - x1) * t + (rnd() - 0.5) * 1.5, y1 + (y2 - y1) * t, 0.6 + rnd() * 0.7, 0, Math.PI * 2); ctx.fill(); }
      };
      for (let x = 34; x < W - 30; x += 40 + rnd() * 18) { if (Math.abs(x - W / 2) < 16) continue; joint(x, 0.5, x + (rnd() - 0.5) * 3, FI - 0.5); }
      for (let x = 40; x < W - 30; x += 42 + rnd() * 18) { if (Math.abs(x + 20 - W / 2) < 16) continue; joint(x + 20, H - FI + 0.5, x + 20 + (rnd() - 0.5) * 3, H - 0.5); }
      for (let y = 34; y < H - 30; y += 42 + rnd() * 18) { if (Math.abs(y - H / 2) < 16) continue; joint(0.5, y, FI - 0.5, y + (rnd() - 0.5) * 3); }
      for (let y = 40; y < H - 30; y += 44 + rnd() * 18) { if (Math.abs(y + 18 - H / 2) < 16) continue; joint(W - FI + 0.5, y + 18, W - 0.5, y + 18 + (rnd() - 0.5) * 3); }
      // deep branching cracks
      ctx.lineCap = "round";
      for (let i = 0; i < 48; i++) {
        const p = bandPoint(0.5); let cx = p.x, cy = p.y;
        const pts: [number, number][] = [[cx, cy]];
        for (let s = 0; s < 3 + Math.floor(rnd() * 3); s++) { cx += (rnd() - 0.5) * 8; cy += (rnd() - 0.5) * 6; pts.push([cx, cy]); }
        ctx.lineWidth = 1.3; ctx.strokeStyle = "rgba(0,0,0,0.88)";
        ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        ctx.lineWidth = 0.5; ctx.strokeStyle = "rgba(190,188,180,0.22)";
        ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x + 0.6, y + 0.6) : ctx.moveTo(x + 0.6, y + 0.6))); ctx.stroke();
        if (rnd() < 0.6 && pts.length > 2) {
          const [bx, by] = pts[1 + Math.floor(rnd() * (pts.length - 2))];
          ctx.lineWidth = 0.7; ctx.strokeStyle = "rgba(0,0,0,0.7)";
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + (rnd() - 0.5) * 7, by + (rnd() - 0.5) * 7); ctx.stroke();
        }
      }
      // moss & lichen patches creeping in the crevices and along the edges
      for (let i = 0; i < 80; i++) {
        const edge = rnd();
        let p = bandPoint(0);
        if (edge < 0.5) {
          const side = Math.floor(rnd() * 4);
          if (side === 0) p = { x: 20 + rnd() * (W - 40), y: rnd() < 0.5 ? 1 + rnd() * 2.5 : FI - 1 - rnd() * 2.5 };
          else if (side === 1) p = { x: 20 + rnd() * (W - 40), y: rnd() < 0.5 ? H - 1 - rnd() * 2.5 : H - FI + 1 + rnd() * 2.5 };
          else if (side === 2) p = { x: rnd() < 0.5 ? 1 + rnd() * 2.5 : FI - 1 - rnd() * 2.5, y: 20 + rnd() * (H - 40) };
          else p = { x: rnd() < 0.5 ? W - 1 - rnd() * 2.5 : W - FI + 1 + rnd() * 2.5, y: 20 + rnd() * (H - 40) };
        }
        const n = 4 + Math.floor(rnd() * 6);
        for (let k = 0; k < n; k++) {
          const ox = (rnd() - 0.5) * 9, oy = (rnd() - 0.5) * 4.5, rr = 0.8 + rnd() * 1.9;
          const g = ctx.createRadialGradient(p.x + ox, p.y + oy, 0, p.x + ox, p.y + oy, rr);
          const tone = rnd();
          g.addColorStop(0, tone < 0.55 ? "rgba(66,100,42," + (0.6 + rnd() * 0.3) + ")" : tone < 0.85 ? "rgba(96,112,58," + (0.35 + rnd() * 0.25) + ")" : "rgba(120,128,104," + (0.30 + rnd() * 0.2) + ")");
          g.addColorStop(1, "rgba(40,60,30,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, rr, 0, Math.PI * 2); ctx.fill();
        }
      }
      // faint arcane patina stains (dark violet) in worn hollows
      for (let i = 0; i < 18; i++) {
        const p = bandPoint(2), rr = 3 + rnd() * 6;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
        g.addColorStop(0, "rgba(70,40,110,0.26)"); g.addColorStop(1, "rgba(70,40,110,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill();
      }
      // 2) aged etched runes: deep dark groove, worn pale lip, faint cold arcane glimmer inside the carving
      const gh = 3.9, step = 12;
      const glyph = (x: number, y: number, rot: number, col: string, dx: number, dy: number, lw = 0.95) => {
        ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(rot);
        ctx.beginPath();
        const k = Math.floor(rnd() * 7);
        if (k === 0) { ctx.moveTo(-gh * 0.5, -gh); ctx.lineTo(0, gh); ctx.lineTo(gh * 0.5, -gh); }
        else if (k === 1) { ctx.moveTo(0, -gh); ctx.lineTo(0, gh); ctx.moveTo(0, -gh * 0.3); ctx.lineTo(gh * 0.6, -gh); ctx.moveTo(0, gh * 0.2); ctx.lineTo(gh * 0.6, -gh * 0.4); }
        else if (k === 2) { ctx.moveTo(-gh * 0.6, -gh * 0.6); ctx.lineTo(gh * 0.6, gh * 0.6); ctx.moveTo(gh * 0.6, -gh * 0.6); ctx.lineTo(-gh * 0.6, gh * 0.6); }
        else if (k === 3) { ctx.moveTo(0, -gh); ctx.lineTo(gh * 0.7, 0); ctx.lineTo(0, gh); ctx.lineTo(-gh * 0.7, 0); ctx.closePath(); }
        else if (k === 4) { ctx.moveTo(-gh * 0.5, gh); ctx.lineTo(-gh * 0.5, -gh); ctx.lineTo(gh * 0.5, -gh * 0.3); ctx.lineTo(-gh * 0.5, gh * 0.2); }
        else if (k === 5) { ctx.moveTo(-gh * 0.7, gh * 0.6); ctx.lineTo(0, -gh * 0.6); ctx.lineTo(gh * 0.7, gh * 0.6); ctx.moveTo(0, -gh); ctx.lineTo(0, gh); }
        else { ctx.moveTo(-gh * 0.6, -gh); ctx.lineTo(gh * 0.6, -gh); ctx.moveTo(0, -gh); ctx.lineTo(0, gh); ctx.moveTo(-gh * 0.4, gh); ctx.lineTo(gh * 0.4, gh); }
        ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke(); ctx.restore();
      };
      const RI = 7.6; // rune band centre inset from the outer edge
      const spots: [number, number, number][] = [];
      for (let x = CH + 10; x < W - CH - 10; x += step) { if (Math.abs(x - W / 2) < 15) continue; spots.push([x, RI, 0], [x, H - RI, Math.PI]); }
      for (let y = CH + 10; y < H - CH - 10; y += step) { if (Math.abs(y - H / 2) < 15) continue; spots.push([RI, y, -Math.PI / 2], [W - RI, y, Math.PI / 2]); }
      ctx.lineJoin = "round";
      for (const [x, y] of spots) { const g = ctx.createRadialGradient(x, y, 0, x, y, 5.5); g.addColorStop(0, "rgba(0,0,0,0.22)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill(); }
      seed = 5; for (const [x, y, rot] of spots) glyph(x, y, rot, "rgba(214,208,192,0.42)", 0.7, 0.75);
      seed = 5; for (const [x, y, rot] of spots) glyph(x, y, rot, "rgba(4,4,8,0.88)", 0, 0, 1.25);
      seed = 5; for (const [x, y, rot] of spots) { const fade = 0.45 + rnd() * 0.4; glyph(x, y, rot, "rgba(120,190,215," + (fade * 0.55) + ")", 0.1, 0.1, 0.7); }
      ctx.restore();

      // 3) sculpted bevels
      ctx.save();
      outer(0); inner(0); ctx.clip("evenodd");
      const dir = ctx.createLinearGradient(0, 0, W, H);
      dir.addColorStop(0, "rgba(255,250,235,0.10)"); dir.addColorStop(0.5, "rgba(0,0,0,0)"); dir.addColorStop(1, "rgba(0,0,0,0.28)");
      ctx.fillStyle = dir; ctx.fillRect(0, 0, W, H);
      outer(1.0); ctx.lineWidth = 1.8; ctx.strokeStyle = "rgba(206,202,190,0.55)"; ctx.stroke();
      outer(2.8); ctx.lineWidth = 0.8; ctx.strokeStyle = "rgba(206,202,190,0.18)"; ctx.stroke();
      outer(0.4); ctx.lineWidth = 1.1; ctx.strokeStyle = "rgba(3,3,6,0.95)"; ctx.stroke();
      ctx.beginPath(); inner(-1.8); ctx.lineWidth = 1.0; ctx.strokeStyle = "rgba(200,196,184,0.22)"; ctx.stroke();
      ctx.beginPath(); inner(0.7); ctx.lineWidth = 1.8; ctx.strokeStyle = "rgba(0,0,0,0.82)"; ctx.stroke();
      ctx.restore();

      // 3b) chipped, eroded edges: irregular dark bites with a lit fracture lip
      ctx.save();
      const chip = (x: number, y: number, nx: number, ny: number, size: number) => {
        ctx.beginPath();
        const tx = -ny, ty = nx;
        ctx.moveTo(x - tx * size, y - ty * size);
        ctx.lineTo(x - tx * size * 0.45 + nx * size * (0.5 + rnd() * 0.5), y - ty * size * 0.45 + ny * size * (0.5 + rnd() * 0.5));
        ctx.lineTo(x + tx * size * 0.2 + nx * size * (0.6 + rnd() * 0.6), y + ty * size * 0.2 + ny * size * (0.6 + rnd() * 0.6));
        ctx.lineTo(x + tx * size * (0.7 + rnd() * 0.4), y + ty * size * (0.7 + rnd() * 0.4));
        ctx.closePath();
        ctx.fillStyle = "rgba(5,5,9,0.82)"; ctx.fill();
        ctx.lineWidth = 0.6; ctx.strokeStyle = "rgba(205,200,186,0.38)"; ctx.stroke();
      };
      for (let i = 0; i < 40; i++) {
        const side = Math.floor(rnd() * 4), t = 0.08 + rnd() * 0.84, size = 1.4 + rnd() * 2.4;
        if (side === 0) { const x = W * t; if (Math.abs(x - W / 2) < 14) continue; chip(x, 0, 0, 1, size); }
        else if (side === 1) { const x = W * t; if (Math.abs(x - W / 2) < 14) continue; chip(x, H, 0, -1, size); }
        else if (side === 2) { const y = H * t; if (Math.abs(y - H / 2) < 14) continue; chip(0, y, 1, 0, size); }
        else { const y = H * t; if (Math.abs(y - H / 2) < 14) continue; chip(W, y, -1, 0, size); }
      }
      for (let i = 0; i < 22; i++) {
        const side = Math.floor(rnd() * 4), t = 0.08 + rnd() * 0.84, size = 1.0 + rnd() * 1.6;
        if (side === 0) { const x = FI + (W - 2 * FI) * t; if (Math.abs(x - W / 2) < 14) continue; chip(x, FI, 0, -1, size); }
        else if (side === 1) { const x = FI + (W - 2 * FI) * t; if (Math.abs(x - W / 2) < 14) continue; chip(x, H - FI, 0, 1, size); }
        else if (side === 2) { const y = FI + (H - 2 * FI) * t; if (Math.abs(y - H / 2) < 14) continue; chip(FI, y, -1, 0, size); }
        else { const y = FI + (H - 2 * FI) * t; if (Math.abs(y - H / 2) < 14) continue; chip(W - FI, y, 1, 0, size); }
      }
      ctx.restore();

      // 4) dark carved floor with inset shadow along the rim
      ctx.save(); ctx.beginPath(); inner(0); ctx.clip();
      ctx.fillStyle = "#10121a"; ctx.fillRect(0, 0, W, H);
      const fg = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.1, W / 2, H / 2, H * 0.7);
      fg.addColorStop(0, "rgba(40,42,54,0.55)"); fg.addColorStop(1, "rgba(6,7,12,0.6)");
      ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H);
      const sd = 12;
      const shade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => { const gr = ctx.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, "rgba(0,0,0,0.75)"); gr.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = gr; ctx.fillRect(rx, ry, rw, rh); };
      shade(0, FI, 0, FI + sd, FI, FI, W - 2 * FI, sd);
      shade(0, H - FI, 0, H - FI - sd, FI, H - FI - sd, W - 2 * FI, sd);
      shade(FI, 0, FI + sd, 0, FI, FI, sd, H - 2 * FI);
      shade(W - FI, 0, W - FI - sd, 0, W - FI - sd, FI, sd, H - 2 * FI);
      ctx.restore();

      // 5) worn tarnished-bronze / dark-iron corner clasps wrapping each chamfered corner, with rivets and patina
      const clasp = (cx: number, cy: number, sx: number, sy: number) => {
        ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy);
        const L = 30, T = FI + 1.5, k = CH;
        const path = (o: number) => {
          ctx.beginPath();
          ctx.moveTo(k + L, o); ctx.lineTo(k - o * 0.4, o); ctx.lineTo(o, k - o * 0.4); ctx.lineTo(o, k + L);
          ctx.lineTo(T - o, k + L); ctx.lineTo(T - o, k + (T - o) * 0.2); ctx.lineTo(k + (T - o) * 0.2, T - o); ctx.lineTo(k + L, T - o);
          ctx.closePath();
        };
        ctx.save(); ctx.translate(1.2, 1.6); path(0); ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fill(); ctx.restore();
        path(0);
        const mg = ctx.createLinearGradient(0, 0, T, T);
        mg.addColorStop(0, "#8c7444"); mg.addColorStop(0.35, "#5a4a2c"); mg.addColorStop(0.7, "#3a3326"); mg.addColorStop(1, "#221f1c");
        ctx.fillStyle = mg; ctx.fill();
        ctx.lineWidth = 0.9; ctx.strokeStyle = "rgba(8,6,4,0.95)"; ctx.stroke();
        path(1.6); ctx.lineWidth = 0.6; ctx.strokeStyle = "rgba(214,184,112,0.55)"; ctx.stroke();
        for (let i = 0; i < 14; i++) {
          const along = 4 + rnd() * (L + k - 4), onTop = rnd() < 0.5;
          const x = onTop ? along : 2 + rnd() * (T - 4), y = onTop ? 2 + rnd() * (T - 4) : along;
          ctx.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,0.35)" : "rgba(220,190,120,0.22)";
          ctx.beginPath(); ctx.arc(x, y, 0.4 + rnd() * 0.7, 0, Math.PI * 2); ctx.fill();
        }
        for (let i = 0; i < 5; i++) {
          const along = 6 + rnd() * (L + k - 8), onTop = rnd() < 0.5;
          const x = onTop ? along : T * 0.5, y = onTop ? T * 0.5 : along;
          const g = ctx.createRadialGradient(x, y, 0, x, y, 2.6); g.addColorStop(0, "rgba(52,110,92,0.45)"); g.addColorStop(1, "rgba(52,110,92,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
        }
        const rivet = (x: number, y: number) => {
          const g = ctx.createRadialGradient(x - 0.7, y - 0.7, 0.2, x, y, 2.3);
          g.addColorStop(0, "#e6cf92"); g.addColorStop(0.5, "#8a7040"); g.addColorStop(1, "#2a2218");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 2.1, 0, Math.PI * 2); ctx.fill();
          ctx.lineWidth = 0.5; ctx.strokeStyle = "rgba(6,4,2,0.9)"; ctx.stroke();
        };
        rivet(k * 0.62, k * 0.62);
        rivet(k + L - 4, T * 0.5);
        rivet(T * 0.5, k + L - 4);
        ctx.restore();
      };
      clasp(0, 0, 1, 1); clasp(W, 0, -1, 1); clasp(0, H, 1, -1); clasp(W, H, -1, -1);
      tex.refresh();
    }
    const sh = this.add.image(r.x + r.w / 2 + 2, r.y + r.h / 2 + 12, keyT).setDisplaySize(r.w + 10, r.h + 8).setTintFill(0x000000).setAlpha(0.65);
    const sh2 = this.add.image(r.x + r.w / 2, r.y + r.h / 2 + 4, "glow").setDisplaySize(r.w * 1.5, r.h * 1.25).setTint(0x000000).setAlpha(0.55);
    const t = this.add.image(r.x + r.w / 2, r.y + r.h / 2, keyT).setDisplaySize(r.w, r.h);
    // cascade flash layer (kept for the existing combo glow hook), pale and quiet
    const glow = this.add.image(r.x + r.w / 2, r.y + r.h / 2, keyT).setDisplaySize(r.w, r.h).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setTint(0x9fb4c8);
    // inset cyan crystal diamonds at the 4 cardinal midpoints, seated in small carved stone sockets
    const dia = (x: number, y: number, w: number, h: number, ang = 0) => {
      const sock = this.add.graphics();
      sock.fillStyle(0x0b0c11, 0.85); sock.lineStyle(1, 0x6a6f7a, 0.55);
      sock.beginPath();
      const pts = ang ? [[x - h / 2 - 2, y], [x, y - w / 2 - 2], [x + h / 2 + 2, y], [x, y + w / 2 + 2]] : [[x, y - h / 2 - 2], [x + w / 2 + 2, y], [x, y + h / 2 + 2], [x - w / 2 - 2, y]];
      pts.forEach(([px, py], i) => (i ? sock.lineTo(px, py) : sock.moveTo(px, py)));
      sock.closePath(); sock.fillPath(); sock.strokePath();
      const img = this.add.image(x, y, "tablet_gem").setDisplaySize(w, h).setAngle(ang);
      return [sock, img];
    };
    const gems = [
      ...dia(r.x + r.w / 2, r.y + 7.6, 15, 13),
      ...dia(r.x + r.w / 2, r.y + r.h - 7.6, 15, 13),
      ...dia(r.x + 7.6, r.y + r.h / 2, 15, 13, 90),
      ...dia(r.x + r.w - 7.6, r.y + r.h / 2, 15, 13, 90),
    ];
    this.lSlots.add([sh2, sh, t, glow, ...gems]);
    this.hud.tabletGlow = glow;
    // boss-hud-overlays-v13: AAA painterly dark-fantasy board-frame hazard overlays
    const cells = this.g.board.all();
    // Decorative rims belong to the displayed chapter (including Daily Trials), not to mixed obstacles.
    const trimChapter = this.def.chapter ?? 1;
    if (trimChapter === 2 && cells.some((c) => c.ice > 0)) this.addIceFrameTrim(r);
    if (trimChapter === 3 && cells.some((c) => c.web)) this.addWebFrameTrim(r);
    if (trimChapter === 5 && cells.some((c) => c.swamp)) this.addSwampFrameTrim(r);
    if ((trimChapter === 6 || trimChapter === 8) && cells.some((c) => c.corrupt)) this.addCorruptFrameTrim(r);
    // mask so spawning gems above the board are hidden
    const m = this.make.graphics({}, false);
    m.fillStyle(0xffffff).fillRect(0, r.y + 10, this.v.W, r.h + 600);
    this.lGems.setMask(m.createGeometryMask());
  }

  /** Compact, jagged dark-fantasy ice clinging to the weathered stone rim. */
  private addIceFrameTrim(r: { x: number; y: number; w: number; h: number }) {
    addJaggedIceTrim(this, this.lOver, r);
  }

  /** Compact, torn and dusty cobwebs creeping along the weathered stone rim. */
  private addWebFrameTrim(r: { x: number; y: number; w: number; h: number }) {
    addRaggedWebTrim(this, this.lOver, r);
  }

  /** boss-hud-overlays-v13: creeping thorny moss vines & glowing toxic spores on swamp levels. */
  private addSwampFrameTrim(r: { x: number; y: number; w: number; h: number }) {
    const pad = 10, R = 3;
    const lw = Math.round(r.w + pad * 2), lh = Math.round(r.h + pad * 2);
    const k = "swamp_frame_v13_" + lw + "x" + lh;
    if (!this.textures.exists(k)) {
      const tex = this.textures.createCanvas(k, lw * R, lh * R)!;
      const c = tex.getContext();
      c.scale(R, R); c.translate(pad, pad);
      const W = r.w, H = r.h;
      const drawVineCorner = (ox: number, oy: number, sx: number, sy: number) => {
        c.save(); c.translate(ox, oy); c.scale(sx, sy);
        const drawVine = (pts: [number, number][], lw2: number) => {
          c.lineCap = "round"; c.lineJoin = "round";
          c.strokeStyle = "rgba(4, 14, 6, 0.65)"; c.lineWidth = lw2 + 2.2;
          c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x + 1, y + 1.4) : c.moveTo(x + 1, y + 1.4)); c.stroke();
          c.strokeStyle = "#1f4d28"; c.lineWidth = lw2;
          c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
          c.strokeStyle = "rgba(126, 224, 96, 0.62)"; c.lineWidth = lw2 * 0.36;
          c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x - 0.5, y - 0.5) : c.moveTo(x - 0.5, y - 0.5)); c.stroke();
        };
        drawVine([[4, 4], [18, 8], [36, 5], [56, 11], [74, 7]], 3.2);
        drawVine([[4, 4], [9, 20], [5, 38], [11, 56], [7, 72]], 3.0);
        // Glowing toxic spore droplets
        for (const [gx, gy, gr] of [[16, 14, 2.2], [44, 9, 1.8], [10, 42, 1.9], [28, 7, 1.6]]) {
          const rg = c.createRadialGradient(gx, gy, 0, gx, gy, gr * 2.4);
          rg.addColorStop(0, "rgba(180, 255, 110, 0.92)");
          rg.addColorStop(0.5, "rgba(90, 215, 60, 0.45)");
          rg.addColorStop(1, "rgba(40, 140, 30, 0)");
          c.fillStyle = rg; c.beginPath(); c.arc(gx, gy, gr * 2.4, 0, Math.PI * 2); c.fill();
        }
        c.restore();
      };
      drawVineCorner(2, 2, 1, 1); drawVineCorner(W - 2, 2, -1, 1);
      drawVineCorner(2, H - 2, 1, -1); drawVineCorner(W - 2, H - 2, -1, -1);
      tex.refresh();
    }
    this.lOver.add(this.add.image(r.x + r.w / 2, r.y + r.h / 2, k).setDisplaySize(lw, lh));
  }

  /** boss-hud-overlays-v13: obsidian-violet corruption crystals or desert sand-drifts on corrupt/sand levels. */
  private addCorruptFrameTrim(r: { x: number; y: number; w: number; h: number }) {
    const pad = 12, R = 3;
    const lw = Math.round(r.w + pad * 2), lh = Math.round(r.h + pad * 2);
    const k = (this.sandy ? "sand_frame_v13_" : "corrupt_frame_v13_") + lw + "x" + lh;
    if (!this.textures.exists(k)) {
      const tex = this.textures.createCanvas(k, lw * R, lh * R)!;
      const c = tex.getContext();
      c.scale(R, R); c.translate(pad, pad);
      const W = r.w, H = r.h;
      const colA = this.sandy ? "rgba(248, 206, 120, 0.85)" : "rgba(182, 92, 255, 0.85)";
      const colB = this.sandy ? "rgba(176, 118, 42, 0.65)" : "rgba(76, 22, 138, 0.72)";
      const colHi = this.sandy ? "rgba(255, 240, 195, 0.90)" : "rgba(232, 185, 255, 0.90)";
      const shard = (x: number, y: number, ang: number, len: number, wid: number) => {
        c.save(); c.translate(x, y); c.rotate(ang);
        const g = c.createLinearGradient(0, -wid * 0.5, len, wid * 0.5);
        g.addColorStop(0, colA); g.addColorStop(1, colB);
        c.beginPath(); c.moveTo(0, -wid * 0.45); c.lineTo(len * 0.72, -wid * 0.34); c.lineTo(len, 0);
        c.lineTo(len * 0.7, wid * 0.36); c.lineTo(0, wid * 0.45); c.closePath();
        c.fillStyle = g; c.fill();
        c.strokeStyle = colHi; c.lineWidth = 0.7;
        c.beginPath(); c.moveTo(1, -wid * 0.4); c.lineTo(len * 0.72, -wid * 0.32); c.lineTo(len, 0); c.stroke();
        c.restore();
      };
      const cluster = (cx: number, cy: number, sx: number, sy: number) => {
        const ba = Math.atan2(sy, sx);
        for (const [da, len, wid] of [[-0.65, 20, 5.8], [-0.22, 15, 4.6], [0.24, 16, 4.8], [0.68, 21, 5.6]]) {
          shard(cx, cy, ba + da, len, wid);
        }
      };
      cluster(6, 6, 1, 1); cluster(W - 6, 6, -1, 1);
      cluster(6, H - 6, 1, -1); cluster(W - 6, H - 6, -1, -1);
      tex.refresh();
    }
    this.lOver.add(this.add.image(r.x + r.w / 2, r.y + r.h / 2, k).setDisplaySize(lw, lh));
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
      if (cell.stone) this.stoneV.set(k, this.lOver.add(this.add.image(p.x, p.y, this.stoneTex(cell.stone)).setDisplaySize(cs.w * 1.02, cs.h * 1.02)) as any);
      if (cell.chain) this.chainV.set(k, this.lOver.add(this.add.image(p.x, p.y, "chain").setDisplaySize(this.S * 1.7, this.S * 1.7)) as any);
      if (cell.corrupt) this.corruptV.set(k, this.makeCorrupt(p.x, p.y));
      if (cell.rotor) this.makeGear(cell.c, cell.r);
      if (cell.cocoon) this.cocoonV.set(k, this.makeCocoon(p.x, p.y));
      if (cell.armor) this.armorV.set(k, this.makeArmor(p.x, p.y, cell.armor));
      if (cell.gem) { const v = this.makeGemView(cell.gem, p.x, p.y); if (cell.swamp) v.img.setTint(0x7f9a70); }
      if (cell.web) this.webV.set(k, this.makeWeb(p.x, p.y, cell.c, cell.r));
      if (cell.swamp) this.swampV.set(k, this.makeSwamp(p.x, p.y));
      if (cell.cloud) this.cloudV.set(k, this.makeCloud(p.x, p.y));
    }
    this.buildCurrents();
  }
  /** v0.8: coral (Ch7) and stone share the same rules; only the art changes. */
  private stoneTex(hp: number) { return (this.def.chapter ?? 1) === 7 ? "coral" : "stone" + Math.min(2, hp); }
  private get sandy() { return (this.def.chapter ?? 1) === 6; }
  /** Storm cloud over a gem: hides its colour. */
  private makeCloud(x: number, y: number) {
    const cs = this.cellSize();
    const c = this.add.container(x, y);
    const img = this.add.image(0, 0, "cloud").setDisplaySize(cs.w * 1.04, cs.h * 1.04);
    const glow = this.add.image(0, 0, "glow").setDisplaySize(this.S * 2, this.S * 2).setTint(0x7fb0ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18);
    c.add([img, glow]);
    this.tweens.add({ targets: glow, alpha: { from: 0.05, to: 0.45 }, duration: 160, yoyo: true, repeat: -1, repeatDelay: 2600 + Math.random() * 4000, delay: Math.random() * 3000 });
    this.lOver.add(c); return c;
  }
  private hitCloud(c: number, r: number) {
    const k = key(c, r), cv = this.cloudV.get(k); if (!cv) return;
    const p = this.pos(c, r); this.cloudV.delete(k);
    sfx.whoosh();
    this.burst(this.fx.dust, 6, p.x, p.y); this.burst(this.fx.glow, 3, p.x, p.y);
    this.tweens.killTweensOf(cv.list);
    this.tweens.add({ targets: cv, alpha: 0, scale: 1.5, y: p.y - 10, duration: 320, onComplete: () => cv.destroy() });
  }
  /** v0.8: glowing tide arrows along each current row. */
  private buildCurrents() {
    for (const o of this.currentV) o.destroy();
    this.currentV = [];
    const b = this.g.board;
    for (const row of this.def.currents ?? []) {
      const r = Math.abs(row) - 1, dir = row < 0 ? -1 : 1;
      // a glowing water channel under the row, with arrowheads riding the seams between gems
      const band = this.add.graphics();
      const cps: Phaser.Math.Vector2[] = [];
      for (let c = 0; c < b.cols; c++) if (b.get(c, r)) cps.push(new Phaser.Math.Vector2(this.pos(c, r).x, this.pos(c, r).y));
      if (cps.length > 1) {
        band.lineStyle(this.S * 1.9, 0x2fd8ff, 0.22); band.strokePoints(cps, false);
        band.lineStyle(this.S * 1.3, 0x7fffe8, 0.16); band.strokePoints(cps, false);
        this.lIce.add(band); this.currentV.push(band as any);
      }
      for (let c = 0; c < b.cols - 1; c++) {
        if (!b.get(c, r) || !b.get(c + 1, r)) continue;
        const p = this.pos(c, r), q = this.pos(c + 1, r);
        const a = this.add.image((p.x + q.x) / 2, (p.y + q.y) / 2, "arrowhead").setDisplaySize(this.S * 0.72, this.S * 0.72).setAlpha(1).setAngle(Phaser.Math.RadToDeg(Math.atan2(q.y - p.y, q.x - p.x)) + (dir > 0 ? 0 : 180));
        this.lOver.add(a); this.currentV.push(a);
        this.tweens.add({ targets: a, x: a.x + dir * 5, alpha: 0.7, duration: 650, yoyo: true, repeat: -1, delay: c * 80, ease: "Sine.inOut" });
      }
    }
  }
  private makeWeb(x: number, y: number, c = 0, r = 0) {
    const cs = this.cellSize();
    // gameplay-redesign-v2: pick one of 3 organic asymmetrical cobweb variants + subtle flip so webs look hand-spun
    const variant = "web" + (((c * 7 + r * 13) % 3 + 3) % 3);
    const img = this.add.image(x, y, variant)
      .setDisplaySize(cs.w * 1.215, cs.h * 1.228)
      .setFlipX(((c + r) & 1) === 1)
      .setAlpha(1);
    this.lOver.add(img);
    return img;
  }
  private makeCocoon(x: number, y: number) {
    const cs = this.cellSize();
    const img = this.add.image(x, y, "cocoon").setDisplaySize(cs.w * 1.02, cs.h * 1.02);
    this.lOver.add(img);
    this.tweens.add({ targets: img, angle: { from: -3, to: 3 }, duration: 900 + Math.random() * 500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    return img;
  }
  private makeArmor(x: number, y: number, hp: number) {
    const cs = this.cellSize();
    const img = this.add.image(x, y, hp >= 2 ? "armor2" : "armor1").setDisplaySize(cs.w * 1.02, cs.h * 1.02);
    this.lOver.add(img); return img;
  }
  private makeSwamp(x: number, y: number) {
    const cs = this.cellSize();
    const c = this.add.container(x, y);
    const img = this.add.image(0, 0, "swamp").setDisplaySize(cs.w * 1.02, cs.h * 1.02).setAlpha(0.8);
    const glow = this.add.image(0, 0, "glow").setDisplaySize(this.S * 2.2, this.S * 2.2).setTint(0x6aff3a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.18);
    c.add([glow, img]);
    this.tweens.add({ targets: glow, alpha: 0.05, duration: 1100 + Math.random() * 500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: img, scaleX: img.scaleX * 1.03, scaleY: img.scaleY * 0.98, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.lOver.add(c); return c;
  }
  /** Brass gear under a rotor's ring of six cells. */
  private makeGear(c: number, r: number) {
    const p = this.pos(c, r);
    const img = this.add.image(p.x, p.y, "gear").setDisplaySize(this.S * 4.9, this.S * 4.9).setAlpha(0.95);
    const hubGlow = this.add.image(p.x, p.y, "glow").setDisplaySize(this.S * 2.4, this.S * 2.4).setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    this.lIce.add([img, hubGlow]);
    this.tweens.add({ targets: hubGlow, alpha: 0.12, duration: 800, yoyo: true, repeat: -1 });
    this.gearV.push({ hub: { c, r }, img });
  }
  private makeIce(x: number, y: number, layers: number) {
    const cs = this.cellSize();
    // gameplay-redesign-v2: crystalline icy blue-white shell (140x138 logical, hex 128x110.85 centred at (70, 59))
    const img = this.add.image(x, y, layers >= 2 ? "ice2" : "ice1")
      .setOrigin(0.5, 59 / 138)
      .setDisplaySize(cs.w * (140 / 128), cs.h * (138 / (64 * SQ3)));
    this.lOver.add(img);
    return img;
  }
  private makeCorrupt(x: number, y: number) {
    const cs = this.cellSize();
    const c = this.add.container(x, y);
    const glow = this.add.image(0, 0, "glow").setDisplaySize(this.S * 2.6, this.S * 2.6).setTint(0x8a2be2).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    const img = this.add.image(0, 0, this.sandy ? "sand" : "corrupt").setDisplaySize(cs.w * 1.02, cs.h * 1.02);
    if (this.sandy) glow.setTint(0xffc060).setAlpha(0.3);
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
    this.portalV.push(img, glow, rim);
    glow.setAlpha(0.6);
    this.tweens.add({ targets: glow, alpha: 0.25, duration: 800, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: rim, alpha: 0.4, scale: rim.scale * 0.9, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: img, scale: img.scale * 0.93, duration: 1200, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // spinning swirl + a pair letter so linked portals are easy to match up (also helps colour-blind players)
    const swirl = this.add.image(p.x, p.y, "ring").setDisplaySize(this.S * 1.5, this.S * 1.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    this.lOver.add(swirl); this.tweens.add({ targets: swirl, angle: 360, duration: 2600, repeat: -1 });
    // pair letter on a small badge inside the cell's lower-left (never outside the board frame)
    const bx = p.x - this.S * 0.5, byy = p.y + this.S * 0.5, br = Math.max(7, this.S * 0.3);
    const badge = this.add.graphics(); badge.fillStyle(0x0d0818, 0.9).fillCircle(bx, byy, br); badge.lineStyle(1.5, tint, 1).strokeCircle(bx, byy, br);
    const tag = text(this, bx, byy + 0.5, "ABCD"[(id - 1) % 4] ?? "", Math.max(9, br * 1.2), { fontStyle: "900", color: "#ffffff" });
    this.lOver.add([badge, tag]);
    this.portalV.push(swirl, badge, tag);
  }
  private rebuildPortals() {
    for (const o of this.portalV) { this.tweens.killTweensOf(o); o.destroy(); }
    this.portalV = [];
    for (const cl of this.g.board.all()) if (cl.portal) this.makePortal(cl.c, cl.r, cl.portal);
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
    v.img.setTexture(tex).setDisplaySize(S * 1.56, S * 1.56).setRotation(gem.special === Special.Line ? axisAngle(gem.axis) : 0);
    if (v.glow) { this.tweens.killTweensOf(v.glow); v.glow.destroy(); v.glow = undefined; }
    if (gem.special !== Special.None) {
      const col = gem.special === Special.Prism ? 0xffffff : GEM_PAL[gem.color].hex;
      v.glow = this.add.image(0, 0, "glow").setDisplaySize(S * 2.8, S * 2.8).setTint(col).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55);
      v.box.addAt(v.glow, 0);
      this.tweens.add({ targets: v.glow, alpha: 0.2, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      if (gem.special === Special.Bomb) this.tweens.add({ targets: v.img, scaleX: v.img.scaleX * 1.07, scaleY: v.img.scaleY * 1.07, duration: 420, yoyo: true, repeat: -1 });
      if (gem.special === Special.Prism) this.tweens.add({ targets: v.img, angle: 360, duration: 5000, repeat: -1 });
    }
    this.styleKind(v);
    this.styleBadge(v);
  }
  /** v0.8: golden / lantern / mimic gem dressing. */
  private styleKind(v: GemView) {
    const S = this.S, k = v.gem.kind;
    if (v.kindFx) { this.tweens.killTweensOf(v.kindFx.list); v.kindFx.destroy(); v.kindFx = undefined; }
    const ex = (v as any).kindExtra as Phaser.GameObjects.GameObject[] | undefined;
    if (ex) { this.tweens.killTweensOf(ex); ex.forEach((o) => o.destroy()); (v as any).kindExtra = undefined; }
    if (!k || v.gem.special !== Special.None) return;
    const c = this.add.container(0, 0);
    if (k === "golden") {
      const halo = this.add.image(0, 0, "glow").setDisplaySize(S * 2.4, S * 2.4).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55);
      const coin = this.add.image(S * 0.5, -S * 0.48, "coin").setDisplaySize(S * 0.74, S * 0.74);
      const glint = this.add.image(-S * 0.25, -S * 0.3, "star4").setDisplaySize(S * 0.7, S * 0.7).setTint(0xfff6c8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const ring = this.add.image(0, 0, "ring").setDisplaySize(S * 1.9, S * 1.9).setTint(0xffc83a).setAlpha(0.95);
      c.add(halo); v.box.addAt(c, 0); v.box.add([ring, coin, glint]);
      (v as any).kindExtra = [ring, coin, glint];
      v.img.setTint(0xfff0b0);
      this.tweens.add({ targets: ring, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: halo, alpha: 0.25, duration: 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: glint, alpha: 1, angle: 90, duration: 260, yoyo: true, repeat: -1, repeatDelay: 1400 + Math.random() * 900 });
    } else if (k === "lantern") {
      const halo = this.add.image(0, 0, "glow").setDisplaySize(S * 2.6, S * 2.6).setTint(0x8ffff0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
      const lamp = this.add.image(0, S * 0.02, "lantern").setDisplaySize(S * 1.4, S * 1.4);
      c.add(halo); v.box.addAt(c, 0); v.box.add(lamp); (v as any).kindExtra = [lamp];
      this.tweens.add({ targets: halo, alpha: 0.2, scale: halo.scale * 0.9, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: lamp, y: lamp.y - 2, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    } else if (k === "mimic") {
      const ring = this.add.image(0, 0, "mimicring").setDisplaySize(S * 1.95, S * 1.95).setAlpha(0.95);
      c.add(ring); v.box.add(c);
      this.tweens.add({ targets: ring, angle: 360, duration: 4200, repeat: -1 });
    }
    v.kindFx = c;
  }
  /** Rune-bomb countdown on the gem. */
  private styleBadge(v: GemView) {
    const t = v.gem.timer ?? 0;
    if (!t) { if (v.badge) { this.tweens.killTweensOf(v.badge); v.badge.destroy(); v.badge = undefined; } return; }
    const S = this.S;
    if (!v.badge) {
      const sz = Math.max(S * 1.3, 30);
      const b = this.add.container(S * 0.42, S * 0.4);
      const bog = (this.def.chapter ?? 1) === 5;
      const halo = this.add.image(0, 0, "glow").setDisplaySize(sz * 1.7, sz * 1.7).setTint(bog ? 0x7dff4a : 0xff5a2d).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
      const bg = this.add.graphics();
      bg.fillStyle(bog ? 0x0a1a06 : 0x1b0a06, 0.95).fillCircle(0, 0, sz * 0.46); bg.lineStyle(2.5, bog ? 0x7dff4a : 0xff8a3d, 1).strokeCircle(0, 0, sz * 0.46); bg.lineStyle(1, bog ? 0xd8ffb0 : 0xffe0a0, 0.7).strokeCircle(0, 0, sz * 0.38);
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
  /** gameplay-redesign-v4: metallic antique-gold gradient (top-lit) for fantasy trim. */
  private goldGrad(c: CanvasRenderingContext2D, y0: number, y1: number) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, "#fff3c4"); g.addColorStop(0.16, "#f0c866"); g.addColorStop(0.42, "#c9942f");
    g.addColorStop(0.62, "#8f6118"); g.addColorStop(0.82, "#d9a743"); g.addColorStop(1, "#6a4510");
    return g;
  }

  /** hud-stone-polish-v11: GOAL / SCORE panels drawn with the hero cards' own ornate antique-gold frame
   *  (ui_card nine-slice: sculpted gold corners & corner flourishes, beveled gold rails, diamond studs at the
   *  rail midpoints, deep dark interior). The card art's bottom gold nameplate band is replaced by the same
   *  railed bottom edge as its top, so the frame reads identical to the hero cards on a short HUD panel. */
  private makeHudBanner(x: number, y: number, w: number, h: number, _side: "left" | "right") {
    const key = "hudcard11";
    const SC = 0.2; // source px -> design px (hero cards use <= 0.3; a touch smaller keeps the short panel airy)
    if (!this.textures.exists(key)) {
      const src = this.textures.get("ui_card").getSourceImage() as CanvasImageSource & { width: number; height: number };
      const SW = src.width, SH = src.height; // 420 x 631
      // Build a modified source: rows 0..540 keep the top / side rails; rows 541..630 are the top edge mirrored,
      // so the bottom rail, corner ornaments and bottom-centre diamond match the top exactly.
      const mod = document.createElement("canvas"); mod.width = SW; mod.height = SH;
      const mc = mod.getContext("2d")!;
      mc.drawImage(src, 0, 0);
      const CUT = 518, TOPH = SH - CUT; // nameplate band starts ~524; mirror the top 113 rows (top rail + interior) into the bottom
      mc.clearRect(0, CUT, SW, SH - CUT);
      mc.save(); mc.translate(0, SH); mc.scale(1, -1); mc.drawImage(src, 0, 0, SW, TOPH, 0, 0, SW, TOPH); mc.restore();
      const R = 3; // extra supersampling for crisp downscale
      const tex = this.textures.createCanvas(key, Math.round(SW * SC * R), Math.round(SH * SC * R))!;
      const c = tex.getContext();
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
      c.drawImage(mod, 0, 0, tex.width, tex.height);
      tex.refresh();
    }
    // nine-slice borders in SOURCE px: corners 70 wide, top 80, (mirrored) bottom 80
    const L = 70, Rr = 70, T = 80, B = 80;
    const n = this.add.nineslice(x + w / 2, y + h / 2, key, undefined, w / SC, h / SC, L, Rr, T, B).setScale(SC);
    // deep dark-indigo inner vignette behind the content, clipped to the inner opening
    const ix = 27 * SC, iy = 50 * SC; // inner opening measured on the ui_card art
    const g = this.add.graphics();
    g.fillStyle(0x0b0718, 0.55);
    g.fillRoundedRect(x + ix, y + iy, w - 2 * ix, h - 2 * iy, 4);
    const vg = this.add.image(x + w / 2, y + h / 2, "vignette").setDisplaySize(w - 2 * ix + 6, (h - 2 * iy) * 1.5).setAlpha(0.5);
    const cont = this.add.container(0, 0, [g, vg, n]);
    return cont;
  }

  /** gameplay-redesign-v4: sculpted fantasy HP bar frame with pointed gold diamond/chevron endcaps. */
  private makeHpFrame(x: number, y: number, w: number, h: number) {
    const key = "hpframe_v15_" + Math.round(w) + "x" + Math.round(h);
    if (!this.textures.exists(key)) {
      const R = 4, PAD = 13;
      const tex = this.textures.createCanvas(key, Math.round((w + PAD * 2) * R), Math.round((h + PAD * 2) * R))!;
      const c = tex.getContext();
      c.scale(R, R); c.translate(PAD, PAD);
      const e = 5; // endcap inset where the pointed caps start
      const shape = (i: number) => {
        c.beginPath();
        c.moveTo(i + 1.5, i); c.lineTo(w - i - 1.5, i); c.lineTo(w - i - 1.5, h - i); c.lineTo(i + 1.5, h - i); c.closePath();
      };
      c.save(); c.translate(0, 2); shape(0); c.fillStyle = "rgba(0,0,0,0.5)"; c.fill(); c.restore();
      shape(0); c.fillStyle = "#1a0f04"; c.fill();
      shape(0.7); c.fillStyle = this.goldGrad(c, 0, h); c.fill();
      shape(2.8); c.fillStyle = "#2a1806"; c.fill();
      shape(3.4); c.fillStyle = this.goldGrad(c, 3, h - 3); c.fill();
      shape(4.4); c.fillStyle = "#0b0712"; c.fill();
      // pointed endcaps
      const cap = (cx: number, dir: number) => {
        const L = 8.5, hh = h * 0.5 + 3.2;
        const poly = (k: number) => { c.beginPath(); c.moveTo(cx + dir * (L - k * 1.6), h / 2); c.lineTo(cx - dir * 1.5, h / 2 - hh + k); c.lineTo(cx - dir * (5 - k), h / 2); c.lineTo(cx - dir * 1.5, h / 2 + hh - k); c.closePath(); };
        poly(-1); c.fillStyle = "#1a0f04"; c.fill();
        poly(0); c.fillStyle = this.goldGrad(c, 0, h); c.fill();
        poly(2.2); c.fillStyle = "#2a1806"; c.fill();
        poly(3.0); c.fillStyle = this.goldGrad(c, 2, h - 2); c.fill();
        // small inset gem in the cap
        const gx = cx - dir * 0.6, s = 2.6;
        c.beginPath(); c.moveTo(gx, h / 2 - s); c.lineTo(gx + s * 0.7, h / 2); c.lineTo(gx, h / 2 + s); c.lineTo(gx - s * 0.7, h / 2); c.closePath();
        const gg = c.createLinearGradient(gx, h / 2 - s, gx, h / 2 + s); gg.addColorStop(0, "#ffd0c4"); gg.addColorStop(0.5, "#c8323a"); gg.addColorStop(1, "#5e0c16");
        c.fillStyle = gg; c.fill(); c.lineWidth = 0.5; c.strokeStyle = "#3a2008"; c.stroke();
      };
      cap(-1.5, -1); cap(w + 1.5, 1);
      void e;
      // top highlight on the gold rail
      c.lineWidth = 0.7; c.strokeStyle = "rgba(255,250,225,0.8)"; c.beginPath(); c.moveTo(4, 1.4); c.lineTo(w - 4, 1.4); c.stroke();
      tex.refresh();
    }
    const PAD = 13;
    return this.add.image(x - PAD, y - PAD, key).setOrigin(0, 0).setDisplaySize(w + PAD * 2, h + PAD * 2);
  }

  /** gameplay-redesign-v4: sculpted antique-gold fantasy nameplate with pointed chevron endcaps (Reference 1). */
  private makeNameplate(x: number, y: number, w: number, h: number) {
    const key = "nameplate5_" + Math.round(w) + "x" + Math.round(h);
    if (!this.textures.exists(key)) {
      const R = 4, PAD = 13;
      const tex = this.textures.createCanvas(key, Math.round((w + PAD * 2) * R), Math.round((h + PAD * 2) * R))!;
      const c = tex.getContext();
      c.scale(R, R); c.translate(PAD, PAD);
      const shape = (i: number) => { c.beginPath(); c.roundRect(i, i, w - 2 * i, h - 2 * i, Math.max(1.5, 3.5 - i * 0.4)); };
      c.save(); c.translate(0, 2); shape(0); c.fillStyle = "rgba(0,0,0,0.5)"; c.fill(); c.restore();
      shape(0); c.fillStyle = "#1a0f04"; c.fill();
      shape(0.7); c.fillStyle = this.goldGrad(c, 0, h); c.fill();
      shape(2.8); c.fillStyle = "#2a1806"; c.fill();
      shape(3.4); c.fillStyle = this.goldGrad(c, 3, h - 3); c.fill();
      shape(4.6);
      const ig = c.createLinearGradient(0, 4, 0, h - 4);
      ig.addColorStop(0, "#2e2150"); ig.addColorStop(0.5, "#1a1133"); ig.addColorStop(1, "#0c0819");
      c.fillStyle = ig; c.fill();
      shape(5.2); c.lineWidth = 0.6; c.strokeStyle = "rgba(255,222,140,0.5)"; c.stroke();
      c.lineWidth = 0.7; c.strokeStyle = "rgba(255,250,225,0.8)"; c.beginPath(); c.moveTo(6, 1.4); c.lineTo(w - 6, 1.4); c.stroke();
      // pointed chevron endcap on the left with an inset cyan diamond
      const cap = (cx: number, dir: number) => {
        const L = 8, hh = h * 0.5 + 3;
        const poly = (k: number) => { c.beginPath(); c.moveTo(cx + dir * (L - k * 1.5), h / 2); c.lineTo(cx - dir * 1.5, h / 2 - hh + k); c.lineTo(cx - dir * (5 - k), h / 2); c.lineTo(cx - dir * 1.5, h / 2 + hh - k); c.closePath(); };
        poly(-1); c.fillStyle = "#1a0f04"; c.fill();
        poly(0); c.fillStyle = this.goldGrad(c, 0, h); c.fill();
        poly(2.2); c.fillStyle = "#2a1806"; c.fill();
        poly(3.0); c.fillStyle = this.goldGrad(c, 2, h - 2); c.fill();
        const gx = cx - dir * 0.4, s = 2.6;
        c.beginPath(); c.moveTo(gx, h / 2 - s); c.lineTo(gx + s * 0.7, h / 2); c.lineTo(gx, h / 2 + s); c.lineTo(gx - s * 0.7, h / 2); c.closePath();
        const gg = c.createLinearGradient(gx, h / 2 - s, gx, h / 2 + s); gg.addColorStop(0, "#dff6ff"); gg.addColorStop(0.5, "#3aa8e8"); gg.addColorStop(1, "#124a80");
        c.fillStyle = gg; c.fill(); c.lineWidth = 0.5; c.strokeStyle = "#3a2008"; c.stroke();
      };
      cap(-1.5, -1);
      tex.refresh();
    }
    const PAD = 13;
    return this.add.image(x - PAD, y - PAD, key).setOrigin(0, 0).setDisplaySize(w + PAD * 2, h + PAD * 2);
  }

  private buildEnemy(y0: number, _boardTop: number) {
    const { W } = this.v;
    const M = 8;
    const box = this.add.container(0, 0);
    this.lBg.add(box);
    // status row (nameplate + HP bar) sits just above the board frame, with a clear gap
    // hud-stone-polish-v11: lift the nameplate/HP row so its bottom (incl. the weakness shield & drop shadow)
    // keeps a clear gap of dark background above the board frame's top edge.
    const by = this.boardRect.y - 26;
    let img: Phaser.GameObjects.Image, shadow: Phaser.GameObjects.Image, x = W / 2, y: number, h: number;
    const NPH = 34;
    // gameplay-redesign-v3: monster feet planted solidly ON the scenic clearing floor (just above nameplate/HP row)
    const isSpider = !this.isBoss && this.g.enemyId === "spider";
    const isAerial = !this.isBoss && (this.g.enemyId === "spider" || this.g.enemyId === "webwraith" || this.g.enemyId === "stormwisp" || this.g.enemyId === "puffer");
    const feetY = by - NPH / 2 - (isAerial ? 26 : 10);
    const stageTop = y0 + (this.v.H >= 800 ? 38 : this.v.H >= 720 ? 28 : 16);
    const accent = (CHAPTER_STYLE[this.def.chapter ?? 1] ?? CHAPTER_STYLE[1]).accent;
    if (this.unifiedDragon) {
      // The clean Emberwood Vale clearing stays still while the separate Shadow Dragon animates on its perch.
      const bleed = this.v.bleedX ?? 0;
      const fullW = W + 2 * bleed;
      const arenaH = this.boardRect.y + 4;
      const overscan = 12;
      const dragonKey = "arena_boss_ch1";
      const faceX = 0.503, perchFrac = 718 / 1024;
      const crestClear = y0 + 18; // horns rise into the open centre beneath the MOVES medallion
      const lowerClear = by - NPH / 2 - 5; // feet rest on the perch just above the nameplate
      const dragonTex = this.textures.get("boss_shadow_dragon").getSourceImage() as HTMLImageElement;
      const footFrac = 525 / dragonTex.height;
      const availH = Math.max(60, lowerClear - crestClear);
      // Reserve room above and beside the dragon for breathing, wing beats and lunges.
      const dragonScale = Math.min((availH - 4) / (dragonTex.height * 1.06), (W * 0.82) / dragonTex.width);
      const dragonFeet = lowerClear - (1 - footFrac) * dragonTex.height * dragonScale - 2;
      const bgTex = this.textures.get(dragonKey).getSourceImage() as HTMLImageElement;
      const cover = Math.max((fullW + 2 * overscan) / bgTex.width, (arenaH + 2 * overscan) / bgTex.height);
      const bgScale = Math.max(cover,
        (dragonFeet + overscan) / (perchFrac * bgTex.height),
        (arenaH + overscan - dragonFeet) / ((1 - perchFrac) * bgTex.height));
      const dw = bgTex.width * bgScale, dh = bgTex.height * bgScale;
      const top = dragonFeet - perchFrac * dh;
      let left = W / 2 - faceX * dw;
      left = Math.min(-bleed - overscan, Math.max(W + bleed + overscan - dw, left));

      const rig = this.add.container(W / 2, dragonFeet).setScale(dragonScale);
      const ox = 0.5;
      const body = this.add.image(0, 0, "boss_shadow_dragon_body").setOrigin(ox, footFrac);
      const makeWing = (key: string, px: number, py: number) =>
        this.add.image(px - ox * dragonTex.width, py - footFrac * dragonTex.height, key)
          .setOrigin(px / dragonTex.width, py / dragonTex.height);
      const leftWing = makeWing("boss_shadow_dragon_wing_left", 420, 260);
      const rightWing = makeWing("boss_shadow_dragon_wing_right", 630, 260);
      const eyes = [[440, 156], [490, 156]].map(([ex, ey]) =>
        this.add.image(ex - ox * dragonTex.width, ey - footFrac * dragonTex.height, "glow")
          .setDisplaySize(48, 36).setTint(0xc77dff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45));
      rig.add([leftWing, rightWing, body, ...eyes]);
      img = body;
      h = dragonTex.height * dragonScale;
      x = W / 2;
      y = dragonFeet - h * 0.5;
      shadow = this.add.image(W / 2 + 4, dragonFeet + 1, "glow")
        .setDisplaySize(dragonTex.width * dragonScale * 0.62, Math.max(16, h * 0.15))
        .setTint(0x05030c).setAlpha(0.88);
      const backAura = this.add.image(W / 2, y, "glow")
        .setDisplaySize(dragonTex.width * dragonScale * 1.05, h * 1.25)
        .setTint(0x8b3dff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.10);
      this.dragon = {
        rig, parts: [leftWing, rightWing, body], wings: [leftWing, rightWing], eyes,
        aura: backAura, shadow, base: dragonScale, x: W / 2, y: dragonFeet,
        top: crestClear, bottom: lowerClear, time: 0, particleTime: 0,
        attack: 0, hit: 0, hitDir: 1, death: 0, dead: false, flash: 0, frozen: 0,
      };
      // Continue the same painting below the arena and blend it gradually into the forest floor,
      // avoiding a hard horizontal cut along the side margins of wider screens.
      const R = 2;
      const key = "arena_boss_ch1_full_" + Math.round(fullW) + "_" + Math.round(this.v.H) + "_" + Math.round(this.boardRect.y);
      if (!this.textures.exists(key)) {
        const tex = this.textures.createCanvas(key, Math.ceil(fullW * R), Math.ceil(this.v.H * R))!;
        const c = tex.getContext();
        c.scale(R, R);
        const forest = this.textures.get("forest_bg2").getSourceImage() as HTMLImageElement;
        const fs = Math.max(fullW / forest.width, this.v.H / forest.height);
        c.drawImage(forest, (fullW - forest.width * fs) / 2, (this.v.H - forest.height * fs) / 2, forest.width * fs, forest.height * fs);
        c.fillStyle = "rgba(7,4,17,0.30)";
        c.fillRect(0, 0, fullW, this.v.H);

        const layer = document.createElement("canvas");
        layer.width = tex.width; layer.height = tex.height;
        const lc = layer.getContext("2d")!;
        lc.scale(R, R);
        lc.drawImage(this.textures.get(dragonKey).getSourceImage() as HTMLImageElement, left + bleed, top, dw, dh);
        lc.globalCompositeOperation = "destination-in";
        const fadeStart = this.boardRect.y - 18;
        const fadeEnd = Math.min(top + dh - 2, this.boardRect.y + 120);
        const grad = lc.createLinearGradient(0, fadeStart, 0, fadeEnd);
        grad.addColorStop(0, "rgba(0,0,0,1)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        lc.fillStyle = grad;
        lc.fillRect(0, 0, fullW, this.v.H);
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.drawImage(layer, 0, 0);
        tex.refresh();
      }
      const full = this.add.image(-bleed, 0, key).setOrigin(0).setDisplaySize(fullW, this.v.H);
      const base = this.lBg.list;
      const vigIndex = base.findIndex(o => (o as Phaser.GameObjects.Image).texture?.key === "vignette");
      this.lBg.addAt(full, vigIndex >= 0 ? vigIndex : base.length);
    } else if (this.isBoss) {
      // boss-hud-overlays-v13: boss paintings are 960x540 full-bleed widescreen scenes with dark vignette borders.
      // Scale them full-size to span the full upper clearing width & height cleanly (no narrow horizontal squishing!),
      // masked cleanly at the top of the stone board so they never bleed below the clearing.
      const art0 = this.def.boss?.art ?? "boss_dragon";
      // Feather the painting edges so a fitted boss portrait blends into the clearing instead of reading as a pasted rectangle.
      const art = art0 + "_feather_v13";
      if (!this.textures.exists(art)) {
        const src = this.textures.get(art0).getSourceImage() as HTMLImageElement;
        const tex = this.textures.createCanvas(art, src.width, src.height)!;
        const c = tex.getContext();
        c.drawImage(src, 0, 0);
        c.globalCompositeOperation = "destination-in";
        const gx = c.createLinearGradient(0, 0, src.width, 0);
        gx.addColorStop(0, "rgba(0,0,0,0)");
        gx.addColorStop(0.22, "rgba(0,0,0,1)");
        gx.addColorStop(0.78, "rgba(0,0,0,1)");
        gx.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = gx;
        c.fillRect(0, 0, src.width, src.height);
        const gy = c.createLinearGradient(0, 0, 0, src.height);
        gy.addColorStop(0, "rgba(0,0,0,0)");
        gy.addColorStop(0.10, "rgba(0,0,0,1)");
        gy.addColorStop(0.62, "rgba(0,0,0,1)");
        gy.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = gy;
        c.fillRect(0, 0, src.width, src.height);
        tex.refresh();
      }
      const bleed = this.v.bleedX ?? 0;
      const fullW = W + 2 * bleed;
      const arenaH = this.boardRect.y + 4;
      const bossTop = Math.max(0, y0 - 10);
      img = this.add.image(x, 0, art);
      // Keep the crest below the MOVES medallion and the jaw above the nameplate, while staying as large as that gap allows.
      // buildHud runs after buildEnemy, so derive the medallion bottom from y0 (moves centre = y0 - 28, radius 42).
      const medallionBottom = y0 + 14;
      const plateTop = by - NPH / 2 - 8;
      const crestClear = medallionBottom + 5;
      const jawClear = plateTop - 5;
      const jawFrac = 0.60; // Shadow Dragon jaw ends near 60% of the 540px painting
      const fitH = Math.max(80, (jawClear - crestClear) / jawFrac);
      const sc = Math.min(fitH / img.height, (fullW * 1.02) / img.width);
      img.setScale(sc);
      h = img.displayHeight;
      // Pin the painting top (crest) just under the MOVES medallion.
      y = crestClear + h / 2;
      if (y - h / 2 < bossTop && crestClear < bossTop) y = bossTop + h / 2;
      img.setY(y);
      const bossMaskG = this.make.graphics({}, false);
      bossMaskG.fillStyle(0xffffff).fillRect(-bleed, 0, fullW, arenaH);
      img.setMask(bossMaskG.createGeometryMask());
      shadow = this.add.image(x, feetY + 2, "glow").setDisplaySize(Math.min(fullW * 0.9, img.displayWidth * 0.85), 34).setTint(0x000000).setAlpha(0.45);
    } else {
      const id = this.g.enemyId;
      img = this.add.image(x, 0, ENEMIES[id]?.art ?? "goblin").setOrigin(0.5, 1);
      h = Math.max(108, feetY - stageTop);
      img.setScale(h / img.height);
      // Heroic presence in the clearing while keeping staff/limbs clear of LEVEL title (left) and boosters (right)
      const maxW = this.v.H >= 800 ? W * 0.56 : W * 0.50;
      if (img.displayWidth > maxW) { img.setScale(maxW / img.width); h = img.displayHeight; }
      // v0.10.0: on compact (iPhone SE) screens keep clear breathing space between the monster's head and the MOVES medallion.
      // The sprite's top ~26% is ears / staff crystal that rise beside the medallion, so size by the hood/forehead line instead.
      if (this.v.H < 720) {
        const shrink = 0.86;
        img.setScale(img.scaleX * shrink, img.scaleY * shrink);
        h = img.displayHeight;
      }
      y = feetY;
      img.setY(y);
      shadow = this.add.image(x, y - 1, "glow").setDisplaySize(Math.max(104, img.displayWidth * 0.92), 26).setTint(0x000000).setAlpha(isAerial ? 0.42 : 0.78);
    }
    // Subtle glowing arcane mist behind the monster
    const aura = this.add.image(x, feetY - h * 0.50, "glow")
      .setDisplaySize(Math.max(160, img.displayWidth * 1.38), Math.max(140, h * 1.08))
      .setTint(accent)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.20);
    this.tweens.add({ targets: aura, alpha: { from: 0.14, to: 0.25 }, scaleX: aura.scaleX * 1.05, scaleY: aura.scaleY * 1.03, duration: 2400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // Crisp dark contact shadow right beneath the monster's boots on the clearing floor
    const contact = this.add.image(x, feetY - 1, "glow")
      .setDisplaySize(Math.max(66, img.displayWidth * 0.62), 12)
      .setTint(0x000000)
      .setAlpha(isAerial ? 0.25 : 0.72);
    // Hanging silk threads from the upper canopy for Webwood Spider so it hangs naturally instead of floating
    if (isSpider) {
      const silk = this.add.graphics();
      silk.lineStyle(1.4, 0xe8efff, 0.55);
      silk.beginPath(); silk.moveTo(x - 6, 0); silk.lineTo(x - 2, y - h * 0.72); silk.strokePath();
      silk.lineStyle(0.9, 0xd8e4ff, 0.38);
      silk.beginPath(); silk.moveTo(x + 14, 0); silk.lineTo(x + 8, y - h * 0.68); silk.strokePath();
      box.add(silk);
    }
    if (this.unifiedDragon) {
      this.tweens.killTweensOf(aura);
      aura.destroy();
      contact.destroy();
      const bleed = this.v.bleedX ?? 0;
      const fade = this.add.graphics();
      fade.fillGradientStyle(0x070411, 0x070411, 0x070411, 0x070411, 0, 0, 0.65, 0.65);
      fade.fillRect(-bleed, this.boardRect.y - 22, W + 2 * bleed, 26);
      const d = this.dragon!;
      box.add([d.aura, d.shadow, d.rig, fade]);
    } else if (this.isBoss) {
      const bleed = this.v.bleedX ?? 0;
      const fullW = W + 2 * bleed;
      const arenaH = this.boardRect.y + 4;
      const bossFade = this.add.graphics();
      bossFade.fillGradientStyle(0x070411, 0x070411, 0x070411, 0x070411, 0, 0, 0.85, 0.85);
      bossFade.fillRect(-bleed, arenaH - 44, fullW, 46);
      box.add([img, bossFade, aura, shadow]);
    } else {
      box.add([aura, shadow, contact, img]);
    }
    // nameplate: enemy name + weakness gem, anchored at the left of the HP bar
    const NW = 164, PH = 24;
    // Measure to the tips of the protruding chevrons. Both outer margins match the HP bar's right margin.
    const hpCap = 11.6, nameCap = 11;
    const hudMargin = M;
    const plateX = hudMargin + nameCap;
    const plateRight = M + NW + 2 + 24;
    const plate = this.makeNameplate(plateX, by - NPH / 2, plateRight - plateX, NPH);

    // The weakness pill sits above the left side of the nameplate, opposite the boss attack status.
    const weakY = by - 33;
    const weakLbl = alignInk(text(this, 0, weakY, "WEAK", 11, { fontFamily: "Arial, Helvetica, sans-serif", fontStyle: "900", color: "#fff8df" }));
    const labelW = Math.ceil(inkWidth(weakLbl));
    const badgeH = 23;
    const badgePad = 8, badgeGap = 5, gemSize = 16;
    const badgeW = badgePad * 2 + labelW + badgeGap + gemSize;
    const badgeX = plateX;
    const badgeKey = "weak_badge_" + badgeW;
    if (!this.textures.exists(badgeKey)) {
      const R = 4, pad = 1;
      const tex = this.textures.createCanvas(badgeKey, (badgeW + pad * 2) * R, (badgeH + pad * 2) * R)!;
      const c = tex.getContext();
      c.scale(R, R); c.translate(pad, pad);
      c.beginPath(); c.roundRect(0, 0, badgeW, badgeH, 5);
      const bg = c.createLinearGradient(0, 0, 0, badgeH);
      bg.addColorStop(0, "#321638"); bg.addColorStop(0.5, "#210e2b"); bg.addColorStop(1, "#10091b");
      c.fillStyle = bg; c.fill();
      c.lineWidth = 0.9; c.strokeStyle = "#e5bd65"; c.stroke();
      tex.refresh();
    }
    const weakBadge = this.add.image(badgeX - 1, weakY - badgeH / 2 - 1, badgeKey).setOrigin(0).setDisplaySize(badgeW + 2, badgeH + 2);
    weakLbl.setPosition(badgeX + badgePad + labelW / 2, weakY);
    const weakX = badgeX + badgePad + labelW + badgeGap + gemSize / 2;
    const weakIcon = this.add.image(weakX, weakY, "gem" + this.g.weak).setDisplaySize(gemSize, gemSize);
    const nameLeft = plateX + 9, nameRight = plateRight - 9;
    const name = alignInk(text(this, (plateX + plateRight) / 2, by, "", 13, { fontStyle: "900", color: "#ffe7a6", stroke: "#000", strokeThickness: 3 }));
    this.hud.nameMaxWidth = nameRight - nameLeft;
    this.lUi.add([plate, name, weakBadge, weakIcon, weakLbl]);
    this.hud.weakIcon = weakIcon;
    this.tweens.add({ targets: weakIcon, scale: weakIcon.scale * 1.1, duration: 600, yoyo: true, repeat: -1 });
    // HP bar: preserve a clean dark gap between the nameplate and the pointed left gold chevron.
    const bx = plateRight + 6.4 + hpCap, bw = W - hudMargin - hpCap - bx;
    // v0.7.3: ornate gold-framed HP bar with end caps and a glossy red fill
    const HPH = 24, inset = 6;
    const gsh = this.add.image(bx + bw / 2 + 1, by + 2, "glow").setDisplaySize(bw + 10, HPH + 8).setTint(0x000000).setAlpha(0.45);
    const g = this.makeHpFrame(bx, by - HPH / 2, bw, HPH);
    this.lUi.add([gsh, g]);
    // gameplay-redesign-v4: rich shaded crimson-ruby fill
    const bar = this.add.rectangle(bx + inset, by, bw - 2 * inset, 14, 0xb4162a).setOrigin(0, 0.5);
    const barLo = this.add.rectangle(bx + inset, by + 4, bw - 2 * inset, 6, 0x5e0814, 0.7).setOrigin(0, 0.5);
    const barHi = this.add.rectangle(bx + inset, by - 3.6, bw - 2 * inset, 3.6, 0xff8f86, 0.62).setOrigin(0, 0.5);
    this.lUi.add(barLo); this.hud.barLo = barLo;
    this.lUi.add([bar, barHi]); this.hud.barHi = barHi;
    const hpText = text(this, bx + bw / 2, by + 0.5, "", 11, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
    // boss status (phase / next attack / armor) lifted cleanly above the HP bar with visible clearance
    this.enemyInfoY = by - 31;
    const info = text(this, W - M - 4, this.enemyInfoY, "", 10.5, { fontStyle: "900", color: "#f3e6ff", stroke: "#000", strokeThickness: 2.5, padding: { x: 12, y: 4 } }).setOrigin(1, 0.5);
    this.hud.infoFrame = ornateFrame(this, 0, 0, 40, 24, "bar").setVisible(false);
    info.setVisible(this.isBoss);
    this.lUi.add([this.hud.infoFrame, hpText, info]);
    this.enemy = { box, img, shadow, bar, barW: bw - 2 * inset, hpText, name, info, x, y, h, id: this.isBoss ? "boss" : this.g.enemyId, idle: [] };
    this.startIdle();
    this.refreshEnemy(true);
  }
  private startIdle() {
    const e = this.enemy;
    for (const t of e.idle) t.stop();
    e.idle = [];
    if (this.unifiedDragon) return; // driven continuously by updateDragon()
    if (!e.img.active) return;
    const base = e.img.getData("idleBase") as { x: number; y: number; sx: number; sy: number } | undefined;
    if (!base) e.img.setData("idleBase", { x: e.x, y: e.y, sx: e.img.scaleX, sy: e.img.scaleY });
    const b = e.img.getData("idleBase") as { x: number; y: number; sx: number; sy: number };
    e.img.setPosition(b.x, b.y).setScale(b.sx, b.sy).setAngle(0);
    const sx = b.sx, sy = b.sy;
    const aerial = !this.isBoss && (e.id === "spider" || e.id === "webwraith" || e.id === "stormwisp" || e.id === "puffer");
    if (aerial) {
      e.idle = [
        this.tweens.add({ targets: e.img, scaleY: sy * 1.04, scaleX: sx * 0.97, duration: 1000, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
        this.tweens.add({ targets: e.img, y: e.y - 6, angle: 1.5, duration: 1800, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
      ];
    } else {
      // Grounded monsters breathe and sway gently from their bottom foot pivot.
      e.idle = [
        this.tweens.add({ targets: e.img, scaleY: sy * (this.isBoss ? 1.025 : 1.035), scaleX: sx * (this.isBoss ? 0.992 : 0.985), duration: 1050, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
        this.tweens.add({ targets: e.img, angle: { from: this.isBoss ? -0.6 : -1.2, to: this.isBoss ? 0.6 : 1.2 }, duration: this.isBoss ? 1900 : 1600, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
      ];
    }
  }

  private updateDragon(delta: number) {
    const d = this.dragon;
    if (!d || !d.rig.active) return;
    const dt = Math.min(delta, 100);
    d.time += dt;
    const t = d.time / 1000;
    const breath = (1 - Math.cos(t * Math.PI * 2 / 2.4)) / 2;
    const flap = Math.sin(t * Math.PI * 2 / 1.7);
    d.hit = Math.max(0, d.hit - dt / 320);
    d.flash = Math.max(0, d.flash - dt);
    d.frozen = Math.max(0, d.frozen - dt);

    const hitWave = Math.sin(d.hit * Math.PI);
    const shake = Math.sin(d.hit * Math.PI * 5) * d.hit;
    let sx = 1 - 0.012 * breath + 0.035 * d.attack - 0.025 * hitWave;
    let sy = 1 + 0.035 * breath + 0.045 * d.attack - 0.035 * hitWave;
    let angle = Math.sin(t * 1.35) * 1.1 + d.hitDir * 3.5 * hitWave + shake * 2 - d.attack * 1.5;
    let px = d.x + d.hitDir * 7 * hitWave + shake * 3;
    let py = d.y;

    if (d.dead) {
      sx *= 1 + 0.18 * d.death;
      sy *= 1 - 0.35 * d.death;
      angle += Math.sin(d.death * 45) * 5 * (1 - d.death) + 8 * d.death;
      py -= 8 * d.death;
    }
    const wingAngle = flap * 4.5 + d.attack * 5;
    d.wings[0].setAngle(wingAngle);
    d.wings[1].setAngle(-wingAngle);
    d.rig.setPosition(px, py).setScale(d.base * sx, d.base * sy).setAngle(angle);

    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    for (const eye of d.eyes) eye.setAlpha(d.dead ? 0 : 0.28 + pulse * 0.42 + d.attack * 0.25);
    d.aura.setAlpha(d.dead ? 0.10 * (1 - d.death) : 0.08 + pulse * 0.08 + d.attack * 0.22 + hitWave * 0.12);

    for (const part of d.parts) {
      if (d.flash > 240) part.setTintFill(0xffffff);
      else if (d.flash > 0) part.setTint(0xd9a6ff);
      else if (d.frozen > 0) part.setTint(0x9fdcff);
      else if (d.attack > 0.3) part.setTint(0xe2c4ff);
      else part.clearTint();
    }

    if (!d.dead) {
      d.particleTime += dt;
      if (d.particleTime >= 150) {
        d.particleTime = 0;
        this.dragonParticle();
      }
    }
  }

  private dragonParticle(burst = false) {
    const d = this.dragon;
    if (!d) return;
    const w = 1026 * d.base, h = 553 * d.base;
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = d.x + side * w * (0.12 + Math.random() * 0.36);
    const y = d.y - h * (burst ? 0.15 + Math.random() * 0.7 : 0.05 + Math.random() * 0.45);
    const size = 5 + Math.random() * 7;
    const p = this.add.image(x, y, "spark").setDisplaySize(size, size * 1.5)
      .setTint(Math.random() < 0.5 ? 0xb46cff : 0x8a4dff)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.enemy.box.add(p);
    const endY = Math.max(d.top + 4, y - (burst ? 35 + Math.random() * 45 : 22 + Math.random() * 30));
    const endX = Phaser.Math.Clamp(x + (burst ? side * (15 + Math.random() * 45) : (Math.random() - 0.5) * 18), 8, this.v.W - 8);
    this.tweens.add({ targets: p, alpha: burst ? 0.95 : 0.7, duration: 180, yoyo: false });
    this.tweens.add({
      targets: p, x: endX, y: endY, scaleX: 0.02, scaleY: 0.02,
      duration: burst ? 650 + Math.random() * 350 : 1100 + Math.random() * 700,
      ease: "Sine.out", onComplete: () => p.destroy(),
    });
  }

  private dragonPulse(color = 0x9b3dff, alpha = 0.32) {
    const bleed = this.v.bleedX ?? 0;
    const w = this.v.W + 2 * bleed;
    const h = this.boardRect.y;
    const g = this.add.graphics();
    // Purple edge pulse confined to the arena, without washing out the board.
    for (let i = 0; i < 6; i++) {
      g.lineStyle(5, color, 0.16 * (6 - i) / 3);
      g.strokeRect(-bleed + i * 5, i * 5, w - i * 10, h - i * 10);
    }
    g.setAlpha(alpha / 0.32);
    this.lFx.add(g);
    this.tweens.add({ targets: g, alpha: 0, duration: 550, ease: "Quad.out", onComplete: () => g.destroy() });
    const d = this.dragon;
    if (d) {
      const ring = this.add.graphics();
      ring.lineStyle(2.5, 0xd2a0ff, 0.85);
      ring.strokeEllipse(0, 0, 80, 55);
      ring.setPosition(this.enemy.x, this.enemy.y);
      this.lFx.add(ring);
      this.tweens.add({ targets: ring, scaleX: 3.2, scaleY: 2, alpha: 0, duration: 520, ease: "Cubic.out", onComplete: () => ring.destroy() });
    }
  }

  private async dragonAttack() {
    const d = this.dragon;
    if (!d || d.dead) return;
    this.tweens.killTweensOf(d);
    d.attack = 0;
    this.dragonGlow(0xa64dff, 0.32, 600);
    // Rear back, then lunge toward the player with a shadowfire roar.
    await tween(this, { targets: d, attack: -0.65, duration: 180, ease: "Sine.out" });
    if (d.dead) return;
    this.dragonPulse();
    for (let i = 0; i < 12; i++) this.dragonParticle(true);
    this.burst(this.fx.shadow, 5, this.enemy.x, this.enemy.y + this.enemy.h * 0.25);
    punchCam(this, 0.018);
    await tween(this, { targets: d, attack: 1, duration: 150, ease: "Cubic.out" });
    if (d.dead) return;
    await tween(this, { targets: d, attack: 0, duration: 300, ease: "Sine.inOut" });
  }

  private defeatDragon() {
    const d = this.dragon;
    if (!d || d.dead) return;
    d.dead = true;
    this.tweens.killTweensOf(d);
    d.attack = 0;
    d.flash = 330;
    const e = this.enemy;
    this.dragonGlow(0xd6b0ff, 0.65, 1000);
    this.dragonPulse(0xc58aff, 0.4);
    this.burst(this.fx.shadow, 40, e.x, e.y);
    this.burst(this.fx.stars, 30, e.x, e.y);
    for (let i = 0; i < 28; i++) this.dragonParticle(true);
    for (let k = 1; k <= 3; k++) {
      this.time.delayedCall(k * 170, () => {
        this.burst(this.fx.shadow, 12, e.x + (k - 2) * 65, e.y + (k % 2 ? -15 : 12));
        this.burst(this.fx.stars, 8, e.x + (k - 2) * 65, e.y);
      });
    }
    this.tweens.add({ targets: d, death: 1, duration: 950, ease: "Quad.in" });
    this.tweens.add({ targets: d.rig, alpha: 0, delay: 180, duration: 770, ease: "Quad.in", onComplete: () => d.rig.setVisible(false) });
    this.tweens.add({ targets: d.shadow, alpha: 0, duration: 800 });
  }

  private refreshEnemy(instant = false) {
    const g = this.g, e = this.enemy;
    const hp = this.isBoss ? g.bossHp : g.enemyHp, max = this.isBoss ? g.bossMax : g.enemyMax;
    const w = Math.max(0, (hp / max) * e.barW);
    if (instant) { e.bar.width = w; this.hud.barHi.width = w; this.hud.barLo.width = w; }
    else { this.tweens.add({ targets: [e.bar, this.hud.barHi, this.hud.barLo], width: w, duration: 380, ease: "Quad.out" }); }
    e.hpText.setText(Math.max(0, hp) + " / " + max);
    const nm = this.isBoss ? this.def.boss!.name.replace(/ of the .*| the .*/i, "").replace(/^the /i, "") : (ENEMIES[g.enemyId]?.name ?? "Enemy") + (g.kills ? " ×" + (g.kills + 1) : "");
    e.name.setText(nm.toUpperCase()).setScale(1);
    const nameMax = this.hud.nameMaxWidth ?? 100;
    const nameW = inkWidth(e.name);
    if (nameW > nameMax) e.name.setScale(nameMax / nameW);
    if (this.isBoss && hp > 0) {
      const parts: string[] = [];
      const ph = g.phaseDef; if (ph && g.phases.length > 1) parts.push("Phase " + (g.phase + 1) + ": " + ph.name);
      if (this.def.boss!.armored) parts.push(g.plateOpen > 0 ? "Plates OPEN" : "Armored");
      parts.push(g.frozenTurns > 0 ? "❄ Frozen " + g.frozenTurns : "Attacks in " + g.bossTimer);
      e.info.setText(parts.join("  ·  ")).setVisible(true);
      const ifr = this.hud.infoFrame as Phaser.GameObjects.NineSlice;
      ifr.setVisible(true);
      const iw = e.info.width + 8, ih = 24;
      const isc = Math.min(ih / 64, iw / 100);
      ifr.setSize(iw / isc, ih / isc).setScale(isc).setPosition(e.info.x - e.info.width / 2, this.enemyInfoY);
      e.info.setColor(g.bossTimer === 1 && g.frozenTurns === 0 ? "#ffb3a6" : g.plateOpen > 0 ? "#a6ffb8" : "#f3e6ff");
      if (e.info.width > this.v.W - 16) e.info.setScale((this.v.W - 16) / e.info.width); else e.info.setScale(1);
      if (this.def.boss!.armored) e.bar.setFillStyle(g.plateOpen > 0 ? 0xd02a3a : 0x8a8f9a);
    } else { e.info.setVisible(false); (this.hud.infoFrame as Phaser.GameObjects.NineSlice | undefined)?.setVisible(false); }
  }
  /** Gem-coloured bolts fly from the match to the enemy; damage lands when they arrive. */
  private strikeEnemy(from: { x: number; y: number }, color: number, damage: number, weak: boolean, killed: boolean, delay: number) {
    const e = this.enemy;
    const tx = e.x + (Math.random() - 0.5) * 40, ty = this.isBoss ? e.y : e.y - e.h * 0.5;
    const n = Math.min(4, 1 + Math.floor(damage / 60));
    const trackKill = killed && !this.isBoss;
    if (trackKill) this.pendingMonsterKills++;
    for (let i = 0; i < n; i++) {
      const orb = this.add.image(from.x, from.y, "glow").setDisplaySize(26, 26).setTint(GEM_PAL[color]?.hex ?? 0xffffff).setBlendMode(Phaser.BlendModes.ADD);
      const core = this.add.image(from.x, from.y, "spark").setDisplaySize(10, 10).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add([orb, core]);
      const cx = (from.x + tx) / 2 + (Math.random() - 0.5) * 140, cy = Math.min(from.y, ty) - 30 - Math.random() * 40;
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(from.x, from.y), new Phaser.Math.Vector2(cx, cy), new Phaser.Math.Vector2(tx, ty));
      this.tweens.addCounter({ from: 0, to: 1, delay: delay + i * 45, duration: 380, ease: "Quad.in", onUpdate: (tw) => { const p = curve.getPoint(tw.getValue() ?? 0); orb.setPosition(p.x, p.y); core.setPosition(p.x, p.y); },
        onComplete: () => { orb.destroy(); core.destroy(); if (i === 0) { this.enemyHit(damage, weak, killed, color); if (trackKill) this.pendingMonsterKills--; } } });
    }
  }
  private enemyHit(damage: number, weak: boolean, killed: boolean, color: number) {
    const e = this.enemy;
    sfx.enemyHit(weak);
    const img = e.img;
    const dir = Math.random() < 0.5 ? -1 : 1;
    if (this.unifiedDragon && this.dragon) {
      const d = this.dragon;
      if (!d.dead) {
        d.hit = 1; d.hitDir = dir; d.flash = 330;
        this.dragonGlow(weak ? 0xffe6ff : 0xc9a0ff, weak ? 0.38 : 0.28);
      }
    } else {
      const version = ++this.enemyTintVersion;
      img.setTintFill(0xffffff);
      this.time.delayedCall(60, () => { if (img.active && version === this.enemyTintVersion && !img.getData("dying")) img.setTint(weak ? 0xff9a7a : 0xffb0b0); });
      this.time.delayedCall(170, () => { if (img.active && version === this.enemyTintVersion && !img.getData("dying")) img.clearTint(); });
      this.tweens.killTweensOf(e.box);
      e.box.setPosition(0, 0).setAngle(0);
      this.tweens.add({ targets: e.box, x: dir * (weak ? 9 : 5), y: -4, angle: dir * (this.isBoss ? 0.8 : 3), duration: 60, yoyo: true, ease: "Quad.out", onComplete: () => { e.box.setPosition(0, 0).setAngle(0); } });
      // A hit never leaves an enemy without its idle animation.
      if (!killed && !this.minionEntering && !this.minionAttacking && !e.idle.some(t => t.isPlaying())) this.startIdle();
    }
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
    if (this.unifiedDragon) { this.defeatDragon(); return; }
    if (this.isBoss) return;

    // Rapid cascades can defeat another monster before the previous replacement arrives.
    if (this.pendingMinion) {
      this.pendingMinion.remove(false);
      this.pendingMinion = undefined;
      this.spawnNextMinion();
    }
    const old = e.img, oldShadow = e.shadow;
    for (const t of e.idle) t.stop();
    e.idle = [];
    this.tweens.killTweensOf(old);
    this.minionEntering = false;
    this.minionAttacking = false;
    old.setData("dying", true);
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
    this.showMonsterBonus();
    // the next minion charges in from the side
    this.pendingMinion = this.time.delayedCall(650, () => {
      this.pendingMinion = undefined;
      if (this.ended) return;
      this.spawnNextMinion();
    });
  }

  private spawnNextMinion() {
    const e = this.enemy;
    const id = this.g.enemyId;
    const img = this.add.image(this.v.W + 120, e.y, ENEMIES[id]?.art ?? "goblin").setOrigin(0.5, 1);
    img.setScale(e.h / img.height);
    const maxW = this.v.H >= 800 ? this.v.W * 0.56 : this.v.W * 0.50;
    if (img.displayWidth > maxW) img.setScale(maxW / img.width);
    const shadow = this.add.image(e.x, e.y - 4, "glow").setDisplaySize(e.h * 0.9, 22).setTint(0x000000).setAlpha(0);
    e.box.add([shadow, img]); e.img = img; e.shadow = shadow; e.id = id;
    this.minionEntering = true;
    sfx.roar(ENEMIES[id]?.roar ?? "roar_beast");
    this.tweens.add({ targets: img, x: e.x, duration: 420, ease: "Back.out", onComplete: () => {
      if (e.img !== img || !img.active) return;
      this.minionEntering = false;
      this.startIdle();
    } });
    this.tweens.add({ targets: shadow, alpha: 0.55, duration: 420 });
    this.refreshEnemy(true);
  }

  private showMonsterBonus() {
    const bonus = monsterBonus(this.def);
    const e = this.enemy;
    const y0 = this.v.top + 6 + 58;
    const upper = y0 + 48;
    const lower = this.boardRect.y - 26 - 33 - 16;
    // Favor a little extra clearance below the level title and booster row.
    const cy = (upper + lower) / 2 + (this.v.H > 820 ? Math.min(6, Math.max(0, (lower - upper - 54) / 3)) : 0);
    let c = this.monsterCallout;
    if (c?.active && this.monsterBonusState) {
      // Combine rapid kills into one readable callout and restart its reading time.
      this.monsterBonusState.count++;
      const st = this.monsterBonusState;
      if (st.phase === "out") { st.phase = "in"; st.from = c.alpha; st.elapsed = 0; }
      else if (st.phase === "hold") st.elapsed = 0;
    } else {
      c = this.add.container(this.v.W / 2, cy);
      c.setName("monster-bonus-callout");
      const title = text(this, 0, -12, "MONSTER SLAIN!", 17, {
        fontFamily: "Arial, Helvetica, sans-serif", fontStyle: "900", color: "#ffe7a6",
        stroke: "#160b20", strokeThickness: 3,
      });
      const reward = text(this, 0, 11, "", 15, {
        fontFamily: "Arial, Helvetica, sans-serif", fontStyle: "900", color: "#ffffff",
        stroke: "#160b20", strokeThickness: 3,
      });
      c.add([this.add.graphics(), title, reward]);
      c.setAlpha(0).setScale(0.96);
      this.monsterBonusLastFrame = performance.now();
      this.lTop.add(c);
      this.monsterCallout = c;
      this.monsterBonusState = { count: 1, phase: "in", elapsed: 0, from: 0 };
    }
    const count = this.monsterBonusState!.count;
    const [bg, title, reward] = c.list as [Phaser.GameObjects.Graphics, Phaser.GameObjects.Text, Phaser.GameObjects.Text];
    title.setText(count > 1 ? "MONSTERS SLAIN ×" + count : "MONSTER SLAIN!").setScale(1);
    reward.setText("+" + (bonus.score * count).toLocaleString() + " pts   ·   +" + (bonus.gold * count) + " gold").setScale(1);
    const w = Math.min(this.v.W - 32, Math.max(title.width, reward.width) + 32);
    for (const t of [title, reward]) if (t.width > w - 24) t.setScale((w - 24) / t.width);
    bg.clear();
    bg.fillStyle(0x160c25, 0.92).fillRoundedRect(-w / 2, -27, w, 54, 10);
    bg.lineStyle(1.5, 0xe0b95f, 1).strokeRoundedRect(-w / 2, -27, w, 54, 10);
    this.keepMonsterBonusVisible();
    sfx.coin();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      const px = e.x, py = e.y - e.h * 0.5;
      const spark = this.add.image(px, py, "spark").setDisplaySize(10, 10)
        .setTint(i % 2 ? 0xffd36b : 0xd6a0ff).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add(spark);
      const tx = Phaser.Math.Clamp(px + Math.cos(a) * 100, 8, this.v.W - 8);
      const ty = Phaser.Math.Clamp(py + Math.sin(a) * 48, upper, lower);
      this.tweens.add({ targets: spark, x: tx, y: ty, alpha: 0, duration: 650, ease: "Cubic.out", onComplete: () => spark.destroy() });
    }
    this.refreshHud();
  }

  /** The bonus callout is above gameplay effects, but below pause menus and other dialogs. */
  private keepMonsterBonusVisible() {
    const c = this.monsterCallout;
    if (!c?.active) return;
    const list = this.lTop.list;
    const blocker = list.find(o => {
      if (o === c || !o.active) return false;
      if (o instanceof Phaser.GameObjects.Rectangle) return !!o.input && o.width >= this.v.W;
      if (o instanceof Phaser.GameObjects.Container) {
        const first = o.list[0];
        return first instanceof Phaser.GameObjects.Rectangle && !!first.input && first.width >= this.v.W;
      }
      return false;
    });
    const idx = list.indexOf(c);
    if (blocker) {
      const bi = list.indexOf(blocker);
      if (idx !== bi - 1) { list.splice(idx, 1); list.splice(list.indexOf(blocker), 0, c); this.lTop.queueDepthSort(); }
    } else if (idx !== list.length - 1) {
      this.lTop.bringToTop(c);
    }
  }

  private updateMonsterBonus(delta: number) {
    const c = this.monsterCallout, st = this.monsterBonusState;
    if (!c?.active || !st) return;
    this.keepMonsterBonusVisible();
    // Use elapsed wall time rather than Phaser's smoothed frame delta so low frame rates do not shorten or lengthen it.
    const now = performance.now();
    const elapsed = this.monsterBonusLastFrame === undefined ? delta : now - this.monsterBonusLastFrame;
    this.monsterBonusLastFrame = now;
    st.elapsed += Math.max(0, elapsed);
    const smooth = (t: number) => { const p = Phaser.Math.Clamp(t, 0, 1); return p * p * (3 - 2 * p); };
    if (st.phase === "in") {
      const p = smooth(st.elapsed / 250);
      c.setAlpha(st.from + (1 - st.from) * p).setScale(0.96 + 0.04 * p);
      if (st.elapsed >= 250) { st.elapsed -= 250; st.phase = "hold"; c.setAlpha(1).setScale(1); }
    }
    if (st.phase === "hold" && st.elapsed >= 2800) {
      st.elapsed -= 2800; st.phase = "out";
    }
    if (st.phase === "out") {
      c.setAlpha(1 - smooth(st.elapsed / 400));
      if (st.elapsed >= 400) {
        c.destroy();
        this.monsterCallout = undefined;
        this.monsterBonusState = undefined;
      }
    }
  }

  /** End-of-level transitions wait for both visible bonuses and killing blows still in flight. */
  private async waitForMonsterBonus() {
    const g = this.g;
    while (this.g === g && this.sys.isActive() && (this.pendingMonsterKills > 0 || this.monsterCallout?.active)) {
      await wait(this, 50);
    }
  }

  private goalIcon(icon: string, size: number): Phaser.GameObjects.Image {
    const key = icon === "score" ? "ustar_p" : icon.startsWith("gem") ? icon : icon === "ice" ? "ice_p" : icon === "stone" ? "stone1" : icon === "armor" ? "armor2" : icon === "boss" ? (this.def.boss?.icon ?? "boss_icon") : icon === "golden" ? "coin" : icon;
    const hexish = ["ice", "stone", "corrupt", "web", "cocoon", "armor", "swamp", "sand", "coral", "cloud"].includes(icon);
    return this.add.image(0, 0, key).setDisplaySize(hexish ? size * 1.12 : size, hexish ? size * 0.97 : size);
  }
  /** Top HUD: goal panel (left) · moves (centre) · score + star meter (right), mirrored on an 8-unit margin grid. */
  private buildHud(top: number, barH: number) {
    const { W } = this.v;
    const M = 8, MW = 76;
    const sideW = (W - 2 * M - MW - 2 * 6) / 2;
    const y0 = top, ph = barH;
    // goal panel
    this.lUi.add(this.makeHudBanner(M, y0, sideW, ph, "left"));
    const goals = this.g.goalProgress();
    this.lUi.add(text(this, M + sideW / 2, y0 + 15.5, this.isBoss ? "DEFEAT" : goals.length > 1 ? "GOALS" : "GOAL", 10.5, { fontStyle: "900", color: "#d8c6f2", stroke: "#0a0614", strokeThickness: 2.5 }));
    this.hud.goals = [];
    const n = Math.max(1, goals.length);
    const cw = (sideW - 12) / n;
    const isz = n === 1 ? 30 : n === 2 ? 26 : 21, fsz = n === 1 ? 22 : n === 2 ? 18 : 14;
    goals.forEach((gp, i) => {
      const c = this.add.container(M + 6 + cw * (i + 0.5), y0 + 37.5);
      const icon = this.goalIcon(gp.icon, isz);
      const t = text(this, 0, 1, "", fsz, { fontStyle: "900", color: "#ffffff", stroke: "#1a0b04", strokeThickness: 4 }).setOrigin(0, 0.5);
      const check = text(this, 0, 1, "✓", fsz + 2, { fontStyle: "900", color: "#7dff9a", stroke: "#0a3010", strokeThickness: 4 }).setOrigin(0, 0.5).setVisible(false);
      c.add([icon, t, check]);
      this.lUi.add(c);
      this.hud.goals.push({ c, t, check, gp, icon, cw, isz });
    });
    // gameplay-redesign-v2: ornate carved-gold circular MOVES rune medallion in the centre (Image 1)
    const mx = W / 2, my = y0 + ph / 2 + 1;
    this.lUi.add(this.add.image(mx, my, "moves_medallion").setDisplaySize(MW + 8, MW + 8));
    this.lUi.add(text(this, mx, my - 14, "MOVES", 8.5, { fontStyle: "900", color: "#f5e3b8", stroke: "#000", strokeThickness: 2.5 }));
    this.hud.moves = goldText(text(this, mx, my + 7, String(this.g.movesLeft), 27, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    this.lUi.add(this.hud.moves);
    this.movesPos = { x: mx, y: my };
    // score + star meter
    const sx = W - M - sideW;
    this.lUi.add(this.makeHudBanner(sx, y0, sideW, ph, "right"));
    this.lUi.add(text(this, sx + sideW / 2, y0 + 15.5, "SCORE", 10.5, { fontStyle: "900", color: "#d8c6f2", stroke: "#0a0614", strokeThickness: 2.5 }));
    this.hud.score = text(this, sx + sideW / 2, y0 + 28, "0", 17, { fontStyle: "900", color: "#ffe7a6", stroke: "#1a0b04", strokeThickness: 4 });
    this.lUi.add(this.hud.score);
    // hud-stone-polish-v11: the star meter's visible TRACK runs from the left edge of the 1st star disc to the
    // right edge of the 3rd star disc, and the three stars sit at the track's beginning, exact middle and end.
    const sby = y0 + 44.5;
    const DR = 8;            // star disc radius
    const trackL = sx + 15, trackR = sx + sideW - 15;
    const trackW = trackR - trackL;
    const SMH = 11;
    // recessed dark track with a thin antique-gold rim, spanning exactly the star track
    const tg = this.add.graphics();
    tg.fillStyle(0x07040f, 0.95); tg.fillRoundedRect(trackL, sby - SMH / 2, trackW, SMH, SMH / 2);
    tg.lineStyle(1.2, 0xb98a34, 0.95); tg.strokeRoundedRect(trackL, sby - SMH / 2, trackW, SMH, SMH / 2);
    tg.lineStyle(0.6, 0xffe6a0, 0.35); tg.strokeRoundedRect(trackL - 1, sby - SMH / 2 - 1, trackW + 2, SMH + 2, SMH / 2 + 1);
    this.lUi.add(tg);
    const fillL = trackL + DR, fillR = trackR - DR; // star centres: beginning, middle, end
    this.hud.sbar = this.add.rectangle(trackL + 2, sby, 0, 5, 0xffcc33).setOrigin(0, 0.5);
    this.lUi.add(this.hud.sbar);
    this.hud.sbw = trackW - 4;
    this.hud.starXs = [fillL, (trackL + trackR) / 2, fillR];
    this.hud.stars = this.def.stars.map((_s, i) => {
      const x = this.hud.starXs[i];
      // dark disc behind each star so unlit stars still read clearly on the meter
      const disc = this.add.circle(x, sby, DR, 0x0d0818, 1).setStrokeStyle(1.5, 0xb9a2e0, 0.9);
      const st = this.add.image(x, sby, "ustar_p").setDisplaySize(14.5, 14.5).setTint(0x9d94b8).setAlpha(0.95);
      this.lUi.add([disc, st]);
      return { st, disc, on: false, i };
    });
    this.refreshHud(true);
  }

  /** Left of the enemy: menu button + level title. Right: in-level boosters with count badges. */
  private buildBoosters(y0: number, _boardTop: number) {
    const { W } = this.v;
    const M = 8, cy = y0 + (this.unifiedDragon ? 23 : 28);
    // gameplay-redesign: round gold pause button (opens the level menu)
    const pauseBtn = iconButton(this, M + 18, cy, 16, drawPause, () => this.openMenu());
    this.lUi.add(pauseBtn);
    // level title with a guaranteed clear gap between "LEVEL" and the number
    const tx = M + 42;
    const titleParts: Phaser.GameObjects.Text[] = [];
    if (this.def.id === DAILY_ID || this.isBoss) {
      titleParts.push(goldText(text(this, tx, cy - 8, this.def.id === DAILY_ID ? "DAILY TRIAL" : "BOSS BATTLE", 16, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }).setOrigin(0, 0.5)));
    } else {
      const tA = goldText(text(this, tx, cy - 8, "LEVEL", 16, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }).setOrigin(0, 0.5));
      const tB = goldText(text(this, tx + tA.width + 7, cy - 8, String(this.def.id), 16, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }).setOrigin(0, 0.5));
      titleParts.push(tA, tB);
    }
    const sub = text(this, tx + 1, cy + 12, (this.isBoss ? chapterOf(this.def).name : this.def.name).toUpperCase(), 10.5, { fontStyle: "900", color: "#efe4ff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const maxW = W / 2 - 62 - tx;
    const totW = titleParts.reduce((a, t) => a + t.width, 0) + (titleParts.length - 1) * 7;
    if (totW > maxW) { const k = maxW / totW; let xx = tx; for (const t of titleParts) { t.setScale(k); t.x = xx; xx += t.width * k + 7 * k; } }
    if (sub.width > maxW) sub.setScale(maxW / sub.width);
    this.lUi.add([...titleParts, sub]);
    IN_BOOSTERS.forEach((b, i) => {
      const x = W - M - 21 - i * 47, y = cy;
      const c = iconButton(this, x, y, 18, BOOSTERS[b].icon, () => this.useBooster(b));
      const badge = this.add.graphics();
      const nTxt = text(this, 15, 15, "", 11, { fontStyle: "900", color: "#ffffff" });
      c.add([badge, nTxt]);
      this.lUi.add(c);
      this.boosterBtns[b] = { c, n: nTxt, badge } as any;
    });
    this.refreshBoosters();
  }
  private refreshBoosters() {
    for (const [b, v] of Object.entries(this.boosterBtns)) {
      const n = economy.boosters.count(b as BoosterId);
      v.n.setText(String(n));
      const bg = (v as any).badge as Phaser.GameObjects.Graphics;
      bg.clear(); bg.fillStyle(n ? 0xc9281f : 0x3a3448, 1).fillCircle(15, 15, 9.5); bg.lineStyle(1.6, 0xffffff, n ? 0.96 : 0.5).strokeCircle(15, 15, 9.5);
      (v.c as any).icon?.setAlpha(n ? 1 : 0.55);
      const glowOn = this.mode === b;
      (v.c.list[0] as Phaser.GameObjects.Image).setTint(glowOn ? 0xfff0a0 : n ? 0xffffff : 0xb0a8c0);
      v.c.setScale(glowOn ? 1.15 : 1);
    }
  }

  /**
   * gameplay-polish-v10: pre-cropped full-bleed hero card texture. The hero art is cover-fitted (top-anchored so the
   * head stays framed in the upper-centre) across the entire inner card area, clipped to the card's inner rounded
   * rectangle; the card's own bottom band (gold nameplate + lower gold rail) is re-drawn on top so the nameplate
   * and mana bar stay crisp over the portrait. Rendered at 4x for sharp Retina output.
   */
  private makeHeroPortrait(key: string, w: number, h: number) {
    const cw = Math.round(w), ch = Math.round(h);
    const out = "herocard_" + key + "_" + cw + "x" + ch;
    if (!this.textures.exists(out)) {
      const R = 4;
      const tex = this.textures.createCanvas(out, cw * R, ch * R)!;
      const c = tex.getContext();
      c.scale(R, R);
      // card nine-slice geometry (widgets.panel kind "card": ui_card 420x631, borders l/r 70, t 80, b 120, scale <= 0.3)
      const s = Math.min(0.3, w / (70 + 70 + 4), h / (80 + 120 + 4));
      // inner opening measured on the ui_card art (source px): x 27..393, y 50..612 (bottom is under the nameplate band)
      const ix0 = 27 * s, ix1 = w - 27 * s, iy0 = 50 * s, iy1 = h - 19 * s;
      const rad = 16 * s;
      c.save();
      c.beginPath();
      c.roundRect(ix0, iy0, ix1 - ix0, iy1 - iy0, rad);
      c.clip();
      c.fillStyle = "#14100c"; c.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);
      const src = this.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
      const iw = ix1 - ix0, ih = iy1 - iy0;
      // zoom in slightly past cover so the transparent rounded corners of the source art never show inside the card
      const k = Math.max(iw / src.width, ih / src.height) * 1.07;
      const dw = src.width * k, dh = src.height * k;
      // top-anchored: keep the top of the art (heads / hats) just inside the top inner edge
      const dx = ix0 + (iw - dw) / 2, dy = iy0 - dh * 0.015;
      c.drawImage(src, dx, dy, dw, dh);
      // soft shading at the bottom so the portrait melts into the nameplate area
      const sg = c.createLinearGradient(0, iy1 - 26, 0, iy1);
      sg.addColorStop(0, "rgba(0,0,0,0)"); sg.addColorStop(1, "rgba(0,0,0,0.35)");
      c.fillStyle = sg; c.fillRect(ix0, iy1 - 26, iw, 26);
      c.restore();

      // re-draw the card frame's bottom band (nameplate + bottom rail) over the portrait
      const card = this.textures.get("ui_card").getSourceImage() as CanvasImageSource & { width: number; height: number };
      const bandTop = h - 120 * s; // top of the bottom nine-slice border
      const SW = card.width, SH = card.height;
      const drawSlice = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => {
        if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;
        c.drawImage(card, sx, sy, sw, sh, dx, dy, dw, dh);
      };
      const L = 70, Rr = 70, B = 120;
      const lD = L * s, rD = Rr * s, bD = B * s;
      // bottom-left corner, bottom edge, bottom-right corner
      drawSlice(0, SH - B, L, B, 0, bandTop, lD, bD);
      drawSlice(L, SH - B, SW - L - Rr, B, lD, bandTop, w - lD - rD, bD);
      drawSlice(SW - Rr, SH - B, Rr, B, w - rD, bandTop, rD, bD);
      // left / right rails between the inner opening top and the bottom band are covered by the portrait only inside
      // the opening, so the side gold rails stay untouched (the portrait clip starts at ix0/ix1 inside them).
      tex.refresh();
    }
    return this.add.image(0, 0, out).setDisplaySize(cw, ch);
  }

  private buildHeroes(y: number, h: number) {
    const { W } = this.v;
    const M = 8, gap = 6;
    const w = (W - 2 * M - 2 * gap) / 3;
    this.party.map((h) => HEROES[h]).forEach((hero, i) => {
      const x = M + i * (w + gap);
      const box = this.add.container(x + w / 2, y + h / 2);
      const glow = this.add.image(0, 0, "glow").setDisplaySize(w * 1.6, h * 1.4).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      const fr = panel(this, -w / 2, -h / 2, w, h, "card");
      // gameplay-polish-v10: full-bleed hero portrait filling the whole inner card (edge-to-edge inside the gold frame)
      const por = this.makeHeroPortrait(HERO_KEYS[this.party[i]], w, h);
      const aura = this.add.image(0, 0, "glow").setDisplaySize(w * 1.05, h * 1.05).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      // hero level: a small medallion tucked inside the portrait's top-left corner
      const lx = -w / 2 + 19, ly = -h / 2 + 19;
      const lvBg = this.add.graphics(); lvBg.fillStyle(0x140a24, 0.95).fillCircle(lx, ly, 10); lvBg.lineStyle(2, GOLD, 1).strokeCircle(lx, ly, 10);
      const lvl = text(this, lx, ly + 0.5, "" + save.heroLevels[this.party[i]], 11, { fontStyle: "900", color: "#ffe7a6" });
      // gameplay-redesign: gold nameplate sits higher to leave room for the mana bar along the bottom edge
      // v0.10.0: nudge the hero name down so it sits vertically centred inside the gold nameplate ribbon
      const nmY = h / 2 - 31 + 5;
      const nm = text(this, 0, nmY, hero.name, 10.5, { fontStyle: "900", color: "#3a2104", stroke: "#ffe9b0", strokeThickness: 1.5 });
      if (nm.width > w - 20) nm.setScale((w - 20) / nm.width);
      const barW = w - 26, barH2 = 9, barTop = h / 2 - 20;
      const bg = this.add.graphics();
      bg.fillStyle(0x05030c, 0.92).fillRoundedRect(-barW / 2, barTop, barW, barH2, barH2 / 2);
      bg.lineStyle(1.4, GOLD, 0.95).strokeRoundedRect(-barW / 2, barTop, barW, barH2, barH2 / 2);
      bg.lineStyle(0.8, 0xfff1c0, 0.35).strokeRoundedRect(-barW / 2 - 1.6, barTop - 1.6, barW + 3.2, barH2 + 3.2, barH2 / 2 + 1.6);
      const fill = this.add.rectangle(-barW / 2 + 1.5, barTop + barH2 / 2, 0, barH2 - 3, hero.tint).setOrigin(0, 0.5);
      const fillHi = this.add.rectangle(-barW / 2 + 1.5, barTop + 2.6, 0, 1.8, 0xffffff, 0.45).setOrigin(0, 0.5);
      const tap = text(this, 0, -h * 0.06, "CAST!", 22, { fontStyle: "900", color: "#ffffff", stroke: "#" + hero.tint.toString(16).padStart(6, "0"), strokeThickness: 5, shadow: { offsetX: 0, offsetY: 2, color: "#000", blur: 6, fill: true, stroke: true } }).setVisible(false);
      box.add([glow, fr, por, aura, nm, bg, fill, fillHi, lvBg, lvl, tap]);
      box.setSize(w, h);
      box.setInteractive();
      box.on("pointerup", () => this.castHero(i));
      this.lUi.add(box);
      this.heroes.push({ box, fill, fillHi, glow, aura, por, tap, ready: false, w, h, barW, baseY: y + h / 2, cx: x + w / 2 });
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
      const hg = this.hud.goals[gi++];
      if (!hg) continue;
      hg.t.setText(gp.icon === "score" ? gp.left.toLocaleString() : String(gp.left)).setScale(1);
      hg.t.setVisible(!gp.done); hg.check.setVisible(gp.done);
      // centre icon + number inside the chip
      const tw = gp.done ? hg.check.width : hg.t.width;
      const room = hg.cw - hg.isz - 8;
      if (!gp.done && tw > room) hg.t.setScale(room / tw);
      const total = hg.isz + 4 + Math.min(tw, room);
      hg.icon.x = -total / 2 + hg.isz / 2; hg.t.x = hg.check.x = -total / 2 + hg.isz + 4;
      if (gp.done && !hg.doneShown) { hg.doneShown = true; this.tweens.add({ targets: hg.c, scale: 1.35, duration: 160, yoyo: true }); this.burst(this.fx.stars, 8, hg.c.x + 10, hg.c.y); }
    }
    const target = this.g.score;
    if (instant) this.shownScore = target;
    this.tweens.addCounter({ from: this.shownScore, to: target, duration: instant ? 0 : 450, onUpdate: (tw) => { const v = Math.round(tw.getValue() ?? 0); this.hud.score.setText(v.toLocaleString()); this.updateStarBar(v); } });
    this.shownScore = target;
  }
  private updateStarBar(score: number) {
    if (!this.hud.sbar) return;
    // piecewise-linear fill mapped onto the star centres (beginning / middle / end)
    const [t0, t1, t2] = this.def.stars;
    const [x0, x1, x2] = this.hud.starXs as number[];
    const ox = this.hud.sbar.x;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
    let fx: number;
    if (score <= 0) fx = ox;
    else if (score < t0) fx = lerp(ox, x0, score / t0);
    else if (score < t1) fx = lerp(x0, x1, (score - t0) / Math.max(1, t1 - t0));
    else if (score < t2) fx = lerp(x1, x2, (score - t1) / Math.max(1, t2 - t1));
    else fx = ox + this.hud.sbw;
    this.hud.sbar.width = Math.max(0, fx - ox);
    for (const s of this.hud.stars) if (!s.on && score >= this.def.stars[s.i]) {
      s.on = true; s.st.clearTint().setAlpha(1); s.disc.setStrokeStyle(1.5, 0xffe08a, 1);
      this.tweens.add({ targets: s.st, scale: s.st.scale * 1.8, duration: 180, yoyo: true });
      this.burst(this.fx.stars, 8, s.st.x, s.st.y);
      sfx.star(s.i);
    }
  }
  private refreshHeroes() {
    this.heroes.forEach((hc, i) => {
      const v = this.g.charge[i] / CHARGE_MAX;
      this.tweens.add({ targets: hc.fillHi ? [hc.fill, hc.fillHi] : hc.fill, width: v * (hc.barW - 3), duration: 300, ease: "Quad.out" });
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
    const g = ornateFrame(this, -130, -16, 260, 32, "bar");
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
    if (this.isBoss && this.g.bossHp > 0) {
      if (this.g.plateJustOpened) { this.g.plateJustOpened = false; this.platesOpened(); }
      const ph = this.g.takePhaseChange();
      if (ph) await this.phaseBanner(ph);
    }
    if (consumedMove) {
      if (this.isBoss && this.g.bossHp > 0) {
        const att = this.g.bossTick();
        this.refreshEnemy();
        if (att) await this.bossAttack(att);
      }
      if (!this.isBoss && this.g.movesMade % 4 === 0 && this.g.enemyHp > 0) this.lunge();
      const am = this.g.afterMove();
      await this.animateHazards(am);
      if (am.portals.length || am.rotors.length || am.currents.length || am.mimics.length) await this.resolve(null, []);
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
    // hex rotors turn their ring of gems one step
    if (am.rotors.length) {
      sfx.rotor();
      for (const gv of this.gearV) if (am.rotors.some((rt) => rt.hub.c === gv.hub.c && rt.hub.r === gv.hub.r)) this.tweens.add({ targets: gv.img, angle: gv.img.angle - 60, duration: 320, ease: "Back.out" });
      await Promise.all(am.rotors.flatMap((rt) => rt.moves.map((mv) => {
        const v = this.views.get(mv.gem.id); if (!v) return Promise.resolve();
        const h = this.pos(rt.hub.c, rt.hub.r), a = this.pos(mv.from.c, mv.from.r), b = this.pos(mv.to.c, mv.to.r);
        const a0 = Math.atan2(a.y - h.y, a.x - h.x); let a1 = Math.atan2(b.y - h.y, b.x - h.x);
        if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
        const R = Math.hypot(a.x - h.x, a.y - h.y), R2 = Math.hypot(b.x - h.x, b.y - h.y);
        return new Promise<void>((res) => this.tweens.addCounter({ from: 0, to: 1, duration: 320, ease: "Sine.inOut", onUpdate: (tw) => { const t = tw.getValue() ?? 0; const ang = a0 + (a1 - a0) * t, rr = R + (R2 - R) * t; v.box.setPosition(h.x + Math.cos(ang) * rr, h.y + Math.sin(ang) * rr); }, onComplete: () => { v.box.setPosition(b.x, b.y); res(); } }));
      })));
      sfx.gear();
    }
    // swamp water seeps into a neighbour
    if (am.swamp) {
      const s = am.swamp; const p = this.pos(s.c, s.r);
      sfx.swampSpread();
      const gem = this.g.board.cells[s.c][s.r].gem; const v = gem && this.views.get(gem.id); if (v) v.img.setTint(0x7f9a70);
      const sv = this.makeSwamp(p.x, p.y); this.swampV.set(key(s.c, s.r), sv);
      sv.setScale(0); await tween(this, { targets: sv, scale: 1, duration: 380, ease: "Back.out" });
      this.refreshHud();
    }
    // corruption devours a neighbour
    if (am.spread) {
      const s = am.spread; const p = this.pos(s.c, s.r);
      if (this.sandy) sfx.whoosh(); else sfx.corrupt();
      const v = this.views.get(s.gem.id);
      if (v) { this.views.delete(s.gem.id); v.img.setTint(0x6a2a9a); this.tweens.add({ targets: v.box, scale: 0.2, alpha: 0, angle: -90, duration: 380, ease: "Quad.in", onComplete: () => v.box.destroy() }); }
      this.burst(this.fx.shadow, 12, p.x, p.y);
      const cv = this.makeCorrupt(p.x, p.y); this.corruptV.set(key(s.c, s.r), cv);
      cv.setScale(0); await tween(this, { targets: cv, scale: 1, duration: 420, ease: "Back.out" });
      this.refreshHud();
    }
    // v0.8 tidal currents: gems drift one cell along their row (the end gem wraps around)
    if (am.currents.length) {
      sfx.whoosh();
      await Promise.all(am.currents.map((mv) => {
        const v = this.views.get(mv.gem.id); if (!v) return Promise.resolve();
        const b = this.pos(mv.to.c, mv.to.r);
        if (mv.wrap) return tween(this, { targets: v.box, alpha: 0, scale: 0.4, duration: 160 }).then(() => { v.box.setPosition(b.x, b.y); return tween(this, { targets: v.box, alpha: 1, scale: 1, duration: 180, ease: "Back.out" }); });
        return tween(this, { targets: v.box, x: b.x, y: b.y, duration: 320, ease: "Sine.inOut" });
      }));
      for (const mv of am.currents) { const v = this.views.get(mv.gem.id); if (v) { const b = this.pos(mv.to.c, mv.to.r); v.box.setPosition(b.x, b.y).setScale(1).setAlpha(1); } }
    }
    // v0.8 mimic gems shift colour
    if (am.mimics.length) {
      sfx.chime();
      await Promise.all(am.mimics.map((m) => {
        const v = this.views.get(m.gem.id); if (!v) return Promise.resolve();
        return tween(this, { targets: v.img, scaleX: 0, duration: 120, ease: "Quad.in" }).then(() => { this.styleGem(v); this.burst(this.fx.glow, 3, v.box.x, v.box.y); v.img.scaleX = 0; return tween(this, { targets: v.img, scaleX: v.img.scaleY, duration: 140, ease: "Quad.out" }); });
      }));
    }
    // rune bombs tick down (and some go off)
    for (const v of this.views.values()) if (v.gem.timer !== undefined) this.styleBadge(v);
    let ticking = false; for (const v of this.views.values()) if (v.gem.timer) ticking = true;
    if (ticking) sfx.runeTick();
    for (const b of am.bombs) {
      const p = this.pos(b.c, b.r);
      const v = this.views.get(b.gem.id); if (v) this.styleBadge(v);
      if ((this.def.chapter ?? 1) === 5) sfx.bogBoom(); else sfx.runeBoom(); buzz([60, 30, 60]);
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
      const hi = this.party.findIndex((h) => HEROES[h].color === r.gem.color);
      if (hi >= 0 && Math.random() < (many ? 0.25 : 0.65)) this.flyOrb(p.x, p.y, hi, GEM_PAL[r.gem.color].hex, delay);
      const goal = this.hud.goals.find((hg: any) => hg.gp.color === r.gem.color);
      if (goal && Math.random() < (many ? 0.3 : 0.8)) this.flyCollect(p.x, p.y, r.gem.color, goal.c, delay);
    }
    const dly = (c: number, r: number, base = 0) => origin ? Math.min(380, hexDist(origin.c, origin.r, c, r) * 34) : base;
    for (const h of s.iceHits) this.time.delayedCall(dly(h.c, h.r), () => this.hitIce(h.c, h.r, h.left));
    for (const h of s.stoneHits) this.time.delayedCall(dly(h.c, h.r, 60), () => this.hitStone(h.c, h.r, h.left));
    for (const h of s.chainHits) this.time.delayedCall(dly(h.c, h.r), () => this.hitChain(h.c, h.r, h.left));
    for (const h of s.corruptHits) this.time.delayedCall(dly(h.c, h.r, 40), () => this.hitCorrupt(h.c, h.r));
    for (const h of s.webHits) this.time.delayedCall(dly(h.c, h.r, 30), () => this.hitWeb(h.c, h.r));
    for (const h of s.cocoonHits) this.time.delayedCall(dly(h.c, h.r, 30), () => this.hitCocoon(h.c, h.r));
    for (const h of s.armorHits) this.time.delayedCall(dly(h.c, h.r, 50), () => this.hitArmor(h.c, h.r, h.left));
    for (const h of s.swampHits) this.time.delayedCall(dly(h.c, h.r, 30), () => this.hitSwamp(h.c, h.r));
    for (const h of s.cloudHits ?? []) this.time.delayedCall(dly(h.c, h.r, 20), () => this.hitCloud(h.c, h.r));
    for (const r of s.removed) if (r.gem.kind === "golden" || r.gem.kind === "lantern") {
      const p = this.pos(r.c, r.r);
      if (r.gem.kind === "golden") { sfx.coin(); this.burst(this.fx.coins, 8, p.x, p.y); this.floatText(p.x, p.y - 14, "+" + relicMods.goldenGold() + " gold", 15, 0xffd36b); }
      else { sfx.chime(); this.burst(this.fx.glow, 10, p.x, p.y); this.burst(this.fx.stars, 6, p.x, p.y); }
      const goal = this.hud.goals?.find((hg: any) => hg.gp.icon === r.gem.kind);
      if (goal) this.tweens.add({ targets: goal.c, scale: 1.25, duration: 120, yoyo: true });
    }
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
    } else if (res.damage > 0 || res.killed) {
      this.strikeEnemy({ x: this.v.W / 2, y: this.boardRect.y + 30 }, res.weakHit ? this.g.weak : 4, res.damage, res.weakHit, res.killed, maxDelay * 0.5);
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
  update(_time: number, delta: number) { settleCam(this); this.updateDragon(delta); this.updateMonsterBonus(delta); }

  /** Called when the real screen size changes mid-level. */
  relayout() {
    if (!this.v) return;
    if (this.g && this.g.movesMade === 0 && !this.ended && !this.busy) { this.scene.restart({ id: this.def.id, boosters: this.preBoosters, ...(this.betaPreview ? { betaPreview: true } : {}) }); return; }
    // keep the board state: refit the design space to the new width and keep the layout centred
    const z = Math.min(this.scale.width / 390, this.scale.height / this.v.H);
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
      const flash = add(this.add.rectangle(this.v.W / 2, this.v.H / 2, this.v.W + 2 * (this.v.bleedX ?? 0), this.v.H, 0xffffff, 0.9));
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
    else { img.setTexture("ice1").clearTint().setAlpha(1); this.tweens.add({ targets: img, scale: img.scale * 1.12, duration: 90, yoyo: true }); }
  }
  private hitStone(c: number, r: number, left: number) {
    const k = key(c, r), img = this.stoneV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.fx.shards.setParticleTint(0x9a8f86); this.fx.shards.explode(9, p.x, p.y); this.fx.dust.explode(5, p.x, p.y);
    sfx.stoneHit(left <= 0); buzz(15);
    if (left <= 0) { this.stoneV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.6, angle: 25, duration: 260, onComplete: () => img.destroy() }); }
    else { img.setTexture(this.stoneTex(left)); if ((this.def.chapter ?? 1) === 7) img.setAlpha(0.8); this.tweens.add({ targets: img, x: p.x + 3, duration: 40, yoyo: true, repeat: 2 }); }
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
    if (this.sandy) { sfx.whoosh(); this.fx.dust.setParticleTint(0xe0b070); this.burst(this.fx.dust, 10, p.x, p.y); this.burst(this.fx.stars, 4, p.x, p.y); }
    else { sfx.corrupt(); this.burst(this.fx.shadow, 10, p.x, p.y); this.burst(this.fx.stars, 6, p.x, p.y); }
    this.tweens.killTweensOf(cv.list);
    this.tweens.add({ targets: cv, alpha: 0, scale: 1.4, duration: 300, onComplete: () => cv.destroy() });
  }

  private hitWeb(c: number, r: number) {
    const k = key(c, r), img = this.webV.get(k); if (!img) return;
    const p = this.pos(c, r); this.webV.delete(k);
    sfx.webSnap();
    this.fx.shards.setParticleTint(0xf2f0ff); this.burst(this.fx.shards, 7, p.x, p.y); this.burst(this.fx.glow, 3, p.x, p.y);
    this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 1.35, angle: 25, duration: 260, onComplete: () => img.destroy() });
  }
  private hitCocoon(c: number, r: number) {
    const k = key(c, r), img = this.cocoonV.get(k); if (!img) return;
    const p = this.pos(c, r); this.cocoonV.delete(k);
    sfx.cocoonPop(); buzz(15);
    this.fx.shards.setParticleTint(0xffffff); this.burst(this.fx.shards, 10, p.x, p.y); this.burst(this.fx.stars, 8, p.x, p.y); this.burst(this.fx.dust, 4, p.x, p.y);
    this.tweens.killTweensOf(img);
    this.tweens.add({ targets: img, alpha: 0, scaleX: img.scaleX * 1.5, scaleY: img.scaleY * 0.5, duration: 240, onComplete: () => img.destroy() });
  }
  private hitArmor(c: number, r: number, left: number) {
    const k = key(c, r), img = this.armorV.get(k); if (!img) return;
    const p = this.pos(c, r);
    this.fx.shards.setParticleTint(0xd8a35a); this.burst(this.fx.shards, left <= 0 ? 12 : 6, p.x, p.y); this.burst(this.fx.fire, left <= 0 ? 6 : 3, p.x, p.y);
    sfx.armorHit(left <= 0); buzz(15);
    if (left <= 0) { this.armorV.delete(k); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.6, angle: -25, duration: 260, onComplete: () => img.destroy() }); }
    else { img.setTexture("armor" + left); this.tweens.add({ targets: img, x: p.x + 3, duration: 40, yoyo: true, repeat: 2 }); }
  }
  private hitSwamp(c: number, r: number) {
    const k = key(c, r), sv = this.swampV.get(k); if (!sv) return;
    const p = this.pos(c, r); this.swampV.delete(k);
    sfx.bubble();
    const gem = this.g.board.cells[c][r].gem; const v = gem && this.views.get(gem.id); if (v) v.img.clearTint();
    this.fx.shards.setParticleTint(0x8aff5a); this.burst(this.fx.shards, 7, p.x, p.y); this.burst(this.fx.glow, 3, p.x, p.y);
    this.tweens.killTweensOf(sv.list);
    this.tweens.add({ targets: sv, alpha: 0, scale: 1.3, duration: 280, onComplete: () => sv.destroy() });
  }
  /** Golem: a special or spell pried its armor open. */
  private platesOpened() {
    const e = this.enemy;
    sfx.armorHit(true); buzz([30, 20, 30]);
    e.img.setTint(0xffd08a); this.time.delayedCall(500, () => e.img.active && e.img.clearTint());
    this.burst(this.fx.fire, 24, e.x, e.y); this.burst(this.fx.shards, 12, e.x, e.y);
    this.floatText(e.x, e.y - 30, "PLATES OPEN!", 22, 0x2a8a3a);
    this.refreshEnemy();
  }
  /** Boss enters a new phase: roar, shake and a banner naming it. */
  private async phaseBanner(ph: BossPhase) {
    const e = this.enemy;
    sfx.roar(this.def.boss?.roar ?? "roar_dragon"); buzz([80, 40, 80]);
    shakeCam(this, 500, 0.008);
    if (this.unifiedDragon) {
      this.dragonGlow(0xb77cff, 0.42, 500);
      if (this.dragon && !this.dragon.dead) {
        this.dragon.hit = 1;
        this.dragonPulse();
      }
    }
    else this.tweens.add({ targets: e.img, scale: e.img.scale * 1.06, duration: 200, yoyo: true });
    this.burst(this.fx.shadow, 20, e.x, e.y);
    await this.banner("Phase " + (this.g.phase + 1) + ": " + ph.name, ph.text ?? "", 900);
    this.refreshEnemy();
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
    const bx = this.v.bleedX ?? 0, fullW = W + 2 * bx;
    band.fillStyle(0x0d0618, 0.9).fillRect(-bx, y - 48, fullW, 96);
    band.lineStyle(2.5, GOLD, 1).lineBetween(-bx, y - 48, W + bx, y - 48).lineBetween(-bx, y + 48, W + bx, y + 48);
    band.lineStyle(1, 0xffe08a, 0.5).lineBetween(-bx, y - 44, W + bx, y - 44).lineBetween(-bx, y + 44, W + bx, y + 44);
    const t = goldText(text(this, W / 2, y - (sub ? 10 : 0), main, 30, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 6 }));
    if (t.width > W - 30) t.setScale((W - 30) / t.width);
    alignInk(t);
    c.add([band, t]);
    if (sub) {
      const st = alignInk(text(this, W / 2, y + 26, sub, 13, { color: "#e7d3a3", wordWrap: { width: W - 40 }, align: "center" }));
      const available = 84;
      if (inkHeight(t) + inkHeight(st) + 12 > available) {
        const k = (available - inkHeight(t) - 12) / inkHeight(st);
        st.setScale(Math.max(0.6, k));
      }
      const rows = distributeRows(y - 44, y + 44, [inkHeight(t), inkHeight(st)]);
      t.setY(rows[0]); st.setY(rows[1]);
      c.add(st);
    }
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
    const t = alignInk(text(this, 0, 0, msg, 13, { color: "#fff4dc", wordWrap: { width: 280 }, align: "center" }));
    const tw = t.width + 44, th = Math.max(34, t.height + 24);
    const g = ornateFrame(this, -tw / 2, -th / 2, tw, th, "hud");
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
    sfx.spell(this.party[i]);
    const res = this.g.cast(i);
    this.refreshHeroes();
    await this.spellFx(i, res.order, res.targets);
    await this.resolve(res.step, [], true, res.bonus);
    if (HEROES[this.party[i]].id === "aldric" && this.isBoss) this.freezeBoss();
    this.refreshEnemy();
    if (this.g.goalsDone()) return this.win();
    if (!this.g.board.findMove()) await this.reshuffle();
    this.busy = false; this.resetIdle();
  }
  /** Card zooms up into a cast pose, then a full-width splash. */
  private async heroSplash(i: number) {
    const { W } = this.v; const hero = HEROES[this.party[i]]; const hc = this.heroes[i];
    this.tweens.killTweensOf([hc.box, hc.glow]);
    hc.glow.setAlpha(1);
    await tween(this, { targets: hc.box, scale: 1.18, y: hc.baseY - 26, duration: 200, ease: "Back.out" });
    this.burst(this.fx.stars, 16, hc.cx, hc.baseY - 26);
    const y = this.boardRect.y + this.boardRect.h * 0.45;
    const c = this.add.container(0, 0);
    const band = this.add.graphics();
    const bx = this.v.bleedX ?? 0, fullW = W + 2 * bx;
    band.fillStyle(0x000000, 0.7).fillRect(-bx, y - 78, fullW, 156);
    band.fillStyle(hero.tint, 0.28).fillRect(-bx, y - 78, fullW, 156);
    band.lineStyle(3, hero.tint, 1).lineBetween(-bx, y - 78, W + bx, y - 78).lineBetween(-bx, y + 78, W + bx, y + 78);
    const rays = this.add.image(96, y, "glow").setDisplaySize(260, 260).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD);
    const por = this.add.image(-140, y, HERO_KEYS[this.party[i]]).setDisplaySize(160, 160);
    const t = text(this, W + 160, y - 14, hero.spell.toUpperCase() + "!", 24, { deco: true, fontStyle: "900", color: "#ffffff", stroke: "#" + hero.tint.toString(16).padStart(6, "0"), strokeThickness: 6 });
    const maxW = W - 190; if (t.width > maxW) t.setScale(maxW / t.width);
    const pw = heroPower(i, save.heroLevels[this.party[i]]);
    const t2 = text(this, W + 160, y + 20, hero.name + "  ·  Lv " + save.heroLevels[this.party[i]] + "  ·  " + Math.round(pw.damage * (1 + (this.g.mods.spellDamage ?? 0))) + " dmg", 12, { color: "#ffe7a6", stroke: "#000", strokeThickness: 3 });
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
    const hid = HEROES[this.party[i]].id;
    if (hid === "valka") {
      // Phoenix Dive: a blazing phoenix dives from the top, then fire races along the three lines
      const t = order[0]; const p = this.pos(t.c, t.r);
      const bird = this.add.image(p.x - 120, r.y - 80, "glow").setDisplaySize(S * 3.4, S * 3.4).setTint(0xff7a3d).setBlendMode(Phaser.BlendModes.ADD);
      const core = this.add.image(bird.x, bird.y, "star4").setDisplaySize(S * 1.6, S * 1.6).setTint(0xfff1a8).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add([bird, core]);
      const trail = this.add.particles(0, 0, "spark", { follow: bird, lifespan: 420, speed: { min: 10, max: 60 }, scale: { start: 1.1, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xffd36b, 0xff7a3d, 0xff3b2d], blendMode: "ADD", frequency: 12 });
      this.lFx.add(trail);
      await tween(this, { targets: [bird, core], x: p.x, y: p.y, duration: 380, ease: "Quad.in" });
      trail.stop(); this.time.delayedCall(450, () => trail.destroy());
      bird.destroy(); core.destroy();
      this.punch(0.03, 8); buzz([40, 20, 40]);
      this.burst(this.fx.fire, 36, p.x, p.y);
      const ring = this.add.image(p.x, p.y, "ring").setDisplaySize(S, S).setTint(0xff9a3d).setBlendMode(Phaser.BlendModes.ADD); this.lFx.add(ring);
      this.tweens.add({ targets: ring, displayWidth: S * 9, displayHeight: S * 9, alpha: 0, duration: 520, onComplete: () => ring.destroy() });
      const far = [...targets].sort((a, b) => hexDist(t.c, t.r, a.c, a.r) - hexDist(t.c, t.r, b.c, b.r));
      far.forEach((q, k) => { const pp = this.pos(q.c, q.r); this.time.delayedCall(Math.min(360, hexDist(t.c, t.r, q.c, q.r) * 45), () => this.burst(this.fx.fire, 4, pp.x, pp.y)); void k; });
      await wait(this, 380);
      return;
    }
    if (hid === "aldric") {
      // Glacier Cleave: frost overlay + falling ice shards down the columns
      const frost = this.add.image(this.v.W / 2, this.v.H / 2, "frostedge").setDisplaySize((this.v.W + 2 * (this.v.bleedX ?? 0)) * 1.1, this.v.H * 1.05).setAlpha(0);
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
    } else if (hid === "lumi") {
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
    const img = e.img;
    if (!img.active || img.getData("dying")) return;
    if (this.minionEntering || this.minionAttacking) {
      this.time.delayedCall(450, () => {
        if (!this.ended && e.img === img && img.active && !img.getData("dying") && !this.minionEntering && !this.minionAttacking) this.lunge();
      });
      return;
    }
    this.minionAttacking = true;
    for (const t of e.idle) t.stop();
    e.idle = [];
    const b = (img.getData("idleBase") as { x: number; y: number; sx: number; sy: number } | undefined)
      ?? { x: e.x, y: e.y, sx: img.scaleX, sy: img.scaleY };
    img.setData("idleBase", b);
    const sx = b.sx, sy = b.sy;
    img.setAngle(0);
    this.tweens.chain({ targets: img, tweens: [
      { scaleY: sy * 0.86, scaleX: sx * 1.1, duration: 140, ease: "Sine.easeOut" },
      { scaleY: sy * 1.12, scaleX: sx * 1.12, y: e.y + 6, duration: 120, ease: "Back.easeOut" },
      { scaleY: sy, scaleX: sx, y: e.y, duration: 260, ease: "Sine.easeInOut" },
    ], onComplete: () => {
      if (e.img !== img || !img.active || img.getData("dying")) return;
      this.minionAttacking = false;
      this.startIdle();
    } });
    if (this.g.movesMade % 8 === 0) sfx.roar(ENEMIES[this.g.enemyId]?.roar ?? "roar_beast"); else sfx.play("whoosh", { vol: 0.3, rate: 0.7 });
  }

  private freezeBoss() {
    const img = this.enemy.img;
    if (this.unifiedDragon) {
      if (this.dragon) this.dragon.frozen = 900;
      this.dragonGlow(0x9fdcff, 0.4, 900);
      this.fx.frost.explode(20, this.enemy.x, this.enemy.y);
      return;
    }
    img.setTint(0x9fdcff);
    this.fx.frost.explode(20, this.enemy.x, this.enemy.y);
    this.time.delayedCall(900, () => img.active && img.clearTint());
  }

  private async bossAttack(att: BossAttack) {
    const e = this.enemy, img = e.img;
    const art = this.def.boss?.art ?? "boss_dragon";
    const wyrm = art === "boss_wyrm";
    const K = att.kind;
    const look: Record<string, { tint: number; orb: number; title: string; sub: string }> = {
      petrify: art === "boss_golem" ? { tint: 0xffb347, orb: 0xffa040, title: "Stone Hurl!", sub: "The Golem turns gems to stone" } : wyrm ? { tint: 0x9fdcff, orb: 0x7fd0ff, title: "Frost Breath!", sub: "The Wyrm turns gems to stone" } : { tint: 0xd6a0ff, orb: 0x9b3dff, title: "Shadowfire!", sub: "The dragon turns gems to stone" },
      web: { tint: 0xe6dcff, orb: 0xf2eeff, title: "Silk Snare!", sub: "The Widow webs your gems" },
      armor: { tint: 0xffb347, orb: 0xffa040, title: "Rivet Barrage!", sub: "Iron plates bolt over your gems" },
      bombs: { tint: 0x9dff6a, orb: 0x7dff4a, title: "Hex Bombs!", sub: "Morwenna plants bog bombs" },
      portals: { tint: 0xc77dff, orb: 0x7dff4a, title: "Twisted Gates!", sub: "The portal exits swap places" },
      swamp: { tint: 0x9dff6a, orb: 0x6aff3a, title: "Bog Surge!", sub: "Swamp water rises over your gems" },
      sand: { tint: 0xffd08a, orb: 0xffc060, title: "Sandstorm!", sub: "The Sphinx buries gems in sand" },
      coral: { tint: 0x7fffe0, orb: 0x5af0d0, title: "Coral Grasp!", sub: "The Kraken Queen grows coral over your gems" },
      clouds: { tint: 0xbfd8ff, orb: 0xdfeaff, title: "Storm Front!", sub: "The Lich rolls thunderclouds over the board" },
    };
    const L = look[K] ?? look.petrify;
    sfx.roar(this.def.boss?.roar ?? "roar_dragon"); buzz([60, 40, 80]);
    if (K === "web") sfx.webSpin(); else if (K === "armor") sfx.gear(); else if (K === "swamp" || K === "bombs") sfx.bubble();
    shakeCam(this, 600, 0.01);
    if (this.unifiedDragon) {
      await this.dragonAttack();
    } else {
      img.setTint(L.tint);
      this.tweens.killTweensOf(e.box);
      e.box.setPosition(0, 0).setAngle(0);
      await tween(this, { targets: e.box, y: -10, duration: 260, yoyo: true, ease: "Quad.out" });
      if (img.active) img.clearTint();
      if (!this.ended && !e.idle.some(t => t.isPlaying())) this.startIdle();
    }
    await this.banner(L.title, L.sub, 450);
    if (att.portals?.length) {
      sfx.portal();
      this.cameras.main.flash(220, 120, 255, 90);
      this.rebuildPortals();
      for (const pp of att.portals) { const p = this.pos(pp.c, pp.r); this.burst(this.fx.glow, 8, p.x, p.y); }
      await wait(this, 300);
    }
    await Promise.all(att.cells.map((cl, k) => new Promise<void>((res) => {
      const p = this.pos(cl.c, cl.r);
      const orb = this.add.image(e.x, e.y, "glow").setDisplaySize(44, 44).setTint(L.orb).setBlendMode(Phaser.BlendModes.ADD);
      this.lFx.add(orb);
      this.tweens.add({ targets: orb, x: p.x, y: p.y, delay: k * 120, duration: 420, ease: "Quad.in", onComplete: () => {
        orb.destroy();
        const ck = key(cl.c, cl.r);
        const pop = (o: Phaser.GameObjects.Image | Phaser.GameObjects.Container) => { const sc = o.scale; o.setScale(sc * 1.4).setAlpha(0); this.tweens.add({ targets: o, scale: sc, alpha: 1, duration: 200 }); };
        if (K === "sand") { sfx.swampSpread(); const cv = this.makeCorrupt(p.x, p.y); this.corruptV.set(ck, cv); pop(cv); }
        else if (K === "clouds") { sfx.whoosh(); if (!this.cloudV.has(ck)) { const cv = this.makeCloud(p.x, p.y); this.cloudV.set(ck, cv); pop(cv); } }
        else if (K === "petrify" || K === "armor" || K === "coral") {
          const v = this.views.get(cl.gem.id); if (v) { this.views.delete(cl.gem.id); v.box.destroy(); }
          if (K === "petrify" || K === "coral") {
            sfx.petrify();
            const cs = this.cellSize();
            const st = this.add.image(p.x, p.y, this.stoneTex(1)).setDisplaySize(cs.w * 1.02, cs.h * 1.02);
            this.lOver.add(st); this.stoneV.set(ck, st); pop(st);
          } else { sfx.armorHit(false); const a = this.makeArmor(p.x, p.y, 2); this.armorV.set(ck, a); pop(a); }
        } else if (K === "web") { sfx.webSnap(); const w = this.makeWeb(p.x, p.y, cl.c, cl.r); this.webV.set(ck, w); pop(w); }
        else if (K === "swamp") { sfx.swampSpread(); const v = this.views.get(cl.gem.id); if (v) v.img.setTint(0x7f9a70); const sv = this.makeSwamp(p.x, p.y); this.swampV.set(ck, sv); pop(sv); }
        else { sfx.runeTick(); const v = this.views.get(cl.gem.id); if (v) { this.styleBadge(v); this.tweens.add({ targets: v.box, scale: 1.3, duration: 150, yoyo: true }); } }
        this.burst(wyrm ? this.fx.frost : K === "web" ? this.fx.glow : K === "armor" || (K === "petrify" && art === "boss_golem") ? this.fx.fire : K === "petrify" ? this.colorFx[2] : this.colorFx[3], 12, p.x, p.y);
        this.fx.dust.explode(6, p.x, p.y);
        res();
      } });
    })));
    this.refreshEnemy(); this.refreshHud();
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
    const dark = this.add.rectangle(W / 2, H / 2, W + 2 * (this.v.bleedX ?? 0), H, 0x000000, 0.85); this.lTop.add(dark);
    e.bar.width = 0; this.hud.barHi.width = 0; this.hud.barLo.width = 0;
    await wait(this, 250);
    // move the boss above the overlay for the reveal
    const spot = this.add.image(e.x, e.y, this.unifiedDragon ? "boss_shadow_dragon" : e.img.texture.key).setScale(e.img.scaleX).setTint(0x000000);
    if (this.unifiedDragon && this.dragon) {
      const d = this.dragon;
      spot.setPosition(d.x, d.y).setOrigin(e.img.originX, e.img.originY).setScale(d.base, d.base);
      const bleed = this.v.bleedX ?? 0;
      const mask = this.make.graphics({}, false);
      mask.fillStyle(0xffffff).fillRect(-bleed, 0, W + 2 * bleed, this.boardRect.y + 4);
      spot.setMask(mask.createGeometryMask());
    }
    this.lTop.add(spot);
    cam.pan(W / 2, e.y, 700, "Sine.easeInOut"); this.tweens.add({ targets: cam, zoom: z * 1.25, duration: 700, ease: "Sine.inOut" });
    await wait(this, 500);
    this.tweens.addCounter({ from: 0, to: 1, duration: 700, onUpdate: (tw) => { const v = tw.getValue() ?? 0; const c = Math.round(v * 255); spot.setTint(Phaser.Display.Color.GetColor(c, c, c)); } });
    await wait(this, 500);
    sfx.roar(this.def.boss?.roar ?? "roar_dragon"); buzz([80, 40, 120]);
    shakeCam(this, 900, 0.012);
    this.burst(this.fx.shadow, 30, e.x, e.y);
    const name = goldText(text(this, W / 2, e.y + 50, this.def.boss!.name.toUpperCase(), 28, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 7, shadow: { offsetX: 0, offsetY: 4, color: "#000", blur: 10, fill: true, stroke: true } }));
    const fitW = (W - 36) / 1.25; // the camera is zoomed 1.25x during the reveal
    if (name.width > fitW) name.setScale(fitW / name.width);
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
      else if (b === "extraMoves") { this.g.movesLeft += 3; this.refreshHud(); this.floatText(this.movesPos.x, this.movesPos.y + 30, "+3", 22, 0x2a7a2a); }
    }
    for (const m of made) {
      const v = this.views.get(m.gem.id); if (!v) continue;
      this.styleGem(v);
      this.burst(this.fx.stars, 10, v.box.x, v.box.y);
      this.tweens.add({ targets: v.box, scale: 1.5, duration: 200, yoyo: true, ease: "Quad.out" });
    }
    if (made.length || this.preBoosters.length) { sfx.create(); await wait(this, 400); }
  }
  private showTutorial(title: string, bodyText: string): Promise<void> {
    return new Promise((done) => {
      const { W, H } = this.v;
      const pw = 336, ph = 350;
      const m = modal(this, W, H, pw, ph, this.lTop);
      const { py } = m;
      const lumi = this.add.image(0, 0, circleTexture(this, "hero_lumi")).setDisplaySize(48, 48);
      const t = alignInk(goldText(text(this, 0, 0, title, 20, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
      if (t.width > pw - 152) t.setScale((pw - 152) / t.width);
      const body = alignInk(text(this, W / 2, 0, bodyText, 14, { color: "#f7ead0", align: "center", wordWrap: { width: pw - 80 }, lineSpacing: 4, fontStyle: "700" }));
      const rows = stackRows(py, pw, ph, [48, inkHeight(body), 44], 10);
      const tw = inkWidth(t), groupW = 48 + 12 + tw;
      lumi.setPosition(W / 2 - groupW / 2 + 24, rows[0]);
      const ring = this.add.graphics();
      ring.lineStyle(1.8, GOLD, 1).strokeCircle(lumi.x, lumi.y, 24);
      t.setPosition(W / 2 - groupW / 2 + 48 + 12 + tw / 2, rows[0]);
      body.setY(rows[1]);
      const ok = button(this, W / 2, rows[2], 180, 44, "GOT IT", () => m.close(done), "gold", 19);
      m.c.add([lumi, ring, t, body, ok]);
    });
  }

  private async win() {
    if (this.ended) return; this.ended = true; this.busy = true; this.stopHint(); this.setMode("none");
    sfx.win(this.isBoss); buzz([40, 60, 40]);
    const e = this.enemy;
    if (this.isBoss) {
      for (const t of e.idle) t.stop();
      this.burst(this.fx.shadow, 40, e.x, e.y); this.burst(this.fx.stars, 30, e.x, e.y); this.burst(this.fx.fire, 30, e.x, e.y);
      if (this.unifiedDragon) {
        this.defeatDragon();
      } else {
        e.img.setTintFill(0xffffff);
        this.tweens.add({ targets: e.img, alpha: 0, scale: e.img.scale * 1.2, duration: 1000 });
      }
      shakeCam(this, 900, 0.014);
      sfx.enemyDie();
    }
    await this.banner(this.isBoss ? this.def.boss!.name.replace(/^The /, "") + " Slain!" : "Level Complete!", this.g.movesLeft > 0 ? "Hero Finale: leftover moves become blasters!" : "", 800);
    let n = 0;
    while (this.g.movesLeft > 0 && n < 40) {
      const conv = this.g.finaleConvert(); if (!conv) break; n++;
      const v = this.views.get(conv.gem.id); if (v) { this.styleGem(v); this.tweens.add({ targets: v.box, scale: 1.4, duration: 100, yoyo: true }); }
      const p = this.pos(conv.c, conv.r);
      const zap = this.add.image(this.movesPos.x, this.movesPos.y, "glow").setDisplaySize(18, 18).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffe08a); this.lFx.add(zap);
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
    const rankBefore = partyRank();
    let daily: { gold: number } | null = null;
    const bonus = monsterBonus(this.def);
    const monsterKills = this.isBoss ? 0 : this.g.kills;
    const monsterGold = monsterKills * bonus.gold;
    if (this.betaPreview) {
      await wait(this, 300);
      await this.waitForMonsterBonus();
      if (this.sys.isActive()) this.go("Map", { chapter: this.def.chapter ?? 1, focusLevel: this.def.id, advanced: false, previewComplete: true });
      return;
    }
    if (this.def.id === DAILY_ID) {
      daily = claimDaily();
      if (daily && monsterGold > 0) {
        save.gold += monsterGold;
        daily = { ...daily, gold: daily.gold + monsterGold };
        persist();
      }
    }
    else {
      const first = !(save.stars[this.def.id] > 0);
      // map-replay-scroll: only a win on the current furthest unlocked level advances the frontier
      const unlockedBefore = save.unlocked;
      recordWin(this.def.id, stars, this.g.score, ALL_LEVELS[ALL_LEVELS.length - 1].id);
      this.advancedFrontier = save.unlocked > unlockedBefore;
      rewards = levelRewards(this.def, stars, this.g.kills, first, this.g.kinds.golden);
      // v0.8: first boss win drops its relic (one-time gold) and Morwenna's fall brings Valka to the party roster
      const relic = first && this.def.boss ? relicByBoss(this.def.id) : undefined;
      if (relic) { const g = claimRelic(relic.id); rewards.gold += g; this.winExtra.relic = relic.name; }
      if (first && Object.values(HERO_UNLOCK).includes(this.def.id)) this.winExtra.hero = "Valka Emberheart";
    }
    hooks.levelWin(this.def.id, stars);
    // v0.7.1: no Victory popup. Save everything first, then go straight back to the map, which shows the
    // rewards as a short toast and walks the hero marker on to the next level.
    const rankAfter = partyRank();
    await flushSave();
    await wait(this, 300);
    await this.waitForMonsterBonus();
    if (!this.sys.isActive()) return;
    const nextDef = this.nextLevel();
    const isDaily = this.def.id === DAILY_ID;
    // map-replay-scroll: replaying an already-completed level (frontier not advanced) returns to THAT level's chapter/node
    const replay = !isDaily && !this.advancedFrontier;
    const chapter = isDaily ? (betaMap.chapter ?? (save.chapter || this.def.chapter || 1)) : replay ? (this.def.chapter ?? 1) : nextDef ? (nextDef.chapter ?? 1) : (this.def.chapter ?? 1);
    this.go("Map", {
      chapter,
      focusLevel: isDaily ? undefined : this.def.id,
      advanced: this.advancedFrontier,
      winReturn: {
        id: this.def.id, stars, score: this.g.score,
        gold: daily ? daily.gold : rewards.gold, xp: daily ? 0 : rewards.xp,
        booster: daily ? BOOSTERS[(daily as unknown as { booster: BoosterId }).booster].name : undefined,
        rankUp: rankAfter > rankBefore ? rankAfter : 0,
        boss: this.isBoss, daily: isDaily, chapterDone: !!nextDef && (nextDef.chapter ?? 1) !== (this.def.chapter ?? 1),
        allDone: !nextDef && !isDaily,
        relic: this.winExtra.relic, hero: this.winExtra.hero,
        monsterKills: isDaily && !daily ? 0 : monsterKills,
        monsterGold: isDaily && !daily ? 0 : monsterGold,
      },
    });
  }
  private async lose() {
    if (this.ended) return; this.ended = true; this.busy = true; this.stopHint();
    sfx.lose(); hooks.levelLose(this.def.id);
    if (this.unifiedDragon) {
      this.dragonGlow(0x9b3dff, 0.35, 700);
      void this.dragonAttack();
    }
    else this.tweens.add({ targets: this.enemy.box, y: -12, duration: 160, yoyo: true, repeat: 2 });
    await this.banner("Out of Moves", "", 550);
    await this.waitForMonsterBonus();
    if (!this.sys.isActive()) return;
    if (hooks.canOfferContinue()) {
      this.openContinueModal();
    } else {
      consumeLife();
      this.resultPanel(false, 0, { gold: 0, xp: 0 });
    }
  }
  private openContinueModal() {
    const { W, H } = this.v;
    const pw = Math.min(344, W - 24), ph = Math.min(448, H - 48);
    const m = modal(this, W, H, pw, ph, this.lTop);
    const { c, py } = m;

    const title = alignInk(goldText(text(this, W / 2, 0, "Out of Moves!", 25, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    if (title.width > pw - 112) title.setScale((pw - 112) / title.width);
    c.add(title);

    // Remaining goals summary
    const prog = this.g.goalProgress().filter((gp) => !gp.done).slice(0, 2);
    const goalLines = prog.map((gp) => {
      const line = gp.icon === "boss" ? "Boss HP left: " + gp.left.toLocaleString() : gp.label + ": " + gp.left.toLocaleString() + " to go";
      const gt = alignInk(text(this, W / 2, 0, line, 12.5, { fontStyle: "900", color: "#ffb8a8", stroke: "#000", strokeThickness: 2.5 }));
      if (gt.width > pw - 80) gt.setScale((pw - 80) / gt.width);
      c.add(gt);
      return gt;
    });
    const goalH = goalLines.reduce((sum, gt) => sum + inkHeight(gt), 0) + Math.max(0, goalLines.length - 1) * 7;
    const heights = [inkHeight(title), ...(goalLines.length ? [goalH] : []), 26, 44, 44, 44, 40];
    const rows = stackRows(py, pw, ph, heights, 8);
    let ri = 0;
    title.setY(rows[ri++]);
    if (goalLines.length) {
      let gy = rows[ri++] - goalH / 2;
      for (const gt of goalLines) { const gh = inkHeight(gt); gt.setY(gy + gh / 2); gy += gh + 7; }
    }
    const goldY = rows[ri++];
    const actionY = rows.slice(ri);

    // Gold balance pill
    const gBoxW = 148;
    c.add(innerCard(this, W / 2 - gBoxW / 2, goldY - 14, gBoxW, 28, { shape: "pill" }));
    const goldLabel = text(this, W / 2, goldY, "GOLD: " + save.gold.toLocaleString(), 12, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 2 });
    c.add(goldLabel);

    const msg = text(this, W / 2, goldY, "", 11.5, { fontStyle: "900", color: "#ff9b9b", stroke: "#000", strokeThickness: 2 });
    c.add(msg);
    const noGold = () => {
      sfx.invalid();
      msg.setText("Not enough gold!");
      goldLabel.setVisible(false);
      this.time.delayedCall(1400, () => {
        if (!c.active) return;
        msg.setText(""); goldLabel.setVisible(true);
      });
    };

    const bw = pw - 72;
    const baseCost = this.continueCount === 0 ? 100 : this.continueCount === 1 ? 200 : 350;
    const packCost = baseCost + 80;

    const resumeWith = (addMoves: number, grantHammer = false) => {
      this.g.movesLeft += addMoves;
      this.continueCount++;
      if (grantHammer) economy.boosters.grant("hammer", 1, "continue_pack");
      this.ended = false;
      this.busy = false;
      this.refreshHud();
      sfx.coins();
      m.close(() => {
        this.resetIdle();
        this.banner("+" + addMoves + " Moves!", grantHammer ? "+1 Hammer added!" : "Keep matching!", 850);
      });
    };

    // 1. +5 Moves for Gold
    c.add(button(this, W / 2, actionY[0], bw, 44, `+5 MOVES  ·  ${baseCost} GOLD`, () => {
      if (save.gold < baseCost) { noGold(); return; }
      save.gold -= baseCost; persist();
      resumeWith(5, false);
    }, "gold", 14.5));

    // 2. 1x optional Rewarded Ad for +3 Moves per level
    const adLabel = this.adContinueUsed ? "AD CONTINUE USED" : "+3 MOVES  ·  WATCH FREE AD";
    const adBtn = button(this, W / 2, actionY[1], bw, 44, adLabel, () => {
      if (this.adContinueUsed) return;
      AdService.showRewarded(this, "continue", "+3 Extra Moves", { depth: 200 }).then((ok) => {
        if (ok) {
          this.adContinueUsed = true;
          resumeWith(3, false);
        }
      });
    }, "purple", 14);
    if (this.adContinueUsed) adBtn.setAlpha(0.5);
    c.add(adBtn);

    // 3. +5 Moves + Hammer pack for Gold
    c.add(button(this, W / 2, actionY[2], bw, 44, `+5 MOVES + HAMMER  ·  ${packCost} G`, () => {
      if (save.gold < packCost) { noGold(); return; }
      save.gold -= packCost; persist();
      resumeWith(5, true);
    }, "gold", 13.5));

    // 4. Give up -> costs 1 life (unless unlimited/beta) and shows Defeat panel
    // boss-hud-overlays-v13: lifted cleanly into the dark purple interior well above the ornate gold bottom border
    const lifeNote = getLives().unlimited ? "GIVE UP" : "GIVE UP  (-1 ♥)";
    c.add(button(this, W / 2, actionY[3], bw, 40, lifeNote, () => {
      m.close(() => {
        consumeLife();
        this.resultPanel(false, 0, { gold: 0, xp: 0 });
      });
    }, "red", 14));
  }
  private resultPanel(won: boolean, stars: number, rw: { gold: number; xp: number }) {
    const { W, H } = this.v;
    const pw = 340, ph = won ? 420 : 340;
    const m = modal(this, W, H, pw, ph, this.lTop);
    const { c, px, py } = m;
    const titleStr = won ? (this.def.id === DAILY_ID ? "Trial Complete!" : this.isBoss ? "Victory!" : "Level " + this.def.id + " Complete") : "So Close!";
    const title = goldText(text(this, W / 2, py + 46, titleStr, won ? 24 : 28, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
    if (title.width > pw - 148) title.setScale((pw - 148) / title.width);
    alignInk(title);
    c.add(title);
    if (won) {
      const winRows = stackRows(py, pw, ph, [inkHeight(title), 84, 44, 22, 30, 46], 9);
      title.setY(winRows[0]);
      const starY = winRows[1] + 6;
      const rays = this.add.image(W / 2, starY, "glow").setDisplaySize(300, 200).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
      c.add(rays); this.tweens.add({ targets: rays, alpha: 0.2, duration: 900, yoyo: true, repeat: -1 });
      for (let i = 0; i < 3; i++) {
        const big = i === 1; const sx = W / 2 + (i - 1) * 82, sy = starY - (big ? 12 : 0); const size = big ? 84 : 66;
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
      c.add(text(this, W / 2, winRows[2] - 16, "SCORE", 12, { color: "#b9a2e0" }));
      const sc = goldText(text(this, W / 2, winRows[2] + 8, "0", 32, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 }));
      c.add(sc);
      this.tweens.addCounter({ from: 0, to: this.g.score, duration: 1200, ease: "Quad.out", onUpdate: (tw) => { if (sc.active) sc.setText(Math.round(tw.getValue() ?? 0).toLocaleString()); } });
      // rewards
      const ry = winRows[3];
      const goldIcon = this.add.image(W / 2 - 70, ry, "ustar_p").setDisplaySize(22, 22).setTint(0xffd36b);
      const goldT = text(this, W / 2 - 54, ry, "+0 gold", 15, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
      const xpT = text(this, W / 2 + 40, ry, rw.xp ? "+0 XP" : "", 15, { fontStyle: "900", color: "#b6e3ff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
      c.add([goldIcon, goldT, xpT]);
      const layoutRewards = () => {
        const gw = inkWidth(goldT), xw = rw.xp ? inkWidth(xpT) : 0;
        const total = 22 + 6 + gw + (rw.xp ? 18 + xw : 0);
        const left = W / 2 - total / 2;
        goldIcon.setX(left + 11);
        goldT.setX(left + 28);
        xpT.setX(left + 28 + gw + 18);
      };
      layoutRewards();
      this.time.delayedCall(1500, () => { if (rw.gold) sfx.coins(); });
      this.tweens.addCounter({ from: 0, to: 1, delay: 1500, duration: 900, onUpdate: (tw) => { if (!goldT.active || !xpT.active) return; const v = tw.getValue() ?? 0; goldT.setText("+" + Math.round(rw.gold * v) + " gold"); if (rw.xp) xpT.setText("+" + Math.round(rw.xp * v) + " XP"); layoutRewards(); } });
      const rank = partyRank();
      const lo = rankXp(rank), hi = rankXp(rank + 1);
      const frac = rank >= 10 ? 1 : (save.xp - lo) / (hi - lo);
      const bx = px + 50, bw = pw - 100, by = winRows[4] - 10;
      const bar = innerCard(this, bx, by - 9, bw, 18, { shape: "pill" });
      const fill = this.add.rectangle(bx + 5, by, 0, 9, 0x6fc6ff).setOrigin(0, 0.5);
      const rk = text(this, W / 2, winRows[4] + 9, "Party Rank " + rank + (rank >= 10 ? " (max)" : ""), 11, { color: "#cbb7e8" });
      c.add([bar, fill, rk]);
      this.tweens.add({ targets: fill, width: (bw - 10) * Math.max(0, Math.min(1, frac)), delay: 1600, duration: 700, ease: "Quad.out" });
      const nextDef = this.nextLevel();
      if (nextDef) c.add(button(this, W / 2 + 61, winRows[5], 112, 46, "NEXT ▸", () => this.go("Map", { chapter: nextDef.chapter ?? 1, autostart: nextDef.id }), "gold", 19));
      c.add(button(this, nextDef ? W / 2 - 61 : W / 2, winRows[5], 112, 46, "MAP", () => this.go("Map", { chapter: this.def.chapter ?? 1, focusLevel: this.def.id }), "purple", 18));
      if (!nextDef && this.def.id !== DAILY_ID) c.add(text(this, W / 2, (winRows[4] + winRows[5]) / 2, "All chapters complete! More regions coming soon.", 12, { color: "#ffe7a6", wordWrap: { width: pw - 60 }, align: "center" }));
    } else {
      const desc = alignInk(text(this, W / 2, 0, "You ran out of moves.", 15, { color: "#f7ead0" }));
      const prog = this.g.goalProgress();
      const lines = prog.map((gp) => {
        const t = alignInk(text(this, W / 2, 0, (gp.done ? "✓ " : "✗ ") + (gp.icon === "boss" ? "Boss HP left: " + gp.left : gp.label + (gp.done ? " done" : ": " + gp.left.toLocaleString() + " to go")), 14, { color: gp.done ? "#9dffb0" : "#ffb0a0" }));
        if (t.width > pw - 80) t.setScale((pw - 80) / t.width);
        return t;
      });
      const tip = alignInk(text(this, W / 2, 0, "Tip: level up heroes and bring boosters!", 12, { color: "#cbb7e8" }));
      if (tip.width > pw - 80) tip.setScale((pw - 80) / tip.width);
      const lineH = 20, groupH = lines.length ? (lines.length - 1) * lineH + inkHeight(lines[0]) : 0;
      const rows = stackRows(py, pw, ph, [inkHeight(title), inkHeight(desc), ...(lines.length ? [groupH] : []), inkHeight(tip), 46], 10);
      let i = 0;
      title.setY(rows[i++]);
      desc.setY(rows[i++]);
      if (lines.length) {
        const start = rows[i++] - groupH / 2 + inkHeight(lines[0]) / 2;
        lines.forEach((t, j) => t.setY(start + j * lineH));
      }
      tip.setY(rows[i++]);
      const by = rows[i++];
      c.add([desc, ...lines, tip]);
      c.add(button(this, W / 2 + 61, by, 112, 46, "RETRY", () => {
        if (!canStartLevel()) { openLivesModal(this, W, H, { depth: 200 }); return; }
        this.go("Map", { chapter: this.def.chapter ?? 1, autostart: this.def.id, focusLevel: this.def.id });
      }, "gold", 19));
      c.add(button(this, W / 2 - 61, by, 112, 46, "MAP", () => this.go("Map", { chapter: this.def.chapter ?? 1, focusLevel: this.def.id }), "purple", 18));
    }
  }
  private nextLevel(): LevelDef | undefined {
    if (this.def.id === DAILY_ID) return undefined;
    const i = ALL_LEVELS.findIndex((l) => l.id === this.def.id);
    return ALL_LEVELS[i + 1];
  }
  private go(scene: string, data?: object) {
    if (scene === "Map" && this.def.id === DAILY_ID && betaMap.chapter !== null) data = { ...data, chapter: betaMap.chapter, focusLevel: undefined };
    goScene(this, scene, data);
  }
  private openMenu() {
    if (this.ended) return;
    const wasBusy = this.busy; this.busy = true;
    const { W, H } = this.v;
    const pw = 290, ph = 340;
    const m = modal(this, W, H, pw, ph, this.lTop);
    const { c, py } = m;
    const t = alignInk(goldText(text(this, W / 2, 0, "Paused", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
    const rows = stackRows(py, pw, ph, [inkHeight(t), 42, 42, 42, 42], 10);
    t.setY(rows[0]);
    c.add(t);
    const close = () => m.close(() => { this.busy = wasBusy; this.resetIdle(); });
    c.add(button(this, W / 2, rows[1], pw - 76, 42, "RESUME", close, "gold", 18));
    c.add(button(this, W / 2, rows[2], pw - 76, 42, "SETTINGS", () => openSettings(this, W, H, { layer: this.lTop }), "purple", 17));
    c.add(button(this, W / 2, rows[3], pw - 76, 42, "RESTART", () => this.go("Level", this.betaPreview ? { id: this.def.id, betaPreview: true } : { id: this.def.id }), "purple", 17));
    c.add(button(this, W / 2, rows[4], pw - 76, 42, "WORLD MAP", () => this.go("Map", { chapter: this.def.chapter ?? 1, focusLevel: this.def.id }), "purple", 17));
  }
}
