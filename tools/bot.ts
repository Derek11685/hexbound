// Greedy bot used by the simulator and tuner. Mirrors what the Phaser scene does, minus animation.
import { Game } from "../src/engine/game";
import { makeRng } from "../src/engine/rng";
import { LevelDef, Special, key } from "../src/engine/types";
import { RING, step } from "../src/engine/hex";
import { Board } from "../src/engine/board";

/** casual = chance the bot just plays a random valid move instead of the best one (models a typical player). */
export let CASUAL = 0.5;
export function setCasual(v: number) { CASUAL = v; }
export function bestMove(g: Game) {
  const casual = g.board.rng() < CASUAL;
  const b = g.board;
  let best: any = null, bestScore = -1;
  const want = new Set<number>();
  for (const goal of g.def.goals) if (goal.type === "collect") want.add(goal.color);
  for (const cell of b.all()) {
    if (!b.movable(cell)) continue;
    for (const d of RING.slice(0, 3)) {
      const [nc, nr] = step(cell.c, cell.r, d);
      const n = b.get(nc, nr);
      if (!b.movable(n)) continue;
      const ga = cell.gem!, gb = n.gem!;
      let s = 0;
      if (ga.special === Special.Prism || gb.special === Special.Prism || (ga.special && gb.special)) s = 40;
      else {
        cell.gem = gb; n.gem = ga;
        const groups = b.findGroups().filter((gr) => gr.cells.has(key(cell.c, cell.r)) || gr.cells.has(key(nc, nr)));
        cell.gem = ga; n.gem = gb;
        if (!groups.length) continue;
        for (const gr of groups) {
          s += gr.cells.size + (gr.maxLen >= 5 ? 15 : gr.axes.size >= 2 || gr.cluster ? 8 : gr.maxLen === 4 ? 5 : 0);
          if (want.has(gr.color)) s += 3;
          for (const k of gr.cells) {
            const c = b.cells[Math.floor(k / 100)][k % 100]; s += c.ice * 2 + c.chain * 3 + c.web * 3;
            for (const d of RING) { const n = b.get(...step(c.c, c.r, d)); if (n && !gr.cells.has(key(n.c, n.r))) s += (n.stone + n.corrupt + n.armor + n.cocoon + n.swamp + n.web) * 1.5; }
          }
        }
      }
      s = casual ? b.rng() : s + b.rng() * 2;
      if (s > bestScore) { bestScore = s; best = [{ c: cell.c, r: cell.r }, { c: nc, r: nr }]; }
    }
  }
  return best;
}
function resolve(g: Game, first: any, preferred: any[], spell = false) {
  let cascade = 1;
  let s = first ?? g.board.step(cascade, preferred);
  while (s) { g.applyStep(s, cascade, spell); g.board.gravity(); cascade++; s = g.board.step(cascade); }
}
export function playFull(def: LevelDef, seed: number) {
  const g = new Game(def, makeRng(seed));
  while (g.movesLeft > 0 && !g.goalsDone()) {
    for (let h = 0; h < 3; h++) if (g.heroReady(h)) { const r = g.cast(h); g.applyStep(r.step, 1, true, r.bonus); g.board.gravity(); resolve(g, null, [], true); }
    if (g.goalsDone()) break;
    const m = bestMove(g);
    if (!m) { g.board.shuffle(); continue; }
    const out = g.board.trySwap(m[0], m[1]);
    if (!out) throw new Error("invalid bot move");
    g.movesLeft--; g.movesMade++;
    resolve(g, out.special, m);
    g.bossTick();
    const am = g.afterMove();
    if (am.portals.length || am.rotors.length) resolve(g, null, []);
    if (!g.board.findMove()) g.board.shuffle();
  }
  const win = g.goalsDone();
  if (win) {
    // Hero Finale, same as the game: leftover moves become line blasters, then everything fires
    while (g.finaleConvert()) {}
    let guard = 0;
    while (g.pendingSpecials().length && guard++ < 20) { const s = g.board.trigger(g.pendingSpecials()); g.applyStep(s, 1, true); g.board.gravity(); resolve(g, null, [], true); }
  }
  return { win, score: g.score, used: g.movesMade };
}
