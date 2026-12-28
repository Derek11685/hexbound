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
  details?: string;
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

const productId = (name: string) => "com.hexbound.arcanematch." + name;

/** Gold pack bonus relative to the $0.99 entry pack, calculated from catalog prices. */
function goldPack(id: string, title: string, price: string, gold: number, badge?: string): StoreProduct {
  const bonus = Math.round((gold / (600 * Number(price.slice(1)) / 0.99) - 1) * 100);
  return {
    id: productId(id), title, price, badge, kind: "consumable",
    subtitle: gold.toLocaleString("en-US") + " Gold" + (bonus > 0 ? "  ·  +" + bonus + "% Bonus Gold" : ""),
    grant: { gold },
  };
}

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    id: productId("starter_pack"),
    title: "Starter Pack",
    subtitle: "1,000 Gold · 6 Boosters · 30m Unlimited Lives",
    details: "1,000 Gold\n1x each of 6 boosters\n30 minutes of unlimited lives",
    price: "$1.99",
    badge: "ONE TIME",
    kind: "non_consumable",
    oneTime: true,
    grant: {
      gold: 1000,
      boosters: { hammer: 1, swap: 1, shuffle: 1, startLine: 1, startBomb: 1, extraMoves: 1 },
      unlimitedMinutes: 30,
    },
  },
  {
    id: productId("arcane_pass"),
    title: "Arcane Pass",
    subtitle: "Premium rewards across 24 tiers",
    price: "$4.99",
    badge: "SEASON",
    kind: "season_pass",
    oneTime: true,
    grant: { arcanePass: true },
  },
  {
    id: productId("chapter_bundle"),
    title: "Chapter Bundle",
    subtitle: "1,800 Gold · 6 Boosters · 1h Unlimited",
    details: "1,800 Gold\n2x Hammer, 2x Free Swap, 2x Shuffle\n1 hour of unlimited lives",
    price: "$4.99",
    badge: "POPULAR",
    kind: "consumable",
    grant: {
      gold: 1800,
      boosters: { hammer: 2, swap: 2, shuffle: 2 },
      unlimitedMinutes: 60,
    },
  },
  {
    id: productId("booster_bundle"),
    title: "Booster Bundle",
    subtitle: "2x each of 6 boosters (12 total)",
    price: "$2.99",
    kind: "consumable",
    grant: {
      boosters: { hammer: 2, swap: 2, shuffle: 2, startLine: 2, startBomb: 2, extraMoves: 2 },
    },
  },
  {
    id: productId("unlimited_lives_30m"),
    title: "30 Min Unlimited",
    subtitle: "30 minutes · Adds to active time",
    price: "$0.99",
    kind: "consumable",
    grant: { unlimitedMinutes: 30 },
  },
  {
    id: productId("unlimited_lives_1h"),
    title: "1 Hr Unlimited",
    subtitle: "1 hour · Adds to active time",
    price: "$1.99",
    kind: "consumable",
    grant: { unlimitedMinutes: 60 },
  },
  {
    id: productId("unlimited_lives_2h"),
    title: "2 Hr Unlimited",
    subtitle: "2 hours · Adds to active time",
    price: "$2.99",
    badge: "BEST VALUE",
    kind: "consumable",
    grant: { unlimitedMinutes: 120 },
  },
  // Existing gold product IDs are retained for store compatibility.
  goldPack("gold_500", "Pouch of Gold", "$0.99", 600),
  goldPack("gold_1500", "Chest of Gold", "$2.99", 2000),
  goldPack("gold_4000", "Royal Vault", "$4.99", 3650, "POPULAR"),
  goldPack("gold_10000", "Dragon's Hoard", "$9.99", 7850, "BEST VALUE"),
];

export interface GoldBoosterOffer {
  id: string;
  title: string;
  subtitle: string;
  details?: string;
  goldCost: number;
  boosters: Partial<Record<BoosterId, number>>;
}

export const GOLD_BOOSTER_OFFERS: GoldBoosterOffer[] = [
  { id: "pack_hammer", title: "3x Hammer", subtitle: "Smash any tile on the board", goldCost: 450, boosters: { hammer: 3 } },
  { id: "pack_swap", title: "3x Free Swap", subtitle: "Swap any two gems freely", goldCost: 400, boosters: { swap: 3 } },
  { id: "pack_shuffle", title: "3x Shuffle", subtitle: "Reshuffle the board anytime", goldCost: 300, boosters: { shuffle: 3 } },
  { id: "pack_pre", title: "Pre-Game Bundle", subtitle: "2x Line, 2x Bomb, 2x +3 Moves", goldCost: 750, boosters: { startLine: 2, startBomb: 2, extraMoves: 2 } },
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
      const sub = alignInk(text(scene, W / 2, 0, prod.details ?? prod.subtitle, 13, {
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
