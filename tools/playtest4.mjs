// v4 real playtest in WebKit (Safari's engine) with the iPhone 15 Pro profile.
// Plays full levels (incl. a boss), casts hero spells by tapping cards, switches shake to FULL in Settings,
// fires spurious resize/visualViewport events mid-combo, and asserts the camera always settles exactly on rest.
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v4";
const LEVELS = (process.env.LEVELS || "3,9,16,21,25,30").split(",").map(Number);
const MAXMOVES = Number(process.env.MAXMOVES || 40);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await webkit.launch();
const dev = devices["iPhone 15 Pro"];
const errors = [], fails = [], log = (...a) => console.log(...a);
const seed = { v: 1, stars: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [i + 1, 3])), best: {}, unlocked: 42, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 640, xp: 900, heroLevels: [3, 3, 3], chests: ["c1a"], daily: { date: "", done: false }, chapter: 1, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 };
async function newPage(opts = {}, init) {
  const ctx = await browser.newContext({ ...dev, ...opts });
  await ctx.addInitScript((s) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); localStorage.setItem("seeded", "1"); } }, JSON.stringify(seed));
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}
const shot = (p, n) => p.screenshot({ path: OUT + "/" + n + ".png" }).then(() => log("  shot", n));
const tapText = (p, label) => p.evaluate((label) => { const s = window.__level; if (!s || !s.lTop) return false; let hit = false; const walk = (o) => { if (o.list) for (const c of o.list) { if (!hit && c.input && c.list && c.list.some((t) => t.text === label)) { c.emit("pointerup"); hit = true; } walk(c); } }; walk(s.lTop); walk(s.lUi); return hit; }, label);
const dismiss = (p) => tapText(p, "GOT IT");
const idle = async (p, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(() => window.__level && !window.__level.busy)) return true; await dismiss(p); await sleep(200); } return false; };
const geom = (p) => p.evaluate(() => { const c = document.querySelector("canvas").getBoundingClientRect(), a = document.getElementById("app").getBoundingClientRect(); return { canvas: [c.x, c.y, c.width, c.height].map(Math.round), app: [a.x, a.y, a.width, a.height].map(Math.round), inner: [innerWidth, innerHeight], screen: [screen.width, screen.height], sa: document.documentElement.classList.contains("sa") }; });
async function settledCam(p) {
  for (let i = 0; i < 40; i++) { const st = await p.evaluate(() => window.__level.camState()); if (!st.busy) { await sleep(60); return p.evaluate(() => { const s = window.__level; return { ...s.camState(), expZ: s.scale.width / 390 }; }); } await sleep(80); }
  return p.evaluate(() => ({ ...window.__level.camState(), expZ: window.__level.scale.width / 390, timeout: true }));
}
const stats = { moves: 0, checks: 0, camFails: 0, rectFails: 0, spells: 0, maxZoomDev: 0, maxScrollDev: 0, levels: [] };
async function checkSettled(p, where, expectH) {
  const c = await settledCam(p); stats.checks++;
  const zd = Math.abs(c.zoom - c.restZoom), sx = Math.abs(c.scrollX - c.restScrollX), sy = Math.abs(c.scrollY - c.restScrollY), ze = Math.abs(c.restZoom - c.expZ);
  if (zd > 1e-6 || sx >= 1 || sy >= 1 || ze > 1e-6 || c.timeout) { stats.camFails++; fails.push(where + " cam " + JSON.stringify(c)); }
  const g = await geom(p); const h = expectH ?? g.inner[1];
  if (g.canvas[0] !== 0 || g.canvas[1] !== 0 || g.canvas[2] !== g.inner[0] || Math.abs(g.canvas[3] - h) > 1) { stats.rectFails++; fails.push(where + " rect " + JSON.stringify(g)); }
}
async function swap(p) {
  const m = await p.evaluate(() => {
    const s = window.__level; const b = s.g.board;
    // prefer a move that makes a special: try all valid swaps on a clone-free heuristic (findMove fallback)
    const mv = b.findMove(); if (!mv) return null;
    const cam = s.cameras.main, z = cam.zoom, dpr = window.devicePixelRatio;
    const ts = (q) => { const w = s.pos(q.c, q.r); return { x: (w.x - cam.worldView.x) * z / dpr, y: (w.y - cam.worldView.y) * z / dpr }; };
    return [ts(mv[0]), ts(mv[1])];
  });
  if (!m) return false;
  await p.mouse.move(m[0].x, m[0].y); await p.mouse.down();
  await p.mouse.move((m[0].x + m[1].x) / 2, (m[0].y + m[1].y) / 2, { steps: 2 });
  await p.mouse.move(m[1].x, m[1].y, { steps: 2 }); await p.mouse.up();
  return true;
}
async function castByTap(p, i) {
  const xy = await p.evaluate((i) => { const s = window.__level; s.g.charge[i] = 999; s.refreshHeroes(); const h = s.heroes[i]; const cam = s.cameras.main, z = cam.zoom, dpr = devicePixelRatio; const w = h.box.getWorldTransformMatrix(); return { x: (w.tx - cam.worldView.x) * z / dpr, y: (w.ty - cam.worldView.y) * z / dpr }; }, i);
  await sleep(250); await p.mouse.click(xy.x, xy.y); stats.spells++;
}
async function playLevel(p, id, tag) {
  await p.goto(BASE + "?level=" + id, { waitUntil: "networkidle" });
  await sleep(1500);
  await idle(p, 45000);
  await checkSettled(p, "L" + id + " start");
  let n = 0, shotMid = false;
  while (n < MAXMOVES) {
    await idle(p, 45000);
    if (await p.evaluate(() => window.__level.ended)) break;
    // combos: every 3rd move add a pre-made special next to a match, every 5th move cast a hero spell
    if (n % 5 === 2) { await castByTap(p, n % 3); }
    else {
      if (n % 3 === 1) await p.evaluate(() => { const s = window.__level; const mv = s.g.board.findMove(); if (mv) { const g = s.g.board.get(mv[0].c, mv[0].r); if (g && !g.special) { g.special = ["line", "bomb", "prism"][Math.floor(Math.random() * 3)]; s.views.get(g.id)?.img && s.refreshGem?.(g); } } });
      if (!(await swap(p))) break;
    }
    n++; stats.moves++;
    // spurious viewport events mid-combo (what iOS fires during play): must not move the game
    await sleep(250);
    await p.evaluate(() => { window.dispatchEvent(new Event("resize")); window.visualViewport?.dispatchEvent(new Event("resize")); });
    const mid = await p.evaluate(() => window.__level.camState());
    stats.maxZoomDev = Math.max(stats.maxZoomDev, Math.abs(mid.zoom / mid.restZoom - 1));
    stats.maxScrollDev = Math.max(stats.maxScrollDev, Math.abs(mid.scrollX - mid.restScrollX) / mid.restZoom, Math.abs(mid.scrollY - mid.restScrollY) / mid.restZoom);
    if (!shotMid && mid.busy) { await shot(p, tag + "-midcombo"); shotMid = true; }
    await idle(p, 45000);
    await checkSettled(p, "L" + id + " move " + n);
  }
  await sleep(2500);
  const st = await p.evaluate(() => { const s = window.__level; return { ended: s.ended, won: s.g.goalsDone?.(), score: s.g.score, made: s.g.movesMade }; });
  stats.levels.push({ id, ...st, moves: n }); log("level", id, JSON.stringify(st));
  await shot(p, tag + "-end");
}

