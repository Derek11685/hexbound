import { webkit, devices } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4195/hexbound/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch","sand","golden","sphinx","current","coral","lantern","kraken","cloud","mimic","lich","party"];
const stars = {}; for (let i = 1; i <= 320; i++) stars[i] = (i % 3) + 1;
const seed = JSON.stringify({ v: 1, lpc: 40, lives: 5, livesAt: Date.now(), betaUnlimitedLives: true, stars, best: {}, unlocked: 321, sfx: false, music: false, seenTutorials: TUT, gold: 3226, xp: 2583, heroLevels: [5, 5, 5, 3], party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false }, chapter: 1 });
const b = await webkit.launch();
async function measure(p, scroll) {
  await p.evaluate(() => { window.__frames = []; let last = performance.now(); const f = (t) => { window.__frames.push(t - last); last = t; window.__raf = requestAnimationFrame(f); }; window.__raf = requestAnimationFrame(f); });
  if (scroll) { const cx = 215; for (let k = 0; k < 8; k++) { await p.mouse.move(cx, 300); await p.mouse.down(); for (let s = 1; s <= 8; s++) { await p.mouse.move(cx, 300 + s * 30); await sleep(16); } await p.mouse.up(); await sleep(100); } }
  else await sleep(4000);
  const frames = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__frames.slice(5); });
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  return (1000 / avg).toFixed(1) + " fps (" + frames.length + " frames)";
}
for (const dsf of [1, 2, 3]) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: 430, height: 932 }, deviceScaleFactor: dsf });
  await ctx.addInitScript((s) => { localStorage.setItem("hexbound.save.v1", s); }, seed);
  const p = await ctx.newPage();
  await p.goto(BASE + "?map", { waitUntil: "load" }); await sleep(4000);
  const idle = await measure(p, false);
  const scroll = await measure(p, true);
  await p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); s.amb.forEach((a) => a.img.setVisible(false)); s.amb.length = 0; });
  const idleNoAmb = await measure(p, false);
  const scrollNoAmb = await measure(p, true);
  console.log("dsf", dsf, "| idle", idle, "| scroll", scroll, "| idle noAmb", idleNoAmb, "| scroll noAmb", scrollNoAmb);
  await ctx.close();
}
// level scene fps
{
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
  await ctx.addInitScript((s) => { localStorage.setItem("hexbound.save.v1", s); }, seed);
  const p = await ctx.newPage();
  await p.goto(BASE + "?level=85", { waitUntil: "load" }); await sleep(6000);
  console.log("level85 idle", await measure(p, false));
  await ctx.close();
}
await b.close();
