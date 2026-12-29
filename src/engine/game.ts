import { Board, StepResult } from "./board";
import { monsterBonus } from "./monsterBonus";
import { Rng, shuffleInPlace } from "./rng";
import { LevelDef, Pos, Special, key, unkey, BossAttackKind, BossPhase, Gem, GemKind } from "./types";
import { hexDist } from "./hex";
import { LEVELS_PER_CHAPTER } from "../meta/levels";

export const HEROES = [
  { id: "aldric", name: "Sir Aldric", title: "Knight of the North", element: "Frost", color: 1, tint: 0x4fb4ff, spell: "Glacier Cleave", desc: "Shatters two full columns and freezes the boss's next attack." },
  { id: "lumi", name: "Lumi Foxheart", title: "Fox Mage", element: "Arcane", color: 2, tint: 0xc77dff, spell: "Chain Lightning", desc: "Lightning leaps across up to 12 gems of the most common colour." },
  { id: "borin", name: "Borin Stonebow", title: "Dwarf Archer", element: "Nature", color: 3, tint: 0x6ee06a, spell: "Rootshot Volley", desc: "Six arrows strike blockers first, each blasting a small area." },
  // v0.8: the first unlockable hero (beat Morwenna, the Chapter 5 boss)
  { id: "valka", name: "Valka Emberheart", title: "Phoenix Valkyrie", element: "Fire", color: 0, tint: 0xff7a3d, spell: "Phoenix Dive", desc: "Dives into the most crowded spot and blasts all three lines through it." },
] as const;
/** Level of the boss whose defeat unlocks each hero (heroes 0-2 are starters). */
export const HERO_UNLOCK: Record<number, number> = { 3: 5 * LEVELS_PER_CHAPTER }; // Valka: beat Morwenna, the Chapter 5 boss
/** Passive party bonuses from boss relics (see meta/relics.ts). */
export interface PartyMods { chargeStart?: number; chargeMul?: number; spellDamage?: number; }
export const CHARGE_MAX = 24;

