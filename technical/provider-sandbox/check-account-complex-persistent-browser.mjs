// Test-only real Chromium persistent profiles. Static module routing only;
// synthetic journal report, no live account/provider, no production shell.
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {chromium} from "playwright";
import {createHash} from "node:crypto";
const {replayWorkspace}=await import("../advanced-tracking/durable-workspace-replay.fixture.mjs");
const account="22222222-2222-4222-8222-222222222222",subject="11111111-1111-4111-8111-111111111111";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const ws={tenant:"fixture-bfit-personal",subject:"fixture-"+hash(["bfit-workspace-scope-v1",account,0]).slice(0,48),epoch:1},scope={...ws,device:"fixture-browser"};
const date="2027-09-03",history=[];
function seed(type,fields){const command={id:"fixture-seed-"+history.length,epoch:1,expectedVersion:history.length,type,...fields};assert.equal(replayWorkspace({scope:ws,history,command}).status,"fixture-validated");history.push(command);}
seed("setup",{plan:{id:"fixture-plan",label:"Fictional week",mode:"cycle",start:"2027-09-01",end:date,cycles:[]}});
seed("save-day",{date,raw:"Session 1: Strength\nSquat 2x5 @60 kg total"});
seed("review-day",{date,resolutions:[]});
const line=replayWorkspace({scope:ws,history,readDate:date}).day.source.review.candidate.sessions[0].blocks[0].lines[0];
seed("assign-day",{date,confirmed:true,rows:[{draftLineId:line.id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-squat-strength",setType:"working",loadConvention:"total-external"}}]});
const report=replayWorkspace({scope:ws,history,readDate:date}),binding={format:1,packageId:"fixture-day",date,baseVersion:report.version,scopeDigest:hash(["bfit-complex-offline-binding-v1",subject,account]),identityRevision:1,consentRevision:1,epoch:1,prefixDigest:hash([ws,history])};
const dir=mkdtempSync(join(tmpdir(),"bfit-complex-profile-"));
const origin="https://bfit-connected-qa.trainwithbfit.workers.dev";
let ctx;
async function launch(){
 ctx=await chromium.launchPersistentContext(dir,{headless:true,viewport:{width:390,height:844},serviceWorkers:"block"});
 await ctx.route("**/*",r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||u.search)return r.abort();
  if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Private storage rehearsal</title>"});
  if(!/^\/technical\/(?:provider-sandbox|advanced-tracking)\/[a-z0-9.-]+\.mjs$/.test(u.pathname))return r.abort();
  return r.fulfill({contentType:"text/javascript",body:readFileSync(resolve("."+u.pathname))});
 });
 const p=ctx.pages()[0]??await ctx.newPage();await p.goto(origin+"/");return p;
}
async function setup(p){
 await p.evaluate(async s=>{
  const m=await import("/technical/provider-sandbox/.account-complex-offline-store.generated.mjs");
  window.discover=m.discoverAccountComplexOffline;window.storeScope=s;window.createStore=m.createAccountComplexOfflineStore;
  window.store=m.createAccountComplexOfflineStore(s);
  const {createWorkspaceOutbox}=await import("/technical/advanced-tracking/workspace-outbox.fixture.mjs");
  window.online=createWorkspaceOutbox(s);
  window.act=async(type,fields={})=>{const e=await store.read();return store.apply({type,expectedRevision:e.revision,packageId:e.package?.packageId,...fields});};
  window.reject=async fn=>{try{await fn();return false;}catch{return true;}};
 },scope);
}
try{
 let p=await launch();await setup(p);
 assert.equal(await p.evaluate(()=>discover()),null);
 const invalid=await p.evaluate(async ({report,binding})=>reject(()=>act("prepare",{report,sessionIds:report.day.workout.sessions.map(s=>s.id),packageId:binding.packageId,binding:{...binding,baseVersion:0}})),{report,binding});assert(invalid);
 assert.equal(await p.evaluate(()=>discover()),null);
 await p.evaluate(async ({report,binding})=>act("prepare",{report,sessionIds:report.day.workout.sessions.map(s=>s.id),packageId:binding.packageId,binding}),{report,binding});
 assert.deepEqual(await p.evaluate(()=>discover()),{scope,binding});
 assert(await p.evaluate(async()=>{const e=await store.read(),p=e.package;return reject(()=>online.reserve(p.date,{id:"fixture-blocked",type:"pause",date:p.date,epoch:1,expectedVersion:p.baseVersion}));}));
 const other=await ctx.newPage();await other.goto(origin+"/");await setup(other);
 const stale=await other.evaluate(()=>store.read());
 await p.evaluate(async()=>{const e=await store.read(),s=e.package.packets[0];await act("append",{sessionId:s.sessionId,kind:"start",id:"fixture-start",fields:{}});});
 assert(await other.evaluate(async e=>reject(()=>store.apply({type:"pause-day",packageId:e.package.packageId,expectedRevision:e.revision})),stale));
 await p.evaluate(async()=>{const s=(await store.read()).package.packets[0];await act("append",{sessionId:s.sessionId,kind:"record",id:"fixture-rep",fields:{lineId:s.lines[0].id,bout:1,status:"completed",values:{reps:5,load:60,strength_direct_set:1},correctionId:null}});});
 const saved=await p.evaluate(()=>store.read());assert.equal(saved.package.entries.length,2);
 await ctx.close();ctx=null;
 p=await launch();await setup(p);
 assert.deepEqual(await p.evaluate(()=>discover()),{scope,binding});assert.deepEqual(await p.evaluate(()=>store.read()),saved);
 // Attempt a new account on the same browser, without altering the original.
 assert(await p.evaluate(async()=>{const m=await import("/technical/provider-sandbox/.account-complex-offline-store.generated.mjs");return reject(()=>m.createAccountComplexOfflineStore({...window.storeScope,tenant:"fixture-bfit-personal",subject:"fixture-foreign",device:"fixture-browser",epoch:1}).read());}));
 assert.deepEqual(await p.evaluate(()=>store.read()),saved);
 // Drive the existing sync driver using real browser storage and independently
 // replayed synthetic remote history. Deny premature clear, hold on first
 // interrupted receipt, then verify exact replay and atomic removal of index.
 const synced=await p.evaluate(async ({report,binding,history,ws,date})=>{
  const {syncComplexPackage}=await import("/technical/advanced-tracking/complex-offline-sync.fixture.mjs");
  const {replayWorkspace}=await import("/technical/advanced-tracking/durable-workspace-replay.fixture.mjs");
  if(!await reject(()=>act("clear",{report})))throw Error("premature clear");
  const commands=structuredClone(history);let lost=true,writes=0;
  const transport={
   read:async d=>replayWorkspace({scope:ws,history:commands,readDate:d}),
   append:async c=>{
    const receipt={scope:ws,commandId:c.id,version:c.expectedVersion+1};
    if(c.expectedVersion<commands.length){
     if(JSON.stringify(commands[c.expectedVersion])!==JSON.stringify(c))throw Error("different command");
     return {...receipt,status:"replayed"};
    }
    if(c.expectedVersion!==commands.length||replayWorkspace({scope:ws,history:commands,command:c}).status!=="fixture-validated")throw Error("invalid command");
    commands.push(c);writes++;
    if(lost){lost=false;throw Error("synthetic lost receipt");}
    return {...receipt,status:"applied"};
   }
  };
  const first=await syncComplexPackage({store,transport,confirmed:true});
  if(first.status!=="held"||writes!==1||!(await discover())||(await store.read()).package.entries.length!==2)throw Error("lost receipt did not preserve index");
  const last=await syncComplexPackage({store,transport,confirmed:true});
  if(last.status!=="synced"||writes!==2||await discover()!==null||(await store.read()).package!==null)throw Error("sync cleanup failed");
  // The just-recorded day is correctly no longer eligible for a fresh
  // download. Use a separate synthetic pristine report for discard testing.
  await act("prepare",{report,sessionIds:report.day.workout.sessions.map(s=>s.id),packageId:"fixture-next",binding:{...binding,packageId:"fixture-next"}});
  await act("discard-empty",{confirmed:true});
  if(await discover()!==null||(await store.read()).package!==null)throw Error("empty discard cleanup failed");
  await act("prepare",{report,sessionIds:report.day.workout.sessions.map(s=>s.id),packageId:binding.packageId,binding});
  const s=(await store.read()).package.packets[0];
  await act("append",{sessionId:s.sessionId,kind:"start",id:"fixture-orphan-start",fields:{}});
  return {writes,entries:(await store.read()).package.entries.length};
 },{report,binding,history,ws,date});
 assert.deepEqual(synced,{writes:2,entries:1});
 // Delete only the synthetic binding in the test profile to model torn/legacy data;
 // both discovery and direct capture must hold without altering pending commands.
 await p.evaluate(async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open("bfit-workspace-fixture-outbox-v1",1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});try{await new Promise((res,rej)=>{const t=db.transaction("pending","readwrite");t.objectStore("pending").delete("account-complex-download-v1");t.oncomplete=res;t.onabort=()=>rej(t.error);});}finally{db.close();}});
 assert(await p.evaluate(()=>reject(()=>discover())));assert(await p.evaluate(()=>reject(()=>store.read())));
 // New-account prepare must hold in the same transaction even without pointer.
 assert(await p.evaluate(async ({report,binding})=>{
  const foreign={...storeScope,subject:"fixture-foreign"},other=createStore(foreign);
  return reject(()=>other.apply({type:"prepare",expectedRevision:0,packageId:"fixture-foreign-day",binding:{...binding,packageId:"fixture-foreign-day"},report:{...report,scope:{tenant:foreign.tenant,subject:foreign.subject,epoch:foreign.epoch}},sessionIds:report.day.workout.sessions.map(s=>s.id)}));
 },{report,binding}));
 assert(await p.evaluate(()=>reject(()=>discover())));
 console.log("BFIT_ACCOUNT_COMPLEX_ATOMIC_CLEANUP_PASS; real IndexedDB exact replay, verified clear, empty discard and orphaned cross-account prepare held");
 console.log("BFIT_ACCOUNT_COMPLEX_PERSISTENT_BINDING_PASS; real original Chromium profile restart, atomic package and binding, stale tab and online outbox denied, foreign scope and missing pointer held; synthetic report and static route only");
}finally{if(ctx)await ctx.close();rmSync(dir,{recursive:true,force:true});}
