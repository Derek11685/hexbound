import { AXES, RING, Dir, step, hexDist, areAdjacent } from "./hex";
import { Rng, pick, shuffleInPlace } from "./rng";
import { Cell, Gem, LevelDef, Special, key, unkey, Pos, GemKind } from "./types";

export interface Blast {
  kind: "line" | "bomb" | "prism" | "cross" | "thickcross" | "bigbomb" | "all" | "spell";
  c: number; r: number;
  axis?: number; radius?: number; color?: number;
  targets?: Pos[];
}
export interface StepResult {
  removed: { gem: Gem; c: number; r: number }[];
  created: { gem: Gem; c: number; r: number }[];
  transformed: { gem: Gem; c: number; r: number }[];
  blasts: Blast[];
  iceHits: { c: number; r: number; left: number }[];
  stoneHits: { c: number; r: number; left: number }[];
  chainHits: { c: number; r: number; left: number }[];
  corruptHits: { c: number; r: number }[];
  webHits: { c: number; r: number }[];
  cocoonHits: { c: number; r: number }[];
  armorHits: { c: number; r: number; left: number }[];
  swampHits: { c: number; r: number }[];
  cloudHits: { c: number; r: number }[];
  /** v0.8: flavoured gems cleared this step */
  kinds: Record<GemKind, number>;
  defused: number;
  matchCells: Pos[];
  collected: number[];   // per colour
  gemsCleared: number;
  points: number;
  specialsMade: number;
}
export interface GravityResult {
  moves: { gem: Gem; from: Pos; to: Pos }[];
  spawns: { gem: Gem; to: Pos; fromRow: number }[];
}
interface Group { cells: Set<number>; maxLen: number; maxAxis: number; axes: Set<number>; cluster: boolean; color: number; }

const POINTS_PER_GEM = 60;
const SPECIAL_BONUS = [0, 120, 200, 400];

