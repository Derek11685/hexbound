import Phaser from "phaser";
import { text } from "./view";
import { alignInk, alignContainerText } from "./textAlign";
import { sfx } from "../audio/sfx";

export const GOLD = 0xd9a94a, GOLD_HI = 0xffe08a, GOLD_DK = 0x7a5418, INK = 0x0d0818, PLUM = 0x1c1233;

/** Small vector panel for compact HUD bits (painted frames are used for anything big). */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = 14, alpha = 0.94) {
  g.fillStyle(0x000000, 0.45).fillRoundedRect(x + 2, y + 4, w, h, r);
  g.fillGradientStyle(0x2a1a48, 0x2a1a48, 0x120a22, 0x120a22, alpha).fillRoundedRect(x, y, w, h, r);
  g.lineStyle(2.5, GOLD, 1).strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(1, GOLD_HI, 0.45).strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, Math.max(2, r - 2));
}

/** Painted ornate gold + leather frame (nine-slice), x/y = top-left. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: "panel" | "topbar" | "card" = "panel", maxScale?: number) {
  const spec = kind === "panel" ? { k: "ui_panel", s: 0.34, l: 110, r: 110, t: 110, b: 110 } : kind === "topbar" ? { k: "ui_topbar", s: 0.3, l: 120, r: 120, t: 100, b: 100 } : { k: "ui_card", s: 0.3, l: 70, r: 70, t: 80, b: 120 };
  const s = Math.min(maxScale ?? spec.s, w / (spec.l + spec.r + 4), h / (spec.t + spec.b + 4));
  const n = scene.add.nineslice(x + w / 2, y + h / 2, spec.k, undefined, w / s, h / s, spec.l, spec.r, spec.t, spec.b).setScale(s);
  return n;
}

/**
 * v0.7.3: ornate carved-gold frames cut from the MOVES box art (corners kept, plain rails tiled, purple leather fill),
 * drawn as nine-slices. x/y = top-left.
 */
export function ornateFrame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: "hud" | "bar" = "hud") {
  if (kind === "hud") {
    const l = 54, t = 40;
    const s = Math.min(0.3, w / (2 * l + 8), h / (2 * t + 8));
    return scene.add.nineslice(x + w / 2, y + h / 2, "ui_hud", undefined, w / s, h / s, l, l, t, t).setScale(s);
  }
  // bar frame: scale by height so the gold rails and end caps keep their proportions
  const l = 46, t = 30;
  const s = Math.min(h / 64, w / (2 * l + 8));
  return scene.add.nineslice(x + w / 2, y + h / 2, "ui_bar", undefined, w / s, h / s, l, l, t, t).setScale(s);
}

