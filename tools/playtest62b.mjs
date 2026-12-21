// v0.6.2: backup / restore UI through Settings, plus progress made in play mirrored to IndexedDB.
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v62";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await webkit.launch();
const fails = [], errors = [], log = (...a) => console.log(...a);
const check = (name, ok, detail = "") => { log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "  " + detail : "")); if (!ok) fails.push(name + " " + detail); };
const stars = {}; for (let i = 1; i <= 44; i++) stars[i] = (i % 3) + 1;
const oldSave = { v: 1, lpc: 40, stars, best: { 1: 1200, 44: 3400 }, unlocked: 45, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 640, xp: 910, heroLevels: [3, 2, 4, 1], chests: ["c1a"], daily: { date: "", done: false }, chapter: 2, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 };
async function ctxNew(seed) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"] });
  if (seed) await ctx.addInitScript((s) => { if (!sessionStorage.getItem("seeded") && !localStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); localStorage.setItem("hexbound.economy.v1", JSON.stringify({ currency: {}, boosters: { hammer: 2, swap: 1 }, passXp: 30 })); localStorage.setItem("seeded", "1"); } }, seed);
  return ctx;
}
async function pageNew(ctx) {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  p.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
  return p;
}
const active = (p) => p.evaluate(() => window.__hexbound.scene.getScenes(true).map((s) => s.scene.key));
const waitScene = async (p, key, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const a = await active(p); if (a.length === 1 && a[0] === key) return true; await sleep(200); } return false; };
const tapText = (p, scene, label) => p.evaluate(([scene, label]) => { const s = window.__hexbound.scene.getScene(scene); if (!s || !s.sys.isActive()) return false; let hit = false; const walk = (o) => { const l = o.list || (o.getAll && o.getAll()) || []; for (const c of l) { if (!hit && c.input && c.list && c.list.some((t) => typeof t.text === "string" && t.text.startsWith(label))) { c.emit("pointerup"); hit = true; } if (c.list) walk(c); } }; walk(s.children); return hit; }, [scene, label]);
const ls = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1") || "null"));
const idb = (p) => p.evaluate(() => new Promise((res) => { const rq = indexedDB.open("hexbound", 1); rq.onsuccess = () => { const db = rq.result; if (!db.objectStoreNames.contains("kv")) return res(null); const g = db.transaction("kv").objectStore("kv").get("save"); g.onsuccess = () => res(g.result ?? null); g.onerror = () => res(null); }; rq.onerror = () => res(null); }));
const progress = (s) => s && JSON.stringify({ unlocked: s.unlocked, stars: s.stars, gold: s.gold, xp: s.xp, heroLevels: s.heroLevels, chapter: s.chapter, chests: s.chests });
async function openSettingsFromMap(p) {
  await p.mouse.click(362, 36); await sleep(700);
  return p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); let found = []; const walk = (o) => { for (const c of (o.list || [])) { if (c.list && c.list.some((t) => typeof t.text === "string" && /PROGRESS|CREDITS|DONE/.test(t.text))) found.push(c.list.find((t) => typeof t.text === "string").text); if (c.list) walk(c); } }; walk(s.children); return found; });
}

log("== Backup via Settings");
const ctxA = await ctxNew(JSON.stringify(oldSave));
let code = "";
{
  const p = await pageNew(ctxA);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  const labels = await openSettingsFromMap(p);
  check("Settings opens with backup buttons", labels.includes("BACK UP PROGRESS") && labels.includes("RESTORE PROGRESS"), labels.join(","));
  await p.screenshot({ path: OUT + "/04-settings.png" });
  check("tap BACK UP PROGRESS", await tapText(p, "Map", "BACK UP PROGRESS")); await sleep(500);
  code = await p.evaluate(() => document.querySelector("#hb-backup textarea")?.value ?? "");
  check("backup code shown", code.startsWith("HEXBOUND1:") && code.length > 100, code.slice(0, 30) + "... len " + code.length);
  let decoded = null; try { decoded = JSON.parse(Buffer.from(code.slice(10), "base64").toString("utf8")); } catch {}
  check("code is base64 JSON of the save", decoded && progress(decoded.save) === progress(oldSave), decoded ? progress(decoded.save) : "decode failed");
  await p.screenshot({ path: OUT + "/05-backup.png" });
  await p.click("#hb-backup button:has-text('COPY CODE')"); await sleep(400);
  const st = await p.evaluate(() => [...document.querySelectorAll("#hb-backup div")].filter((d) => d.children.length === 0).map((d) => d.textContent).filter((t) => /Copied|copy/i.test(t)).pop());
  let clip = null; try { clip = await p.evaluate(() => navigator.clipboard.readText()); } catch (e) { clip = "unreadable: " + e.message; }
  log("  copy status:", st, "| clipboard:", clip === code ? "matches code" : String(clip).slice(0, 60));
  check("copy button reports copied or offers manual copy", /Copied|Select All/.test(st || ""), st);
  await p.click("#hb-backup button:has-text('DONE')"); await sleep(300);
  check("backup overlay closes", !(await p.evaluate(() => !!document.querySelector("#hb-backup"))));

  // progress made in play is mirrored: change gold in memory and persist through a settings toggle (shake FULL -> persist)
  await tapText(p, "Map", "FULL"); await sleep(600);
  const s = await ls(p), m = await idb(p);
  check("settings change writes savedAt to localStorage", typeof s.savedAt === "number" && s.shake === "full", "savedAt " + s.savedAt);
  check("settings change mirrored to IndexedDB", m && m.save.shake === "full" && m.savedAt === s.savedAt, m ? "idb savedAt " + m.savedAt : "none");
  await p.close();
}

