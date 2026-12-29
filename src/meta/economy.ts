/**
 * Monetization seams (NOT shown in the UI yet).
 *
 * Everything the game will eventually sell or reward goes through these interfaces, so a shop,
 * rewarded ads, or a season pass can be plugged in at launch without touching gameplay code.
 * Today every provider is a local no-op and all feature flags are off.
 */
export type CurrencyId = "coins" | "gems";
export type BoosterId = "hammer" | "swap" | "shuffle" | "extraMoves" | "startLine" | "startBomb" | "heroCharge";

export interface Wallet {
  balance(id: CurrencyId): number;
  add(id: CurrencyId, amount: number, reason: string): void;
  spend(id: CurrencyId, amount: number, reason: string): boolean;
}
export interface BoosterInventory {
  count(id: BoosterId): number;
  grant(id: BoosterId, n: number, source: string): void;
  consume(id: BoosterId): boolean;
}
export interface StoreProduct { id: string; title: string; kind: "consumable" | "non_consumable" | "subscription"; price?: string; grants: Partial<Record<CurrencyId | BoosterId, number>>; }
export interface PurchaseResult { ok: boolean; productId: string; error?: string; }
/** Wrap StoreKit (via a Capacitor plugin such as RevenueCat) here at launch. */
export interface StoreProvider { init(): Promise<void>; products(): Promise<StoreProduct[]>; purchase(productId: string): Promise<PurchaseResult>; restore(): Promise<PurchaseResult[]>; }
/** Wrap a rewarded-video SDK here at launch. */
export interface AdProvider { rewardedReady(placement: string): boolean; showRewarded(placement: string): Promise<boolean>; }
/** Season / battle pass progression. */
export interface PassProvider { xp(): number; addXp(n: number, reason: string): void; premium(): boolean; }

import { mirrorEconomy, previewItem, writePreviewItem } from "./save";
const LS = "hexbound.economy.v1";
type Store = { currency: Record<string, number>; boosters: Record<string, number>; passXp: number };
function read(): Store { try { return { currency: {}, boosters: {}, passXp: 0, ...JSON.parse(previewItem(LS) || "{}") }; } catch { return { currency: {}, boosters: {}, passXp: 0 }; } }
function write(s: Store) { if (writePreviewItem(LS, JSON.stringify(s))) return; try { localStorage.setItem(LS, JSON.stringify(s)); } catch { /* ignore */ } mirrorEconomy(); }

class LocalWallet implements Wallet {
  balance(id: CurrencyId) { return read().currency[id] ?? 0; }
  add(id: CurrencyId, amount: number, _reason: string) { const s = read(); s.currency[id] = (s.currency[id] ?? 0) + amount; write(s); }
  spend(id: CurrencyId, amount: number, _reason: string) { const s = read(); if ((s.currency[id] ?? 0) < amount) return false; s.currency[id] -= amount; write(s); return true; }
}
class LocalBoosters implements BoosterInventory {
  count(id: BoosterId) { return read().boosters[id] ?? 0; }
  grant(id: BoosterId, n: number, _source: string) { const s = read(); s.boosters[id] = (s.boosters[id] ?? 0) + n; write(s); }
  consume(id: BoosterId) { const s = read(); if ((s.boosters[id] ?? 0) <= 0) return false; s.boosters[id]--; write(s); return true; }
}
class NullStore implements StoreProvider {
  async init() {}
  async products() { return []; }
  async purchase(productId: string) { return { ok: false, productId, error: "store disabled" }; }
  async restore() { return []; }
}
class NullAds implements AdProvider { rewardedReady() { return false; } async showRewarded() { return false; } }
class LocalPass implements PassProvider {
  xp() { return read().passXp; }
  addXp(n: number) { const s = read(); s.passXp += n; write(s); }
  premium() {
    try {
      const raw = localStorage.getItem("hexbound.entitlements.v1");
      if (!raw) return false;
      const ent = JSON.parse(raw);
      return Array.isArray(ent?.owned) && ent.owned.includes("com.hexbound.arcanematch.arcane_pass");
    } catch { return false; }
  }
}

export const economy = {
  // boosters are earned in play (star chests, daily challenge); none are sold yet
  features: { shop: true, ads: true, pass: true, boosters: true },
  wallet: new LocalWallet() as Wallet,
  boosters: new LocalBoosters() as BoosterInventory,
  store: new NullStore() as StoreProvider,
  ads: new NullAds() as AdProvider,
  pass: new LocalPass() as PassProvider,
};

/** Analytics-style hooks the gameplay already calls; later they can award currency/pass XP. */
export const hooks = {
  levelStart(_id: number) {},
  levelWin(id: number, stars: number) { economy.pass.addXp(10 + stars * 5, "level:" + id); },
  levelLose(_id: number) {},
  /** Called when a player runs out of moves: the place to offer "+5 moves" (ad or gems) at launch. */
  canOfferContinue(): boolean { return economy.features.ads || economy.features.shop; },
};
