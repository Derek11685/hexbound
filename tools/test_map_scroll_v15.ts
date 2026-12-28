import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:4317/hexbound/";
const OUT = process.env.OUT || "/workspace/hexbound-shots/map-roads-scroll-v15";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stars: Record<number, number> = {}; for (let i = 1; i <= 320; i++) stars[i] = (i % 3) + 1;
const seed = JSON.stringify({ v: 1, lpc: 40, lives: 5, livesAt: Date.now(), unlimitedLivesUntil: 0, betaUnlimitedLives: true, stars, best: {}, unlocked: 321, sfx: false, music: false, seenTutorials: [], gold: 3226, xp: 2583, heroLevels: [5, 5, 5, 3], party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false }, chapter: 1, starter: true, shake: "off", musicVol: 0, sfxVol: 0 });

const saved = JSON.parse(seed); saved.chapter = 2;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: Number(process.env.DSF || 1), isMobile: true, hasTouch: true, serviceWorkers: "block" });
await ctx.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("hexbound.save.v1", s); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(saved));
const page = await ctx.newPage();
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const cdp = await ctx.newCDPSession(page);

async function load() {
  await page.goto(BASE + "?map&inset=59,34", { waitUntil: "load" });
  await page.waitForFunction(() => (window as any).__hexbound?.scene?.getScene("Map")?.sys.isActive(), null, { timeout: 30000 });
  await page.evaluate(() => {
    const g = (window as any).__hexbound;
    const s = g.scene.getScene("Map");
    if (s.chapter !== 2) s.scene.restart({ chapter: 2 });
  });
  await sleep(1200);
}
async function reset(chapter = 2) {
  await page.evaluate((chapter) => {
    const g = (window as any).__hexbound;
    for (const s of g.scene.getScenes(true)) if (s.scene.key !== "Map") g.scene.stop(s.scene.key);
    g.scene.getScene("Map").scene.start("Map", { chapter });
  }, chapter);
  await sleep(900);
  await page.waitForFunction(() => (window as any).__hexbound.scene.getScene("Map").sys.isActive());
  await page.waitForFunction((chapter) => {
    const s=(window as any).__hexbound.scene.getScene("Map");
    return s.sys.isActive() && s.chapter===chapter && s.header?.active && !s.cameras.main.fadeEffect.isRunning;
  },chapter,{timeout:30000});
  await center();
}
async function center(strip = 1, y = 1800, screenY = 0.43) {
  await page.evaluate(({strip,y,screenY}) => {
    const s = (window as any).__hexbound.scene.getScene("Map");
    const im = s.children.list.find((o: any) => o.texture?.key === "ch2_base_" + strip);
    if (im) s.scrollY = im.y + y * im.scaleY - s.v.H * screenY;
    else s.scrollY = s.scrollMax / 2;
    s.scrollY = Math.max(0, Math.min(s.scrollMax, s.scrollY));
    s.applyScroll();
  }, {strip,y,screenY});
  await sleep(100);
}
async function state(): Promise<any> {
  return page.evaluate(() => {
    const g = (window as any).__hexbound;
    const s = g.scene.getScene("Map");
    return {
      scenes: g.scene.getScenes(true).map((x: any) => x.scene.key),
      chapter: s.chapter, popup: !!s.popup, scroll: s.scrollY,
      fade: !!(s.cameras?.main?.fadeEffect.isRunning && s.cameras.main.fadeEffect.direction),
    };
  });
}
async function buttons(): Promise<Record<string, {x:number,y:number}>> {
  return page.evaluate(() => {
    const s = (window as any).__hexbound.scene.getScene("Map");
    const out: any = {};
    let icons = 0;
    for (const o of s.header.list) {
      if (!o.input) continue;
      const texts = (o.list || []).filter((c: any) => typeof c.text === "string").map((c: any) => c.text);
      let name = texts.join(" ");
      if (name.includes("CH 1")) name = "CH1";
      else if (name.includes("CH 2")) name = "CH2";
      else if (name.includes("CH 3")) name = "CH3";
      else if (name.includes("♥")) name = "LIVES";
      else if (o.type === "Zone") name = "GOLD";
      else if (!name) name = ["BACK","SETTINGS","TROPHY"][icons++];
      const m = o.getWorldTransformMatrix();
      const r = s.game.canvas.getBoundingClientRect();
      out[name] = { x: r.left + m.tx * r.width / 390, y: r.top + (m.ty - s.scrollY) * r.width / 390 };
    }
    return out;
  });
}
async function gesture(a: {x:number,y:number}, b = a, mode = "touch", opts: {returnBack?:boolean, direct?:boolean, cancel?:boolean, pause?:boolean} = {}) {
  if (mode === "mouse") {
    await page.mouse.move(a.x,a.y); await page.mouse.down();
    if (opts.direct) await page.mouse.move(b.x,b.y);
    else for (let i=1;i<=10;i++) { await page.mouse.move(a.x+(b.x-a.x)*i/10,a.y+(b.y-a.y)*i/10); await sleep(16); }
    if (opts.returnBack) { await page.mouse.move(a.x,a.y,{steps:8}); }
    if (opts.pause !== false) await sleep(140);
    await page.mouse.up();
  } else {
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{x:a.x,y:a.y,id:1}]});
    if (!opts.direct && (a.x!==b.x || a.y!==b.y)) {
      for (let i=1;i<=10;i++) {
        await cdp.send("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{x:a.x+(b.x-a.x)*i/10,y:a.y+(b.y-a.y)*i/10,id:1}]});
        await sleep(16);
      }
    }
    if (opts.direct) await cdp.send("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{x:b.x,y:b.y,id:1}]});
    if (opts.returnBack) for (let i=9;i>=0;i--) {
      await cdp.send("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{x:a.x+(b.x-a.x)*i/10,y:a.y+(b.y-a.y)*i/10,id:1}]});
      await sleep(16);
    }
    if (opts.pause !== false) await sleep(140);
    await cdp.send("Input.dispatchTouchEvent", {type:opts.cancel ? "touchCancel":"touchEnd",touchPoints:[]});
  }
  await sleep(180);
}
let passed = 0;
function pass(msg: string) { passed++; console.log("PASS",msg); }
async function unchanged(label: string, before: any, expectScroll = true) {
  await sleep(450);
  const after = await state();
  assert.deepEqual(after.scenes,["Map"],label+" scene "+JSON.stringify(after));
  assert.equal(after.chapter,2,label+" chapter");
  assert.equal(after.popup,false,label+" popup "+JSON.stringify(after));
  assert.equal(after.fade,false,label+" transition");
  if (expectScroll) assert.ok(Math.abs(after.scroll-before.scroll)>5,label+" did not scroll "+JSON.stringify({before,after}));
  pass(label+" (scroll "+Math.round(before.scroll)+" -> "+Math.round(after.scroll)+")");
}

try {
  await load(); await reset();
  let bs = await buttons();
  console.log("buttons",JSON.stringify(bs));
  assert.equal(Object.keys(bs).length,11);

  for (const mode of ["touch","mouse"]) {
    for (const name of Object.keys(bs)) {
      await center();
      const before = await state();
      await gesture({x:215,y:480},bs[name],mode);
      await unchanged(mode+" middle -> "+name,before);
    }
  }
  for (const name of Object.keys(bs)) {
    await center();
    const before = await state();
    const a=bs[name];
    const b={x:a.x,y:a.y+(a.y<466?100:-100)};
    await gesture(a,b);
    await unchanged("touch start on "+name+" -> map",before);
  }
  await center();
  let before=await state();
  await gesture(bs.PASS,bs.SHOP);
  await unchanged("PASS -> SHOP",before);

  await center(); before=await state();
  await gesture(bs.HEROES,{x:bs.HEROES.x,y:bs.HEROES.y-14}, "touch",{returnBack:true});
  await unchanged("HEROES drag away and return",before,false);

  await center(); before=await state();
  await gesture({x:215,y:480},bs.DAILY,"touch",{direct:true});
  await unchanged("fast touch middle -> DAILY",before);

  await center(); before=await state();
  await gesture(bs.SHOP,{x:bs.SHOP.x-12,y:bs.SHOP.y},"mouse");
  await unchanged("horizontal drag on SHOP",before,false);

  await center(); before=await state();
  await gesture(bs.DAILY,bs.DAILY,"touch",{cancel:true});
  await unchanged("cancelled touch on DAILY",before,false);

  // Level nodes: drag onto one, and drag starting on one.
  const node: any = await page.evaluate(() => {
    const s=(window as any).__hexbound.scene.getScene("Map");
    const n=s.nodes.find((n:any)=>n.y-s.scrollY>350 && n.y-s.scrollY<550);
    return {id:n.id,x:n.x*430/390,y:(n.y-s.scrollY)*430/390};
  });
  await center(); before=await state();
  await gesture({x:node.x,y:node.y-100},node);
  await unchanged("drag ending on level "+node.id,before);
  await center(); before=await state();
  await gesture(node,{x:node.x,y:node.y+80});
  await unchanged("drag starting on level "+node.id,before);

  // Touching the map stops any remaining momentum.
  await center();
  await gesture({x:215,y:550},{x:215,y:450},"touch",{pause:false});
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:40,y:500,id:1}]});
  const stoppedAt=(await state()).scroll;
  await sleep(250);
  assert.ok(Math.abs((await state()).scroll-stoppedAt)<1,"momentum should stop on touch");
  await cdp.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
  pass("touch stops momentum");

  // Intentional taps, including a little finger jitter.
  for (const name of ["SHOP","PASS","LIVES","SETTINGS","DAILY","GOLD","CH3"]) {
    await reset(); bs=await buttons();
    const a=bs[name];
    await gesture(a,{x:a.x+2,y:a.y+3});
    if(name==="CH3") {
      await page.waitForFunction(() => {
        const s=(window as any).__hexbound.scene.getScene("Map");
        return s.sys.isActive() && s.chapter===3;
      },null,{timeout:15000});
    } else {
      await sleep(250);
      const st=await state();
      assert.deepEqual(st.scenes,["Map"]);
      assert.equal(st.popup,true,name+" should open modal "+JSON.stringify(st));
    }
    pass("intentional touch tap "+name);
  }

  // Modal close remains usable.
  await reset(); bs=await buttons();
  await gesture(bs.DAILY);
  await sleep(300);
  const close:any=await page.evaluate(()=>{
    const s=(window as any).__hexbound.scene.getScene("Map");
    const o=s.popup.list.find((c:any)=>c.list?.some((t:any)=>t.text==="CLOSE"));
    const m=o.getWorldTransformMatrix();
    return {x:m.tx*430/390,y:(m.ty-s.scrollY)*430/390};
  });
  await gesture(close); await sleep(300);
  assert.equal((await state()).popup,false);
  pass("Daily modal CLOSE tap");

  await reset();
  const n2:any=await page.evaluate(()=>{
    const s=(window as any).__hexbound.scene.getScene("Map");
    const n=s.nodes.find((n:any)=>n.y-s.scrollY>350 && n.y-s.scrollY<550);
    return {id:n.id,x:n.x*430/390,y:(n.y-s.scrollY)*430/390};
  });
  await gesture(n2);
  assert.equal((await state()).popup,true);
  pass("intentional level "+n2.id+" tap");

  for(const [name,target] of [["HEROES","Heroes"],["BACK","Title"],["TROPHY","Trophy"],["CH1","Map"]]) {
    await reset(); bs=await buttons();
    await gesture(bs[name],bs[name],name==="HEROES"?"mouse":"touch");
    await sleep(1000);
    const st=await state();
    assert.ok(st.scenes.includes(target),name+" -> "+JSON.stringify(st));
    if(name==="CH1") assert.equal(st.chapter,1);
    pass("intentional tap "+name+" -> "+target);
  }

  // Chapter 1 uses the same guard after restarting the scene.
  await center(); before=await state(); bs=await buttons();
  await gesture({x:215,y:480},bs.HEROES);
  await sleep(450);
  let st=await state();
  assert.deepEqual(st.scenes,["Map"]); assert.equal(st.chapter,1); assert.equal(st.popup,false);
  assert.ok(Math.abs(st.scroll-before.scroll)>5);
  pass("Chapter 1 drag -> HEROES");
  await gesture(bs.CH2); await sleep(1000);
  st=await state(); assert.equal(st.chapter,2);
  pass("Chapter 1 intentional tap -> Chapter 2");

  assert.deepEqual(errors,[]);
  console.log("ALL PASSED",passed);
} finally {
  await browser.close();
}
