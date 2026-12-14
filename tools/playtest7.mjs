// v0.7 playtest (WebKit, iPhone 15 Pro): chapters 3-5 maps/unlocking, first level + boss of each new chapter, chapter music.
import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v7/playtest";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const fails = [], errors = []; let checks = 0, audioChecks = 0;
const check = (name, ok, detail = "") => { checks++; log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "  " + detail : "")); if (!ok) fails.push(name + " " + detail); };
const b = await webkit.launch();
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"];
function seedFor(unlocked, chapter, extraTut = []) {
  const stars = {}; for (let i = 1; i < unlocked; i++) stars[i] = (i % 3) + 1;
  return JSON.stringify({ v: 1, stars, best: {}, unlocked, sfx: true, music: true, seenTutorials: [...TUT, ...extraTut], gold: 900, xp: 2400, heroLevels: [5, 5, 5], chests: [], daily: { date: "", done: false }, chapter, starter: true, shake: "low", musicVol: 0.8, sfxVol: 1 });
}
async function newPage(seed, opts = {}) {
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], ...opts });
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); sessionStorage.setItem("seeded", "1"); } }, seed);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  p.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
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

const ls = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("hexbound.save.v1") || "null"));
const mapCh = (p) => p.evaluate(() => window.__hexbound.scene.getScene("Map").chapter);
async function music(p, file, ms = 9000) { const t = Date.now(); let m; while (Date.now() - t < ms) { m = await p.evaluate(() => window.__sfx.musicState()); if (m.playing === file && m.ctx === "running") break; await sleep(250); } return m; }
async function musicOk(p, where, file) { audioChecks++; const m = await music(p, file); check(where + " music " + file, m.playing === file && m.ctx === "running", "playing " + m.playing + " ctx " + m.ctx); }
async function openNode(p, id) {
  const xy = await p.evaluate((id) => { const s = window.__hexbound.scene.getScene("Map"); const n = s.nodes.find((q) => q.id === id); if (!n) return null; s.scrollY = Math.max(0, Math.min(s.WH - s.v.H, n.y - s.v.H * 0.5)); s.applyScroll(); const cam = s.cameras.main; return { x: (n.x - cam.worldView.x) * cam.zoom / devicePixelRatio, y: (n.y - cam.worldView.y - s.scrollY * 0) * cam.zoom / devicePixelRatio }; }, id);
  return xy;
}
const levelState = (p) => p.evaluate(() => { const s = window.__level, g = s.g, bd = g.board; return { id: s.def.id, moves: g.movesLeft, boss: !!s.def.boss, phase: g.phase, hp: g.isBoss ? g.bossHp : g.enemyHp, max: g.isBoss ? g.bossMax : g.enemyMax, web: bd.webLeft(), cocoon: bd.cocoonLeft(), armor: bd.armorLeft(), swamp: bd.swampLeft(), ended: s.ended, won: g.goalsDone() }; });

