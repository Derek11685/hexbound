// v0.7.1 playtest (WebKit, iPhone 15 Pro, Home Screen 393x852 with 59/34 insets):
// win -> straight back to the map (no Victory popup), marker walks on, rewards toast, save persisted; boss win; fail flow unchanged; boss portrait spacing.
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v71";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const fails = [], errors = []; let checks = 0;
const check = (name, ok, detail = "") => { checks++; log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "  " + detail : "")); if (!ok) fails.push(name + " " + detail); };
const b = await webkit.launch();
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch"];
function seedFor(unlocked, chapter) {
  const stars = {}; for (let i = 1; i < unlocked; i++) stars[i] = (i % 3) + 1;
  return JSON.stringify({ v: 1, lpc: 40, lives: 5, livesAt: Date.now(), betaUnlimitedLives: true, stars, best: {}, unlocked, sfx: true, music: true, seenTutorials: TUT, gold: 900, xp: 2400, heroLevels: [5, 5, 5, 3], party: [0, 1, 2], chests: [], daily: { date: "", done: false }, chapter, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 });
}
async function newPage(seed) {
  const dev = devices["iPhone 15 Pro"];
  const ctx = await b.newContext({ ...dev, viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } });
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); sessionStorage.setItem("seeded", "1"); } }, seed);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  return p;
}
const shot = (p, n) => p.screenshot({ path: OUT + "/" + n + ".png" }).then(() => log("  shot", n));
const active = (p) => p.evaluate(() => window.__hexbound.scene.getScenes(true).map((s) => s.scene.key));
const waitScene = async (p, key, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { const a = await active(p); if (a.length === 1 && a[0] === key) return true; await sleep(150); } return false; };
const idle = async (p, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(() => window.__level && window.__level.sys.isActive() && !window.__level.busy)) return true; await sleep(200); } return false; };
const ls = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1") || "null"));
const idb = (p) => p.evaluate(() => new Promise((res) => { const rq = indexedDB.open("hexbound", 1); rq.onsuccess = () => { const db = rq.result; if (!db.objectStoreNames.contains("kv")) return res(null); const g = db.transaction("kv").objectStore("kv").get("save"); g.onsuccess = () => res(g.result ?? null); g.onerror = () => res(null); }; rq.onerror = () => res(null); }));
const texts = (p, key) => p.evaluate((key) => { const out = []; const walk = (o) => { for (const c of (o.list || [])) { if (c.type === "Text" && c.visible && (c.alpha > 0.05)) out.push(c.text); if (c.list) walk(c); } }; const s = window.__hexbound.scene.getScene(key); if (s) walk(s.children); return out; }, key);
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
// modal detection: any object with a "NEXT"/"MAP"/"RETRY" button text, or "VICTORY"/"Complete" title, in the Level scene
const modalTexts = async (p) => (await texts(p, "Level")).filter((t) => /^(NEXT|MAP|RETRY|VICTORY!?|So Close!|Level \d+ Complete)$/i.test(t.trim()));
const mapInfo = (p) => p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); const m = s.marker; return { chapter: s.chapter, marker: m ? { x: m.x, y: m.y } : null, nodes: s.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, r: n.r })), scrollY: s.scrollY, H: s.v.H, top: s.v.top, bottom: s.v.bottom, banner: !!s.rewardBanner, wr: s.winReturnState, popup: !!s.popup }; });
const camOk = (p, key) => p.evaluate((key) => { const g = window.__hexbound, s = g.scene.getScene(key), c = s.cameras.main; const cv = document.querySelector("canvas").getBoundingClientRect(); return { zoomOk: Math.abs(c.zoom - s.scale.width / 390) < 1e-6, sxOk: Math.abs(c.scrollX - (195 - c.width / 2)) < 1, canvas: [cv.width, cv.height].map(Math.round), inner: [innerWidth, innerHeight], active: g.scene.getScenes(true).map((x) => x.scene.key) }; }, key);

