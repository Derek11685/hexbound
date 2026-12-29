import { relicMods } from "./relics";
import { monsterBonus } from "../engine/monsterBonus";
// Everything the player earns through play: gold, XP, hero levels, star chests, daily challenge.
import { save, persist, totalStars } from "./save";
import { economy, BoosterId } from "./economy";
import { LevelDef, GoalDef } from "../engine/types";
import roadsV090 from "../data/roads_v095.json";
const ROADS_V090 = roadsV090 as Record<string, { roadPoints: number[][]; nodePoints: number[][] }>;
import ch1 from "../data/chapter1.json";
import ch2 from "../data/chapter2.json";
import ch3 from "../data/chapter3.json";
import ch4 from "../data/chapter4.json";
import ch5 from "../data/chapter5.json";
import ch6 from "../data/chapter6.json";
import ch7 from "../data/chapter7.json";
import ch8 from "../data/chapter8.json";

export const CHAPTERS = [
  { id: 1, name: "Emberwood Vale", map: "map_bg", bg: "forest_bg2", levels: ch1.levels as LevelDef[] },
  { id: 2, name: "Frostfang Peaks", map: "frost_map", bg: "frost_bg", levels: ch2.levels as LevelDef[] },
  { id: 3, name: "Webwood Hollow", map: "webwood_map", bg: "webwood_bg", levels: ch3.levels as unknown as LevelDef[] },
  { id: 4, name: "Clockwork Foundry", map: "foundry_map", bg: "foundry_bg", levels: ch4.levels as unknown as LevelDef[] },
  { id: 5, name: "Mirefen Bog", map: "mirefen_map", bg: "mirefen_bg", levels: ch5.levels as unknown as LevelDef[] },
  { id: 6, name: "Sunscorch Dunes", map: "mapw6a", bg: "dunes_bg", levels: ch6.levels as unknown as LevelDef[] },
  { id: 7, name: "Sunken Tides", map: "mapw7a", bg: "tides_bg", levels: ch7.levels as unknown as LevelDef[] },
  { id: 8, name: "Stormspire Citadel", map: "mapw8a", bg: "storm_bg", levels: ch8.levels as unknown as LevelDef[] },
] as const;
/** v0.9.0: the painted road centerline of each new 40-level chapter world (bottom start -> top boss), normalized [x, y] over the full 768x9216 stitched map. From roads_v095.json. */
export const CHAPTER_ROADS: Record<number, [number, number][]> = Object.fromEntries(
  Object.entries(ROADS_V090).map(([c, r]) => [Number(c), r.roadPoints as [number, number][]]),
);
/** v0.9.0: exact positions of the 40 level nodes (L1 bottom -> L40 boss top) on each chapter's painted road, normalized [x, y]. */
export const CHAPTER_NODES: Record<number, [number, number][]> = Object.fromEntries(
  Object.entries(ROADS_V090).map(([c, r]) => [Number(c), r.nodePoints as [number, number][]]),
);
/** v0.7.4: per-chapter painted world map (720 px wide, ~3000 px tall) and the display scale that keeps the whole road on screen. */
/** Multi-strip tall world map spec. Supports any strip count (parts: 2, 3, 4... -> tex + "a","b","c",..., or explicit strips[]) so each strip stays <= 2048px tall under iOS WebGL's 4096px limit. */
export const CHAPTER_WORLD: Record<number, { tex: string; scale: number; parts?: number; strips?: string[] }> = {
  // v0.9.0: brand-new 768x9216 chapter worlds for 40 levels, each split into three 768x3072 strips (top -> bottom: _0, _1, _2)
  1: { tex: "mapw1", scale: 0.62, strips: ["mapw1_0", "mapw1_1", "mapw1_2"] },
  2: { tex: "ch2_base", scale: 1, strips: ["ch2_base_0", "ch2_base_1", "ch2_base_2"] },
  3: { tex: "ch3_base", scale: 1, strips: ["ch3_base_0", "ch3_base_1", "ch3_base_2"] },
  4: { tex: "ch4_base", scale: 1, strips: ["ch4_base_0", "ch4_base_1", "ch4_base_2"] },
  5: { tex: "mapw5", scale: 0.62, strips: ["mapw5_0", "mapw5_1", "mapw5_2"] },
  6: { tex: "mapw6", scale: 0.62, strips: ["mapw6_0", "mapw6_1", "mapw6_2"] },
  7: { tex: "mapw7", scale: 0.62, strips: ["mapw7_0", "mapw7_1", "mapw7_2"] },
  8: { tex: "mapw8", scale: 0.62, strips: ["mapw8_0", "mapw8_1", "mapw8_2"] },
};
/** Per-chapter look: road colour, map/level mote tints, rune-bomb skin. */
export const CHAPTER_STYLE: Record<number, { road: number; motes: number[]; levelMotes: number[]; accent: number }> = {
  1: { road: 0xc9a467, motes: [0xfff1a8, 0xb6ff9a], levelMotes: [0xffb36b, 0xc77dff], accent: 0xffd36b },
  2: { road: 0xbfd8e8, motes: [0xffffff, 0xbfe8ff], levelMotes: [0xcff2ff, 0xffffff], accent: 0x9fdcff },
  3: { road: 0xb7a8c9, motes: [0xd8c8ff, 0x9affe0], levelMotes: [0xb89aff, 0x8affd8], accent: 0xc8a6ff },
  4: { road: 0xd8a35a, motes: [0xffb347, 0xffe08a], levelMotes: [0xffa040, 0xffe0a0], accent: 0xffb347 },
  5: { road: 0x9aa86a, motes: [0xb6ff6a, 0xe8ffb0], levelMotes: [0x9dff6a, 0xd8ff9a], accent: 0x9dff6a },
  6: { road: 0xe0b86a, motes: [0xffe08a, 0xffb347], levelMotes: [0xffd27a, 0xfff1c0], accent: 0xffc75a },
  7: { road: 0xd8d0a8, motes: [0xbff4ff, 0x7fffe0], levelMotes: [0xbff4ff, 0x9fffe8], accent: 0x6fe8ff },
  8: { road: 0xb8c0d8, motes: [0xbfd8ff, 0x8fb0ff], levelMotes: [0xd0e0ff, 0x9fc0ff], accent: 0x8fb8ff },
};
/** Highest chapter the player has reached (its first level is unlocked). */
export function maxChapter(unlocked: number): number { let m = 1; for (const c of CHAPTERS) if (unlocked >= c.levels[0].id) m = c.id; return m; }
/** Only the existing Settings beta toggle opens chapters and levels ahead of real progress. */
export function visibleMaxChapter(): number { return save.betaUnlimitedLives ? CHAPTERS.length : maxChapter(save.unlocked); }
export function canOpenLevel(id: number): boolean { return id <= save.unlocked || !!save.betaUnlimitedLives; }
export const ALL_LEVELS: LevelDef[] = CHAPTERS.flatMap((c) => c.levels);
export function levelById(id: number): LevelDef | undefined { return id === DAILY_ID ? dailyLevel() : ALL_LEVELS.find((l) => l.id === id); }
export function chapterOf(def: LevelDef) { return CHAPTERS[(def.chapter ?? 1) - 1] ?? CHAPTERS[0]; }

