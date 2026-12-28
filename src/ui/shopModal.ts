// v0.9.0: Royal Match style Shop modal — Bundles, Gold Packs, Booster Packs (for Gold), and Restore Purchases.
import Phaser from "phaser";
import { text, goldText } from "./view";
import { alignInk, inkHeight, inkWidth, modalWell } from "./textAlign";
import { button, modal, GOLD, ensureCoin } from "./widgets";
import { StoreService, STORE_PRODUCTS, GOLD_BOOSTER_OFFERS } from "../services/store";
import { save } from "../meta/save";
import { sfx } from "../audio/sfx";

interface Opts { yOff?: number; depth?: number; tab?: "bundles" | "gold" | "boosters"; onClose?: () => void; onChanged?: () => void; }

export function openShopModal(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(366, W - 20), ph = Math.min(680, H - 36);
  const m = modal(scene, W, H, pw, ph);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0;
  c.setDepth(o.depth ?? 130);
  ensureCoin(scene);

  const tab: "bundles" | "gold" | "boosters" = o.tab ?? "bundles";

  const well = modalWell(py, pw, ph);
  const title = alignInk(goldText(text(scene, W / 2, 0, "Arcane Shop", 25, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  title.setY(well.top + 9 + inkHeight(title) / 2);
  c.add(title);
  const pillY = well.top + 9 + inkHeight(title) + 12 + 14;

  // Gold balance pill centered under title
  const gp = scene.add.graphics();
  gp.fillStyle(0x140a24, 0.92).fillRoundedRect(W / 2 - 70, pillY - 14, 140, 28, 14);
  gp.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(W / 2 - 70, pillY - 14, 140, 28, 14);
  const goldTxt = alignInk(text(scene, 0, pillY, save.gold.toLocaleString() + " GOLD", 13.5, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 2 }));
  if (goldTxt.width > 94) goldTxt.setScale(94 / goldTxt.width);
  const goldGroupW = 19 + 6 + inkWidth(goldTxt);
  const coin = scene.add.image(W / 2 - goldGroupW / 2 + 9.5, pillY, "coin_ui").setDisplaySize(19, 19);
  goldTxt.setX(W / 2 - goldGroupW / 2 + 25 + inkWidth(goldTxt) / 2);
  c.add([gp, coin, goldTxt]);

  // 3 clean centered tabs
  const tabs: { id: "bundles" | "gold" | "boosters"; label: string }[] = [
    { id: "bundles", label: "BUNDLES" },
    { id: "gold", label: "GOLD" },
    { id: "boosters", label: "BOOSTERS" },
  ];
  const tw = Math.floor((pw - 72 - 12) / 3);
  const tabY = pillY + 14 + 12 + 18;
  tabs.forEach((t, i) => {
    const tx = W / 2 + (i - 1) * (tw + 6);
    const active = tab === t.id;
    const tb = button(scene, tx, tabY, tw, 36, t.label, () => {
      if (tab === t.id) return;
      m.close(() => openShopModal(scene, W, H, { ...o, tab: t.id }));
    }, active ? "gold" : "purple", 13.5);
    if (!active) tb.setAlpha(0.75);
    c.add(tb);
  });

  // Status banner
  const bottomY = well.bottom - 13 - 19;
  const statusTxt = text(scene, W / 2, bottomY - 19 - 12, "", 11, { fontStyle: "900", color: "#9dffb0", stroke: "#000", strokeThickness: 2 });
  c.add(statusTxt);

  const cardW = pw - 76;
  const listTop = tabY + 18 + 22;
  const listBottom = bottomY - 19 - 24;
  const gap = 18;
  const cardH = Math.min(100, Math.floor((listBottom - listTop - 3 * gap) / 4));

  const drawRow = (idx: number, title: string, sub: string, btnLabel: string, badge: string | undefined, owned: boolean, kind: "gold" | "purple", onBuy: () => void) => {
    const rowGap = Math.max(gap, (listBottom - listTop - 4 * cardH) / 3);
    const ry = listTop + idx * (cardH + rowGap);
    const g = scene.add.graphics();
    g.fillStyle(0x160c29, 0.94).fillRoundedRect(W / 2 - cardW / 2, ry, cardW, cardH, 12);
    g.lineStyle(1.6, badge ? 0xffe08a : GOLD, 0.9).strokeRoundedRect(W / 2 - cardW / 2, ry, cardW, cardH, 12);
    c.add(g);

    const leftX = W / 2 - cardW / 2 + 14;
    const btnW = 76;
    const fullW = cardW - 28;
    const textMaxW = fullW - btnW - 10;

    if (badge) {
      const bt0 = text(scene, 0, 0, badge, 10, { fontStyle: "900", color: "#ffffff", stroke: "#2a0610", strokeThickness: 2 });
      const bw = Math.max(74, bt0.width + 22), bhh = 18;
      bt0.destroy();
      const bg = scene.add.graphics();
      bg.fillStyle(0xd93b5b, 1).fillRoundedRect(leftX, ry - bhh / 2, bw, bhh, bhh / 2);
      bg.lineStyle(1.2, 0xffe08a, 1).strokeRoundedRect(leftX, ry - bhh / 2, bw, bhh, bhh / 2);
      const bt = text(scene, leftX + bw / 2, ry, badge, 10, { fontStyle: "900", color: "#ffffff", stroke: "#2a0610", strokeThickness: 2 });
      c.add([bg, bt]);
    }

    const tt = goldText(text(scene, leftX, 0, title, 15.5, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
    if (tt.width > textMaxW) tt.setScale(textMaxW / tt.width);
    const subLine = sub.replace(/\s*\n\s*/g, "  ·  ");
    const st = text(scene, leftX, 0, subLine, 12, { fontStyle: "700", color: "#e4dcf4", stroke: "#000", strokeThickness: 2, wordWrap: { width: fullW }, lineSpacing: 2 }).setOrigin(0, 0.5);
    alignInk(tt); alignInk(st);
    let btnH = Math.min(32, Math.max(26, cardH * 0.36));
    const available = cardH - (badge ? 9 : 0) - 16;
    let innerGap = 6;
    if (btnH + innerGap + inkHeight(st) > available) {
      btnH = Math.max(inkHeight(tt), 24);
      innerGap = 4;
      const remaining = Math.max(8, available - btnH - innerGap);
      if (inkHeight(st) > remaining) st.setScale(remaining / inkHeight(st));
    }
    const subH = inkHeight(st);
    const blockH = btnH + innerGap + subH;
    const areaTop = ry + (badge ? 9 : 0), areaBottom = ry + cardH;
    const top0 = (areaTop + areaBottom) / 2 - blockH / 2;
    tt.setY(top0 + btnH / 2);
    st.setY(top0 + btnH + innerGap + subH / 2);
    c.add([tt, st]);

    const buyBtn = button(scene, W / 2 + cardW / 2 - btnW / 2 - 14, top0 + btnH / 2, btnW, btnH, owned ? "OWNED" : btnLabel, () => {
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
  const restoreBtn = button(scene, W / 2 - 60, bottomY, 108, 38, "RESTORE", () => {
    StoreService.restorePurchases().then((res) => {
      statusTxt.setText(res.message).setColor(res.ok ? "#9dffb0" : "#ff9b9b");
      if (statusTxt.width > pw - 76) statusTxt.setScale((pw - 76) / statusTxt.width);
      o.onChanged?.();
    });
  }, "purple", 13);
  const closeBtn = button(scene, W / 2 + 60, bottomY, 108, 38, "CLOSE", () => m.close(o.onClose), "gold", 14);
  c.add([restoreBtn, closeBtn]);
  void px;
  return m;
}
