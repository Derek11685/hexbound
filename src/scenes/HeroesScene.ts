import Phaser from "phaser";
import { setupView, text, goldText, View, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawBack, panel, GOLD, ensureCoin, circleTexture } from "../ui/widgets";
import { save } from "../meta/save";
import { sfx } from "../audio/sfx";
import { economy } from "../meta/economy";
import { HEROES, heroPower } from "../engine/game";
import { partyRank, rankXp, maxHeroLevel, upgradeCost, canUpgrade, upgradeHero, BOOSTERS, PRE_BOOSTERS, IN_BOOSTERS } from "../meta/progression";
import { heroUnlocked, HERO_KEYS } from "./PartyScene";

/**
 * Hero upgrades: spend gold earned in levels; party rank (XP) caps hero level. v0.8: four heroes + party pick.
 * v0.9.5: every label sits inside the dark well of its ornate frame. The painted frames keep their corner art at a
 * fixed size and the content is laid out from the measured inner well, so nothing touches a rail, corner gem or medallion.
 */
export class HeroesScene extends Phaser.Scene {
  private v!: View;
  private chapter = 1;
  constructor() { super("Heroes"); }
  init(d: { chapter?: number }) { this.chapter = d?.chapter ?? 1; }
  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    sfx.music("map");
    const bg = this.add.image(W / 2, H / 2, "title_bg"); bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.05).setTint(0x8a7aa0);
    this.add.image(W / 2, H / 2, "vignette").setDisplaySize(W * 1.1, H * 1.05);
    const top = this.v.top + 4;

    // ---- header banner: title + rank line both inside the dark well, clear of the bottom-centre medallion ----
    const HH = 84;
    panel(this, 52, top, W - 104, HH, "topbar");
    goldText(text(this, W / 2, top + 33, "Your Heroes", 22, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    const rank = partyRank();
    text(this, W / 2, top + 57, "Party Rank " + rank + "  ·  heroes up to Lv " + maxHeroLevel(), 12, { fontStyle: "900", color: "#f1e0b4", stroke: "#000", strokeThickness: 2 });
    iconButton(this, 28, top + HH / 2, 17, drawBack, () => this.go());

    // ---- rank XP bar + gold ----
    const lo = rankXp(rank), hi = rankXp(rank + 1);
    const bx = 30, bw = W - 60, by = top + HH + 18;
    const g = this.add.graphics(); g.fillStyle(0x000000, 0.7).fillRoundedRect(bx, by - 6, bw, 12, 6); g.lineStyle(1.5, GOLD, 1).strokeRoundedRect(bx, by - 6, bw, 12, 6);
    const frac = rank >= 10 ? 1 : (save.xp - lo) / (hi - lo);
    this.add.rectangle(bx + 2, by, (bw - 4) * Math.max(0, Math.min(1, frac)), 8, 0x6fc6ff).setOrigin(0, 0.5);
    text(this, W / 2, by + 17, rank >= 10 ? "Max rank" : save.xp + " / " + hi + " XP to rank " + (rank + 1), 11, { fontStyle: "900", color: "#d9c9f2", stroke: "#000", strokeThickness: 2 });
    ensureCoin(this);
    const gt = text(this, 0, by + 40, save.gold.toLocaleString() + " gold", 17, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const gx0 = W / 2 - (26 + gt.width) / 2;
    this.add.image(gx0 + 11, by + 40, "coin_ui").setDisplaySize(22, 22);
    gt.setX(gx0 + 26);

    // ---- booster strip (pinned to the bottom) ----
    const SH = 104;
    const stripTop = H - this.v.bottom - 8 - SH;
    const partyY = stripTop - 34;

    // ---- hero cards ----
    const cardTop = by + 58;
    const gap = 7;
    const ch = Math.min(132, (partyY - 32 - cardTop - 3 * gap) / 4);
    const party = save.party ?? [0, 1, 2];
    // ornate ui_panel frame at a fixed 0.2 scale: corner art ~22 units, rails ~15, centre medallions reach ~23 into the well
    const FS = 0.2;
    const insetY = 21, insetX = 18;
    HEROES.forEach((hero, i) => {
      const y = cardTop + i * (ch + gap);
      const unlocked = heroUnlocked(i), inParty = party.includes(i);
      panel(this, 10, y, W - 20, ch, "panel", FS);
      const cx0 = 10 + insetX, cx1 = W - 10 - insetX;          // inner well, left/right
      const cy0 = y + insetY, cy1 = y + ch - insetY;             // inner well, top/bottom
      const midY = (cy0 + cy1) / 2;
      const ps = Math.min(cy1 - cy0 + 2, 70);
      const px = cx0 + ps / 2 - 2;
      const pr = this.add.graphics(); pr.fillStyle(0x140a24, 1).fillCircle(px, midY, ps / 2 + 3); pr.lineStyle(2.5, inParty ? 0xffd36b : 0x6a5a88, 1).strokeCircle(px, midY, ps / 2 + 3);
      const face = this.add.image(px, midY, circleTexture(this, HERO_KEYS[i])).setDisplaySize(ps, ps);
      if (!unlocked) face.setTint(0x2a2238);
      if (inParty) { const b = this.add.graphics(); b.fillStyle(0xffd36b, 1).fillCircle(px + ps / 2 - 4, midY - ps / 2 + 6, 9); b.lineStyle(2, 0x1a0b04, 1).strokeCircle(px + ps / 2 - 4, midY - ps / 2 + 6, 9); text(this, px + ps / 2 - 4, midY - ps / 2 + 6, "✓", 12, { fontStyle: "900", color: "#1a0b04" }); }
      const innerH = cy1 - cy0;
      const lv = save.heroLevels[i] ?? 1;
      const bh = Math.min(40, innerH * 0.6), bwid = 112;
      const x0 = px + ps / 2 + 10;
      const colR = unlocked ? cx1 - bwid - 10 : cx1 - 4;      // right edge of the text column (left of the upgrade button)
      // rows 1-2 share the height with the upgrade button on the right; row 3 (stats) spans the full well width
      const r1 = cy0 + innerH * 0.15, r2 = cy0 + innerH * 0.48, r3 = cy0 + innerH * 0.83;
      const nameT = goldText(text(this, x0, r1, hero.name, 16, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
      const lvT = unlocked ? text(this, 0, r1, "Lv " + lv, 13.5, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5) : null;
      const nameMax = colR - x0;
      const lvW = lvT ? lvT.width + 8 : 0;
      const fits = nameT.width + lvW <= nameMax;
      if (nameT.width > nameMax) nameT.setScale(nameMax / nameT.width);
      if (lvT) {
        if (fits) lvT.setX(x0 + nameT.width * nameT.scaleX + 8);
        else { lvT.setText(""); }
      }
      const elT = text(this, x0, r2, hero.element + "  ·  " + hero.spell + (!fits && lvT ? "  ·  Lv " + lv : ""), 12, { fontStyle: "900", color: "#" + hero.tint.toString(16).padStart(6, "0"), stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
      if (elT.width > colR - x0) elT.setScale((colR - x0) / elT.width);
      if (!unlocked) {
        text(this, x0, r3, "🔒 Defeat Morwenna (level 200) to recruit", 12, { fontStyle: "900", color: "#e7d3a3", wordWrap: { width: cx1 - x0 } }).setOrigin(0, 0.5);
        return;
      }
      const p = heroPower(i, lv);
      const stat = (a: typeof p) => i === 0 ? a.columns + " cols" : i === 1 ? a.chain + " gems" : i === 2 ? a.arrows + " arrows" : "3 lines+blast";
      const statT = text(this, x0, r3, stat(p) + " · " + p.damage + " dmg · +" + Math.round((p.chargeMul - 1) * 100) + "% charge", 12, { fontStyle: "900", color: "#f7ead0", stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
      const statMax = cx1 - 2 - x0;
      if (statT.width > statMax) statT.setScale(statMax / statT.width);
      const maxed = lv >= 10, capped = lv >= maxHeroLevel();
      const label = maxed ? "MAX" : capped ? "RANK " + (lv + 1) : "UPGRADE " + upgradeCost(lv);
      const bt = button(this, cx1 - bwid / 2 - 2, cy0 + bh / 2 + 4, bwid, bh, label, () => {
        if (upgradeHero(i)) { sfx.coins(); sfx.create(); this.cameras.main.flash(200, 255, 230, 160); this.scene.restart({ chapter: this.chapter }); }
        else { sfx.invalid(); }
      }, canUpgrade(i) ? "gold" : "purple", 12);
      bt.list?.forEach?.((o: any) => { if (o.setAlign) o.setAlign("center"); });
      if (!canUpgrade(i)) bt.setAlpha(0.7);
      if (canUpgrade(i)) this.tweens.add({ targets: bt, scale: 1.04, duration: 600, yoyo: true, repeat: -1 });
    });
    // party row + choose button
    button(this, W / 2, partyY, 220, 44, "CHOOSE PARTY", () => goScene(this, "Party", { chapter: this.chapter, back: "Heroes" }, { fade: 250, zoom: false }), "gold", 17);

    // ---- booster inventory strip ----
    panel(this, 10, stripTop, W - 20, SH, "topbar");
    // topbar well: rails ~16 top / ~16 bottom, centre medallions reach ~20 in
    text(this, W / 2, stripTop + 27, "BOOSTERS  (from star chests & daily trials)", 13, { fontStyle: "900", color: "#f1e0b4", stroke: "#000", strokeThickness: 2 });
    const all = [...PRE_BOOSTERS, ...IN_BOOSTERS];
    all.forEach((b, k) => {
      const x = 46 + k * ((W - 92) / (all.length - 1));
      const icy = stripTop + 58;
      this.add.image(x, icy, "iconbtn").setDisplaySize(36, 36);
      this.add.image(x, icy, BOOSTERS[b].icon).setDisplaySize(22, 22);
      const n = economy.boosters.count(b);
      const bdg = this.add.graphics(); bdg.fillStyle(0x0d0818, 0.95).fillCircle(x + 14, icy - 12, 8.5); bdg.lineStyle(1.2, GOLD, 0.9).strokeCircle(x + 14, icy - 12, 8.5);
      text(this, x + 14, icy - 12.5, String(n), 11, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 2 });
    });
    this.cameras.main.fadeIn(300, 5, 3, 12);
  }
  update() { settleCam(this); }
  private go() {
    goScene(this, "Map", { chapter: this.chapter }, { fade: 250, zoom: false });
  }
}
