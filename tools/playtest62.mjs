// v0.6.2 playtest (WebKit, iPhone 15 Pro): Chapter 2 map music + save safety (IndexedDB mirror, backup/restore codes).
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v62";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await webkit.launch();
const fails = [], errors = [], log = (...a) => console.log(...a);
const check = (name, ok, detail = "") => { log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "  " + detail : "")); if (!ok) fails.push(name + " " + detail); };
// old-format save: exactly what v0.6 wrote (no savedAt), player in Chapter 2
const stars = {}; for (let i = 1; i <= 24; i++) stars[i] = (i % 3) + 1;
const oldSave = { v: 1, stars, best: { 1: 1200, 24: 3400 }, unlocked: 25, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 640, xp: 910, heroLevels: [3, 2, 4], chests: ["c1"], daily: { date: "", done: false }, chapter: 2, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 };
async function ctxNew(seed) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"] });
  if (seed) await ctx.addInitScript((s) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); localStorage.setItem("hexbound.economy.v1", JSON.stringify({ currency: {}, boosters: { hammer: 2, swap: 1 }, passXp: 30 })); localStorage.setItem("seeded", "1"); } }, seed);
  return ctx;
}
async function pageNew(ctx) {
  const p = await ctx.newPage(); const music = [];
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  p.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
  p.on("request", (r) => { if (r.url().includes("/audio/music/") && r.url().endsWith(".m4a")) music.push(r.url().split("/").pop()); });
  p.musicReqs = music;
  return p;
}
const active = (p) => p.evaluate(() => window.__hexbound.scene.getScenes(true).map((s) => s.scene.key));
const waitScene = async (p, key, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const a = await active(p); if (a.length === 1 && a[0] === key) return true; await sleep(200); } return false; };
async function music(p, file, ms = 9000) { const t = Date.now(); let m; while (Date.now() - t < ms) { m = await p.evaluate(() => window.__sfx.musicState()); if (m.playing === file && m.ctx === "running") break; await sleep(250); } return m; }
const tapText = (p, scene, label) => p.evaluate(([scene, label]) => { const s = window.__hexbound.scene.getScene(scene); if (!s || !s.sys.isActive()) return false; let hit = false; const walk = (o) => { const l = o.list || (o.getAll && o.getAll()) || []; for (const c of l) { if (!hit && c.input && c.list && c.list.some((t) => typeof t.text === "string" && t.text.startsWith(label))) { c.emit("pointerup"); hit = true; } if (c.list) walk(c); } }; walk(s.children); return hit; }, [scene, label]);
const ls = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1") || "null"));
const idb = (p) => p.evaluate(() => new Promise((res) => { const rq = indexedDB.open("hexbound", 1); rq.onsuccess = () => { const db = rq.result; if (!db.objectStoreNames.contains("kv")) return res(null); const g = db.transaction("kv").objectStore("kv").get("save"); g.onsuccess = () => res(g.result ?? null); g.onerror = () => res(null); }; rq.onerror = () => res(null); }));
const progress = (s) => s && JSON.stringify({ unlocked: s.unlocked, stars: s.stars, gold: s.gold, xp: s.xp, heroLevels: s.heroLevels, chapter: s.chapter, chests: s.chests });
const status = (p) => p.evaluate(() => window.__saveStatus);

