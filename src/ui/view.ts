import Phaser from "phaser";
import { save } from "../meta/save";

/** Every scene lays out in a 390-unit-wide design space; the camera zooms that to the real (retina) canvas. */
export const DW = 390;
export let ZOOM = 1;
export interface View { W: number; H: number; z: number; top: number; bottom: number; bleedX?: number; }

export function safeArea(designW = DW): { top: number; bottom: number } {
  const k = designW / window.innerWidth;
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

export function setupView(scene: Phaser.Scene, scrollY = 0, minH = 0): View {
  if (!leaving.has(scene)) { const f = fxOf(scene); if (f.rest.free) f.rest.free = false; transitionDone(); }
  const rawZ = scene.scale.width / DW;
  const rawH = scene.scale.height / rawZ;
  const z = minH > 0 && rawH < minH ? scene.scale.height / minH : rawZ;
  ZOOM = z;
  const H = scene.scale.height / z;
  const visW = scene.scale.width / z;
  const bleedX = Math.max(0, (visW - DW) / 2);
  setCamRest(scene, z, DW / 2, scrollY + H / 2);
  const sa = safeArea(visW);
  return { W: DW, H, z, top: sa.top, bottom: sa.bottom, bleedX };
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

// ---------- scene transitions ----------
const leaving = new WeakSet<Phaser.Scene>();
let transitionUntil = 0;
/** True while a scene change is in flight: the viewport watcher waits instead of measuring/relayouting. */
export function inTransition() { return performance.now() < transitionUntil; }
function transitionDone() { transitionUntil = 0; }
/**
 * Leaves "from" for scene "key" exactly once: repeated taps are ignored, the camera fades out (optional
 * zoom-in), then the target starts once and every other running scene (besides the target) is stopped.
 */
export function goScene(from: Phaser.Scene, key: string, data?: object, o: { fade?: number; zoom?: boolean } = {}) {
  if (leaving.has(from)) return false;
  leaving.add(from);
  const fade = o.fade ?? 300;
  transitionUntil = performance.now() + fade + 2500;
  stopCamFx(from); setCamFree(from, true);
  const cam = from.cameras.main;
  if (o.zoom !== false) from.tweens.add({ targets: cam, zoom: cam.zoom * 1.05, duration: fade, ease: "Sine.easeIn" });
  let done = false;
  const start = () => {
    if (done) return; done = true;
    const sm = from.game.scene;
    for (const sc of sm.getScenes(true)) if (sc !== from && sc.scene.key !== key && sc.scene.key !== "Boot") sm.stop(sc.scene.key);
    from.scene.start(key, data);
  };
  cam.once("camerafadeoutcomplete", start);
  cam.fadeOut(fade, 5, 3, 12);
  from.time.delayedCall(fade + 400, start); // safety: the fade event can be lost if the camera was reset
  return true;
}

// ---------- camera rest state ----------
// Every scene's camera has one fixed rest pose (zoom + centre). Shake and punch are pure offsets from it,
// computed fresh each frame and always ending exactly on it, so overlapping effects can never leave the view
// zoomed or shifted. While "free" (a cinematic pan), shake falls back to relative offsets and punch is skipped.
export interface CamRest { z: number; cx: number; cy: number; free: boolean; }
interface CamFx { rest: CamRest; sx: number; sy: number; pz: number; shake?: Phaser.Tweens.Tween; punch?: Phaser.Tweens.Tween; }
const camFx = new WeakMap<Phaser.Scene, CamFx>();
function fxOf(scene: Phaser.Scene): CamFx {
  let f = camFx.get(scene);
  if (!f) {
    f = { rest: { z: 1, cx: 0, cy: 0, free: false }, sx: 0, sy: 0, pz: 0 };
    camFx.set(scene, f);
    const ff = f;
    // Scene objects are reused by Phaser across restarts: every run must start from a clean camera state.
    // (v0.4 bug: "free" stayed true after a scene left via go(), so the next run never set its zoom -> world drawn at 1/dpr.)
    scene.events.on(Phaser.Scenes.Events.SHUTDOWN, () => { ff.shake?.stop(); ff.punch?.stop(); ff.shake = ff.punch = undefined; ff.sx = ff.sy = ff.pz = 0; ff.rest.free = false; leaving.delete(scene); });
  }
  return f;
}
/** Puts the camera exactly on its rest pose plus the current shake/punch offsets. */
function applyCam(scene: Phaser.Scene) {
  const f = fxOf(scene), r = f.rest, cam = scene.cameras?.main;
  if (r.free || !cam) return;
  cam.setZoom(r.z * (1 + f.pz));
  cam.centerOn(r.cx + f.sx, r.cy + f.sy);
}
export function setCamRest(scene: Phaser.Scene, z: number, cx: number, cy: number) {
  const f = fxOf(scene); f.rest.z = z; f.rest.cx = cx; f.rest.cy = cy; applyCam(scene);
}
export function camRest(scene: Phaser.Scene): CamRest { return fxOf(scene).rest; }
/** Cinematic mode on/off. Turning it off kills every effect and snaps exactly back to rest. */
export function setCamFree(scene: Phaser.Scene, free: boolean) {
  const f = fxOf(scene); f.rest.free = free;
  if (!free) { scene.tweens.killTweensOf(scene.cameras.main); scene.cameras.main.panEffect.reset(); scene.cameras.main.zoomEffect.reset(); stopCamFx(scene); }
}
/** Stops shake and punch immediately and returns to the exact rest pose. */
export function stopCamFx(scene: Phaser.Scene) {
  const f = fxOf(scene); f.shake?.stop(); f.punch?.stop(); f.shake = f.punch = undefined; f.sx = f.sy = f.pz = 0; applyCam(scene);
}
export function camBusy(scene: Phaser.Scene) { const f = fxOf(scene); return !!(f.shake || f.punch) || f.rest.free; }
/** Re-asserts the rest pose when no effect is running (safety net called from scene update). */
export function settleCam(scene: Phaser.Scene) {
  const f = fxOf(scene); if (f.shake || f.punch || f.rest.free) return;
  const cam = scene.cameras.main, r = f.rest;
  const ex = r.cx - cam.width * 0.5, ey = r.cy - cam.height * 0.5;
  if (cam.zoom !== r.z || Math.abs(cam.scrollX - ex) > 1 || Math.abs(cam.scrollY - ey) > 1) { f.sx = f.sy = f.pz = 0; applyCam(scene); }
}

/**
 * Smooth camera shake: damped sine wobble (no random jitter), amplitude in design px, hard capped.
 * "intensity" uses the same scale as the old Phaser shake (0.006 gentle .. 0.014 big); Low = about half of the old force.
 */
export function shakeCam(scene: Phaser.Scene, ms: number, intensity: number) {
  const lv = shakeLevel(); if (!lv) return;
  const f = fxOf(scene), cam = scene.cameras.main;
  const amp = Math.min(lv === 1 ? 2.6 : 4.5, intensity * DW * 0.5 * lv);
  if (amp < 0.4) return;
  f.shake?.stop(); f.shake = undefined;
  const dur = Math.min(650, ms * 0.7);
  const ph = Math.random() * 6;
  let rx = 0, ry = 0; // relative mode bookkeeping (cinematic pans only)
  const off = (p: number) => { const env = (1 - p) * (1 - p) * Math.min(1, p * 12 + 0.25); return [Math.sin(p * dur * 0.034 + ph) * amp * env, Math.cos(p * dur * 0.027 + ph * 1.7) * amp * env * 0.8]; };
  const end = () => {
    if (f.rest.free) { cam.scrollX -= rx; cam.scrollY -= ry; } rx = ry = 0;
    f.sx = f.sy = 0; if (f.shake === tw) f.shake = undefined; applyCam(scene);
  };
  const tw: Phaser.Tweens.Tween = scene.tweens.addCounter({
    from: 0, to: 1, duration: dur,
    onUpdate: (t) => {
      const [nx, ny] = off(t.getValue() ?? 0);
      if (f.rest.free) { cam.scrollX += nx - rx; cam.scrollY += ny - ry; rx = nx; ry = ny; }
      else { f.sx = nx; f.sy = ny; applyCam(scene); }
    },
    onComplete: end, onStop: end,
  });
  f.shake = tw;
}
/** Camera punch-zoom: a quick in-and-out zoom around the rest pose. amount 0.02 = +2% at the peak. */
export function punchCam(scene: Phaser.Scene, amount: number, ms = 220) {
  const f = fxOf(scene); if (f.rest.free) return;
  const a = amount * punchScale(); if (a <= 0) return;
  f.punch?.stop(); f.punch = undefined;
  const end = () => { f.pz = 0; if (f.punch === tw) f.punch = undefined; applyCam(scene); };
  const tw: Phaser.Tweens.Tween = scene.tweens.addCounter({
    from: 0, to: 1, duration: ms,
    onUpdate: (t) => { const p = t.getValue() ?? 0; f.pz = a * Math.sin(Math.PI * p) * (1 - p * 0.3); applyCam(scene); },
    onComplete: end, onStop: end,
  });
  f.punch = tw;
}
/** Scales camera punch-zoom: Off 0, Low 0.6, Full 1. */
export function punchScale() { const l = shakeLevel(); return l === 0 ? 0 : l === 1 ? 0.6 : 1; }
