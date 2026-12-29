import Phaser from "phaser";
import { setupView, text, goldText, View, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawBack, panel, GOLD, circleTexture, innerCard } from "../ui/widgets";
import { save, persist } from "../meta/save";
import { alignInk, alignContainerText, inkHeight, inkWidth, topbarWell, distributeRows } from "../ui/textAlign";
import { sfx } from "../audio/sfx";
import { HEROES, HERO_UNLOCK } from "../engine/game";

export const HERO_KEYS = ["hero_aldric", "hero_lumi", "hero_borin", "hero_valka"];
/** A hero is recruitable once the boss that frees them is beaten (Valka: Morwenna, level 200). Retroactive. */
export function heroUnlocked(h: number) { const lv = HERO_UNLOCK[h]; return !lv || save.unlocked > lv || (save.stars[lv] ?? 0) > 0; }

/** v0.8: choose 3 of the unlocked heroes for every level. */
export class PartyScene extends Phaser.Scene {
  private v!: View;
  private chapter = 1;
  private back = "Heroes";
  private pick: number[] = [];
  constructor() { super("Party"); }
  init(d: { chapter?: number; back?: string }) { this.chapter = d?.chapter ?? save.chapter ?? 1; this.back = d?.back ?? "Heroes"; this.pick = [...(save.party ?? [0, 1, 2])]; }
  /** Test/debug */
  state() { return { pick: [...this.pick] }; }
  create() {
    this.v = setupView(this);
    const { W, H } = this.v;
    sfx.music("map");
    const bg = this.add.image(W / 2, H / 2, "title_bg"); bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.05);
    this.add.image(W / 2, H / 2, "vignette").setDisplaySize(W * 1.15, H * 1.05).setAlpha(0.9);
    this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: { min: 0, max: H }, lifespan: 4000, speed: { min: 4, max: 14 }, scale: { start: 0.3, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffd36b, 0xc77dff], blendMode: "ADD", frequency: 120 });
    const top = this.v.top + 4;
    const HH = 76, HS = 0.17;
    panel(this, 52, top, W - 104, HH, "topbar", HS);
    const headerTitle = alignInk(goldText(text(this, W / 2, top + 24, "Choose Your Party", 18, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    if (headerTitle.width > W - 164) headerTitle.setScale((W - 164) / headerTitle.width);
    const sub = alignInk(text(this, W / 2, top + 55, this.pick.length + " / 3 heroes chosen", 12, { color: "#e7d3a3" }));
    const hw = topbarWell(top, W - 104, HH, HS);
    const hr = distributeRows(hw.top, hw.bottom, [inkHeight(headerTitle), inkHeight(sub)]);
    headerTitle.setY(hr[0]); sub.setY(hr[1]);
    iconButton(this, 28, top + HH / 2, 17, drawBack, () => this.leave());
    // 2x2 grid of hero cards (v0.9: reserve 154px at bottom so "YOUR PARTY" never overlaps row 2 on iPhone SE)
    const gy0 = top + HH + 12, bottomY = H - this.v.bottom - 10;
    const cw = (W - 30) / 2, chh = Math.min(244, (bottomY - 154 - gy0) / 2 - 6);
    const cards: { c: Phaser.GameObjects.Container; frame: Phaser.GameObjects.Graphics; badge: Phaser.GameObjects.Container; i: number; back: Phaser.GameObjects.NineSlice; unlocked: boolean }[] = [];
    const confirm = button(this, W / 2, bottomY - 26, 220, 46, "CONFIRM", () => this.confirm(), "gold", 19);
    const slots: Phaser.GameObjects.Container[] = [];
    const sy = bottomY - 88;
    for (let k = 0; k < 3; k++) slots.push(this.add.container(W / 2 + (k - 1) * 70, sy));
    const refresh = () => {
      sub.setText(this.pick.length + " / 3 heroes chosen");
      confirm.setAlpha(this.pick.length === 3 ? 1 : 0.5);
      for (const cd of cards) {
        const at = this.pick.indexOf(cd.i);
        const on = at >= 0;
        cd.frame.clear();
        const tone = on ? "highlight" : cd.unlocked ? "normal" : "muted";
        if (cd.back.getData("tone") !== tone) {
          const nb = innerCard(this, -cw / 2, -chh / 2, cw, chh, { tone, accent: on ? 0xffd36b : undefined });
          cd.c.addAt(nb, cd.c.getIndex(cd.back));
          cd.back.destroy();
          cd.back = nb;
          nb.setData("tone", tone);
        }
        if (on) cd.frame.lineStyle(8, 0xffd36b, 0.16).strokeRoundedRect(-cw / 2 - 2, -chh / 2 - 2, cw + 4, chh + 4, 18);
        cd.badge.setVisible(on);
        (cd.badge.list[1] as Phaser.GameObjects.Text).setText(String(at + 1));
      }
      slots.forEach((s, k) => {
        s.removeAll(true);
        const h = this.pick[k];
        const g = this.add.graphics(); g.fillStyle(0x140a24, 0.95).fillCircle(0, 0, 27); g.lineStyle(2.5, h === undefined ? 0x6a5a88 : GOLD, 1).strokeCircle(0, 0, 27);
        s.add(g);
        if (h !== undefined) s.add(this.add.image(0, 0, circleTexture(this, HERO_KEYS[h])).setDisplaySize(48, 48));
        else s.add(alignInk(text(this, 0, 0, "?", 20, { fontStyle: "900", color: "#6a5a88" })));
      });
    };
    HEROES.forEach((hero, i) => {
      const cx = 10 + cw / 2 + (i % 2) * (cw + 10), cy = gy0 + chh / 2 + Math.floor(i / 2) * (chh + 10);
      const unlocked = heroUnlocked(i);
      const c = this.add.container(cx, cy);
      // v0.10.6: crafted inner-card frame instead of the plain rounded outline
      const back = innerCard(this, -cw / 2, -chh / 2, cw, chh, { tone: unlocked ? "normal" : "muted" });
      const ps = Math.max(54, Math.min(cw - 64, chh - 124));
      const portraitY = -chh / 2 + 14 + ps / 2;
      const glow = this.add.image(0, -chh / 2 + 14 + ps / 2, "glow").setDisplaySize(ps * 1.6, ps * 1.6).setTint(hero.tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(unlocked ? 0.45 : 0.1);
      const ring = this.add.graphics(); ring.fillStyle(0x140a24, 1).fillCircle(0, -chh / 2 + 14 + ps / 2, ps / 2 + 4); ring.lineStyle(3, unlocked ? GOLD : 0x4a3f5e, 1).strokeCircle(0, -chh / 2 + 14 + ps / 2, ps / 2 + 4);
      const face = this.add.image(0, -chh / 2 + 14 + ps / 2, circleTexture(this, HERO_KEYS[i])).setDisplaySize(ps, ps);
      const frame = this.add.graphics();
      c.add([back, glow, ring, face, frame]);
      cards.push({ c, frame, badge: null as unknown as Phaser.GameObjects.Container, i, back, unlocked });
      const ny = -chh / 2 + 12 + ps + 16;
      const lineStep = chh < 195 ? 15 : 17;
      const nm = goldText(text(this, 0, ny, hero.name, 13.5, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })); if (nm.width > cw - 16) nm.setScale((cw - 16) / nm.width);
      const tl = text(this, 0, ny + lineStep, hero.title, 11, { color: "#e7d3a3" }); if (tl.width > cw - 16) tl.setScale((cw - 16) / tl.width);
      const el = text(this, 0, ny + lineStep * 2, hero.element + " · " + hero.spell, 11, { fontStyle: "900", color: "#" + hero.tint.toString(16).padStart(6, "0"), stroke: "#000", strokeThickness: 2 }); if (el.width > cw - 16) el.setScale((cw - 16) / el.width);
      c.add([nm, tl, el]);
      if (unlocked) c.add(text(this, 0, ny + lineStep * 3, "Level " + (save.heroLevels[i] ?? 1), 11.5, { color: "#ffffff" }));
      if (!unlocked) {
        face.setTint(0x1c1628); glow.setAlpha(0.08);
        const lk = this.add.image(0, -chh / 2 + 14 + ps / 2, "lock").setDisplaySize(40, 40);
        const lt = text(this, 0, ny + lineStep * 3, chh >= 205 ? "Defeat Morwenna\nto recruit" : "Defeat Morwenna to recruit", 10.5, { color: "#ffb98a", align: "center" }); if (lt.width > cw - 14) lt.setScale((cw - 14) / lt.width);
        c.add([lk, lt]);
      }
      const labels = c.list.filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text);
      labels.forEach((o) => alignInk(o));
      labels.forEach((o, j) => {
        // Keep every line clear of the side rails; the last line also clears the bottom corner brackets.
        const max = cw - (j === labels.length - 1 ? 68 : 44);
        const width = inkWidth(o);
        if (width > max) o.setScale(o.scaleX * max / width, o.scaleY * max / width);
      });
      const cardRows = distributeRows(-chh / 2 + 14, chh / 2 - 25, [ps + 8, ...labels.map((o) => inkHeight(o))]);
      const shift = cardRows[0] - portraitY;
      glow.y += shift; ring.y += shift; face.y += shift;
      c.list.forEach((o) => { if (o instanceof Phaser.GameObjects.Image && o.texture.key === "lock") o.y += shift; });
      labels.forEach((o, j) => o.setY(cardRows[j + 1]));
      const badge = this.add.container(cw / 2 - 36, -chh / 2 + 34);
      const bgc = this.add.graphics(); bgc.fillStyle(0xffd36b, 1).fillCircle(0, 0, 14); bgc.lineStyle(2, 0x1a0b04, 1).strokeCircle(0, 0, 14);
      badge.add([bgc, alignInk(text(this, 0, 0, "1", 15, { fontStyle: "900", color: "#1a0b04" }))]);
      c.add(badge);
      c.setSize(cw, chh).setInteractive({ useHandCursor: true });
      c.on("pointerup", () => {
        if (!unlocked) { sfx.invalid(); this.tweens.add({ targets: c, x: cx + 6, duration: 50, yoyo: true, repeat: 2 }); return; }
        const at = this.pick.indexOf(i);
        if (at >= 0) { if (this.pick.length <= 1) { sfx.invalid(); return; } this.pick.splice(at, 1); sfx.click(); }
        else { if (this.pick.length >= 3) this.pick.shift(); this.pick.push(i); sfx.select(); this.tweens.add({ targets: c, scale: 1.05, duration: 110, yoyo: true }); }
        refresh();
      });
      cards[cards.length - 1].badge = badge;
      c.setAlpha(0).setScale(0.9);
      this.tweens.add({ targets: c, alpha: 1, scale: 1, delay: 80 + i * 70, duration: 320, ease: "Back.out" });
    });
    alignInk(text(this, W / 2, sy - 40, "YOUR PARTY", 12.5, { fontStyle: "900", color: "#e7d3a3", stroke: "#000", strokeThickness: 2 }));
    refresh();
    this.cameras.main.fadeIn(300, 5, 3, 12);
  }
  update() { settleCam(this); }
  private confirm() {
    if (this.pick.length !== 3) { sfx.invalid(); return; }
    save.party = [...this.pick];
    if (!save.seenTutorials.includes("party")) save.seenTutorials.push("party");
    persist(); sfx.create(); this.cameras.main.flash(200, 255, 230, 160);
    this.time.delayedCall(220, () => this.leave());
  }
  private leave() { goScene(this, this.back, { chapter: this.chapter }, { fade: 250, zoom: false }); }
}
