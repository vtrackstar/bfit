import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html",key="bfit-fixture-cutover-baseline-v1";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const a=await ctx.newPage(),w=await ctx.newPage();
  await a.goto(app);await a.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await a.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const invoke=(p,method,options)=>p.evaluate(async({method,options})=>{
   const {createLegacyBaseline}=await import("/technical/native-reliability/legacy-baseline.fixture.mjs");
   return createLegacyBaseline({storage:localStorage,idb:indexedDB})[method](options);
  },{method,options});
  const read=p=>p.evaluate(async()=>{const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return inspectFixture(indexedDB);});
  const initial=await read(a);
  ck((await invoke(a,"establish",{})).status==="review-required",engine+" explicit review required");
  ck((await invoke(a,"establish",{confirmed:true})).status==="baseline-recorded",engine+" baseline recorded atomically");
  const established=await read(a),row=JSON.parse(established.snapshot.rows.find(([k])=>k===key)[1]);
  ck(row.version===1&&/^[a-f0-9]{64}$/.test(row.sha256)&&Object.keys(row).length===2,engine+" only digest stored");
  ck(JSON.stringify(established.snapshot.rows.filter(([k])=>k!==key))===JSON.stringify(initial.snapshot.rows),engine+" native records unchanged");
  ck((await invoke(a,"establish",{confirmed:true})).status==="review-required"&&JSON.stringify(established)===JSON.stringify(await read(a)),engine+" cannot silently reset baseline");
  ck((await invoke(a,"check",{})).status==="unchanged-observation",engine+" existing baseline read from authority");
  const guarded=await a.evaluate(async()=>{
   const {createLegacyBaseline}=await import("/technical/native-reliability/legacy-baseline.fixture.mjs");
   const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const g=createLegacyBaseline({storage:localStorage,idb:indexedDB});
   const start=await inspectFixture(indexedDB);
   const result=await g.guardedMutation({expectedRevision:start.snapshot.revision,decide:s=>({ok:true})});
   const after=await inspectFixture(indexedDB);
   return {result,unchanged:JSON.stringify(start)===JSON.stringify(after)};
  });
  ck(guarded.result.ok===true&&guarded.unchanged&&guarded.result.trainingAuthorized===false,engine+" unchanged native decision stays diagnostic");
  const stale=await a.evaluate(async()=>{
   const {createLegacyBaseline}=await import("/technical/native-reliability/legacy-baseline.fixture.mjs");
   const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const before=await inspectFixture(indexedDB);let called=false;
   const result=await createLegacyBaseline({storage:localStorage,idb:indexedDB}).guardedMutation({expectedRevision:-1,decide:()=>{called=true;throw Error("stale decision executed");}});
   const after=await inspectFixture(indexedDB);
   return {result,called,unchanged:JSON.stringify(before)===JSON.stringify(after),ready:after.status==="ready"};
  });
  ck(stale.result.ok===false&&!stale.called&&stale.unchanged&&stale.ready,engine+" stale revision refused before native decision");
  await a.close();
  await w.goto(base+"/main-source/milestones/first-push-up/index.html");
  await w.evaluate(()=>{const r=BFitSafetyLedger.createStore(localStorage).report("build-mobility","broad");if(!r.ok)throw Error("Synthetic hold failed");});
  const oldRows=await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  const reopened=await ctx.newPage();await reopened.goto(app);
  await reopened.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith("bfit-safety-v1:hold:")));
  const blocked=await reopened.evaluate(async()=>{
   const {createLegacyBaseline}=await import("/technical/native-reliability/legacy-baseline.fixture.mjs");
   const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const before=await inspectFixture(indexedDB);let called=false;
   const result=await createLegacyBaseline({storage:localStorage,idb:indexedDB}).guardedMutation({expectedRevision:before.snapshot.revision,decide:()=>{called=true;return {ok:true};}});
   return {result,called};
  });
  ck(blocked.result.ok===false&&blocked.result.quarantined===true&&!blocked.called,engine+" old-tab hold blocks native decision");
  const held=await read(reopened);
  ck(held.status==="quarantined"&&JSON.stringify(held.snapshot.rows)===JSON.stringify(established.snapshot.rows)&&held.snapshot.revision===established.snapshot.revision+1,engine+" persistent conflict preserves exact authority");
  ck(await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===oldRows,engine+" original safety record untouched");
  await w.evaluate(()=>localStorage.clear());
  await reopened.reload();
  ck((await invoke(reopened,"check",{})).status==="review-required"&&JSON.stringify(await read(reopened))===JSON.stringify(held),engine+" reverting source after detected conflict never clears quarantine");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"durable source baseline rehearsal; no write activation or legacy writer exclusion",releaseAdmission:false}));
assert.equal(checks,36);
