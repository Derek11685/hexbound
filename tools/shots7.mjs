// HUD screenshots (WebKit, iPhone 15 Pro) in Safari-tab and Home Screen (393x852, 59/34 insets) modes.
// BASE=... OUT=... PREFIX=before node tools/shots7.mjs [names...]
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v7";
const PREFIX = process.env.PREFIX || "after";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UNL = Number(process.env.UNLOCKED || 42);
const stars = {}; for (let i = 1; i < UNL; i++) stars[i] = (i % 3) + 1;
const tut = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch"];
const seed = JSON.stringify({ v: 1, stars, best: {}, unlocked: UNL, sfx: true, music: true, seenTutorials: tut, gold: 1018, xp: 2400, heroLevels: [4,4,4], chests: ["c1a","c1b","c1c"], daily: { date: "", done: false }, chapter: 2, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 });
const all = { "map-ch2": "?map&chapter=2", "level-26": "?level=26", "boss-42": "?level=42", "title": "", "heroes": "?heroes" };
for (const [k, v] of Object.entries(JSON.parse(process.env.EXTRA || "{}"))) all[k] = v;
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(all);
const b = await webkit.launch();
let errs = [];
for (const home of [true, false]) {
  for (const n of names) {
    const dev = devices["iPhone 15 Pro"];
    const ctx = await b.newContext(home ? { ...dev, viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } } : dev);
    await ctx.addInitScript((s) => { localStorage.setItem("hexbound.save.v1", s); }, seed);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(n + " PAGEERROR " + e.message));
    p.on("console", (m) => { if (m.type() === "error") errs.push(n + " console: " + m.text()); });
    const q = all[n] + (home ? (all[n] ? "&" : "?") + "inset=59,34" : "");
    await p.goto(BASE + q, { waitUntil: "networkidle" });
    await sleep(n.startsWith("boss") ? 12000 : 4500);
    const f = OUT + "/" + PREFIX + "-" + n + (home ? "-home" : "") + ".png";
    await p.screenshot({ path: f });
    console.log("shot", f);
    await ctx.close();
  }
}
await b.close();
console.log(errs.length ? "ERRORS:\n" + errs.slice(0, 10).join("\n") : "no errors");