export class Board {
  static CLUSTERS = true;
  static BOMB_RADIUS = 1;
  /** Chance that a refilled gem avoids creating a free match (keeps cascades exciting but not endless). */
  static REFILL_AVOID = 0.5;
  cols: number; rows: number; nColors: number;
  cells: Cell[][] = [];
  private nextId = 1;
  constructor(public def: LevelDef, public rng: Rng) {
    this.rows = def.layout.length;
    this.cols = Math.max(...def.layout.map((l) => l.length));
    this.nColors = def.colors;
    for (let c = 0; c < this.cols; c++) {
      this.cells[c] = [];
      for (let r = 0; r < this.rows; r++) {
        const ch = def.layout[r][c] ?? ".";
        this.cells[c][r] = {
          c, r, exists: ch !== ".", gem: null,
          ice: ch === "i" ? 1 : ch === "I" ? 2 : 0,
          stone: ch === "s" ? 1 : ch === "S" ? 2 : 0,
          chain: ch === "c" ? 1 : 0,
          corrupt: ch === "x" ? 1 : 0,
          portal: 0,
          web: ch === "w" ? 1 : 0,
          cocoon: ch === "k" ? 1 : 0,
          armor: ch === "a" ? 1 : ch === "A" ? 2 : 0,
          swamp: ch === "m" ? 1 : 0,
          rotor: 0,
          cloud: ch === "q" ? 1 : 0,
        };
      }
    }
    let rotorId = 0;
    def.layout.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "r" && this.cells[c]?.[r]) this.cells[c][r].rotor = ++rotorId; }));
    (def.portals ?? []).forEach((pair, i) => pair.forEach(([c, r]) => { if (this.cells[c]?.[r]) this.cells[c][r].portal = i + 1; }));
    this.fillInitial();
    this.seedKinds();
    def.layout.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "t") { const g = this.cells[c][r].gem; if (g) g.timer = def.runeBombs?.timer ?? 9; } }));
  }
  private spawnCount = 0;
  /** v0.8: flavoured gems (golden / lantern / mimic) */
  kindCount(kind: GemKind) { return this.all().filter((cl) => cl.gem?.kind === kind).length; }
  private seedKinds() {
    const gk = this.def.gemKind; if (!gk || !gk.start) return;
    const pool = shuffleInPlace(this.rng, this.all().filter((cl) => this.movable(cl) && cl.gem!.special === Special.None && !cl.gem!.timer && cl.cloud === 0));
    for (const cl of pool.slice(0, gk.start)) cl.gem!.kind = gk.kind;
  }
  /** A freshly spawned gem may come in the level's flavour. */
  flavour(g: Gem) {
    const gk = this.def.gemKind; if (!gk || g.special !== Special.None) return g;
    if (this.rng() < gk.chance && this.kindCount(gk.kind) < gk.max) g.kind = gk.kind;
    return g;
  }
  cloudLeft() { return this.all().reduce((s, c) => s + c.cloud, 0); }

  // ---------- basics ----------
  get(c: number, r: number): Cell | undefined {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return undefined;
    const cell = this.cells[c][r];
    return cell.exists ? cell : undefined;
  }
  inBounds(c: number, r: number) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
  all(): Cell[] { const out: Cell[] = []; for (const col of this.cells) for (const cell of col) if (cell.exists) out.push(cell); return out; }
  newGem(color?: number, special: Special = Special.None, axis = 0): Gem {
    return { id: this.nextId++, color: color ?? Math.floor(this.rng() * this.nColors), special, axis };
  }
  movable(cell: Cell | undefined): cell is Cell & { gem: Gem } {
    return !!cell && !!cell.gem && cell.stone === 0 && cell.chain === 0 && cell.corrupt === 0 && cell.web === 0 && cell.swamp === 0 && cell.cocoon === 0 && cell.armor === 0;
  }
  /** Solid blockers that hold no gem. */
  solid(cell: Cell) { return cell.stone > 0 || cell.cocoon > 0 || cell.armor > 0; }
  /** Cells gravity can't pass through or move. */
  fixed(cell: Cell) { return cell.stone > 0 || cell.chain > 0 || cell.corrupt > 0 || cell.web > 0 || cell.swamp > 0 || cell.cocoon > 0 || cell.armor > 0; }
  matchable(cell: Cell | undefined, color: number): boolean {
    return !!cell && !!cell.gem && !this.solid(cell) && cell.swamp === 0 && cell.gem.special !== Special.Prism && cell.gem.color === color;
  }
  canSwap(a: Pos, b: Pos): boolean {
    return areAdjacent(a.c, a.r, b.c, b.r) && this.movable(this.get(a.c, a.r)) && this.movable(this.get(b.c, b.r));
  }
  count(fn: (c: Cell) => boolean) { return this.all().filter(fn).length; }
  iceLeft() { return this.all().reduce((s, c) => s + c.ice, 0); }
  stoneLeft() { return this.all().reduce((s, c) => s + c.stone, 0); }
  chainLeft() { return this.all().reduce((s, c) => s + c.chain, 0); }
  corruptLeft() { return this.all().reduce((s, c) => s + c.corrupt, 0); }
  webLeft() { return this.all().reduce((s, c) => s + c.web, 0); }
  cocoonLeft() { return this.all().reduce((s, c) => s + c.cocoon, 0); }
  armorLeft() { return this.all().reduce((s, c) => s + c.armor, 0); }
  swampLeft() { return this.all().reduce((s, c) => s + c.swamp, 0); }

  private fillInitial() {
    for (const cell of this.all()) if (!this.solid(cell) && cell.corrupt === 0) cell.gem = this.newGem();
    this.removeStartingMatches();
    if (!this.findMove()) this.shuffle();
  }
  private removeStartingMatches() {
    for (let guard = 0; guard < 200; guard++) {
      const groups = this.findGroups();
      if (!groups.length) return;
      for (const g of groups) {
        const cells = [...g.cells];
        const cell = unkey(pick(this.rng, cells));
        const gem = this.cells[cell.c][cell.r].gem!;
        gem.color = (gem.color + 1 + Math.floor(this.rng() * (this.nColors - 1))) % this.nColors;
      }
    }
  }

  // ---------- matching ----------
  findGroups(): Group[] {
    const runs: { cells: number[]; axis: number; color: number; cluster: boolean }[] = [];
    for (const cell of this.all()) {
      if (!cell.gem || this.solid(cell) || cell.swamp || cell.gem.special === Special.Prism) continue;
      const color = cell.gem.color;
      for (let a = 0; a < 3; a++) {
        const d = AXES[a];
        const [pc, pr] = step(cell.c, cell.r, d, -1);
        if (this.matchable(this.get(pc, pr), color)) continue; // not the start of a run
        const run = [key(cell.c, cell.r)];
        let [nc, nr] = step(cell.c, cell.r, d);
        while (this.matchable(this.get(nc, nr), color)) { run.push(key(nc, nr)); [nc, nr] = step(nc, nr, d); }
        if (run.length >= 3) runs.push({ cells: run, axis: a, color, cluster: false });
      }
      if (!Board.CLUSTERS) continue;
      // hex "cluster": a rhombus of 4 same-coloured gems (two touching triangles) -> bomb
      for (let i = 0; i < 6; i++) {
        const d1 = RING[i], d2 = RING[(i + 1) % 6];
        const p1 = step(cell.c, cell.r, d1), p2 = step(cell.c, cell.r, d2);
        const p3 = step(p1[0], p1[1], d2);
        if (this.matchable(this.get(...p1), color) && this.matchable(this.get(...p2), color) && this.matchable(this.get(...p3), color)) {
          runs.push({ cells: [key(cell.c, cell.r), key(...p1), key(...p2), key(...p3)], axis: -1, color, cluster: true });
        }
      }
    }
    // merge runs that share cells
    const groups: Group[] = [];
    const owner = new Map<number, Group>();
    for (const run of runs) {
      const touching = new Set<Group>();
      for (const k of run.cells) { const g = owner.get(k); if (g) touching.add(g); }
      let g: Group;
      if (touching.size === 0) {
        g = { cells: new Set(), maxLen: 0, maxAxis: 0, axes: new Set(), cluster: false, color: run.color };
        groups.push(g);
      } else {
        const list = [...touching];
        g = list[0];
        for (const other of list.slice(1)) {
          other.cells.forEach((k) => g.cells.add(k));
          other.axes.forEach((a) => g.axes.add(a));
          if (other.maxLen > g.maxLen) { g.maxLen = other.maxLen; g.maxAxis = other.maxAxis; }
          g.cluster ||= other.cluster;
          groups.splice(groups.indexOf(other), 1);
        }
      }
      for (const k of run.cells) { g.cells.add(k); owner.set(k, g); }
      g.cells.forEach((k) => owner.set(k, g));
      if (run.cluster) g.cluster = true;
      else {
        g.axes.add(run.axis);
        if (run.cells.length > g.maxLen) { g.maxLen = run.cells.length; g.maxAxis = run.axis; }
      }
    }
    return groups;
  }

  /** Swap two gems. Returns null (and swaps back) if the swap makes nothing happen. */
  trySwap(a: Pos, b: Pos): { special: StepResult | null } | null {
    if (!this.canSwap(a, b)) return null;
    const ca = this.cells[a.c][a.r], cb = this.cells[b.c][b.r];
    const ga = ca.gem!, gb = cb.gem!;
    ca.gem = gb; cb.gem = ga;
    // special interactions that fire even without a match
    if (ga.special === Special.Prism || gb.special === Special.Prism || (ga.special !== Special.None && gb.special !== Special.None)) {
      return { special: this.specialSwap(cb, ca) };
    }
    const groups = this.findGroups();
    const hit = groups.some((g) => g.cells.has(key(a.c, a.r)) || g.cells.has(key(b.c, b.r)));
    if (!hit) { ca.gem = ga; cb.gem = gb; return null; }
    return { special: null };
  }

  private emptyStep(): StepResult {
    return { removed: [], created: [], transformed: [], blasts: [], iceHits: [], stoneHits: [], chainHits: [], corruptHits: [], webHits: [], cocoonHits: [], armorHits: [], swampHits: [], cloudHits: [], kinds: { golden: 0, lantern: 0, mimic: 0 }, defused: 0, matchCells: [], collected: new Array(6).fill(0), gemsCleared: 0, points: 0, specialsMade: 0 };
  }

  /** Find matches and clear them. preferred = cells the player just swapped (specials spawn there). */
  step(cascade: number, preferred: Pos[] = []): StepResult | null {
    const groups = this.findGroups();
    if (!groups.length) return null;
    const res = this.emptyStep();
    const toClear: number[] = [];
    const create = new Map<number, Gem>();
    const matchSet = new Set<number>();
    for (const g of groups) {
      g.cells.forEach((k) => { toClear.push(k); matchSet.add(k); });
      let special = Special.None, axis = 0;
      if (g.maxLen >= 5) special = Special.Prism;
      else if (g.axes.size >= 2 || g.cluster) special = Special.Bomb;
      else if (g.maxLen === 4) { special = Special.Line; axis = g.maxAxis; }
      if (special !== Special.None) {
        const cellsArr = [...g.cells];
        let at = cellsArr.find((k) => preferred.some((p) => key(p.c, p.r) === k));
        if (at === undefined) {
          // pick the cell shared by most runs, else the middle one
          at = cellsArr[Math.floor(cellsArr.length / 2)];
        }
        // only place on a cell that can hold a free gem
        const pc = unkey(at);
        const cell = this.cells[pc.c][pc.r];
        if (cell.chain === 0 && !create.has(at)) {
          create.set(at, this.newGem(g.color, special, axis));
          res.points += SPECIAL_BONUS[special];
          res.specialsMade++;
        }
      }
    }
    res.matchCells = [...matchSet].map(unkey);
    this.clear(toClear, res, cascade, matchSet);
    for (const [k, gem] of create) {
      const p = unkey(k);
      const cell = this.cells[p.c][p.r];
      if (cell.stone === 0 && !cell.gem) { cell.gem = gem; res.created.push({ gem, ...p }); }
    }
    return res;
  }

  /** Clear a set of cells, chaining special gems. */
  private clear(initial: number[], res: StepResult, cascade: number, matchSet: Set<number> = new Set(), triggered: Set<number> = new Set()) {
    const queue = [...initial];
    const seen = new Set<number>();
    while (queue.length) {
      const k = queue.shift()!;
      if (seen.has(k)) continue;
      seen.add(k);
      const { c, r } = unkey(k);
      const cell = this.get(c, r);
      if (!cell) continue;
      if (cell.stone > 0) { cell.stone--; res.stoneHits.push({ c, r, left: cell.stone }); res.points += 40; continue; }
      if (cell.armor > 0) { cell.armor = 0; res.armorHits.push({ c, r, left: 0 }); res.points += 120; continue; } // blasts break plates outright
      if (cell.cocoon > 0) { this.popCocoon(cell, res); continue; }
      if (cell.corrupt > 0) { cell.corrupt = 0; res.corruptHits.push({ c, r }); res.points += 60; continue; }
      if (cell.swamp > 0) { cell.swamp = 0; res.swampHits.push({ c, r }); res.points += 60; continue; }
      if (cell.web > 0) { cell.web = 0; res.webHits.push({ c, r }); res.points += 50; continue; }
      if (cell.chain > 0) { cell.chain--; res.chainHits.push({ c, r, left: cell.chain }); res.points += 40; continue; }
      const gem = cell.gem;
      if (!gem) continue;
      if (cell.ice > 0) { cell.ice--; res.iceHits.push({ c, r, left: cell.ice }); res.points += 50; }
      if (gem.special !== Special.None && !triggered.has(gem.id)) {
        triggered.add(gem.id);
        const targets = this.effectTargets(gem, c, r, res);
        for (const t of targets) queue.push(t);
      }
      cell.gem = null;
      if (cell.cloud > 0) { cell.cloud = 0; res.cloudHits.push({ c, r }); res.points += 60; }
      if (gem.kind) { res.kinds[gem.kind]++; res.points += gem.kind === "golden" ? 150 : 100; }
      if (gem.timer) { res.defused++; res.points += 300; }
      res.removed.push({ gem, c, r });
      if (gem.special !== Special.Prism) res.collected[gem.color]++;
      res.gemsCleared++;
      res.points += POINTS_PER_GEM * cascade;
    }
    // matches also crack stones / chains next to them
    const hitNeighbours = new Set<number>();
    matchSet.forEach((k) => {
      const { c, r } = unkey(k);
      for (const d of RING) {
        const [nc, nr] = step(c, r, d);
        const nk = key(nc, nr);
        const n = this.get(nc, nr);
        if (!n || seen.has(nk) || hitNeighbours.has(nk)) continue;
        if (n.stone > 0) { hitNeighbours.add(nk); n.stone--; res.stoneHits.push({ c: nc, r: nr, left: n.stone }); res.points += 40; }
        else if (n.corrupt > 0) { hitNeighbours.add(nk); n.corrupt = 0; res.corruptHits.push({ c: nc, r: nr }); res.points += 60; }
        else if (n.armor > 0) { hitNeighbours.add(nk); n.armor--; res.armorHits.push({ c: nc, r: nr, left: n.armor }); res.points += 60; }
        else if (n.cocoon > 0) { hitNeighbours.add(nk); this.popCocoon(n, res); }
        else if (n.swamp > 0) { hitNeighbours.add(nk); n.swamp = 0; res.swampHits.push({ c: nc, r: nr }); res.points += 60; }
        else if (n.web > 0) { hitNeighbours.add(nk); n.web = 0; res.webHits.push({ c: nc, r: nr }); res.points += 50; }
        else if (n.cloud > 0) { hitNeighbours.add(nk); n.cloud = 0; res.cloudHits.push({ c: nc, r: nr }); res.points += 50; }
      }
    });
  }

  /** A cocoon bursts open and drops a bonus Line Blaster or Bomb in its place. */
  private popCocoon(cell: Cell, res: StepResult) {
    cell.cocoon = 0;
    res.cocoonHits.push({ c: cell.c, r: cell.r });
    res.points += 150;
    if (!cell.gem) {
      const sp = this.rng() < 0.6 ? Special.Line : Special.Bomb;
      const gem = this.newGem(undefined, sp, Math.floor(this.rng() * 3));
      cell.gem = gem;
      res.created.push({ gem, c: cell.c, r: cell.r });
      res.specialsMade++;
    }
  }

  lineCells(c: number, r: number, a: number): number[] {
    const out = [key(c, r)];
    for (const sign of [1, -1]) {
      const d: Dir = [AXES[a][0] * sign, AXES[a][1] * sign];
      let [nc, nr] = step(c, r, d);
      while (this.inBounds(nc, nr) || this.nearBounds(nc, nr)) {
        if (this.inBounds(nc, nr)) out.push(key(nc, nr));
        [nc, nr] = step(nc, nr, d);
      }
    }
    return out;
  }
  private nearBounds(c: number, r: number) { return c >= -1 && c <= this.cols && r >= -2 && r <= this.rows + 1; }
  radiusCells(c: number, r: number, rad: number): number[] {
    const out: number[] = [];
    for (const cell of this.all()) if (hexDist(c, r, cell.c, cell.r) <= rad) out.push(key(cell.c, cell.r));
    return out;
  }
  colorCells(color: number): number[] {
    return this.all().filter((cl) => cl.gem && cl.gem.special !== Special.Prism && cl.gem.color === color && cl.stone === 0).map((cl) => key(cl.c, cl.r));
  }
  mostCommonColor(): number {
    const n = new Array(this.nColors).fill(0);
    for (const cl of this.all()) if (cl.gem && cl.gem.special !== Special.Prism && !cl.stone) n[cl.gem.color]++;
    return n.indexOf(Math.max(...n));
  }

  private effectTargets(gem: Gem, c: number, r: number, res: StepResult): number[] {
    if (gem.special === Special.Line) {
      res.blasts.push({ kind: "line", c, r, axis: gem.axis });
      return this.lineCells(c, r, gem.axis);
    }
    if (gem.special === Special.Bomb) {
      res.blasts.push({ kind: "bomb", c, r, radius: Board.BOMB_RADIUS });
      return this.radiusCells(c, r, Board.BOMB_RADIUS);
    }
    const color = this.mostCommonColor();
    const t = this.colorCells(color);
    res.blasts.push({ kind: "prism", c, r, color, targets: t.map(unkey) });
    return t;
  }

  /** Prism swaps and special+special combos. a = where the first gem ended up, b = the other. */
  private specialSwap(target: Cell, other: Cell): StepResult {
    const res = this.emptyStep();
    const g1 = target.gem!, g2 = other.gem!;
    const triggered = new Set<number>([g1.id, g2.id]);
    const { c, r } = target;
    const s1 = g1.special, s2 = g2.special;
    let cells: number[] = [];
    const isP = (s: Special) => s === Special.Prism;
    if (isP(s1) && isP(s2)) {
      res.blasts.push({ kind: "all", c, r });
      cells = this.all().map((cl) => key(cl.c, cl.r));
      res.points += 5000;
    } else if (isP(s1) || isP(s2)) {
      const prismCell = isP(s1) ? target : other;
      const otherGem = isP(s1) ? g2 : g1;
      const color = otherGem.color;
      const t = this.colorCells(color);
      if (otherGem.special === Special.Line || otherGem.special === Special.Bomb) {
        // every gem of that colour becomes the same special, then they all fire
        for (const k of t) {
          const p = unkey(k);
          const gem = this.cells[p.c][p.r].gem!;
          if (gem.id === otherGem.id) continue;
          gem.special = otherGem.special;
          gem.axis = Math.floor(this.rng() * 3);
          res.transformed.push({ gem, ...p });
        }
        triggered.delete(otherGem.id);
        res.points += 1500;
      }
      res.blasts.push({ kind: "prism", c: prismCell.c, r: prismCell.r, color, targets: t.map(unkey) });
      cells = [key(prismCell.c, prismCell.r), ...t];
    } else {
      const has = (s: Special) => s1 === s || s2 === s;
      if (has(Special.Line) && !has(Special.Bomb)) {
        res.blasts.push({ kind: "cross", c, r });
        cells = [0, 1, 2].flatMap((a) => this.lineCells(c, r, a));
      } else if (has(Special.Line) && has(Special.Bomb)) {
        res.blasts.push({ kind: "thickcross", c, r });
        const set = new Set<number>();
        for (const n of [key(c, r), ...this.radiusCells(c, r, 1)]) {
          const p = unkey(n);
          for (let a = 0; a < 3; a++) this.lineCells(p.c, p.r, a).forEach((k) => set.add(k));
        }
        cells = [...set];
      } else {
        res.blasts.push({ kind: "bigbomb", c, r, radius: 2 });
        cells = this.radiusCells(c, r, 2);
      }
      res.points += 800;
      cells.push(key(other.c, other.r));
    }
    this.clear(cells, res, 1, new Set(), triggered);
    return res;
  }

  /** Clear arbitrary cells (spells, finale). Specials in them fire. */
  trigger(cells: Pos[], blast?: Blast): StepResult {
    const res = this.emptyStep();
    if (blast) res.blasts.push(blast);
    this.clear(cells.map((p) => key(p.c, p.r)), res, 1);
    return res;
  }

  // ---------- gravity ----------
  gravity(): GravityResult {
    const out: GravityResult = { moves: [], spawns: [] };
    for (let c = 0; c < this.cols; c++) {
      // walk bottom -> top, splitting the column into segments at fixed blockers
      let segment: Cell[] = [];
      let segIndex = 0;
      const flush = (topOpen: boolean) => {
        if (!segment.length) return;
        const gems = segment.map((cl) => cl.gem).filter((g): g is Gem => !!g);
        const before = new Map<number, Pos>();
        segment.forEach((cl) => { if (cl.gem) before.set(cl.gem.id, { c: cl.c, r: cl.r }); });
        segment.forEach((cl) => (cl.gem = null));
        gems.forEach((g, i) => {
          const cl = segment[i];
          cl.gem = g;
          const from = before.get(g.id)!;
          if (from.r !== cl.r) out.moves.push({ gem: g, from, to: { c: cl.c, r: cl.r } });
        });
        const topRow = segment[segment.length - 1].r;
        let n = 0;
        for (let i = gems.length; i < segment.length; i++) {
          const cl = segment[i];
          const g = this.flavour(this.newGem(this.refillColor(cl)));
          cl.gem = g;
          n++;
          const rb = this.def.runeBombs;
          if (rb && ++this.spawnCount % rb.every === 0 && this.count((x) => !!x.gem?.timer) < (rb.max ?? 3)) g.timer = rb.timer;
          out.spawns.push({ gem: g, to: { c: cl.c, r: cl.r }, fromRow: (topOpen ? Math.min(-1, topRow - 1) : topRow - 1) - (n - 1) });
        }
        segment = [];
        segIndex++;
      };
      for (let r = this.rows - 1; r >= 0; r--) {
        const cell = this.cells[c][r];
        if (!cell.exists) continue;
        if (this.fixed(cell)) { flush(false); continue; }
        segment.push(cell);
      }
      flush(true);
    }
    return out;
  }

  private wouldMatch(cell: Cell, color: number): boolean {
    for (const d of AXES) {
      let n = 1;
      for (const sign of [1, -1]) {
        let [nc, nr] = step(cell.c, cell.r, d, sign);
        while (this.matchable(this.get(nc, nr), color)) { n++; [nc, nr] = step(nc, nr, d, sign); }
      }
      if (n >= 3) return true;
    }
    return false;
  }
  private refillColor(cell: Cell): number {
    const base = Math.floor(this.rng() * this.nColors);
    if (this.rng() >= Board.REFILL_AVOID) return base;
    for (let i = 0; i < this.nColors; i++) { const col = (base + i) % this.nColors; if (!this.wouldMatch(cell, col)) return col; }
    return base;
  }

  // ---------- chapter 2 hazards ----------
  /** Shadow corruption creeps into one neighbouring gem. */
  spreadCorruption(): { c: number; r: number; gem: Gem } | null {
    const src = this.all().filter((cl) => cl.corrupt > 0);
    const cands: Cell[] = [];
    for (const s of src) for (const d of RING) { const n = this.get(...step(s.c, s.r, d)); if (n && this.movable(n) && n.gem!.special === Special.None && !n.gem!.timer && n.portal === 0) cands.push(n); }
    if (!cands.length) return null;
    const t = pick(this.rng, cands);
    const gem = t.gem!; t.gem = null; t.corrupt = 1;
    return { c: t.c, r: t.r, gem };
  }
  // ---------- chapter 3-5 hazards ----------
  /** Swamp water seeps over one neighbouring gem. */
  spreadSwamp(): { c: number; r: number } | null {
    const cands: Cell[] = [];
    for (const s of this.all()) if (s.swamp > 0) for (const d of RING) { const n = this.get(...step(s.c, s.r, d)); if (n && this.movable(n) && n.gem!.special === Special.None && !n.gem!.timer && n.portal === 0 && n.rotor === 0) cands.push(n); }
    if (!cands.length) return null;
    const t = pick(this.rng, cands);
    t.swamp = 1;
    return { c: t.c, r: t.r };
  }
  /** Ring cells of a rotor hub, in turning order. */
  rotorRing(hub: Cell): Cell[] {
    return RING.map((d) => this.get(...step(hub.c, hub.r, d))).filter((x): x is Cell => !!x);
  }
  /** Every rotor turns its ring of gems one step (blocked cells stay put and are skipped). */
  rotateRotors(): { hub: Pos; moves: { gem: Gem; from: Pos; to: Pos }[] }[] {
    const out: { hub: Pos; moves: { gem: Gem; from: Pos; to: Pos }[] }[] = [];
    for (const hub of this.all()) {
      if (!hub.rotor) continue;
      const ring = this.rotorRing(hub).filter((cl) => this.movable(cl));
      if (ring.length < 2) continue;
      const gems = ring.map((cl) => cl.gem!);
      const moves: { gem: Gem; from: Pos; to: Pos }[] = [];
      ring.forEach((cl, i) => { const g = gems[(i - 1 + ring.length) % ring.length]; cl.gem = g; const from = ring[(i - 1 + ring.length) % ring.length]; moves.push({ gem: g, from: { c: from.c, r: from.r }, to: { c: cl.c, r: cl.r } }); });
      out.push({ hub: { c: hub.c, r: hub.r }, moves });
    }
    return out;
  }
  /** Boss: re-pair the portals so every gate leads somewhere new. Returns the new pair id per portal cell. */
  shufflePortals(): { c: number; r: number; id: number }[] {
    const cells = this.all().filter((cl) => cl.portal > 0);
    if (cells.length < 4) return [];
    const before = new Map(cells.map((cl) => [key(cl.c, cl.r), cl.portal]));
    for (let t = 0; t < 12; t++) {
      const order = shuffleInPlace(this.rng, cells.slice());
      order.forEach((cl, i) => (cl.portal = (i >> 1) + 1));
      // make sure at least one pair actually changed partner
      const pairs = new Map<number, number[]>();
      for (const cl of cells) pairs.set(cl.portal, [...(pairs.get(cl.portal) ?? []), before.get(key(cl.c, cl.r))!]);
      if ([...pairs.values()].some((p) => p[0] !== p[1])) break;
    }
    return cells.map((cl) => ({ c: cl.c, r: cl.r, id: cl.portal }));
  }
  /** Boss attacks that smother plain gems. */
  private attackTargets(n: number): Cell[] {
    return shuffleInPlace(this.rng, this.all().filter((cl) => this.movable(cl) && cl.gem!.special === Special.None && !cl.gem!.timer && !cl.portal && !cl.rotor)).slice(0, n);
  }
  webGems(n: number): { c: number; r: number; gem: Gem }[] { return this.attackTargets(n).map((cl) => { cl.web = 1; return { c: cl.c, r: cl.r, gem: cl.gem! }; }); }
  swampGems(n: number): { c: number; r: number; gem: Gem }[] { return this.attackTargets(n).map((cl) => { cl.swamp = 1; return { c: cl.c, r: cl.r, gem: cl.gem! }; }); }
  armorGems(n: number): { c: number; r: number; gem: Gem }[] { return this.attackTargets(n).filter((cl) => cl.ice === 0).map((cl) => { const gem = cl.gem!; cl.gem = null; cl.armor = 2; return { c: cl.c, r: cl.r, gem }; }); }
  bombGems(n: number, timer: number): { c: number; r: number; gem: Gem }[] { return this.attackTargets(n).map((cl) => { cl.gem!.timer = timer; return { c: cl.c, r: cl.r, gem: cl.gem! }; }); }

  sandGems(n: number): { c: number; r: number; gem: Gem }[] { return this.attackTargets(n).filter((cl) => cl.ice === 0 && cl.cloud === 0).map((cl) => { const gem = cl.gem!; cl.gem = null; cl.corrupt = 1; return { c: cl.c, r: cl.r, gem }; }); }
  cloudGems(n: number): { c: number; r: number; gem: Gem }[] { return this.attackTargets(n * 2).filter((cl) => cl.cloud === 0).slice(0, n).map((cl) => { cl.cloud = 1; return { c: cl.c, r: cl.r, gem: cl.gem! }; }); }
  /** v0.8 Mimic gems shift to a new colour after every move (never into a ready-made match). */
  shiftMimics(): { c: number; r: number; gem: Gem; from: number }[] {
    const out: { c: number; r: number; gem: Gem; from: number }[] = [];
    for (const cl of this.all()) {
      const g = cl.gem; if (!g || g.kind !== "mimic" || g.special !== Special.None || this.solid(cl)) continue;
      const opts = shuffleInPlace(this.rng, Array.from({ length: this.nColors }, (_, i) => i).filter((i) => i !== g.color));
      const col = opts.find((i) => !this.wouldMatch(cl, i)); if (col === undefined) continue;
      out.push({ c: cl.c, r: cl.r, gem: g, from: g.color }); g.color = col;
    }
    return out;
  }
  /** v0.8 Tidal currents: gems in the level's current rows drift one cell along the row (wrapping inside each open stretch). */
  flowCurrents(): { gem: Gem; from: Pos; to: Pos; wrap: boolean }[] {
    const out: { gem: Gem; from: Pos; to: Pos; wrap: boolean }[] = [];
    for (const row of this.def.currents ?? []) {
      const dir = row < 0 ? -1 : 1, r = Math.abs(row) - 1;
      if (r < 0 || r >= this.rows) continue;
      let seg: Cell[] = [];
      const flush = () => {
        if (seg.length >= 3) {
          const order = dir > 0 ? seg : seg.slice().reverse();
          const gems = order.map((cl) => cl.gem!);
          order.forEach((cl, i) => { const src = order[(i - 1 + order.length) % order.length]; cl.gem = gems[(i - 1 + order.length) % order.length]; out.push({ gem: cl.gem!, from: { c: src.c, r: src.r }, to: { c: cl.c, r: cl.r }, wrap: i === 0 }); });
        }
        seg = [];
      };
      for (let c = 0; c < this.cols; c++) {
        const cl = this.get(c, r);
        if (cl && this.movable(cl) && !cl.portal && !cl.rotor) seg.push(cl); else flush();
      }
      flush();
    }
    return out;
  }
  /** Gems standing on paired portals trade places. */
  portalSwap(): { a: Pos; b: Pos; ga: Gem; gb: Gem }[] {
    const out: { a: Pos; b: Pos; ga: Gem; gb: Gem }[] = [];
    const pairs = new Map<number, Cell[]>();
    for (const cl of this.all()) if (cl.portal) pairs.set(cl.portal, [...(pairs.get(cl.portal) ?? []), cl]);
    for (const [, [x, y]] of pairs) {
      if (!x || !y || !this.movable(x) || !this.movable(y)) continue;
      const ga = x.gem!, gb = y.gem!; x.gem = gb; y.gem = ga;
      out.push({ a: { c: x.c, r: x.r }, b: { c: y.c, r: y.r }, ga, gb });
    }
    return out;
  }
  /** Count down rune bombs. Returns bombs that just went off (their timer is cleared). */
  tickBombs(): { c: number; r: number; gem: Gem }[] {
    const boom: { c: number; r: number; gem: Gem }[] = [];
    for (const cl of this.all()) { const g = cl.gem; if (g?.timer) { g.timer--; if (g.timer <= 0) { g.timer = 0; boom.push({ c: cl.c, r: cl.r, gem: g }); } } }
    return boom;
  }
  /** Free swap (booster): swaps any two adjacent movable gems. */
  forceSwap(a: Pos, b: Pos): boolean {
    if (!this.canSwap(a, b)) return false;
    const ca = this.cells[a.c][a.r], cb = this.cells[b.c][b.r];
    [ca.gem, cb.gem] = [cb.gem, ca.gem];
    return true;
  }
  /** Turn random plain gems into specials (pre-level boosters). */
  seedSpecials(kind: Special, n: number): { c: number; r: number; gem: Gem }[] {
    return this.randomPlainGems(n).map((cl) => { cl.gem!.special = kind; cl.gem!.axis = Math.floor(this.rng() * 3); return { c: cl.c, r: cl.r, gem: cl.gem! }; });
  }

  // ---------- moves / shuffle ----------
  findMove(): [Pos, Pos] | null {
    for (const cell of this.all()) {
      if (!this.movable(cell)) continue;
      for (const d of RING.slice(0, 3)) {
        const [nc, nr] = step(cell.c, cell.r, d);
        const n = this.get(nc, nr);
        if (!this.movable(n)) continue;
        const ga = cell.gem!, gb = n.gem!;
        if (ga.special === Special.Prism || gb.special === Special.Prism || (ga.special && gb.special)) return [{ c: cell.c, r: cell.r }, { c: nc, r: nr }];
        cell.gem = gb; n.gem = ga;
        const groups = this.findGroups();
        cell.gem = ga; n.gem = gb;
        const ka = key(cell.c, cell.r), kb = key(nc, nr);
        if (groups.some((g) => g.cells.has(ka) || g.cells.has(kb))) return [{ c: cell.c, r: cell.r }, { c: nc, r: nr }];
      }
    }
    return null;
  }
  /** Rearrange movable gems until there are no matches and at least one move. Returns moved gems. */
  shuffle(): { gem: Gem; to: Pos }[] {
    const cells = this.all().filter((cl) => this.movable(cl));
    for (let tries = 0; tries < 60; tries++) {
      const gems = shuffleInPlace(this.rng, cells.map((cl) => cl.gem!));
      cells.forEach((cl, i) => (cl.gem = gems[i]));
      if (tries > 30) for (const cl of cells) if (!cl.gem!.special && this.rng() < 0.3) cl.gem!.color = Math.floor(this.rng() * this.nColors);
      if (!this.findGroups().length && this.findMove()) break;
    }
    if (this.findGroups().length) this.removeStartingMatches();
    return cells.map((cl) => ({ gem: cl.gem!, to: { c: cl.c, r: cl.r } }));
  }

  /** Boss attack: petrify random plain gems. */
  petrify(n: number): { gem: Gem; c: number; r: number }[] {
    const cands = shuffleInPlace(this.rng, this.all().filter((cl) => this.movable(cl) && cl.gem!.special === Special.None && cl.ice === 0 && !cl.gem!.timer && !cl.portal));
    const out: { gem: Gem; c: number; r: number }[] = [];
    for (const cl of cands.slice(0, n)) { out.push({ gem: cl.gem!, c: cl.c, r: cl.r }); cl.gem = null; cl.stone = 1; }
    return out;
  }
  randomPlainGems(n: number): Cell[] {
    return shuffleInPlace(this.rng, this.all().filter((cl) => this.movable(cl) && cl.gem!.special === Special.None && !cl.gem!.timer)).slice(0, n);
  }
}
