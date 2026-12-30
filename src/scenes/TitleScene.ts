import Phaser from "phaser";
import { circleTexture } from "../ui/widgets";
import { setupView, text, goldText, shakeCam, goScene, settleCam } from "../ui/view";
import { button, iconButton, drawGear } from "../ui/widgets";
import { openSettings } from "../ui/settings";
import { sfx } from "../audio/sfx";
import { save } from "../meta/save";
import { CHAPTERS } from "../meta/progression";

export class TitleScene extends Phaser.Scene {
  /** v0.8: iOS only starts audio inside a touch, so the first visit shows a "Tap to begin" splash. Once audio is
   *  running (or after the first tap) the title opens straight to the Continue button. */
  static begun = false;
  constructor() { super("Title"); }
  update() { settleCam(this); }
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

    const logo = goldText(text(this, W / 2, top + 172, "HEXBOUND", 52, { deco: true, fontStyle: "900", stroke: "#2a1206", strokeThickness: 8, shadow: { offsetX: 0, offsetY: 5, color: "#000", blur: 14, fill: true, stroke: true } }));
    if (logo.width > W - 28) logo.setScale((W - 28) / logo.width);
    const logoTargetScale = logo.scaleX;
    const shine = this.add.image(-80, top + 172, "beam").setDisplaySize(60, 70).setRotation(0.3).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
    this.tweens.add({ targets: shine, x: W + 80, duration: 1400, delay: 1200, repeat: -1, repeatDelay: 3500 });
    // v0.9.0: crisp ornate ARCANE MATCH subtitle flanked by delicate gold hairlines
    const subY = top + 214;
    const sub = goldText(text(this, W / 2, subY, "ARCANE MATCH", 17, { deco: true, fontStyle: "900", stroke: "#1f0e04", strokeThickness: 4, letterSpacing: 3, shadow: { offsetX: 0, offsetY: 2, color: "#000", blur: 8, fill: true, stroke: true } }));
    const subLines = this.add.graphics();
    const lw = Math.min(48, Math.max(18, (W - sub.width) / 2 - 36));
    subLines.lineStyle(1.5, 0xd9a94a, 0.85);
    subLines.lineBetween(W / 2 - sub.width / 2 - 12 - lw, subY, W / 2 - sub.width / 2 - 12, subY);
    subLines.lineBetween(W / 2 + sub.width / 2 + 12, subY, W / 2 + sub.width / 2 + 12 + lw, subY);
    subLines.fillStyle(0xffe08a, 1);
    subLines.fillCircle(W / 2 - sub.width / 2 - 10, subY, 2.2);
    subLines.fillCircle(W / 2 + sub.width / 2 + 10, subY, 2.2);
    const tag = text(this, W / 2, top + 240, "MATCH  ·  CHARGE  ·  DEFEAT", 12, { color: "#e9d6a8", stroke: "#000", strokeThickness: 3 });
    logo.setScale(logoTargetScale * 1.8).setAlpha(0);
    this.tweens.add({ targets: logo, scale: logoTargetScale, alpha: 1, duration: 700, delay: 200, ease: "Cubic.in", onComplete: () => { shakeCam(this, 180, 0.006); sfx.star(0); } });
    sub.setAlpha(0); subLines.setAlpha(0);
    this.tweens.add({ targets: [sub, subLines], alpha: 1, delay: 750, duration: 480 });
    tag.setAlpha(0); this.tweens.add({ targets: tag, alpha: 1, delay: 980, duration: 500 });

