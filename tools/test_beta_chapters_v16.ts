// Beta chapter navigation and isolated preview-level regression test.
import { chromium, Page } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:4441/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/beta-chapters-v16";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const errors: string[] = [];
const PILL = /^(CHAPTER \d+|CH \d+ · BETA) ▾$/;

function seed(beta: boolean) {
  const stars: Record<number, number> = {};
  for (let i = 1; i <= 59; i++) stars[i] = 2;
  return {
    v: 1, lpc: 40, lives: 4, livesAt: Date.now(), unlimitedLivesUntil: beta ? 0 : Date.now() + 3600000,
    betaUnlimitedLives: beta, stars, best: { 1: 5000 }, unlocked: 60, sfx: false, music: false,
    seenTutorials: [], gold: 1200, xp: 600, heroLevels: [2, 2, 2, 1], party: [0, 1, 2],
    relicsClaimed: ["dragon"], chests: [], daily: { date: "", done: false }, chapter: 2, starter: true,
    shake: "off", musicVol: 0, sfxVol: 0,
  };
}
async function waitMap(page: Page, chapter: number) {
  await page.waitForFunction((chapter) => {
    const s = (window as any).__hexbound?.scene?.getScene("Map");
    return s?.sys.isActive() && s.chapter === chapter && s.header?.active && !s.cameras.main.fadeEffect.isRunning && s.cameras.main.alpha === 1;
  }, chapter, { timeout: 30000 });
  await sleep(1000);
}
async function waitLevel(page: Page, id: number) {
  await page.waitForFunction((id) => {
    const s = (window as any).__hexbound?.scene?.getScene("Level");
    return s?.sys.isActive() && s.def?.id === id && !s.cameras.main.fadeEffect.isRunning;
  }, id, { timeout: 30000 });
  await sleep(500);
}
async function open(beta: boolean, width = 430, height = 932) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  await ctx.addInitScript((s) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("hexbound.save.v1", JSON.stringify(s));
      localStorage.setItem("hexbound.economy.v1", JSON.stringify({ currency: {}, boosters: { hammer: 2, swap: 2, shuffle: 2, extraMoves: 2, startLine: 2, startBomb: 2, heroCharge: 2 }, passXp: 0 }));
      sessionStorage.setItem("seeded", "1");
    }
  }, seed(beta));
  await ctx.addInitScript(() => { (window as any).__name = (fn: any) => fn; });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(BASE + "?map" + (width === 430 ? "&inset=59,34" : ""), { waitUntil: "load" });
  await waitMap(page, 2);
  return { ctx, page };
}
async function dismiss(page: Page) {
  for (let i = 0; i < 80; i++) {
    const done = await page.evaluate(() => {
      const s = (window as any).__hexbound.scene.getScene("Level");
      const walk = (list: any[]) => {
        for (const o of list) {
          if (o.text === "GOT IT" && o.active && o.parentContainer?.active) { o.parentContainer.emit("pointerup"); return; }
          if (o.list) walk(o.list);
        }
      };
      walk(s.children.list);
      return !s.busy;
    });
    if (done) return;
    await sleep(250);
  }
  throw new Error("Level did not become idle");
}
async function findText(page: Page, label: string | RegExp, scope = "all") {
  const spec = typeof label === "string" ? { exact: label, regex: "" } : { exact: null, regex: label.source };
  return page.evaluate(({ spec, scope }) => {
    const g = (window as any).__hexbound;
    const found: any[] = [];
    for (const s of g.scene.getScenes(true)) {
      const walk = (list: any[]) => {
        for (const o of list) {
          if (!o.active || o.visible === false) continue;
          if (typeof o.text === "string" && (spec.exact !== null ? o.text === spec.exact : new RegExp(spec.regex).test(o.text))) {
            let target = o;
            while (target.parentContainer && !target.input) target = target.parentContainer;
            if (!target.input) target = o;
            const m = target.getWorldTransformMatrix();
            const cam = s.cameras.main, r = s.game.canvas.getBoundingClientRect();
            const midX = cam.x + cam.width / 2, midY = cam.y + cam.height / 2;
            const x = midX + (m.tx - cam.scrollX - cam.width / 2) * cam.zoom;
            const y = midY + (m.ty - cam.scrollY - cam.height / 2) * cam.zoom;
            found.push({ x: r.left + x * r.width / s.scale.width, y: r.top + y * r.height / s.scale.height, text: o.text });
          }
          if (o.list) walk(o.list);
        }
      };
      walk(scope === "header" ? (s.header ? [s.header] : []) : scope === "popup" ? (s.popup ? [s.popup] : []) : s.children.list);
    }
    return found.at(-1) ?? null;
  }, { spec, scope });
}
// Map scenes are rendered with a simpler known transform (see test_map_scroll_v15).
async function point(page: Page, id: number) {
  return page.evaluate((id) => {
    const s = (window as any).__hexbound.scene.getScene("Map");
    const n = s.nodes.find((n: any) => n.id === id);
    const r = s.game.canvas.getBoundingClientRect();
    return { x: r.left + n.x * r.width / 390, y: r.top + (n.y - s.scrollY) * r.width / 390 };
  }, id);
}
async function click(page: Page, label: string | RegExp, scope = "all") {
  const p = await locate(page, label, scope);
  assert.ok(p, "Cannot find " + label + " in " + scope);
  await page.touchscreen.tap(p!.x, p!.y);
  await sleep(450);
}
async function locate(page: Page, label: string | RegExp, scope = "all") {
  const s = await page.evaluate(() => !!(window as any).__hexbound.scene.getScene("Map")?.sys.isActive());
  if (!s) return findText(page, label, scope);
  const spec = typeof label === "string" ? { exact: label, regex: "" } : { exact: null, regex: label.source };
  return page.evaluate(({ spec, scope }) => {
    const mscene = (window as any).__hexbound.scene.getScene("Map");
    const found: any[] = [];
    const walk = (list: any[]) => {
      for (const o of list) {
        if (!o.active || o.visible === false) continue;
        if (typeof o.text === "string" && (spec.exact !== null ? o.text === spec.exact : new RegExp(spec.regex).test(o.text))) {
          let target = o;
          while (target.parentContainer && !target.input) target = target.parentContainer;
          if (!target.input) target = o;
          const m = target.getWorldTransformMatrix(), r = mscene.game.canvas.getBoundingClientRect();
          found.push({ x: r.left + m.tx * r.width / 390, y: r.top + (m.ty - mscene.scrollY) * r.width / 390, text: o.text });
        }
        if (o.list) walk(o.list);
      }
    };
    const root = scope === "header" ? mscene.header : scope === "popup" ? mscene.popup : null;
    walk(scope === "all" ? mscene.children.list : root ? [root] : []);
    return found.at(-1) ?? null;
  }, { spec, scope });
}
async function snapshot(page: Page) {
  return page.evaluate(async () => {
    const ls: Record<string, string | null> = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; ls[k] = localStorage.getItem(k); }
    const idb = await new Promise<any>((resolve, reject) => {
      const rq = indexedDB.open("hexbound", 1);
      rq.onerror = () => reject(rq.error);
      rq.onsuccess = () => {
        const db = rq.result;
        const get = db.transaction("kv", "readonly").objectStore("kv").get("save");
        get.onsuccess = () => { db.close(); resolve(get.result); };
        get.onerror = () => reject(get.error);
      };
    });
    return { ls, idb };
  });
}
const saved = async (page: Page) => JSON.parse((await snapshot(page)).ls["hexbound.save.v1"]!);
async function focus(page: Page, id: number) {
  await page.evaluate((id) => {
    const s = (window as any).__hexbound.scene.getScene("Map");
    const n = s.nodes.find((n: any) => n.id === id);
    s.scrollY = Math.max(0, Math.min(s.scrollMax, n.y - s.v.H * 0.55));
    s.applyScroll();
  }, id);
  await sleep(150);
}
async function openLevel(page: Page, id: number, screenshot?: string) {
  const p = await point(page, id);
  await page.touchscreen.tap(p.x, p.y);
  await sleep(650);
  assert.ok(await page.evaluate(() => !!(window as any).__hexbound.scene.getScene("Map").popup), "Level popup " + id);
  if (screenshot) await shot(page, screenshot);
}
async function startLevel(page: Page, id: number, booster = false) {
  if (booster) await click(page, "Line Start", "popup");
  await click(page, "PLAY", "popup");
  await waitLevel(page, id);
  await dismiss(page);
}
async function assertAnchor(page: Page, id: number) {
  const p = await point(page, id);
  const h = page.viewportSize()!.height;
  assert.ok(p.y > 120 && p.y < h - 100, "Level " + id + " is visible on map: " + JSON.stringify(p));
}
async function finish(page: Page, how: "win" | "lose" = "win") {
  await page.evaluate((how) => {
    const s = (window as any).__hexbound.scene.getScene("Level");
    s.g.movesLeft = 0;
    if (how === "win") void s.win(); else void s.lose();
  }, how);
  await sleep(how === "win" ? 500 : 1800);
}
async function pick(page: Page, chapter: number) {
  await click(page, PILL, "header");
  await click(page, new RegExp("^" + chapter + "\\s+·"), "popup");
  await waitMap(page, chapter);
}
async function pause(page: Page, action: string) {
  await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").openMenu());
  await sleep(500);
  await click(page, action);
}
async function shot(page: Page, name: string) { await sleep(200); await page.screenshot({ path: OUT + "/" + name + ".png" }); }
const chapter = (page: Page) => page.evaluate(() => (window as any).__hexbound.scene.getScene("Map").chapter as number);
const pass = (s: string) => console.log("PASS", s);

