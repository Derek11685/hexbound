// v0.9.0: Royal Match style Shop modal — Bundles, Gold Packs, Booster Packs (for Gold), and Restore Purchases.
import Phaser from "phaser";
import { text, goldText } from "./view";
import { button, modal, GOLD, ensureCoin } from "./widgets";
import { StoreService, STORE_PRODUCTS, GOLD_BOOSTER_OFFERS } from "../services/store";
import { save } from "../meta/save";
import { sfx } from "../audio/sfx";

interface Opts { yOff?: number; depth?: number; tab?: "bundles" | "gold" | "boosters"; onClose?: () => void; onChanged?: () => void; }

export function openShopModal(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(352, W - 20), ph = Math.min(540, H - 48);
  const m = modal(scene, W, H, pw, ph);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0;
  c.setDepth(o.depth ?? 130);
  ensureCoin(scene);

  const tab: "bundles" | "gold" | "boosters" = o.tab ?? "bundles";

  c.add(goldText(text(scene, W / 2, py + 32, "Arcane Shop", 24, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));

  // Gold balance pill centered under title
  const gp = scene.add.graphics();
  gp.fillStyle(0x140a24, 0.92).fillRoundedRect(W / 2 - 66, py + 52, 132, 26, 13);
  gp.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(W / 2 - 66, py + 52, 132, 26, 13);
  const coin = scene.add.image(W / 2 - 48, py + 65, "coin_ui").setDisplaySize(18, 18);
  const goldTxt = text(scene, W / 2 + 6, py + 65, save.gold.toLocaleString() + " GOLD", 12, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 2 });
  if (goldTxt.width > 94) goldTxt.setScale(94 / goldTxt.width);
  c.add([gp, coin, goldTxt]);

  // 3 clean centered tabs
  const tabs: { id: "bundles" | "gold" | "boosters"; label: string }[] = [
    { id: "bundles", label: "BUNDLES" },
    { id: "gold", label: "GOLD" },
    { id: "boosters", label: "BOOSTERS" },
  ];
  const tw = Math.floor((pw - 44) / 3);
  const tabY = py + 102;
  tabs.forEach((t, i) => {
    const tx = W / 2 + (i - 1) * (tw + 6);
    const active = tab === t.id;
    const tb = button(scene, tx, tabY, tw, 34, t.label, () => {
      if (tab === t.id) return;
      m.close(() => openShopModal(scene, W, H, { ...o, tab: t.id }));
    }, active ? "gold" : "purple", 12);
    if (!active) tb.setAlpha(0.75);
    c.add(tb);
  });

  // Status banner
  const statusTxt = text(scene, W / 2, py + ph - 78, "", 11, { fontStyle: "900", color: "#9dffb0", stroke: "#000", strokeThickness: 2 });
  c.add(statusTxt);

  const cardW = pw - 36;
  const listTop = py + 130;
  const listBottom = py + ph - 94;
  const cardH = Math.min(72, Math.floor((listBottom - listTop - 18) / 4));
  const gap = 8;

  const drawRow = (idx: number, title: string, sub: string, btnLabel: string, badge: string | undefined, owned: boolean, kind: "gold" | "purple", onBuy: () => void) => {
    const ry = listTop + idx * (cardH + gap);
    const g = scene.add.graphics();
    g.fillStyle(0x160c29, 0.94).fillRoundedRect(W / 2 - cardW / 2, ry, cardW, cardH, 12);
    g.lineStyle(1.6, badge ? 0xffe08a : GOLD, 0.9).strokeRoundedRect(W / 2 - cardW / 2, ry, cardW, cardH, 12);
    c.add(g);

    const leftX = W / 2 - cardW / 2 + 12;
    const btnW = 92;
    const textMaxW = cardW - btnW - 30;

    if (badge) {
      const bw = 72;
      const bg = scene.add.graphics();
      bg.fillStyle(0xd93b5b, 1).fillRoundedRect(leftX, ry - 8, bw, 16, 8);
      bg.lineStyle(1, 0xffe08a, 1).strokeRoundedRect(leftX, ry - 8, bw, 16, 8);
      const bt = text(scene, leftX + bw / 2, ry, badge, 8.5, { fontStyle: "900", color: "#ffffff", stroke: "#2a0610", strokeThickness: 2 });
      if (bt.width > bw - 8) bt.setScale((bw - 8) / bt.width);
      c.add([bg, bt]);
    }

    const tt = goldText(text(scene, leftX, ry + cardH * 0.36, title, 14, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
    if (tt.width > textMaxW) tt.setScale(textMaxW / tt.width);
    const st = text(scene, leftX, ry + cardH * 0.72, sub, 10.5, { color: "#dcd0f0", stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
    if (st.width > textMaxW) st.setScale(textMaxW / st.width);
    c.add([tt, st]);

    const buyBtn = button(scene, W / 2 + cardW / 2 - btnW / 2 - 10, ry + cardH / 2, btnW, 36, owned ? "OWNED" : btnLabel, () => {
      if (owned) return;
      onBuy();
    }, owned ? "purple" : kind, 12.5);
    if (owned) buyBtn.setAlpha(0.55);
    c.add(buyBtn);
  };

  if (tab === "bundles") {
    const ids = [
      "com.hexbound.arcanematch.starter_pack",
      "com.hexbound.arcanematch.arcane_pass",
      "com.hexbound.arcanematch.chapter_bundle",
      "com.hexbound.arcanematch.unlimited_lives_24h",
    ];
    ids.forEach((id, i) => {
      const p = STORE_PRODUCTS.find((x) => x.id === id)!;
      const owned = !!p.oneTime && StoreService.hasEntitlement(p.id);
      drawRow(i, p.title, p.subtitle, p.price, p.badge, owned, "gold", () => {
        StoreService.purchase(scene, p.id, { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((res) => {
          if (res.ok) {
            o.onChanged?.();
            m.close(() => openShopModal(scene, W, H, { ...o, tab }));
          }
        });
      });
    });
  } else if (tab === "gold") {
    const ids = [
      "com.hexbound.arcanematch.gold_500",
      "com.hexbound.arcanematch.gold_1500",
      "com.hexbound.arcanematch.gold_4000",
      "com.hexbound.arcanematch.gold_10000",
    ];
    ids.forEach((id, i) => {
      const p = STORE_PRODUCTS.find((x) => x.id === id)!;
      drawRow(i, p.title, p.subtitle, p.price, p.badge, false, "gold", () => {
        StoreService.purchase(scene, p.id, { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((res) => {
          if (res.ok) {
            o.onChanged?.();
            m.close(() => openShopModal(scene, W, H, { ...o, tab }));
          }
        });
      });
    });
  } else {
    GOLD_BOOSTER_OFFERS.forEach((offer, i) => {
      drawRow(i, offer.title, offer.subtitle, offer.goldCost + " G", undefined, false, "gold", () => {
        if (StoreService.buyGoldBoosterOffer(offer.id)) {
          o.onChanged?.();
          m.close(() => openShopModal(scene, W, H, { ...o, tab }));
        } else {
          sfx.invalid();
          statusTxt.setText("Not enough gold!").setColor("#ff9b9b");
        }
      });
    });
  }

  // Bottom row: Restore Purchases (Apple requirement) + Close
  const restoreBtn = button(scene, W / 2 - 76, py + ph - 38, 152, 38, "RESTORE", () => {
    StoreService.restorePurchases().then((res) => {
      statusTxt.setText(res.message).setColor(res.ok ? "#9dffb0" : "#ff9b9b");
      if (statusTxt.width > pw - 40) statusTxt.setScale((pw - 40) / statusTxt.width);
      o.onChanged?.();
    });
  }, "purple", 13);
  const closeBtn = button(scene, W / 2 + 76, py + ph - 38, 132, 38, "CLOSE", () => m.close(o.onClose), "gold", 14);
  c.add([restoreBtn, closeBtn]);
  void px;
  return m;
}