    // hero line-up (the active party)
    const keys = ["hero_aldric", "hero_lumi", "hero_borin", "hero_valka"];
    const heroes = (save.party ?? [0, 1, 2]).map((h) => keys[h] ?? keys[0]);
    const py = H - v.bottom - H * 0.19;
    const revealParts: Phaser.GameObjects.GameObject[] = [];
    const reveal = (instant: boolean) => {
      heroes.forEach((k, i) => {
        const x = W / 2 + (i - 1) * 104, y = H - v.bottom - H * 0.36;
        const ring = this.add.image(x, y, "iconbtn").setDisplaySize(96, 96);
        const img = this.add.image(x, y, circleTexture(this, k)).setDisplaySize(70, 70);
        const halo = this.add.image(x, y, "glow").setDisplaySize(150, 150).setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
        halo.setDepth(-1);
        for (const o of [ring, img]) { o.setAlpha(0).setY(y + 26).setScale(o.scale * 0.6); this.tweens.add({ targets: o, alpha: 1, y, scale: o.scale / 0.6, delay: (instant ? 900 : 120) + i * 140, duration: 520, ease: "Back.out" }); }
        if (!instant) this.tweens.add({ targets: halo, alpha: { from: 0.9, to: 0 }, delay: 120 + i * 140, duration: 900 });
        this.tweens.add({ targets: [ring, img], y: y - 5, duration: 1600 + i * 200, yoyo: true, repeat: -1, ease: "Sine.inOut", delay: (instant ? 1400 : 800) + i * 140 });
        revealParts.push(ring, img, halo);
      });
      const play = button(this, W / 2, py, 230, 66, save.unlocked > 1 ? "CONTINUE" : "PLAY", () => {
        sfx.whoosh();
        goScene(this, "Map", undefined, { fade: 350, zoom: false });
      }, "gold", 26);
      play.setAlpha(0).setScale(0.7);
      this.tweens.add({ targets: play, alpha: 1, scale: 1, delay: instant ? 600 : 520, duration: 420, ease: "Back.out", onComplete: () => this.tweens.add({ targets: play, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: "Sine.inOut" }) });
      const ch = CHAPTERS[(save.chapter ?? 1) - 1] ?? CHAPTERS[0];
      const chT = text(this, W / 2, py + 52, "Chapter " + ch.id + " · " + ch.name, 13, { color: "#cdb98a", stroke: "#000", strokeThickness: 2 });
      chT.setAlpha(0); this.tweens.add({ targets: chT, alpha: 1, delay: instant ? 800 : 700, duration: 400 });
      (window as any).__title = { begun: true };
    };
    const running = sfx.ctx?.state === "running";
    if (TitleScene.begun || running) { TitleScene.begun = true; reveal(true); }
    else {
      // "Tap to begin": same art, a softly pulsing gold prompt; the first touch unlocks audio and starts the theme
      const tapY = H - v.bottom - H * 0.27;
      const halo = this.add.image(W / 2, tapY, "glow").setDisplaySize(320, 110).setTint(0xffc75a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25);
      const tap = goldText(text(this, W / 2, tapY, "TAP TO BEGIN", 30, { deco: true, fontStyle: "900", stroke: "#2a1206", strokeThickness: 6, shadow: { offsetX: 0, offsetY: 3, color: "#000", blur: 10, fill: true, stroke: true } }));
      const hint = text(this, W / 2, tapY + 34, "sound on for the full adventure", 11, { color: "#bfa8e0", stroke: "#000", strokeThickness: 2 });
      for (const o of [tap, hint, halo]) o.setAlpha(0);
      this.tweens.add({ targets: [tap, hint], alpha: 1, delay: 1100, duration: 600 });
      this.tweens.add({ targets: halo, alpha: { from: 0.12, to: 0.4 }, scale: { from: halo.scale * 0.9, to: halo.scale * 1.08 }, delay: 1100, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.tweens.add({ targets: tap, scale: { from: 0.96, to: 1.04 }, alpha: { from: 0.7, to: 1 }, delay: 1700, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      (window as any).__title = { begun: false };
      const begin = () => {
        if (TitleScene.begun) return;
        TitleScene.begun = true;
        sfx.unlock();
        sfx.music("map");
        sfx.star(1);
        this.tweens.killTweensOf([tap, hint, halo]);
        this.tweens.add({ targets: [tap, hint], alpha: 0, scale: 1.15, duration: 260, ease: "Quad.in", onComplete: () => { tap.destroy(); hint.destroy(); } });
        this.tweens.add({ targets: halo, alpha: 0, duration: 300, onComplete: () => halo.destroy() });
        const flash = this.add.image(W / 2, tapY, "glow").setDisplaySize(60, 60).setTint(0xffe7a6).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: flash, displayWidth: W * 1.6, displayHeight: W * 1.6, alpha: 0, duration: 650, ease: "Quad.out", onComplete: () => flash.destroy() });
        reveal(false);
      };
      this.input.once("pointerdown", begin);
    }

    iconButton(this, W - 30, v.top + 30, 17, drawGear, () => openSettings(this, W, H));
    text(this, W / 2, H - v.bottom - 14, "v0.10.11 · Hexbound: Arcane Match", 11.5, { color: "#b3a4d0" });
    this.cameras.main.fadeIn(600, 5, 3, 12);
  }
}