async function winFlow(tag, level, unlocked, chapter, opts = {}) {
  log("== " + tag + " (level " + level + ")");
  const p = await newPage(seedFor(unlocked, chapter));
  await p.goto(BASE + "?level=" + level + "&inset=59,34", { waitUntil: "networkidle" }); await sleep(2500); await p.mouse.click(30, 400); await idle(p, 30000);
  const before = await ls(p);
  await p.evaluate((boss) => { const g = window.__level.g; g.movesLeft = 40; if (boss) { g.bossHp = Math.min(g.bossHp, 30); window.__level.refreshEnemy(); } window.__level.refreshHud(); }, !!opts.boss);
  let n = 0;
  const ended = () => p.evaluate(() => !window.__level.sys.isActive() || window.__level.ended);
  const ready = async () => { const t = Date.now(); while (Date.now() - t < 30000) { if (await ended()) return; if (await p.evaluate(() => window.__level.sys.isActive() && !window.__level.busy)) return; await sleep(100); } };
  while (n < 40) { await ready(); if (await ended()) break; if (n % 3 === 2) await castByTap(p, n % 3); else if (!(await swap(p))) break; n++; await sleep(250); }
  check(tag + ": level won", await p.evaluate(() => window.__level.g.goalsDone()));
  // watch for any victory modal until we are back on the map
  let sawModal = [], t0 = Date.now(), onMap = false, toastShot = false, toastTexts = [], bannerSeen = false, markerStart = null;
  const bannerTexts = () => p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); const c = s && s.sys.isActive() ? s.rewardBanner : null; if (!c || !c.active) return null; const out = []; const walk = (o) => { for (const q of (o.list || [])) { if (q.type === "Text") out.push(q.text); if (q.list) walk(q); } }; walk(c); return { texts: out, alpha: c.alpha }; });
  while (Date.now() - t0 < 60000) {
    const a = await active(p);
    if (a.includes("Level")) { const m = await modalTexts(p); if (m.length) sawModal.push(...m); }
    if (a.includes("Map")) {
      const bt = await bannerTexts();
      if (bt && bt.alpha > 0.8) { bannerSeen = true; toastTexts = bt.texts; if (opts.shotToast && !toastShot) { await shot(p, opts.shotToast); toastShot = true; } }
      if (!markerStart) markerStart = await p.evaluate((id) => { const s = window.__hexbound.scene.getScene("Map"); return s.marker ? { x: s.marker.x, y: s.marker.y } : null; }, level);
    }
    if (a.length === 1 && a[0] === "Map") { onMap = true; break; }
    if (onMap && bannerSeen) break;
    await sleep(100);
  }
  // keep polling a little for the toast if the map arrived before it
  for (let i = 0; i < 30 && !bannerSeen; i++) { const bt = await bannerTexts(); if (bt && bt.alpha > 0.8) { bannerSeen = true; toastTexts = bt.texts; if (opts.shotToast && !toastShot) { await shot(p, opts.shotToast); toastShot = true; } } await sleep(100); }
  check(tag + ": no Victory popup appeared", sawModal.length === 0, [...new Set(sawModal)].join(","));
  check(tag + ": returned to map automatically", onMap, "after " + (Date.now() - t0) + " ms");
  const saved = await ls(p);
  check(tag + ": save written before/at map (unlocked " + (level + 1 <= 320 ? Math.max(unlocked, level + 1) : 320) + ")", saved.unlocked === (level >= 320 ? 320 : Math.max(unlocked, level + 1)) && saved.stars[level] > 0 && saved.gold > before.gold, "unlocked " + saved.unlocked + " stars " + saved.stars[level] + " gold " + before.gold + "->" + saved.gold + " xp " + before.xp + "->" + saved.xp);
  const mi1 = await mapInfo(p);
  const mt = await texts(p, "Map");
  check(tag + ": rewards toast visible on map", bannerSeen && toastTexts.some((t) => /Complete!|Defeated!/.test(t)) && toastTexts.some((t) => /^Score /.test(t)), toastTexts.join(" | "));
  check(tag + ": no level-start popup on map", !mi1.popup && !mt.includes("PLAY"));
  if (opts.shotToast && !toastShot) await shot(p, opts.shotToast);
  const cam = await camOk(p, "Map");
  check(tag + ": map camera/canvas normal after transition", cam.zoomOk && cam.sxOk && cam.canvas[0] === 393 && cam.canvas[1] === 852, JSON.stringify(cam));
  if (opts.chapter) check(tag + ": map shows chapter " + opts.chapter, mi1.chapter === opts.chapter, "chapter " + mi1.chapter);
  await sleep(2600);
  const mi2 = await mapInfo(p);
  log("  winReturnState", JSON.stringify(mi2.wr));
  const target = mi2.nodes.find((q) => q.id === mi2.wr?.to);
  if (target && mi2.marker) {
    const d = Math.hypot(mi2.marker.x - target.x, mi2.marker.y - (target.y - (target.r + 30 + (target.r > 30 ? 18 : 0))));
    check(tag + ": marker is on the next level " + target.id, d < 12, "dist " + d.toFixed(1));
    const sy = target.y - mi2.scrollY; check(tag + ": next level in view", sy > mi2.top + 100 && sy < mi2.H - 90, "screen y " + sy.toFixed(0));
  } else check(tag + ": marker/target found", false, JSON.stringify({ target, marker: mi2.marker }));
  if (!opts.boss || opts.expectMoved !== false) check(tag + ": marker moved from completed node", !!mi2.wr?.moved, JSON.stringify(mi2.wr));
  if (!opts.boss) check(tag + ": stars popped on completed node", (mi2.wr?.starsPopped ?? 0) > 0, JSON.stringify(mi2.wr));
  if (opts.shotAfter) await shot(p, opts.shotAfter);
  await sleep(1500);
  check(tag + ": toast faded away on its own", !(await mapInfo(p)).banner);
  const m = await idb(p);
  check(tag + ": IndexedDB mirror has the win", !!m && m.save.unlocked === saved.unlocked && (m.save.stars[level] ?? 0) > 0, m ? "idb unlocked " + m.save.unlocked : "no mirror");
  // reload keeps progress
  await p.reload({ waitUntil: "networkidle" }); await sleep(2500);
  const rl = await ls(p);
  check(tag + ": reload keeps progress", rl.unlocked === saved.unlocked && rl.stars[level] === saved.stars[level] && rl.gold === saved.gold, "unlocked " + rl.unlocked);
  await p.context().close();
}

