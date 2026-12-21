import fs from "node:fs";
import path from "node:path";
import { Game } from "../src/engine/game";
import { LevelDef } from "../src/engine/types";

const DATA_DIR = path.resolve("src/data");

// Varied 8x9 hex board templates for newly crafted intermediate levels
const SHAPES: string[][] = [
  // 0: Full 8x9
  ["oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo"],
  // 1: Rounded Emerald
  [".oooooo.","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo",".oooooo."],
  // 2: Hourglass
  ["oooooooo","oooooooo",".oooooo.","..oooo..",".oooooo.","oooooooo","oooooooo","oooooooo",".oooooo."],
  // 3: Diamond
  ["..oooo..",".oooooo.","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo",".oooooo.","..oooo.."],
  // 4: Twin Isles
  ["oooooooo","oooooooo","ooo..ooo","ooo..ooo","oooooooo","oooooooo","ooo..ooo","oooooooo",".oooooo."],
  // 5: Citadel Cross
  ["..oooo..","..oooo..","oooooooo","oooooooo","oooooooo","oooooooo","oooooooo","..oooo..","..oooo.."],
  // 6: Chalice
  ["oooooooo","oooooooo",".oooooo.",".oooooo.","..oooo..",".oooooo.","oooooooo","oooooooo","..oooo.."],
  // 7: Wings
  ["ooo..ooo","oooooooo","oooooooo",".oooooo.","oooooooo","oooooooo","oooooooo","ooo..ooo",".oooooo."],
  // 8: Fortress Gate
  [".oooooo.","oooooooo","oo.oo.oo","oooooooo","oooooooo","oo.oo.oo","oooooooo","oooooooo",".oooooo."],
  // 9: Archway
  ["..oooo..",".oooooo.","oooooooo","oo....oo","oooooooo","oooooooo","oooooooo","oooooooo",".oooooo."],
  // 10: Spiral Cut
  ["oooooooo","ooooooo.","oooooooo",".ooooooo","oooooooo","ooooooo.","oooooooo",".ooooooo","oooooooo"],
  // 11: Altar
  [".oooooo.","oooooooo","oooooooo","o.oooo.o","oooooooo","o.oooo.o","oooooooo","oooooooo","..oooo.."],
];

