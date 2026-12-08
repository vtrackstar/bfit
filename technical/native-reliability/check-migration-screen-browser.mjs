import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const origin="https://vtrackstar.github.io",base=origin+"/bfit/app-rehearsal/",legacy=origin+"/bfit/milestones/first-push-up/index.html#setup",root="production-migration-rehearsal";
const allowed=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(x=>x.path).concat(["app/migration.html","app/migration.mjs"]));
const site=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:740},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();let path,dir;
   if(u.pathname.startsWith("/bfit/app-rehearsal/")){path=u.pathname.slice("/bfit/app-rehearsal/".length);if(!allowed.has(path))return r.abort();dir=root;}
   else if(u.pathname.startsWith("/bfit/")){path=u.pathname.slice("/bfit/".length);if(!site.has(path))return r.abort();dir="main-source";}
   else return r.abort();
   const mime=path.endsWith(".html")?"text/html":path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream";
   return r.fulfill({contentType:mime,body:readFileSync(join(dir,path))});
  });
  const w=await ctx.newPage(),p=await ctx.newPage();
  for(const a of [w,p])await a.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await w.goto(legacy);
  await w.locator("#pain").selectOption("no");await w.locator("#height").selectOption("Wall");
  await w.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await w.locator("#checkReps").fill("2");await w.locator("#checkResult").selectOption("manageable");await w.getByRole("button",{name:"Record check",exact:true}).click();await w.getByRole("button",{name:"Use this surface",exact:true}).click();
  await w.locator("#rep1").fill("2");await w.locator("#recovery").selectOption("ready");await w.locator('#logForm input[name="effortChoice"][value="manageable"]').check();await w.locator('#logForm input[name="logPainChoice"][value="no"]').check();await w.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();
  await w.evaluate(()=>{if(!BFitSafetyLedger.createStore(localStorage).report("build-mobility","broad").ok)throw Error("Hold");localStorage.setItem("bfit-mobility-draft-v1","{}");});
  const raw=await w.evaluate(()=>localStorage.getItem("bfit-first-pushup-v1"));ck(JSON.parse(raw).history.length===1,name+" real website workout");
  await p.goto(base+"app/migration.html");
  const review=p.getByRole("button",{name:"Check existing records"}),stage=p.getByRole("button",{name:"Stage protected copy"}),status=p.getByRole("status");
  ck(await stage.isDisabled(),name+" consent required");
  await review.click();await status.filter({hasText:"Records reviewed"}).waitFor();
  ck(await p.getByText("Push-Up: 1 recorded sessions · Safety pause retained",{exact:true}).count()===1,name+" native history and hold shown");
  ck(await stage.isDisabled(),name+" review alone not consent");
  await w.evaluate(()=>localStorage.setItem("bfit-mobility-draft-v1",'{"changed":true}'));
  await status.filter({hasText:"Website records changed"}).waitFor();ck(await stage.isDisabled(),name+" stale review disabled");
  await review.click();await status.filter({hasText:"Records reviewed"}).waitFor();
  await p.getByRole("checkbox").check();await stage.click();await status.filter({hasText:"Protected copy staged. Your original records are unchanged."}).waitFor();
  const result=await p.evaluate(async()=>{const m=await import("../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  ck(result.status==="quarantined",name+" never activates training");
  ck(result.snapshot.rows.find(([k])=>k==="bfit-first-pushup-v1")[1]===raw,name+" exact workout preserved");
  ck(result.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:"))&&!result.snapshot.rows.some(([k])=>k==="bfit-mobility-draft-v1"),name+" hold retained and unrelated record excluded");
  ck(await w.evaluate(()=>localStorage.getItem("bfit-first-pushup-v1"))===raw,name+" original intact");
  await p.reload();await review.click();await status.filter({hasText:"Records need review"}).waitFor();ck(await stage.isDisabled(),name+" cannot replace existing destination");
  ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" mobile layout");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"private HTTPS migration screen with real native website workout",releaseAdmission:false}));assert.equal(checks,33);
