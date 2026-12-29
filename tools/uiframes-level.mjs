import { chromium } from "playwright-core";
const BASE = process.env.BASE || "http://localhost:4421/hexbound/";
const OUT = "/workspace/hexbound-shots/ui-frames-v16";
const TAG = process.env.TAG || "mid1";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, w, h] of [["promax", 430, 932], ["se", 375, 667]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const shot = async (n) => { await page.screenshot({ path: OUT + "/" + TAG + "-" + name + "-" + n + ".png" }); };
  await page.goto(BASE + "?level=1", { waitUntil: "networkidle" }); await sleep(2800);
  await shot("levelstart");
  await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); for (const c of s.lUi.list) if (c.list) for (const o of c.list) if (o.input && o.list && o.list.some(t => t.text === "GOT IT")) o.emit("pointerup"); });
  await sleep(500);
  await page.evaluate(() => window.__hexbound.scene.getScene("Level").openMenu()); await sleep(900); await shot("pause");
  await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); s.lTop.list.slice().forEach(o => { if (o.type === "Container") o.destroy(); }); }); await sleep(300);
  await page.evaluate(() => window.__hexbound.scene.getScene("Level").openContinueModal()); await sleep(900); await shot("outofmoves");
  await page.evaluate(() => { const s = window.__hexbound.scene.getScene("Level"); s.lTop.list.slice().forEach(o => { if (o.type === "Container") o.destroy(); }); }); await sleep(300);
  await page.evaluate(() => window.__hexbound.scene.getScene("Level").resultPanel(true, 3, { gold: 120, xp: 30 })); await sleep(900); await shot("victory");
  await page.goto(BASE + "?party", { waitUntil: "networkidle" }); await sleep(2200); await shot("party");
  await ctx.close();
}
await browser.close();
