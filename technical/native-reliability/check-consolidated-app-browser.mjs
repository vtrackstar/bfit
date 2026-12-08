import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
const names=["Build Your Glutes","Build Your Mobility","Build Your Conditioning","Keep Moving 50+","Weekend Warrior"];
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:740},timezoneId:"America/New_York",reducedMotion:"reduce"});
  const missing=[],external=[];
  await ctx.route("**/*",r=>{const url=r.request().url();if(!url.startsWith(base)){external.push(url);return r.abort();}let p=new URL(url).pathname.slice(new URL(base).pathname.length);if(!paths.has(p)){if(["script","stylesheet","document"].includes(r.request().resourceType()))missing.push(p);return r.abort();}return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,p))});});
  const p=await ctx.newPage(),pageErrors=[];p.on("pageerror",e=>pageErrors.push(e.message));await p.goto(base+"app/index.html");
  await p.getByRole("link",{name:"Review existing training records",exact:true}).waitFor();ck(await p.getByRole("link",{name:"Review existing training records",exact:true}).count()===1,name+" migration available before initialization");
  await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await p.getByRole("button",{name:"Train",exact:true}).click();
  for(const title of names){
   const link=p.getByRole("link",{name:"Open "+title,exact:true});await link.click();
   await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   ck(await p.getByRole("link",{name:"Back to BFit app",exact:true}).isVisible(),name+" "+title+" has app return");
   ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" "+title+" fits 320px viewport");
   await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  }
  await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("link",{name:"Review safety records",exact:true}).click();await p.getByRole("heading",{name:"Training safety records"}).waitFor();
  // The HTML heading is visible before the module populates the selector and reads the ledger.
  await p.getByRole("status").filter({hasText:"No active concern recorded for this guide"}).waitFor();
  ck(await p.locator("#source option").count()===18,name+" common safety center reached with all native sources");
  await p.getByRole("link",{name:"Back to app",exact:true}).click();await p.getByRole("button",{name:"More",exact:true}).click();await p.getByRole("link",{name:"Review existing training records",exact:true}).click();await p.getByRole("heading",{name:"Review existing training"}).waitFor();
  ck(await p.getByRole("link",{name:"Back to BFit app",exact:true}).count()===1,name+" migration navigation");
  ck(missing.length===0,name+" no test-server fallback for document/script/style: "+JSON.stringify(missing));
  ck(await p.evaluate(()=>localStorage.length===0),name+" no competing storage");
  ck(pageErrors.length===0,name+" no uncaught page errors: "+JSON.stringify(pageErrors));
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"isolated consolidated package navigation and narrow viewport; no legacy source fallback",releaseAdmission:false}));assert.equal(checks,48);
