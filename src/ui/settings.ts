import { lastMeasure } from "./viewport";
import Phaser from "phaser";
import { text, goldText } from "./view";
import { button, modal, GOLD } from "./widgets";
import { save, persist } from "../meta/save";
import { sfx } from "../audio/sfx";
import { openBackup, openRestore } from "./backup";

export const CREDITS_TEXT: { h: string; t: string }[] = [
  { h: "Music", t: "Original score made for Hexbound on Suno: map, battle and boss themes, plus map, battle and boss themes for Frostfang Peaks (Frost Wyrm), Webwood Hollow (Widow of the Webwood), Clockwork Foundry (Clockwork Golem) and Mirefen Bog (Morwenna)." },
  { h: "Sound effects", t: "\"100 CC0 SFX\", \"100 CC0 SFX #2\" and \"80 CC0 RPG SFX\" by rubberduck (CC0)\n\"Magic SFX Sample\" by ViRiX (CC-BY 3.0)\n\"Fantasy Sound Effects Library\" by Little Robot Sound Factory (CC-BY 3.0)\n\"Won! (Orchestral winning jingle)\" by spuispuin (CC-BY 4.0)\nSource: opengameart.org" },
  { h: "Art", t: "Characters, gems, frames and backgrounds generated for Hexbound with AI image tools, then cut out and edited for the game." },
  { h: "Tech", t: "Built with Phaser 3 (MIT). Fonts: Cinzel and Cinzel Decorative (SIL OFL)." },
];

interface Opts { layer?: Phaser.GameObjects.Layer; yOff?: number; depth?: number; onClose?: () => void; }

function slider(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x0: number, x1: number, y: number, get: () => number, set: (v: number) => void, done: () => void) {
  const g = scene.add.graphics();
  const knob = scene.add.image(0, y, "iconbtn").setDisplaySize(30, 30);
  const draw = () => {
    const v = get(); g.clear();
    g.fillStyle(0x000000, 0.75).fillRoundedRect(x0, y - 6, x1 - x0, 12, 6);
    g.fillStyle(0x6fc6ff, 1).fillRoundedRect(x0 + 1.5, y - 4.5, Math.max(2, (x1 - x0 - 3) * v), 9, 4.5);
    g.lineStyle(1.5, GOLD, 1).strokeRoundedRect(x0, y - 6, x1 - x0, 12, 6);
    knob.x = x0 + (x1 - x0) * v;
  };
  draw();
  const zone = scene.add.zone((x0 + x1) / 2, y, x1 - x0 + 36, 36).setInteractive();
  let down = false;
  const upd = (p: Phaser.Input.Pointer) => { set(Phaser.Math.Clamp((p.worldX - x0) / (x1 - x0), 0, 1)); draw(); };
  zone.on("pointerdown", (p: Phaser.Input.Pointer) => { down = true; upd(p); });
  const mv = (p: Phaser.Input.Pointer) => { if (down && p.isDown) upd(p); };
  const up = () => { if (down) { down = false; done(); } };
  scene.input.on("pointermove", mv); scene.input.on("pointerup", up);
  c.once(Phaser.GameObjects.Events.DESTROY, () => { scene.input.off("pointermove", mv); scene.input.off("pointerup", up); });
  c.add([g, knob, zone]);
}

