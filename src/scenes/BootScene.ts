import Phaser from "phaser";
import { makeTextures } from "../ui/textures";
import { setupView, text } from "../ui/view";
import { sfx } from "../audio/sfx";
import { grantStarter, DAILY_ID } from "../meta/progression";
import { initStorage, saveStatus } from "../meta/save";

const V1 = ["title_bg", "map_bg", "level_bg", "hero_aldric", "hero_lumi", "hero_borin", "boss_dragon", "boss_icon", "emblem"];
const V2 = ["box", "boss_wyrm", "btn_gold", "btn_purple", "chest", "chest_open", "corrupt", "forest_bg2", "arena_forest", "arena_boss_ch1", "boss_shadow_dragon", "boss_shadow_dragon_body", "boss_shadow_dragon_wing_left", "boss_shadow_dragon_wing_right", "frost_bg", "frost_map", "frostwolf", "goblin", "iceimp", "iconbtn", "node", "node_locked", "portal", "runebomb", "shadowwolf", "socket", "star", "thornbeast", "ui_card", "ui_panel", "ui_frame_slim", "ui_inner_ornate", "ui_frame_leather", "ui_topbar", "ui_hud", "ui_bar", "ui_shield", "wyrm_icon", "yeti", "tablet", "tablet_gem", "hammer", "swapicon", "shuffleicon", "stone1", "stone2",
  // v0.7: chapters 3-5
  "webwood_map", "foundry_map", "mirefen_map", "webwood_bg", "foundry_bg", "mirefen_bg", "boss_widow", "boss_golem", "boss_witch", "widow_icon", "golem_icon", "witch_icon",
  "spider", "webwraith", "deadtree", "gearling", "steamknight", "brassscorp", "bogtoad", "swamphag", "mudgolem", "cocoon", "armor1", "armor2", "swamp", "gear",
  // v0.8: chapters 6-8, the 4th hero, boss relics (chapter world maps load on demand in MapScene)
  "dunes_bg", "tides_bg", "storm_bg", "shelf_bg", "boss_sphinx", "boss_kraken", "boss_lich", "sphinx_icon", "kraken_icon", "lich_icon",
  "scarab", "jackal", "sandgolem", "puffer", "naga", "crabturtle", "stormwisp", "gargoyle", "stormknight", "sand", "coral", "cloud", "hero_valka",
  "relic_dragon", "relic_wyrm", "relic_widow", "relic_golem", "relic_witch", "relic_sphinx", "relic_kraken", "relic_lich",
  // stage-v18: transparent boss cutouts for unified 3D landscape stage
  "boss_wyrm_sprite", "boss_widow_sprite", "boss_golem_sprite", "boss_witch_sprite", "boss_sphinx_sprite", "boss_kraken_sprite", "boss_lich_sprite", "frost_strip", "frost_corner", "ice_frame"];

export class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }
  preload() {
    const v = setupView(this);
    const bar = this.add.graphics();
    text(this, v.W / 2, v.H / 2 + 34, "Summoning heroes...", 14, { color: "#d9c48f" });
    this.load.on("progress", (p: number) => {
      bar.clear();
      bar.fillStyle(0x000000, 0.5).fillRoundedRect(v.W / 2 - 120, v.H / 2 - 6, 240, 12, 6);
      bar.fillStyle(0xd9a94a, 1).fillRoundedRect(v.W / 2 - 118, v.H / 2 - 4, 236 * p, 8, 4);
    });
    const base = import.meta.env.BASE_URL + "assets/";
    for (const k of V1) this.load.image(k, base + k + ".webp");
    for (const k of V2) this.load.image(k, base + "v2/" + k + ".webp");
    for (let i = 0; i < 6; i++) for (const p of ["gem", "line", "bomb"]) this.load.image(p + i, base + "v2/" + p + i + ".webp");
    this.load.image("gem_prism", base + "v2/prism.webp");
    this.load.image("ice_p", base + "v2/ice.webp");
    this.load.image("ustar_p", base + "v2/star.webp");
  }
  async create() {
    makeTextures(this);
    // reconcile localStorage with the IndexedDB backup before anything writes progress
    await Promise.race([initStorage(), new Promise((r) => setTimeout(r, 3000))]);
    (window as any).__saveStatus = saveStatus;
    grantStarter();
    const audio = sfx.preload(import.meta.env.BASE_URL + "audio/");
    try {
      await Promise.race([
        Promise.all([document.fonts.load("900 40px 'Cinzel Decorative'"), document.fonts.load("700 20px Cinzel"), document.fonts.load("900 20px Cinzel"), audio]),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    } catch { /* fall back */ }
    document.getElementById("splash")?.remove();
    const unlock = () => sfx.unlock();
    window.addEventListener("pointerdown", unlock, { capture: true });
    window.addEventListener("touchend", unlock, { capture: true });
    window.addEventListener("touchstart", unlock, { capture: true, passive: true });
    window.addEventListener("keydown", unlock, { capture: true });
    const params = new URLSearchParams(location.search);
    const lvl = Number(params.get("level"));
    if (params.has("daily")) this.scene.start("Level", { id: DAILY_ID });
    else if (lvl) this.scene.start("Level", { id: lvl });
    else if (params.has("heroes")) this.scene.start("Heroes");
    else if (params.has("party")) this.scene.start("Party", { back: "Map" });
    else if (params.has("trophy")) this.scene.start("Trophy");
    else this.scene.start(params.has("map") ? "Map" : "Title", { chapter: Number(params.get("chapter")) || undefined });
  }
}
