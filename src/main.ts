import Phaser from "phaser";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/900.css";
import "@fontsource/cinzel-decorative/900.css";
import { BootScene } from "./scenes/BootScene";
import { TitleScene } from "./scenes/TitleScene";
import { MapScene } from "./scenes/MapScene";
import { LevelScene } from "./scenes/LevelScene";
import { HeroesScene } from "./scenes/HeroesScene";

// Render at the device's real pixel density, then scale the canvas back down with CSS zoom: crisp on retina.
const dpr = Math.min(window.devicePixelRatio || 1, 3);
const size = () => ({ w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr) });
const s = size();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "app",
  width: s.w,
  height: s.h,
  backgroundColor: "#120a1f",
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
  render: { antialias: true, powerPreference: "high-performance" },
  input: { activePointers: 2 },
  fps: { target: 60 },
  scene: [BootScene, TitleScene, MapScene, LevelScene, HeroesScene],
});

let t: number | undefined;
window.addEventListener("resize", () => {
  clearTimeout(t);
  t = window.setTimeout(() => {
    const n = size();
    if (n.w === game.scale.width && n.h === game.scale.height) return;
    game.scale.resize(n.w, n.h);
    game.scale.setZoom(1 / dpr);
    // simple scenes just rebuild; the level keeps state and only re-fits the camera
    for (const sc of game.scene.getScenes(true)) {
      if (sc.scene.key === "Title" || sc.scene.key === "Map" || sc.scene.key === "Heroes") sc.scene.restart();
      else sc.cameras.main.setZoom(n.w / 390);
    }
  }, 200);
});
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js").catch(() => {}));
}
(window as any).__hexbound = game;
