// Arcane Shop — Bundles, Lives, Gold Packs, Booster Packs, and Restore Purchases.
import Phaser from "phaser";
import { text, goldText } from "./view";
import { alignInk, inkHeight, inkWidth, modalWell } from "./textAlign";
import { button, modal, ensureCoin, innerCard } from "./widgets";
import { StoreService, STORE_PRODUCTS, GOLD_BOOSTER_OFFERS } from "../services/store";
import { save } from "../meta/save";
import { buyLifeRefill, getLives, REFILL_GOLD_COST } from "../meta/lives";
import { sfx } from "../audio/sfx";

type Tab = "bundles" | "lives" | "gold" | "boosters";
interface Opts { yOff?: number; depth?: number; tab?: Tab; onClose?: () => void; onChanged?: () => void; }

export function openShopModal(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(366, W - 20), ph = Math.min(680, H - 36);
  const m = modal(scene, W, H, pw, ph);
  const { c, py } = m;
  c.y = o.yOff ?? 0;
  c.setDepth(o.depth ?? 130);
  ensureCoin(scene);

  let tab: Tab = o.tab ?? "bundles";

  const well = modalWell(py, pw, ph);
  const title = alignInk(goldText(text(scene, W / 2, 0, "Arcane Shop", 25, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  title.setY(well.top + 9 + inkHeight(title) / 2);
  c.add(title);
  const pillY = well.top + 9 + inkHeight(title) + 12 + 14;

  const gp = innerCard(scene, W / 2 - 70, pillY - 14, 140, 28, { shape: "pill" });
  const goldTxt = alignInk(text(scene, 0, pillY, save.gold.toLocaleString() + " GOLD", 13.5, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 2 }));
  if (goldTxt.width > 94) goldTxt.setScale(94 / goldTxt.width);
  const goldGroupW = 19 + 6 + inkWidth(goldTxt);
  const coin = scene.add.image(W / 2 - goldGroupW / 2 + 9.5, pillY, "coin_ui").setDisplaySize(19, 19);
  goldTxt.setX(W / 2 - goldGroupW / 2 + 25 + inkWidth(goldTxt) / 2);
  c.add([gp, coin, goldTxt]);

  // Slimmer outer frame frees room: widen the content toward the inner well.
  const cardW = pw - 58;
  const tabs: { id: Tab; label: string }[] = [
    { id: "bundles", label: "BUNDLES" },
    { id: "lives", label: "LIVES" },
    { id: "gold", label: "GOLD" },
    { id: "boosters", label: "BOOSTERS" },
  ];
  // Give the longer labels a little more room while keeping the whole tab strip centered.
  const tabGap = 5;
  const weights = [1.16, 0.84, 0.84, 1.16];
  const availableTabs = cardW - tabGap * 3;
  const tabY = pillY + 14 + 12 + 18;
  const tabBtns: { id: Tab; b: Phaser.GameObjects.Container }[] = [];
  let tx0 = W / 2 - cardW / 2;
  tabs.forEach((t, i) => {
    const tw = availableTabs * weights[i] / 4;
    const cx = tx0 + tw / 2;
    tx0 += tw + tabGap;
    const make = () => {
      const active = tab === t.id;
      const tb = button(scene, cx, tabY, tw, 36, t.label, () => {
        if (tab !== t.id) selectTab(t.id);
      }, active ? "gold" : "purple", 11.5);
      if (!active) tb.setAlpha(0.8);
      c.add(tb);
      return tb;
    };
    tabBtns.push({ id: t.id, b: make() });
    (tabBtns[i] as { id: Tab; b: Phaser.GameObjects.Container; make?: () => Phaser.GameObjects.Container }).make = make;
  });
  const paintTabs = () => tabBtns.forEach((t) => {
    const idx = c.getIndex(t.b);
    t.b.destroy();
    t.b = (t as unknown as { make: () => Phaser.GameObjects.Container }).make();
    c.moveTo(t.b, idx);
  });

  const bottomY = well.bottom - 13 - 19;
  const statusTxt = text(scene, W / 2, bottomY - 19 - 12, "", 11, { fontStyle: "900", color: "#9dffb0", stroke: "#000", strokeThickness: 2 });
  c.add(statusTxt);
  const showStatus = (message: string, ok = false) => {
    statusTxt.setScale(1).setText(message).setColor(ok ? "#9dffb0" : "#ff9b9b");
    if (statusTxt.width > cardW) statusTxt.setScale(cardW / statusTxt.width);
  };

  const listTop = tabY + 18 + 12;
  const listBottom = bottomY - 19 - 24;
  const gap = 10;
  const cardH = Math.min(108, Math.floor((listBottom - listTop - 3 * gap) / 4));
  const rowGap = Math.max(gap, (listBottom - listTop - 4 * cardH) / 3);

  // Tab content lives in its own container so switching tabs (or refreshing after a purchase) swaps only
  // the boxes below the tabs; the modal, backdrop, title, gold pill, tabs and footer stay in place.
  let content = scene.add.container(0, 0);
  c.add(content);

  const drawRow = (idx: number, name: string, sub: string, btnLabel: string, badge: string | undefined, disabled: boolean, onBuy: () => void) => {
    const ry = listTop + idx * (cardH + rowGap);
    const g = innerCard(scene, W / 2 - cardW / 2, ry, cardW, cardH, { tone: badge ? "highlight" : "normal" });
    content.add(g);

    const fullW = cardW - 48;
    const fit = (t: Phaser.GameObjects.Text, maxW: number) => {
      alignInk(t);
      const w = inkWidth(t);
      if (w > maxW) t.setScale(t.scaleX * maxW / w, t.scaleY * maxW / w);
      return t;
    };

    // Centered title and description above a centered purchase row; all content stays inside the card.
    const tt = fit(goldText(text(scene, W / 2, 0, name, 16, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })), fullW);
    const st = fit(text(scene, W / 2, 0, sub.replace(/\s*\n\s*/g, " · "), 12, {
      fontStyle: "700", color: "#e4dcf4", align: "center", stroke: "#000", strokeThickness: 2,
    }), fullW);

    const btnH = Math.min(34, Math.max(28, cardH * 0.32));
    const btnW = 104;
    const th = inkHeight(tt), sh = inkHeight(st);
    const innerGap = Math.max(4, Math.min(9, (cardH - 14 - th - sh - btnH) / 2));
    const blockH = th + sh + btnH + innerGap * 2;
    let y = ry + cardH / 2 - blockH / 2;
    tt.setY(y + th / 2); y += th + innerGap;
    st.setY(y + sh / 2); y += sh + innerGap;
    const by = y + btnH / 2;
    content.add([tt, st]);

    // If badged, center the badge + button pair as one group.
    let badgeW = 0;
    let bt: Phaser.GameObjects.Text | undefined;
    if (badge) {
      bt = text(scene, 0, by, badge, 10.5, { fontStyle: "900", color: "#ffffff", stroke: "#2a0610", strokeThickness: 2 });
      alignInk(bt);
      badgeW = Math.max(76, inkWidth(bt) + 18);
    }
    const pairGap = badge ? 10 : 0;
    const pairW = badgeW + pairGap + btnW;
    const pairX = W / 2 - pairW / 2;
    if (bt) {
      const bg = innerCard(scene, pairX, by - 11, badgeW, 22, { shape: "pill", fill: 0xa92c50, tone: "highlight" });
      bt.setX(pairX + badgeW / 2);
      content.add([bg, bt]);
    }
    const buyBtn = button(scene, pairX + badgeW + pairGap + btnW / 2, by, btnW, btnH, btnLabel, () => {
      if (!disabled) onBuy();
    }, disabled ? "purple" : "gold", 13);
    if (disabled) buyBtn.setAlpha(0.55);
    content.add(buyBtn);
  };

  const buyProduct = (id: string) => {
    const p = STORE_PRODUCTS.find((x) => x.id === id)!;
    StoreService.purchase(scene, p.id, { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((res) => {
      if (res.ok) {
        o.onChanged?.();
        refresh();
      }
    });
  };
  const productRow = (id: string, i: number) => {
    const p = STORE_PRODUCTS.find((x) => x.id === "com.hexbound.arcanematch." + id)!;
    const owned = !!p.oneTime && StoreService.hasEntitlement(p.id);
    drawRow(i, p.title, p.subtitle, owned ? "OWNED" : p.price, p.badge, owned, () => buyProduct(p.id));
  };

  const fillContent = () => {
    if (tab === "bundles") {
      ["starter_pack", "booster_bundle", "chapter_bundle", "arcane_pass"].forEach(productRow);
    } else if (tab === "lives") {
      const full = getLives().count >= 5;
      drawRow(0, "Full Lives Refill", "Restore all 5 lives instantly", full ? "FULL" : REFILL_GOLD_COST + " G", undefined, full, () => {
        const res = buyLifeRefill();
        if (res === "ok") { sfx.coins(); o.onChanged?.(); refresh(); }
        else if (res === "gold") { sfx.invalid(); showStatus("Not enough gold!"); }
        else showStatus("Your lives are already full!", true);
      });
      ["unlimited_lives_30m", "unlimited_lives_1h", "unlimited_lives_2h"].forEach((id, i) => productRow(id, i + 1));
    } else if (tab === "gold") {
      ["gold_500", "gold_1500", "gold_4000", "gold_10000"].forEach(productRow);
    } else {
      GOLD_BOOSTER_OFFERS.forEach((offer, i) => {
        drawRow(i, offer.title, offer.subtitle, offer.goldCost + " G", undefined, false, () => {
          if (StoreService.buyGoldBoosterOffer(offer.id)) {
            o.onChanged?.();
            refresh();
          } else {
            sfx.invalid();
            showStatus("Not enough gold!");
          }
        });
      });
    }

  };

  const restoreBtn = button(scene, W / 2 - 60, bottomY, 108, 38, "RESTORE", () => {
    StoreService.restorePurchases().then((res) => {
      showStatus(res.message, res.ok);
      o.onChanged?.();
    });
  }, "purple", 13);
  const closeBtn = button(scene, W / 2 + 60, bottomY, 108, 38, "CLOSE", () => m.close(o.onClose), "gold", 14);
  c.add([restoreBtn, closeBtn]);
  const refreshGold = () => {
    goldTxt.setScale(1).setText(save.gold.toLocaleString() + " GOLD");
    if (goldTxt.width > 94) goldTxt.setScale(94 / goldTxt.width);
    const gw = 19 + 6 + inkWidth(goldTxt);
    coin.setX(W / 2 - gw / 2 + 9.5);
    goldTxt.setX(W / 2 - gw / 2 + 25 + inkWidth(goldTxt) / 2);
  };
  const refresh = () => {
    const old = content;
    content = scene.add.container(0, 0);
    c.addAt(content, c.getIndex(old));
    old.destroy();
    statusTxt.setText("");
    refreshGold();
    fillContent();
  };
  function selectTab(next: Tab) {
    tab = next;
    paintTabs();
    refresh();
  }
  fillContent();
  // Exposed for tests: lets tooling confirm the same modal container survives tab switches.
  (m.c as Phaser.GameObjects.Container & { shopSelectTab?: (t: Tab) => void }).shopSelectTab = selectTab;
  return m;
}