export const BOOSTERS: Record<BoosterId, { name: string; desc: string; kind: "pre" | "in"; icon: string }> = {
  startLine: { name: "Line Start", desc: "Begin with 2 Line Blasters", kind: "pre", icon: "line1" },
  startBomb: { name: "Bomb Start", desc: "Begin with a Bomb", kind: "pre", icon: "bomb0" },
  extraMoves: { name: "+3 Moves", desc: "Three extra moves", kind: "pre", icon: "box" },
  hammer: { name: "Hammer", desc: "Smash any one tile", kind: "in", icon: "hammer" },
  swap: { name: "Free Swap", desc: "Swap any two gems", kind: "in", icon: "swapicon" },
  shuffle: { name: "Shuffle", desc: "Reshuffle the board", kind: "in", icon: "shuffleicon" },
  heroCharge: { name: "Hero Charge", desc: "Fully charge a hero", kind: "in", icon: "spark" },
};
export const PRE_BOOSTERS: BoosterId[] = ["startLine", "startBomb", "extraMoves"];
export const IN_BOOSTERS: BoosterId[] = ["hammer", "swap", "shuffle"];

export function grantStarter() {
  if (save.starter) return;
  for (const b of [...PRE_BOOSTERS, ...IN_BOOSTERS]) economy.boosters.grant(b, 1, "starter");
  save.starter = true; persist();
}

