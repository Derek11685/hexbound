// Local progress. Small and versioned so it can later sync to a cloud save (Game Center / account).
export interface SaveData {
  v: 1; stars: Record<number, number>; best: Record<number, number>; unlocked: number;
  sfx: boolean; music: boolean; seenTutorials: string[];
  shake: "off" | "low" | "full"; musicVol: number; sfxVol: number; gold: number; xp: number; heroLevels: number[]; chests: string[]; daily: { date: string; done: boolean }; chapter: number; starter: boolean;
}
const KEY = "hexbound.save.v1";
function load(): SaveData {
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fresh: SaveData = { shake: reduced ? "off" : "low", musicVol: 0.8, sfxVol: 1, v: 1, stars: {}, best: {}, unlocked: 1, sfx: true, music: true, seenTutorials: [], gold: 0, xp: 0, heroLevels: [1, 1, 1], chests: [], daily: { date: "", done: false }, chapter: 1, starter: false };
  try { const raw = localStorage.getItem(KEY); if (raw) return { ...fresh, ...JSON.parse(raw) }; } catch { /* private mode */ }
  return fresh;
}
export const save: SaveData = load();
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ } }
export function recordWin(id: number, stars: number, score: number, total: number) {
  save.stars[id] = Math.max(save.stars[id] ?? 0, stars);
  save.best[id] = Math.max(save.best[id] ?? 0, score);
  save.unlocked = Math.min(total, Math.max(save.unlocked, id + 1));
  persist();
}
export function totalStars() { return Object.values(save.stars).reduce((a, b) => a + b, 0); }
