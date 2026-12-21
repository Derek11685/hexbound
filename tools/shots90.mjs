// v0.9.0 comprehensive Playwright WebKit screenshot & UI centering/overflow audit
// Captures all 11 screens on SE (375x667) and Pro Max (440x956) into /workspace/hexbound-shots/v90-ui/
// AND runs programmatic viewport-clipping & error checks across all 5 iPhone sizes x 2 modes (Safari + Standalone).
import { webkit, devices } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE || "http://localhost:4173/hexbound/";
const OUT = "/workspace/hexbound-shots/v90-ui";
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TUT = ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch","sand","golden","sphinx","current","coral","lantern","kraken","cloud","mimic","lich","party"];

function makeSeed() {
  const stars = {};
  for (let i = 1; i <= 200; i++) stars[i] = (i % 3) + 1;
  return JSON.stringify({
    v: 1, lpc: 40, lives: 4, livesAt: Date.now() - 8 * 60 * 1000, unlimitedLivesUntil: 0, betaUnlimitedLives: false,
    stars, best: {}, unlocked: 201, sfx: true, music: true, seenTutorials: TUT,
    gold: 1811, xp: 4200, heroLevels: [5, 5, 4, 3], party: [0, 1, 3],
    relicsClaimed: ["dragon", "wyrm", "widow", "golem"],
    chests: ["c1a"], daily: { date: "", done: false }, chapter: 1, starter: true,
    shake: "low", musicVol: 0.8, sfxVol: 1,
  });
}

const ECON_SEED = JSON.stringify({
  currency: {}, boosters: { startLine: 2, startBomb: 2, extraMoves: 2, hammer: 3, swap: 2, shuffle: 2 }, passXp: 165,
});

const b = await webkit.launch();
const errors = [];
const clipIssues = [];

