import Phaser from "phaser";

/** Every scene lays out in a 390-unit-wide design space; the camera zooms that to the real (retina) canvas. */
export const DW = 390;
export let ZOOM = 1;
export interface View { W: number; H: number; z: number; top: number; bottom: number; }

export function safeArea(): { top: number; bottom: number } {
  const el = document.getElementById("safe");
  if (!el) return { top: 0, bottom: 0 };
  const cs = getComputedStyle(el);
  const k = DW / window.innerWidth;
  return { top: (parseFloat(cs.paddingTop) || 0) * k, bottom: (parseFloat(cs.paddingBottom) || 0) * k };
}

export function setupView(scene: Phaser.Scene, scrollY = 0): View {
  const cam = scene.cameras.main;
  const z = scene.scale.width / DW;
  ZOOM = z;
  const H = scene.scale.height / z;
  cam.setZoom(z);
  cam.centerOn(DW / 2, scrollY + H / 2);
  const sa = safeArea();
  return { W: DW, H, z, top: sa.top, bottom: sa.bottom };
}

export const FONT = "Cinzel, Georgia, serif";
export const FONT_DECO = "'Cinzel Decorative', Cinzel, Georgia, serif";

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, opts: Partial<Phaser.Types.GameObjects.Text.TextStyle> & { deco?: boolean } = {}) {
  const { deco, ...style } = opts;
  const t = scene.add.text(x, y, str, {
    fontFamily: deco ? FONT_DECO : FONT,
    fontSize: size + "px",
    fontStyle: "700",
    color: "#f7e7c0",
    resolution: Math.min(4, Math.max(1, ZOOM)),
    ...style,
  });
  t.setOrigin(0.5);
  return t;
}

export function goldText(t: Phaser.GameObjects.Text, stops = ["#fff6c8", "#ffd56b", "#c88a22"]) {
  const g = t.context.createLinearGradient(0, 0, 0, t.height / Math.max(1, ZOOM));
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  t.setFill(g as unknown as string);
  return t;
}

export function tween(scene: Phaser.Scene, cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
  return new Promise((res) => scene.tweens.add({ ...cfg, onComplete: () => res() }));
}
export function wait(scene: Phaser.Scene, ms: number): Promise<void> {
  return new Promise((res) => scene.time.delayedCall(ms, () => res()));
}
export function buzz(ms: number | number[]) {
  try { (navigator as any).vibrate?.(ms); } catch { /* not supported (iOS Safari) */ }
}