export function partyRank(xp = save.xp) { return Math.min(10, 1 + Math.floor(Math.sqrt(xp / 60))); }
export function rankXp(rank: number) { return 60 * (rank - 1) * (rank - 1); }
export function maxHeroLevel() { return Math.min(10, partyRank() + 1); }
/** Gold to advance from the indexed hero level (1-based) to the next. Early upgrades take a few wins; later ones are milestones. */
const HERO_UPGRADE_COSTS = [200, 300, 450, 650, 900, 1200, 1600, 2100, 2700];
export function upgradeCost(level: number) {
  const i = Math.max(1, Math.min(HERO_UPGRADE_COSTS.length, Math.floor(level))) - 1;
  return HERO_UPGRADE_COSTS[i];
}
export function canUpgrade(h: number) { const l = save.heroLevels[h]; return l < maxHeroLevel() && save.gold >= upgradeCost(l); }
export function upgradeHero(h: number) {
  if (!canUpgrade(h)) return false;
  save.gold -= upgradeCost(save.heroLevels[h]); save.heroLevels[h]++; persist(); return true;
}

export function levelRewards(def: LevelDef, stars: number, kills: number, firstClear: boolean, golden = 0) {
  const boss = !!def.boss;
  // v0.8: relic bonuses (Dragonscale Amulet +10% gold, Bog Witch's Orb +10% XP) and golden gems (5 gold, 10 with the Sphinx Ankh)
  // Regular-monster gold is a flat, clearly displayed bonus, paid once when the level is won.
  const monsterGold = boss ? 0 : kills * monsterBonus(def).gold;
  const gold = Math.round((30 + 15 * stars + (boss ? 10 * kills + 200 : 0)) * (firstClear ? 1 : 0.5) * relicMods.goldMul()) + monsterGold + golden * relicMods.goldenGold();
  const xp = Math.round((25 + 10 * stars + (boss ? 120 : 0)) * (firstClear ? 1 : 0.5) * relicMods.xpMul());
  save.gold += gold; save.xp += xp; persist();
  return { gold, xp };
}

