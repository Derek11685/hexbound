// Headless balance check: plays every level with the bot and reports win rates.
// Run: npx tsx tools/sim.ts [chapter|0=all] [runs] [levelId]
import { LevelDef } from "../src/engine/types";
import { playFull } from "./bot";
import fs from "node:fs";
const chArg = Number(process.argv[2] || 0), runs = Number(process.argv[3] || 30), only = Number(process.argv[4] || 0);
const chapters = chArg ? [chArg] : [1, 2, 3, 4, 5, 6, 7, 8];
for (const ch of chapters) {
  const data = JSON.parse(fs.readFileSync(new URL("../src/data/chapter" + ch + ".json", import.meta.url), "utf8"));
  for (const def of data.levels as LevelDef[]) {
    if (only && def.id !== only) continue;
    let wins = 0, used = 0; const stars = [0, 0, 0, 0];
    for (let i = 0; i < runs; i++) {
      const r = playFull(def, 1000 + i * 7919);
      if (r.win) { wins++; used += r.used; stars[score2stars(def, r.score)]++; } else stars[0]++;
    }
    console.log(String(def.id).padStart(3), def.name.padEnd(24), "moves", String(def.moves).padStart(2), "win", ((wins / runs) * 100).toFixed(0).padStart(3) + "%", "avg used", wins ? (used / wins).toFixed(1) : "-", "stars 0/1/2/3:", stars.join("/"));
  }
}
function score2stars(def: LevelDef, s: number) { return s >= def.stars[2] ? 3 : s >= def.stars[1] ? 2 : 1; }
