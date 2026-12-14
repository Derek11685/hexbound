// Everything the player earns through play: gold, XP, hero levels, star chests, daily challenge.
import { save, persist, totalStars } from "./save";
import { economy, BoosterId } from "./economy";
import { LevelDef, GoalDef } from "../engine/types";
import ch1 from "../data/chapter1.json";
import ch2 from "../data/chapter2.json";
import ch3 from "../data/chapter3.json";
import ch4 from "../data/chapter4.json";
import ch5 from "../data/chapter5.json";

export const CHAPTERS = [
  { id: 1, name: "Emberwood Vale", map: "map_bg", bg: "forest_bg2", levels: ch1.levels as LevelDef[] },
  { id: 2, name: "Frostfang Peaks", map: "frost_map", bg: "frost_bg", levels: ch2.levels as LevelDef[] },
  { id: 3, name: "Webwood Hollow", map: "webwood_map", bg: "webwood_bg", levels: ch3.levels as unknown as LevelDef[] },
  { id: 4, name: "Clockwork Foundry", map: "foundry_map", bg: "foundry_bg", levels: ch4.levels as unknown as LevelDef[] },
  { id: 5, name: "Mirefen Bog", map: "mirefen_map", bg: "mirefen_bg", levels: ch5.levels as unknown as LevelDef[] },
] as const;
/** v0.7.2: the painted road in each chapter map background, bottom (start) -> top (boss destination), as normalized image coordinates [x, y]. */
export const CHAPTER_ROADS: Record<number, [number, number][]> = {
  1: [[0.53, 0.995], [0.5, 0.95], [0.455, 0.905], [0.49, 0.865], [0.55, 0.83], [0.52, 0.785], [0.44, 0.745], [0.43, 0.71], [0.5, 0.675], [0.55, 0.64], [0.52, 0.6], [0.46, 0.565], [0.47, 0.525], [0.53, 0.49], [0.5, 0.45], [0.43, 0.415], [0.47, 0.375], [0.55, 0.345], [0.52, 0.31], [0.47, 0.275], [0.44, 0.245], [0.47, 0.215], [0.51, 0.19]],
  2: [[0.42, 0.995], [0.385, 0.95], [0.325, 0.905], [0.35, 0.86], [0.43, 0.82], [0.47, 0.785], [0.41, 0.745], [0.33, 0.705], [0.36, 0.665], [0.45, 0.625], [0.55, 0.585], [0.62, 0.545], [0.55, 0.505], [0.44, 0.47], [0.37, 0.435], [0.42, 0.395], [0.52, 0.36], [0.6, 0.325], [0.62, 0.29], [0.55, 0.25], [0.49, 0.215], [0.5, 0.17]],
  3: [[0.5, 0.995], [0.53, 0.95], [0.59, 0.91], [0.55, 0.865], [0.47, 0.83], [0.43, 0.79], [0.47, 0.75], [0.55, 0.715], [0.6, 0.675], [0.55, 0.635], [0.47, 0.6], [0.43, 0.56], [0.48, 0.52], [0.56, 0.485], [0.6, 0.445], [0.54, 0.41], [0.46, 0.375], [0.47, 0.34], [0.55, 0.31], [0.5, 0.285], [0.5, 0.25]],
  4: [[0.52, 0.995], [0.5, 0.95], [0.42, 0.91], [0.33, 0.875], [0.27, 0.835], [0.3, 0.79], [0.38, 0.75], [0.4, 0.71], [0.33, 0.67], [0.3, 0.63], [0.37, 0.59], [0.47, 0.555], [0.55, 0.52], [0.5, 0.48], [0.41, 0.445], [0.38, 0.41], [0.45, 0.375], [0.55, 0.34], [0.58, 0.305], [0.5, 0.27], [0.5, 0.225]],
  5: [[0.37, 0.995], [0.38, 0.94], [0.36, 0.89], [0.33, 0.85], [0.37, 0.81], [0.42, 0.775], [0.38, 0.735], [0.31, 0.7], [0.29, 0.66], [0.35, 0.62], [0.44, 0.585], [0.53, 0.55], [0.57, 0.51], [0.5, 0.475], [0.4, 0.44], [0.33, 0.405], [0.36, 0.37], [0.46, 0.34], [0.56, 0.315], [0.50, 0.30], [0.43, 0.285], [0.37, 0.275]],
};
/** Per-chapter look: road colour, map/level mote tints, rune-bomb skin. */
export const CHAPTER_STYLE: Record<number, { road: number; motes: number[]; levelMotes: number[]; accent: number }> = {
  1: { road: 0xc9a467, motes: [0xfff1a8, 0xb6ff9a], levelMotes: [0xffb36b, 0xc77dff], accent: 0xffd36b },
  2: { road: 0xbfd8e8, motes: [0xffffff, 0xbfe8ff], levelMotes: [0xcff2ff, 0xffffff], accent: 0x9fdcff },
  3: { road: 0xb7a8c9, motes: [0xd8c8ff, 0x9affe0], levelMotes: [0xb89aff, 0x8affd8], accent: 0xc8a6ff },
  4: { road: 0xd8a35a, motes: [0xffb347, 0xffe08a], levelMotes: [0xffa040, 0xffe0a0], accent: 0xffb347 },
  5: { road: 0x9aa86a, motes: [0xb6ff6a, 0xe8ffb0], levelMotes: [0x9dff6a, 0xd8ff9a], accent: 0x9dff6a },
};
/** Highest chapter the player has reached (its first level is unlocked). */
export function maxChapter(unlocked: number): number { let m = 1; for (const c of CHAPTERS) if (unlocked >= c.levels[0].id) m = c.id; return m; }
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
export function upgradeCost(level: number) { return 100 * level; }
export function canUpgrade(h: number) { const l = save.heroLevels[h]; return l < maxHeroLevel() && save.gold >= upgradeCost(l); }
export function upgradeHero(h: number) {
  if (!canUpgrade(h)) return false;
  save.gold -= upgradeCost(save.heroLevels[h]); save.heroLevels[h]++; persist(); return true;
}

