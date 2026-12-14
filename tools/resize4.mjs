// Real mid-level resize (e.g. iOS changing the reported height after a few moves): old vs new build.
import { webkit, devices } from "playwright-core";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await webkit.launch();
const seed = JSON.stringify({ v: 1, stars: {}, best: {}, unlocked: 42, sfx: false, music: false, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 0, xp: 0, heroLevels: [1,1,1], chests: [], daily: { date: "", done: false }, chapter: 1, starter: true, shake: "full", musicVol: 0.8, sfxVol: 1 });
for (const [tag, base] of [["old-live-v0.3", "https://derek11685.github.io/hexbound/"], ["new-local", "http://localhost:4173/hexbound/"]]) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: 393, height: 793 }, screen: { width: 393, height: 852 } });
  await ctx.addInitScript((s) => { localStorage.setItem("hexbound.save.v1", s); }, seed);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(base + "?level=12", { waitUntil: "networkidle" }); await sleep(6000);
  const st = () => p.evaluate(() => { const s = window.__level, c = s.cameras.main; const W = 390, z = s.scale.width / W; const H = s.v.H; return { zoom: +c.zoom.toFixed(4), expZ: +z.toFixed(4), midX: +(c.scrollX + c.width / 2).toFixed(1), midY: +(c.scrollY + c.height / 2).toFixed(1), expMid: [W / 2, +(H / 2).toFixed(1)], canvas: [s.scale.width, s.scale.height] }; });
  console.log(tag, "before", JSON.stringify(await st()));
  // a few combo punches, then the window height changes mid-level (and spurious events keep firing)
  for (let i = 0; i < 3; i++) { await p.evaluate(() => { const s = window.__level; s.punch(0.05, 14); }); await sleep(60); await p.evaluate(() => dispatchEvent(new Event("resize"))); }
  await p.setViewportSize({ width: 393, height: 852 });
  await p.evaluate(() => window.__level.punch(0.05, 14));
  await sleep(2500);
  console.log(tag, "after ", JSON.stringify(await st()), errs.slice(0, 3));
  await p.screenshot({ path: "/workspace/hexbound-shots/v4/30-resize-midlevel-" + tag + ".png" });
  await ctx.close();
}
await b.close();
