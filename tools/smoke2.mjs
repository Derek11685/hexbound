// v2 smoke test: real Chrome at iPhone 14 size; plays moves, triggers spells, hazards, boss intro, results. Screenshots to OUT.
import { chromium } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/v2";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function newPage(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (seed) await ctx.addInitScript((s) => { if (!localStorage.getItem("hexbound.seeded")) { localStorage.setItem("hexbound.save.v1", s); localStorage.setItem("hexbound.seeded", "1"); } }, JSON.stringify(seed));
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(0, 3).join(" | ")));
  return page;
}
const shot = async (page, name) => { await page.screenshot({ path: OUT + "/" + name + ".png" }); console.log("shot", name); };
const L = (page, fn, arg) => page.evaluate(([f, a]) => { const s = window.__level; return new Function("s", "a", f)(s, a); }, [fn, arg]);
async function waitIdle(page, ms = 30000) { const t = Date.now(); while (Date.now() - t < ms) { const b = await page.evaluate(() => window.__level && !window.__level.busy); if (b) return true; await sleep(250); } return false; }
async function dismiss(page) {
  await page.evaluate(() => { const s = window.__level; if (!s) return; const walk = (o) => { if (o.list) for (const c of o.list) { if (c.input && c.list && c.list.some((t) => t.text === "GOT IT")) c.emit("pointerup"); walk(c); } }; walk(s.lTop); });
}
async function swapOnce(page) {
  const m = await page.evaluate(() => {
    const s = window.__level; const mv = s.g.board.findMove(); if (!mv) return null;
    const cam = s.cameras.main; const z = cam.zoom; const dpr = window.devicePixelRatio;
    const toScreen = (p) => { const w = s.pos(p.c, p.r); return { x: (w.x - cam.worldView.x) * z / dpr, y: (w.y - cam.worldView.y) * z / dpr }; };
    return [toScreen(mv[0]), toScreen(mv[1])];
  });
  if (!m) return false;
  await page.mouse.move(m[0].x, m[0].y); await page.mouse.down();
  await page.mouse.move((m[0].x + m[1].x) / 2, (m[0].y + m[1].y) / 2, { steps: 3 });
  await page.mouse.move(m[1].x, m[1].y, { steps: 3 }); await page.mouse.up();
  return true;
}
async function play(page, n) {
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 40; k++) { await dismiss(page); if (await waitIdle(page, 1000)) break; }
    if (await page.evaluate(() => window.__level.ended)) return;
    if (!(await swapOnce(page))) return;
    await sleep(300);
  }
}
async function openLevel(page, id, extra = "") { await page.goto(BASE + "?level=" + id + extra, { waitUntil: "networkidle" }); await sleep(1500); }
const want = (k) => !ONLY || ONLY.includes(k);
const seed = { v: 1, stars: Object.fromEntries(Array.from({ length: 27 }, (_, i) => [i + 1, i % 4 === 0 ? 2 : 3])), best: {}, unlocked: 28, sfx: true, music: true, seenTutorials: ["swap", "line", "heroes", "ice", "bomb", "prism", "stone", "chain"], gold: 640, xp: 900, heroLevels: [3, 2, 2], chests: ["c1a"], daily: { date: "", done: false }, chapter: 1, starter: false };

