import Phaser from "phaser";
import { setupView, text, goldText, View, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawBack, panel, GOLD, ensureCoin } from "../ui/widgets";
import { save } from "../meta/save";
import { alignInk, alignContainerText, inkHeight, topbarWell, distributeRows } from "../ui/textAlign";
import { sfx } from "../audio/sfx";
import { RELICS, Relic, relicOwned, unclaimedRelics, claimRelic, RELIC_GOLD } from "../meta/relics";

/** v0.8: the Trophy Hall - boss relics on an arcane display cabinet. */
export class TrophyScene extends Phaser.Scene {
  private static readonly PH = 160;
  private static readonly FS = 0.16;
  private static well() {
    const s = TrophyScene.FS, ph = TrophyScene.PH;
    return { top: 121 * s, bottom: ph - 107 * s };
  }
  private v!: View;
  private chapter = 1;
  private claimButton?: Phaser.GameObjects.Container;
  private info!: Phaser.GameObjects.Container;
  constructor() { super("Trophy"); }
  init(d: { chapter?: number }) { this.chapter = d?.chapter ?? save.chapter ?? 1; }
  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    sfx.music("map");
    const bg = this.add.image(W / 2, H / 2, "shelf_bg");
    const s = Math.max(W / bg.width, H / bg.height); bg.setScale(s);
    const ix = (fx: number) => W / 2 + (fx - 0.5) * bg.width * s, iy = (fy: number) => H / 2 + (fy - 0.5) * bg.height * s;
    this.add.particles(0, 0, "spark", { x: { min: ix(0.28), max: ix(0.76) }, y: { min: iy(0.26), max: iy(0.7) }, lifespan: 3000, speed: { min: 3, max: 10 }, scale: { start: 0.25, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: [0xc77dff, 0xffd36b], blendMode: "ADD", frequency: 140 });
    const top = this.v.top + 4;
    const HH = 76, HS = 0.17;
    panel(this, 52, top, W - 104, HH, "topbar", HS);
    const headerTitle = alignInk(goldText(text(this, W / 2, top + 24, "Trophy Hall", 21, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    const owned = RELICS.filter(relicOwned).length;
    const headerSub = alignInk(text(this, W / 2, top + 44, owned + " / " + RELICS.length + " boss relics", 12.5, { color: "#e7d3a3" }));
    const hw = topbarWell(top, W - 104, HH, HS);
    const hr = distributeRows(hw.top, hw.bottom, [inkHeight(headerTitle), inkHeight(headerSub)]);
    headerTitle.setY(hr[0]); headerSub.setY(hr[1]);
    iconButton(this, 28, top + HH / 2, 17, drawBack, () => goScene(this, "Map", { chapter: this.chapter }, { fade: 250, zoom: false }));
    // shelf planks in the painting (fractions of the image), two relics per shelf
    const planks = [0.361, 0.483, 0.598, 0.708];
    const xs = [0.39, 0.64];
    const comp = (planks[1] - planks[0]) * bg.height * s;
    const rs = Math.min(comp * 0.82, (ix(0.77) - ix(0.27)) / 2 - 8, 92);
    RELICS.forEach((r, k) => {
      const x = ix(xs[k % 2]), y = iy(planks[Math.floor(k / 2)]) - rs / 2 - 2;
      const have = relicOwned(r);
      const sh = this.add.image(x, y + rs / 2 - 2, "glow").setDisplaySize(rs * 1.1, rs * 0.28).setTint(0x000000).setAlpha(0.7);
      const gl = this.add.image(x, y, "glow").setDisplaySize(rs * 1.7, rs * 1.7).setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setAlpha(have ? 0.4 : 0);
      const im = this.add.image(x, y, r.icon).setDisplaySize(rs, rs);
      if (!have) { im.setTint(0x140c22).setAlpha(0.85); alignInk(this.add.text(x, y, "?", { fontFamily: "Cinzel, serif", fontSize: Math.round(rs * 0.42) + "px", color: "#8c7aa8", fontStyle: "900" }).setOrigin(0.5)); }
      else this.tweens.add({ targets: [im], y: y - 4, duration: 1500 + k * 90, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      if (have) this.tweens.add({ targets: gl, alpha: 0.15, duration: 1300 + k * 70, yoyo: true, repeat: -1 });
      void sh;
      im.setInteractive({ useHandCursor: true }).on("pointerup", () => { sfx.select(); this.showInfo(r); });
    });
    // info + claim panel at the cabinet base
    const pw = W - 24, ph = TrophyScene.PH, py = Math.min(H - this.v.bottom - 12 - ph, iy(0.735));
    panel(this, 12, py, pw, ph, "panel", TrophyScene.FS);
    this.info = this.add.container(W / 2, py);
    const un = unclaimedRelics();
    ensureCoin(this);
    if (un.length) {
      const amt = un.length * RELIC_GOLD;
      const well = TrophyScene.well();
      const bt = this.claimButton = button(this, W / 2, py + well.bottom - 12 - 18, 230, 36, "CLAIM " + amt + " GOLD", () => {
        let got = 0; for (const r of un) got += claimRelic(r.id);
        sfx.coins(); this.cameras.main.flash(250, 255, 220, 120);
        this.toastGold(got); this.time.delayedCall(900, () => this.scene.restart({ chapter: this.chapter }));
      }, "gold", 16);
      this.tweens.add({ targets: bt, scale: 1.05, duration: 600, yoyo: true, repeat: -1 });
    }
    const firstOwned = RELICS.filter(relicOwned).at(-1) ?? RELICS[0];
    this.showInfo(firstOwned, un.length > 0);
    this.cameras.main.fadeIn(300, 5, 3, 12);
  }
  update() { settleCam(this); }
  private showInfo(r: Relic, compact = unclaimedRelics().length > 0) {
    const { W } = this.v;
    this.info.removeAll(true);
    const have = relicOwned(r);
    const t = goldText(text(this, 0, 27, have ? r.name : "Undiscovered Relic", 16, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    if (t.width > W - 104) t.setScale((W - 104) / t.width);
    this.info.add(t);
    this.info.add(text(this, 0, 48, have ? "Dropped by " + r.bossName : "Defeat " + r.bossName + " (level " + r.boss + ")", 12, { color: "#e7d3a3" }));
    this.info.add(text(this, 0, 68, (have ? "Active: " : "Grants: ") + r.bonus, 12.5, { fontStyle: "900", color: have ? "#9dffb0" : "#cbb7e8", stroke: "#000", strokeThickness: 3, align: "center" }));
    if (!compact) this.info.add(text(this, 0, 92, "Every relic also paid " + RELIC_GOLD + " gold when its boss fell.", 11.5, { color: "#cbb7e8" }));
    alignContainerText(this.info);
    const labels = this.info.list as Phaser.GameObjects.Text[];
    for (const l of labels) if (l.width * l.scaleX > W - 100) l.setScale((W - 100) / l.width);
    const well = TrophyScene.well();
    const rows = distributeRows(well.top, well.bottom, [...labels.map((l) => inkHeight(l)), ...(compact ? [36] : [])]);
    labels.forEach((l, i) => l.setY(rows[i]));
    if (compact && this.claimButton) this.claimButton.setY(this.info.y + rows[labels.length]);
  }
  private toastGold(n: number) {
    const { W, H } = this.v;
    const t = goldText(text(this, W / 2, H / 2, "+" + n + " gold", 30, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })).setDepth(50);
    this.tweens.add({ targets: t, y: H / 2 - 60, alpha: 0, delay: 500, duration: 500 });
  }
}
