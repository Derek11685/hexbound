import { LevelDef } from "./types";
import { LEVELS_PER_CHAPTER, TOTAL_LEVELS } from "../meta/levels";

/** Total reward for defeating one regular monster. Scales smoothly across chapters and levels. */
export function monsterBonus(def: LevelDef): { score: number; gold: number } {
  const chapter = Math.max(1, Math.min(8, def.chapter ?? 1));
  const within = def.id >= 900 ? LEVELS_PER_CHAPTER / 2 : Math.max(0, Math.min(LEVELS_PER_CHAPTER - 1, (def.id - 1) % LEVELS_PER_CHAPTER));
  const progress = Math.max(0, Math.min(1, ((chapter - 1) * LEVELS_PER_CHAPTER + within) / (TOTAL_LEVELS - 1)));
  // A small share of the three-star target keeps the bonus useful without trivializing stars.
  const share = 0.018 + 0.007 * progress;
  const score = Math.max(500, Math.round((def.stars[2] * share) / 25) * 25);
  const gold = Math.round(10 + 15 * progress);
  return { score, gold };
}