log("== Music: chapter map themes");
{
  const ctx = await ctxNew(JSON.stringify(oldSave));
  const p = await pageNew(ctx);
  await p.goto(BASE + "?map", { waitUntil: "load" });
  check("map scene", await waitScene(p, "Map"));
  await p.mouse.click(196, 500); await sleep(800);
  let m = await music(p, "ch2_map.m4a");
  check("Chapter 2 map plays ch2_map.m4a, ctx running", m.playing === "ch2_map.m4a" && m.ctx === "running", JSON.stringify({ playing: m.playing, ctx: m.ctx, wanted: m.wanted }));
  const ch = await p.evaluate(() => window.__hexbound.scene.getScene("Map").chapter);
  check("map showing chapter 2", ch === 2, "chapter " + ch);
  await p.screenshot({ path: OUT + "/01-map-ch2.png" });
  // wait past nothing; switch to chapter 1 with the arrow
  check("tap Ch 1 arrow", await tapText(p, "Map", "◂ CH 1"));
  await waitScene(p, "Map"); await sleep(500);
  m = await music(p, "map.m4a");
  check("switch to Chapter 1 -> map.m4a", m.playing === "map.m4a" && m.ctx === "running", JSON.stringify({ playing: m.playing, ctx: m.ctx }));
  await p.screenshot({ path: OUT + "/02-map-ch1.png" });
  check("tap Ch 2 arrow", await tapText(p, "Map", "CH 2 ▸"));
  await waitScene(p, "Map"); await sleep(500);
  m = await music(p, "ch2_map.m4a");
  check("switch back to Chapter 2 -> ch2_map.m4a", m.playing === "ch2_map.m4a" && m.ctx === "running", JSON.stringify({ playing: m.playing, ctx: m.ctx }));
  log("  music requests:", [...new Set(p.musicReqs)].join(", "));
  // loop points of the decoded ch2 map buffer
  const lp = await p.evaluate(async () => { const ab = await (await fetch("audio/music/ch2_map.m4a")).arrayBuffer(); const buf = await window.__sfx.ctx.decodeAudioData(ab); const d = buf.getChannelData(0); return { dur: buf.duration, sr: buf.sampleRate, first: d[0], last: d[d.length - 1] }; });
  log("  decoded ch2_map:", JSON.stringify(lp));
  await ctx.close();
}
{
  const ctx = await ctxNew(JSON.stringify({ ...oldSave, unlocked: 10, chapter: 1 }));
  const p = await pageNew(ctx);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  await p.mouse.click(196, 500);
  const m = await music(p, "map.m4a");
  check("Chapter 1 player map plays map.m4a", m.playing === "map.m4a" && m.ctx === "running", JSON.stringify({ playing: m.playing, ctx: m.ctx }));
  await ctx.close();
}

