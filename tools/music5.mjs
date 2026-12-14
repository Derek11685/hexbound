import { webkit, devices } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = "/workspace/hexbound-shots/v5";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await webkit.launch();
const seed = JSON.stringify({ v: 1, stars: {}, best: {}, unlocked: 42, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 0, xp: 0, heroLevels: [1,1,1], chests: [], daily: { date: "", done: false }, chapter: 2, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 });
let bad = 0;
for (const [name, q] of [["title", ""], ["map-ch2", "?map&chapter=2"], ["level-5", "?level=5"], ["level-22", "?level=22"], ["level-30", "?level=30"], ["level-41", "?level=41"], ["level-42-wyrm", "?level=42"], ["boss-21", "?level=21"]]) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"] });
  await ctx.addInitScript((s) => localStorage.setItem("hexbound.save.v1", s), seed);
  const p = await ctx.newPage(); const errs = [], music = [], media = [];
  p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  p.on("request", (r) => { if (r.url().includes("/audio/music/")) music.push(r.url().split("/").pop()); });
  p.on("response", (r) => { if (r.url().includes("/audio/music/") && r.status() >= 400) errs.push("HTTP " + r.status() + " " + r.url()); });
  await p.goto(BASE + q, { waitUntil: "networkidle" }); await sleep(2500);
  await p.mouse.click(196, 400); await sleep(6000); // gesture unlocks audio
  const st = await p.evaluate(() => { const g = window.__hexbound; const s = window.__level; return { scenes: g.scene.getScenes(true).map((x) => x.scene.key).join(","), level: s?.def?.id, boss: s?.isBoss }; });
  const files = [...new Set(music)].filter((f) => f.endsWith(".m4a"));
  console.log(name.padEnd(14), JSON.stringify(st), "music:", files.join(", "), "errors:", errs.length, errs.slice(0, 3).join(" | "));
  if (errs.length) bad++;
  await p.screenshot({ path: OUT + "/" + name + ".png" });
  await ctx.close();
}
await b.close();
console.log(bad ? "ERRORS in " + bad + " pages" : "no console errors");
