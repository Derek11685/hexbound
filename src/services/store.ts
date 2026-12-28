// v0.9.0: Royal Match monetization store service (Capacitor / StoreKit 2 / RevenueCat ready + PWA Sandbox confirmation).
import Phaser from "phaser";
import { save, persist } from "../meta/save";
import { economy, BoosterId } from "../meta/economy";
import { grantUnlimitedLives, refillLives } from "../meta/lives";
import { text, goldText, DW, ZOOM } from "../ui/view";
import { alignInk, inkHeight, stackRows } from "../ui/textAlign";
import { button, modal, GOLD } from "../ui/widgets";
import { sfx } from "../audio/sfx";

export type ProductKind = "consumable" | "non_consumable" | "season_pass";

export interface StoreProduct {
  id: string;
  title: string;
  subtitle: string;
  price: string;
  badge?: string;
  kind: ProductKind;
  oneTime?: boolean;
  grant: {
    gold?: number;
    boosters?: Partial<Record<BoosterId, number>>;
    unlimitedMinutes?: number;
    refillLives?: boolean;
    arcanePass?: boolean;
  };
}

export interface PurchaseReceipt {
  productId: string;
  transactionId: string;
  purchasedAt: number;
  platform: "storekit2" | "revenuecat" | "pwa_sandbox";
}

/** Native StoreKit 2 / RevenueCat bridge interface for Capacitor iOS builds. */
export interface NativeStoreAdapter {
  isAvailable(): boolean;
  fetchProducts(ids: string[]): Promise<{ id: string; price: string }[]>;
  purchase(productId: string): Promise<{ ok: boolean; transactionId?: string; error?: string }>;
  restore(): Promise<{ ok: boolean; productIds: string[]; error?: string }>;
}

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    id: "com.hexbound.arcanematch.starter_pack",
    title: "Starter Pack",
    subtitle: "1,000 Gold · 2x Every Booster · 2h Inf. Lives",
    price: "$1.99",
    badge: "BEST VALUE",
    kind: "non_consumable",
    oneTime: true,
    grant: {
      gold: 1000,
      boosters: { hammer: 2, swap: 2, shuffle: 2, startLine: 2, startBomb: 2, extraMoves: 2 },
      unlimitedMinutes: 120,
    },
  },
  {
    id: "com.hexbound.arcanematch.arcane_pass",
    title: "Arcane Pass",
    subtitle: "Unlock Premium Track\n24 tiers of rewards",
    price: "$4.99",
    badge: "SEASON",
    kind: "season_pass",
    oneTime: true,
    grant: { arcanePass: true },
  },
  {
    id: "com.hexbound.arcanematch.chapter_bundle",
    title: "Chapter Bundle",
    subtitle: "1,200 Gold · 3x Boosters\n3h Unlimited Lives",
    price: "$2.99",
    badge: "POPULAR",
    kind: "consumable",
    grant: {
      gold: 1200,
      boosters: { hammer: 3, swap: 3, shuffle: 3 },
      unlimitedMinutes: 180,
    },
  },
  {
    id: "com.hexbound.arcanematch.unlimited_lives_24h",
    title: "24h Unlimited Lives",
    subtitle: "Play nonstop for 24 hours!",
    price: "$1.99",
    badge: "NO WAIT",
    kind: "consumable",
    grant: { unlimitedMinutes: 24 * 60, refillLives: true },
  },
  {
    id: "com.hexbound.arcanematch.gold_500",
    title: "Pouch of Gold",
    subtitle: "500 Gold",
    price: "$0.99",
    kind: "consumable",
    grant: { gold: 500 },
  },
  {
    id: "com.hexbound.arcanematch.gold_1500",
    title: "Chest of Gold",
    subtitle: "1,500 Gold (+10% Bonus)",
    price: "$2.99",
    kind: "consumable",
    grant: { gold: 1500 },
  },
  {
    id: "com.hexbound.arcanematch.gold_4000",
    title: "Royal Vault",
    subtitle: "4,000 Gold (+25% Bonus)",
    price: "$6.99",
    badge: "SAVE 25%",
    kind: "consumable",
    grant: { gold: 4000 },
  },
  {
    id: "com.hexbound.arcanematch.gold_10000",
    title: "Dragon's Hoard",
    subtitle: "10,000 Gold (+40% Bonus)",
    price: "$14.99",
    badge: "MAX VALUE",
    kind: "consumable",
    grant: { gold: 10000 },
  },
];

export interface GoldBoosterOffer {
  id: string;
  title: string;
  subtitle: string;
  goldCost: number;
  boosters: Partial<Record<BoosterId, number>>;
}

