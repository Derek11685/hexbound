// v0.9.0 final: real in-game WebKit screenshots of all 8 new 40-level chapter maps + polished UI
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = "/workspace/hexbound-shots/v90-final";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch","sand","golden","sphinx","current","coral","lantern","kraken","cloud","mimic","lich","party"];
const stars = {}; for (let i = 1; i <= 300; i++) stars[i] = (i % 3) + 1;
const seed = (chapter) => JSON.stringify({ v: 1, lpc: 40, lives: 5, livesAt: Date.now(), unlimitedLivesUntil: 0, betaUnlimitedLives: true,
  stars, best: {}, unlocked: 301, sfx: false, music: false, seenTutorials: TUT, gold: 1811, xp: 4200, heroLevels: [5, 5, 4, 3], party: [0, 1, 3],
  relicsClaimed: [], chests: [], daily: { date: "", done: false }, chapter, starter: true, shake: "off", musicVol: 0, sfxVol: 0 });
const b = await webkit.launch();
const errors = [];
async function open(w, h, chapter) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); });
  await ctx.addInitScript((s) => { localStorage.setItem("hexbound.save.v1", s); }, seed(chapter));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("ch" + chapter + " " + w + "x" + h + " PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("ch" + chapter + " console: " + m.text()); });
  p.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
  return { ctx, p };
}
async function waitScene(p, key, ms = 25000) { const t = Date.now(); while (Date.now() - t < ms) { const a = await p.evaluate(() => window.__hexbound?.scene?.getScenes(true).map((s) => s.scene.key) || []); if (a.includes(key)) return true; await sleep(120); } return false; }
const report = [];
async function mapShot(tag, w, h, chapter, where) {
  const { ctx, p } = await open(w, h, chapter);
  await p.goto(BASE + "?map", { waitUntil: "load" });
  await waitScene(p, "Map"); await sleep(1200);
  const info = await p.evaluate((where) => {
    const s = window.__hexbound.scene.getScene("Map");
    const ns = s.nodes;
    const target = where === "bottom" ? ns[3] : where === "middle" ? ns[20] : ns[ns.length - 1];
    const H = s.scale.height / s.cameras.main.zoom;
    s.scrollY = Math.max(0, Math.min(s.scrollMax, where === "top" ? 0 : where === "bottom" ? s.scrollMax : target.y - H * 0.5));
    s.applyScroll();
    const tex = s.stripKeysFor(s.chapter).map((k) => { const t = s.textures.exists(k) ? s.textures.get(k).getSourceImage() : null; return k + ":" + (t ? t.width + "x" + t.height : "MISSING"); });
    return { chapter: s.chapter, nodes: ns.length, first: ns[0]?.id, last: ns[ns.length - 1]?.id, scrollY: Math.round(s.scrollY), scrollMax: Math.round(s.scrollMax), tex, chests: s.chestNodes.map((c) => c.id + "@" + Math.round(c.x) + "," + Math.round(c.y)) };
  }, where);
  await sleep(700);
  const file = OUT + "/" + tag + "_ch" + chapter + "_" + where + ".png";
  await p.screenshot({ path: file });
  report.push({ file: file.split("/").pop(), ...info });
  await ctx.close();
}
for (const [tag, w, h] of [["promax", 440, 956], ["se", 375, 667]]) {
  for (const where of ["bottom", "middle", "top"]) await mapShot(tag, w, h, 1, where);
  for (let c = 2; c <= 8; c++) { await mapShot(tag, w, h, c, "middle"); await mapShot(tag, w, h, c, "top"); }
  if (tag === "se") for (let c = 2; c <= 8; c++) await mapShot(tag, w, h, c, "bottom");
  const { ctx, p } = await open(w, h, 1);
  await p.goto(BASE, { waitUntil: "load" }); await waitScene(p, "Title"); await sleep(1600); await p.mouse.click(w / 2, h * 0.72); await sleep(1400);
  await p.screenshot({ path: OUT + "/" + tag + "_ui_title.png" });
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map"); await sleep(900);
  await p.evaluate(() => window.__mapOpen?.shop("bundles")); await sleep(500);
  await p.screenshot({ path: OUT + "/" + tag + "_ui_shop.png" });
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map"); await sleep(700);
  await p.evaluate(() => window.__mapOpen?.settings()); await sleep(500);
  await p.screenshot({ path: OUT + "/" + tag + "_ui_settings.png" });
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map"); await sleep(700);
  await p.evaluate(() => window.__hexbound.scene.getScene("Map").scene.start("Party", { chapter: 1, back: "Map" })); await waitScene(p, "Party"); await sleep(800);
  await p.screenshot({ path: OUT + "/" + tag + "_ui_party.png" });
  await ctx.close();
}
await b.close();
for (const r of report) console.log(JSON.stringify(r));
console.log("Errors:", errors.length); if (errors.length) console.log(errors.join("\n"));
