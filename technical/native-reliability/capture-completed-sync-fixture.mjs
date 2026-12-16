// Generate fictional completed workout bytes using the pinned public controller, not fabricated history.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {chromium} from "playwright";
const base="http://127.0.0.1:8765",site=base+"/main-source/milestones/first-push-up/index.html#setup",name="chromium";
const browser=await chromium.launch();
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
 await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
 const website=await ctx.newPage();
 const check=(v,m)=>assert(v,m);
  await website.goto(site);
  await website.locator("#pain").selectOption("no");await website.locator("#height").selectOption("Wall");
  await website.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await website.locator("#checkReps").fill("2");await website.locator("#checkResult").selectOption("manageable");
  await website.getByRole("button",{name:"Record check",exact:true}).click();
  await website.getByRole("button",{name:"Use this surface",exact:true}).click();
  await website.locator("#rep1").fill("2");await website.locator("#recovery").selectOption("ready");
  await website.locator('#logForm input[name="effortChoice"][value="manageable"]').check();
  await website.locator('#logForm input[name="logPainChoice"][value="no"]').check();
  await website.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();
  const nativeRaw=await website.evaluate(()=>localStorage.getItem("bfit-first-pushup-v1")),native=JSON.parse(nativeRaw);
  check(native.history.length===1&&native.profile!==null,name+" actual website session saved");

 const holds=await website.evaluate(()=>{const r=BFitSafetyLedger.createStore(localStorage).report("build-mobility","broad");if(!r.ok)throw Error("Safety fixture unavailable");return Object.entries(localStorage).filter(([k])=>k.startsWith("bfit-safety-v1:"));});
 assert(holds.length>0);
 writeFileSync(process.argv[2],JSON.stringify({rows:[["bfit-first-pushup-v1",nativeRaw]],holds}));
 await ctx.close();
}finally{await browser.close();}
