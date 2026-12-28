import { lastMeasure } from "./viewport";
import Phaser from "phaser";
import { text, goldText } from "./view";
import { alignInk, inkHeight, stackRows } from "./textAlign";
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
  const pw = Math.min(344, W - 24), ph = Math.min(590, H - 40);
  const m = modal(scene, W, H, pw, ph, o.layer);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0; if (o.depth) c.setDepth(o.depth);
  const title = alignInk(goldText(text(scene, W / 2, 0, "Settings", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  const rows = stackRows(py, pw, ph, [inkHeight(title), 76, 64, 64, 28, 36, 36, 40, 22], 9);
  title.setY(rows[0]);
  c.add(title);
  const inset = 42;
  const lab = (s: string, y: number) => c.add(text(scene, px + inset, y, s, 13, { color: "#e7d3a3", stroke: "#000", strokeThickness: 2 }).setOrigin(0, 0.5));
  // screen shake
  const shakeTop = rows[1] - 38;
  c.add(text(scene, W / 2, shakeTop + 6, "Screen shake", 13, { color: "#e7d3a3", stroke: "#000", strokeThickness: 2 }));
  const modes: ["off" | "low" | "full", string][] = [["off", "OFF"], ["low", "LOW"], ["full", "FULL"]];
  const segs: Phaser.GameObjects.Container[] = [];
  const paint = () => segs.forEach((b, i) => { const on = save.shake === modes[i][0]; b.setAlpha(on ? 1 : 0.55); b.setScale(1); });
  modes.forEach(([k, label], i) => {
    const b = button(scene, W / 2 + (i - 1) * 92, shakeTop + 40, 86, 36, label, () => { save.shake = k; persist(); paint(); if (k !== "off") { import("./view").then((v) => v.shakeCam(scene, 400, 0.012)); } }, "gold", 14);
    segs.push(b); c.add(b);
  });
  paint();
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motion = text(scene, W / 2, shakeTop + 70, reduced ? "Reduced motion is on in your device settings" : "Also softens camera zoom punches", 12, { color: "#cfc3ea" });
  if (motion.width > pw - inset * 2) motion.setScale((pw - inset * 2) / motion.width);
  c.add(motion);
  // volumes
  const row = (label: string, y: number, on: () => boolean, toggle: () => void, get: () => number, set: (v: number) => void, done: () => void) => {
    lab(label, y);
    const tb = button(scene, px + pw - inset - 36, y, 72, 28, on() ? "ON" : "OFF", () => { toggle(); (tb.list[3] as Phaser.GameObjects.Text).setText(on() ? "ON" : "OFF"); }, "purple", 12);
    c.add(tb);
    slider(scene, c, px + inset + 15, px + pw - inset - 15, y + 35, get, set, done);
  };
  row("Music", rows[2] - 18, () => save.music, () => sfx.setMusic(!save.music), () => save.musicVol, (v) => sfx.setMusicVol(v), () => {});
  row("Sound effects", rows[3] - 18, () => save.sfx, () => sfx.setSfx(!save.sfx), () => save.sfxVol, (v) => sfx.setSfxVol(v), () => sfx.play("gem2", { vol: 0.8 }));
  // v0.9.0: Beta Mode Unlimited Lives toggle so Derek is never blocked while playtesting
  lab("Beta: Unlimited Lives", rows[4]);
  const betaBtn = button(scene, px + pw - inset - 36, rows[4], 72, 28, save.betaUnlimitedLives ? "ON" : "OFF", () => {
    save.betaUnlimitedLives = !save.betaUnlimitedLives;
    persist();
    (betaBtn.list[3] as Phaser.GameObjects.Text).setText(save.betaUnlimitedLives ? "ON" : "OFF");
  }, save.betaUnlimitedLives ? "gold" : "purple", 12);
  c.add(betaBtn);

  c.add(button(scene, W / 2 - 71, rows[5], 132, 36, "BACK UP PROGRESS", () => openBackup(), "purple", 11.5));
  c.add(button(scene, W / 2 + 71, rows[5], 132, 36, "RESTORE PROGRESS", () => openRestore(), "purple", 11.5));
  c.add(button(scene, W / 2, rows[6], 200, 36, "CREDITS", () => openCredits(scene, W, H, o), "purple", 15));
  c.add(button(scene, W / 2, rows[7], 200, 40, "DONE", () => m.close(o.onClose), "gold", 16));
  // tiny display diagnostics (helps check full-screen sizing on a real phone)
  const lm = lastMeasure, cv = scene.game.canvas.getBoundingClientRect(), sa = getComputedStyle(document.getElementById("safe")!);
  const diag = (lm ? "screen " + lm.screen.join("x") + " | view " + window.innerWidth + "x" + window.innerHeight + " | game " + Math.round(cv.width) + "x" + Math.round(cv.height) : "") + " | inset " + (parseFloat(sa.paddingTop) || 0) + "/" + (parseFloat(sa.paddingBottom) || 0) + (lm?.standalone ? " | app" : " | tab") + " | v0.10.3";
  const diagParts = diag.split(" | ");
  const diagLines = diagParts.length > 3 ? diagParts.slice(0, 2).join(" | ") + "\n" + diagParts.slice(2).join(" | ") : diag;
  const diagText = text(scene, W / 2, rows[8], diagLines, 9.5, { color: "#a99cd0", fontStyle: "400", fontFamily: "Georgia, serif", align: "center", lineSpacing: 2 });
  if (diagText.width > pw - 112) diagText.setScale((pw - 112) / diagText.width);
  c.add(diagText);
  return m;
}

export function openCredits(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = 344, ph = Math.min(650, H - 24);
  const m = modal(scene, W, H, pw, ph, o.layer);
  const { c, px, py } = m;
  c.y = o.yOff ?? 0; c.setDepth((o.depth ?? 0) + 5);
  const title = alignInk(goldText(text(scene, W / 2, 0, "Credits", 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  c.add(title);
  const sections = CREDITS_TEXT.map((s) => {
    const h = alignInk(text(scene, W / 2, 0, s.h.toUpperCase(), 11, { color: "#ffd36b", stroke: "#000", strokeThickness: 2 }));
    const t = alignInk(text(scene, W / 2, 0, s.t, ph < 600 ? 10 : 10.5, { color: "#f2e6cc", align: "center", wordWrap: { width: pw - 76 }, lineSpacing: 2, fontStyle: "700" }));
    c.add([h, t]);
    return { h, t, height: inkHeight(h) + 7 + inkHeight(t) };
  });
  const rows = stackRows(py, pw, ph, [inkHeight(title), ...sections.map((s) => s.height), 40], 9);
  title.setY(rows[0]);
  sections.forEach((s, i) => {
    const top = rows[i + 1] - s.height / 2;
    s.h.setY(top + inkHeight(s.h) / 2);
    s.t.setY(top + inkHeight(s.h) + 7 + inkHeight(s.t) / 2);
  });
  c.add(button(scene, W / 2, rows[rows.length - 1], 170, 40, "BACK", () => m.close(), "gold", 16));
  void px;
  return m;
}
