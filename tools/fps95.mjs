// v0.9.5 map FPS measurement in Playwright WebKit while scrolling each chapter map.
import { webkit, devices } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4195/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v95-ui";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch","sand","golden","sphinx","current","coral","lantern","kraken","cloud","mimic","lich","party"];
const stars = {}; for (let i = 1; i <= 320; i++) stars[i] = (i % 3) + 1;
const seed = JSON.stringify({ v: 1, lpc: 40, lives: 5, livesAt: Date.now(), unlimitedLivesUntil: 0, betaUnlimitedLives: true, stars, best: {}, unlocked: 321, sfx: false, music: false, seenTutorials: TUT, gold: 3226, xp: 2583, heroLevels: [5, 5, 5, 3], party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false }, chapter: 1, starter: true, shake: "off", musicVol: 0, sfxVol: 0 });
const b = await webkit.launch();
const errs = [];
const results = [];
for (const [tag, w, h] of [["promax", 430, 932], ["se", 375, 667]]) {
  for (let ch = 1; ch <= 8; ch++) {
    const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 3 });
    await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); });
    await ctx.addInitScript((s) => { localStorage.setItem("hexbound.save.v1", s); }, seed);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "?map", { waitUntil: "load" });
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) { const a = await p.evaluate(() => window.__hexbound?.scene?.getScenes(true).map((s) => s.scene.key) || []); if (a.includes("Map")) break; await sleep(100); }
    if (ch !== 1) { await p.evaluate((c) => window.__hexbound.scene.getScene("Map").scene.restart({ chapter: c }), ch); await sleep(1500); }
    await sleep(1500);
    await p.evaluate(() => { window.__frames = []; let last = performance.now(); const f = (t) => { window.__frames.push(t - last); last = t; window.__raf = requestAnimationFrame(f); }; window.__raf = requestAnimationFrame(f); });
    const cx = w / 2;
    for (let k = 0; k < 14; k++) {
      await p.mouse.move(cx, h * 0.35); await p.mouse.down();
      for (let s = 1; s <= 8; s++) { await p.mouse.move(cx, h * 0.35 + s * (h * 0.04)); await sleep(16); }
      await p.mouse.up();
      await sleep(120);
      if (k === 6 && (ch === 1 || ch === 3 || ch === 8)) await p.screenshot({ path: OUT + "/" + tag + "_map_ch" + ch + "_mid.png" });
    }
    const frames = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__frames.slice(5); });
    frames.sort((a, b) => a - b);
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    const p95 = frames[Math.floor(frames.length * 0.95)];
    const slow = frames.filter((d) => d > 25).length;
    const r = { tag, ch, frames: frames.length, avgFps: +(1000 / avg).toFixed(1), p95ms: +p95.toFixed(1), slowFrames: slow };
    results.push(r); console.log(JSON.stringify(r));
    if (ch === 1 || ch === 8 || ch === 4) await p.screenshot({ path: OUT + "/" + tag + "_map_ch" + ch + "_top.png" });
    await ctx.close();
  }
}
await b.close();
console.log("errs", errs);
