import Phaser from "phaser";
import { setupView, text, goldText } from "../ui/view";
import { button, iconButton, drawSpeaker, drawNote } from "../ui/widgets";
import { sfx } from "../audio/sfx";

export class TitleScene extends Phaser.Scene {
  constructor() { super("Title"); }
  create() {
    const v = setupView(this);
    const { W, H } = v;
    const bg = this.add.image(W / 2, H / 2, "title_bg");
    bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.04);
    this.tweens.add({ targets: bg, scale: bg.scale * 1.05, duration: 14000, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x0a0614, 0x0a0614, 0x0a0614, 0x0a0614, 0.0, 0.0, 0.85, 0.85).fillRect(0, H * 0.55, W, H * 0.45);

    // rising embers
    this.add.particles(0, 0, "spark", {
      x: { min: 0, max: W }, y: H + 10, lifespan: 7000, speedY: { min: -40, max: -18 }, speedX: { min: -8, max: 8 },
      scale: { start: 0.35, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffd27a, 0xc77dff, 0x7cc4ff], blendMode: "ADD", frequency: 180,
    });

    const top = v.top + H * 0.08;
    const glow = this.add.image(W / 2, top + 62, "spark").setScale(9).setTint(0xb07cff).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: 0.25, scale: 7.5, duration: 2200, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const emblem = this.add.image(W / 2, top + 62, "emblem").setDisplaySize(118, 118);
    this.tweens.add({ targets: emblem, y: emblem.y - 6, duration: 2600, yoyo: true, repeat: -1, ease: "Sine.inOut" });

    const logo = text(this, W / 2, top + 168, "HEXBOUND", 50, { deco: true, fontStyle: "900", stroke: "#2a1206", strokeThickness: 8, shadow: { offsetX: 0, offsetY: 4, color: "#000", blur: 12, fill: true, stroke: true } });
    goldText(logo);
    const tag = text(this, W / 2, top + 212, "MATCH  ·  CHARGE  ·  DEFEAT", 14, { color: "#e9d6a8", stroke: "#000", strokeThickness: 3 });
    tag.setLetterSpacing?.(2);
    logo.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: logo, scale: 1, alpha: 1, duration: 900, ease: "Back.out" });

    const play = button(this, W / 2, H - v.bottom - H * 0.2, 220, 64, "PLAY", () => {
      sfx.unlock(); sfx.whoosh();
      this.cameras.main.fadeOut(350, 10, 6, 20);
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("Map"));
    }, "gold", 28);
    this.tweens.add({ targets: play, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    text(this, W / 2, H - v.bottom - H * 0.2 + 56, "Chapter 1 · Emberwood Vale", 13, { color: "#cdb98a" });

    const snd = iconButton(this, W - 30, v.top + 30, 18, (g) => drawSpeaker(g, sfx.sfxOn), () => { sfx.unlock(); sfx.setSfx(!sfx.sfxOn); drawSpeaker((snd as any).icon, sfx.sfxOn); });
    const mus = iconButton(this, W - 74, v.top + 30, 18, (g) => drawNote(g, sfx.musicOn), () => { sfx.unlock(); sfx.setMusic(!sfx.musicOn); drawNote((mus as any).icon, sfx.musicOn); });
    text(this, W / 2, H - v.bottom - 14, "prototype v0.1", 10, { color: "#8a7aa8" });
    this.input.once("pointerdown", () => sfx.unlock());
    this.cameras.main.fadeIn(500, 10, 6, 20);
  }
}
