// v0.10.9: expand every chapter from 40 to 50 levels.
// The 40 existing levels (boss last) keep their order and content; 10 new levels are inserted at NEW_LOCALS_50.
// Each inserted level uses an earlier goal/mechanic mix from the same chapter, with its own patterned board.
// Run: npx tsx tools/expand_v109.ts (also regenerates only the inserted levels if the data already has 50 per chapter).
import fs from "node:fs";
import path from "node:path";
import { Game } from "../src/engine/game";
import { LevelDef } from "../src/engine/types";
import { makeRng, shuffleInPlace } from "../src/engine/rng";
import { RING, step } from "../src/engine/hex";
import { NEW_LOCALS_50 } from "../src/meta/levels";

const DATA_DIR = path.resolve("src/data");
const NEW_NAMES: Record<number, string[]> = {
  1: ["Fern Hollow", "Dewdrop Dell", "Bramble Gate", "Owl's Roost", "Birchshade Bend", "Firefly Fen", "Staghorn Grove", "Hollow Oak", "Raven's Perch", "Ashfall Path"],
  2: ["Snowhare Trail", "Icefall Ledge", "Frostpine Hollow", "Blue Ice Cave", "Sleet Ridge", "Windward Pass", "Crystal Hollow", "Snowbound Cairn", "Frozen Watch", "Wyrm's Ledge"],
  3: ["Dewsilk Path", "Mothwing Hollow", "Threadbare Bridge", "Spiderling Den", "Gloamwood Trail", "Webspinner's Nook", "Pale Cocoon", "Dusk Moth Glade", "Silken Hollow", "Widow's Threshold"],
  4: ["Rivet Bridge", "Steamwhistle Lane", "Geartooth Alley", "Boilerworks", "Flywheel Court", "Ironmonger Row", "Cinder Conveyor", "Piston Yard", "Brass Foundry", "Golem's Gate"],
  5: ["Misty Boardwalk", "Frog Hollow", "Bog Lantern Path", "Sludge Flats", "Cypress Knees", "Murky Shallows", "Witchmoss Bend", "Toadstool Ring", "Sunken Causeway", "Morwenna's Path"],
  6: ["Caravan Rest", "Dune Hollow", "Scarab Trail", "Oasis Spring", "Sandstone Arch", "Sunbaked Ruins", "Mirage Well", "Jackal Ridge", "Golden Dunes", "Sphinx's Path"],
  7: ["Anemone Garden", "Coral Shelf", "Sunken Steps", "Tidepool Hollow", "Kelp Hollow", "Pearl Bed", "Barnacle Reef", "Abyssal Gate", "Siren's Hollow", "Kraken's Trench"],
  8: ["Stormwatch Steps", "Cloudwalk", "Thunder Gate", "Skybridge", "Gargoyle Walk", "Static Hall", "Windshear Tower", "Stormglass Hall", "Lich's Stair", "Citadel Gate"],
};

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
type P = [number, number];

// Additional moves applied after simulating the inserted levels.
const EXTRA_MOVES: Record<number, number> = { 26: 9, 44: 6, 48: 9, 61: 9, 86: 9, 90: 9, 98: 3, 111: 3, 126: 6, 136: 3, 166: 3, 236: 12, 248: 6, 281: 6, 290: 9, 298: 6, 326: 9, 331: 3 };

const SHAPES: string[][] = [
  [".oooooo.", "oooooooo", "oooooooo", "oooooooo", "oooooooo", "oooooooo", ".oooooo."],
  ["oooooooo", "oooooooo", ".oooooo.", ".oooooo.", ".oooooo.", "oooooooo", "oooooooo"],
  ["..oooo..", ".oooooo.", "oooooooo", "oooooooo", "oooooooo", ".oooooo.", "..oooo.."],
  ["oooooooo", "oooooooo", "oooooooo", "ooo..ooo", "oooooooo", "oooooooo", "oooooooo"],
  ["oooooooo", "oooooooo", "oooooooo", "oooooooo", "oooooooo", ".oooooo.", "..oooo.."],
  ["oooooooo", "oo....oo", "oooooooo", "oooooooo", "oooooooo", "oooooooo", ".oooooo."],
  ["..oooo..", ".oooooo.", "oooooooo", "oooooooo", "oooooooo", "oooooooo", "oooooooo"],
  ["oooooooo", "o.oooo.o", "oooooooo", "oooooooo", "oooooooo", "o.oooo.o", "oooooooo"],
  ["oooooooo", "oooooooo", "oooooooo", "oooooooo", "oooooooo", "oooooooo", "oooooooo"],
];

