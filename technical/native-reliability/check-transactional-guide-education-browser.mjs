import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-guide-education-rehearsal",app="production-migration-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const entries=JSON.parse(readFileSync(root+"/entries.json","utf8"));
const overlay=new Set(entries.map(e=>e.path).concat("shared/transactional-free-guide-education.mjs"));
const appPaths=new Set(JSON.parse(readFileSync(app+"/app/package-inventory.json","utf8")).entries.map(e=>e.path).concat("runtime/common-safety-actions.mjs"));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const path=new URL(u).pathname.slice(new URL(base).pathname.length);
   const dir=overlay.has(path)?root:appPaths.has(path)?app:main.has(path)? "main-source":null;
   if(!dir)return r.abort();return r.fulfill({contentType:path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(dir,path))});
  });
  const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(base+"app/index.html");
  await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  for(const e of entries){await p.goto(base+e.path+"#book-safety");await p.locator("#manual-safety").getByLabel("Report a safety concern").waitFor();ck(await p.locator('script[data-bfit-transactional-safety]').getAttribute("data-safety-source")===e.source,engine+" actual guide "+e.path);}
  await p.goto(base+"guides/mobility/example-week.html"+"#book-safety");await p.locator("#manual-safety").getByLabel("Report a safety concern").selectOption("unsure");await p.locator("#manual-safety").getByRole("status").filter({hasText:"Your training is paused"}).waitFor();
  ck(await p.locator("html").getAttribute("data-example-safety")==="paused",engine+" actual educational report pauses practice");
  ck(await p.evaluate(()=>localStorage.length===0),engine+" no legacy writes");
  await p.goto(base+"guides/conditioning/example-week.html"+"#book-safety");await p.getByText("A concern from another guide remains active.",{exact:false}).first().waitFor();
  ck(await p.locator("#manual-safety").getByRole("button",{name:"Record my return after getting advice"}).count()===0,engine+" foreign return denied");
  await p.goto(base+"app/index.html");await p.getByText("Training paused — review the originating safety concern.",{exact:true}).first().waitFor();
  ck(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,engine+" native controllers see same hold");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,pages:entries.length,scope:"actual educational guide controls using common safety transactions",releaseAdmission:false}));assert.equal(checks,3*(entries.length+4));
