// Shared level-count constants and the level-ID remaps used by save migration.
// v0.10.9: every chapter has 50 levels (was 40 since v0.9.0, 21 before that). The boss is always the last level of its chapter.
export const LEVELS_PER_CHAPTER = 50;
export const CHAPTER_COUNT = 8;
export const TOTAL_LEVELS = LEVELS_PER_CHAPTER * CHAPTER_COUNT;

/** New local slots (1-based, within a chapter) that hold the 10 levels added in the 40 -> 50 expansion. */
export const NEW_LOCALS_50: readonly number[] = [6, 11, 16, 21, 26, 31, 36, 40, 44, 48];

/** Local slot (1..50) in the 50-level chapter that holds the level which was local `oldLocal` (1..40) in the 40-level chapter. */
export function local40to50(oldLocal: number): number {
  let shift = 0;
  for (const n of NEW_LOCALS_50) if (n <= oldLocal + shift) shift++;
  return oldLocal + shift;
}

/** Map a 40-level/chapter level ID (1..320) onto the 50-level/chapter layout (1..400). Bosses ch*40 -> ch*50. */
export function mapLevel40to50(oldId: number): number {
  if (oldId <= 0) return 1;
  if (oldId > 320) return TOTAL_LEVELS + 1;
  const ch = Math.floor((oldId - 1) / 40);
  const local = ((oldId - 1) % 40) + 1;
  return ch * LEVELS_PER_CHAPTER + local40to50(local);
}

/** Global ID of chapter `ch`'s boss (ch is 1-based). */
export function bossId(ch: number): number { return ch * LEVELS_PER_CHAPTER; }