const GOAL_TILES: Record<string, string> = {
  ice: "iI", stone: "sS", chain: "c", corrupt: "x", web: "w",
  cocoon: "k", armor: "aA", swamp: "m", cloud: "q",
};

const goalMix = (l: LevelDef) => [...new Set(l.goals.map(g => g.type))].sort().join("+");
function mix(l: LevelDef): string {
  const special = [
    l.portals?.length ? "portals" : "",
    l.runeBombs ? "bombs" : "",
    l.currents?.length ? "currents" : "",
    l.gemKind?.kind ?? "",
    l.layout.join("").includes("r") ? "rotors" : "",
  ].filter(Boolean).sort();
  return goalMix(l) + (special.length ? "[" + special.join(",") + "]" : "");
}
function mechanics(l: LevelDef): Set<string> {
  const out = new Set<string>();
  for (const g of l.goals) out.add("goal:" + g.type);
  for (const ch of l.layout.join("")) if (ch !== "o") out.add("tile:" + ch);
  for (const k of ["portals", "runeBombs", "currents", "bombPenalty"] as const) if (l[k] !== undefined) out.add(k);
  if (l.gemKind) out.add("gem:" + l.gemKind.kind);
  return out;
}
const effectiveWeak = (l: LevelDef) => l.boss?.weak ?? l.weak ?? (l.id * 7) % l.colors;
const pk = (c: number, r: number) => c * 100 + r;
const inBounds = (c: number, r: number) => c >= 0 && c < 8 && r >= 0 && r < 7;
const neighbors = (c: number, r: number): P[] => RING.map(d => step(c, r, d) as P);
const difference = (a: string[], b: string[]) => a.reduce((n, row, r) => n + [...row].filter((ch, c) => ch !== b[r]?.[c]).length, 0);

// The ordering turns each obstacle type into a designed, mostly symmetric region of the board.
function pattern(p: number, c: number, r: number): number {
  const edge = Math.min(c, 7 - c);
  switch (p) {
    case 0: return r * 4 + edge;                         // horizontal bands, top down
    case 1: return (6 - r) * 4 + edge;                   // horizontal bands, bottom up
    case 2: return edge * 7 + r;                         // outer columns inward
    case 3: return (3 - edge) * 7 + r;                   // centre outward
    case 4: return ((r + edge) % 7) * 4 + r * 0.1;       // mirrored chevrons
    case 5: return ((c + r) % 2) * 28 + r * 4 + edge;    // checkerboard
    case 6: return Math.round((Math.abs(c - 3.5) + Math.abs(r - 3)) ) * 8 + r * 0.5 + edge * 0.1;
    default: return (r % 2) * 28 + (6 - r) * 4 + (3 - edge); // alternating rows
  }
}

function currentRun(layout: string[], r: number, portals: Set<number>): number {
  let best = 0, run = 0;
  for (let c = 0; c < 8; c++) {
    if ("oiIqt".includes(layout[r][c]) && !portals.has(pk(c, r))) { run++; best = Math.max(best, run); }
    else run = 0;
  }
  return best;
}

