// v6 playtest (WebKit, iPhone 15 Pro): win 3 levels in a row + lose 1 through the real result -> map -> next flow,
// asserting full-size canvas, camera at rest, one instance per scene, and the expected music track after every transition.
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v6";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await webkit.launch();
const fails = [], errors = [], log = (...a) => console.log(...a);
let checks = 0, audioChecks = 0;
const seed = JSON.stringify({ v: 1, stars: {}, best: {}, unlocked: 1, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 0, xp: 0, heroLevels: [2, 2, 2], chests: [], daily: { date: "", done: false }, chapter: 1, starter: true, shake: "full", musicVol: 0.8, sfxVol: 1 });
async function newPage(opts = {}, init) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], ...opts });
  await ctx.addInitScript((s) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); localStorage.setItem("seeded", "1"); } }, seed);
  // controllable page visibility for the audio test
  await ctx.addInitScript(() => { let hid = false; Object.defineProperty(document, "hidden", { get: () => hid, configurable: true }); Object.defineProperty(document, "visibilityState", { get: () => (hid ? "hidden" : "visible"), configurable: true }); window.__setHidden = (h) => { hid = h; document.dispatchEvent(new Event("visibilitychange")); }; });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}
const shot = (p, n) => p.screenshot({ path: OUT + "/" + n + ".png" }).then(() => log("  shot", n));
const tapText = (p, scene, label) => p.evaluate(([scene, label]) => { const s = window.__hexbound.scene.getScene(scene); if (!s || !s.sys.isActive()) return false; let hit = false; const walk = (o) => { const l = o.list || (o.getAll && o.getAll()) || []; for (const c of l) { if (!hit && c.input && c.list && c.list.some((t) => typeof t.text === "string" && t.text.startsWith(label))) { c.emit("pointerup"); hit = true; } if (c.list) walk(c); } }; walk(s.children); return hit; }, [scene, label]);
const active = (p) => p.evaluate(() => window.__hexbound.scene.getScenes(true).map((s) => s.scene.key));
const waitScene = async (p, key, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const a = await active(p); if (a.length === 1 && a[0] === key) return true; await sleep(200); } return false; };
const idle = async (p, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(() => window.__level && window.__level.sys.isActive() && !window.__level.busy)) return true; await tapText(p, "Level", "GOT IT"); await sleep(200); } return false; };
async function assertScreen(p, where, key, expectH, music) {
  checks++;
  const st = await p.evaluate((key) => {
    const g = window.__hexbound, s = g.scene.getScene(key), c = s.cameras.main;
    const cv = document.querySelector("canvas").getBoundingClientRect();
    const instances = g.scene.scenes.filter((x) => x.scene.key === key).length;
    const canvases = document.querySelectorAll("canvas").length;
    // count UI built in this run (duplicate builds would double these)
    let gears = 0, hdr = 0; const walk = (o) => { for (const ch of (o.list || [])) { if (ch.type === "Text" && /^(HEROES|EMBERWOOD|FROSTFANG|MOVES)/.test(ch.text || "")) hdr++; if (ch.list) walk(ch); } }; walk(s.children);
    return { active: g.scene.getScenes(true).map((x) => x.scene.key), instances, canvases, zoom: c.zoom, expZ: s.scale.width / 390, scrollX: c.scrollX, expSX: 195 - c.width / 2, cv: [cv.x, cv.y, cv.width, cv.height].map(Math.round), inner: [innerWidth, innerHeight], hdr, camW: c.width, scaleW: s.scale.width };
  }, key);
  const h = expectH ?? st.inner[1];
  const bad = [];
  if (st.active.length !== 1 || st.active[0] !== key) bad.push("active " + st.active);
  if (st.instances !== 1 || st.canvases !== 1) bad.push("instances " + st.instances + "/" + st.canvases);
  if (Math.abs(st.zoom - st.expZ) > 1e-6) bad.push("zoom " + st.zoom + " != " + st.expZ);
  if (Math.abs(st.scrollX - st.expSX) >= 1) bad.push("scrollX " + st.scrollX + " != " + st.expSX);
  if (st.cv[0] || st.cv[1] || st.cv[2] !== st.inner[0] || Math.abs(st.cv[3] - h) > 1) bad.push("canvas " + st.cv + " vs " + st.inner[0] + "x" + h);
  if (st.camW !== st.scaleW) bad.push("camera width " + st.camW + " != " + st.scaleW);
  if (bad.length) fails.push(where + ": " + bad.join("; "));
  log("  " + where.padEnd(28), bad.length ? "FAIL " + bad.join("; ") : "ok", "zoom " + st.zoom.toFixed(3), "canvas " + st.cv.join(","), "hdr " + st.hdr);
  if (music) await assertMusic(p, where, music);
}
async function assertMusic(p, where, file, ms = 9000) {
  audioChecks++;
  const t = Date.now(); let m;
  while (Date.now() - t < ms) { m = await p.evaluate(() => window.__sfx.musicState()); if (m.playing === file && m.ctx === "running") break; await sleep(250); }
  const ok = m.playing === file && m.ctx === "running";
  if (!ok) fails.push(where + " music: want " + file + " got " + JSON.stringify(m));
  log("    music", ok ? "ok" : "FAIL", file, "ctx " + m.ctx, "decoded [" + m.decoded.join(",") + "]", "starts " + m.starts + " restarts " + m.restarts);
  return m;
}
async function swap(p) {
  const m = await p.evaluate(() => {
    const s = window.__level; const mv = s.g.board.findMove(); if (!mv) return null;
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
  await sleep(200); await p.mouse.click(xy.x, xy.y);
}
async function playToEnd(p, forceLose) {
  let n = 0;
  if (forceLose) await p.evaluate(() => { window.__level.g.movesLeft = 2; window.__level.refreshHud(); });
  while (n < 45) {
    await idle(p);
    if (await p.evaluate(() => window.__level.ended)) break;
    if (!forceLose && n % 3 === 2) await castByTap(p, n % 3); else if (!(await swap(p))) break;
    n++; await sleep(300);
  }
  for (let i = 0; i < 120; i++) {
    if (forceLose) { if (await tapText(p, "Level", "RETRY")) return n; }
    else { const a = await active(p); if (a.length === 1 && a[0] === "Map") { await sleep(1500); return n; } }
    await sleep(250);
  }
  fails.push(forceLose ? "no result button" : "no map after win"); return n;
}
async function playFromPopup(p, tag) {
  // v0.7.1: after a win the map no longer auto-opens the next level's popup; tap the current level node first
  await sleep(1200);
  const hasPlay = () => p.evaluate(() => { let hit = false; const walk = (o) => { for (const c of (o.list || [])) { if (c.input && c.list && c.list.some((t) => t.text === "PLAY")) hit = true; if (c.list) walk(c); } }; walk(window.__hexbound.scene.getScene("Map").children); return hit; });
  if (!(await hasPlay())) {
    const xy = await p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); const id = Math.min(...s.nodes.map((q) => q.id).filter((id) => id >= JSON.parse(localStorage.getItem("hexbound.save.v1")).unlocked)); const n = s.nodes.find((q) => q.id === id); const cam = s.cameras.main; return { x: (n.x - cam.worldView.x) * cam.zoom / devicePixelRatio, y: (n.y - cam.worldView.y) * cam.zoom / devicePixelRatio }; });
    await p.mouse.click(xy.x, xy.y); await sleep(800);
  }
  for (let i = 0; i < 40; i++) { if (await tapText(p, "Map", "PLAY")) break; await sleep(250); }
  if (!(await waitScene(p, "Level"))) fails.push(tag + " level did not start");
  await sleep(1200); await idle(p);
}