// ---------- 1) iPhone 15 Pro (Safari tab profile) full levels ----------
{
  const p = await newPage();
  // Settings: switch shake to FULL through the real UI
  await p.goto(BASE + "?level=" + LEVELS[0], { waitUntil: "networkidle" }); await sleep(1500); await idle(p);
  await p.evaluate(() => window.__level.openMenu()); await sleep(700); await tapText(p, "SETTINGS"); await sleep(800);
  await tapText(p, "FULL"); await sleep(500); await shot(p, "01-settings-full");
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1")).shake); log("shake saved:", sv); if (sv !== "full") fails.push("shake not saved as full: " + sv);
  await tapText(p, "DONE"); await sleep(600); await tapText(p, "RESUME"); await sleep(600);
  await checkSettled(p, "after settings");
  for (const id of LEVELS) await playLevel(p, id, "L" + id);
  log("tab geom", JSON.stringify(await geom(p)));
  await p.context().close();
}
// ---------- 2) standalone simulation: innerHeight 59px short of the screen ----------
{
  const init = () => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); };
  const p = await newPage({ viewport: { width: 393, height: 793 }, screen: { width: 393, height: 852 } }, init);
  for (const [n, url] of [["title", "?inset=59,34"], ["level", "?level=12&inset=59,34"]]) {
    await p.goto(BASE + url, { waitUntil: "networkidle" }); await sleep(3500);
    const g = await geom(p); log("standalone-sim", n, JSON.stringify(g));
    if (!g.sa || g.app[3] !== 852 || g.canvas[3] !== 852) fails.push("standalone " + n + " not full height " + JSON.stringify(g));
    if (n === "level") { await idle(p); for (let i = 0; i < 4; i++) { await swap(p); await sleep(300); await p.evaluate(() => dispatchEvent(new Event("resize"))); await idle(p); await checkSettled(p, "standalone move " + i, 852); } }
  }
  await p.context().close();
  // full-height picture of the same case: a 852-tall window where the page's layout height is forced to 793 (?vh)
  const q = await newPage({ viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } }, init);
  for (const [n, url] of [["title", "?vh=793&inset=59,34"], ["map", "?map&vh=793&inset=59,34"], ["level", "?level=21&vh=793&inset=59,34"]]) {
    await q.goto(BASE + url, { waitUntil: "networkidle" }); await sleep(n === "level" ? 9000 : 3500); await dismiss(q).catch(() => {});
    const g = await geom(q); log("standalone-full", n, JSON.stringify(g)); if (g.canvas[3] !== 852) fails.push("standalone-full " + n + " " + JSON.stringify(g));
    await shot(q, "20-standalone-" + n);
  }
  await q.context().close();
}
await browser.close();
log("STATS", JSON.stringify(stats));
log("FAILS", fails.length, JSON.stringify(fails.slice(0, 15)));
log("ERRORS", errors.length, JSON.stringify([...new Set(errors)].slice(0, 15)));
