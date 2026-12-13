// Private transport integration rehearsal only. No provider, SQL, host deployment,
// account cache, or real device. Reuse the exact sealed account transport, Worker
// and receiver, and the pinned offline reducer and sync driver.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
assert.equal(process.env.CI,"true");
const [hostRoot,runtimeRoot]=process.argv.slice(2).map(p=>resolve(p));
const pin=JSON.parse(readFileSync("technical/backend/advanced-workout-runtime-manifest.json","utf8"));
assert.equal(pin.sourceCommit,"35793e5feb085106e4875ae6acee93d96a650d5e");assert.equal(pin.productionAdmission,false);
const checked=new Set();
function visit(path){
 if(checked.has(path))return;checked.add(path);
 const raw=readFileSync(path);
 assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),pin.files[path],path);
 for(const m of raw.toString().matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)){
  const next=path.slice(0,path.lastIndexOf("/")+1)+m[1].replace(/^\.\//,"");
  assert(Object.hasOwn(pin.files,next),next);visit(next);
 }
}
for(const m of ["complex-offline-envelope","complex-offline-sync","durable-workspace-replay"])visit("technical/advanced-tracking/"+m+".fixture.mjs");
const {complexEnvelopeTransition}=await import("../advanced-tracking/complex-offline-envelope.fixture.mjs");
const {syncComplexPackage}=await import("../advanced-tracking/complex-offline-sync.fixture.mjs");
const {replayWorkspace}=await import("../advanced-tracking/durable-workspace-replay.fixture.mjs");
const load=(root,p)=>import(pathToFileURL(resolve(root,p)).href);
const {createAccountJournalTransport}=await load(hostRoot,"assets/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs");
const {createRestrictedHost}=await load(hostRoot,"worker/restricted-host-review.mjs");
const {createCustomerProxyReceiver}=await load(runtimeRoot,"technical/provider-sandbox/customer-proxy-receiver.mjs");
const origin="https://bfit-connected-qa.trainwithbfit.workers.dev",edge="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-restricted-qa";
const account="22222222-2222-4222-8222-222222222222",subject="11111111-1111-4111-8111-111111111111";
const scope={subject,account},hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const workspace={tenant:"fixture-bfit-personal",subject:"fixture-"+hash(["bfit-workspace-scope-v1",account,0]).slice(0,48),epoch:1};
const date="2027-09-03",commands=[];
function seed(type,fields){const command={id:"fixture-seed-"+commands.length,epoch:1,expectedVersion:commands.length,type,...fields};const r=replayWorkspace({scope:workspace,history:commands,command});assert.equal(r.status,"fixture-validated",r.reason);commands.push(command);}
seed("setup",{plan:{id:"fixture-plan",label:"Fictional week",mode:"cycle",start:"2027-09-01",end:date,cycles:[]}});
seed("save-day",{date,raw:"Session 1: Jumps\n2 x 3 jumps from 8 steps\nSession 2: Strength\nSquat 2x5 @60 kg total\nSession 3: Run\n3 x (30s hard / 60s walk); omit final recovery"});
seed("review-day",{date,resolutions:[]});
const reviewed=replayWorkspace({scope:workspace,history:commands,readDate:date});
const lines=reviewed.day.source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
const rows=[
 {exercise:"fixture-long-jump",quality:"jump-technique",setup:{event:"long-jump",surface:"fixture-runway",approachSteps:8,measurement:"tape"}},
 {exercise:"fixture-squat",quality:"strength",setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-squat-strength",setType:"working",loadConvention:"total-external"}},
 {exercise:"fixture-run",quality:"conditioning",setup:{surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false}}
];assert.equal(lines.length,rows.length);
seed("assign-day",{date,confirmed:true,rows:rows.map((r,i)=>({...r,draftLineId:lines[i].id,role:"develop",basis:"total",confirmed:true}))});
const start=commands.length,secret="a".repeat(64),session="b".repeat(64);
let connected=true,admitted=true,lose=false,grants=0,writes=0,requests=0,confirmation=null,identityRevision=1,consentRevision=1;
const state=()=>({account,revision:1,digest:"c".repeat(64),identityRevision,consentRevision,epoch:1,version:commands.length,journalDigest:hash([workspace,commands]),commands:structuredClone(commands)});
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
const runtime=async req=>{
 assert.equal(new URL(req.url).origin,origin);
 assert.equal(req.headers.get("cookie"),"__Host-bfit-customer="+session);assert(!req.headers.has("x-bfit-proxy-secret"));requests++;
 if(!admitted)return json({status:"review-required",releaseAdmission:false},503);
 if(new URL(req.url).pathname.endsWith("/receipt-scope"))return json({status:"receipt-scope-verified",scope:{subject,account},releaseAdmission:false});
 const p=await req.json();
 if(p.operation==="journal-read"){assert.equal(p.account,account);assert.equal(p.explicitTraining,true);return json({status:"journal-verified",releaseAdmission:false,...state()});}
 if(p.operation==="confirm-training"){
  const {commands:next,...rest}=p.payload;
  const {commands:_,...expected}=state();
  assert.deepEqual(rest,{operation:"journal-append",...expected,explicitTraining:true});
  assert.equal(next.length,1);
  assert.equal(replayWorkspace({scope:workspace,history:commands,command:next[0]}).status,"fixture-validated");
  confirmation={token:(++grants).toString(16).padStart(64,"0"),payload:p.payload};
  return json({status:"confirmation-ready",confirmation:confirmation.token,releaseAdmission:false});
 }
 if(p.operation==="journal-append"){
  const {confirmation:token,...payload}=p;
  assert(confirmation&&token===confirmation.token);assert.deepEqual(payload,confirmation.payload);
  confirmation=null;commands.push(payload.commands[0]);writes++;
  if(lose){lose=false;return json({status:"review-required",releaseAdmission:false},503);}
  return json({status:"journal-committed",releaseAdmission:false,version:commands.length,journalDigest:hash([workspace,commands])});
 }
 throw Error("unexpected operation");
};
const receiver=createCustomerProxyReceiver({enabled:true,secret,runtime});
const worker=createRestrictedHost((u,o)=>{assert.equal(u,edge);return receiver(new Request(u,{...o,...o.body?{duplex:"half"}:{}}));});
const env={BFIT_RESTRICTED_HOST_PREVIEW:"enabled",BFIT_CONNECTED_PROXY:"enabled",BFIT_PROXY_SECRET:secret,BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fixture-only",ASSETS:{fetch:async()=>{throw Error("unexpected asset");}}};
const fetcher=async(path,opts)=>{
 if(!connected)throw Error("offline");
 const h=new Headers(opts.headers);h.set("origin",origin);h.set("sec-fetch-site","same-origin");h.set("cookie","CF_Authorization=fictional-access; __Host-bfit-customer="+session);
 return worker.fetch(new Request(origin+path,{method:opts.method,headers:h,body:opts.body}),env);
};
const adapter=()=>createAccountJournalTransport({scope,replayWorkspace,explicitTraining:true,fetcher});
const {prepareAccountComplexBinding,resumeAccountComplexBinding}=await import("./account-complex-offline-binding-candidate.mjs");
const options={scope,createTransport:createAccountJournalTransport,replayWorkspace,fetcher,explicit:true};
const downloaded=await prepareAccountComplexBinding({...options,packageId:"fixture-day",date});
assert.equal(downloaded.binding.baseVersion,start);
assert(!JSON.stringify(downloaded.binding).includes(subject)&&!JSON.stringify(downloaded.binding).includes(account));
const originalBinding=JSON.parse(JSON.stringify(downloaded.binding));
let a=await adapter();assert.deepEqual(a.scope,workspace);
const report=downloaded.report;assert.equal(report.version,start);assert.equal(report.day.workout.sessions.length,3);
// Use the exact reducer and sync driver with a serialized test CAS store;
// production IndexedDB/reopen and UI are a separate integration step.
function local(device){const s={...workspace,device};let data=null;const now=Date.now();
 return {read:async()=>complexEnvelopeTransition(s,data,{type:"read"}),apply:async act=>{data=complexEnvelopeTransition(s,data,{...act,now});return structuredClone(data);},snapshot:()=>structuredClone(data),reopen:v=>{data=structuredClone(v);}};
}
const primary=local("fixture-browser"),peer=local("fixture-peer");
for(const store of [primary,peer])await store.apply({type:"prepare",expectedRevision:0,packageId:"fixture-day",report,sessionIds:report.day.workout.sessions.map(s=>s.id)});
const mutate=async(store,kind,sessionId,fields,id)=>{const e=await store.read();return store.apply({type:"append",packageId:e.package.packageId,expectedRevision:e.revision,sessionId,kind,fields,id});};
connected=false;const before=requests;
const [j,l,r]=(await primary.read()).package.packets;
await mutate(primary,"start",j.sessionId,{},"fixture-j-start");
await mutate(primary,"record",j.sessionId,{lineId:j.lines[0].id,bout:1,status:"completed",values:{jump_mark:5.6},correctionId:null},"fixture-j-mark");
await mutate(primary,"close",j.sessionId,{completion:"partial"},"fixture-j-close");
await mutate(primary,"start",l.sessionId,{},"fixture-l-start");
for(let i=1;i<=2;i++)await mutate(primary,"record",l.sessionId,{lineId:l.lines[0].id,bout:i,status:"completed",values:{reps:5,load:59+i,strength_direct_set:1},correctionId:null},"fixture-l-"+i);
await mutate(primary,"close",l.sessionId,{completion:"completed"},"fixture-l-close");
await mutate(primary,"start",r.sessionId,{},"fixture-r-start");
for(let i=1;i<=3;i++)await mutate(primary,"record",r.sessionId,{lineId:r.lines[0].id,bout:i,status:"completed",values:i===3?{elapsed:31}:{elapsed:28+i,rest:62-i},correctionId:null},"fixture-r-"+i);
await mutate(primary,"close",r.sessionId,{completion:"completed"},"fixture-r-close");
await mutate(peer,"start",j.sessionId,{},"fixture-peer-start");
assert.equal(requests,before);assert.equal(writes,0);assert.equal((await primary.read()).package.entries.length,12);
const snapshot=primary.snapshot();primary.reopen(JSON.parse(JSON.stringify(snapshot)));assert.deepEqual(await primary.read(),snapshot);
assert.equal((await syncComplexPackage({store:primary,transport:a.transport,confirmed:false})).status,"review");assert.equal(writes,0);
connected=true;admitted=false;await assert.rejects(adapter);assert.equal(writes,0);
admitted=true;
const resume=(store,binding=originalBinding,extra={})=>store.read().then(envelope=>resumeAccountComplexBinding({...options,...extra,binding,envelope}));
const saved=primary.snapshot();
const noWrites=async(fn)=>{const before=[writes,grants];await assert.rejects(fn);assert.deepEqual([writes,grants],before);assert.deepEqual(primary.snapshot(),saved);};
await noWrites(()=>resume(primary,null));
await noWrites(()=>resume(primary,{...originalBinding,packageId:"fixture-other"}));
await noWrites(()=>resume(primary,originalBinding,{scope:{subject,account:"33333333-3333-4333-8333-333333333333"}}));
await noWrites(()=>resume(primary,originalBinding,{explicit:false}));
consentRevision++;await noWrites(()=>resume(primary));consentRevision--;
identityRevision++;await noWrites(()=>resume(primary));identityRevision--;
const priorCommand=commands[0];commands[0]={...priorCommand,id:"fixture-fork"};await noWrites(()=>resume(primary));commands[0]=priorCommand;
a=await resume(primary);lose=true;
assert.equal((await syncComplexPackage({store:primary,transport:a.transport,confirmed:true})).status,"held");assert.equal(writes,1);assert.equal((await primary.read()).package.receipts.length,0);
const interrupted=primary.snapshot();primary.reopen(interrupted);a=await resume(primary,JSON.parse(JSON.stringify(originalBinding)));
assert.deepEqual(await syncComplexPackage({store:primary,transport:a.transport,confirmed:true}),{status:"synced",accepted:12,version:start+12});
assert.equal(writes,12);assert.equal(grants,12);assert.equal((await primary.read()).package,null);
const latest=await a.transport.read(date);assert.equal(latest.version,start+12);
assert.equal(latest.ledger.attemptHeads.length,6);
assert.deepEqual(latest.ledger.sessions.filter(s=>s.completion!==null).map(s=>s.completion).sort(),["completed","completed","partial"]);
const b=await resume(peer);assert.deepEqual(await syncComplexPackage({store:peer,transport:b.transport,confirmed:true}),{status:"conflict",accepted:0,pending:1});
assert.equal(writes,12);assert.equal((await peer.read()).package.entries.length,1);
console.log("BFIT_EXACT_ACCOUNT_COMPLEX_TRANSPORT_PASS; sealed Worker and receiver plus actual account transport, pinned offline reducers, three sessions, 12 unique commands, lost response, stale peer retained, no provider/SQL/device or offline shell claim");

console.log("BFIT_COMPLEX_OFFLINE_ORIGINAL_FENCE_PASS; serialized binding, wrong account, missing binding, changed consent/identity, divergent prefix denied; exact retry and stale peer preserved");