log("== Save: old-format save loads unchanged, gets mirrored");
const ctxA = await ctxNew(JSON.stringify(oldSave));
let code = "";
{
  const p = await pageNew(ctxA);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  const s = await ls(p), st = await status(p);
  check("old save progress unchanged", progress(s) === progress(oldSave), progress(s));
  check("startup source localStorage", st.source === "localStorage", JSON.stringify(st));
  await sleep(500);
  const m = await idb(p);
  check("IndexedDB mirror created from old save", m && progress(m.save) === progress(oldSave), m ? progress(m.save) : "no mirror");
  check("economy mirrored", m && m.economy && JSON.parse(m.economy).boosters.hammer === 2, m?.economy);
  // make progress: win-like update via recordWin is internal; change via map? Use a settings change + direct persist through gameplay: unlock next by writing through the game is hard; simulate by playing? Instead toggle shake in settings (calls persist).
  await p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); });
  await p.close();
}
{
  // progress survives reload
  const p = await pageNew(ctxA);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  // advance progress through the game's own save: mark level 25 won by calling recordWin is not exposed; use level debug? Use restore path later.
  const s = await ls(p);
  check("reload keeps progress", progress(s) === progress(oldSave), progress(s));
  // simulate progress: write via the app by changing chapter? Use evaluate to import module not possible. Play isn't needed: trigger persist through settings shake toggle after modifying save in memory.
  await p.evaluate(() => { /* modify in-memory save the way gameplay would, then persist via settings */ });
  await p.close();
}
{
  // localStorage cleared -> restore from IndexedDB
  const p = await pageNew(ctxA);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  // bump progress in IndexedDB only? First ensure mirror is current. Then clear localStorage.
  await p.close();
  const p2 = await pageNew(ctxA);
  await p2.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p2, "Map");
  await p2.evaluate(() => { localStorage.removeItem("hexbound.save.v1"); localStorage.removeItem("hexbound.economy.v1"); });
  await p2.close();
  const p3 = await pageNew(ctxA);
  await p3.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p3, "Map");
  const s = await ls(p3), st = await status(p3);
  check("localStorage cleared: progress restored from IndexedDB", progress(s) === progress(oldSave), progress(s) + " " + JSON.stringify(st));
  check("localStorage cleared: source indexedDB", st.source === "indexedDB");
  const econ = await p3.evaluate(() => localStorage.getItem("hexbound.economy.v1"));
  check("localStorage cleared: boosters restored", econ && JSON.parse(econ).boosters.hammer === 2, econ);
  const ch = await p3.evaluate(() => window.__hexbound.scene.getScene("Map").chapter);
  check("restored game shows Chapter 2", ch === 2);
  await p3.screenshot({ path: OUT + "/03-restored-from-idb.png" });

  // reverse: IndexedDB cleared -> localStorage kept and mirror repaired
  await p3.evaluate(() => new Promise((res) => { const rq = indexedDB.deleteDatabase("hexbound"); rq.onsuccess = rq.onerror = rq.onblocked = () => res(); }));
  await p3.close();
  const p4 = await pageNew(ctxA);
  await p4.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p4, "Map"); await sleep(500);
  const s4 = await ls(p4), m4 = await idb(p4);
  check("IndexedDB cleared: progress kept from localStorage", progress(s4) === progress(oldSave), progress(s4));
  check("IndexedDB cleared: mirror repaired", m4 && progress(m4.save) === progress(oldSave), m4 ? progress(m4.save) : "no mirror");

  // newer localStorage beats older IndexedDB, and newer IndexedDB beats older localStorage
  await p4.evaluate(() => new Promise((res) => { const rq = indexedDB.open("hexbound", 1); rq.onsuccess = () => { const db = rq.result; const tx = db.transaction("kv", "readwrite"); const st = tx.objectStore("kv"); const g = st.get("save"); g.onsuccess = () => { const m = g.result; m.savedAt = Date.now() + 60000; m.save.savedAt = m.savedAt; m.save.unlocked = 30; m.save.gold = 999; st.put(m, "save"); }; tx.oncomplete = () => res(); }; }));
  await p4.close();
  const p5 = await pageNew(ctxA);
  await p5.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p5, "Map");
  const s5 = await ls(p5);
  check("newer IndexedDB copy wins over older localStorage", s5.unlocked === 30 && s5.gold === 999, "unlocked " + s5.unlocked + " gold " + s5.gold);
  await p5.evaluate(() => { const s = JSON.parse(localStorage.getItem("hexbound.save.v1")); s.savedAt = Date.now() + 120000; s.unlocked = 31; s.gold = 1234; localStorage.setItem("hexbound.save.v1", JSON.stringify(s)); });
  await p5.close();
  const p6 = await pageNew(ctxA);
  await p6.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p6, "Map"); await sleep(500);
  const s6 = await ls(p6), m6 = await idb(p6);
  check("newer localStorage wins over older IndexedDB", s6.unlocked === 31 && s6.gold === 1234, "unlocked " + s6.unlocked);
  check("older IndexedDB repaired from newer localStorage", m6 && m6.save.unlocked === 31, m6 ? "idb unlocked " + m6.save.unlocked : "none");

  // backup code via Settings UI
  await p6.mouse.click(196, 500); await sleep(300);
  const gear = await p6.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); let pos = null; const walk = (o) => { for (const c of (o.list || [])) { if (!pos && c.type === "Container" && c.input && c.list.some((x) => x.type === "Graphics") && c.list.length <= 2) { const w = c.getWorldTransformMatrix(); pos = { x: w.tx, y: w.ty }; } if (c.list) walk(c); } }; walk(s.header ?? s.children); const cam = s.cameras.main; return pos && { x: (pos.x - cam.worldView.x) * cam.zoom / devicePixelRatio, y: (pos.y - cam.worldView.y) * cam.zoom / devicePixelRatio }; });
  log("  gear guess", JSON.stringify(gear));
  await p6.close();
}
await b.close();
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no console/page errors");
console.log(fails.length ? "FAILED " + fails.length + ":\n" + fails.join("\n") : "ALL CHECKS PASSED");