/** Pure game rules for one level: shared by the Phaser scene and the headless balance simulator. */
export const ENEMIES: Record<string, { name: string; art: string; roar: string; hp: number }> = {
  goblin: { name: "Goblin Shaman", art: "goblin", roar: "goblin", hp: 1 },
  shadowwolf: { name: "Shadow Wolf", art: "shadowwolf", roar: "roar_beast", hp: 1.1 },
  thornbeast: { name: "Thorn Beast", art: "thornbeast", roar: "roar_beast", hp: 1.3 },
  iceimp: { name: "Ice Imp", art: "iceimp", roar: "goblin", hp: 1.1 },
  frostwolf: { name: "Frost Wolf", art: "frostwolf", roar: "roar_beast", hp: 1.2 },
  yeti: { name: "Yeti", art: "yeti", roar: "roar_beast", hp: 1.5 },
  // Chapter 3 - Webwood Hollow
  spider: { name: "Webwood Spider", art: "spider", roar: "roar_widow", hp: 1.2 },
  webwraith: { name: "Web Wraith", art: "webwraith", roar: "web_spin", hp: 1.3 },
  deadtree: { name: "Hollow Treant", art: "deadtree", roar: "roar_beast", hp: 1.6 },
  // Chapter 4 - Clockwork Foundry
  gearling: { name: "Gearling", art: "gearling", roar: "gear_clank", hp: 1.3 },
  brassscorp: { name: "Brass Scorpion", art: "brassscorp", roar: "gear_clank", hp: 1.4 },
  steamknight: { name: "Steam Knight", art: "steamknight", roar: "steam_hiss", hp: 1.7 },
  // Chapter 5 - Mirefen Bog
  swamphag: { name: "Swamp Hag", art: "swamphag", roar: "roar_witch", hp: 1.4 },
  bogtoad: { name: "Bog Toad", art: "bogtoad", roar: "bubble", hp: 1.5 },
  mudgolem: { name: "Mire Golem", art: "mudgolem", roar: "roar_golem", hp: 1.8 },
  // Chapter 6 - Sunscorch Dunes
  scarab: { name: "Sun Scarab", art: "scarab", roar: "gear_clank", hp: 1.5 },
  jackal: { name: "Jackal Warrior", art: "jackal", roar: "roar_beast", hp: 1.6 },
  sandgolem: { name: "Sand Golem", art: "sandgolem", roar: "roar_golem", hp: 1.9 },
  // Chapter 7 - Sunken Tides
  puffer: { name: "Spine Puffer", art: "puffer", roar: "bubble", hp: 1.6 },
  naga: { name: "Coral Naga", art: "naga", roar: "roar_witch", hp: 1.7 },
  crabturtle: { name: "Shellback Crab", art: "crabturtle", roar: "roar_beast", hp: 2.0 },
  // Chapter 8 - Stormspire Citadel
  stormwisp: { name: "Storm Wisp", art: "stormwisp", roar: "web_spin", hp: 1.7 },
  gargoyle: { name: "Spire Gargoyle", art: "gargoyle", roar: "roar_beast", hp: 1.8 },
  stormknight: { name: "Storm Knight", art: "stormknight", roar: "steam_hiss", hp: 2.1 },
};
/** Default minion line-up per chapter (a level can override it with "enemies"). */
export const CHAPTER_ENEMIES: Record<number, string[]> = {
  1: ["goblin", "shadowwolf", "thornbeast"],
  2: ["iceimp", "frostwolf", "yeti"],
  3: ["spider", "webwraith", "deadtree"],
  4: ["gearling", "brassscorp", "steamknight"],
  5: ["swamphag", "bogtoad", "mudgolem"],
  6: ["scarab", "jackal", "sandgolem"],
  7: ["puffer", "naga", "crabturtle"],
  8: ["stormwisp", "gargoyle", "stormknight"],
};
export interface BossAttack { kind: BossAttackKind; cells: { c: number; r: number; gem: Gem }[]; portals?: { c: number; r: number; id: number }[]; }

/** Spell power by hero level (1-10). */
export function heroPower(h: number, lvl: number) {
  return {
    chargeMul: 1 + 0.07 * (lvl - 1),
    columns: 2 + (lvl >= 4 ? 1 : 0) + (lvl >= 8 ? 1 : 0),
    chain: 10 + lvl * 2,
    arrows: 5 + Math.ceil(lvl / 2),
    damage: 80 + 30 * lvl,
  };
}

export interface AfterMove {
  portals: ReturnType<Board["portalSwap"]>;
  rotors: ReturnType<Board["rotateRotors"]>;
  swamp: ReturnType<Board["spreadSwamp"]>;
  spread: ReturnType<Board["spreadCorruption"]>;
  bombs: ReturnType<Board["tickBombs"]>;
  currents: ReturnType<Board["flowCurrents"]>;
  mimics: ReturnType<Board["shiftMimics"]>;
}

