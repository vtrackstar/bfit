// Shared-safety/reference journey against exact sealed bytes, no live navigation.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
const reading=JSON.parse(readFileSync(root+"/app/reading-manifest.json","utf8"));
const engines={chromium,firefox,webkit};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [engine,launcher] of Object.entries(engines)){
 const browser=await launcher.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
  const unexpected=[],errors=[];
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());
   if(!u.href.startsWith(base)){unexpected.push("external "+u.origin+u.pathname);return r.abort();}
   const p=u.pathname.slice(new URL(base).pathname.length).replace(/\/$/,"/index.html");
   if(!paths.has(p)){unexpected.push("missing "+p);return r.abort();}
   return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(root,p))});
  });
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
  await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const read=()=>p.evaluate(async()=>(await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB));
  const initial=await read();
  await p.goto(base+"app/safety-center.html");await p.getByRole("status").filter({hasText:"No active concern"}).waitFor();
  await p.locator("#source").selectOption("build-mobility");await p.getByRole("status").filter({hasText:"No active concern"}).waitFor();
  await p.locator("#scope").selectOption("broad");await p.getByRole("button",{name:"Record a concern"}).click();await p.getByRole("status").filter({hasText:"Training paused"}).waitFor();
  const held=await read();
  ck(held.snapshot.revision>initial.snapshot.revision&&held.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:hold:")).length===1,engine+" confirmed shared hold");
  for(const item of reading){
   await p.goto(base+"app/index.html#learn");
   const link=p.getByRole("link",{name:"Read "+item.title,exact:true});await link.waitFor();await link.click();
   await p.waitForLoadState("networkidle");
   ck(new URL(p.url()).pathname===new URL(base+item.path).pathname,engine+" learning route "+item.path);
   ck(JSON.stringify(await read())===JSON.stringify(held),engine+" learning leaves authority and hold unchanged "+item.path);
   ck(await p.evaluate(()=>localStorage.length===0),engine+" no independent legacy store "+item.path);
  }
  // Follow one real guide-to-exercise link, including its dynamic return context.
  await p.goto(base+"guides/mobility/example-week.html");
  const exercise=p.locator('a[href*="#BFIT-00126"]').first();
  // Some book chapters are collapsed at entry; reveal the authored chapter by its own hash.
  const chapter=await exercise.evaluate(a=>a.closest("[data-book-chapter]")?.id??null);
  if(chapter)await p.evaluate(id=>{location.hash=id;},chapter);
  await exercise.click();
  await p.locator("#BFIT-00126").waitFor();
  ck(new URL(p.url()).hash==="#BFIT-00126",engine+" precise exercise identity");
  const back=p.getByRole("link",{name:"Return to Mobility Guide",exact:true});await back.waitFor();await back.click();
  ck(new URL(p.url()).pathname.endsWith("/guides/mobility/example-week.html"),engine+" return to originating learning guide");
  ck(JSON.stringify(await read())===JSON.stringify(held),engine+" exercise navigation cannot clear training hold");
  ck(unexpected.length===0,engine+" no unapproved resource requests "+JSON.stringify(unexpected));
  ck(errors.length===0,engine+" no uncaught page errors "+JSON.stringify(errors));
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,readingPages:reading.length,scope:"sealed learning, exercise return and shared hold across three browser engines; no real device or clinical validation",releaseAdmission:false}));
