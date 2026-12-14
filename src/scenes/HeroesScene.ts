import Phaser from "phaser";
import { setupView, text, goldText, View, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawBack, panel, GOLD, ensureCoin } from "../ui/widgets";
import { save } from "../meta/save";
import { sfx } from "../audio/sfx";
import { economy } from "../meta/economy";
import { HEROES, heroPower } from "../engine/game";
import { partyRank, rankXp, maxHeroLevel, upgradeCost, canUpgrade, upgradeHero, BOOSTERS, PRE_BOOSTERS, IN_BOOSTERS } from "../meta/progression";
import { COLOR_ELEMENT } from "../engine/types";

const HERO_KEYS = ["hero_aldric", "hero_lumi", "hero_borin"];

/** Hero upgrades: spend gold earned in levels; party rank (XP) caps hero level. */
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
    goldText(text(this, W / 2, top + 24, "Your Party", 21, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    const rank = partyRank();
    text(this, W / 2, top + 47, "Party Rank " + rank + "  ·  heroes up to Lv " + maxHeroLevel(), 11, { color: "#e7d3a3" });
    iconButton(this, 28, top + 32, 17, drawBack, () => this.go());
    // xp bar
    const lo = rankXp(rank), hi = rankXp(rank + 1);
    const bx = 30, bw = W - 60, by = top + 82;
    const g = this.add.graphics(); g.fillStyle(0x000000, 0.7).fillRoundedRect(bx, by - 6, bw, 12, 6); g.lineStyle(1.5, GOLD, 1).strokeRoundedRect(bx, by - 6, bw, 12, 6);
    const frac = rank >= 10 ? 1 : (save.xp - lo) / (hi - lo);
    this.add.rectangle(bx + 2, by, (bw - 4) * Math.max(0, Math.min(1, frac)), 8, 0x6fc6ff).setOrigin(0, 0.5);
    text(this, W / 2, by + 17, rank >= 10 ? "Max rank" : save.xp + " / " + hi + " XP to rank " + (rank + 1), 10, { color: "#cbb7e8", stroke: "#000", strokeThickness: 2 });
    // gold
    ensureCoin(this);
    const gt = text(this, 0, by + 42, save.gold.toLocaleString() + " gold", 17, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 3 }).setOrigin(0, 0.5);
    const gx0 = W / 2 - (26 + gt.width) / 2;
    this.add.image(gx0 + 11, by + 42, "coin_ui").setDisplaySize(22, 22);
    gt.setX(gx0 + 26);

    const cardTop = by + 64;
    const bottomReserve = 120;
    const ch = Math.min(150, (H - this.v.bottom - bottomReserve - cardTop) / 3 - 8);
    HEROES.forEach((hero, i) => {
      const y = cardTop + i * (ch + 8);
      panel(this, 10, y, W - 20, ch, "panel");
      const ps = Math.min(ch - 30, 96);
      this.add.image(24 + ps / 2, y + ch / 2, HERO_KEYS[i]).setDisplaySize(ps, ps);
      const lv = save.heroLevels[i];
      const x0 = 34 + ps;
      goldText(text(this, x0, y + 24, hero.name, 16, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }).setOrigin(0, 0.5));
      text(this, W - 26, y + 24, "Lv " + lv, 15, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(1, 0.5);
      text(this, x0, y + 44, COLOR_ELEMENT[hero.color] + "  ·  " + hero.spell, 11, { color: "#" + hero.tint.toString(16).padStart(6, "0"), stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5);
      const p = heroPower(i, lv), n = heroPower(i, lv + 1);
      const stat = (a: typeof p) => i === 0 ? a.columns + " columns" : i === 1 ? a.chain + " gems" : a.arrows + " arrows";
      const line1 = "Spell: " + stat(p) + "  ·  " + p.damage + " dmg";
      const line2 = "Charge rate: +" + Math.round((p.chargeMul - 1) * 100) + "%";
      text(this, x0, y + 64, line1, 11, { color: "#f7ead0" }).setOrigin(0, 0.5);
      text(this, x0, y + 80, line2, 11, { color: "#f7ead0" }).setOrigin(0, 0.5);
      const maxed = lv >= 10, capped = lv >= maxHeroLevel();
      if (!maxed && ch > 110) text(this, x0, y + 96, "Next: " + stat(n) + ", " + n.damage + " dmg, +" + Math.round((n.chargeMul - 1) * 100) + "%", 10, { color: "#9dffb0" }).setOrigin(0, 0.5);
      const label = maxed ? "MAX" : capped ? "RANK " + (lv) : "UPGRADE  " + upgradeCost(lv);
      const bt = button(this, W - 90, y + ch - 26, 140, 36, label, () => {
        if (upgradeHero(i)) { sfx.coins(); sfx.create(); this.cameras.main.flash(200, 255, 230, 160); this.scene.restart({ chapter: this.chapter }); }
        else { sfx.invalid(); }
      }, canUpgrade(i) ? "gold" : "purple", 13);
      if (!canUpgrade(i)) bt.setAlpha(0.7);
      if (canUpgrade(i)) this.tweens.add({ targets: bt, scale: 1.05, duration: 600, yoyo: true, repeat: -1 });
    });
    // booster inventory
    const iy = H - this.v.bottom - 70;
    panel(this, 10, iy - 40, W - 20, 100, "topbar");
    text(this, W / 2, iy - 20, "BOOSTERS  (earned from star chests & daily trials)", 10, { color: "#e7d3a3" });
    const all = [...PRE_BOOSTERS, ...IN_BOOSTERS];
    all.forEach((b, k) => {
      const x = 40 + k * ((W - 80) / (all.length - 1));
      this.add.image(x, iy + 12, "iconbtn").setDisplaySize(40, 40);
      this.add.image(x, iy + 12, BOOSTERS[b].icon).setDisplaySize(26, 26);
      text(this, x + 14, iy + 26, String(economy.boosters.count(b)), 12, { fontStyle: "900", color: "#ffffff", stroke: "#000", strokeThickness: 3 });
    });
    this.cameras.main.fadeIn(300, 5, 3, 12);
  }
  update() { settleCam(this); }
  private go() {
    goScene(this, "Map", { chapter: this.chapter }, { fade: 250, zoom: false });
  }
}