// ---------- run 1: Safari profile, 3 wins + 1 loss through the real flow ----------
{
  const p = await newPage();
  await p.goto(BASE + "?map", { waitUntil: "networkidle" }); await sleep(3000);
  await p.mouse.click(30, 300); // first gesture (unlocks audio)
  await assertScreen(p, "map start", "Map", null, "map.m4a");
  // open level 1 from its node
  const xy = await p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); const n = s.nodes.find((q) => q.id === 1); const cam = s.cameras.main; return { x: (n.x - cam.worldView.x) * cam.zoom / devicePixelRatio, y: (n.y - cam.worldView.y) * cam.zoom / devicePixelRatio }; });
  await p.mouse.click(xy.x, xy.y); await sleep(900);
  await playFromPopup(p, "L1");
  const results = [];
  for (const [lvl, lose] of [[1, false], [2, false], [3, false], [4, true]]) {
    await assertScreen(p, "L" + lvl + " start", "Level", null, "battle.m4a");
    const moves = await playToEnd(p, lose);
    const st = await p.evaluate(() => ({ won: window.__level.g.goalsDone(), made: window.__level.g.movesMade, score: window.__level.g.score }));
    results.push({ lvl, ...st, moves }); log("level", lvl, JSON.stringify(st));
    if (!(await waitScene(p, "Map"))) fails.push("L" + lvl + " map did not open");
    await sleep(1500);
    await assertScreen(p, "map after L" + lvl + (lose ? " (lost)" : " (won)"), "Map", null, "map.m4a");
    await shot(p, "map-after-L" + lvl + (lose ? "-lost" : "-won"));
    if (lvl < 4) await playFromPopup(p, "L" + (lvl + 1));
  }
  log("RESULTS", JSON.stringify(results));
  // ---- audio robustness on the map ----
  await p.evaluate(() => window.__setHidden(true)); await sleep(800);
  const hid = await p.evaluate(() => window.__sfx.musicState()); log("  hidden ->", hid.ctx);
  await p.evaluate(() => window.__setHidden(false)); await sleep(300);
  await assertMusic(p, "after visibility hidden/visible", "map.m4a");
  await p.evaluate(() => window.__sfx.ctx.suspend()); await sleep(200);
  log("  suspended ->", (await p.evaluate(() => window.__sfx.musicState())).ctx);
  await assertMusic(p, "after context suspend (watchdog)", "map.m4a");
  await p.evaluate(() => window.__sfx.ctx.suspend()); await p.mouse.click(30, 300);
  await assertMusic(p, "after suspend + tap", "map.m4a", 3000);
  const before = await p.evaluate(() => { const st = window.__sfx.musicState(); window.__sfx.cur.src.stop(); return st.starts; }); // iOS killing the source
  let mm; for (let i = 0; i < 40; i++) { mm = await p.evaluate(() => window.__sfx.musicState()); if (mm.starts > before && mm.playing === "map.m4a") break; await sleep(200); }
  log("    killed source -> starts", before, "->", mm.starts, "restarts", mm.restarts, "playing", mm.playing);
  if (!(mm.starts > before && mm.restarts >= 1 && mm.playing === "map.m4a")) fails.push("watchdog did not restart a killed source " + JSON.stringify(mm));
  await assertMusic(p, "after source killed (watchdog)", "map.m4a");
  // quick map -> level -> map switching never leaves silence
  await p.evaluate(() => window.__hexbound.scene.getScene("Map").go("Level", { id: 3 })); await sleep(250); await p.evaluate(() => window.__hexbound.scene.getScene("Level").sys.isActive() && 0);
  await waitScene(p, "Level"); await assertMusic(p, "fast switch -> level", "battle.m4a");
  await shot(p, "level-after-switch");
  await p.context().close();
}
// ---------- run 2: Home Screen simulation (innerHeight 59px short), win -> map ----------
{
  const init = () => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); };
  const p = await newPage({ viewport: { width: 393, height: 793 }, screen: { width: 393, height: 852 } }, init);
  await p.goto(BASE + "?level=1&inset=59,34", { waitUntil: "networkidle" }); await sleep(3500); await p.mouse.click(30, 300); await idle(p);
  await assertScreen(p, "standalone L1", "Level", 852, "battle.m4a");
  await playToEnd(p, false);
  await waitScene(p, "Map"); await sleep(1500);
  await assertScreen(p, "standalone map after win", "Map", 852, "map.m4a");
  await playFromPopup(p, "standalone L2");
  await assertScreen(p, "standalone L2", "Level", 852, "battle.m4a");
  await p.context().close();
  // full-height picture of the same flow (852 window, page layout forced to 793)
  const q = await newPage({ viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } }, init);
  await q.goto(BASE + "?level=2&vh=793&inset=59,34", { waitUntil: "networkidle" }); await sleep(3500); await q.mouse.click(30, 300); await idle(q);
  await playToEnd(q, false); await waitScene(q, "Map"); await sleep(1800);
  await assertScreen(q, "standalone-full map after win", "Map", 852, "map.m4a");
  await shot(q, "standalone-map-after-win");
  await q.context().close();
}
await b.close();
log("CHECKS", checks, "AUDIO CHECKS", audioChecks);
log("FAILS", fails.length, JSON.stringify(fails.slice(0, 20)));
log("ERRORS", errors.length, JSON.stringify([...new Set(errors)].slice(0, 15)));
