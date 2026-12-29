// v0.9.0: Arcane Pass (Season Pass) — 24 tiers earned via stars & level wins, Free + Premium ($4.99) tracks.
import { economy, BoosterId } from "./economy";
import { save, persist, previewItem, writePreviewItem } from "./save";
import { grantUnlimitedLives } from "./lives";

export type PassReward =
  | { kind: "gold"; amount: number; label: string }
  | { kind: "booster"; id: BoosterId; count: number; label: string }
  | { kind: "lives"; minutes: number; label: string }
  | { kind: "chest"; gold: number; boosters: BoosterId[]; label: string };

export interface PassTier {
  tier: number;
  xpReq: number;
  free: PassReward;
  premium: PassReward;
}

export const PASS_XP_PER_TIER = 50;
export const PASS_TIERS: PassTier[] = Array.from({ length: 24 }, (_, idx) => {
  const tier = idx + 1;
  const xpReq = tier * PASS_XP_PER_TIER;
  const freePool: PassReward[] = [
    { kind: "gold", amount: 75 + tier * 10, label: `${75 + tier * 10} Gold` },
    { kind: "booster", id: "hammer", count: 1, label: "1x Hammer" },
    { kind: "lives", minutes: 15, label: "15m Inf. Lives" },
    { kind: "booster", id: "swap", count: 1, label: "1x Free Swap" },
    { kind: "chest", gold: 200 + tier * 10, boosters: ["startLine", "shuffle"], label: "Arcane Chest" },
    { kind: "booster", id: "extraMoves", count: 1, label: "1x +3 Moves" },
  ];
  const premPool: PassReward[] = [
    { kind: "gold", amount: 200 + tier * 20, label: `${200 + tier * 20} Gold` },
    { kind: "booster", id: "hammer", count: 2, label: "2x Hammer" },
    { kind: "lives", minutes: 30, label: "30m Inf. Lives" },
    { kind: "booster", id: "startBomb", count: 2, label: "2x Bomb Start" },
    { kind: "chest", gold: 450 + tier * 25, boosters: ["hammer", "swap", "startLine"], label: "Royal Chest" },
    { kind: "booster", id: "shuffle", count: 2, label: "2x Shuffle" },
  ];
  const free = tier === 24
    ? { kind: "chest" as const, gold: 800, boosters: ["hammer", "swap", "shuffle"] as BoosterId[], label: "Grand Chest" }
    : freePool[idx % freePool.length];
  const premium = tier === 24
    ? { kind: "chest" as const, gold: 2500, boosters: ["hammer", "swap", "shuffle", "startLine", "startBomb", "extraMoves"] as BoosterId[], label: "Arcane Vault" }
    : premPool[idx % premPool.length];
  return { tier, xpReq, free, premium };
});

const PASS_KEY = "hexbound.pass.v1";
interface PassState { claimedFree: number[]; claimedPrem: number[]; }
function readPass(): PassState {
  try {
    const raw = previewItem(PASS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        claimedFree: Array.isArray(p.claimedFree) ? p.claimedFree : [],
        claimedPrem: Array.isArray(p.claimedPrem) ? p.claimedPrem : [],
      };
    }
  } catch { /* ignore */ }
  return { claimedFree: [], claimedPrem: [] };
}
function writePass(s: PassState) {
  if (writePreviewItem(PASS_KEY, JSON.stringify(s))) return;
  try { localStorage.setItem(PASS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function currentPassTier(): number {
  return Math.min(PASS_TIERS.length, Math.floor(economy.pass.xp() / PASS_XP_PER_TIER));
}

export function isClaimed(tier: number, track: "free" | "premium"): boolean {
  const s = readPass();
  return track === "free" ? s.claimedFree.includes(tier) : s.claimedPrem.includes(tier);
}

export function canClaimPass(tier: number, track: "free" | "premium"): boolean {
  if (tier < 1 || tier > currentPassTier()) return false;
  if (track === "premium" && !economy.pass.premium()) return false;
  return !isClaimed(tier, track);
}

export function unclaimedPassCount(): number {
  const cur = currentPassTier();
  const prem = economy.pass.premium();
  const s = readPass();
  let n = 0;
  for (let t = 1; t <= cur; t++) {
    if (!s.claimedFree.includes(t)) n++;
    if (prem && !s.claimedPrem.includes(t)) n++;
  }
  return n;
}

export function claimPassReward(tier: number, track: "free" | "premium"): PassReward | null {
  if (!canClaimPass(tier, track)) return null;
  const def = PASS_TIERS[tier - 1];
  const reward = track === "free" ? def.free : def.premium;
  const s = readPass();
  if (track === "free") s.claimedFree.push(tier); else s.claimedPrem.push(tier);
  writePass(s);

  if (reward.kind === "gold") {
    save.gold += reward.amount; persist();
  } else if (reward.kind === "booster") {
    economy.boosters.grant(reward.id, reward.count, "pass:" + tier);
  } else if (reward.kind === "lives") {
    grantUnlimitedLives(reward.minutes);
  } else if (reward.kind === "chest") {
    save.gold += reward.gold; persist();
    for (const b of reward.boosters) economy.boosters.grant(b, 1, "pass_chest:" + tier);
  }
  return reward;
}
