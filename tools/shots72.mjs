import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = "/workspace/hexbound-shots/v72"; fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tut = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch"];
const seed = (unl, ch) => { const stars = {}; for (let i = 1; i < unl; i++) stars[i] = (i % 3) + 1; return JSON.stringify({ v: 1, stars, best: {}, unlocked: unl, sfx: true, music: true, seenTutorials: tut, gold: 1018, xp: 2400, heroLevels: [4,4,4], chests: [], daily: { date: "", done: false }, chapter: ch, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 }); };
const b = await webkit.launch(); const errs = [];
async function page(s) {
  const dev = devices["iPhone 15 Pro"];
  const ctx = await b.newContext({ ...dev, viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } });
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); });
  await ctx.addInitScript((s) => localStorage.setItem("hexbound.save.v1", s), s);
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); return p;
}
const shots = [
  ["map-ch2-L27", "?map&chapter=2", seed(27, 2)],
  ...[[1, 10], [2, 30], [3, 50], [4, 70], [5, 90]].map(([c, u]) => [`banner-ch${c}`, `?map&chapter=${c}`, seed(u, c)]),
  ["heroes", "?heroes", seed(27, 2)], ["title", "", seed(27, 2)], ["level-26", "?level=26", seed(27, 2)], ["boss-42", "?level=42", seed(42, 2)],
];
for (const [n, q, s] of shots) {
  const p = await page(s);
  await p.goto(BASE + q + (q ? "&" : "?") + "inset=59,34", { waitUntil: "networkidle" }); await sleep(n.startsWith("boss") ? 9000 : 4500);
  // for chapter banners, scroll to the top so the header area and anything behind it is checked
  if (n.startsWith("banner")) { await p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); s.scrollY = 0; s.applyScroll(); }); await sleep(400); }
  await p.screenshot({ path: `${OUT}/${n}-home.png` }); console.log("shot", n);
  await p.context().close();
}
await b.close(); console.log(errs.length ? "ERRORS " + errs.join("; ") : "no errors");
