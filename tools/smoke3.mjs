// v3 smoke: simulated iPhone viewports (standalone-like, with safe-area insets via ?inset=top,bottom), settings, shake, hazards.
import { chromium } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v3";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const seed = { v: 1, stars: Object.fromEntries(Array.from({ length: 27 }, (_, i) => [i + 1, 3])), best: {}, unlocked: 42, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 640, xp: 900, heroLevels: [3, 2, 2], chests: ["c1a"], daily: { date: "", done: false }, chapter: 1, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 };
async function page(vp, screen) {
  const ctx = await browser.newContext({ viewport: vp, screen: screen || vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); localStorage.setItem("seeded", "1"); } }, JSON.stringify(seed));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return p;
}
const info = (p) => p.evaluate(() => { const c = document.querySelector("canvas"); const r = c.getBoundingClientRect(); const app = document.getElementById("app").getBoundingClientRect(); return { inner: [innerWidth, innerHeight], screen: [screen.width, screen.height], canvasCss: [Math.round(r.width), Math.round(r.height)], app: [Math.round(app.width), Math.round(app.height)] }; });
const shot = (p, n) => p.screenshot({ path: OUT + "/" + n + ".png" }).then(() => console.log("shot", n));
const idle = async (p) => { for (let i = 0; i < 60; i++) { const b = await p.evaluate(() => window.__level && !window.__level.busy); if (b) return; await sleep(250); } };
const dismiss = (p) => p.evaluate(() => { const s = window.__level; if (!s) return; const walk = (o) => { if (o.list) for (const c of o.list) { if (c.input && c.list && c.list.some((t) => t.text === "GOT IT")) c.emit("pointerup"); walk(c); } }; walk(s.lTop); });
const go = async (p, url, ms = 2500) => { await p.goto(BASE + url, { waitUntil: "networkidle" }); await sleep(ms); for (let k = 0; k < 20; k++) { await dismiss(p); await sleep(300); } };

const T = process.env.ONLY ? process.env.ONLY.split(",") : ["viewports", "bug", "tab", "settings", "hazards"];
if (T.includes("bug")) {
  // iOS standalone launch bug: innerHeight 59px short while the screen is the full 852
  const p = await page({ width: 393, height: 793 }, { width: 393, height: 852 });
  await go(p, "?level=12&standalone=1&inset=59,34", 3500);
  console.log("bug-sim", JSON.stringify(await info(p)));
  await shot(p, "01-standalone-bug-sim-level");
  await p.context().close();
}
if (T.includes("viewports")) {
  for (const [name, w, h, top, bot] of [["iphone15pro", 393, 852, 59, 34], ["iphone16pro", 402, 874, 62, 34], ["se", 375, 667, 20, 0], ["promax", 440, 956, 62, 34]]) {
    const p = await page({ width: w, height: h });
    await go(p, "?level=12&standalone=1&inset=" + top + "," + bot, 3500);
    console.log(name, JSON.stringify(await info(p)));
    await shot(p, "02-level-" + name);
    await p.context().close();
  }
  const p = await page({ width: 393, height: 852 });
  await go(p, "?standalone=1&inset=59,34", 3500); await shot(p, "03-title-15pro");
  await go(p, "?map&standalone=1&inset=59,34", 3000); await shot(p, "04-map-15pro");
  await go(p, "?heroes&standalone=1&inset=59,34", 2500); await shot(p, "05-heroes-15pro");
  await p.context().close();
}
if (T.includes("tab")) {
  const p = await page({ width: 390, height: 664 }, { width: 390, height: 844 }); // Safari tab: toolbars eat space
  await go(p, "?level=12", 3500);
  console.log("tab", JSON.stringify(await info(p)));
  await shot(p, "06-safari-tab-level");
  await p.context().close();
}
if (T.includes("settings")) {
  const p = await page({ width: 393, height: 852 });
  await go(p, "?level=12&inset=59,34", 3000);
  await p.evaluate(() => window.__level.openMenu()); await sleep(900); await shot(p, "07-pause-menu");
  await p.evaluate(() => { const s = window.__level; const walk = (o) => { if (o.list) for (const c of o.list) { if (c.input && c.list && c.list.some((t) => t.text === "SETTINGS")) c.emit("pointerup"); walk(c); } }; walk(s.lTop); });
  await sleep(1000); await shot(p, "08-settings");
  await p.evaluate(() => { const s = window.__level; const walk = (o) => { if (o.list) for (const c of o.list) { if (c.input && c.list && c.list.some((t) => t.text === "CREDITS")) c.emit("pointerup"); walk(c); } }; walk(s.lTop); });
  await sleep(1000); await shot(p, "09-credits");
  // slider drag + persist
  await p.evaluate(() => { const s = window.__level; const walk = (o) => { if (o.list) for (const c of o.list) { if (c.input && c.list && c.list.some((t) => t.text === "BACK")) c.emit("pointerup"); walk(c); } }; walk(s.lTop); });
  await sleep(600);
  await p.evaluate(() => { const s = window.__level; const walk = (o) => { if (o.list) for (const c of o.list) { if (c.input && c.list && c.list.some((t) => t.text === "FULL")) c.emit("pointerup"); walk(c); } }; walk(s.lTop); });
  await sleep(300);
  console.log("save shake", await p.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1")).shake));
  // reduced motion default
  await p.context().close();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, reducedMotion: "reduce" });
  const q = await ctx.newPage(); await q.goto(BASE, { waitUntil: "networkidle" }); await sleep(1500);
  console.log("reduced-motion default shake:", await q.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1") || "{}").shake ?? "(not persisted yet) " + (matchMedia("(prefers-reduced-motion: reduce)").matches)));
  await ctx.close();
}
if (T.includes("hazards")) {
  const p = await page({ width: 375, height: 667 });
  await go(p, "?level=28&inset=20,0", 3500);
  await shot(p, "10-runebomb-se");
  await p.context().close();
  const q = await page({ width: 393, height: 852 });
  await go(q, "?level=25&inset=59,34", 3500);
  await shot(q, "11-portals-15pro");
  await q.evaluate(() => window.__level.lunge && window.__level.lunge()); await sleep(250); await shot(q, "12-minion-lunge");
  await q.context().close();
  const t = await page({ width: 393, height: 852 });
  await go(t, "?level=12&inset=59,34", 3500);
  await shot(t, "13-level-15pro");
  await t.context().close();
}
console.log("ERRORS", errors.length, JSON.stringify(errors.slice(0, 8)));
await browser.close();