function buildBoard(lvl: LevelDef, template: LevelDef, prev: LevelDef, next: LevelDef, idx: number, used: Set<string>, allowHoles: boolean): void {
  const rnd = makeRng(lvl.id * 7919 + 109);
  const tiles = [...template.layout.join("")].filter(ch => !"o.r".includes(ch));
  const rotorCount = [...template.layout.join("")].filter(ch => ch === "r").length;
  // Keep each obstacle type together when filling a pattern.
  const typeOrder = [...new Set([...template.goals.flatMap(g => [...(GOAL_TILES[g.type] ?? "")]), ...tiles])];
  tiles.sort((a, b) => typeOrder.indexOf(a) - typeOrder.indexOf(b));
  const minDiff = tiles.length ? Math.min(10, Math.max(4, tiles.length)) : 3;

  for (let attempt = 0; attempt < 400; attempt++) {
    const shape = allowHoles && attempt < 360 ? (idx * 3 + (lvl.chapter ?? 1) + (attempt % 8)) % 8 : 8;
    const g = SHAPES[shape].map(row => [...row]);
    const at = (c: number, r: number) => inBounds(c, r) ? g[r][c] : ".";
    const reserved = new Set<number>();
    let ok = true;

    // Rotors need a full surrounding ring to turn gems.
    const rotorOptions: P[] = [[2, 2], [5, 4], [5, 2], [2, 4], [3, 1], [4, 5], [3, 3], [4, 3], [2, 3], [5, 3], [3, 4], [4, 2], [2, 1], [5, 5]];
    const rotors: P[] = [];
    const shuffledRotors = shuffleInPlace(rnd, [...rotorOptions]);
    for (let n = 0; n < rotorCount; n++) {
      const pos = shuffledRotors.find(([c, r]) =>
        at(c, r) === "o" && !reserved.has(pk(c, r)) &&
        neighbors(c, r).every(([a, b]) => at(a, b) === "o") &&
        rotors.every(([a, b]) => Math.abs(a - c) + Math.abs(b - r) >= 4));
      if (!pos) { ok = false; break; }
      rotors.push(pos);
      g[pos[1]][pos[0]] = "r";
      reserved.add(pk(...pos));
      for (const [a, b] of neighbors(...pos)) reserved.add(pk(a, b));
    }
    if (!ok) continue;

    const portalCells = new Set<number>();
    if (template.portals?.length) {
      const pairs: [[number, number], [number, number]][] = [];
      for (let n = 0; n < template.portals.length; n++) {
        const left: P[] = [];
        for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++)
          if (g[r][c] === "o" && g[6 - r][7 - c] === "o" && !reserved.has(pk(c, r)) && !reserved.has(pk(7 - c, 6 - r))) left.push([c, r]);
        if (!left.length) { ok = false; break; }
        const [c, r] = left[Math.floor(rnd() * left.length)];
        const pair: [[number, number], [number, number]] = [[c, r], [7 - c, 6 - r]];
        for (const [a, b] of pair) { reserved.add(pk(a, b)); portalCells.add(pk(a, b)); }
        pairs.push(pair);
      }
      lvl.portals = pairs;
    }
    if (!ok) continue;

    const cells: P[] = [];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 8; c++)
      if (g[r][c] === "o" && !reserved.has(pk(c, r))) cells.push([c, r]);
    const dense = cells.length < tiles.length;
    if (dense) {
      // Ice and clouds leave gems movable, so dense boards may extend them onto portal and rotor-ring cells.
      for (const k of reserved) {
        const c = Math.floor(k / 100), r = k % 100;
        if (g[r][c] === "o") cells.push([c, r]);
      }
      if (cells.length < tiles.length) continue;
    }
    const p = (idx + (lvl.chapter ?? 1) * 2 + attempt) % 8;
    const shuffled = shuffleInPlace(rnd, cells);
    shuffled.sort((a, b) => pattern(p, ...a) - pattern(p, ...b));

    // Start at a varied offset while keeping each type contiguous within the ordered pattern.
    let order = shuffled;
    if (templatesSparse(tiles.length) && p !== 5) {
      const offset = Math.floor(rnd() * Math.max(1, shuffled.length - tiles.length + 1));
      order = offset < shuffled.length * 0.15 ? shuffled : [...shuffled.slice(offset), ...shuffled.slice(0, offset)];
    } else if (rnd() < 0.5) order = [...shuffled].reverse();

    if (dense) {
      const blocking = tiles.filter(t => !"iIq".includes(t));
      const overlays = tiles.filter(t => "iIq".includes(t));
      if (overlays.some(t => t !== "q" && t !== "i" && t !== "I")) continue;
      const open = order.filter(([c, r]) => !reserved.has(pk(c, r)));
      if (open.length < blocking.length) continue;
      blocking.forEach((tile, i) => { const [c, r] = open[i]; g[r][c] = tile; });
      let j = 0;
      for (const [c, r] of order) {
        if (j >= overlays.length) break;
        if (g[r][c] === "o") g[r][c] = overlays[j++];
      }
    } else {
      tiles.forEach((tile, i) => { const [c, r] = order[i]; g[r][c] = tile; });
    }
    const layout = g.map(row => row.join(""));

    // Every obstacle must touch a movable gem, and the playable board must remain connected.
    for (let r = 0; r < 7 && ok; r++) for (let c = 0; c < 8 && ok; c++) {
      if (!"o.".includes(layout[r][c])) {
        if (!neighbors(c, r).some(([a, b]) => inBounds(a, b) && "oiIq".includes(layout[b][a]))) ok = false;
      }
    }
    if (!ok) continue;
    const start = layout.flatMap((row, r) => [...row].map((ch, c) => [c, r] as P)).find(([c, r]) => layout[r][c] !== ".");
    if (!start) continue;
    const seen = new Set<number>([pk(...start)]);
    const queue: P[] = [start];
    while (queue.length) {
      const [c, r] = queue.pop()!;
      for (const [a, b] of neighbors(c, r)) if (inBounds(a, b) && layout[b][a] !== "." && !seen.has(pk(a, b))) {
        seen.add(pk(a, b)); queue.push([a, b]);
      }
    }
    if (seen.size !== [...layout.join("")].filter(ch => ch !== ".").length) continue;
    const free = [...layout.join("")].filter(ch => "oiIq".includes(ch)).length;
    if (free < 18) continue;

    if (template.currents?.length) {
      // Currents use signed one-based row numbers; zero would disable the current.
      const rows = shuffleInPlace(rnd, [1, 2, 3, 4, 5, 0, 6]).filter(r => currentRun(layout, r, portalCells) >= 4);
      const want = Math.max(1, template.currents.length);
      if (rows.length < want) continue;
      lvl.currents = rows.slice(0, want).map((r, i) => (idx + i) % 2 ? -(r + 1) : r + 1);
    }

    const keyLayout = layout.join("/");
    if (used.has(keyLayout)) continue;
    if (difference(layout, prev.layout) < minDiff || difference(layout, next.layout) < minDiff) continue;

    for (const goal of lvl.goals) {
      const required = GOAL_TILES[goal.type];
      if (required && ![...layout.join("")].some(ch => required.includes(ch))) ok = false;
    }
    if (!ok) continue;
    lvl.layout = layout;
    used.add(keyLayout);
    return;
  }
  throw new Error("Could not build a distinct board for level " + lvl.id);
}
function templatesSparse(n: number) { return n > 0 && n < 25; }