/** Pure game rules for one level: shared by the Phaser scene and the headless balance simulator. */
export class Game {
  board: Board;
  movesLeft: number;
  score = 0;
  collected = [0, 0, 0, 0, 0, 0];
  charge = [0, 0, 0];
  /** v0.8: flavoured gems cleared (golden / lantern / mimic) */
  kinds: Record<GemKind, number> = { golden: 0, lantern: 0, mimic: 0 };
  bossHp = 0;
  bossMax = 0;
  bossTimer = 0;
  frozenTurns = 0;
  movesMade = 0;
  enemyHp = 0; enemyMax = 0; enemyIdx = 0; kills = 0;
  weak: number;
  private corruptHit = false;
  private swampHit = false;
  /** Boss phases (index into def.boss.phases), armored-boss plate timer and attack cycle. */
  phase = 0;
  private phaseShown = 0;
  plateOpen = 0;
  plateJustOpened = false;
  private attackN = 0;
  readonly startIce: number; readonly startStone: number; readonly startChain: number;
  /** heroLevels/party are per party slot: party[slot] = hero index into HEROES, heroLevels[slot] = that hero's level. */
  constructor(public def: LevelDef, rng: Rng, public heroLevels: number[] = [1, 1, 1], public party: number[] = [0, 1, 2], public mods: PartyMods = {}) {
    this.board = new Board(def, rng);
    this.movesLeft = def.moves;
    this.startIce = this.board.iceLeft();
    this.startStone = this.board.stoneLeft();
    this.startChain = this.board.chainLeft();
    if (def.boss) { this.bossHp = this.bossMax = def.boss.hp; this.bossTimer = def.boss.attackEvery; }
    this.weak = def.boss?.weak ?? def.weak ?? (def.id * 7) % def.colors;
    this.spawnEnemy();
    if (mods.chargeStart) this.charge = this.charge.map(() => Math.round(CHARGE_MAX * mods.chargeStart!));
  }
  heroOf(slot: number) { return HEROES[this.party[slot] ?? slot]; }
  get isBoss() { return !!this.def.boss; }
  get enemyId(): string { const l = this.def.enemies ?? CHAPTER_ENEMIES[this.def.chapter ?? 1] ?? CHAPTER_ENEMIES[1]; return l[this.enemyIdx % l.length]; }
  get phases(): BossPhase[] { return this.def.boss?.phases ?? []; }
  get phaseDef(): BossPhase | undefined { return this.phases[this.phase]; }
  /** Returns the new phase once, right after the boss enters it (for the phase banner). */
  takePhaseChange(): BossPhase | null { if (this.phase > this.phaseShown) { this.phaseShown = this.phase; return this.phases[this.phase]; } return null; }
  get armored(): boolean { return !!this.def.boss?.armored && this.plateOpen <= 0 && this.bossHp > 0; }
  private spawnEnemy() {
    const base = 260 + (this.def.id >= 900 ? 15 : this.def.id) * 14;
    this.enemyMax = this.enemyHp = Math.round(base * (ENEMIES[this.enemyId]?.hp ?? 1) * (1 + 0.12 * this.kills));
  }

  /** Apply a resolved step; returns score, enemy damage, whether the weakness was hit and whether a minion fell. */
  applyStep(s: StepResult, cascade: number, fromSpell = false, spellBonus = 0): { points: number; damage: number; weakHit: boolean; killed: boolean } {
    this.score += s.points;
    for (let i = 0; i < 6; i++) this.collected[i] += s.collected[i];
    if (s.corruptHits.length) this.corruptHit = true;
    if (s.swampHits.length) this.swampHit = true;
    for (const k of ["golden", "lantern", "mimic"] as GemKind[]) this.kinds[k] += s.kinds?.[k] ?? 0;
    // armored boss: any special blast (or hero spell) pries its plates open for a few turns
    if (this.isBoss && this.def.boss!.armored && (s.blasts.length || fromSpell) && this.bossHp > 0) {
      const open = (this.phaseDef?.openTurns ?? 2) + 1; // +1: the tick at the end of this move doesn't count
      if (this.plateOpen <= 0) this.plateJustOpened = true;
      this.plateOpen = Math.max(this.plateOpen, open);
    }
    // heroes charge from their element (faster with hero level); fire, lightning & pearl charge everyone a little
    for (let h = 0; h < 3; h++) {
      const own = s.collected[this.heroOf(h).color] * heroPower(h, this.heroLevels[h]).chargeMul * (1 + (this.mods.chargeMul ?? 0));
      const shared = (s.collected[0] + s.collected[4] + s.collected[5]) * 0.2;
      if (!fromSpell) this.charge[h] = Math.min(CHARGE_MAX, this.charge[h] + own + shared);
    }
    const weakGems = s.collected[this.weak] ?? 0;
    let damage = Math.round((s.gemsCleared + weakGems) * 6 * (1 + (cascade - 1) * 0.25) + s.specialsMade * 25 + spellBonus);
    if (this.isBoss && this.def.boss!.armored && this.plateOpen <= 0) damage = Math.round(damage * this.def.boss!.armored);
    let killed = false;
    if (this.isBoss) {
      if (this.bossHp > 0) this.bossHp = Math.max(0, this.bossHp - damage);
      const f = this.bossHp / this.bossMax;
      for (let i = this.phases.length - 1; i > this.phase; i--) if (f <= this.phases[i].at && this.bossHp > 0) { this.phase = i; break; }
    }
    else {
      this.enemyHp -= damage;
      if (this.enemyHp <= 0) {
        killed = true; this.kills++; this.score += monsterBonus(this.def).score;
        for (let h = 0; h < 3; h++) if (!fromSpell) this.charge[h] = Math.min(CHARGE_MAX, this.charge[h] + 2);
        this.enemyIdx++; this.spawnEnemy();
      }
    }
    return { points: s.points, damage, weakHit: weakGems > 0, killed };
  }

