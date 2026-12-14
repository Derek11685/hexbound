import { chromium } from "playwright-core";
const [,, url, out, wait = "6000"] = process.argv;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => localStorage.setItem("hexbound.save.v1", JSON.stringify({ v: 1, stars: {}, best: {}, unlocked: 42, sfx: true, music: true, seenTutorials: ["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm"], gold: 500, xp: 600, heroLevels: [3,2,2], chests: [], daily: { date: "", done: false }, chapter: 1, starter: true })));
const p = await ctx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.goto(url, { waitUntil: "networkidle" }); await new Promise((r) => setTimeout(r, +wait));
await p.screenshot({ path: out }); console.log("ok", out, JSON.stringify(errs)); await b.close();
