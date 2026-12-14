// Headless smoke test: loads the built game in Chrome at iPhone size, plays moves, takes screenshots.
import { chromium } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { await page.screenshot({ path: OUT + "/" + name + ".png" }); console.log("shot", name); };
const scene = (k) => page.evaluate((k) => { const s = window.__hexbound.scene.getScene(k); return !!s && s.sys.isActive(); }, k);
// dismiss banners / tutorials by tapping the GOT IT button area or waiting
async function waitIdle(ms = 20000) { const t = Date.now(); while (Date.now() - t < ms) { const b = await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); return s.busy; }); if (!b) return true; await sleep(200); } return false; }
async function dismissTutorial() {
  await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); const all = s.lUi.list; for (const c of all) if (c.list) for (const o of c.list) if (o.input && o.list && o.list.some(t => t.text === "GOT IT")) o.emit("pointerup"); });
}
async function play(n) {
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 30; k++) { await dismissTutorial(); if (await waitIdle(1000)) break; }
    const done = await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); return s.ended; });
    if (done) return;
    // real touch drag on the first legal move
    const m = await page.evaluate(() => {
      const s = window.__hexbound.scene.getScene("Level"); const mv = s.g.board.findMove(); if (!mv) return null;
      const cam = s.cameras.main; const z = cam.zoom; const dpr = window.devicePixelRatio;
      const toScreen = (p) => { const w = s.pos(p.c, p.r); return { x: (w.x - cam.worldView.x) * z / dpr, y: (w.y - cam.worldView.y) * z / dpr }; };
      return [toScreen(mv[0]), toScreen(mv[1])];
    });
    if (!m) return;
    await page.mouse.move(m[0].x, m[0].y); await page.mouse.down();
    await page.mouse.move((m[0].x + m[1].x) / 2, (m[0].y + m[1].y) / 2, { steps: 3 });
    await page.mouse.move(m[1].x, m[1].y, { steps: 3 }); await page.mouse.up();
    await sleep(300);
  }
}
await page.goto(BASE, { waitUntil: "networkidle" });
await sleep(2500);
await shot("01-title");
// title -> map via real tap on PLAY
await page.mouse.click(195, 844 - 844 * 0.2 - 0); await sleep(1800);
console.log("map active", await scene("Map"));
await shot("02-map");
// level 1 through UI params
await page.goto(BASE + "?level=1", { waitUntil: "networkidle" }); await sleep(2500);
await dismissTutorial(); await sleep(600);
await play(4);
await waitIdle(); await sleep(300);
const st = await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); return { moves: s.g.movesLeft, score: s.g.score, made: s.g.movesMade }; });
console.log("level1 state", JSON.stringify(st));
await shot("03-level1");
// boss level, charge a hero and cast
await page.goto(BASE + "?level=21", { waitUntil: "networkidle" }); await sleep(2500);
await dismissTutorial(); await sleep(400);
await play(3);
await waitIdle();
await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); s.g.charge = [24, 24, 13]; s.refreshHeroes(); });
await sleep(900);
await shot("04-boss");
await page.evaluate(() => { window.__hexbound.scene.getScene("Level").castHero(1); });
await sleep(1500);
await shot("05-boss-spell");
await waitIdle();
const bs = await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); return { hp: s.g.bossHp, moves: s.g.movesLeft, timer: s.g.bossTimer }; });
console.log("boss state", JSON.stringify(bs));
// play out level 1 automatically to the win screen using the bot-free path
await page.goto(BASE + "?level=1", { waitUntil: "networkidle" }); await sleep(2200);
await play(25);
await sleep(6000);
const end = await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); return { ended: s.ended, score: s.g.score, done: s.g.goalsDone(), save: localStorage.getItem("hexbound.save.v1") }; });
console.log("end", JSON.stringify(end));
await shot("06-result");
console.log("ERRORS", errors.length, JSON.stringify(errors.slice(0, 10)));
await browser.close();