export function openSettings(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(344, W - 24), ph = Math.min(556, H - 40);
  const m = modal(scene, W, H, pw, ph, o.layer);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0; if (o.depth) c.setDepth(o.depth);
  c.add(goldText(text(scene, W / 2, py + 42, "Settings", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  const lab = (s: string, y: number) => c.add(text(scene, px + 30, y, s, 13, { color: "#e7d3a3", stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5));
  // screen shake
  lab("Screen shake", py + 92);
  const modes: ["off" | "low" | "full", string][] = [["off", "OFF"], ["low", "LOW"], ["full", "FULL"]];
  const segs: Phaser.GameObjects.Container[] = [];
  const paint = () => segs.forEach((b, i) => { const on = save.shake === modes[i][0]; b.setAlpha(on ? 1 : 0.55); b.setScale(on ? 1.04 : 0.96); });
  modes.forEach(([k, label], i) => {
    const b = button(scene, W / 2 + (i - 1) * 98, py + 128, 90, 36, label, () => { save.shake = k; persist(); paint(); if (k !== "off") { import("./view").then((v) => v.shakeCam(scene, 400, 0.012)); } }, "gold", 14);
    segs.push(b); c.add(b);
  });
  paint();
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  c.add(text(scene, W / 2, py + 162, reduced ? "Reduced motion is on in your device settings": "Also softens camera zoom punches", 12, { color: "#cfc3ea" }));
  // volumes
  const row = (label: string, y: number, on: () => boolean, toggle: () => void, get: () => number, set: (v: number) => void, done: () => void) => {
    lab(label, y);
    const tb = button(scene, px + pw - 62, y, 72, 28, on() ? "ON" : "OFF", () => { toggle(); (tb.list[3] as Phaser.GameObjects.Text).setText(on() ? "ON" : "OFF"); }, "purple", 12);
    c.add(tb);
    slider(scene, c, px + 36, px + pw - 36, y + 34, get, set, done);
  };
  row("Music", py + 206, () => save.music, () => sfx.setMusic(!save.music), () => save.musicVol, (v) => sfx.setMusicVol(v), () => {});
  row("Sound effects", py + 284, () => save.sfx, () => sfx.setSfx(!save.sfx), () => save.sfxVol, (v) => sfx.setSfxVol(v), () => sfx.play("gem2", { vol: 0.8 }));
  // v0.9.0: Beta Mode Unlimited Lives toggle so Derek is never blocked while playtesting
  lab("Beta: Unlimited Lives", py + 344);
  const betaBtn = button(scene, px + pw - 62, py + 344, 72, 28, save.betaUnlimitedLives ? "ON" : "OFF", () => {
    save.betaUnlimitedLives = !save.betaUnlimitedLives;
    persist();
    (betaBtn.list[3] as Phaser.GameObjects.Text).setText(save.betaUnlimitedLives ? "ON" : "OFF");
  }, save.betaUnlimitedLives ? "gold" : "purple", 12);
  c.add(betaBtn);

  c.add(button(scene, W / 2 - 76, py + 394, 144, 36, "BACK UP PROGRESS", () => openBackup(), "purple", 11.5));
  c.add(button(scene, W / 2 + 76, py + 394, 144, 36, "RESTORE PROGRESS", () => openRestore(), "purple", 11.5));
  c.add(button(scene, W / 2, py + 442, 190, 38, "CREDITS", () => openCredits(scene, W, H, o), "purple", 15));
  c.add(button(scene, W / 2, py + 488, 190, 40, "DONE", () => m.close(o.onClose), "gold", 16));
  // tiny display diagnostics (helps check full-screen sizing on a real phone)
  const lm = lastMeasure, cv = scene.game.canvas.getBoundingClientRect(), sa = getComputedStyle(document.getElementById("safe")!);
  const diag = (lm ? "screen " + lm.screen.join("x") + " | view " + window.innerWidth + "x" + window.innerHeight + " | game " + Math.round(cv.width) + "x" + Math.round(cv.height) : "") + " | inset " + (parseFloat(sa.paddingTop) || 0) + "/" + (parseFloat(sa.paddingBottom) || 0) + (lm?.standalone ? " | app" : " | tab") + " | v0.10.1";
  c.add(text(scene, W / 2, py + ph - 46, diag, 9.5, { color: "#a99cd0", fontStyle: "400", fontFamily: "Georgia, serif" }));
  return m;
}

export function openCredits(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = 344, ph = 500;
  const m = modal(scene, W, H, pw, ph, o.layer);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0; c.setDepth((o.depth ?? 0) + 5);
  c.add(goldText(text(scene, W / 2, py + 42, "Credits", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  let y = py + 78;
  for (const s of CREDITS_TEXT) {
    const h = text(scene, W / 2, y, s.h.toUpperCase(), 11, { color: "#ffd36b", stroke: "#000", strokeThickness: 2 });
    const t = text(scene, W / 2, y + 12, s.t, 11, { color: "#f2e6cc", align: "center", wordWrap: { width: pw - 70 }, lineSpacing: 2, fontStyle: "700" }).setOrigin(0.5, 0);
    c.add([h, t]);
    y += 12 + t.height + 14;
  }
  c.add(button(scene, W / 2, py + ph - 44, 170, 40, "BACK", () => m.close(), "gold", 16));
  return m;
}
