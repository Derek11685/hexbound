import Phaser from "phaser";
import { setupView, text, goldText, View, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawBack, panel, GOLD, ensureCoin, circleTexture } from "../ui/widgets";
import { save } from "../meta/save";
import { sfx } from "../audio/sfx";
import { economy } from "../meta/economy";
import { HEROES, heroPower } from "../engine/game";
import { partyRank, rankXp, maxHeroLevel, upgradeCost, canUpgrade, upgradeHero, BOOSTERS, PRE_BOOSTERS, IN_BOOSTERS } from "../meta/progression";
import { heroUnlocked, HERO_KEYS } from "./PartyScene";

/** Hero upgrades: spend gold earned in levels; party rank (XP) caps hero level. v0.8: four heroes + party pick. */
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
    panel(this, 52, top, W - 104, 64, "topbar");
    goldText(text(this, W / 2, top + 24, "Your Heroes", 21, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    const rank = partyRank();
    text(this, W / 2, top + 47, "Party Rank " + rank + "  ·  heroes up to Lv " + maxHeroLevel(), 11, { color: "#e7d3a3" });
    iconButton(this, 28, top + 32, 17, drawBack, () => this.go());
    const lo = rankXp(rank), hi = rankXp(rank + 1);
    const bx = 30, bw = W - 60, by = top + 80;
    const g = this.add.graphics(); g.fillStyle(0x000000, 0.7).fillRoundedRect(bx, by - 6, bw, 12, 6); g.lineStyle(1.5, GOLD, 1).strokeRoundedRect(bx, by - 6, bw, 12, 6);
    const frac = rank >= 10 ? 1 : (save.xp - lo) / (hi - lo);
    this.add.rectangle(bx + 2, by, (bw - 4) * Math.max(0, Math.min(1, frac)), 8, 0x6fc6ff).setOrigin(0, 0.5);
    text(this, W / 2, by + 16, rank >= 10 ? "Max rank" : save.xp + " / " + hi + " XP to rank " + (rank + 1), 10, { color: "#cbb7e8", stroke: "#000", strokeThickness: 2 });
    ensureCoin(this);
    const gt = text(this, 0, by + 38, save.gold.toLocaleString() + " gold", 16, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const gx0 = W / 2 - (26 + gt.width) / 2;
    this.add.image(gx0 + 11, by + 38, "coin_ui").setDisplaySize(22, 22);
    gt.setX(gx0 + 26);

    const cardTop = by + 56;
    const iy = H - this.v.bottom - 44; // booster strip centre
    const partyY = iy - 60;
    const ch = Math.min(124, (partyY - 30 - cardTop) / 4 - 6);
    const party = save.party ?? [0, 1, 2];
    HEROES.forEach((hero, i) => {
      const y = cardTop + i * (ch + 6);
      const unlocked = heroUnlocked(i), inParty = party.includes(i);
      panel(this, 10, y, W - 20, ch, "panel");
      const ps = Math.min(ch - 18, 84);
      const px = 22 + ps / 2, py = y + ch / 2;
      const pr = this.add.graphics(); pr.fillStyle(0x140a24, 1).fillCircle(px, py, ps / 2 + 3); pr.lineStyle(2.5, inParty ? 0xffd36b : 0x6a5a88, 1).strokeCircle(px, py, ps / 2 + 3);
      const face = this.add.image(px, py, circleTexture(this, HERO_KEYS[i])).setDisplaySize(ps, ps);
      if (!unlocked) face.setTint(0x2a2238);
      if (inParty) { const b = this.add.graphics(); b.fillStyle(0xffd36b, 1).fillCircle(px + ps / 2 - 4, py - ps / 2 + 6, 9); b.lineStyle(2, 0x1a0b04, 1).strokeCircle(px + ps / 2 - 4, py - ps / 2 + 6, 9); text(this, px + ps / 2 - 4, py - ps / 2 + 6, "✓", 12, { fontStyle: "900", color: "#1a0b04" }); }
      const lv = save.heroLevels[i] ?? 1;
      const x0 = 30 + ps + 6;
      goldText(text(this, x0, y + 18, hero.name, 15, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
      text(this, W - 24, y + 18, unlocked ? "Lv " + lv : "", 14, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(1, 0.5);
      text(this, x0, y + 36, hero.element + "  ·  " + hero.spell, 11, { color: "#" + hero.tint.toString(16).padStart(6, "0"), stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
      if (!unlocked) {
        text(this, x0, y + 56, "🔒 Defeat Morwenna (level 105) to recruit", 11, { color: "#e7d3a3", wordWrap: { width: W - x0 - 24 } }).setOrigin(0, 0.5);
        return;
      }
      const p = heroPower(i, lv);
      const stat = (a: typeof p) => i === 0 ? a.columns + " columns" : i === 1 ? a.chain + " gems" : i === 2 ? a.arrows + " arrows" : "3 lines + blast";
      text(this, x0, y + 54, stat(p) + "  ·  " + p.damage + " dmg  ·  charge +" + Math.round((p.chargeMul - 1) * 100) + "%", 10.5, { color: "#f7ead0" }).setOrigin(0, 0.5);
      const maxed = lv >= 10, capped = lv >= maxHeroLevel();
      const label = maxed ? "MAX" : capped ? "NEED RANK " + (lv + 1) : "UPGRADE  " + upgradeCost(lv);
      const bt = button(this, W - 86, y + ch - 22, 132, 32, label, () => {
        if (upgradeHero(i)) { sfx.coins(); sfx.create(); this.cameras.main.flash(200, 255, 230, 160); this.scene.restart({ chapter: this.chapter }); }
        else { sfx.invalid(); }
      }, canUpgrade(i) ? "gold" : "purple", 12);
      if (!canUpgrade(i)) bt.setAlpha(0.7);
      if (canUpgrade(i)) this.tweens.add({ targets: bt, scale: 1.05, duration: 600, yoyo: true, repeat: -1 });
    });
    // party row + choose button
    const pb = button(this, W / 2, partyY, 220, 42, "CHOOSE PARTY", () => goScene(this, "Party", { chapter: this.chapter, back: "Heroes" }, { fade: 250, zoom: false }), "gold", 16);
    if (heroUnlocked(3) && !(save.party ?? []).includes(3) && !(save.seenTutorials ?? []).includes("party")) this.tweens.add({ targets: pb, scale: 1.06, duration: 600, yoyo: true, repeat: -1 });
    // booster inventory
    panel(this, 10, iy - 30, W - 20, 70, "topbar");
    text(this, W / 2, iy - 15, "BOOSTERS  (from star chests & daily trials)", 9.5, { color: "#e7d3a3" });
    const all = [...PRE_BOOSTERS, ...IN_BOOSTERS];
    all.forEach((b, k) => {
      const x = 40 + k * ((W - 80) / (all.length - 1));
      this.add.image(x, iy + 12, "iconbtn").setDisplaySize(34, 34);
      this.add.image(x, iy + 12, BOOSTERS[b].icon).setDisplaySize(22, 22);
      text(this, x + 13, iy + 24, String(economy.boosters.count(b)), 11, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
    });
    this.cameras.main.fadeIn(300, 5, 3, 12);
  }
  update() { settleCam(this); }
  private go() {
    goScene(this, "Map", { chapter: this.chapter }, { fade: 250, zoom: false });
  }
}