const CHAPTER_NAMES: Record<number, string[]> = {
  1: [
    "Ember Glade", "Lantern Hollow", "Briar Crossing", "Whispering Pines", "Mossy Arch",
    "Cinder Brook", "Foxfire Ridge", "Oakheart Clearing", "Thornwall Pass", "Twilight Thicket",
    "Amber Canopy", "Rootbound Trail", "Sparkstone Dell", "Moonlit Bramble", "Ashen Clearing",
    "Wildfire Bend", "Elder Grove", "Shattered Cairn", "Dragon's Shadow",
  ],
  2: [
    "Glacier Step", "Rimefrost Arch", "Icicle Span", "Snowdrift Pass", "Shiver Peak",
    "Crystalline Ledge", "Boreal Chasm", "Frozen Tarn", "Frostbite Ridge", "Hailstone Gate",
    "Permafrost Hall", "Whiteout Trail", "Shattered Spire", "Winter's Breath", "Avalanche Shelf",
    "Glacial Maw", "Hoarfrost Vault", "Tundra Crown", "Wyrm's Approach",
  ],
  3: [
    "Gossamer Trail", "Silken Canopy", "Tangled Boughs", "Mothlight Dell", "Venom Hollow",
    "Spindle Creek", "Cobweb Arch", "Shadowed Glen", "Broodmother's Path", "Duskweave Mire",
    "Spinner's Crossing", "Eerie Thicket", "Cocoon Grove", "Widow's Watch", "Nightthread Vale",
    "Silkbound Ruins", "Fanged Hollow", "Webbed Sanctuary", "Lair Threshold",
  ],
  4: [
    "Brass Corridor", "Steamvent Hall", "Cogwheel Span", "Piston Forge", "Copper Conduit",
    "Ironworks Terrace", "Sparkgear Alley", "Furnace Bridge", "Pendulum Vault", "Sprocket Mill",
    "Boiler Chamber", "Clockhand Plaza", "Anvil Crossing", "Aether Dynamo", "Molten Crucible",
    "Gearlock Bastion", "Steelplate Causeway", "Automaton Yard", "Golem's Sanctum",
  ],
  5: [
    "Will-o'-Wisp Fen", "Sinking Causeway", "Toadstool Bank", "Mirelight Shallows", "Peatbog Crossing",
    "Hexed Bayou", "Cauldron Hollow", "Mossfen Reach", "Rotting Pier", "Witchfire Basin",
    "Murkwater Bend", "Bramble Marsh", "Cursed Reedbed", "Festering Ford", "Swampgas Drift",
    "Nightshade Slough", "Bogwitch's Steps", "Drowned Barrow", "Morwenna's Gate",
  ],
  6: [
    "Mirage Flats", "Sunbaked Arch", "Dune Crest", "Scorpion Gulch", "Gilded Oasis",
    "Sandstorm Pass", "Obelisk Row", "Jackal's Trail", "Searing Basin", "Pharaoh's Causeway",
    "Golden Ruin", "Scarab Vault", "Blazing Canyon", "Dustdevil Ridge", "Sunstone Terrace",
    "Buried Temple", "Amber Wastes", "Riddle Courtyard", "Sphinx's Threshold",
  ],
  7: [
    "Tidepool Shelf", "Kelp Forest", "Sunken Archway", "Riptide Channel", "Pearl Grotto",
    "Coral Labyrinth", "Shipwreck Shoal", "Abyssal Step", "Undertow Drift", "Lantern Trench",
    "Brine Cavern", "Naga's Crossing", "Whirlpool Rim", "Barnacle Gate", "Deepsea Spire",
    "Siren's Reef", "Tidal Sanctum", "Maelstrom Edge", "Kraken's Deep",
  ],
  8: [
    "Cloudbreak Steps", "Gale Rampart", "Thunder Arch", "Lightning Spire", "Tempest Causeway",
    "Squall Terrace", "Gargoyle Perch", "Cyclone Bridge", "Stormfront Hall", "Aether Parapet",
    "Fulmination Gate", "Cloudbank Vault", "Arcane Belfry", "Shockwave Keep", "Skyrend Bastion",
    "Nimbus Courtyard", "Vortex Crossing", "Lich's Antechamber", "Citadel Summit",
  ],
};

// Hard levels at local 10, 19, 25, 34; Super Hard at local 29, 38
const HARD_SLOTS = new Set([10, 19, 25, 34]);
const SUPER_SLOTS = new Set([29, 38]);

function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clone<T>(x: T): T { return JSON.parse(JSON.stringify(x)); }

function placeTiles(layout: string[], ch: string, count: number, rnd: () => number, minRow = 1, maxRow = 8): string[] {
  const rows = layout.map((r) => r.split(""));
  const cands: [number, number][] = [];
  for (let r = minRow; r <= Math.min(maxRow, rows.length - 1); r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] === "o") cands.push([c, r]);
    }
  }
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cands[i], cands[j]] = [cands[j], cands[i]];
  }
  for (let i = 0; i < Math.min(count, cands.length); i++) {
    const [c, r] = cands[i];
    rows[r][c] = ch;
  }
  return rows.map((r) => r.join(""));
}

