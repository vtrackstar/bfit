import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {renderWebsiteEntry,websiteEntryPaths} from "./website-entry-bridge.mjs";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html",key="bfit-first-pushup-v1";
const entries=websiteEntryPaths(),site=base+entries[0],shared=base+"/app-assembled/milestones/first-push-up/index.html";
let checks=0;const check=(v,m)=>{assert(v,m);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"UTC"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  await ctx.route(base+"/website-entry-preview/**",r=>{
   const p=new URL(r.request().url()).pathname;
   if(!entries.includes(p))return r.fulfill({status:404,body:"Unknown route"});
   return r.fulfill({contentType:"text/html",body:renderWebsiteEntry(p.split("/")[3])});
  });
  const a=await ctx.newPage(),w=await ctx.newPage();
  for(const p of [a,w])await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});
  const read=p=>p.evaluate(async()=>{const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return inspectFixture(indexedDB);});
  await a.goto(app);await a.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await a.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await w.goto(site);
  check(await w.locator("script").count()===0,engine+" website entry has no independent writer");
  await w.getByRole("link",{name:"Open shared training",exact:true}).click();
  await w.locator("#setupForm").waitFor();
  check(w.url().startsWith(shared),engine+" website uses canonical controller");
  await w.locator("#pain").selectOption("no");await w.locator("#height").selectOption("Wall");
  const saved=()=>w.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await w.getByRole("button",{name:"Continue to movement check",exact:true}).click();await saved();
  await w.locator("#checkReps").fill("2");await w.locator("#checkResult").selectOption("manageable");
  await w.getByRole("button",{name:"Record check",exact:true}).click();await saved();
  await w.getByRole("button",{name:"Use this surface",exact:true}).click();await saved();
  await w.locator("#rep1").fill("2");await w.locator("#recovery").selectOption("ready");
  await w.locator('#logForm input[name="effortChoice"][value="manageable"]').check();
  await w.locator('#logForm input[name="logPainChoice"][value="no"]').check();
  await w.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();
  await w.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  const confirmed=await read(w);
  check(JSON.parse(confirmed.snapshot.rows.find(([k])=>k===key)[1]).history.length===1,engine+" workout committed once");
  check(JSON.stringify(confirmed)===JSON.stringify(await read(a)),engine+" app sees identical authority without copying");
  await a.getByRole("button",{name:"Progress",exact:true}).click();
  await a.getByRole("heading",{name:"Progress",exact:true}).waitFor();
  check(await a.getByText("1 recorded session · Native training record available",{exact:true}).count()===1,engine+" app progress reflects website entry workout");
  await a.getByRole("button",{name:"Train",exact:true}).click();
  await a.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();
  await a.getByRole("button",{name:"Recheck my starting point",exact:true}).waitFor();
  check(a.url().startsWith(shared),engine+" app enters same canonical controller");
  await w.goto(site);await w.getByRole("link",{name:"Open shared training",exact:true}).click();
  await w.getByRole("button",{name:"Recheck my starting point",exact:true}).waitFor();
  check(JSON.stringify(confirmed)===JSON.stringify(await read(w)),engine+" return to website entry preserves exact history");
  const conflict=await a.evaluate(async rev=>{
   const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const r=await mutateFixture(indexedDB,{expectedRevision:rev-1,decide:()=>{throw Error("stale action must not execute")}});
   return r;
  },confirmed.snapshot.revision);
  check(!conflict.ok&&!conflict.quarantined&&JSON.stringify(confirmed)===JSON.stringify(await read(a)),engine+" stale revision refuses before mutation");
  check(await a.evaluate(()=>Object.keys(localStorage).length===0)&&await w.evaluate(()=>Object.keys(localStorage).length===0),engine+" no independent legacy writes");
  await a.evaluate(async()=>{
   const {createCutoverMonitor}=await import("/technical/native-reliability/website-cutover-monitor.fixture.mjs");
   window.monitor=createCutoverMonitor({storage:localStorage,idb:indexedDB});
   addEventListener("storage",e=>{void window.monitor.observe(e);});
  });
  // Simulate an older website tab writing a safety event to the old storage
  // boundary after the new authority has committed an actual workout.
  await w.evaluate(()=>{const r=BFitSafetyLedger.createStore(localStorage).report("build-mobility","broad");if(!r.ok)throw Error("Synthetic legacy hold failed");});
  const held=await a.evaluate(()=>window.monitor.check());
  const after=await read(a);
  check(held.confirmed&&held.status==="conflict-quarantined"&&after.status==="quarantined",engine+" detected old writer persists shared quarantine");
  check(after.snapshot.revision===confirmed.snapshot.revision+1&&JSON.stringify(after.snapshot.rows)===JSON.stringify(confirmed.snapshot.rows),engine+" conflict hold retains exact confirmed records and increments revision once");
  const noWrite=await w.evaluate(async rev=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");try{await mutateFixture(indexedDB,{expectedRevision:rev,decide:()=>({ok:true})});return false;}catch{return true;}},after.snapshot.revision);
  check(noWrite&&JSON.stringify(after)===JSON.stringify(await read(w)),engine+" another open controller cannot commit after quarantine");
  await a.goto(app);await a.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  check(await a.getByRole("button",{name:"Initialize fictional app records",exact:true}).count()===0&&JSON.stringify(after)===JSON.stringify(await read(a)),engine+" reload cannot reset durable conflict quarantine");
  check(await w.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith("bfit-safety-v1:hold:"))),engine+" older website safety evidence remains intact");

  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"cooperating website entry preview only; no legacy cutover or production admission",releaseAdmission:false}));
assert.equal(checks,42);
