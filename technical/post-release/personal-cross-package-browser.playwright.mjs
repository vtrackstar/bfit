// Exact sealed packages, disposable same-origin browser profile, intercepted
// GET only. Real IndexedDB persistence; no provider traffic or service-worker
// migration claim. The reference is not a deployment/rollback package.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write} from "node:fs";
import {resolve,join,sep} from "node:path";
import {chromium,webkit} from "playwright";
const root=resolve(process.argv[2]??"artifacts/personal-combined-review");
const review=JSON.parse(read(join(root,"review.json")));
const pin=JSON.parse(read(new URL("./verified-reference-v22.json",import.meta.url)));
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(review.parentSeal,pin.seal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);
function verified(name,seal,count){
 const dir=join(root,name),raw=read(join(dir,"app/package-inventory.json")),inv=JSON.parse(raw);
 assert.equal(hash(raw),seal);assert.equal(inv.entries.length,count);assert.equal(inv.releaseAdmission,false);
 const files=new Map([["app/package-inventory.json",raw]]);
 for(const e of inv.entries){const p=resolve(dir,e.path);assert(p.startsWith(dir+sep)&&!files.has(e.path));const b=read(p);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256,e.path);files.set(e.path,b);}
 return files;
}
const normal=verified("normal",review.candidateSeal,review.files),reference=verified("reference-v22",pin.seal,pin.files);
const engine=process.env.BFIT_IMPORT_BROWSER??"chromium";assert(["chromium","webkit"].includes(engine));
const origin="https://bfit-app.trainwithbfit.workers.dev",base="/bfit/app/";
let selected=normal,blocked=[],errors=[];
const browser=await (engine==="webkit"?webkit:chromium).launch({headless:true});
const context=await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844}});
await context.route("**/*",async route=>{
 const u=new URL(route.request().url());
 if(u.origin!==origin||!u.pathname.startsWith(base)||route.request().method()!=="GET"){blocked.push(u.pathname);return route.abort();}
 const p=u.pathname.slice(base.length),b=selected.get(p);
 if(!b)return route.fulfill({status:404,body:"Not found"});
 const type=({html:"text/html",mjs:"text/javascript",js:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp"})[p.split(".").pop()]??"application/octet-stream";
 await route.fulfill({status:200,contentType:type,headers:{"Cache-Control":"no-store"},body:b});
});
const page=await context.newPage();page.setDefaultTimeout(20000);page.on("pageerror",e=>errors.push(String(e)));
const load=async files=>{
 selected=files;
 // Fresh document prevents module reuse across package boundaries.
 const response=await page.goto(origin+base+"app/programs.html",{waitUntil:"domcontentloaded"});assert.equal(response.status(),200);
};
const readback=()=>page.evaluate(async()=>{
 const a=await import("/bfit/app/runtime/guest-record-authority.mjs");
 const state=await a.inspectAuthority(indexedDB);assertReady(state);
 return state.snapshot;
 function assertReady(v){if(v.status!=="ready")throw Error("Authority not ready: "+v.status);}
});
async function exercise(action,args={}){
 return page.evaluate(async({action,args})=>{
  const base="/bfit/app/shared/workout-import/";
  const a=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const {createPersonalLocalStore}=await import(base+"personal-store-adapter-candidate.mjs");
  const r=await import(base+"personal-engine-runner-candidate.mjs");
  const store=createPersonalLocalStore({inspectAuthority:a.inspectGuestAuthority,mutateAuthority:a.mutateGuestAuthority});
  const idFactory=()=>crypto.randomUUID();
  const stamp=()=>new Date().toISOString();
  const snapshot=async()=>{const s=await store.read(indexedDB);if(s.status!=="ready")throw Error("Store not ready: "+s.status);return s;};
  let s=await snapshot();
  if(action==="create"){
   const {createManualGroupingCandidate}=await import(base+"manual-grouping-candidate.mjs");
   const {createPersonalProgramRecord}=await import(base+"personal-records-candidate.mjs");
   const reviewed=createManualGroupingCandidate(args.input,args.groups,args.custom);
   if(reviewed.status!=="REVIEW_REQUIRED")throw Error(reviewed.reason);
   const program=createPersonalProgramRecord(reviewed,{name:args.input.name,createdAt:stamp(),idFactory,executionMetricBySourceRow:reviewed.executionMetricBySourceRow});
   const saved=await store.saveProgram(indexedDB,program,{expectedRevision:s.revision});if(!saved.ok)throw Error(saved.error);
   s=await snapshot();
   const run=await r.startPersonalEngineSession({store,idb:indexedDB,programId:program.id,sessionId:program.sessions[0].id,idFactory,startedAt:stamp()});
   return {programId:program.id,sessionId:program.sessions[0].id,queue:run.queue,attemptId:run.attemptId};
  }
  const run=await r.restorePersonalEngineSession({store,idb:indexedDB,programId:args.programId,sessionId:args.sessionId});
  const before=run.state.activeIndex;
  const actual=item=>{
   if(item.measure==="distance-and-time")return {distance:{value:19,unit:item.target.distance.unit},time:{value:4.2,unit:item.target.time.unit}};
   const t=item.target,v={value:Array.isArray(t)?t[0]:typeof t==="number"?t:t.value};
   if(t?.unit)v.unit=t.unit;if(item.prescribedLoad)v.load=item.prescribedLoad;return v;
  };
  if(action==="skip")await r.skipPersonalEngineWorkItem(run,"Synthetic equipment unavailable",{recordedAt:stamp()});
  else if(action==="record")for(let i=0;i<args.count;i++)await r.recordPersonalEngineResult(run,actual(run.queue.items[run.state.activeIndex]),{recordedAt:stamp()});
  return {before,after:run.state.activeIndex,queue:run.queue,status:run.state.status,attemptId:run.attemptId};
 },{action,args});
}
const input={name:"Synthetic mixed browser recovery",workoutType:"mixed",movements:[
 {name:"Goblet Squat",metric:"loaded-repetitions",sets:3,reps:5,load:30,unit:"lb",restSeconds:60},
 {name:"Row",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Push-up",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Jump",metric:"contacts",sets:2,contacts:4,restSeconds:60},
 {name:"Plank",metric:"hold",sets:2,seconds:30,restSeconds:40},
 {name:"Sprint",metric:"sprint-distance-time",sets:2,distance:20,distanceUnit:"m",seconds:4,restSeconds:120},
 {name:"Easy run",metric:"run-time",sets:1,seconds:300}
]};
const groups=[{type:"superset",members:[1,2],rounds:2,transitionSeconds:10,roundRestSeconds:90,finalRestSeconds:30},{type:"circuit",members:[3,4,5],rounds:2,transitionSeconds:15,roundRestSeconds:120,finalRestSeconds:0}];
const custom=[{movementIndex:0,sets:[{type:"warm-up",reps:10,load:10,unit:"lb",restSeconds:30},{type:"working",repsRange:[5,8],load:30,unit:"lb",restSeconds:120,rpe:8},{type:"drop",reps:8,load:20,unit:"lb",restSeconds:0}]}];
try{
 await load(normal);
 const admitted=await page.evaluate(async()=> (await import("/bfit/app/runtime/guest-record-authority.mjs")).admitFreshFixture(indexedDB));
 assert.equal(admitted.status,"fresh-guest-ready");await load(normal);
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
 const started=await exercise("create",{input,groups,custom});
 assert.equal(started.queue.items.length,14);
 const ids={programId:started.programId,sessionId:started.sessionId};
 const partial=await exercise("record",{...ids,count:4});assert.equal(partial.after,4);
 const before=await readback();
 await load(reference);
 const resumed=await exercise("inspect",ids);assert.equal(resumed.before,4);assert.deepEqual(resumed.queue,started.queue);assert.equal(resumed.attemptId,started.attemptId);assert.deepEqual(await readback(),before);
 const skipped=await exercise("skip",ids);assert.equal(skipped.after,5);
 const referenceSaved=await readback();assert(referenceSaved.revision>before.revision);
 await load(normal);
 const back=await exercise("inspect",ids);assert.equal(back.before,5);assert.deepEqual(back.queue,started.queue);assert.deepEqual(await readback(),referenceSaved);
 const finished=await exercise("record",{...ids,count:9});assert.equal(finished.status,"completed");
 const final=await readback(),rows=new Map(final.rows),history=JSON.parse(rows.get("bfit-personal-session-history-v1")),attempt=history.attempts.find(x=>x.id===started.attemptId);
 assert.equal(attempt.status,"completed-with-skips");assert.equal(attempt.engineEntries.length,14);assert.equal(attempt.engineEntries.filter(e=>e.status==="skipped").length,1);
 assert.equal(rows.get("bfit-personal-programs-v1"),new Map(before.rows).get("bfit-personal-programs-v1"));
 await load(reference);assert.deepEqual(await readback(),final);
 await load(normal);assert.deepEqual(await readback(),final);
 assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
 const report={engine,candidateSeal:review.candidateSeal,referenceSeal:pin.seal,workItems:14,completed:13,skipped:1,realIndexedDB:true,referenceResume:true,candidateResume:true,programPreserved:true,serviceWorkerMigrationQualified:false,releaseAdmission:false,deploy:false};
 write(join(root,"browser-record-compatibility-"+engine+".json"),JSON.stringify(report,null,2)+"\n");
 console.log("BFIT_PERSONAL_CROSS_PACKAGE_BROWSER_PASS "+JSON.stringify(report));
}finally{await context.close();await browser.close();}
