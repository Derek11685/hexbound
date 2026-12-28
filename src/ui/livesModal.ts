// v0.9.0: Royal Match style Lives Refill modal (Refill 5 for Gold, Watch Rewarded Ad for +1 Life, Buy 24h Unlimited Lives)
import Phaser from "phaser";
import { text, goldText } from "./view";
import { alignInk, inkHeight, stackRows } from "./textAlign";
import { button, modal, GOLD } from "./widgets";
import { getLives, REFILL_GOLD_COST, refillLives, addLives, formatTimer } from "../meta/lives";
import { save, persist } from "../meta/save";
import { StoreService } from "../services/store";
import { AdService } from "../services/ads";
import { sfx } from "../audio/sfx";

interface Opts { yOff?: number; depth?: number; onClose?: () => void; onChanged?: () => void; }

export function openLivesModal(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(344, W - 24), ph = Math.min(430, H - 56);
  const m = modal(scene, W, H, pw, ph);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0;
  c.setDepth(o.depth ?? 130);

  const st = getLives();
  const title = alignInk(goldText(text(scene, W / 2, 0, "Arcane Lives", 24, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  c.add(title);
  const rows = stackRows(py, pw, ph, [inkHeight(title), 74, 44, 44, 44, 40], 9);
  title.setY(rows[0]);

  // Hearts visual strip
  const heartBoxW = pw - 76;
  const hb = scene.add.graphics();
  hb.fillStyle(0x140a24, 0.92).fillRoundedRect(W / 2 - heartBoxW / 2, rows[1] - 37, heartBoxW, 74, 14);
  hb.lineStyle(1.8, GOLD, 0.9).strokeRoundedRect(W / 2 - heartBoxW / 2, rows[1] - 37, heartBoxW, 74, 14);
  c.add(hb);

  const heartsStr = st.unlimited
    ? "∞  UNLIMITED LIVES"
    : Array.from({ length: st.max }, (_, i) => (i < st.count ? "♥" : "♡")).join("  ");
  const hTxt = text(scene, W / 2, rows[1] - 13, heartsStr, st.unlimited ? 19 : 24, {
    fontStyle: "900", color: st.unlimited ? "#88ffbe" : "#ff6b8a", stroke: "#1a0410", strokeThickness: 4,
  });
  if (hTxt.width > heartBoxW - 24) hTxt.setScale((heartBoxW - 24) / hTxt.width);
  c.add(hTxt);

  const subStr = st.beta
    ? "Beta Mode active (unlimited in Settings)"
    : st.unlimited
      ? `Active for ${formatTimer(st.unlimitedMs)}`
      : st.count >= st.max
        ? "All 5 lives are full!"
        : `Next life in ${formatTimer(st.nextInMs)} (30m regen)`;
  const subTxt = text(scene, W / 2, rows[1] + 17, subStr, 12.5, { color: "#e7d3a3", stroke: "#000", strokeThickness: 2 });
  if (subTxt.width > heartBoxW - 20) subTxt.setScale((heartBoxW - 20) / subTxt.width);
  c.add(subTxt);

  const msg = text(scene, W / 2, (rows[1] + 37 + rows[2] - 22) / 2, "", 12.5, { fontStyle: "900", color: "#9dffb0", stroke: "#000", strokeThickness: 2 });
  c.add(msg);

  const bw = pw - 76;
  const full = st.count >= st.max;

  // Option 1: Refill 5 for Gold
  const goldLabel = full ? "LIVES ALREADY FULL" : `REFILL ALL 5  ·  ${REFILL_GOLD_COST} GOLD`;
  const bGold = button(scene, W / 2, rows[2], bw, 44, goldLabel, () => {
    if (getLives().count >= 5) { msg.setText("Your lives are already full!").setColor("#ffe08a"); return; }
    if (save.gold < REFILL_GOLD_COST) { msg.setText("Not enough gold! Visit the Shop.").setColor("#ff9b9b"); sfx.invalid(); return; }
    save.gold -= REFILL_GOLD_COST;
    persist();
    refillLives();
    sfx.coins();
    o.onChanged?.();
    m.close(() => { openLivesModal(scene, W, H, o); });
  }, full ? "purple" : "gold", 14);
  if (full) bGold.setAlpha(0.65);
  c.add(bGold);

  // Option 2: Watch optional Rewarded Ad for +1 Life
  const bAd = button(scene, W / 2, rows[3], bw, 44, full ? "+1 LIFE (FULL)" : "WATCH AD  ·  +1 FREE LIFE", () => {
    if (getLives().count >= 5) { msg.setText("Your lives are already full!").setColor("#ffe08a"); return; }
    AdService.showRewarded(scene, "lives", "+1 Arcane Life", { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((ok) => {
      if (ok) {
        addLives(1);
        o.onChanged?.();
        m.close(() => { openLivesModal(scene, W, H, o); });
      }
    });
  }, "purple", 14);
  if (full) bAd.setAlpha(0.65);
  c.add(bAd);

  // Option 3: Buy 24h Unlimited Lives ($1.99)
  const bUnl = button(scene, W / 2, rows[4], bw, 44, "24H UNLIMITED LIVES  ·  $1.99", () => {
    StoreService.purchase(scene, "com.hexbound.arcanematch.unlimited_lives_24h", { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((res) => {
      if (res.ok) {
        o.onChanged?.();
        m.close(() => { openLivesModal(scene, W, H, o); });
      }
    });
  }, "gold", 14);
  c.add(bUnl);

  c.add(button(scene, W / 2, rows[5], 170, 40, "CLOSE", () => m.close(o.onClose), "purple", 15));
  void px;
  return m;
}