const known = new Set<string>();
const usedLayouts = new Set<string>();
const chapters = Array.from({ length: 8 }, (_, i) => {
  const file = path.join(DATA_DIR, "chapter" + (i + 1) + ".json");
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return { file, raw };
});

for (let ch = 1; ch <= 8; ch++) {
  const { file, raw } = chapters[ch - 1];
  const current: LevelDef[] = raw.levels;
  if (current.length !== 40 && current.length !== 50) throw new Error("chapter" + ch + ".json has " + current.length + " levels, expected 40 or 50");
  const orig = current.length === 50 ? current.filter((_, i) => !NEW_LOCALS_50.includes(i + 1)) : current;
  const out: LevelDef[] = [];
  const usedTemplates = new Set<string>();
  const usedMixes = new Map<string, number>();
  let oi = 0, ni = 0;

  for (let slot = 1; slot <= 50; slot++) {
    const id = (ch - 1) * 50 + slot;
    if (!NEW_LOCALS_50.includes(slot)) {
      const existing = clone(orig[oi++]);
      if (current.length === 40) { existing.id = id; existing.chapter = ch; }
      out.push(existing);
      for (const m of mechanics(existing)) known.add(m);
      continue;
    }

    const prev = out[out.length - 1];
    const nextOrig = orig[oi];
    const next: LevelDef = { ...nextOrig, id: id + 1 };
    const candidates = orig.slice(0, oi).map((l, i) => ({ l, i })).filter(({ l }) =>
      !l.boss && mix(l) !== mix(prev) && mix(l) !== mix(next) && [...mechanics(l)].every(m => known.has(m)));
    if (!candidates.length) throw new Error("No different earlier mechanic mix for level " + id);

    const ranked = candidates.map(c => {
      let score = -(oi - 1 - c.i) * 0.65;
      if (goalMix(c.l) !== goalMix(prev)) score += 12;
      if (goalMix(c.l) !== goalMix(next)) score += 12;
      score -= (usedMixes.get(mix(c.l)) ?? 0) * 7;
      if (usedTemplates.has(c.l.name)) score -= 8;
      if (c.l.difficulty === "hard") score -= 5;
      if (c.l.difficulty === "super") score -= 9;
      const density = [...c.l.layout.join("")].filter(ch => !"o.".includes(ch)).length;
      if (density > 40) score -= 8;
      return { ...c, score };
    }).sort((a, b) => b.score - a.score || b.i - a.i);
    let generated: LevelDef | undefined;
    for (const candidate of ranked) {
    const template = candidate.l;

    const lvl = clone(template);
    delete lvl.tutorial;
    delete lvl.difficulty;
    lvl.id = id;
    lvl.chapter = ch;
    lvl.name = NEW_NAMES[ch][ni];

    // Change collection colours without introducing a colour count the player has not seen.
    const colors = Array.from({ length: lvl.colors }, (_, i) => i);
    const usedCollect = new Set<number>();
    lvl.goals = template.goals.map(g => {
      const outGoal = clone(g);
      if (outGoal.type === "collect") {
        const forbidden = new Set<number>(usedCollect);
        for (const n of [prev, next]) for (const ng of n.goals) if (ng.type === "collect") forbidden.add(ng.color);
        let chosen = outGoal.color;
        for (let k = 1; k <= lvl.colors; k++) {
          const c = (outGoal.color + k) % lvl.colors;
          if (!forbidden.has(c)) { chosen = c; break; }
        }
        if (usedCollect.has(chosen)) chosen = colors.find(c => !usedCollect.has(c)) ?? chosen;
        outGoal.color = chosen;
        usedCollect.add(chosen);
        outGoal.count = Math.max(1, Math.round(outGoal.count * 0.95));
      } else if (outGoal.type === "score") {
        outGoal.target = Math.max(100, Math.round(outGoal.target * 0.95 / 100) * 100);
      }
      return outGoal;
    });

    const neighborMoves = next.boss ? [prev.moves] : [prev.moves, next.moves];
    const average = Math.round(neighborMoves.reduce((a, b) => a + b, 0) / neighborMoves.length);
    // Keep enough moves for the source goals, with a little room to avoid difficulty spikes.
    lvl.moves = Math.max(template.moves, Math.min(average, template.moves + 3)) + (EXTRA_MOVES[id] ?? 0);

    const prevWeak = effectiveWeak(prev), nextWeak = effectiveWeak(next);
    const choices = colors.filter(c => c !== prevWeak && c !== nextWeak);
    const preferred = template.weak !== undefined && choices.includes(template.weak) ? template.weak : choices[(ch + ni) % choices.length];
    lvl.weak = preferred;


      try {
        buildBoard(lvl, template, prev, next, ni, usedLayouts, known.has("tile:."));
      } catch (e) {
        continue;
      }
      generated = lvl;
      usedTemplates.add(template.name);
      usedMixes.set(mix(template), (usedMixes.get(mix(template)) ?? 0) + 1);
      break;
    }
    if (!generated) throw new Error("No valid generated level for " + id);
    const lvl = generated;
    ni++;

    // Star thresholds: blend of the neighbours, strictly ascending.
    const st = [0, 1, 2].map(i => Math.round(((prev.stars[i] + next.stars[i]) / 2) / 100) * 100);
    if (st[1] <= st[0]) st[1] = st[0] + 6000;
    if (st[2] <= st[1]) st[2] = st[1] + 8000;
    lvl.stars = st as [number, number, number];

    const game = new Game(lvl, makeRng(id * 97 + 13));
    if (!game.goalProgress().length || game.goalProgress().some(g => g.left <= 0) || !game.board.findMove())
      throw new Error("Invalid generated level " + id);
    out.push(lvl);
  }
  if (oi !== 40 || ni !== 10 || out.length !== 50) throw new Error("chapter " + ch + ": bad assembly");
  if (!out[49].boss) throw new Error("chapter " + ch + ": boss not last");
  raw.levels = out;
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
}
console.log("Generated 80 distinct inserted levels across 8 chapters.");