async function toggleBetaFromLevelSettings(page: Page) {
  const p = await page.evaluate(() => {
    const s = (window as any).__hexbound.scene.getScene("Level");
    let result: any = null;
    const walk = (list: any[]) => {
      const lab = list.find((o: any) => o.text === "Beta: Unlimited Lives");
      if (lab) {
        const btn = list.find((o: any) => o.input && o.list && Math.abs(o.y - lab.y) < 3);
        if (btn) result = btn;
      }
      for (const o of list) if (o.list) walk(o.list);
    };
    walk(s.children.list);
    if (!result) return null;
    const m = result.getWorldTransformMatrix(), cam = s.cameras.main, r = s.game.canvas.getBoundingClientRect();
    const x = cam.x + cam.width / 2 + (m.tx - cam.scrollX - cam.width / 2) * cam.zoom;
    const y = cam.y + cam.height / 2 + (m.ty - cam.scrollY - cam.height / 2) * cam.zoom;
    return { x: r.left + x * r.width / s.scale.width, y: r.top + y * r.height / s.scale.height };
  });
  assert.ok(p, "beta toggle in level settings");
  await page.touchscreen.tap(p!.x, p!.y); await sleep(300);
}
async function toggleBetaOnMap(page: Page) {
  await page.evaluate(() => (window as any).__mapOpen.settings());
  await sleep(500);
  const p = await page.evaluate(() => {
    const s = (window as any).__hexbound.scene.getScene("Map");
    const list = s.popup.list;
    const lab = list.find((o: any) => o.text === "Beta: Unlimited Lives");
    const btn = list.find((o: any) => o.input && o.list && Math.abs(o.y - lab.y) < 3);
    const m = btn.getWorldTransformMatrix(), r = s.game.canvas.getBoundingClientRect();
    return { x: r.left + m.tx * r.width / 390, y: r.top + (m.ty - s.scrollY) * r.width / 390 };
  });
  await page.touchscreen.tap(p.x, p.y); await sleep(200);
  await click(page, "DONE"); await sleep(1000);
}