await winFlow("normal win L26", 26, 26, 2, { shotToast: "01-map-after-win-toast-home", shotAfter: "02-marker-on-next-level-home" });
await winFlow("boss win L42", 42, 42, 2, { boss: true, chapter: 3, shotToast: "03-map-after-boss-win-toast-home", shotAfter: "04-marker-next-chapter-home" });
await winFlow("normal win L44", 44, 44, 3, {});
await winFlow("final boss L320", 320, 320, 5, { boss: true, chapter: 8, expectMoved: false });

// fail flow unchanged
{
  log("== fail flow");
  const p = await newPage(seedFor(26, 2));
  await p.goto(BASE + "?level=26&inset=59,34", { waitUntil: "networkidle" }); await sleep(2500); await p.mouse.click(30, 400); await idle(p);
  const before = await ls(p);
  await p.evaluate(() => { window.__level.g.movesLeft = 1; window.__level.refreshHud(); });
  for (let i = 0; i < 6; i++) { await idle(p); if (await p.evaluate(() => window.__level.ended)) break; if (!(await swap(p))) break; await sleep(300); }
  await sleep(2500);
  const t = await modalTexts(p);
  check("fail: still on Level scene with 'So Close!' panel", (await active(p)).includes("Level") && t.includes("So Close!") && t.includes("RETRY") && t.includes("MAP"), t.join(","));
  await shot(p, "05-fail-panel-unchanged-home");
  check("fail: progress unchanged", (await ls(p)).unlocked === before.unlocked);
  await p.context().close();
}

// boss portrait spacing on every chapter map
for (const [c, boss, unl] of [[1, 21, 20], [2, 42, 41], [3, 63, 62], [4, 84, 83], [5, 320, 104]]) {
  const p = await newPage(seedFor(unl, c)); // the level before the boss is current -> marker above it too
  await p.goto(BASE + "?map&chapter=" + c + "&inset=59,34", { waitUntil: "networkidle" }); await sleep(3500);
  const r = await p.evaluate((boss) => {
    const s = window.__hexbound.scene.getScene("Map");
    const bn = s.nodes.find((q) => q.id === boss), pn = s.nodes.find((q) => q.id === boss - 1);
    // scroll so the boss and previous node are visible
    void bn;
    const prevStarsBottom = pn.y + pn.r + 8 + 3 + 9;
    const bossBottom = bn.y + bn.r * 1.25;
    const markerTop = pn.y - (pn.r + 30) - 22;
    return { gapNodes: pn.y - bn.y, bossBottom, prevTop: pn.y - pn.r * 1.15, prevStarsBottom, markerTop, bossLabelTop: bn.y - bn.r - 18 - 9, headerBottom: s.v.top + 6 + 54 + 37, bossY: bn.y, scrollY: s.scrollY };
  }, boss);
  await sleep(500);
  check("Ch" + c + " boss " + boss + ": portrait clears previous node " + (boss - 1), r.prevTop - r.bossBottom > 4, "clearance " + (r.prevTop - r.bossBottom).toFixed(1));
  check("Ch" + c + " boss " + boss + ": portrait clears marker above node " + (boss - 1), r.markerTop - r.bossBottom > 0, "clearance " + (r.markerTop - r.bossBottom).toFixed(1));
  check("Ch" + c + " boss " + boss + ": BOSS label clear of header", r.bossLabelTop - r.scrollY > r.headerBottom, "label top " + (r.bossLabelTop - r.scrollY).toFixed(0) + " header bottom " + r.headerBottom.toFixed(0));
  await shot(p, "boss-node-ch" + c + (c === 2 ? "-L41" : "") + "-home");
  await p.context().close();
}
await b.close();
log("\nchecks", checks, "fails", fails.length, "page errors", errors.length);
if (fails.length) log("FAILS:\n" + fails.join("\n"));
if (errors.length) log("ERRORS:\n" + [...new Set(errors)].slice(0, 15).join("\n"));
process.exit(fails.length || errors.length ? 1 : 0);