export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, kind: "gold" | "purple" | "red" = "gold", size = 20) {
  const c = scene.add.container(x, y);
  const key = kind === "gold" ? "btn_gold" : "btn_purple";
  const th = kind === "gold" ? 97 : 91;
  const s = h / th;
  const shadow = scene.add.nineslice(2, 4, key, undefined, w / s, th, 46, 46, 0, 0).setScale(s).setTintFill(0x000000).setAlpha(0.4);
  const bg = scene.add.nineslice(0, 0, key, undefined, w / s, th, 46, 46, 0, 0).setScale(s);
  if (kind === "red") bg.setTint(0xff8a80);
  const shine = scene.add.nineslice(0, 0, key, undefined, w / s, th, 46, 46, 0, 0).setScale(s).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  // The painted button face sits slightly above the texture centre because of its lower bevel.
  const faceY = h * (kind === "gold" ? (47 / 97 - 0.5) : (43.5 / 91 - 0.5));
  const t = alignInk(text(scene, 0, faceY, label, size, { color: kind === "gold" ? "#3a2104" : "#fff4e0", stroke: kind === "gold" ? "#ffe9b0" : "#1a0b2e", strokeThickness: 2.5 }));
  if (t.width > w - 30) t.setScale((w - 30) / t.width);
  c.add([shadow, bg, shine, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { scene.tweens.add({ targets: c, scale: 0.92, duration: 70, yoyo: true }); shine.setAlpha(0.35); scene.tweens.add({ targets: shine, alpha: 0, duration: 250 }); });
  c.on("pointerup", () => { sfx.unlock(); sfx.click(); onClick(); });
  return c;
}

/** Round painted gold icon button. draw() paints a vector icon at the origin, or pass an image key. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, r: number, draw: ((g: Phaser.GameObjects.Graphics) => void) | string, onClick: () => void) {
  const c = scene.add.container(x, y);
  const bg = scene.add.image(0, 0, "iconbtn").setDisplaySize(r * 2.3, r * 2.3);
  let icon: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;
  if (typeof draw === "string") icon = scene.add.image(0, 0, draw).setDisplaySize(r * 1.5, r * 1.5);
  else { icon = scene.add.graphics(); draw(icon as Phaser.GameObjects.Graphics); icon.setScale(r / 16); }
  c.add([bg, icon]);
  c.setSize(r * 2.3, r * 2.3);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => scene.tweens.add({ targets: c, scale: 0.88, duration: 70, yoyo: true }));
  c.on("pointerup", () => { sfx.unlock(); sfx.click(); onClick(); });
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
export function drawSword(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf7e7c0, 1);
  g.fillPoints([{ x: -1.5, y: -10 }, { x: 1.5, y: -10 }, { x: 1.5, y: 4 }, { x: -1.5, y: 4 }], true);
  g.fillTriangle(-1.5, -10, 1.5, -10, 0, -13);
  g.fillRect(-6, 4, 12, 2.5); g.fillRect(-1.2, 6.5, 2.4, 5);
}

/** Dim overlay + painted modal frame; returns the container and inner rect. */
export function modal(scene: Phaser.Scene, W: number, H: number, pw: number, ph: number, layer?: Phaser.GameObjects.Layer) {
  const c = scene.add.container(0, 0);
  layer?.add(c);
  sfx.play("whoosh", { vol: 0.22, rate: 1.4 });
  const dim = scene.add.rectangle(W / 2, H / 2, W + 300, H + 300, 0x05030c, 0.72).setInteractive();
  const px = (W - pw) / 2, py = (H - ph) / 2;
  const fr = panel(scene, px, py, pw, ph, "panel");
  // Keep the entire top medallion inside the fixed slice so it does not stretch into the title.
  if (ph / fr.scaleY >= 238) fr.setSlices(fr.width, fr.height, 110, 110, 124, 110);
  c.add([dim, fr]);
  // Every label placed in a modal is aligned by its visible glyphs.
  const add = c.add.bind(c);
  c.add = ((child: Phaser.GameObjects.GameObject | Phaser.GameObjects.GameObject[]) => {
    const result = add(child as Phaser.GameObjects.GameObject[]);
    for (const o of Array.isArray(child) ? child : [child]) {
      if (o instanceof Phaser.GameObjects.Text) alignInk(o);
      else if (o instanceof Phaser.GameObjects.Container) alignContainerText(o);
    }
    return result;
  }) as typeof c.add;
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 200 });
  fr.setScale(fr.scaleX * 0.85);
  scene.tweens.add({ targets: fr, scale: fr.scaleX / 0.85, duration: 320, ease: "Back.out" });
  return { c, px, py, close: (cb?: () => void) => scene.tweens.add({ targets: c, alpha: 0, duration: 160, onComplete: () => { c.destroy(); cb?.(); } }) };
}

export function drawGear(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf7e7c0, 1);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.fillCircle(Math.cos(a) * 9, Math.sin(a) * 9, 2.6); }
  g.fillCircle(0, 0, 8.2);
  g.fillStyle(0x2a1a48, 1).fillCircle(0, 0, 3.6);
}

/** Gold coin icon texture ("coin_ui"), shared by the map and Heroes screens. */
export function ensureCoin(scene: Phaser.Scene) {
  if (scene.textures.exists("coin_ui")) return;
  const g = scene.make.graphics({}, false);
  g.fillStyle(0x7a4a08, 1).fillCircle(32, 34, 28);
  g.fillStyle(0xe0a020, 1).fillCircle(32, 31, 28);
  g.fillStyle(0xffd76a, 1).fillCircle(32, 29, 23);
  g.lineStyle(3, 0xb87a10, 1).strokeCircle(32, 30, 19);
  g.fillStyle(0xfff2b0, 0.9).fillEllipse(24, 20, 14, 8);
  g.fillStyle(0xb87a10, 1).fillRect(29, 19, 6, 22); g.fillRect(24, 24, 16, 4); g.fillRect(24, 32, 16, 4);
  g.generateTexture("coin_ui", 64, 64); g.destroy();
}

/**
 * v0.7.2: circular crop of a square portrait, pre-baked to a canvas texture (no masks, so it scrolls and scales
 * with its container). Cached per source key.
 */
export function circleTexture(scene: Phaser.Scene, key: string): string {
  const out = key + "__circle";
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(key).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const size = 256;
  const c = document.createElement("canvas"); c.width = size; c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  // cover-fit the source into the square
  const sw = src.width, sh = src.height, s = Math.max(size / sw, size / sh);
  ctx.drawImage(src, (size - sw * s) / 2, (size - sh * s) / 2, sw * s, sh * s);
  scene.textures.addCanvas(out, c);
  return out;
}
