// Headless balance check: plays every level with the bot and reports win rates.
// Run: npm run sim            (all levels, 30 runs)
//      npm run sim -- 21 100  (level 21, 100 runs)
import data from "../src/data/chapter1.json" with { type: "json" };
import { LevelDef } from "../src/engine/types";
import { playFull } from "./bot";
const only = Number(process.argv[2] || 0), runs = Number(process.argv[3] || 30);
for (const def of data.levels as LevelDef[]) {
  if (only && def.id !== only) continue;
  let wins = 0, used = 0; const stars = [0, 0, 0, 0];
  for (let i = 0; i < runs; i++) {
    const r = playFull(def, 1000 + i * 7919);
    if (r.win) { wins++; used += r.used; stars[score2stars(def, r.score)]++; } else stars[0]++;
  }
  console.log(String(def.id).padStart(2), def.name.padEnd(18), "moves", String(def.moves).padStart(2), "win", ((wins / runs) * 100).toFixed(0).padStart(3) + "%", "avg moves used", wins ? (used / wins).toFixed(1) : "-", "stars 0/1/2/3:", stars.join("/"));
}
function score2stars(def: LevelDef, s: number) { return s >= def.stars[2] ? 3 : s >= def.stars[1] ? 2 : 1; }
