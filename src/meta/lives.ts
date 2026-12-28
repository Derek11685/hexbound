// v0.9.0: Royal Match style lives system (5 max, 30-min regen, unlimited lives timers, Beta Mode toggle)
import { save, persist } from "./save";

export const MAX_LIVES = 5;
export const LIFE_REGEN_MS = 30 * 60 * 1000; // 30 minutes per life
export const REFILL_GOLD_COST = 350;

export interface LivesStatus {
  count: number;
  max: number;
  unlimited: boolean;
  beta: boolean;
  nextInMs: number;
  unlimitedMs: number;
}

export function hasUnlimitedLives(now = Date.now()): boolean {
  return !!save.betaUnlimitedLives || (save.unlimitedLivesUntil ?? 0) > now;
}

export function syncLives(now = Date.now()): void {
  let count = typeof save.lives === "number" ? Math.max(0, Math.min(MAX_LIVES, Math.floor(save.lives))) : MAX_LIVES;
  let at = typeof save.livesAt === "number" && save.livesAt > 0 ? save.livesAt : now;
  let changed = false;

  if (count >= MAX_LIVES) {
    if (save.lives !== MAX_LIVES) { save.lives = MAX_LIVES; changed = true; }
    if (save.livesAt !== now) { save.livesAt = now; }
  } else if (now > at) {
    const gained = Math.floor((now - at) / LIFE_REGEN_MS);
    if (gained > 0) {
      count = Math.min(MAX_LIVES, count + gained);
      at = count >= MAX_LIVES ? now : at + gained * LIFE_REGEN_MS;
      save.lives = count;
      save.livesAt = at;
      changed = true;
    }
  }
  if (changed) persist();
}

export function getLives(now = Date.now()): LivesStatus {
  syncLives(now);
  const count = save.lives ?? MAX_LIVES;
  const beta = !!save.betaUnlimitedLives;
  const unlimitedMs = Math.max(0, (save.unlimitedLivesUntil ?? 0) - now);
  const unlimited = beta || unlimitedMs > 0;
  const nextInMs = count >= MAX_LIVES ? 0 : Math.max(0, LIFE_REGEN_MS - (now - (save.livesAt ?? now)));
  return { count, max: MAX_LIVES, unlimited, beta, nextInMs, unlimitedMs };
}

export function canStartLevel(now = Date.now()): boolean {
  const st = getLives(now);
  return st.unlimited || st.count > 0;
}

/** Deduct 1 life on level loss (winning costs 0; unlimited/beta mode costs 0). */
export function consumeLife(now = Date.now()): boolean {
  syncLives(now);
  if (hasUnlimitedLives(now)) return true;
  const cur = save.lives ?? MAX_LIVES;
  if (cur <= 0) return false;
  if (cur === MAX_LIVES) save.livesAt = now;
  save.lives = cur - 1;
  persist();
  return true;
}

export function addLives(n: number, now = Date.now()): void {
  syncLives(now);
  const cur = save.lives ?? MAX_LIVES;
  save.lives = Math.min(MAX_LIVES, cur + Math.max(0, Math.floor(n)));
  if (save.lives >= MAX_LIVES) save.livesAt = now;
  persist();
}

export function refillLives(now = Date.now()): void {
  save.lives = MAX_LIVES;
  save.livesAt = now;
  persist();
}

/** Buy a full refill with gold. Never charges when lives are already full. */
export function buyLifeRefill(): "ok" | "full" | "gold" {
  if (getLives().count >= MAX_LIVES) return "full";
  if (save.gold < REFILL_GOLD_COST) return "gold";
  save.gold -= REFILL_GOLD_COST;
  refillLives();
  return "ok";
}

export function grantUnlimitedLives(minutes: number, now = Date.now()): void {
  const base = Math.max(now, save.unlimitedLivesUntil ?? 0);
  save.unlimitedLivesUntil = base + minutes * 60_000;
  persist();
}

export function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (x: number) => (x < 10 ? "0" + x : "" + x);
  return h > 0 ? `${h}h ${pad(m)}m` : `${pad(m)}:${pad(s)}`;
}