try {
  const { ctx, page } = await open(true);
  const baseline = await snapshot(page);
  const unchanged = async (label: string) => assert.deepEqual(await snapshot(page), baseline, label + ": saved data changed");

  for (let ch = 3; ch <= 8; ch++) {
    await click(page, "CH " + ch + " ▸", "header");
    await waitMap(page, ch);
    await assertAnchor(page, (ch - 1) * 40 + 1);
    await unchanged("view chapter " + ch);
    pass("Chapter " + ch + " opened at its first level");
    if (ch === 3) await shot(page, "01-webwood-beta-map");
  }
  await shot(page, "02-stormspire-beta-map");

  const pill = await locate(page, PILL, "header");
  assert.ok(pill);
  await page.mouse.move(pill!.x, pill!.y); await page.mouse.down();
  await page.mouse.move(pill!.x, pill!.y + 90, { steps: 8 }); await sleep(150); await page.mouse.up(); await sleep(900);
  assert.equal(await page.evaluate(() => !!(window as any).__hexbound.scene.getScene("Map").popup), false);
  pass("Dragging from the chapter picker scrolls without opening it");

  await click(page, PILL, "header"); await sleep(400);
  await shot(page, "03-beta-chapter-picker");
  await click(page, /^5\s+·/, "popup");
  await waitMap(page, 5);
  pass("Chapter picker jumps directly to chapter 5");

  await openLevel(page, 161, "04-preview-level-popup");
  await startLevel(page, 161, true);
  await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").useBooster("shuffle"));
  await sleep(1200); await dismiss(page);
  const move = await page.evaluate(() => {
    const s = (window as any).__hexbound.scene.getScene("Level");
    const mv = s.g.board.findMove(); if (!mv) return null;
    const cam = s.cameras.main, r = s.game.canvas.getBoundingClientRect();
    return mv.map((p: any) => {
      const w = s.pos(p.c, p.r);
      return { x: r.left + (cam.x + (w.x - cam.worldView.x) * cam.zoom) * r.width / s.scale.width,
        y: r.top + (cam.y + (w.y - cam.worldView.y) * cam.zoom) * r.height / s.scale.height };
    });
  });
  assert.ok(move);
  await page.mouse.move(move[0].x, move[0].y); await page.mouse.down();
  await page.mouse.move(move[1].x, move[1].y, { steps: 5 }); await page.mouse.up();
  await sleep(800); await dismiss(page);
  assert.ok(await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").g.movesMade > 0), "played a move");
  await unchanged("during preview");
  await shot(page, "05-preview-level-play");
  await pause(page, "WORLD MAP");
  await waitMap(page, 5); await assertAnchor(page, 161);
  await unchanged("quit preview");
  pass("Preview level played with boosters and returned to the same chapter");

  await focus(page, 200);
  await openLevel(page, 200); await startLevel(page, 200);
  await pause(page, "RESTART");
  await sleep(800); await waitLevel(page, 200); await dismiss(page);
  assert.equal(await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").betaPreview), true);
  await finish(page, "win");
  await waitMap(page, 5); await assertAnchor(page, 200);
  await unchanged("win preview boss");
  await page.evaluate(() => {
    const s = (window as any).__hexbound.scene.getScene("Map");
    s.toast("Beta preview complete. No progress or rewards saved.");
  });
  await sleep(250);
  await shot(page, "06-return-after-preview-boss");
  pass("Restarting and winning the Valka boss preview saves no progress, relics, or heroes");

  await focus(page, 162);
  await openLevel(page, 162); await startLevel(page, 162);
  await finish(page, "lose");
  await click(page, /^\+5 MOVES\s+.*100 GOLD$/);
  assert.equal(await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").ended), false);
  await unchanged("continue preview");
  await sleep(1200);
  await finish(page, "lose");
  await click(page, /^GIVE UP/);
  await click(page, "RETRY");
  await waitMap(page, 5);
  await unchanged("lose and retry preview");
  pass("Preview continue, loss, and retry preserve saved data");

  await startLevel(page, 162);
  await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").scene.start("Level", { id: 320 }));
  await waitLevel(page, 320); await dismiss(page);
  await finish(page, "win");
  await waitMap(page, 8); await assertAnchor(page, 320);
  await unchanged("final preview boss");
  pass("Final boss preview does not award progress");

  await page.reload({ waitUntil: "load" });
  await waitMap(page, 2); await assertAnchor(page, 60);
  const actual = await saved(page), initial = JSON.parse(baseline.ls["hexbound.save.v1"]!);
  for (const k of ["unlocked", "stars", "best", "gold", "xp", "chapter", "heroLevels", "party", "relicsClaimed", "seenTutorials", "lives"]) assert.deepEqual(actual[k], initial[k], "reload " + k);
  assert.equal((await snapshot(page)).ls["hexbound.economy.v1"], baseline.ls["hexbound.economy.v1"]);
  pass("Reload returns to the real Chapter 2 progress");

  // A locked level within the current chapter is also only a preview.
  await focus(page, 61);
  await openLevel(page, 61); await startLevel(page, 61);
  assert.equal(await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").betaPreview), true);
  await finish(page, "win"); await waitMap(page, 2);
  assert.equal((await saved(page)).unlocked, 60);

  await pick(page, 3);
  await openLevel(page, 81); await startLevel(page, 81);
  await pause(page, "SETTINGS");
  await toggleBetaFromLevelSettings(page);
  assert.equal((await saved(page)).betaUnlimitedLives, false);
  await click(page, "DONE");
  await finish(page, "win");
  await waitMap(page, 2);
  const afterDisable = await saved(page);
  assert.equal(afterDisable.unlocked, 60);
  assert.equal(afterDisable.gold, 1200);
  assert.ok((await locate(page, /CH 3/, "header"))?.text.includes("🔒"));
  pass("Disabling beta during a preview persists the setting and keeps the preview reward-free");

  await toggleBetaOnMap(page); await waitMap(page, 2);
  assert.ok(await locate(page, "CH 3 ▸", "header"));
  pass("Toggling Beta Mode refreshes map navigation immediately");

  await focus(page, 60);
  await openLevel(page, 60); await startLevel(page, 60, true);
  assert.equal(await page.evaluate(() => (window as any).__hexbound.scene.getScene("Level").betaPreview), false);
  await finish(page, "win"); await waitMap(page, 2);
  const normal = await snapshot(page), ns = JSON.parse(normal.ls["hexbound.save.v1"]!);
  assert.equal(ns.unlocked, 61);
  assert.ok(ns.stars[60] > 0);
  assert.ok(ns.gold > 1200);
  assert.equal(JSON.parse(normal.ls["hexbound.economy.v1"]!).boosters.startLine, 1);
  pass("Normal unlocked level in beta still saves progress and consumes boosters");
  await ctx.close();

  // Outside beta, purchasing unlimited lives must not unlock chapters.
  const n = await open(false);
  const locked = await locate(n.page, /CH 3/, "header");
  assert.ok(locked && locked.text.includes("🔒"), JSON.stringify(locked));
  await click(n.page, /CH 3/, "header");
  assert.equal(await chapter(n.page), 2);
  assert.equal(await locate(n.page, /▾/, "header"), null);
  await focus(n.page, 61);
  const lp = await point(n.page, 61);
  await n.page.touchscreen.tap(lp.x, lp.y); await sleep(500);
  assert.equal(await n.page.evaluate(() => !!(window as any).__hexbound.scene.getScene("Map").popup), false);
  await n.page.evaluate(() => (window as any).__hexbound.scene.getScene("Map").scene.restart({ chapter: 8 }));
  await waitMap(n.page, 2);
  await shot(n.page, "07-nonbeta-locked-map");
  await focus(n.page, 60);
  await openLevel(n.page, 60); await startLevel(n.page, 60);
  await finish(n.page, "win"); await waitMap(n.page, 2);
  assert.equal((await saved(n.page)).unlocked, 61);
  pass("Non-beta mode keeps chapters and levels locked and normal wins still progress");
  await n.ctx.close();

  const se = await open(true, 375, 667);
  await pick(se.page, 8);
  await click(se.page, PILL, "header"); await sleep(400);
  await shot(se.page, "08-se-chapter-picker");
  await se.ctx.close();

  assert.deepEqual(errors, []);
  console.log("All beta chapter tests passed");
} finally {
  await browser.close();
}