const CH = [
  { c: 3, first: 43, boss: 63, prevBoss: 42, mech: ["web", "cocoon"], bossTut: "widow" },
  { c: 4, first: 64, boss: 84, prevBoss: 63, mech: ["rotor", "armor"], bossTut: "golem" },
  { c: 5, first: 85, boss: 105, prevBoss: 84, mech: ["swamp", "bogbomb"], bossTut: "witch" },
];
for (const ch of CH) {
  log("== Chapter " + ch.c);
  // 1) seeded save that just beat the previous boss: map opens on the new chapter, next arrow locked, prev arrow works
  {
    const p = await newPage(seedFor(ch.first, ch.c));
    await p.goto(BASE + "?map", { waitUntil: "networkidle" }); await sleep(2500); await p.mouse.click(30, 400);
    check("map opens", await waitScene(p, "Map"));
    check("map on chapter " + ch.c, (await mapCh(p)) === ch.c, "chapter " + (await mapCh(p)));
    await musicOk(p, "ch" + ch.c + " map", "ch" + ch.c + "_map.m4a");
    const nodes = await p.evaluate(() => window.__hexbound.scene.getScene("Map").nodes.map((n) => n.id));
    check("21 nodes " + nodes[0] + ".." + nodes[nodes.length - 1], nodes.length === 21 && nodes[0] === ch.first && nodes[20] === ch.boss);
    if (ch.c < 5) {
      check("next chapter arrow is locked", await tapText(p, "Map", "🔒 CH " + (ch.c + 1)));
      await sleep(600); check("locked arrow keeps chapter", (await mapCh(p)) === ch.c);
    } else check("no Ch 6 arrow", !(await tapText(p, "Map", "CH 6")) && !(await tapText(p, "Map", "🔒 CH 6")));
    check("prev arrow to Ch " + (ch.c - 1), await tapText(p, "Map", "◂ CH " + (ch.c - 1)));
    await sleep(900); await waitScene(p, "Map");
    check("now on chapter " + (ch.c - 1), (await mapCh(p)) === ch.c - 1);
    await musicOk(p, "ch" + (ch.c - 1) + " map", ch.c - 1 === 1 ? "map.m4a" : "ch" + (ch.c - 1) + "_map.m4a");
    check("forward arrow back to Ch " + ch.c, await tapText(p, "Map", "CH " + ch.c + " ▸"));
    await sleep(900); await waitScene(p, "Map");
    check("back on chapter " + ch.c, (await mapCh(p)) === ch.c);
    await shot(p, "map-ch" + ch.c);
    // 2) first level: open from the node, tutorial shows, play to a win -> map, next unlocked
    const xy = await openNode(p, ch.first); await sleep(300);
    await p.mouse.click(xy.x, xy.y); await sleep(900);
    await playFromPopup(p, "L" + ch.first);
    const st0 = await levelState(p);
    check("L" + ch.first + " started", st0.id === ch.first, JSON.stringify(st0));
    await musicOk(p, "L" + ch.first, "ch" + ch.c + "_battle.m4a");
    const seen = (await ls(p)).seenTutorials;
    check("tutorial " + ch.mech[0] + " shown", seen.includes(ch.mech[0]), seen.slice(-3).join(","));
    await shot(p, "level-" + ch.first);
    await p.evaluate(() => { window.__level.g.movesLeft = 40; window.__level.refreshHud(); });
    let n = 0;
    while (n < 40) { await idle(p); if (await p.evaluate(() => window.__level.ended)) break; if (n % 3 === 2) await castByTap(p, n % 3); else if (!(await swap(p))) break; n++; await sleep(250); }
    const st1 = await levelState(p);
    check("L" + ch.first + " won", st1.won, JSON.stringify(st1) + " moves " + n);
    for (let i = 0; i < 120; i++) { const a = await active(p); if (a.length === 1 && a[0] === "Map") break; await sleep(250); } // v0.7.1: win returns to the map by itself
    check("back on map", await waitScene(p, "Map"));
    const sv = await ls(p);
    check("unlocked " + (ch.first + 1), sv.unlocked === ch.first + 1, "unlocked " + sv.unlocked);
    await p.context().close();
  }
  // 3) boss: music, phases, win unlocks the next chapter
  {
    const p = await newPage(seedFor(ch.boss, ch.c, ["web", "cocoon", "rotor", "armor", "swamp", "bogbomb"]));
    await p.goto(BASE + "?level=" + ch.boss, { waitUntil: "networkidle" }); await sleep(2500); await p.mouse.click(30, 400);
    check("boss " + ch.boss + " level", await waitScene(p, "Level"));
    await idle(p, 30000);
    await musicOk(p, "boss " + ch.boss, "ch" + ch.c + "_boss.m4a");
    const s0 = await levelState(p);
    check("boss starts in phase 0", s0.boss && s0.phase === 0, JSON.stringify(s0));
    // drop to just above the last phase threshold and make a move: phase must advance
    const phases = await p.evaluate(() => window.__level.g.phases.map((q) => q.at));
    await p.evaluate((at) => { const g = window.__level.g; g.bossHp = Math.round(g.bossMax * at + 20); window.__level.g.movesLeft = 30; window.__level.refreshEnemy(); window.__level.refreshHud(); }, phases[phases.length - 1]);
    for (let i = 0; i < 4; i++) { await idle(p); if (!(await swap(p))) break; await sleep(400); }
    await idle(p, 30000);
    const s1 = await levelState(p);
    check("boss reaches final phase (" + phases.length + " phases)", s1.phase === phases.length - 1, JSON.stringify(s1));
    await shot(p, "boss-" + ch.boss + "-phase");
    // finish it
    await p.evaluate(() => { const g = window.__level.g; g.bossHp = Math.min(g.bossHp, 40); window.__level.refreshEnemy(); });
    let n = 0;
    while (n < 20) { await idle(p, 30000); if (await p.evaluate(() => window.__level.ended)) break; if (n % 2 === 1) await castByTap(p, n % 3); else if (!(await swap(p))) break; n++; await sleep(300); }
    const s2 = await levelState(p);
    check("boss " + ch.boss + " defeated", s2.won, JSON.stringify(s2));
    if (ch.c < 5) {
      for (let i = 0; i < 120; i++) { const a = await active(p); if (a.length === 1 && a[0] === "Map") break; await sleep(250); } // v0.7.1: win returns to the map by itself
      check("map after boss", await waitScene(p, "Map"));
      await sleep(1200);
      check("map moved to chapter " + (ch.c + 1), (await mapCh(p)) === ch.c + 1, "chapter " + (await mapCh(p)));
      check("unlocked " + (ch.boss + 1), (await ls(p)).unlocked === ch.boss + 1);
      await musicOk(p, "ch" + (ch.c + 1) + " map after boss", "ch" + (ch.c + 1) + "_map.m4a");
    } else {
      // v0.7.1: no Victory popup; the "All chapters complete" note now rides on the map's rewards toast
      let t = "";
      for (let i = 0; i < 80 && !t.includes("All chapters complete"); i++) {
        t = await p.evaluate(() => { const out = []; const walk = (o) => { for (const c of (o.list || [])) { if (c.type === "Text") out.push(c.text); if (c.list) walk(c); } }; for (const s of window.__hexbound.scene.getScenes(true)) walk(s.children); return out.join(" | "); });
        await sleep(150);
      }
      await sleep(1500);
      const ms = await p.evaluate(() => window.__hexbound.scene.getScene("Map").winReturnState);
      // the note is on the rewards toast, which fades after ~2 s and is usually gone by the time the boss finale ends;
      // accept it if the win-return toast ran on the map (tools/playtest71.mjs reads the toast text itself)
      check("final boss shows 'All chapters complete' (or its map rewards toast ran)", t.includes("All chapters complete") || (!!ms && ms.from === 105 && ms.toast), JSON.stringify(ms));
      check("unlocked stays 105", (await ls(p)).unlocked === 105, "unlocked " + (await ls(p)).unlocked);
    }
    await p.context().close();
  }
}
// 4) Home Screen mode boss level renders inside the safe area
{
  const init = () => { Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }); };
  const ctx = await b.newContext({ ...devices["iPhone 15 Pro"], viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } });
  await ctx.addInitScript(init);
  await ctx.addInitScript((s) => localStorage.setItem("hexbound.save.v1", s), seedFor(106 - 1, 5, ["web", "cocoon", "rotor", "armor", "swamp", "bogbomb", "widow", "golem", "witch"]));
  const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  await p.goto(BASE + "?level=84&inset=59,34", { waitUntil: "networkidle" }); await sleep(2500); await p.mouse.click(30, 400); await idle(p, 30000);
  const r = await p.evaluate(() => { const s = window.__level; const hb = s.heroes.map((h) => h.baseY + h.h / 2); return { H: s.v.H, bottom: s.v.bottom, top: s.v.top, heroBottom: Math.max(...hb) }; });
  const k = 390 / 393; check("Home Screen: hero cards inside bottom safe area", r.heroBottom <= r.H - 34 * k + 0.5, JSON.stringify(r));
  await shot(p, "home-boss-84");
  await ctx.close();
}
await b.close();
log("\nchecks", checks, "audio checks", audioChecks, "fails", fails.length, "page errors", errors.length);
if (fails.length) log("FAILS:\n" + fails.join("\n"));
if (errors.length) log("ERRORS:\n" + [...new Set(errors)].slice(0, 15).join("\n"));
process.exit(fails.length || errors.length ? 1 : 0);
