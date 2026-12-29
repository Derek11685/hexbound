import { chromium } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4421/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/ui-frames-v16";
const TAG = process.env.TAG || "before";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
for (const [name, w, h] of [["promax", 430, 932], ["se", 375, 667]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(name + " PAGEERROR " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(name + " " + m.text()); });
  const shot = async (n) => { await page.screenshot({ path: OUT + "/" + TAG + "-" + name + "-" + n + ".png" }); };
  await page.goto(BASE + "?level=1", { waitUntil: "networkidle" }); await sleep(2500);
  await shot("level");
  // pause
  await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); const btns = []; const walk = (o) => { if (o.list) o.list.forEach(walk); if (o.input && o.type === "Container") btns.push(o); }; s.children.list.forEach(walk); window.__btns = btns.length; });
  await page.goto(BASE, { waitUntil: "networkidle" }); await sleep(2200);
  await shot("title");
  await page.evaluate(() => window.__hexbound.scene.start("Map")); await sleep(2200);
  await shot("map");
  for (const k of ["shop", "lives", "settings", "pass"]) {
    await page.evaluate((k) => window.__mapOpen[k](), k); await sleep(900);
    await shot(k);
    if (k === "shop") {
      for (const t of ["lives", "gold", "boosters"]) {
        await page.evaluate((t) => { const s = window.__hexbound.scene.getScene("Map"); const all = []; const walk = (o) => { if (o.list) o.list.forEach(walk); all.push(o); }; s.children.list.forEach(walk); const b = all.find((o) => o.list && o.list.some((x) => x.text === t.toUpperCase())); b.emit("pointerup"); }, t);
        await sleep(120); await shot("shop-" + t + "-mid"); await sleep(800); await shot("shop-" + t);
      }
    }
    await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Map"); if (s.popup) { s.popup.destroy(); s.popup = null; } }); await sleep(300);
  }
  await page.evaluate(() => window.__hexbound.scene.start("Heroes")); await sleep(1800); await shot("heroes");
  await ctx.close();
}
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
