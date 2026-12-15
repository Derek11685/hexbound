// v0.7.4 size-matrix screenshots (WebKit): every screen at five iPhone sizes, in Home Screen (standalone + insets) and Safari-tab mode.
// BASE=... OUT=... PREFIX=after SIZES=se,mini,15,plus,promax MODES=home,safari ONLY=title,level node tools/shots74.mjs
// Also runs layout audits (nothing under the notch / home indicator, text inside frames) and prints WARN lines.
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v80";
const PREFIX = process.env.PREFIX || "after";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SIZES = {
  se: { w: 375, h: 667, top: 20, bottom: 0, safariH: 553, dpr: 2 },
  mini: { w: 375, h: 812, top: 50, bottom: 34, safariH: 635, dpr: 3 },
  "15": { w: 393, h: 852, top: 59, bottom: 34, safariH: 659, dpr: 3 },
  plus: { w: 430, h: 932, top: 59, bottom: 34, safariH: 739, dpr: 3 },
  promax: { w: 440, h: 956, top: 62, bottom: 34, safariH: 763, dpr: 3 },
};
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch"];
const seed = (unl, ch, seen = TUT, extra = {}) => { const stars = {}; for (let i = 1; i < unl; i++) stars[i] = (i % 3) + 1; return JSON.stringify({ v: 1, stars, best: {}, unlocked: unl, sfx: false, music: false, seenTutorials: seen, gold: 1018, xp: 2400, heroLevels: [4, 4, 4], chests: ["c1a", "c1b", "c1c"], daily: { date: "", done: false }, chapter: ch, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1, ...extra }); };
const MAPCUR = { 1: 10, 2: 30, 3: 50, 4: 70, 5: 90, 6: 112, 7: 135, 8: 160 };
const TUT8 = [...TUT, "sand", "golden", "sphinx", "current", "coral", "lantern", "kraken", "cloud", "mimic", "lich", "party"];
const WIN = (id, o = {}) => ({ id, stars: 3, score: 12840, gold: 120, xp: 60, rankUp: 0, boss: false, daily: false, chapterDone: false, allDone: false, ...o });
const scenes = [];
scenes.push({ n: "title", q: "", s: seed(27, 2) });
scenes.push({ n: "title-begun", q: "", s: seed(120, 6), act: "tapTitle" });
for (let c = 1; c <= 8; c++) {
  scenes.push({ n: "map-ch" + c + "-current", q: "?map&chapter=" + c, s: seed(MAPCUR[c], c, TUT8) });
  scenes.push({ n: "map-ch" + c + "-top", q: "?map&chapter=" + c, s: seed(MAPCUR[c], c, TUT8), act: "mapTop" });
}
scenes.push({ n: "map-toast", q: "?map&chapter=2", s: seed(30, 2), act: "toast", wr: WIN(29, { rankUp: 5 }) });
scenes.push({ n: "map-toast-boss", q: "?map&chapter=6", s: seed(106, 6, TUT8), act: "toast", wr: WIN(105, { boss: true, chapterDone: true, xp: 0, relic: "Bog Witch's Orb", hero: "Valka Emberheart" }) });
scenes.push({ n: "map-levelpopup", q: "?map&chapter=7", s: seed(140, 7, TUT8), act: "popup", id: 140 });
scenes.push({ n: "heroes", q: "?heroes", s: seed(120, 6, TUT8) });
scenes.push({ n: "heroes-locked", q: "?heroes", s: seed(27, 2) });
scenes.push({ n: "party", q: "?party", s: seed(120, 6, TUT8, { party: [3, 0, 1] }) });
scenes.push({ n: "party-locked", q: "?party", s: seed(40, 2) });
scenes.push({ n: "trophy", q: "?trophy", s: seed(130, 7, TUT8) });
scenes.push({ n: "trophy-claimed", q: "?trophy", s: seed(170, 8, TUT8, { relicsClaimed: ["dragon","wyrm","widow","golem","witch","sphinx","kraken","lich"] }) });
for (const [n, id, w] of [["level-05", 5, 0], ["level-50", 50, 0], ["level-56", 56, 0], ["level-106", 106, 0], ["level-108", 108, 0], ["level-112", 112, 0], ["level-127", 127, 0], ["level-129", 129, 0], ["level-140", 140, 0], ["level-148", 148, 0], ["level-150", 150, 0], ["level-160", 160, 0], ["boss-63", 63, 12], ["boss-105", 105, 12], ["boss-126", 126, 12], ["boss-147", 147, 12], ["boss-168", 168, 12]])
  scenes.push({ n, q: "?level=" + id, s: seed(170, 1, TUT8, { party: [0, 3, 1] }), wait: w ? 9000 : 4500 });
