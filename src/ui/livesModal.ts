// Lives modal — gold refill, optional rewarded ad, and short timed unlimited-lives offers.
import Phaser from "phaser";
import { text, goldText } from "./view";
import { alignInk, inkHeight, inkWidth, stackRows } from "./textAlign";
import { button, modal, GOLD } from "./widgets";
import { getLives, REFILL_GOLD_COST, buyLifeRefill, addLives, formatTimer } from "../meta/lives";
import { StoreService } from "../services/store";
import { AdService } from "../services/ads";
import { sfx } from "../audio/sfx";

interface Opts { yOff?: number; depth?: number; onClose?: () => void; onChanged?: () => void; }

export function openLivesModal(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(366, W - 20), ph = Math.min(590, H - 36);
  const m = modal(scene, W, H, pw, ph);
  const { c, py } = m;
  c.y = o.yOff ?? 0;
  c.setDepth(o.depth ?? 130);

  const st = getLives();
  const title = alignInk(goldText(text(scene, W / 2, 0, "Arcane Lives", 24, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  c.add(title);
  const compact = ph < 580;
  const heartH = compact ? 56 : 66;
  const offerH = compact ? 51 : 57;
  const rows = stackRows(py + 3, pw, ph - 19, [inkHeight(title), heartH, 16, offerH, 36, offerH, offerH, offerH, 38], 7);
  title.setY(rows[0]);

  const bw = pw - 78;
  const hb = scene.add.graphics();
  hb.fillStyle(0x140a24, 0.92).fillRoundedRect(W / 2 - bw / 2, rows[1] - heartH / 2, bw, heartH, 14);
  hb.lineStyle(1.8, GOLD, 0.9).strokeRoundedRect(W / 2 - bw / 2, rows[1] - heartH / 2, bw, heartH, 14);
  c.add(hb);

  const fit = (t: Phaser.GameObjects.Text, maxW: number) => {
    alignInk(t);
    const w = inkWidth(t);
    if (w > maxW) t.setScale(t.scaleX * maxW / w, t.scaleY * maxW / w);
    return t;
  };

  const heartsStr = st.unlimited
    ? "∞  UNLIMITED LIVES"
    : Array.from({ length: st.max }, (_, i) => (i < st.count ? "♥" : "♡")).join("  ");
  c.add(fit(text(scene, W / 2, rows[1] - heartH * 0.19, heartsStr, st.unlimited ? 19 : 23, {
    fontStyle: "900", color: st.unlimited ? "#88ffbe" : "#ff6b8a", stroke: "#1a0410", strokeThickness: 4,
  }), bw - 24));

  const subStr = st.beta
    ? "Beta Mode active (unlimited in Settings)"
    : st.unlimited
      ? "Active for " + formatTimer(st.unlimitedMs)
      : st.count >= st.max
        ? "All 5 lives are full!"
        : "Next life in " + formatTimer(st.nextInMs) + " (30m regen)";
  c.add(fit(text(scene, W / 2, rows[1] + heartH * 0.23, subStr, 12, { color: "#e7d3a3", stroke: "#000", strokeThickness: 2 }), bw - 20));

  const msg = text(scene, W / 2, rows[2], "Timed offers stack with active unlimited time", 11, { fontStyle: "700", color: "#d9c9f2", stroke: "#000", strokeThickness: 2 });
  c.add(fit(msg, bw));
  const show = (s: string, ok = false) => {
    msg.setScale(1).setText(s).setColor(ok ? "#9dffb0" : "#ff9b9b");
    if (inkWidth(msg) > bw) msg.setScale(bw / inkWidth(msg));
  };
  const changed = () => {
    o.onChanged?.();
    m.close(() => openLivesModal(scene, W, H, o));
  };

  const full = st.count >= st.max;
  const offer = (y: number, name: string, desc: string, price: string, disabled: boolean, onClick: () => void) => {
    const g = scene.add.graphics();
    g.fillStyle(0x160c29, 0.94).fillRoundedRect(W / 2 - bw / 2, y - offerH / 2, bw, offerH, 12);
    g.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(W / 2 - bw / 2, y - offerH / 2, bw, offerH, 12);
    c.add(g);
    const btnW = 82;
    const leftW = bw - btnW - 30;
    const cx = W / 2 - bw / 2 + 10 + leftW / 2;
    c.add(fit(goldText(text(scene, cx, y - 10, name, 14.5, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })), leftW));
    c.add(fit(text(scene, cx, y + 11, desc, 11, { fontStyle: "700", color: "#e4dcf4", stroke: "#000", strokeThickness: 2 }), leftW));
    const b = button(scene, W / 2 + bw / 2 - 10 - btnW / 2, y, btnW, 34, price, () => {
      if (!disabled) onClick();
    }, disabled ? "purple" : "gold", 13);
    if (disabled) b.setAlpha(0.55);
    c.add(b);
  };

  offer(rows[3], "Full Lives Refill", "Restore all 5 lives", full ? "FULL" : REFILL_GOLD_COST + " G", full, () => {
    const res = buyLifeRefill();
    if (res === "ok") { sfx.coins(); changed(); }
    else if (res === "full") show("Your lives are already full!", true);
    else { show("Not enough gold! Visit the Shop."); sfx.invalid(); }
  });

  const bAd = button(scene, W / 2, rows[4], bw, 36, full ? "+1 LIFE (FULL)" : "WATCH AD  ·  +1 FREE LIFE", () => {
    if (getLives().count >= 5) { show("Your lives are already full!", true); return; }
    AdService.showRewarded(scene, "lives", "+1 Arcane Life", { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((ok) => {
      if (ok) { addLives(1); changed(); }
    });
  }, "purple", 13);
  if (full) bAd.setAlpha(0.65);
  c.add(bAd);

  const timed = [
    { id: "unlimited_lives_30m", desc: "Quick session" },
    { id: "unlimited_lives_1h", desc: "Extended session" },
    { id: "unlimited_lives_2h", desc: "Best value per hour" },
  ];
  timed.forEach((t, i) => {
    const p = StoreService.getProduct("com.hexbound.arcanematch." + t.id)!;
    offer(rows[5 + i], p.title, t.desc, p.price, false, () => {
      StoreService.purchase(scene, p.id, { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((res) => {
        if (res.ok) changed();
      });
    });
  });

  c.add(button(scene, W / 2, rows[8], 170, 38, "CLOSE", () => m.close(o.onClose), "purple", 15));
  return m;
}