log("== Restore into a fresh context");
{
  const ctxB = await ctxNew(null);
  const p = await pageNew(ctxB);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  const before = await ls(p);
  check("fresh context starts new", !before || before.unlocked === 1, before ? "unlocked " + before.unlocked : "no save yet");
  // fresh player is in chapter 1; settings gear
  await openSettingsFromMap(p);
  check("tap RESTORE PROGRESS", await tapText(p, "Map", "RESTORE PROGRESS")); await sleep(500);
  await p.fill("#hb-backup textarea", "not a real code!!");
  await p.click("#hb-backup button:has-text('RESTORE')"); await sleep(300);
  const err = await p.evaluate(() => document.querySelector("#hb-backup")?.textContent);
  check("invalid code rejected", /doesn't look like/.test(err || ""), (err || "").slice(0, 120));
  const untouched = await ls(p);
  check("invalid code leaves progress alone", !untouched || untouched.unlocked === 1);
  await p.screenshot({ path: OUT + "/06-restore-invalid.png" });
  // paste with surrounding whitespace/newlines, as copying from Notes might add
  await p.fill("#hb-backup textarea", "\n  " + code.slice(0, 80) + "\n" + code.slice(80) + "  \n");
  await p.click("#hb-backup button:has-text('RESTORE')"); await sleep(300);
  const conf = await p.evaluate(() => document.querySelector("#hb-backup")?.textContent);
  check("asks for confirmation before overwriting", /Replace progress\?/.test(conf || "") && /Level 45 unlocked/.test(conf || ""), (conf || "").slice(0, 140));
  await p.screenshot({ path: OUT + "/07-restore-confirm.png" });
  await p.click("#hb-backup button:has-text('CANCEL')"); await sleep(300);
  const afterCancel = await ls(p);
  check("cancel keeps current progress", !afterCancel || afterCancel.unlocked === 1);
  await tapText(p, "Map", "RESTORE PROGRESS"); await sleep(400);
  await p.fill("#hb-backup textarea", code);
  await p.click("#hb-backup button:has-text('RESTORE')"); await sleep(300);
  await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => null), p.click("#hb-backup button:has-text('REPLACE')")]);
  await sleep(2500);
  await waitScene(p, "Map").catch(() => {});
  const s = await ls(p), m = await idb(p);
  check("restored save in localStorage", progress(s) === progress({ ...oldSave }), progress(s));
  check("restored save in IndexedDB", m && progress(m.save) === progress(oldSave), m ? progress(m.save) : "none");
  const econ = await p.evaluate(() => localStorage.getItem("hexbound.economy.v1"));
  check("boosters restored from code", econ && JSON.parse(econ).boosters.hammer === 2, econ);
  await p.goto(BASE + "?map", { waitUntil: "load" }); await waitScene(p, "Map");
  const ch = await p.evaluate(() => window.__hexbound.scene.getScene("Map").chapter);
  const mus = await p.evaluate(() => window.__sfx.musicState());
  check("after restore the map shows Chapter 2", ch === 2, "chapter " + ch);
  await p.screenshot({ path: OUT + "/08-restored-fresh-context.png" });
  await p.reload(); await waitScene(p, "Map");
  check("restored progress survives reload", progress(await ls(p)) === progress(oldSave));
  await ctxB.close();
}

log("== Title screen version");
{
  const ctx = await ctxNew(JSON.stringify(oldSave));
  const p = await pageNew(ctx);
  await p.goto(BASE, { waitUntil: "load" }); await waitScene(p, "Title"); await sleep(800);
  const v = await p.evaluate(() => { let t = []; const walk = (o) => { for (const c of (o.list || [])) { if (c.type === "Text" && /^v\d/.test(c.text)) t.push(c.text); if (c.list) walk(c); } }; walk(window.__hexbound.scene.getScene("Title").children); return t; });
  check("title shows v0.9", v.some((t) => t.startsWith("v0.9")), v.join(","));
  await p.screenshot({ path: OUT + "/09-title.png" });
  await ctx.close();
}
await ctxA.close();
await b.close();
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no console/page errors");
console.log(fails.length ? "FAILED " + fails.length + ":\n" + fails.join("\n") : "ALL CHECKS PASSED");