export const CHESTS = [
  { id: "c1a", chapter: 1, stars: 20, at: 10 }, { id: "c1b", chapter: 1, stars: 45, at: 20 }, { id: "c1c", chapter: 1, stars: 75, at: 30 }, { id: "c1d", chapter: 1, stars: 105, at: 39 },
  { id: "c2a", chapter: 2, stars: 135, at: 50 }, { id: "c2b", chapter: 2, stars: 165, at: 60 }, { id: "c2c", chapter: 2, stars: 195, at: 70 }, { id: "c2d", chapter: 2, stars: 225, at: 79 },
  { id: "c3a", chapter: 3, stars: 255, at: 90 }, { id: "c3b", chapter: 3, stars: 285, at: 100 }, { id: "c3c", chapter: 3, stars: 315, at: 110 }, { id: "c3d", chapter: 3, stars: 345, at: 119 },
  { id: "c4a", chapter: 4, stars: 375, at: 130 }, { id: "c4b", chapter: 4, stars: 405, at: 140 }, { id: "c4c", chapter: 4, stars: 435, at: 150 }, { id: "c4d", chapter: 4, stars: 465, at: 159 },
  { id: "c5a", chapter: 5, stars: 495, at: 170 }, { id: "c5b", chapter: 5, stars: 525, at: 180 }, { id: "c5c", chapter: 5, stars: 555, at: 190 }, { id: "c5d", chapter: 5, stars: 585, at: 199 },
  { id: "c6a", chapter: 6, stars: 615, at: 210 }, { id: "c6b", chapter: 6, stars: 645, at: 220 }, { id: "c6c", chapter: 6, stars: 675, at: 230 }, { id: "c6d", chapter: 6, stars: 705, at: 239 },
  { id: "c7a", chapter: 7, stars: 735, at: 250 }, { id: "c7b", chapter: 7, stars: 765, at: 260 }, { id: "c7c", chapter: 7, stars: 795, at: 270 }, { id: "c7d", chapter: 7, stars: 825, at: 279 },
  { id: "c8a", chapter: 8, stars: 855, at: 290 }, { id: "c8b", chapter: 8, stars: 885, at: 300 }, { id: "c8c", chapter: 8, stars: 915, at: 310 }, { id: "c8d", chapter: 8, stars: 940, at: 319 },
];
export function chestState(id: string): "locked" | "ready" | "open" {
  const c = CHESTS.find((x) => x.id === id)!;
  if (save.chests.includes(id)) return "open";
  return totalStars() >= c.stars ? "ready" : "locked";
}
export function openChest(id: string): { gold: number; boosters: BoosterId[] } | null {
  if (chestState(id) !== "ready") return null;
  const pool: BoosterId[] = [...PRE_BOOSTERS, ...IN_BOOSTERS];
  const got: BoosterId[] = [];
  for (let i = 0; i < 3; i++) { const b = pool[Math.floor(Math.random() * pool.length)]; got.push(b); economy.boosters.grant(b, 1, "chest:" + id); }
  const chapter = CHESTS.find((x) => x.id === id)?.chapter ?? 1;
  const gold = 150 + 25 * (chapter - 1);
  save.chests.push(id); save.gold += gold; persist();
  return { gold, boosters: got };
}

// ---- daily challenge: a seeded level that changes every day ----
export const DAILY_ID = 900;
export function today() { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
export function dailyAvailable() { return save.daily.date !== today() || !save.daily.done; }
export function dailyLevel(): LevelDef {
  let seed = 0; for (const ch of today()) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rows: string[] = [];
  const kinds = ["i", "I", "s", "c", "x"];
  const k1 = kinds[Math.floor(rnd() * kinds.length)];
  for (let r = 0; r < 7; r++) { let s = ""; for (let c = 0; c < 8; c++) s += r >= 1 && r <= 5 && rnd() < 0.22 ? k1 : "o"; rows.push(s); }
  const goal: GoalDef = k1 === "i" || k1 === "I" ? { type: "ice" } : k1 === "s" ? { type: "stone" } : k1 === "c" ? { type: "chain" } : { type: "corrupt" };
  const color = Math.floor(rnd() * 6);
  return { id: DAILY_ID, chapter: 1 + Math.floor(rnd() * maxChapter(save.unlocked)), name: "Daily Trial", moves: 20, colors: 6, stars: [3000, 12500, 24000], goals: [goal, { type: "collect", color, count: 30 }], layout: rows, weak: color, runeBombs: rnd() < 0.4 ? { every: 18, timer: 10, max: 2 } : undefined } as LevelDef;
}
export function claimDaily(): { gold: number; booster: BoosterId } | null {
  if (!dailyAvailable()) return null;
  const pool: BoosterId[] = [...PRE_BOOSTERS, ...IN_BOOSTERS];
  const booster = pool[Math.floor(Math.random() * pool.length)];
  economy.boosters.grant(booster, 1, "daily"); save.gold += 200; save.daily = { date: today(), done: true }; persist();
  return { gold: 200, booster };
}
