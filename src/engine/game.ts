import { Board, StepResult } from "./board";
import { Rng, shuffleInPlace } from "./rng";
import { LevelDef, Pos, Special, key, unkey } from "./types";
import { hexDist } from "./hex";

export const HEROES = [
  { id: "aldric", name: "Sir Aldric", title: "Knight of the North", element: "Frost", color: 1, tint: 0x4fb4ff, spell: "Glacier Cleave", desc: "Shatters two full columns and freezes the boss's next attack." },
  { id: "lumi", name: "Lumi Foxheart", title: "Fox Mage", element: "Arcane", color: 2, tint: 0xc77dff, spell: "Chain Lightning", desc: "Lightning leaps across up to 12 gems of the most common colour." },
  { id: "borin", name: "Borin Stonebow", title: "Dwarf Archer", element: "Nature", color: 3, tint: 0x6ee06a, spell: "Rootshot Volley", desc: "Six arrows strike blockers first, each blasting a small area." },
] as const;
export const CHARGE_MAX = 24;

/** Pure game rules for one level: shared by the Phaser scene and the headless balance simulator. */
export const ENEMIES: Record<string, { name: string; art: string; roar: string; hp: number }> = {
  goblin: { name: "Goblin Shaman", art: "goblin", roar: "goblin", hp: 1 },
  shadowwolf: { name: "Shadow Wolf", art: "shadowwolf", roar: "roar_beast", hp: 1.1 },
  thornbeast: { name: "Thorn Beast", art: "thornbeast", roar: "roar_beast", hp: 1.3 },
  iceimp: { name: "Ice Imp", art: "iceimp", roar: "goblin", hp: 1.1 },
  frostwolf: { name: "Frost Wolf", art: "frostwolf", roar: "roar_beast", hp: 1.2 },
  yeti: { name: "Yeti", art: "yeti", roar: "roar_beast", hp: 1.5 },
};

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
  spread: ReturnType<Board["spreadCorruption"]>;
  bombs: ReturnType<Board["tickBombs"]>;
}

/** Pure game rules for one level: shared by the Phaser scene and the headless balance simulator. */
export class Game {
  board: Board;
  movesLeft: number;
  score = 0;
  collected = [0, 0, 0, 0, 0, 0];
  charge = [0, 0, 0];
  bossHp = 0;
  bossMax = 0;
  bossTimer = 0;
  frozenTurns = 0;
  movesMade = 0;
  enemyHp = 0; enemyMax = 0; enemyIdx = 0; kills = 0;
  weak: number;
  private corruptHit = false;
  readonly startIce: number; readonly startStone: number; readonly startChain: number;
  constructor(public def: LevelDef, rng: Rng, public heroLevels: number[] = [1, 1, 1]) {
    this.board = new Board(def, rng);
    this.movesLeft = def.moves;
    this.startIce = this.board.iceLeft();
    this.startStone = this.board.stoneLeft();
    this.startChain = this.board.chainLeft();
    if (def.boss) { this.bossHp = this.bossMax = def.boss.hp; this.bossTimer = def.boss.attackEvery; }
    this.weak = def.boss?.weak ?? def.weak ?? (def.id * 7) % def.colors;
    this.spawnEnemy();
  }
  get isBoss() { return !!this.def.boss; }
  get enemyId(): string { const l = this.def.enemies ?? ((this.def.chapter ?? 1) === 2 ? ["iceimp", "frostwolf", "yeti"] : ["goblin", "shadowwolf", "thornbeast"]); return l[this.enemyIdx % l.length]; }
  private spawnEnemy() {
    const base = 260 + (this.def.id >= 900 ? 15 : this.def.id) * 14;
    this.enemyMax = this.enemyHp = Math.round(base * (ENEMIES[this.enemyId]?.hp ?? 1) * (1 + 0.12 * this.kills));
  }