function makeNewLevel(ch: number, local: number, id: number, nameIdx: number): LevelDef {
  const rnd = seededRng(ch * 10000 + local * 137 + id * 17);
  const diff: "hard" | "super" | undefined = SUPER_SLOTS.has(local) ? "super" : HARD_SLOTS.has(local) ? "hard" : undefined;
  const shapeIdx = (ch * 3 + local * 5 + nameIdx) % SHAPES.length;
  let layout = clone(SHAPES[shapeIdx]);

  const progress = local / 40; // 0.025 .. 0.975
  const colors = ch === 1 && local < 12 ? 5 : 6;
  // Engaging Royal Match move budgets (18..28, never cramped at 12!)
  let moves = Math.round(20 + (local % 5) * 1.5 + (diff === "super" ? 4 : diff === "hard" ? 2 : 0));
  if (local === 39) moves = 24; // fun breather before boss
  moves = Math.max(18, Math.min(28, moves));

  const goals: LevelDef["goals"] = [];
  const baseScale = 1 + (ch - 1) * 0.14 + progress * 0.35 + (diff === "super" ? 0.22 : diff === "hard" ? 0.12 : 0);

  const def: LevelDef = {
    id,
    chapter: ch,
    name: CHAPTER_NAMES[ch][nameIdx % CHAPTER_NAMES[ch].length],
    moves,
    colors,
    stars: [10000, 22000, 36000],
    goals,
    layout,
    weak: (ch + local) % colors,
  };
  if (diff) def.difficulty = diff;

  // Chapter-authentic mechanics and goal mixes
  const pick = (local + nameIdx) % 4;
  if (ch === 1) {
    if (pick === 0) {
      layout = placeTiles(layout, "i", 8 + Math.floor(progress * 10), rnd);
      goals.push({ type: "ice" });
      if (diff) goals.push({ type: "collect", color: local % colors, count: 16 + Math.floor(progress * 12) });
    } else if (pick === 1) {
      layout = placeTiles(layout, "s", 4 + Math.floor(progress * 6), rnd, 2, 7);
      goals.push({ type: "stone" });
      goals.push({ type: "collect", color: (local + 2) % colors, count: 15 + Math.floor(progress * 10) });
    } else if (pick === 2) {
      layout = placeTiles(layout, "c", 5 + Math.floor(progress * 6), rnd, 1, 7);
      goals.push({ type: "chain" });
      if (local > 18) { layout = placeTiles(layout, "i", 6, rnd); goals.push({ type: "ice" }); }
    } else {
      goals.push({ type: "collect", color: local % colors, count: 20 + Math.floor(progress * 14) });
      goals.push({ type: "collect", color: (local + 3) % colors, count: 18 + Math.floor(progress * 12) });
    }
  } else if (ch === 2) {
    if (pick === 0) {
      layout = placeTiles(layout, "x", 3 + Math.floor(progress * 4), rnd, 2, 7);
      layout = placeTiles(layout, "i", 6 + Math.floor(progress * 8), rnd);
      goals.push({ type: "corrupt" }, { type: "ice" });
    } else if (pick === 1) {
      layout = placeTiles(layout, "I", 4 + Math.floor(progress * 6), rnd, 2, 7);
      layout = placeTiles(layout, "i", 6, rnd);
      goals.push({ type: "ice" });
      if (local >= 14) def.portals = [[[1, 2], [6, 6]], [[6, 2], [1, 6]]];
    } else if (pick === 2) {
      layout = placeTiles(layout, "s", 5 + Math.floor(progress * 6), rnd, 2, 7);
      goals.push({ type: "stone" }, { type: "collect", color: local % colors, count: 20 + Math.floor(progress * 12) });
      if (local >= 20 && diff) def.runeBombs = { every: 5, timer: 8, max: 2 };
    } else {
      layout = placeTiles(layout, "c", 6 + Math.floor(progress * 6), rnd, 1, 7);
      layout = placeTiles(layout, "x", 2 + Math.floor(progress * 3), rnd, 3, 6);
      goals.push({ type: "chain" }, { type: "corrupt" });
    }
  } else if (ch === 3) {
    if (pick === 0) {
      layout = placeTiles(layout, "w", 7 + Math.floor(progress * 9), rnd, 1, 7);
      goals.push({ type: "web" });
      if (diff) goals.push({ type: "collect", color: local % colors, count: 18 + Math.floor(progress * 10) });
    } else if (pick === 1) {
      layout = placeTiles(layout, "k", 4 + Math.floor(progress * 5), rnd, 2, 7);
      layout = placeTiles(layout, "w", 5, rnd, 1, 7);
      goals.push({ type: "cocoon" }, { type: "web" });
    } else if (pick === 2) {
      layout = placeTiles(layout, "w", 6 + Math.floor(progress * 6), rnd);
      layout = placeTiles(layout, "s", 4 + Math.floor(progress * 4), rnd, 2, 7);
      goals.push({ type: "web" }, { type: "stone" });
    } else {
      layout = placeTiles(layout, "k", 5 + Math.floor(progress * 5), rnd, 2, 7);
      goals.push({ type: "cocoon" }, { type: "collect", color: (local + 1) % colors, count: 20 + Math.floor(progress * 12) });
    }
  } else if (ch === 4) {
    if (pick === 0) {
      layout = placeTiles(layout, "a", 6 + Math.floor(progress * 8), rnd, 2, 7);
      goals.push({ type: "armor" });
      if (diff) { layout = placeTiles(layout, "A", 3, rnd, 2, 6); }
    } else if (pick === 1) {
      layout = placeTiles(layout, "a", 5 + Math.floor(progress * 6), rnd, 2, 7);
      layout = placeTiles(layout, "s", 4 + Math.floor(progress * 4), rnd, 2, 7);
      goals.push({ type: "armor" }, { type: "stone" });
    } else if (pick === 2) {
      layout = placeTiles(layout, "c", 6 + Math.floor(progress * 6), rnd, 1, 7);
      goals.push({ type: "chain" }, { type: "collect", color: local % colors, count: 22 + Math.floor(progress * 12) });
      if (local >= 16) def.portals = [[[1, 1], [6, 7]]];
    } else {
      layout = placeTiles(layout, "A", 3 + Math.floor(progress * 4), rnd, 2, 6);
      layout = placeTiles(layout, "i", 6, rnd, 1, 7);
      goals.push({ type: "armor" }, { type: "ice" });
    }
  } else if (ch === 5) {
    if (pick === 0) {
      layout = placeTiles(layout, "m", 4 + Math.floor(progress * 5), rnd, 3, 7);
      goals.push({ type: "swamp" }, { type: "collect", color: local % colors, count: 20 + Math.floor(progress * 12) });
    } else if (pick === 1) {
      layout = placeTiles(layout, "m", 3 + Math.floor(progress * 4), rnd, 4, 7);
      layout = placeTiles(layout, "s", 5 + Math.floor(progress * 4), rnd, 2, 6);
      goals.push({ type: "swamp" }, { type: "stone" });
      if (local >= 15 && diff) def.runeBombs = { every: 5, timer: 8, max: 2 };
    } else if (pick === 2) {
      layout = placeTiles(layout, "k", 4 + Math.floor(progress * 4), rnd, 2, 6);
      layout = placeTiles(layout, "m", 3 + Math.floor(progress * 3), rnd, 5, 7);
      goals.push({ type: "cocoon" }, { type: "swamp" });
    } else {
      layout = placeTiles(layout, "a", 5 + Math.floor(progress * 5), rnd, 2, 6);
      layout = placeTiles(layout, "c", 5, rnd, 1, 7);
      goals.push({ type: "armor" }, { type: "chain" });
    }
  } else if (ch === 6) {
    def.gemKind = { kind: "golden", chance: 0.09, start: 3, max: 6 };
    if (pick === 0) {
      layout = placeTiles(layout, "x", 5 + Math.floor(progress * 6), rnd, 2, 7);
      goals.push({ type: "corrupt" }, { type: "golden", count: 4 + Math.floor(progress * 5) });
    } else if (pick === 1) {
      layout = placeTiles(layout, "x", 4 + Math.floor(progress * 5), rnd, 2, 7);
      layout = placeTiles(layout, "i", 6 + Math.floor(progress * 6), rnd, 1, 7);
      goals.push({ type: "corrupt" }, { type: "ice" });
    } else if (pick === 2) {
      goals.push({ type: "golden", count: 6 + Math.floor(progress * 6) });
      goals.push({ type: "collect", color: local % colors, count: 22 + Math.floor(progress * 12) });
    } else {
      layout = placeTiles(layout, "a", 5 + Math.floor(progress * 5), rnd, 2, 7);
      layout = placeTiles(layout, "x", 4, rnd, 3, 7);
      goals.push({ type: "armor" }, { type: "corrupt" });
    }
  } else if (ch === 7) {
    def.currents = local % 2 === 0 ? [0, 0, 1, 0, -1, 0, 1, 0, 0] : [0, -1, 0, 1, 0, -1, 0, 0, 0];
    def.gemKind = { kind: "lantern", chance: 0.08, start: 3, max: 5 };
    if (pick === 0) {
      layout = placeTiles(layout, "s", 6 + Math.floor(progress * 6), rnd, 2, 7);
      goals.push({ type: "stone" }, { type: "lantern", count: 4 + Math.floor(progress * 4) });
    } else if (pick === 1) {
      layout = placeTiles(layout, "s", 5 + Math.floor(progress * 5), rnd, 2, 7);
      layout = placeTiles(layout, "i", 6 + Math.floor(progress * 5), rnd, 1, 7);
      goals.push({ type: "stone" }, { type: "ice" });
    } else if (pick === 2) {
      goals.push({ type: "lantern", count: 5 + Math.floor(progress * 5) });
      goals.push({ type: "collect", color: local % colors, count: 24 + Math.floor(progress * 12) });
    } else {
      layout = placeTiles(layout, "a", 5 + Math.floor(progress * 5), rnd, 2, 7);
      layout = placeTiles(layout, "c", 5, rnd, 1, 7);
      goals.push({ type: "armor" }, { type: "chain" });
    }
  } else {
    // Chapter 8: Stormspire Citadel
    if (local >= 6) def.gemKind = { kind: "mimic", chance: 0.05, start: 2, max: 4 };
    if (pick === 0) {
      layout = placeTiles(layout, "q", 8 + Math.floor(progress * 10), rnd, 1, 7);
      goals.push({ type: "cloud" });
      if (diff) goals.push({ type: "collect", color: local % colors, count: 22 + Math.floor(progress * 12) });
    } else if (pick === 1) {
      layout = placeTiles(layout, "q", 7 + Math.floor(progress * 8), rnd, 1, 7);
      layout = placeTiles(layout, "s", 4 + Math.floor(progress * 5), rnd, 2, 7);
      goals.push({ type: "cloud" }, { type: "stone" });
    } else if (pick === 2) {
      layout = placeTiles(layout, "q", 6 + Math.floor(progress * 7), rnd, 1, 7);
      layout = placeTiles(layout, "a", 5 + Math.floor(progress * 5), rnd, 2, 7);
      goals.push({ type: "cloud" }, { type: "armor" });
    } else {
      layout = placeTiles(layout, "q", 8 + Math.floor(progress * 8), rnd, 1, 7);
      layout = placeTiles(layout, "x", 3 + Math.floor(progress * 4), rnd, 3, 7);
      goals.push({ type: "cloud" }, { type: "corrupt" });
    }
  }

  def.layout = layout;
  const s1 = Math.round((8500 * baseScale) / 500) * 500;
  const s2 = Math.round((s1 * 1.95) / 500) * 500;
  const s3 = Math.round((s1 * 2.95) / 500) * 500;
  def.stars = [s1, s2, s3];
  return def;
}

