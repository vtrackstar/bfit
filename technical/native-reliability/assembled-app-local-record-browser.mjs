import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
import {readFileSync} from "node:fs";
const base="http://127.0.0.1:8765",url=base+"/app-assembled/app/index.html";
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const p=await ctx.newPage();const errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const btn=n=>p.getByRole("button",{name:n,exact:true});
  const read=()=>p.evaluate(async()=>{const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return inspectFixture(indexedDB);});
  await p.goto(url);await btn("Initialize fictional app records").waitFor();
  check(await p.getByRole("heading",{name:"Start on this device",exact:true}).isVisible(),engine+" clear local setup");
  await btn("Browse educational resources").click();await p.getByRole("link",{name:"Read Mobility",exact:true}).waitFor();
  check((await read()).status==="missing",engine+" reading before setup");
  await btn("Today").click();await btn("Review a previous evidence file").click();await p.locator("input[type=file]").waitFor();
  check((await read()).status==="missing",engine+" evidence review before setup");
  await btn("Today").click();await btn("Initialize fictional app records").waitFor();
  check((await read()).status==="missing",engine+" missing distinct from damaged");
  await btn("More").click();await p.getByText("More record options",{exact:true}).click();await btn("Check browser storage").click();
  await p.locator("#status").filter({hasText:"not a backup or guarantee"}).waitFor();
  check((await read()).status==="missing",engine+" storage health never initializes");
  await btn("Today").click();await btn("Initialize fictional app records").click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const before=await read();
  await btn("More").click();
  const [download]=await Promise.all([p.waitForEvent("download"),btn("Create checked evidence file").click()]);
  const bytes=readFileSync(await download.path());
  check(download.suggestedFilename()==="bfit-fictional-local-evidence-v1.json",engine+" checked evidence file");
  const parsed=JSON.parse(bytes);
  check(parsed.payload.restoreAuthorized===false&&parsed.payload.trainingAuthorized===false,engine+" no authorization implied");
  const input=p.locator('input[type=file]');
  await input.setInputFiles({name:"valid.json",mimeType:"application/json",buffer:bytes});
  await p.locator("#status").filter({hasText:"identical"}).waitFor();
  check(JSON.stringify(await read())===JSON.stringify(before),engine+" identical review read-only");
  const corrupt=Buffer.from(bytes.toString().replace('"revision":0','"revision":1'));
  await input.setInputFiles({name:"corrupt.json",mimeType:"application/json",buffer:corrupt});
  await p.locator("#status").filter({hasText:"could not be verified"}).waitFor();
  check(JSON.stringify(await read())===JSON.stringify(before),engine+" corrupt file leaves history");
  const withHold=await p.evaluate(async()=>{const {mutateFixture,inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");await mutateFixture(indexedDB,{expectedRevision:0,decide:s=>BFitSafetyLedger.createStore(s).report("first-push-up","broad")});return inspectFixture(indexedDB);});
  check(withHold.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:")),engine+" existing hold");
  await input.setInputFiles({name:"older.json",mimeType:"application/json",buffer:bytes});
  await p.locator("#status").filter({hasText:"different"}).waitFor();
  check(JSON.stringify(await read())===JSON.stringify(withHold),engine+" older evidence cannot erase hold");
  const other=await browser.newContext();const q=await other.newPage();await q.goto(url);await q.getByRole("button",{name:"More",exact:true}).click();
  await q.locator('input[type=file]').setInputFiles({name:"valid.json",mimeType:"application/json",buffer:bytes});
  await q.locator("#status").filter({hasText:"destination-missing"}).waitFor();
  check(await q.evaluate(async()=>{const {inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return (await inspectFixture(indexedDB)).status==="missing";}),engine+" empty destination review does not import");
  const staged=await q.evaluate(async raw=>{
   const {reviewBackup,stageBackup}=await import("/app-assembled/runtime/local-record-backup.fixture.mjs");
   const {inspectFixture,mutateFixture,initializeFixture}=await import("/app-assembled/runtime/common-transaction.fixture.mjs");
   const file=new Blob([raw],{type:"application/json"}),r=await reviewBackup(indexedDB,file);
   const rejects=async fn=>{try{await fn();return false;}catch{return true;}};
   const noConsent=await rejects(()=>stageBackup(indexedDB,file,{reviewDigest:r.digest}));
   const wrongDigest=await rejects(()=>stageBackup(indexedDB,file,{confirmed:true,reviewDigest:"0".repeat(64)}));
   const result=await stageBackup(indexedDB,file,{confirmed:true,reviewDigest:r.digest});
   const s=await inspectFixture(indexedDB);
   const replay=await rejects(()=>stageBackup(indexedDB,file,{confirmed:true,reviewDigest:r.digest}));
   const write=await rejects(()=>mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide:()=>({ok:true})}));
   const reset=await rejects(()=>initializeFixture(indexedDB,true,[]));
   return {noConsent,wrongDigest,result,s,replay,write,reset,unchanged:JSON.stringify(s)===JSON.stringify(await inspectFixture(indexedDB))};
  },bytes.toString());
  check(staged.noConsent&&staged.wrongDigest,engine+" staging requires explicit matching review");
  check(staged.result.status==="staged-quarantined"&&!staged.result.trainingAuthorized&&!staged.result.restoreAuthorized,engine+" staging grants no active training");
  check(staged.s.status==="quarantined"&&staged.s.snapshot.revision===parsed.payload.snapshot.revision+1,engine+" atomic quarantine");
  check(JSON.stringify(staged.s.snapshot.rows)===JSON.stringify(parsed.payload.snapshot.rows),engine+" exact rows preserved");
  check(staged.replay&&staged.write&&staged.reset&&staged.unchanged,engine+" no overwrite or resumed mutation");
  await q.reload();await q.getByRole("button",{name:"Today",exact:true}).click();await q.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  check(await q.getByRole("button",{name:"Initialize fictional app records",exact:true}).count()===0,engine+" staged recovery unavailable for training");
  await other.close();
  const adversarial=await p.evaluate(async raw=>{
   const {reviewBackup,stageBackup}=await import("/app-assembled/runtime/local-record-backup.fixture.mjs");
   const {inspectFixture}=await import("/app-assembled/runtime/common-transaction.fixture.mjs");
   const before=await inspectFixture(indexedDB);
   const build=async row=>{const e=JSON.parse(raw);e.payload.snapshot.rows.push(row);e.sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(e.payload)))),x=>x.toString(16).padStart(2,"0")).join("");return new Blob([JSON.stringify(e)]);};
   const id="12345678-1234-1234-1234-123456789abc",key="bfit-fixture-receipt:"+id;
   const rows=[
    ["bfit-workout-v1:fictional-paid-plan","{}"],
    ["bfit-first-pistol-squat-v1","null"],
    [key,JSON.stringify({id:"wrong",action:"{}",revision:1})],
    [key,JSON.stringify({id,action:"{}",revision:1})],
    [key,JSON.stringify({id,action:"null",revision:0})]
   ];
   let refused=0;for(const row of rows){try{await reviewBackup(indexedDB,await build(row));}catch{refused++;}}
   const valid=await reviewBackup(indexedDB,new Blob([raw]));
   return {refused,unchanged:JSON.stringify(before)===JSON.stringify(await inspectFixture(indexedDB)),valid};
  },bytes.toString());
  check(adversarial.refused===5&&adversarial.unchanged,engine+" rehashed malformed and paid evidence refused without writes");
  check(adversarial.valid.completeHistoryProven===false&&adversarial.valid.nativeValidationVerified===false&&adversarial.valid.nativeRecordCount===2,engine+" evidence cannot certify full history or native validation");
  const refused=await p.evaluate(async raw=>{const {reviewBackup,stageBackup}=await import("/app-assembled/runtime/local-record-backup.fixture.mjs");const file=new Blob([raw]),r=await reviewBackup(indexedDB,file);try{await stageBackup(indexedDB,file,{confirmed:true,reviewDigest:r.digest});return false;}catch{return true;}},bytes.toString());
  check(refused&&JSON.stringify(await read())===JSON.stringify(withHold),engine+" existing safety hold cannot be replaced by staging");
  const growth=await p.evaluate(async()=>{
   const {mutateFixture,inspectFixture,inspectShellFixture,exportFixture}=await import("/app-assembled/runtime/common-transaction.fixture.mjs"),out=[];
   for(const target of [100,1000,5000]){
    let s=await inspectFixture(indexedDB),t=performance.now();
    const result=await mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide:store=>{for(let i=0;i<target;i++){const id="00000000-0000-4000-8000-"+i.toString(16).padStart(12,"0"),k="bfit-fixture-receipt:"+id;if(store.getItem(k)===null)store.setItem(k,JSON.stringify({id,action:JSON.stringify({kind:"synthetic-growth",i}),revision:s.snapshot.revision+1}));}return {ok:true};}});
    if(!result.ok)throw Error("Synthetic growth rejected");
    const writeMs=performance.now()-t,times=[];for(let i=0;i<9;i++){t=performance.now();s=await inspectFixture(indexedDB);times.push(performance.now()-t);}
    times.sort((a,b)=>a-b);const e=await exportFixture(indexedDB,true);const projectedTimes=[];let projected;for(let i=0;i<9;i++){t=performance.now();projected=await inspectShellFixture(indexedDB);projectedTimes.push(performance.now()-t);}projectedTimes.sort((a,b)=>a-b);if(projected.status!=="ready"||!projected.projection.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:")))throw Error("Safety projection missing");out.push({target,rows:e.snapshot.rows.length,bytes:new TextEncoder().encode(JSON.stringify(e)).length,writeMs,readMedianMs:times[4],readMaxMs:times[8],projectedRows:projected.projection.rows.length,projectedBytes:new TextEncoder().encode(JSON.stringify(projected.projection)).length,projectedReadMedianMs:projectedTimes[4],projectedReadMaxMs:projectedTimes[8]});
   }return out;
  });
  check(growth.every((x,i)=>x.rows>=x.target&&x.bytes>0&&(i===0||x.bytes>growth[i-1].bytes)),engine+" measured growth baseline");
  check(growth.every(x=>x.projectedRows===3&&x.projectedBytes<x.bytes),engine+" shell excludes receipt payloads without removing hold");
  console.log("LOCAL-GROWTH "+JSON.stringify({engine,scope:"synthetic receipt rows, not workouts or physical device",growth}));
  const blocked=await p.evaluate(async()=>{const {mutateFixture,inspectFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const s=await inspectFixture(indexedDB);await mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide:()=>({ok:false,quarantine:true})});return inspectFixture(indexedDB);});
  check(blocked.status==="quarantined",engine+" quarantine distinguished");
  await btn("Today").click();await btn("Check records again").waitFor();
  check(await btn("Initialize fictional app records").count()===0,engine+" no fresh setup on quarantine");
  check(JSON.stringify(await read())===JSON.stringify(blocked),engine+" quarantined records preserved");
  check(errors.length===0,engine+" no page errors "+errors.join(";"));await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"local data reliability diagnostic",releaseAdmission:false}));
