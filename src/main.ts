import Phaser from "phaser";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/900.css";
import "@fontsource/cinzel-decorative/900.css";
import { BootScene } from "./scenes/BootScene";
import { TitleScene } from "./scenes/TitleScene";
import { MapScene } from "./scenes/MapScene";
import { LevelScene } from "./scenes/LevelScene";
import { PartyScene } from "./scenes/PartyScene";
import { TrophyScene } from "./scenes/TrophyScene";
import { HeroesScene } from "./scenes/HeroesScene";
import { initialSize, watchViewport } from "./ui/viewport";
import { inTransition } from "./ui/view";
import { sfx } from "./audio/sfx";

// Render at the device's real pixel density, then scale the canvas back down with CSS zoom: crisp on retina.
const dpr = Math.min(window.devicePixelRatio || 1, 3);
const s0 = initialSize(); // also pins html, body and #app to the real screen size

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "app",
  width: Math.round(s0.w * dpr),
  height: Math.round(s0.h * dpr),
  backgroundColor: "#120a1f",
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
  render: { antialias: true, powerPreference: "high-performance" },
  input: { activePointers: 2 },
  fps: { target: 60 },
  scene: [BootScene, TitleScene, MapScene, LevelScene, HeroesScene, PartyScene, TrophyScene],
});

let pendingSize: { w: number; h: number } | null = null;
const applySize = (w: number, h: number) => {
  // never relayout in the middle of a scene change: wait until the new scene has laid out (latest size wins)
  if (inTransition()) { const first = !pendingSize; pendingSize = { w, h }; if (first) { const retry = () => { if (inTransition()) { window.setTimeout(retry, 300); return; } const p = pendingSize!; pendingSize = null; applySize(p.w, p.h); }; window.setTimeout(retry, 300); } return; }
  const nw = Math.round(w * dpr), nh = Math.round(h * dpr);
  if (nw === game.scale.width && nh === game.scale.height) return;
  game.scale.resize(nw, nh);
  game.scale.setZoom(1 / dpr);
  for (const sc of game.scene.getScenes(true)) {
    sc.cameras.main.setSize(nw, nh);
    const k = sc.scene.key;
    if (k === "Title" || k === "Map" || k === "Heroes") sc.scene.restart(k === "Map" ? { chapter: (sc as any).chapter } : undefined);
    else if (k === "Level") (sc as any).relayout?.();
  }
};
// only real screen-size changes get here (debounced and confirmed); every scene does a full relayout
watchViewport(applySize);
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {}));
}
(window as any).__hexbound = game;
(window as any).__sfx = sfx;