  /** Board hazards that act after every player move. */
  afterMove(): AfterMove {
    const portals = this.board.portalSwap();
    const rotors = this.board.rotateRotors();
    const spread = !this.corruptHit && this.board.corruptLeft() > 0 ? this.board.spreadCorruption() : null;
    this.corruptHit = false;
    const swamp = !this.swampHit && this.board.swampLeft() > 0 ? this.board.spreadSwamp() : null;
    this.swampHit = false;
    const bombs = this.board.tickBombs();
    if (bombs.length) this.movesLeft = Math.max(0, this.movesLeft - (this.def.bombPenalty ?? 5) * bombs.length);
    const currents = this.board.flowCurrents();
    const mimics = this.board.shiftMimics();
    return { portals, rotors, spread, swamp, bombs, currents, mimics };
  }

  goalProgress(): { label: string; icon: string; left: number; done: boolean; color?: number }[] {
    const out = [];
    for (const g of this.def.goals) {
      switch (g.type) {
        case "score": out.push({ label: "Score", icon: "score", left: Math.max(0, g.target - this.score), done: this.score >= g.target }); break;
        case "collect": { const left = Math.max(0, g.count - this.collected[g.color]); out.push({ label: "Collect", icon: "gem" + g.color, left, done: left === 0, color: g.color }); break; }
        case "ice": { const left = this.board.iceLeft(); out.push({ label: "Ice", icon: "ice", left, done: left === 0 }); break; }
        case "stone": { const left = this.board.stoneLeft(); const coral = (this.def.chapter ?? 1) === 7; out.push({ label: coral ? "Coral" : "Stone", icon: coral ? "coral" : "stone", left, done: left === 0 }); break; }
        case "chain": { const left = this.board.chainLeft(); out.push({ label: "Chains", icon: "chain", left, done: left === 0 }); break; }
        case "corrupt": { const left = this.board.corruptLeft(); const sand = (this.def.chapter ?? 1) === 6; out.push({ label: sand ? "Sand" : "Corruption", icon: sand ? "sand" : "corrupt", left, done: left === 0 }); break; }
        case "cloud": { const left = this.board.cloudLeft(); out.push({ label: "Clouds", icon: "cloud", left, done: left === 0 }); break; }
        case "lantern": { const left = Math.max(0, g.count - this.kinds.lantern); out.push({ label: "Lanterns", icon: "lantern", left, done: left === 0 }); break; }
        case "golden": { const left = Math.max(0, g.count - this.kinds.golden); out.push({ label: "Gold Gems", icon: "golden", left, done: left === 0 }); break; }
        case "web": { const left = this.board.webLeft(); out.push({ label: "Webs", icon: "web", left, done: left === 0 }); break; }
        case "cocoon": { const left = this.board.cocoonLeft(); out.push({ label: "Cocoons", icon: "cocoon", left, done: left === 0 }); break; }
        case "armor": { const left = this.board.armorLeft(); out.push({ label: "Armor", icon: "armor", left, done: left === 0 }); break; }
        case "swamp": { const left = this.board.swampLeft(); out.push({ label: "Swamp", icon: "swamp", left, done: left === 0 }); break; }
        case "boss": out.push({ label: "Boss", icon: "boss", left: this.bossHp, done: this.bossHp <= 0 }); break;
      }
    }
    return out;
  }
  goalsDone() { return this.goalProgress().every((g) => g.done); }
  stars(): number {
    const [, b, c] = this.def.stars;
    return this.score >= c ? 3 : this.score >= b ? 2 : 1;
  }

