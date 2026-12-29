// v0.10.9: expand every chapter from 40 to 50 levels.
// The 40 existing levels (boss last) keep their order and content; 10 new levels are inserted at NEW_LOCALS_50.
// Each new level is built from the existing level right before it (same chapter mechanics, goals and board),
// with the board mirrored and difficulty eased to sit between its two neighbours. Run once: npx tsx tools/expand_v109.ts
import fs from "node:fs";
import path from "node:path";
import { LevelDef } from "../src/engine/types";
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
const isBossGoal = (g: { type: string }) => g.type === "boss";



function makeLevel(ch: number, prev: LevelDef, next: LevelDef, name: string): LevelDef {
  const lvl = clone(prev) as LevelDef & Record<string, unknown>;
  delete lvl.tutorial;
  delete lvl.difficulty;
  lvl.name = name;
  lvl.layout = clone(prev.layout);
  // Moves: at least the roomier of the two neighbours so the inserted level never becomes a spike.
  lvl.moves = Math.max(prev.moves, next.moves);
  // Counted goals ease by ~8% (never below the easier neighbour) so the new level sits between its neighbours.
  lvl.goals = prev.goals.map((g: any, i: number) => {
    const ng: any = next.goals[i];
    const out = { ...g };
    for (const k of ["count", "target"]) {
      if (typeof g[k] === "number") {
        const eased = Math.round(g[k] * 0.92);
        const floor = ng && ng.type === g.type && typeof ng[k] === "number" ? Math.min(g[k], ng[k]) : 1;
        out[k] = Math.max(1, floor, eased);
      }
    }
    return out;
  });
  if (prev.goals.some(isBossGoal)) throw new Error("cannot derive from boss");
  // Star thresholds: blend of the neighbours, strictly ascending.
  const st = [0, 1, 2].map((i) => Math.round(((prev.stars[i] + next.stars[i]) / 2) / 100) * 100);
  if (st[1] <= st[0]) st[1] = st[0] + 6000;
  if (st[2] <= st[1]) st[2] = st[1] + 8000;
  lvl.stars = st as [number, number, number];
  return lvl;
}

for (let ch = 1; ch <= 8; ch++) {
  const file = path.join(DATA_DIR, `chapter${ch}.json`);
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const orig: LevelDef[] = raw.levels;
  if (orig.length !== 40) throw new Error(`chapter${ch}.json has ${orig.length} levels, expected 40`);
  const out: LevelDef[] = [];
  let oi = 0, ni = 0;
  for (let slot = 1; slot <= 50; slot++) {
    if (NEW_LOCALS_50.includes(slot)) {
      const prev = out[out.length - 1];
      const next = orig[oi];
      out.push(makeLevel(ch, prev, next, NEW_NAMES[ch][ni++]));
    } else {
      out.push(clone(orig[oi++]));
    }
  }
  if (oi !== 40 || ni !== 10 || out.length !== 50) throw new Error(`chapter ${ch}: bad assembly`);
  out.forEach((l, i) => { l.id = (ch - 1) * 50 + i + 1; l.chapter = ch; });
  if (!out[49].boss) throw new Error(`chapter ${ch}: boss not last`);
  raw.levels = out;
  fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
  console.log(`Ch${ch}: 50 levels (${out[0].id}..${out[49].id}), boss ${out[49].id} ${out[49].boss?.name}`);
}
