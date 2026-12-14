import Phaser from "phaser";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/900.css";
import "@fontsource/cinzel-decorative/900.css";
import { BootScene } from "./scenes/BootScene";
import { TitleScene } from "./scenes/TitleScene";
import { MapScene } from "./scenes/MapScene";
import { LevelScene } from "./scenes/LevelScene";
import { HeroesScene } from "./scenes/HeroesScene";
import { measure, watchViewport } from "./ui/viewport";

// Render at the device's real pixel density, then scale the canvas back down with CSS zoom: crisp on retina.
const dpr = Math.min(window.devicePixelRatio || 1, 3);
const s0 = measure();
const appEl = document.getElementById("app");
if (appEl) { appEl.style.width = s0.w + "px"; appEl.style.height = s0.h + "px"; }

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
  scene: [BootScene, TitleScene, MapScene, LevelScene, HeroesScene],
});

watchViewport((w, h) => {
  const nw = Math.round(w * dpr), nh = Math.round(h * dpr);
  if (nw === game.scale.width && nh === game.scale.height) return;
  game.scale.resize(nw, nh);
  game.scale.setZoom(1 / dpr);
  // simple scenes just rebuild; the level keeps its state and only re-fits the camera
  for (const sc of game.scene.getScenes(true)) {
    const k = sc.scene.key;
    if (k === "Title" || k === "Map" || k === "Heroes") sc.scene.restart(k === "Map" ? { chapter: (sc as any).chapter } : undefined);
    else if (k === "Level") sc.cameras.main.setZoom(nw / 390);
  }
});
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {}));
}
(window as any).__hexbound = game;
