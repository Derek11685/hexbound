// Headless balance check: plays every level with the bot and reports win rates.
// Run: npx tsx tools/sim.ts [chapter|0=all] [runs] [levelId]
import { LevelDef } from "../src/engine/types";
import { playFull } from "./bot";
import fs from "node:fs";
const chArg = Number(process.argv[2] || 0), runs = Number(process.argv[3] || 30), only = Number(process.argv[4] || 0);
const chapters = chArg ? [chArg] : [1, 2, 3, 4, 5, 6, 7, 8];
const overall = [0, 0, 0, 0];
function summary(c: number[]) {
  const total = c.reduce((a, b) => a + b, 0), wins = total - c[0];
  const pct = (n: number, d: number) => (d ? 100 * n / d : 0).toFixed(1) + "%";
  return "win " + pct(wins, total) + "; of wins 1/2/3 stars: " + c.slice(1).map((n) => pct(n, wins)).join(" / ");
}
for (const ch of chapters) {
  const data = JSON.parse(fs.readFileSync(new URL("../src/data/chapter" + ch + ".json", import.meta.url), "utf8"));
  const chapterStars = [0, 0, 0, 0];
  for (const def of data.levels as LevelDef[]) {
    if (only && def.id !== only) continue;
    let wins = 0, used = 0; const stars = [0, 0, 0, 0];
    for (let i = 0; i < runs; i++) {
      const r = playFull(def, 1000 + i * 7919);
      if (r.win) { wins++; used += r.used; stars[score2stars(def, r.score)]++; } else stars[0]++;
    }
    stars.forEach((n, i) => { chapterStars[i] += n; overall[i] += n; });
    console.log(String(def.id).padStart(3), def.name.padEnd(24), "moves", String(def.moves).padStart(2), "win", ((wins / runs) * 100).toFixed(0).padStart(3) + "%", "avg used", wins ? (used / wins).toFixed(1) : "-", "stars 0/1/2/3:", stars.join("/"));
  }
  console.log("Chapter " + ch + ": " + summary(chapterStars));
}
console.log("All chapters: " + summary(overall));
function score2stars(def: LevelDef, s: number) { return s >= def.stars[2] ? 3 : s >= def.stars[1] ? 2 : 1; }
