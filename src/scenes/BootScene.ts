import Phaser from "phaser";
import { makeTextures } from "../ui/textures";
import { setupView, text } from "../ui/view";

const IMAGES = ["title_bg", "map_bg", "level_bg", "hero_aldric", "hero_lumi", "hero_borin", "boss_dragon", "boss_icon", "emblem"];

export class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }
  preload() {
    const v = setupView(this);
    const bar = this.add.graphics();
    const label = text(this, v.W / 2, v.H / 2 + 34, "Summoning heroes...", 14, { color: "#d9c48f" });
    this.load.on("progress", (p: number) => {
      bar.clear();
      bar.fillStyle(0x000000, 0.5).fillRoundedRect(v.W / 2 - 120, v.H / 2 - 6, 240, 12, 6);
      bar.fillStyle(0xd9a94a, 1).fillRoundedRect(v.W / 2 - 118, v.H / 2 - 4, 236 * p, 8, 4);
    });
    const base = import.meta.env.BASE_URL + "assets/";
    for (const k of IMAGES) this.load.image(k, base + k + ".webp");
    void label;
  }
  async create() {
    makeTextures(this);
    try {
      await Promise.race([
        Promise.all([document.fonts.load("900 40px 'Cinzel Decorative'"), document.fonts.load("700 20px Cinzel"), document.fonts.load("900 20px Cinzel")]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch { /* fall back to serif */ }
    document.getElementById("splash")?.remove();
    const params = new URLSearchParams(location.search);
    const lvl = Number(params.get("level"));
    if (lvl) this.scene.start("Level", { id: lvl });
    else this.scene.start(params.has("map") ? "Map" : "Title");
  }
}
