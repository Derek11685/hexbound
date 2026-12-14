import Phaser from "phaser";
import { setupView, text, goldText } from "../ui/view";
import { button, iconButton, drawSpeaker, drawNote } from "../ui/widgets";
import { sfx } from "../audio/sfx";
import { save } from "../meta/save";
import { CHAPTERS } from "../meta/progression";

export class TitleScene extends Phaser.Scene {
  constructor() { super("Title"); }
  create() {
    const v = setupView(this);
    const { W, H } = v;
    sfx.music("map");
    const bg = this.add.image(W / 2, H / 2, "title_bg");
    bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.06);
    this.tweens.add({ targets: bg, scale: bg.scale * 1.06, duration: 16000, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.add.image(W / 2, H / 2, "vignette").setDisplaySize(W * 1.15, H * 1.05);
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x05030c, 0x05030c, 0x05030c, 0x05030c, 0.0, 0.0, 0.85, 0.85).fillRect(0, H * 0.55, W, H * 0.45);

    // rising embers + god rays
    this.add.particles(0, 0, "spark", {
      x: { min: 0, max: W }, y: H + 10, lifespan: 7000, speedY: { min: -46, max: -18 }, speedX: { min: -10, max: 10 },
      scale: { start: 0.4, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffd27a, 0xc77dff, 0x7cc4ff], blendMode: "ADD", frequency: 140,
    });
    for (let i = 0; i < 3; i++) {
      const ray = this.add.image(W / 2 + (i - 1) * 90, -40, "beam").setDisplaySize(H * 0.9, 90).setRotation(Math.PI / 2 + (i - 1) * 0.25).setOrigin(0, 0.5).setTint(0xffe0a0).setAlpha(0.08).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: ray, alpha: 0.02, duration: 3000 + i * 700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }

    const top = v.top + H * 0.07;
    const glow = this.add.image(W / 2, top + 66, "glow").setDisplaySize(300, 300).setTint(0xb07cff).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, alpha: 0.3, scale: glow.scale * 0.85, duration: 2200, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const emblem = this.add.image(W / 2, top + 66, "emblem").setDisplaySize(128, 128);
    this.tweens.add({ targets: emblem, y: emblem.y - 7, duration: 2600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    emblem.setScale(0); this.tweens.add({ targets: emblem, scale: 128 / emblem.width, duration: 700, ease: "Back.out" });

    const logo = goldText(text(this, W / 2, top + 178, "HEXBOUND", 52, { deco: true, fontStyle: "900", stroke: "#2a1206", strokeThickness: 8, shadow: { offsetX: 0, offsetY: 5, color: "#000", blur: 14, fill: true, stroke: true } }));
    const shine = this.add.image(-80, top + 178, "beam").setDisplaySize(60, 70).setRotation(0.3).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
    this.tweens.add({ targets: shine, x: W + 80, duration: 1400, delay: 1200, repeat: -1, repeatDelay: 3500 });
    const tag = text(this, W / 2, top + 222, "MATCH  ·  CHARGE  ·  DEFEAT", 14, { color: "#e9d6a8", stroke: "#000", strokeThickness: 3 });
    logo.setScale(1.8).setAlpha(0);
    this.tweens.add({ targets: logo, scale: 1, alpha: 1, duration: 700, delay: 200, ease: "Cubic.in", onComplete: () => { this.cameras.main.shake(180, 0.006); sfx.star(0); } });
    tag.setAlpha(0); this.tweens.add({ targets: tag, alpha: 1, delay: 900, duration: 500 });

    // hero line-up
    const heroes = ["hero_aldric", "hero_lumi", "hero_borin"];
    heroes.forEach((k, i) => {
      const x = W / 2 + (i - 1) * 104, y = H - v.bottom - H * 0.36;
      const ring = this.add.image(x, y, "iconbtn").setDisplaySize(96, 96);
      const img = this.add.image(x, y, k).setDisplaySize(70, 70);
      for (const o of [ring, img]) { o.setAlpha(0); this.tweens.add({ targets: o, alpha: 1, y: y, delay: 900 + i * 150, duration: 400 }); }
      this.tweens.add({ targets: [ring, img], y: y - 5, duration: 1600 + i * 200, yoyo: true, repeat: -1, ease: "Sine.inOut", delay: 1400 });
    });

    const py = H - v.bottom - H * 0.19;
    const play = button(this, W / 2, py, 230, 66, save.unlocked > 1 ? "CONTINUE" : "PLAY", () => {
      sfx.whoosh();
      this.cameras.main.fadeOut(350, 5, 3, 12);
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("Map"));
    }, "gold", 26);
    this.tweens.add({ targets: play, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    const ch = CHAPTERS[(save.chapter ?? 1) - 1] ?? CHAPTERS[0];
    text(this, W / 2, py + 52, "Chapter " + ch.id + " · " + ch.name, 13, { color: "#cdb98a", stroke: "#000", strokeThickness: 2 });

    const snd = iconButton(this, W - 30, v.top + 30, 17, (g) => drawSpeaker(g, sfx.sfxOn), () => { sfx.setSfx(!sfx.sfxOn); drawSpeaker((snd as any).icon, sfx.sfxOn); });
    const mus = iconButton(this, W - 74, v.top + 30, 17, (g) => drawNote(g, sfx.musicOn), () => { sfx.setMusic(!sfx.musicOn); drawNote((mus as any).icon, sfx.musicOn); });
    text(this, W / 2, H - v.bottom - 14, "v0.2 · music & art made for Hexbound", 10, { color: "#8a7aa8" });
    this.cameras.main.fadeIn(600, 5, 3, 12);
  }
}
