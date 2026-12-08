import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const origin="https://vtrackstar.github.io",base=origin+"/bfit/app-rehearsal/",root="production-migration-rehearsal";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path).concat(["app/safety-center.html","app/safety-center.mjs","runtime/common-safety-actions.mjs"]));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:800},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const p=u.slice(base.length).split("#")[0];if(!paths.has(p))return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,p))});});
  const app=await ctx.newPage(),s=await ctx.newPage();
  for(const p of [app,s])await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await app.goto(base+"app/index.html");await app.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await app.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await s.goto(base+"app/safety-center.html");await s.getByRole("status").filter({hasText:"No active concern"}).waitFor();
  ck(await s.locator("#source option").count()===18,engine+" every native ledger source");
  await s.locator("#source").selectOption("build-mobility");await s.getByRole("status").filter({hasText:"No active concern"}).waitFor();
  await s.locator("#scope").selectOption("broad");await s.getByRole("button",{name:"Record a concern"}).click();await s.getByRole("status").filter({hasText:"Training paused"}).waitFor();
  const read=()=>app.evaluate(async()=>{const m=await import("../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  const held=await read();ck(held.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:hold:")).length===1,engine+" one canonical broad hold");
  await app.reload();await app.getByText("Training paused — review the originating safety concern.",{exact:true}).first().waitFor();
  ck(await app.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,engine+" all four native guide entries see hold");
  await s.locator("#source").selectOption("first-push-up");await s.getByText("Return must be recorded in the originating guide.",{exact:true}).waitFor();
  ck(await s.getByRole("button",{name:"Record return"}).count()===0,engine+" foreign guide cannot resolve");
  await s.locator("#source").selectOption("build-mobility");await s.getByRole("button",{name:"Record return"}).waitFor();
  for(const c of await s.getByRole("checkbox").all())await c.check();
  await s.getByRole("button",{name:"Record return"}).click();await s.getByRole("status").filter({hasText:"Return not recorded"}).waitFor();
  ck(JSON.stringify(await read())===JSON.stringify(held),engine+" same-day return refused atomically");
  await s.clock.setFixedTime(new Date("2026-12-08T23:00:00Z"));await s.reload();await s.locator("#source").selectOption("build-mobility");await s.getByRole("button",{name:"Record return"}).waitFor();
  for(const c of await s.getByRole("checkbox").all())await c.check();
  await s.getByRole("button",{name:"Record return"}).click();await s.getByRole("status").filter({hasText:"No active concern"}).waitFor();
  const returned=await read();ck(returned.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:hold:")).length===1&&returned.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:return:")).length===1,engine+" immutable hold and later return");
  ck(await s.evaluate(()=>localStorage.length===0),engine+" no legacy write");
  ck(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+" narrow screen");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"shared safety center through same native authority; legacy callers not yet retired",releaseAdmission:false}));assert.equal(checks,24);