if (want("title")) {
  const p = await newPage(null);
  await p.goto(BASE, { waitUntil: "networkidle" }); await sleep(3500);
  await shot(p, "01-title");
  await p.mouse.click(195, 844 * 0.77); await sleep(2500);
  await shot(p, "02-map-fresh");
  await p.mouse.click(195, 844 * 0.5); await sleep(300);
  // tap level 1 node via scene data
  const xy = await p.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); const n = s.nodes[0]; const cam = s.cameras.main; return { x: (n.x - cam.worldView.x) * cam.zoom / devicePixelRatio, y: (n.y - cam.worldView.y) * cam.zoom / devicePixelRatio }; });
  await p.mouse.click(xy.x, xy.y); await sleep(1200);
  await shot(p, "03-level-popup");
  await p.context().close();
}
if (want("l1")) {
  const p = await newPage(null);
  await openLevel(p, 1); await sleep(2500);
  await shot(p, "04-level1-tutorial");
  await dismiss(p); await waitIdle(p);
  await shot(p, "05-level1-board");
  await swapOnce(p); await sleep(450);
  await shot(p, "06-level1-match-fx");
  await play(p, 6); await waitIdle(p);
  console.log("l1", JSON.stringify(await L(p, "return { moves: s.g.movesLeft, score: s.g.score, ehp: s.g.enemyHp, kills: s.g.kills }")));
  await shot(p, "07-level1-after");
  await p.context().close();
}
if (want("spells")) {
  const p = await newPage(seed);
  await openLevel(p, 12); await sleep(2000);
  for (let k = 0; k < 30; k++) { await dismiss(p); if (await waitIdle(p, 1000)) break; }
  await L(p, "s.g.charge = [24, 24, 24]; s.refreshHeroes();"); await sleep(1200);
  await shot(p, "08-heroes-charged");
  for (const h of [0, 1, 2]) {
    await waitIdle(p);
    await L(p, "s.castHero(a)", h);
    await sleep(h === 2 ? 1700 : 1500);
    await shot(p, "09-spell-" + h);
    await waitIdle(p);
  }
  // line + bomb + prism specials
  await L(p, "const b = s.g.board; const cells = b.randomPlainGems(3); cells[0].gem.special = 1; cells[1].gem.special = 2; cells[2].gem.special = 3; for (const c of cells) { const v = s.views.get(c.gem.id); v && s.styleGem(v); }");
  await sleep(600); await shot(p, "10-specials");
  await L(p, "const cells = s.g.board.all().filter((c) => c.gem && c.gem.special === 2); if (cells[0]) { s.busy = true; s.resolve(s.g.board.trigger([{ c: cells[0].c, r: cells[0].r }]), [], false).then(() => { s.busy = false; }); }");
  await sleep(500); await shot(p, "11-bomb-blast");
  await waitIdle(p);
  await p.context().close();
}
if (want("boss")) {
  const p = await newPage(seed);
  await openLevel(p, 21); await sleep(2600);
  await shot(p, "12-boss-intro");
  for (let k = 0; k < 40; k++) { await dismiss(p); if (await waitIdle(p, 1000)) break; }
  await shot(p, "13-boss-board");
  await play(p, 3); await waitIdle(p);
  console.log("boss", JSON.stringify(await L(p, "return { hp: s.g.bossHp, moves: s.g.movesLeft, timer: s.g.bossTimer }")));
  await L(p, "s.g.bossTimer = 1;");
  await play(p, 1); await sleep(2500); await shot(p, "14-boss-attack");
  await waitIdle(p);
  await L(p, "s.g.bossHp = 0; s.win();"); await sleep(9000);
  await shot(p, "15-boss-victory");
  await p.context().close();
}
if (want("ch2")) {
  const p = await newPage({ ...seed, unlocked: 42, seenTutorials: [] });
  for (const id of [22, 25, 28]) {
    await openLevel(p, id); await sleep(2600);
    await shot(p, "16-ch2-" + id + "-tutorial");
    for (let k = 0; k < 30; k++) { await dismiss(p); if (await waitIdle(p, 1000)) break; }
    await play(p, 3); await waitIdle(p);
    await shot(p, "17-ch2-" + id + "-play");
  }
  await openLevel(p, 42); await sleep(3200);
  await shot(p, "18-wyrm-intro");
  for (let k = 0; k < 40; k++) { await dismiss(p); if (await waitIdle(p, 1000)) break; }
  await shot(p, "19-wyrm-board");
  await p.context().close();
}
if (want("meta")) {
  const p = await newPage({ ...seed, unlocked: 30 });
  await p.goto(BASE + "?map&chapter=1", { waitUntil: "networkidle" }); await sleep(2500);
  await shot(p, "20-map-ch1");
  await p.goto(BASE + "?map&chapter=2", { waitUntil: "networkidle" }); await sleep(2500);
  await shot(p, "21-map-ch2");
  await p.goto(BASE + "?heroes", { waitUntil: "networkidle" }); await sleep(2000);
  await shot(p, "22-heroes");
  await openLevel(p, 5); await sleep(1500);
  for (let k = 0; k < 30; k++) { await dismiss(p); if (await waitIdle(p, 1000)) break; }
  await play(p, 2); await waitIdle(p);
  await L(p, "s.g.score = s.def.stars[2] + 10; for (const g of s.def.goals) {} s.win();"); await sleep(4200);
  await shot(p, "23-result-stars");
  await sleep(3000); await shot(p, "24-result-final");
  await p.goto(BASE + "?daily", { waitUntil: "networkidle" }); await sleep(3000);
  await shot(p, "25-daily");
  await p.context().close();
}
console.log("ERRORS", errors.length, JSON.stringify(errors.slice(0, 12)));
await browser.close();
