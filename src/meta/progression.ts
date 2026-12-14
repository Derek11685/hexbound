// Everything the player earns through play: gold, XP, hero levels, star chests, daily challenge.
import { save, persist, totalStars } from "./save";
import { economy, BoosterId } from "./economy";
import { LevelDef, GoalDef } from "../engine/types";
import ch1 from "../data/chapter1.json";
import ch2 from "../data/chapter2.json";

export const CHAPTERS = [
  { id: 1, name: "Emberwood Vale", map: "map_bg", bg: "forest_bg2", music: "battle", bossMusic: "boss", levels: ch1.levels as LevelDef[] },
  { id: 2, name: "Frostfang Peaks", map: "frost_map", bg: "frost_bg", music: "battle_frost", bossMusic: "boss_frost", levels: ch2.levels as LevelDef[] },
] as const;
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
  return { id: DAILY_ID, chapter: rnd() < 0.5 ? 1 : 2, name: "Daily Trial", moves: 20, colors: 6, stars: [3000, 15000, 30000], goals: [goal, { type: "collect", color, count: 30 }], layout: rows, weak: color, runeBombs: rnd() < 0.4 ? { every: 18, timer: 10, max: 2 } : undefined } as LevelDef;
}
export function claimDaily(): { gold: number; booster: BoosterId } | null {
  if (!dailyAvailable()) return null;
  const pool: BoosterId[] = [...PRE_BOOSTERS, ...IN_BOOSTERS];
  const booster = pool[Math.floor(Math.random() * pool.length)];
  economy.boosters.grant(booster, 1, "daily"); save.gold += 200; save.daily = { date: today(), done: true }; persist();
  return { gold: 200, booster };
}
