import Phaser from "phaser";
import { save } from "../meta/save";

/** Every scene lays out in a 390-unit-wide design space; the camera zooms that to the real (retina) canvas. */
export const DW = 390;
export let ZOOM = 1;
export interface View { W: number; H: number; z: number; top: number; bottom: number; }

export function safeArea(): { top: number; bottom: number } {
  const k = DW / window.innerWidth;
  const o = new URLSearchParams(location.search).get("inset"); // test override: ?inset=59,34 (CSS px)
  let top = 0, bottom = 0;
  if (o) { const [a, b] = o.split(",").map(Number); top = (a || 0) * k; bottom = (b || 0) * k; }
  else {
    const el = document.getElementById("safe");
    if (el) { const cs = getComputedStyle(el); top = (parseFloat(cs.paddingTop) || 0) * k; bottom = (parseFloat(cs.paddingBottom) || 0) * k; }
  }
  // the home indicator only needs ~24px: let the UI sit close to it while the background fills behind
  return { top, bottom: bottom > 0 ? Math.max(6, bottom - 10) : 0 };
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

// ---------- motion settings ----------
/** 0 when screen shake is off, 1 for Low, 2 for Full. */
export function shakeLevel() { return save.shake === "off" ? 0 : save.shake === "low" ? 1 : 2; }
let activeShake: { stop: () => void } | null = null;
/**
 * Smooth camera shake: damped sine wobble (no random jitter), amplitude in design px, hard capped.
 * "intensity" uses the same scale as the old Phaser shake (0.006 gentle .. 0.014 big); Low = about half of the old force.
 */
export function shakeCam(scene: Phaser.Scene, ms: number, intensity: number) {
  const lv = shakeLevel(); if (!lv) return;
  const cam = scene.cameras.main;
  const amp = Math.min(lv === 1 ? 2.6 : 4.5, intensity * DW * 0.5 * lv);
  if (amp < 0.4) return;
  activeShake?.stop();
  const dur = Math.min(650, ms * 0.7);
  let px = 0, py = 0;
  const ph = Math.random() * 6;
  const tw = scene.tweens.addCounter({
    from: 0, to: 1, duration: dur,
    onUpdate: (t) => {
      const p = t.getValue() ?? 0, env = (1 - p) * (1 - p) * Math.min(1, p * 12 + 0.25);
      const nx = Math.sin(p * dur * 0.034 + ph) * amp * env, ny = Math.cos(p * dur * 0.027 + ph * 1.7) * amp * env * 0.8;
      cam.scrollX += nx - px; cam.scrollY += ny - py; px = nx; py = ny;
    },
    onComplete: () => { cam.scrollX -= px; cam.scrollY -= py; px = py = 0; activeShake = null; },
  });
  const me = { stop: () => { tw.stop(); cam.scrollX -= px; cam.scrollY -= py; px = py = 0; } };
  activeShake = me;
}
/** Scales camera punch-zoom: Off 0, Low 0.6, Full 1. */
export function punchScale() { const l = shakeLevel(); return l === 0 ? 0 : l === 1 ? 0.6 : 1; }
