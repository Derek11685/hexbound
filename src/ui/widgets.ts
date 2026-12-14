import Phaser from "phaser";
import { text } from "./view";
import { sfx } from "../audio/sfx";

export const GOLD = 0xd9a94a, GOLD_HI = 0xffe08a, GOLD_DK = 0x7a5418, INK = 0x0d0818, PLUM = 0x1c1233;

/** Ornate dark panel with a double gold frame and corner gems. */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = 14, alpha = 0.94) {
  g.fillStyle(0x000000, 0.45).fillRoundedRect(x + 3, y + 5, w, h, r);
  g.fillGradientStyle(0x2a1a48, 0x2a1a48, 0x120a22, 0x120a22, alpha).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(3, GOLD, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(1, GOLD_HI, 0.5).strokeRoundedRect(x + 1.5, y + 1.5, w - 3, h - 3, r - 1);
  g.lineStyle(1.2, GOLD_DK, 0.9).strokeRoundedRect(x + 6, y + 6, w - 12, h - 12, Math.max(2, r - 5));
  const gem = (cx: number, cy: number) => {
    g.fillStyle(GOLD, 1).fillPoints([{ x: cx, y: cy - 6 }, { x: cx + 6, y: cy }, { x: cx, y: cy + 6 }, { x: cx - 6, y: cy }], true);
    g.fillStyle(0x9b5cff, 1).fillCircle(cx, cy, 2.4);
  };
  gem(x + w / 2, y); gem(x + w / 2, y + h);
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, r = 14) {
  const g = scene.add.graphics();
  drawPanel(g, x, y, w, h, r);
  return g;
}

export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, kind: "gold" | "purple" | "red" = "gold", size = 20) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const cols = kind === "gold" ? [0xffe7a0, 0xd99a2b, 0x8a5a12] : kind === "purple" ? [0xb98cff, 0x6a33c9, 0x2e1263] : [0xff9a8a, 0xc8323a, 0x5e0f16];
  g.fillStyle(0x000000, 0.45).fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, h / 2.6);
  g.fillGradientStyle(cols[0], cols[0], cols[1], cols[1], 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2.6);
  g.lineStyle(2.5, cols[2], 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2.6);
  g.lineStyle(1.5, 0xffffff, 0.35).strokeRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h * 0.45, h / 4);
  const t = text(scene, 0, 1, label, size, { color: kind === "gold" ? "#3a2104" : "#fff4e0", stroke: kind === "gold" ? "#ffe9b0" : "#1a0b2e", strokeThickness: 2 });
  c.add([g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { scene.tweens.add({ targets: c, scale: 0.92, duration: 70, yoyo: true }); });
  c.on("pointerup", () => { sfx.click(); onClick(); });
  return c;
}

/** Small round icon button (sound toggles, menu, back). draw() paints the icon at the origin. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, r: number, draw: (g: Phaser.GameObjects.Graphics) => void, onClick: () => void) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.4).fillCircle(1, 3, r);
  g.fillGradientStyle(0x3a2766, 0x3a2766, 0x150b29, 0x150b29, 1).fillCircle(0, 0, r);
  g.lineStyle(2.5, GOLD, 1).strokeCircle(0, 0, r);
  const icon = scene.add.graphics();
  draw(icon);
  c.add([g, icon]);
  c.setSize(r * 2.2, r * 2.2);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => scene.tweens.add({ targets: c, scale: 0.88, duration: 70, yoyo: true }));
  c.on("pointerup", () => { sfx.click(); onClick(); });
  (c as any).icon = icon;
  return c;
}

export function drawSpeaker(g: Phaser.GameObjects.Graphics, on: boolean) {
  g.clear();
  g.fillStyle(0xf7e7c0, 1);
  g.fillRect(-8, -4, 5, 8);
  g.fillTriangle(-4, -4, 3, -9, 3, 9);
  g.fillTriangle(-4, -4, 3, 9, -4, 4);
  g.lineStyle(2, 0xf7e7c0, 1);
  if (on) { g.beginPath(); g.arc(4, 0, 5, -0.9, 0.9); g.strokePath(); g.beginPath(); g.arc(4, 0, 9, -0.9, 0.9); g.strokePath(); }
  else { g.lineStyle(2.5, 0xff6b6b, 1); g.lineBetween(5, -6, 13, 6); g.lineBetween(13, -6, 5, 6); }
}
export function drawNote(g: Phaser.GameObjects.Graphics, on: boolean) {
  g.clear();
  g.fillStyle(0xf7e7c0, 1);
  g.fillEllipse(-4, 6, 8, 6); g.fillEllipse(6, 4, 8, 6);
  g.fillRect(-1, -8, 2, 14); g.fillRect(9, -10, 2, 14);
  g.fillPoints([{ x: -1, y: -8 }, { x: 11, y: -10 }, { x: 11, y: -6 }, { x: -1, y: -4 }], true);
  if (!on) { g.lineStyle(2.5, 0xff6b6b, 1); g.lineBetween(-10, -10, 12, 12); }
}
export function drawBars(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf7e7c0, 1);
  for (const y of [-6, 0, 6]) g.fillRoundedRect(-8, y - 1.5, 16, 3, 1.5);
}
export function drawBack(g: Phaser.GameObjects.Graphics) {
  g.lineStyle(3, 0xf7e7c0, 1);
  g.beginPath(); g.moveTo(3, -7); g.lineTo(-4, 0); g.lineTo(3, 7); g.strokePath();
}
