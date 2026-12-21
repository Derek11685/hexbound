import { webkit, devices } from "playwright-core";
const BASE = "http://localhost:4173/hexbound/";
const OUT = "/workspace/hexbound-shots/v90-final";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stars = {}; for (let i = 1; i <= 300; i++) stars[i] = 3;
const b = await webkit.launch();
for (let c = 1; c <= 8; c++) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: 440, height: 956 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((s) => localStorage.setItem("hexbound.save.v1", s), JSON.stringify({ v: 1, lpc: 40, lives: 5, livesAt: Date.now(), betaUnlimitedLives: true, stars, best: {}, unlocked: 301, sfx: false, music: false, seenTutorials: [], gold: 1811, xp: 4200, heroLevels: [5,5,4,3], party: [0,1,3], chests: [], daily: { date: "", done: false }, chapter: c, starter: true, shake: "off" }));
  const p = await ctx.newPage();
  await p.goto(BASE + "?map", { waitUntil: "load" });
  const t = Date.now(); while (Date.now() - t < 20000) { const a = await p.evaluate(() => window.__hexbound?.scene?.getScenes(true).map((s) => s.scene.key) || []); if (a.includes("Map")) break; await sleep(120); }
  await sleep(1000);
  const seams = await p.evaluate(() => {
    const s = window.__hexbound.scene.getScene("Map");
    const imgs = s.children.list.filter((o) => o.type === "Image" && /^mapw\d_\d$/.test(o.texture.key)).sort((a, b) => a.y - b.y);
    return imgs.slice(1).map((im) => im.y);
  });
  for (let i = 0; i < seams.length; i++) {
    await p.evaluate((y) => { const s = window.__hexbound.scene.getScene("Map"); const H = s.scale.height / s.cameras.main.zoom; s.scrollY = Math.max(0, Math.min(s.scrollMax, y - H / 2)); s.applyScroll(); }, seams[i]);
    await sleep(500);
    await p.screenshot({ path: OUT + "/seam_ch" + c + "_" + (i + 1) + ".png" });
  }
  console.log("ch" + c, JSON.stringify(seams));
  await ctx.close();
}
await b.close();
