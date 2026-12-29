import { chromium } from "playwright-core";
const BASE = "http://localhost:4421/hexbound/";
const OUT = "/workspace/hexbound-shots/ui-frames-v16";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
for (const [name, w, h] of [["promax", 430, 932], ["se", 375, 667]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: "networkidle" }); await sleep(2200);
  await page.evaluate(() => window.__hexbound.scene.start("Map")); await sleep(2200);
  await page.evaluate(() => window.__mapOpen.shop("bundles")); await sleep(900);
  const res = await page.evaluate(async () => {
    const s = window.__hexbound.scene.getScene("Map");
    const popup = s.popup;
    const frame = popup.list[1];
    const dim = popup.list[0];
    const title = popup.list.find((o) => o.text === "ARCANE SHOP" || (o.text || "").toLowerCase() === "arcane shop");
    const out = [];
    let minAlpha = 1;
    const findTab = (label) => {
      const hit = [];
      const walk = (o) => { if (o.list) o.list.forEach(walk); if (o.list && o.list.some((x) => x.text === label)) hit.push(o); };
      popup.list.forEach(walk);
      return hit[0];
    };
    for (const label of ["LIVES", "GOLD", "BOOSTERS", "BUNDLES", "GOLD"]) {
      const b = findTab(label);
      b.emit("pointerdown"); b.emit("pointerup");
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 40));
        minAlpha = Math.min(minAlpha, s.popup ? s.popup.alpha : 0);
      }
      const labels = [];
      const walk = (o) => { if (o.list) o.list.forEach(walk); if (o.text) labels.push(o.text); };
      s.popup.list.forEach(walk);
      out.push({ label, samePopup: s.popup === popup, sameFrame: s.popup.list[1] === frame, sameDim: s.popup.list[0] === dim, titleKept: popup.list.includes(title), minAlpha: +minAlpha.toFixed(2), texts: labels.filter((t) => !["BUNDLES","LIVES","GOLD","BOOSTERS","RESTORE","CLOSE"].includes(t)).slice(0, 6) });
    }
    return out;
  });
  console.log(name, JSON.stringify(res, null, 1));
  await page.screenshot({ path: OUT + "/tabs-" + name + "-after-switches.png" });
  await ctx.close();
}
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