export function levelRewards(def: LevelDef, stars: number, kills: number, firstClear: boolean) {
  const boss = !!def.boss;
  const gold = Math.round((30 + 15 * stars + 10 * kills + (boss ? 200 : 0)) * (firstClear ? 1 : 0.5));
  const xp = Math.round((25 + 10 * stars + (boss ? 120 : 0)) * (firstClear ? 1 : 0.5));
  save.gold += gold; save.xp += xp; persist();
  return { gold, xp };
}

export const CHESTS = [
  { id: "c1a", chapter: 1, stars: 12, at: 6 }, { id: "c1b", chapter: 1, stars: 30, at: 13 }, { id: "c1c", chapter: 1, stars: 50, at: 19 },
  { id: "c2a", chapter: 2, stars: 75, at: 27 }, { id: "c2b", chapter: 2, stars: 95, at: 33 }, { id: "c2c", chapter: 2, stars: 115, at: 39 },
  { id: "c3a", chapter: 3, stars: 135, at: 48 }, { id: "c3b", chapter: 3, stars: 155, at: 54 }, { id: "c3c", chapter: 3, stars: 175, at: 60 },
  { id: "c4a", chapter: 4, stars: 195, at: 69 }, { id: "c4b", chapter: 4, stars: 215, at: 75 }, { id: "c4c", chapter: 4, stars: 235, at: 81 },
  { id: "c5a", chapter: 5, stars: 255, at: 90 }, { id: "c5b", chapter: 5, stars: 275, at: 96 }, { id: "c5c", chapter: 5, stars: 295, at: 102 },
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
  save.chests.push(id); save.gold += 150; persist();
  return { gold: 150, boosters: got };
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
  for (let r = 0; r < 9; r++) { let s = ""; for (let c = 0; c < 8; c++) s += r >= 2 && r <= 6 && rnd() < 0.22 ? k1 : "o"; rows.push(s); }
  const goal: GoalDef = k1 === "i" || k1 === "I" ? { type: "ice" } : k1 === "s" ? { type: "stone" } : k1 === "c" ? { type: "chain" } : { type: "corrupt" };
  const color = Math.floor(rnd() * 6);
  return { id: DAILY_ID, chapter: 1 + Math.floor(rnd() * maxChapter(save.unlocked)), name: "Daily Trial", moves: 20, colors: 6, stars: [3000, 15000, 30000], goals: [goal, { type: "collect", color, count: 30 }], layout: rows, weak: color, runeBombs: rnd() < 0.4 ? { every: 18, timer: 10, max: 2 } : undefined } as LevelDef;
}
export function claimDaily(): { gold: number; booster: BoosterId } | null {
  if (!dailyAvailable()) return null;
  const pool: BoosterId[] = [...PRE_BOOSTERS, ...IN_BOOSTERS];
  const booster = pool[Math.floor(Math.random() * pool.length)];
  economy.boosters.grant(booster, 1, "daily"); save.gold += 200; save.daily = { date: today(), done: true }; persist();
  return { gold: 200, booster };
}