  get attackEvery() { return this.phaseDef?.attackEvery ?? this.def.boss?.attackEvery ?? 3; }
  get attackCount() { return this.phaseDef?.attackCount ?? this.def.boss?.attackCount ?? 3; }
  /** The attack the boss will use next (for the HUD). */
  get nextAttack(): BossAttackKind { const l = this.phaseDef?.attacks ?? [this.def.boss?.attack ?? "petrify"]; return l[this.attackN % l.length]; }

  /** Called after each player move resolves. Returns what the boss did, if it attacked. */
  bossTick(): BossAttack | null {
    if (!this.isBoss || this.bossHp <= 0) return null;
    if (this.plateOpen > 0) this.plateOpen--;
    if (this.frozenTurns > 0) { this.frozenTurns--; return null; }
    this.bossTimer--;
    if (this.bossTimer > 0) return null;
    this.bossTimer = this.attackEvery;
    const kind = this.nextAttack; this.attackN++;
    const n = this.attackCount, b = this.board;
    switch (kind) {
      case "web": return { kind, cells: b.webGems(n) };
      case "armor": return { kind, cells: b.armorGems(n) };
      case "swamp": return { kind, cells: b.swampGems(n) };
      case "sand": return { kind, cells: b.sandGems(n) };
      case "clouds": return { kind, cells: b.cloudGems(n) };
      case "coral": return { kind, cells: b.petrify(n) };
      case "bombs": return { kind, cells: b.bombGems(n, this.def.boss!.bombTimer ?? 6) };
      case "portals": { const portals = b.shufflePortals(); return { kind, cells: b.bombGems(Math.max(1, n - 1), this.def.boss!.bombTimer ?? 6), portals }; }
      default: return { kind: "petrify", cells: b.petrify(n) };
    }
  }

  heroReady(h: number) { return this.charge[h] >= CHARGE_MAX; }

