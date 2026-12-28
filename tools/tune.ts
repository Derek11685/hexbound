// Auto-tunes move limits and star thresholds with the greedy bot. Writes back to chapter1.json.
import fs from "node:fs";
import { Game } from "../src/engine/game";
import { makeRng } from "../src/engine/rng";
import { LevelDef } from "../src/engine/types";
import { playFull } from "./bot";
const path = new URL("../src/data/chapter" + (process.argv[2] || "1") + ".json", import.meta.url);
const data = JSON.parse(fs.readFileSync(path, "utf8"));
const RUNS = 30;
const target = (id: number) => (id <= 3 ? 0.97 : id <= 10 ? 0.85 : id <= 20 ? 0.72 : id === 21 ? 0.6 : id <= 27 ? 0.8 : id <= 41 ? 0.68 : id === 42 ? 0.55
  // chapters 3-5: each opens gently on its new mechanic, then settles a little harder than the chapter before
  : id <= 45 ? 0.85 : id <= 55 ? 0.72 : id <= 62 ? 0.66 : id === 63 ? 0.55
  : id <= 66 ? 0.82 : id <= 76 ? 0.7 : id <= 83 ? 0.64 : id === 84 ? 0.52
  : id <= 87 ? 0.8 : id <= 97 ? 0.68 : id <= 104 ? 0.62 : id === 105 ? 0.5
  // v0.8 chapters 6-8
  : id <= 108 ? 0.8 : id <= 118 ? 0.68 : id <= 125 ? 0.62 : id === 126 ? 0.5
  : id <= 129 ? 0.8 : id <= 139 ? 0.66 : id <= 146 ? 0.6 : id === 147 ? 0.48
  : id <= 150 ? 0.78 : id <= 160 ? 0.64 : id <= 167 ? 0.58 : 0.46);
const only = Number(process.argv[3] || 0);
for (const def of data.levels as LevelDef[]) {
  if (only && def.id !== only) continue;
  // find the smallest move count reaching the target win rate
  let lo = 8, hi = def.boss ? 60 : 45, best = hi;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const d = { ...def, moves: m };
    let w = 0;
    for (let i = 0; i < RUNS; i++) if (playFull(d, 77 + i * 131).win) w++;
    if (w / RUNS >= target(def.id)) { best = m; hi = m - 1; } else lo = m + 1;
  }
  def.moves = Math.max(best, 12);
  const scores: number[] = [];
  let w = 0;
  for (let i = 0; i < RUNS; i++) { const r = playFull(def, 9000 + i * 17); if (r.win) { w++; scores.push(r.score); } }
  scores.sort((a, b) => a - b);
  if (scores.length) {
    const q = (p: number) => Math.round(scores[Math.floor(p * (scores.length - 1))] / 100) * 100;
    const progress = Math.max(0, Math.min(1, (def.id - 1) / 319));
    const t3 = Math.max(2500, q(def.id <= 3 ? 0.50 : 0.55 + 0.10 * progress));
    const t2 = Math.max(1500, Math.min(q(0.22 + 0.08 * progress), Math.round(t3 * 0.85 / 100) * 100));
    const t1 = Math.max(500, Math.min(Math.round(scores[0] * 0.6 / 100) * 100, Math.round(t2 * 0.55 / 100) * 100));
    def.stars = [t1, t2, t3] as any;
  }
  console.log(def.id, def.name, "moves", def.moves, "win", (w / RUNS * 100).toFixed(0) + "%", "stars", def.stars.join("/"));
}
fs.writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
