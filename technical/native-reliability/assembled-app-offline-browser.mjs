// Actual assembled reading downloads via exact prior service worker and durable engine.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html",scope=base+"/app-assembled/offline/";
const resources=["Mobility","Run Strong","Understanding Macros","Exercise Library","Foundation","Athleticism","Conditioning","Gamer Fit","Keep Moving"];
let checks=0;const check=(x,n)=>{assert(x,n);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.goto(app);await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const snapshot=await p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
  await p.getByRole("button",{name:"Learn",exact:true}).click();await p.getByRole("link",{name:"Manage offline reading",exact:true}).click();
  await p.locator("#choices:not([disabled])").waitFor();
  check(await p.locator("#resource-options input").count()===9,name+" nine selectable packs");
  await p.locator("#resource-options input[value=library]").check();await p.locator("#resource-options input[value=mobility]").check();
  await p.getByRole("button",{name:"Download selected",exact:true}).click();
  await p.getByRole("link",{name:"Open Exercise Library",exact:true}).waitFor();
  check(await p.getByRole("link",{name:"Open Mobility",exact:true}).isVisible(),name+" both verified downloads ready");
  // Download the remaining seven independently of the first two; verify complete selectable library.
  for(const id of ["run-strong","macros","foundation","athleticism","conditioning","gamer-fit","keep-moving"]){
   await p.locator('#resource-options input[value="'+id+'"]').check();
  }
  await p.getByRole("button",{name:"Download selected",exact:true}).click();
  for(const title of resources)await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  check(await p.getByRole("link",{name:"Open Keep Moving",exact:true}).isVisible(),name+" all nine downloaded");
  const cachesBefore=await p.evaluate(async()=>{const list=[];for(const n of await caches.keys()){const c=await caches.open(n);for(const req of await c.keys())list.push(req.url);}return list;});
  check(cachesBefore.every(u=>!u.includes("/milestones/")&&!u.includes("/technical/")&&!u.includes("/private/")&&!u.includes("/paid/")),name+" no training or private cached paths");
  check(await p.evaluate(()=>!!navigator.serviceWorker.controller),name+" actual worker controls downloads");
  // Actual browser offline mode. The verified service worker supplies the selected release.
  await ctx.setOffline(true);
  await p.getByRole("link",{name:"Open Exercise Library",exact:true}).click();
  await p.locator("#search").fill("squat");
  check(await p.locator("article.movement").count()>0,name+" disconnected native catalog search");
  await p.getByRole("link",{name:"Back to downloads",exact:true}).click();
  for(const title of resources.filter(x=>x!=="Exercise Library")){
   await p.getByRole("link",{name:"Open "+title,exact:true}).click();
   await p.locator('[aria-label="App reading mode"]').waitFor();
   check(await p.locator("h1").count()>0,name+"/"+title+" disconnected guide reading");
   check(await p.locator("[data-print-guide]:not([disabled])").count()===0,name+"/"+title+" example remains reading only");
   check(await p.locator('script[src$="/manual-safety.js"],script[src$="/free-guide-education.js"],script[src$="/safety-ledger.js"]').count()===0,name+"/"+title+" no legacy safety controller");
   await p.getByRole("link",{name:"Back to downloads",exact:true}).click();
  }
  await p.getByRole("button",{name:"Remove Mobility",exact:true}).click();
  await p.getByRole("link",{name:"Open Mobility",exact:true}).waitFor({state:"detached"});
  for(const title of resources.filter(x=>x!=="Mobility"))check(await p.getByRole("link",{name:"Open "+title,exact:true}).isVisible(),name+" removal retains "+title);
  // Closing the document and creating a new one must not lose the verified downloads.
  const reopened=await ctx.newPage();
  await reopened.goto(scope+"pilot.html",{waitUntil:"domcontentloaded"});
  for(const title of resources.filter(x=>x!=="Mobility"))await reopened.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  check(await reopened.getByRole("link",{name:"Open Foundation",exact:true}).isVisible(),name+" offline new tab reopens retained resources");
  await reopened.close();
  check(await p.evaluate(()=>Object.keys(localStorage).length===0&&Object.keys(sessionStorage).length===0),name+" no legacy records");
  await ctx.setOffline(false);
  await p.goto(app);await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const after=await p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
  check(JSON.stringify(snapshot)===JSON.stringify(after),name+" downloads never change training authority");
  check(errors.length===0,name+" no page errors "+errors.join(";"));
  await ctx.close();console.log("ASSEMBLED-OFFLINE "+name+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:126,releaseAdmission:false}));assert.equal(checks,126);
