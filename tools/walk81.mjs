import { webkit, devices } from "playwright-core";
import fs from "node:fs";
const OUT="/workspace/hexbound-shots/v81"; fs.mkdirSync(OUT,{recursive:true});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await webkit.launch();
const TUT=["swap","line","heroes","ice","bomb","prism","stone","chain","boss","corrupt","portal","runebomb","wyrm","web","cocoon","widow","rotor","armor","golem","swamp","bogbomb","witch"];
async function run(name,w,h,top,bottom,unl){
  const stars={}; for(let i=1;i<unl;i++) stars[i]=(i%3)+1;
  const seed=JSON.stringify({v:1,stars,best:{},unlocked:unl,sfx:false,music:false,seenTutorials:TUT,gold:1018,xp:2400,heroLevels:[4,4,4],chests:["c1a"],daily:{date:"",done:false},chapter:1,starter:true,shake:"low",musicVol:0.8,sfxVol:1});
  const ctx=await b.newContext({...devices["iPhone 15 Pro"],deviceScaleFactor:2,viewport:{width:w,height:h},screen:{width:w,height:h}});
  await ctx.addInitScript(()=>{Object.defineProperty(Navigator.prototype,"standalone",{get:()=>true,configurable:true});});
  await ctx.addInitScript((s)=>{ if(!sessionStorage.getItem("seeded")){localStorage.setItem("hexbound.save.v1",s);sessionStorage.setItem("seeded","1");}},seed);
  const p=await ctx.newPage(); const errs=[]; p.on("pageerror",e=>errs.push(e.message));
  await p.goto("http://localhost:4173/hexbound/?map&chapter=1&inset="+top+","+bottom,{waitUntil:"networkidle"}); await sleep(3500);
  const max=await p.evaluate(()=>window.__hexbound.scene.getScene("Map").scrollMax);
  const step=Number(process.env.STEP||600); const ys=[]; for(let y=max;y>0;y-=step) ys.push(y); ys.push(0);
  let i=0; for(const y of ys){ await p.evaluate((y)=>{const s=window.__hexbound.scene.getScene("Map"); s.scrollY=y; s.applyScroll();},y); await sleep(500); await p.screenshot({path:OUT+"/"+name+"-"+String(i++).padStart(2,"0")+".png"}); }
  console.log(name,"max",max,"shots",ys.length,"errs",errs.join("|"));
  await ctx.close();
}
await run("promax",440,956,62,34,Number(process.env.UNL||21));
if(process.env.SE) await run("se",375,667,20,0,10);
await b.close();
