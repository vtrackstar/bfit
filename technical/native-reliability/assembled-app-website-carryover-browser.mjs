import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html",site=base+"/main-source/milestones/first-push-up/index.html#setup";
let checks=0;const check=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const website=await ctx.newPage(),candidate=await ctx.newPage();
  await website.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await candidate.clock.install({time:new Date("2026-12-07T23:00:00Z")});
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
  await website.evaluate(()=>{
   const r=BFitSafetyLedger.createStore(localStorage).report("build-mobility","broad");
   if(!r.ok)throw Error("Website hold failed");
   localStorage.setItem("bfit-mobility-draft-v1",JSON.stringify({synthetic:true}));
  });
  await candidate.goto(app);
  const capture=()=>website.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  const original=await capture();
  const setup=()=>candidate.evaluate(async()=>{
   const {createWebsiteCarryover}=await import("/technical/native-reliability/website-carryover.fixture.mjs");
   const {reviewNativeSnapshot}=await import("/app-assembled/app/native-recovery-review.mjs");
   if(window.carryoverListener)removeEventListener("storage",window.carryoverListener);
   window.carryover=createWebsiteCarryover({storage:localStorage,idb:indexedDB,reviewNativeSnapshot});
   window.carryoverListener=e=>window.carryover.observe(e);addEventListener("storage",window.carryoverListener);
   return window.carryover.review();
  });
  let r=await setup();
  check(r.status==="ready-for-quarantine-review"&&r.native.guides.find(g=>g.guide==="first-push-up").historyCount===1,name+" website history validated");
  check(r.native.guides.every(g=>g.safety==="held")&&r.otherRecordsRetainedOnWebsite>=1&&!r.trainingAuthorized,name+" foreign broad hold retained and other records excluded");
  const wrong=await candidate.evaluate(()=>window.carryover.stage({confirmed:true,token:"wrong"}));
  check(wrong.status==="review-required",name+" wrong consent token refused");
  await website.evaluate(()=>localStorage.setItem("bfit-mobility-draft-v1",JSON.stringify({synthetic:true,changed:true})));
  // Cross-page storage propagation is asynchronous in some engines. Wait for
  // actual observation, not a sleep or synthetic event, before asserting refusal.
  await candidate.waitForFunction(()=>JSON.parse(localStorage.getItem("bfit-mobility-draft-v1")||"null")?.changed===true);
  const stale=await candidate.evaluate(token=>window.carryover.stage({confirmed:true,token}),r.token);
  check(stale.status==="review-required",name+" stale website review refused");
  await website.evaluate(()=>localStorage.setItem("bfit-mobility-draft-v1",JSON.stringify({synthetic:true})));
  await candidate.waitForFunction(()=>JSON.parse(localStorage.getItem("bfit-mobility-draft-v1")||"null")?.changed!==true);
  check(await capture()===original,name+" original website bytes retained");
  await website.evaluate(()=>localStorage.setItem("bfit-first-pushup-v1","{}"));
  await candidate.waitForFunction(()=>localStorage.getItem("bfit-first-pushup-v1")==="{}");
  check((await setup()).status==="review-required",name+" corrupt native website record rejected");
  await website.evaluate(raw=>localStorage.setItem("bfit-first-pushup-v1",raw),nativeRaw);
  await candidate.waitForFunction(raw=>localStorage.getItem("bfit-first-pushup-v1")===raw,nativeRaw);
  r=await setup();
  const staged=await candidate.evaluate(async token=>{
   const result=await window.carryover.stage({confirmed:true,token});
   const {inspectFixture,mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const s=await inspectFixture(indexedDB);
   let blocked=false;try{await mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide:()=>({ok:true})});}catch{blocked=true;}
   return {result,s,blocked};
  },r.token);
  check(staged.result.status==="staged-quarantined"&&staged.s.status==="quarantined"&&staged.blocked,name+" staged copy cannot train");
  check(staged.s.snapshot.rows.find(([k])=>k==="bfit-first-pushup-v1")[1]===nativeRaw,name+" exact website workout history copied");
  check(staged.s.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:"))&&!staged.s.snapshot.rows.some(([k])=>k==="bfit-mobility-draft-v1"),name+" hold copied but unrelated routine untouched");
  const baseline=JSON.parse(staged.s.snapshot.rows.find(([k])=>k==="bfit-fixture-cutover-baseline-v1")[1]);
  check(baseline.version===1&&baseline.sha256===r.token&&Object.keys(baseline).length===2,name+" reviewed source fingerprint committed atomically with migrated history");
  check(await capture()===original,name+" staging never changes website");
  check((await setup()).status==="review-required",name+" existing destination never replaced");
  await candidate.reload();
  await candidate.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  check(await candidate.getByRole("button",{name:"Initialize fictional app records",exact:true}).count()===0,name+" reload does not activate migrated history");
  const persisted=await candidate.evaluate(async()=>{const m=await import("/technical/native-reliability/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  check(JSON.stringify(persisted)===JSON.stringify(staged.s),name+" interrupted or reloaded migration retains exact staged evidence");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual pinned website workout to quarantined local candidate, no production admission",releaseAdmission:false}));
assert.equal(checks,45);