  /** Apply a resolved step; returns score, enemy damage, whether the weakness was hit and whether a minion fell. */
  applyStep(s: StepResult, cascade: number, fromSpell = false, spellBonus = 0): { points: number; damage: number; weakHit: boolean; killed: boolean } {
    this.score += s.points;
    for (let i = 0; i < 6; i++) this.collected[i] += s.collected[i];
    if (s.corruptHits.length) this.corruptHit = true;
    // heroes charge from their element (faster with hero level); fire, lightning & pearl charge everyone a little
    for (let h = 0; h < 3; h++) {
      const own = s.collected[HEROES[h].color] * heroPower(h, this.heroLevels[h]).chargeMul;
      const shared = (s.collected[0] + s.collected[4] + s.collected[5]) * 0.2;
      if (!fromSpell) this.charge[h] = Math.min(CHARGE_MAX, this.charge[h] + own + shared);
    }
    const weakGems = s.collected[this.weak] ?? 0;
    const damage = Math.round((s.gemsCleared + weakGems) * 6 * (1 + (cascade - 1) * 0.25) + s.specialsMade * 25 + spellBonus);
    let killed = false;
    if (this.isBoss) { if (this.bossHp > 0) this.bossHp = Math.max(0, this.bossHp - damage); }
    else {
      this.enemyHp -= damage;
      if (this.enemyHp <= 0) {
        killed = true; this.kills++; this.score += 400;
        for (let h = 0; h < 3; h++) if (!fromSpell) this.charge[h] = Math.min(CHARGE_MAX, this.charge[h] + 2);
        this.enemyIdx++; this.spawnEnemy();
      }
    }
    return { points: s.points, damage, weakHit: weakGems > 0, killed };
  }

  /** Board hazards that act after every player move. */
  afterMove(): AfterMove {
    const portals = this.board.portalSwap();
    const spread = !this.corruptHit && this.board.corruptLeft() > 0 ? this.board.spreadCorruption() : null;
    this.corruptHit = false;
    const bombs = this.board.tickBombs();
    if (bombs.length) this.movesLeft = Math.max(0, this.movesLeft - 5 * bombs.length);
    return { portals, spread, bombs };
  }

  goalProgress(): { label: string; icon: string; left: number; done: boolean; color?: number }[] {
    const out = [];
    for (const g of this.def.goals) {
      switch (g.type) {
        case "score": out.push({ label: "Score", icon: "score", left: Math.max(0, g.target - this.score), done: this.score >= g.target }); break;
        case "collect": { const left = Math.max(0, g.count - this.collected[g.color]); out.push({ label: "Collect", icon: "gem" + g.color, left, done: left === 0, color: g.color }); break; }
        case "ice": { const left = this.board.iceLeft(); out.push({ label: "Ice", icon: "ice", left, done: left === 0 }); break; }
        case "stone": { const left = this.board.stoneLeft(); out.push({ label: "Stone", icon: "stone", left, done: left === 0 }); break; }
        case "chain": { const left = this.board.chainLeft(); out.push({ label: "Chains", icon: "chain", left, done: left === 0 }); break; }
        case "corrupt": { const left = this.board.corruptLeft(); out.push({ label: "Corruption", icon: "corrupt", left, done: left === 0 }); break; }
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

  /** Called after each player move resolves. Returns petrified cells if the boss attacked. */
  bossTick(): { gem: import("./types").Gem; c: number; r: number }[] | null {
    if (!this.isBoss || this.bossHp <= 0) return null;
    if (this.frozenTurns > 0) { this.frozenTurns--; return null; }
    this.bossTimer--;
    if (this.bossTimer > 0) return null;
    this.bossTimer = this.def.boss!.attackEvery;
    return this.board.petrify(this.def.boss!.attackCount);
  }

  heroReady(h: number) { return this.charge[h] >= CHARGE_MAX; }

  /** Cast a hero spell. Returns the first step to resolve (gravity/cascades follow as normal). */
  cast(h: number): { step: StepResult; targets: Pos[]; order: Pos[]; bonus: number } {
    this.charge[h] = 0;
    const b = this.board;
    const pw = heroPower(h, this.heroLevels[h]);
    const bonus = pw.damage;
    if (h === 0) {
      // Glacier Cleave: the two columns with the most clearable stuff
      const scoreCol = (c: number) => { let s = 0; for (let r = 0; r < b.rows; r++) { const cl = b.get(c, r); if (cl) s += 1 + cl.ice + cl.stone * 2 + cl.chain * 2; } return s; };
      let best = 0, bestS = -1;
      const n = pw.columns;
      for (let c = 0; c <= b.cols - n; c++) { let s = 0; for (let k = 0; k < n; k++) s += scoreCol(c + k); if (s > bestS) { bestS = s; best = c; } }
      const targets: Pos[] = [];
      for (const c of Array.from({ length: n }, (_, k) => best + k)) for (let r = 0; r < b.rows; r++) if (b.get(c, r)) targets.push({ c, r });
      if (this.isBoss) this.frozenTurns = 2;
      const step = b.trigger(targets, { kind: "spell", c: best, r: 0, targets });
      return { step, targets, order: targets, bonus };
    }
    if (h === 1) {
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
    const pri = (cl: (typeof all)[number]) => cl.stone * 3 + cl.chain * 3 + cl.ice * 2 + b.rng();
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
