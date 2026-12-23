// Exercise assembled reading routes under a confirmed shared hold. No independent training writes.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",url=base+"/app-assembled/app/index.html";
const titles=["Mobility","Run Strong","Understanding Macros","Exercise Library","Foundation","Athleticism","Conditioning","Gamer Fit","Keep Moving"];
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const requests=[];await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base+"/")){requests.push(u);return r.abort();}return r.continue();});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.goto(url);await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const before=await p.evaluate(async()=>{const {mutateFixture,exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const q=await mutateFixture(indexedDB,{expectedRevision:0,decide:s=>BFitSafetyLedger.createStore(s).report("first-push-up","broad")});if(!q.ok)throw Error("Fictional hold not saved");return exportFixture(indexedDB,true);});
  for(const title of titles){
   await p.getByRole("button",{name:"Learn",exact:true}).click();await p.getByRole("link",{name:"Read "+title,exact:true}).click();
   await p.locator('[aria-label="App reading mode"]').waitFor();
   check(await p.locator("h1").count()>0,engine+"/"+title+" native reading content");
   check(await p.locator('script[src$="/manual-safety.js"],script[src$="/free-guide-education.js"],script[src$="/safety-ledger.js"]').count()===0,engine+"/"+title+" no legacy safety controller");
   await p.waitForFunction(()=>document.documentElement.dataset.exampleSafety==="paused");
   check(await p.locator("[data-print-guide]:not([disabled])").count()===0,engine+"/"+title+" no actionable example print");
   if(title==="Exercise Library"){await p.locator("#search").fill("squat");check(await p.locator("article.movement").count()>0,engine+" native offline catalog search");}
   const after=await p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
   check(JSON.stringify(after)===JSON.stringify(before),engine+"/"+title+" no common authority mutation");
   check(await p.evaluate(()=>Object.keys(localStorage).length===0&&Object.keys(sessionStorage).length===0),engine+"/"+title+" no independent storage");
   await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("heading",{name:"Learn",exact:true}).waitFor();
  }
  check(errors.length===0,engine+" no page errors "+errors.join(";"));check(requests.length===0,engine+" no live external requests "+requests.join(";"));
  await ctx.close();console.log("ASSEMBLED-READING "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:144,releaseAdmission:false}));assert.equal(checks,144);