  /** Cast a hero spell. Returns the first step to resolve (gravity/cascades follow as normal). */
  cast(h: number): { step: StepResult; targets: Pos[]; order: Pos[]; bonus: number } {
    this.charge[h] = 0;
    const b = this.board;
    const pw = heroPower(h, this.heroLevels[h]);
    const bonus = Math.round(pw.damage * (1 + (this.mods.spellDamage ?? 0)));
    const hid = this.heroOf(h).id;
    if (hid === "valka") {
      // Phoenix Dive: the spot whose three lines hold the most clearable stuff, then all three lines through it
      const val = (k: number) => { const p = unkey(k); const cl = b.get(p.c, p.r); return cl ? 1 + cl.ice + cl.cloud + (cl.stone + cl.chain + cl.armor + cl.cocoon + cl.web + cl.swamp + cl.corrupt) * 2 : 0; };
      let best = b.all()[0], bestS = -1;
      for (const cl of b.all()) { let s = 0; const seen = new Set<number>(); for (let a = 0; a < 3; a++) for (const k of b.lineCells(cl.c, cl.r, a)) if (!seen.has(k)) { seen.add(k); s += val(k); } s += b.rng() * 0.5; if (s > bestS) { bestS = s; best = cl; } }
      const set = new Set<number>(); for (let a = 0; a < 3; a++) for (const k of b.lineCells(best.c, best.r, a)) if (b.get(unkey(k).c, unkey(k).r)) set.add(k);
      for (const k of b.radiusCells(best.c, best.r, 1)) set.add(k);
      const targets = [...set].map(unkey);
      const step = b.trigger(targets, { kind: "spell", c: best.c, r: best.r, targets });
      return { step, targets, order: [{ c: best.c, r: best.r }], bonus };
    }
    if (hid === "aldric") {
      // Glacier Cleave: the two columns with the most clearable stuff
      const scoreCol = (c: number) => { let s = 0; for (let r = 0; r < b.rows; r++) { const cl = b.get(c, r); if (cl) s += 1 + cl.ice + cl.stone * 2 + cl.chain * 2 + cl.armor * 2 + cl.cocoon * 2 + cl.web * 2 + cl.swamp * 2; } return s; };
      let best = 0, bestS = -1;
      const n = pw.columns;
      for (let c = 0; c <= b.cols - n; c++) { let s = 0; for (let k = 0; k < n; k++) s += scoreCol(c + k); if (s > bestS) { bestS = s; best = c; } }
      const targets: Pos[] = [];
      for (const c of Array.from({ length: n }, (_, k) => best + k)) for (let r = 0; r < b.rows; r++) if (b.get(c, r)) targets.push({ c, r });
      if (this.isBoss) this.frozenTurns = 2;
      const step = b.trigger(targets, { kind: "spell", c: best, r: 0, targets });
      return { step, targets, order: targets, bonus };
    }
    if (hid === "lumi") {
      // Chain Lightning across the most common colour, ordered as a nearest-neighbour path
      const color = b.mostCommonColor();
      let pool = b.colorCells(color).map(unkey);
      const order: Pos[] = [];
      let cur = pool[Math.floor(b.rng() * pool.length)];
      while (cur && order.length < pw.chain) {
        order.push(cur);
        pool = pool.filter((p) => !(p.c === cur.c && p.r === cur.r));
        pool.sort((p, q) => hexDist(cur.c, cur.r, p.c, p.r) - hexDist(cur.c, cur.r, q.c, q.r));
        cur = pool[0];
      }
      const step = b.trigger(order, { kind: "spell", c: order[0]?.c ?? 0, r: order[0]?.r ?? 0, color, targets: order });
      return { step, targets: order, order, bonus };
    }
    // Rootshot Volley: blockers first, then ice, then random gems
    const all = b.all();
    const pri = (cl: (typeof all)[number]) => cl.stone * 3 + cl.chain * 3 + cl.armor * 3 + cl.cocoon * 3 + cl.swamp * 3 + cl.web * 2 + cl.ice * 2 + b.rng();
    const picks = shuffleInPlace(b.rng, all.slice()).sort((x, y) => pri(y) - pri(x));
    const chosen: Pos[] = [];
    for (const cl of picks) {
      if (chosen.length >= pw.arrows) break;
      if (chosen.some((p) => hexDist(p.c, p.r, cl.c, cl.r) < 2)) continue;
      chosen.push({ c: cl.c, r: cl.r });
    }
    const set = new Set<number>();
    for (const p of chosen) for (const k of b.radiusCells(p.c, p.r, 1)) set.add(k);
    const targets = [...set].map(unkey);
    const step = b.trigger(targets, { kind: "spell", c: chosen[0].c, r: chosen[0].r, targets: chosen });
    return { step, targets, order: chosen, bonus };
  }

  /** End-of-level "Hero Finale": leftover moves turn random gems into line blasters. */
  finaleConvert(): { c: number; r: number; gem: import("./types").Gem } | null {
    if (this.movesLeft <= 0) return null;
    const cl = this.board.randomPlainGems(1)[0];
    if (!cl) return null;
    this.movesLeft--;
    cl.gem!.special = Special.Line;
    cl.gem!.axis = Math.floor(this.board.rng() * 3);
    this.score += 250;
    return { c: cl.c, r: cl.r, gem: cl.gem! };
  }
  pendingSpecials(): Pos[] {
    return this.board.all().filter((cl) => cl.gem && cl.gem.special !== Special.None && cl.gem.special !== Special.Prism).map((cl) => ({ c: cl.c, r: cl.r }));
  }
}
export { key };