scenes.push({ n: "boss-63-attack", q: "?level=63", s: seed(170, 1, TUT8), wait: 9000, act: "attack" });
scenes.push({ n: "boss-126-attack", q: "?level=126", s: seed(170, 1, TUT8), wait: 9000, act: "attack" });
scenes.push({ n: "boss-147-attack", q: "?level=147", s: seed(170, 1, TUT8), wait: 9000, act: "attack" });
scenes.push({ n: "boss-168-attack", q: "?level=168", s: seed(170, 1, TUT8), wait: 9000, act: "attack" });
scenes.push({ n: "level-tutorial-106", q: "?level=106", s: seed(170, 1, TUT), wait: 5000 });
scenes.push({ n: "level-tutorial-150", q: "?level=150", s: seed(170, 1, TUT8.filter((t) => t !== "mimic")), wait: 5000 });

const sizes = (process.env.SIZES || Object.keys(SIZES).join(",")).split(",");
const modes = (process.env.MODES || "home,safari").split(",");
const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
const b = await webkit.launch();
const errs = [], warns = [];
const jobs = [];
for (const sz of sizes) for (const mode of modes) for (const sc of scenes) if (!only || only.some((o) => sc.n.includes(o))) jobs.push({ sz, mode, sc });

async function run({ sz, mode, sc }) {
  const S = SIZES[sz], home = mode === "home";
  const dev = devices["iPhone 15 Pro"];
  const vh = home ? S.h : S.safariH;
  const ctx = await b.newContext({ ...dev, deviceScaleFactor: S.dpr, viewport: { width: S.w, height: vh }, screen: { width: S.w, height: S.h } });
  if (home) await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); sessionStorage.setItem("seeded", "1"); } }, sc.s);
  const p = await ctx.newPage();
  const tag = sz + "-" + mode + "-" + sc.n;
  p.on("pageerror", (e) => errs.push(tag + " PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errs.push(tag + " console: " + m.text()); });
  const ins = home ? S.top + "," + S.bottom : "0,0";
  await p.goto(BASE + (sc.q ? sc.q + "&" : "?") + "inset=" + ins, { waitUntil: "networkidle" });
  await sleep(sc.wait ? Math.min(sc.wait, 4000) : 3000);
  if (sc.q.startsWith("?level") && !sc.n.startsWith("level-tutorial")) {
    // wait for the level intro (banner / boss entrance) to finish so the board is interactive and visible
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) { const ok = await p.evaluate(() => !!(window.__level && window.__level.sys.isActive() && !window.__level.busy && !window.__level.ended)); if (ok) break; await sleep(300); }
    await sleep(600);
  } else await sleep(1500);
  try {
    const map = (fn, arg) => p.evaluate(fn, arg);
    if (sc.act === "mapTop") { await map(() => { const s = window.__hexbound.scene.getScene("Map"); s.scrollY = 0; s.applyScroll(); }); await sleep(500); }
    if (sc.act === "toast") { await map((wr) => { const s = window.__hexbound.scene.getScene("Map"); s.scene.restart({ chapter: s.chapter, winReturn: wr }); }, sc.wr); await sleep(1100); }
    if (sc.act === "mapSettings") { await map(() => { const s = window.__hexbound.scene.getScene("Map"); const ic = s.header.list.filter((c) => c.list && c.list[0] && c.list[0].texture && c.list[0].texture.key === "iconbtn"); ic[ic.length - 1].emit("pointerup"); }); await sleep(900); }
    if (sc.act === "popup") { await map((id) => { const s = window.__hexbound.scene.getScene("Map"); s.scene.restart({ chapter: s.chapter, autostart: id }); }, sc.id); await sleep(1800); }
    if (sc.act === "daily") { await map(() => { window.__hexbound.scene.getScene("Map").openDaily(); }); await sleep(900); }
    if (sc.act === "tapTitle") { await p.mouse.click(195, 300); await sleep(1800); }
    if (sc.act === "attack") { await map(() => { const l = window.__level; l.g.bossTimer = 1; const att = l.g.bossTick(); if (att) l.bossAttack(att); }); await sleep(2600); }
    if (sc.act === "phase") { await map(() => { window.__level.banner("Phase 2: Gear Frenzy", "The golem's plates split open!", 6000); }); await sleep(700); }
    if (sc.act === "fail") { await map(() => { const l = window.__level; l.g.movesLeft = 0; l.refreshHud(); l.lose(); }); await sleep(2600); }
    if (sc.act === "pause") { await map(() => { window.__level.openMenu(); }); await sleep(900); }
    await p.screenshot({ path: OUT + "/" + PREFIX + "-" + tag + ".png" });
    // audits
    const a = await p.evaluate(({ home, top, bottom }) => {
      const out = [];
      const g = window.__hexbound, sc = g.scene.getScenes(true)[0]; if (!sc) return ["no scene"];
      const z = sc.cameras.main.zoom, H = sc.scale.height / z;
      const k = 390 / innerWidth, tIn = home ? top * k : 0, bIn = home ? bottom * k : 0;
      const walk = (o, d) => { for (const c of (o.list || [])) { if (c.type === "Text" && c.visible && c.alpha > 0.5 && c.text && c.parentContainer !== undefined) { const bd = c.getBounds(); const wy = bd.y - sc.cameras.main.worldView.y, hh = bd.height; if (!(sc.scrollY !== undefined) && !sc.header) { if (wy < tIn - 1) out.push("text under notch: " + c.text.slice(0, 24) + " y=" + Math.round(wy)); } if (wy + hh > H - Math.max(0, bIn - 10) + 1 && wy < H) out.push("text in home-indicator zone: " + c.text.slice(0, 24) + " bottom=" + Math.round(wy + hh) + " H=" + Math.round(H)); if (bd.x < -1 || bd.right > 391) out.push("text off-screen x: " + c.text.slice(0, 24) + " " + Math.round(bd.x) + ".." + Math.round(bd.right)); } if (c.list) walk(c, d + 1); } };
      walk(sc.children, 0);
      return out.slice(0, 8);
    }, { home, top: S.top, bottom: S.bottom });
    for (const w of a) warns.push(tag + ": " + w);
  } catch (e) { errs.push(tag + " ACTION " + e.message.split("\n")[0]); try { await p.screenshot({ path: OUT + "/" + PREFIX + "-" + tag + ".png" }); } catch {} }
  await ctx.close();
}
const POOL = Number(process.env.POOL || 3);
let idx = 0;
await Promise.all(Array.from({ length: POOL }, async () => { while (idx < jobs.length) { const j = jobs[idx++]; await run(j); } }));
await b.close();
console.log("shots", jobs.length, "-> " + OUT + "/" + PREFIX + "-<size>-<mode>-<scene>.png");
console.log(warns.length ? "WARNS:\n" + warns.join("\n") : "no layout warnings");
console.log(errs.length ? "ERRORS:\n" + errs.slice(0, 20).join("\n") : "no errors");