let totalValidated = 0;
let fixedFloorCount = 0;

for (let ch = 1; ch <= 8; ch++) {
  const filePath = path.join(DATA_DIR, `chapter${ch}.json`);
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const orig: LevelDef[] = raw.levels;
  if (orig.length !== 21) {
    throw new Error(`Expected 21 levels in chapter${ch}.json, found ${orig.length}`);
  }

  const origNonBoss = orig.slice(0, 20);
  const origBoss = clone(orig[20]);

  // Interleave: keep first 4 original levels (tutorials/intro) at slots 1..4,
  // then interleave remaining 16 originals with 19 new levels across slots 5..39,
  // and place Boss at slot 40.
  const out: LevelDef[] = [];
  let newIdx = 0;

  // Slots 1..4: orig 0..3
  for (let i = 0; i < 4; i++) out.push(clone(origNonBoss[i]));

  // Remaining 16 originals (indices 4..19) + 19 new levels = 35 slots (5..39)
  // Pattern: alternate new & orig cleanly so pacing feels organic
  const remOrig = origNonBoss.slice(4);
  let oi = 0;
  for (let slot = 5; slot <= 39; slot++) {
    const localId = (ch - 1) * 40 + slot;
    // Place remaining 16 originals at roughly even spacing across 5..39
    const wantOrig = oi < remOrig.length && (slot % 2 === 0 || newIdx >= 19);
    if (wantOrig) {
      out.push(clone(remOrig[oi++]));
    } else {
      out.push(makeNewLevel(ch, slot, localId, newIdx++));
    }
  }
  out.push(origBoss);

  if (out.length !== 40) throw new Error(`Ch${ch} ended up with ${out.length} levels`);

  // Assign final contiguous IDs, chapter, difficulty badges, and fix Ch7/Ch8 (and cramped) 12-move floor
  for (let i = 0; i < 40; i++) {
    const local = i + 1;
    const lvl = out[i];
    lvl.id = (ch - 1) * 40 + local;
    lvl.chapter = ch;

    if (local < 40) {
      if (SUPER_SLOTS.has(local)) lvl.difficulty = "super";
      else if (HARD_SLOTS.has(local)) lvl.difficulty = "hard";
      else delete lvl.difficulty;

      // Fix 12-move floor (especially in Ch7/Ch8 and any cramped non-tutorial levels)
      const minMoves = ch >= 7 ? 18 : ch >= 5 ? 17 : 16;
      if (lvl.moves < minMoves) {
        const oldM = lvl.moves;
        lvl.moves = minMoves + (local % 4) + (lvl.difficulty === "super" ? 3 : lvl.difficulty === "hard" ? 2 : 0);
        // Scale star thresholds proportionally so stars remain balanced with the extra moves
        const ratio = Math.min(1.45, Math.sqrt(lvl.moves / Math.max(1, oldM)));
        lvl.stars = [
          Math.round((lvl.stars[0] * ratio) / 500) * 500,
          Math.round((lvl.stars[1] * ratio) / 500) * 500,
          Math.round((lvl.stars[2] * ratio) / 500) * 500,
        ];
        fixedFloorCount++;
      }
      // Ensure stars are strictly ascending
      if (lvl.stars[1] <= lvl.stars[0]) lvl.stars[1] = lvl.stars[0] + 6000;
      if (lvl.stars[2] <= lvl.stars[1]) lvl.stars[2] = lvl.stars[1] + 8000;
    } else {
      delete lvl.difficulty;
      // Ensure boss has generous engaging moves
      if (lvl.moves < 25) lvl.moves = 25;
    }

    // Validate against actual Game engine!
    const g = new Game(lvl, seededRng(lvl.id * 97 + 13));
    const gp = g.goalProgress();
    if (gp.length === 0) throw new Error(`L${lvl.id} has no goals!`);
    for (const item of gp) {
      if (item.left <= 0) {
        throw new Error(`L${lvl.id} (${lvl.name}) has goal '${item.label}' already at 0!`);
      }
    }
    totalValidated++;
  }

  raw.levels = out;
  fs.writeFileSync(filePath, JSON.stringify(raw, null, 2) + "\n");
  const minM = Math.min(...out.map((l) => l.moves));
  const maxM = Math.max(...out.map((l) => l.moves));
  const hardN = out.filter((l) => l.difficulty === "hard").length;
  const superN = out.filter((l) => l.difficulty === "super").length;
  console.log(`Ch${ch}: 40 levels (ids ${out[0].id}..${out[39].id}), moves=[${minM}..${maxM}], hard=${hardN}, super=${superN}, boss=L${out[39].id} (${out[39].boss?.name})`);
}

console.log(`SUCCESS: Validated all ${totalValidated} levels across 8 chapters. Fixed ${fixedFloorCount} cramped-move levels.`);