async function openCtx(w, h, standalone) {
  const dev = devices["iPhone 15 Pro"];
  const ctx = await b.newContext({ ...dev, viewport: { width: w, height: h }, screen: { width: w, height: h } });
  await ctx.addInitScript((sa) => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => sa, configurable: true });
  }, standalone);
  await ctx.addInitScript(({ s, e }) => {
    if (!sessionStorage.getItem("seeded90")) {
      localStorage.setItem("hexbound.save.v1", s);
      localStorage.setItem("hexbound.economy.v1", e);
      sessionStorage.setItem("seeded90", "1");
    }
  }, { s: makeSeed(), e: ECON_SEED });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`[${w}x${h} sa=${standalone}] PAGEERROR: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`[${w}x${h} sa=${standalone}] console: ${m.text()}`); });
  return { ctx, p };
}

async function waitScene(p, key, ms = 25000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const a = await p.evaluate(() => window.__hexbound?.scene?.getScenes(true).map((s) => s.scene.key) || []);
    if (a.includes(key)) return true;
    await sleep(120);
  }
  return false;
}

async function checkTextBounds(p, label, sceneKey) {
  const res = await p.evaluate((sk) => {
    const sc = window.__hexbound?.scene?.getScene(sk);
    if (!sc) return [];
    const cam = sc.cameras.main;
    const W = sc.scale.width, H = sc.scale.height;
    const issues = [];
    const walk = (o) => {
      for (const c of (o.list || [])) {
        if (!c.visible || (c.alpha ?? 1) < 0.05) continue;
        if (c.type === "Text" && c.text && c.text.trim()) {
          const b = c.getBounds();
          // ignore world-scrolled map nodes/chests outside camera view on Map
          const sx = b.x - cam.scrollX, sy = b.y - cam.scrollY;
          if (sk === "Map" && (sy + b.height < 0 || sy > H)) continue;
          if (sx < -4 || sx + b.width > W + 4) {
            issues.push(`${c.text.slice(0, 28)} [x=${Math.round(sx)}.. ${Math.round(sx + b.width)} / W=${W}]`);
          }
        }
        if (c.list) walk(c);
      }
    };
    walk(sc.children);
    return issues;
  }, sceneKey);
  for (const iss of res) clipIssues.push(`${label} (${sceneKey}): ${iss}`);
}

// Part 1: Full 11-screen visual screenshot matrix on SE (375x667) and Pro Max (440x956)
for (const [tag, w, h] of [["se", 375, 667], ["promax", 440, 956]]) {
  console.log(`=== Capturing ${tag} (${w}x${h}) ===`);
  const { ctx, p } = await openCtx(w, h, true);

  // 1. Title screen (after Tap to begin)
  await p.goto(BASE, { waitUntil: "load" });
  await waitScene(p, "Title");
  await sleep(1600);
  await p.mouse.click(w / 2, h * 0.72);
  await sleep(1400);
  await checkTextBounds(p, tag + "-title", "Title");
  await p.screenshot({ path: `${OUT}/${tag}_01_title.png` });

  // 2. Settings modal (from Title or Map — let's open from Map so we also test Map)
  await p.goto(BASE + "?map", { waitUntil: "load" });
  await waitScene(p, "Map");
  await sleep(900);
  await checkTextBounds(p, tag + "-map", "Map");
  await p.screenshot({ path: `${OUT}/${tag}_02_map_hud.png` });

  // 3. Shop modal
  await p.evaluate(() => window.__mapOpen?.shop("bundles"));
  await sleep(450);
  await checkTextBounds(p, tag + "-shop", "Map");
  await p.screenshot({ path: `${OUT}/${tag}_03_shop.png` });

  // 4. Arcane Pass modal (reload map cleanly)
  await p.goto(BASE + "?map", { waitUntil: "load" });
  await waitScene(p, "Map");
  await sleep(500);
  await p.evaluate(() => window.__mapOpen?.pass());
  await sleep(450);
  await checkTextBounds(p, tag + "-pass", "Map");
  await p.screenshot({ path: `${OUT}/${tag}_04_pass.png` });

  // 5. Lives Refill modal
  await p.goto(BASE + "?map", { waitUntil: "load" });
  await waitScene(p, "Map");
  await sleep(500);
  await p.evaluate(() => window.__mapOpen?.lives());
  await sleep(450);
  await checkTextBounds(p, tag + "-lives", "Map");
  await p.screenshot({ path: `${OUT}/${tag}_05_lives.png` });

  // 6. Settings modal (with Beta Mode: Unlimited Lives toggle)
  await p.goto(BASE + "?map", { waitUntil: "load" });
  await waitScene(p, "Map");
  await sleep(450);
  await p.evaluate(() => window.__mapOpen?.settings());
  await sleep(450);
  await checkTextBounds(p, tag + "-settings", "Map");
  await p.screenshot({ path: `${OUT}/${tag}_06_settings.png` });

  // 7. Heroes screen
  await p.goto(BASE + "?map", { waitUntil: "load" });
  await waitScene(p, "Map");
  await sleep(400);
  await p.evaluate(() => window.__hexbound.scene.getScene("Map").scene.start("Heroes", { chapter: 1 }));
  await waitScene(p, "Heroes");
  await sleep(600);
  await checkTextBounds(p, tag + "-heroes", "Heroes");
  await p.screenshot({ path: `${OUT}/${tag}_07_heroes.png` });

  // 8. Party screen
  await p.evaluate(() => window.__hexbound.scene.getScene("Heroes").scene.start("Party", { chapter: 1, back: "Heroes" }));
  await waitScene(p, "Party");
  await sleep(700);
  await checkTextBounds(p, tag + "-party", "Party");
  await p.screenshot({ path: `${OUT}/${tag}_08_party.png` });

  // 9. Trophy Hall
  await p.evaluate(() => window.__hexbound.scene.getScene("Party").scene.start("Trophy", { chapter: 1 }));
  await waitScene(p, "Trophy");
  await sleep(600);
  await checkTextBounds(p, tag + "-trophy", "Trophy");
  await p.screenshot({ path: `${OUT}/${tag}_09_trophy.png` });

  // 10. Level HUD
  await p.goto(BASE + "?level=1", { waitUntil: "load" });
  await waitScene(p, "Level");
  await sleep(900);
  await checkTextBounds(p, tag + "-level", "Level");
  await p.screenshot({ path: `${OUT}/${tag}_10_level_hud.png` });

  // 11. Out-of-Moves Continue modal
  await p.evaluate(() => window.__openContinue?.());
  await sleep(450);
  await checkTextBounds(p, tag + "-continue", "Level");
  await p.screenshot({ path: `${OUT}/${tag}_11_continue_modal.png` });

  await ctx.close();
}

// Part 2: Programmatic viewport & text-bounds audit across ALL 5 iPhone sizes x 2 modes (Safari + Standalone)
const FIVE_SIZES = [
  ["SE", 375, 667],
  ["mini", 375, 812],
  ["15/16", 393, 852],
  ["Plus", 430, 932],
  ["ProMax", 440, 956],
];
for (const [name, w, h] of FIVE_SIZES) {
  for (const sa of [false, true]) {
    const mode = sa ? "standalone" : "safari";
    const { ctx, p } = await openCtx(w, h, sa);
    await p.goto(BASE + "?map", { waitUntil: "load" });
    await waitScene(p, "Map");
    await sleep(350);
    await checkTextBounds(p, `${name}-${mode}-map`, "Map");
    await p.evaluate(() => window.__hexbound.scene.getScene("Map").scene.start("Party", { chapter: 1, back: "Map" }));
    await waitScene(p, "Party");
    await sleep(350);
    await checkTextBounds(p, `${name}-${mode}-party`, "Party");
    await ctx.close();
  }
}

await b.close();

console.log("=== AUDIT SUMMARY ===");
console.log("Errors:", errors.length);
if (errors.length) console.log(errors.join("\n"));
console.log("Text clip issues:", clipIssues.length);
if (clipIssues.length) console.log(clipIssues.join("\n"));
if (errors.length) process.exit(1);