export const GOLD_BOOSTER_OFFERS: GoldBoosterOffer[] = [
  { id: "pack_hammer", title: "3x Hammer", subtitle: "Smash any tile on the board", goldCost: 250, boosters: { hammer: 3 } },
  { id: "pack_swap", title: "3x Free Swap", subtitle: "Swap any two gems freely", goldCost: 250, boosters: { swap: 3 } },
  { id: "pack_shuffle", title: "3x Shuffle", subtitle: "Reshuffle the board anytime", goldCost: 200, boosters: { shuffle: 3 } },
  { id: "pack_pre", title: "Pre-Game Bundle", subtitle: "2x Line, 2x Bomb, 2x +3 Moves", goldCost: 400, boosters: { startLine: 2, startBomb: 2, extraMoves: 2 } },
];

const ENT_KEY = "hexbound.entitlements.v1";
interface EntitlementState {
  owned: string[];
  receipts: PurchaseReceipt[];
}

function readEnt(): EntitlementState {
  try {
    const raw = localStorage.getItem(ENT_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        owned: Array.isArray(p.owned) ? p.owned : [],
        receipts: Array.isArray(p.receipts) ? p.receipts : [],
      };
    }
  } catch { /* ignore */ }
  return { owned: [], receipts: [] };
}

function writeEnt(s: EntitlementState) {
  try { localStorage.setItem(ENT_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

/** Auto-detected Capacitor StoreKit 2 / RevenueCat bridge (if running inside native iOS app). */
function detectNativeAdapter(): NativeStoreAdapter | null {
  const cap = (window as any)?.Capacitor?.Plugins;
  const plugin = cap?.StoreKit ?? cap?.Purchases ?? cap?.InAppPurchase;
  if (!plugin) return null;
  return {
    isAvailable: () => true,
    fetchProducts: async (ids) => (await plugin.getProducts?.({ productIds: ids }))?.products ?? [],
    purchase: async (productId) => {
      try {
        const res = await plugin.purchase({ productId });
        return { ok: !!res?.ok || !!res?.transactionId, transactionId: res?.transactionId };
      } catch (e: any) {
        return { ok: false, error: String(e?.message ?? e) };
      }
    },
    restore: async () => {
      try {
        const res = await plugin.restorePurchases();
        return { ok: true, productIds: Array.isArray(res?.productIds) ? res.productIds : [] };
      } catch (e: any) {
        return { ok: false, productIds: [], error: String(e?.message ?? e) };
      }
    },
  };
}

class StoreServiceImpl {
  private native: NativeStoreAdapter | null = null;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    this.native = detectNativeAdapter();
    if (this.native?.isAvailable()) {
      try {
        const live = await this.native.fetchProducts(STORE_PRODUCTS.map((p) => p.id));
        for (const lp of live) {
          const local = STORE_PRODUCTS.find((x) => x.id === lp.id);
          if (local && lp.price) local.price = lp.price;
        }
      } catch { /* fallback to catalog prices */ }
    }
  }

  getProducts(): StoreProduct[] {
    return STORE_PRODUCTS;
  }

  getProduct(id: string): StoreProduct | undefined {
    return STORE_PRODUCTS.find((p) => p.id === id);
  }

  hasEntitlement(productId: string): boolean {
    return readEnt().owned.includes(productId);
  }

  hasArcanePass(): boolean {
    return this.hasEntitlement("com.hexbound.arcanematch.arcane_pass");
  }

  hasStarterPack(): boolean {
    return this.hasEntitlement("com.hexbound.arcanematch.starter_pack");
  }

  private applyGrant(p: StoreProduct, receipt: PurchaseReceipt) {
    const ent = readEnt();
    if ((p.oneTime || p.kind !== "consumable") && !ent.owned.includes(p.id)) {
      ent.owned.push(p.id);
    }
    ent.receipts.push(receipt);
    writeEnt(ent);

    if (p.grant.gold) { save.gold += p.grant.gold; persist(); }
    if (p.grant.boosters) {
      for (const [bid, count] of Object.entries(p.grant.boosters)) {
        if (count && count > 0) economy.boosters.grant(bid as BoosterId, count, "iap:" + p.id);
      }
    }
    if (p.grant.unlimitedMinutes) grantUnlimitedLives(p.grant.unlimitedMinutes);
    if (p.grant.refillLives) refillLives();
  }

  /** Purchase with native StoreKit 2 when in Capacitor iOS, or polished PWA Sandbox Confirmation modal in web/PWA. */
  purchase(scene: Phaser.Scene, productId: string, opts: { yOff?: number; depth?: number } = {}): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> {
    const prod = this.getProduct(productId);
    if (!prod) return Promise.resolve({ ok: false, error: "Unknown product" });
    if (prod.oneTime && this.hasEntitlement(prod.id)) {
      return Promise.resolve({ ok: false, error: "Already owned" });
    }

    if (this.native?.isAvailable()) {
      return this.native.purchase(productId).then((res) => {
        if (res.ok) {
          this.applyGrant(prod, {
            productId: prod.id,
            transactionId: res.transactionId ?? "sk2_" + Date.now(),
            purchasedAt: Date.now(),
            platform: "storekit2",
          });
          sfx.coins();
          return { ok: true };
        }
        return { ok: false, error: res.error ?? "Purchase cancelled" };
      });
    }

    // Polished PWA Sandbox Confirmation Modal so Derek can test every purchase on iPhone
    return new Promise((resolve) => {
      const view = (scene as Phaser.Scene & { v?: { W: number; H: number } }).v;
      const W = view?.W ?? DW, H = view?.H ?? scene.scale.height / ZOOM;
      const pw = Math.min(336, W - 28), ph = 370;
      const m = modal(scene, W, H, pw, ph);
      const { c, py } = m;
      c.y = opts.yOff ?? 0;
      c.setDepth((opts.depth ?? 150) + 20);

      const kicker = alignInk(text(scene, W / 2, 0, "APP STORE SANDBOX", 11, { fontStyle: "900", color: "#9fe3ff", stroke: "#000", strokeThickness: 2 }));
      const title = alignInk(goldText(text(scene, W / 2, 0, prod.title, 22, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
      if (title.width > pw - 96) title.setScale((pw - 96) / title.width);
      const sub = alignInk(text(scene, W / 2, 0, prod.subtitle, 13, {
        color: "#f2e6cc", align: "center", wordWrap: { width: pw - 76 }, stroke: "#000", strokeThickness: 2,
      }));
      const note = alignInk(text(scene, W / 2, 0, "No real charge in PWA sandbox mode", 10, { color: "#b6a4d6" }));
      const rows = stackRows(py, pw, ph, [inkHeight(kicker), inkHeight(title), inkHeight(sub), 32, inkHeight(note), 40], 10);
      kicker.setY(rows[0]); title.setY(rows[1]); sub.setY(rows[2]); note.setY(rows[4]);
      c.add([kicker, title, sub]);

      const pricePill = scene.add.graphics();
      pricePill.fillStyle(0x140a24, 0.92).fillRoundedRect(W / 2 - 58, rows[3] - 16, 116, 32, 16);
      pricePill.lineStyle(2, GOLD, 1).strokeRoundedRect(W / 2 - 58, rows[3] - 16, 116, 32, 16);
      c.add(pricePill);
      c.add(text(scene, W / 2, rows[3], prod.price + " (TEST)", 13, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 2 }));
      c.add(note);

      let done = false;
      c.add(button(scene, W / 2 - 60, rows[5], 110, 40, "CANCEL", () => {
        if (done) return; done = true;
        m.close(() => resolve({ ok: false, cancelled: true }));
      }, "purple", 14));

      c.add(button(scene, W / 2 + 60, rows[5], 110, 40, "CONFIRM", () => {
        if (done) return; done = true;
        this.applyGrant(prod, {
          productId: prod.id,
          transactionId: "sandbox_" + Date.now(),
          purchasedAt: Date.now(),
          platform: "pwa_sandbox",
        });
        sfx.coins();
        m.close(() => resolve({ ok: true }));
      }, "gold", 14));
    });
  }

  buyGoldBoosterOffer(offerId: string): boolean {
    const offer = GOLD_BOOSTER_OFFERS.find((o) => o.id === offerId);
    if (!offer || save.gold < offer.goldCost) return false;
    save.gold -= offer.goldCost;
    persist();
    for (const [bid, count] of Object.entries(offer.boosters)) {
      if (count && count > 0) economy.boosters.grant(bid as BoosterId, count, "shop_gold:" + offer.id);
    }
    sfx.coins();
    return true;
  }

  async restorePurchases(): Promise<{ ok: boolean; restoredCount: number; message: string }> {
    if (this.native?.isAvailable()) {
      const res = await this.native.restore();
      if (!res.ok) return { ok: false, restoredCount: 0, message: res.error ?? "Restore failed" };
      const ent = readEnt();
      let added = 0;
      for (const pid of res.productIds) {
        if (!ent.owned.includes(pid)) { ent.owned.push(pid); added++; }
      }
      writeEnt(ent);
      return { ok: true, restoredCount: ent.owned.length, message: added > 0 ? `Restored ${added} purchase(s)!` : ent.owned.length > 0 ? "All purchases are already active." : "No prior purchases found." };
    }
    const ent = readEnt();
    return {
      ok: true,
      restoredCount: ent.owned.length,
      message: ent.owned.length > 0 ? `Verified ${ent.owned.length} active entitlement(s).` : "No prior non-consumable purchases found.",
    };
  }
}

export const StoreService = new StoreServiceImpl();
