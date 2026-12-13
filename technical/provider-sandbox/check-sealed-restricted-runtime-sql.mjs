// Exact sealed Worker/runtime and real rollback-only PG17 functions.
// Local stdin/stdout test adapter only; no network/provider or deployed driver.
import assert from "node:assert/strict";
import {createInterface} from "node:readline";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
assert.equal(process.env.CI,"true");
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})[Symbol.asyncIterator]();
async function receive(){const v=await lines.next();assert(!v.done);return JSON.parse(v.value);}
const cfg=await receive();
const root=resolve(cfg.root);
const get=(p)=>import(pathToFileURL(resolve(root,p)).href);
const {createRestrictedConnectedRuntime}=await get("runtime/technical/provider-sandbox/customer-restricted-connected-runtime-candidate.mjs");
const {createHostedState}=await get("runtime/technical/provider-sandbox/customer-hosted-state-store.mjs");
const {createRestrictedHost}=await get("host/worker/restricted-host-review.mjs");
const {createConnectedAccountClient}=await get("host/assets/technical/provider-sandbox/connected-account-client.mjs");
const {replayWorkspace:serverReplay}=await get(cfg.server);
const {replayWorkspace}=await get(cfg.browser);
const {readCustomerReceiptScope,createAccountJournalTransport}=await get("host/assets/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs");
const {account,subject,session}=cfg;
let serial=0;
async function ask(data){const id=++serial;process.stdout.write(JSON.stringify({id,...data})+"\n");const r=await receive();assert.equal(r.id,id);if(!r.ok)throw Error("rollback fixture SQL held");if(data.statement?.includes('customer_mixed_review_base('))console.error('mixed-check=base-'+(r.rows[0]?.result?.status==='mixed-review-empty'?200:409));return r.rows;}
const connectLane=async lane=>{await ask({kind:"open",lane});return {postgresSettingsBatch:true,query:(statement,args=[])=>ask({kind:"query",statement,args}),close:()=>ask({kind:"close"})};};
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
const now=Math.floor(Date.now()/1000),claims={sub:subject,session_id:session,iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:now,exp:now+300};
const authorization="Bearer "+Buffer.from(JSON.stringify({alg:"ES256"})).toString("base64url")+"."+Buffer.from(JSON.stringify(claims)).toString("base64url")+".fictional";
const cookie="b".repeat(64),ref=createHash("sha256").update(cookie).digest("hex"),secret="a".repeat(64);
const {vault}=createHostedState({connectLane,key,flowKey});
assert.equal(await vault.create({binding:{ref,account,subject,session,generation:0,issuedAt:now,expiresAt:now+300,localUntil:now+600},authorization,refreshToken:"fixture-refresh-token-only"}),true,"actual encrypted vault insert");
let admitted=true,providerCalls=0;
const never=async()=>{throw Error("not part of control-only rehearsal");};
const options={enabled:true,scope:{subject,account,email:"fixture-customer@example.invalid",disposable:true},admitTrial:async()=>admitted,trialApprovalDigest:"a".repeat(64),secret,connectLane,key,flowKey,publishableKey:"sb_publishable_fixture-only",fetcher:async(url,o)=>{
 assert.equal(url,claims.iss+"/user");assert.equal(o.headers.authorization,authorization);providerCalls++;return Response.json({id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
},createRequestSnapshotReview:never,validateNutritionRow:never,transition:never,replayStrength:never,replayWorkspace:serverReplay};
if(cfg.browserCase){
 const {createRequestSnapshotReview}=await get("runtime/server-review/native/review.mjs");
 const {validateNutritionRow}=await get("runtime/server-review/guest/nutrition/nutrition-authority-bridge.mjs");
 const {transition}=await get("runtime/server-review/guest/nutrition/nutrition-local-adapter.mjs");
 const {replayStrength}=await get("runtime/server-review/replay/strength-replay.mjs");
 Object.assign(options,{createRequestSnapshotReview(at){
  const review=createRequestSnapshotReview(at);
  return {...review,reviewNative:snapshot=>{
   console.error("mixed-check=native-start-100");
   const full=review.reviewNative(snapshot);
   const bad=full.routines.records.some(r=>r.recoveryRequired||!["semantic-checks-passed","absent"].includes(r.status));
   console.error("mixed-check=native-"+(bad?409:200));return full;
  }};
 },validateNutritionRow(key,raw){
  console.error("mixed-check=nutrition-start-100");
  const v=validateNutritionRow(key,raw);console.error("mixed-check=nutrition-"+(JSON.stringify(v)===raw?200:409));return v;
 },transition,replayStrength});
}
let runtime=createRestrictedConnectedRuntime(options);
const origin="https://bfit-connected-qa.trainwithbfit.workers.dev",edge="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-restricted-qa";
const worker=createRestrictedHost((url,o)=>{assert.equal(url,edge);return runtime(new Request(url,{...o,...o.body?{duplex:"half"}:{}}));});
const env={BFIT_RESTRICTED_HOST_PREVIEW:"enabled",BFIT_CONNECTED_PROXY:"enabled",BFIT_PROXY_SECRET:secret,BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fixture-only",ASSETS:{fetch:never}};
const fetcher=(path,o)=>{const headers=new Headers(o.headers);headers.set("origin",origin);headers.set("sec-fetch-site","same-origin");headers.set("cookie","CF_Authorization=fictional; __Host-bfit-customer="+cookie);return worker.fetch(new Request(origin+path,{method:o.method,headers,body:o.body}),env);};
const client=createConnectedAccountClient(fetcher);
const initial=await client.status();assert.equal(initial.status,"account-state");assert.equal(initial.account,account);assert.equal(initial.enabled,true);
assert.deepEqual(await readCustomerReceiptScope({fetcher}),{subject,account});
runtime=createRestrictedConnectedRuntime({...options,trialApprovalDigest:"f".repeat(64)});
assert.equal((await client.status()).status,"unavailable");
assert.equal(await readCustomerReceiptScope({fetcher}),null);
runtime=createRestrictedConnectedRuntime(options);
admitted=false;assert.equal((await client.status()).status,"unavailable");admitted=true;
assert.equal((await client.status()).status,"account-state");
const paused=await client.change("pause",initial,true);assert.equal(paused.status,"account-state");assert.equal(paused.lifecycle,"paused");assert.equal(paused.enabled,false);
assert.deepEqual(await readCustomerReceiptScope({fetcher}),{subject,account});
const resumed=await client.change("resume",paused,true);assert.equal(resumed.status,"account-state");assert.equal(resumed.lifecycle,"active");assert.equal(resumed.enabled,false);
const enabled=await client.change("enable-sync",resumed,true);assert.equal(enabled.enabled,true);assert.equal(enabled.identityRevision,initial.identityRevision+3);
assert.equal(enabled.consentRevision,initial.consentRevision+3);assert.equal(enabled.epoch,initial.epoch+3);
assert.equal((await client.change("pause",initial,true)).status,"unavailable");
assert.equal((await client.status()).identityRevision,enabled.identityRevision);
assert(providerCalls>0);
const post=async payload=>fetcher("/bfit/api/customer-service",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
const read=async()=>{
 const response=await post({operation:"journal-read",account,explicitTraining:true});
 assert.equal(response.status,200);
 const state=await response.json();
 assert.equal(state.status,"journal-verified");assert.equal(state.account,account);
 assert.equal(state.revision,2);assert.equal(state.digest,cfg.head);
 for(const field of ["identityRevision","consentRevision","epoch"])assert.equal(state[field],enabled[field]);
 return state;
};
async function emptyHead(){
const {commands:empty,status,releaseAdmission,...base}=await read();
assert.deepEqual(empty,[]);assert.equal(base.version,0);assert.equal(releaseAdmission,false);
return base;
}
const sha=s=>createHash("sha256").update(s).digest("hex");
let verifiedCommands;
if(cfg.browserCase){
 const {exerciseBrowser}=await import("./check-connected-offline-host-browser.mjs");
 verifiedCommands=await exerciseBrowser(resolve(root,"host"),resolve(root,"runtime"),{
  subject,account,cookie,admit:value=>{admitted=value;},edge:req=>runtime(req),
  seed:async (commands,digest)=>{
   assert.match(digest,/^[a-f0-9]{64}$/);cfg.head=digest;
   const base=await emptyHead();
   assert.equal(commands.length,4);
   const payload={operation:"journal-append",...base,explicitTraining:true,commands};
   const grant=await post({operation:"confirm-training",payload});assert.equal(grant.status,200);
   const response=await post({...payload,confirmation:(await grant.json()).confirmation});
   assert.equal(response.status,200);assert.equal((await response.json()).version,4);
   assert.deepEqual((await read()).commands,commands);
  }
 });
 const fresh=await read();
 assert.equal(fresh.version,11);assert.deepEqual(fresh.commands,verifiedCommands);
}else{
const base=await emptyHead();
// Same reviewed exercise and assignment as the two-disk Deno qualification.
const date="2027-09-01",commands=[];
const log=(type,values)=>commands.push({id:"fixture-command-"+(commands.length+1),epoch:1,expectedVersion:commands.length,type,...values});
log("setup",{plan:{id:"fixture-plan",label:"Synthetic week",mode:"season",start:date,end:"2027-09-28",
 cycles:["preparation","development","taper","competition"].map((name,index)=>({
  id:"fixture-"+name,label:["Preparation","Development","Reduced volume","Competition"][index],kind:"week",
  start:"2027-09-"+String(index*7+1).padStart(2,"0"),end:"2027-09-"+String(index*7+7).padStart(2,"0")}))}});
log("save-day",{date,raw:"Session 1: Strength\nSquat 2x5 @60 kg total\nSession 2: Accessory\nSquat 1x5 @60 kg total"});
log("review-day",{date,resolutions:[]});
const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
const day=()=>replayWorkspace({scope,history:commands,readDate:date}).day;
const draftLines=day().source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
assert.equal(draftLines.length,2);
log("assign-day",{date,rows:draftLines.map(line=>({draftLineId:line.id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,
 setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working",loadConvention:"total-external"}})),confirmed:true});
const [workout]=day().workout.sessions;
log("start",{date,sessionId:workout.id});
log("record",{date,sessionId:workout.id,lineId:workout.lines[0].id,bout:1,status:"completed",values:{reps:5,load:60,strength_direct_set:1},correctionId:null});

const payload={operation:"journal-append",...base,explicitTraining:true,commands:commands.slice(0,5)};
const grant=await post({operation:"confirm-training",payload});
assert.equal(grant.status,200);
const issued=await grant.json();assert.equal(issued.status,"confirmation-ready");
const confirmed={...payload,confirmation:issued.confirmation};
const first=await post(confirmed);assert.equal(first.status,200);assert.equal((await first.json()).version,5);
assert.equal((await post(confirmed)).status,409);
const open=()=>createAccountJournalTransport({scope:{subject,account},explicitTraining:true,replayWorkspace,fetcher});
const writer=await open();
const last=commands.at(-1);
const receipt=await writer.transport.append(last);
assert.deepEqual(receipt,{scope,commandId:last.id,version:6,status:"applied"});
runtime=createRestrictedConnectedRuntime(options);
const restarted=await open();
assert.deepEqual(await restarted.transport.append(last),{...receipt,status:"replayed"});
assert.equal((await restarted.transport.append({...last,values:{...last.values,load:55}})).status,"rejected");
const current=await read();
assert.equal(current.version,6);assert.deepEqual(current.commands,commands);
assert.equal(current.journalDigest,sha(JSON.stringify([scope,commands])));
const archive=await restarted.exportJournal({explicit:true});
assert.deepEqual(archive.commands,commands);assert.equal(archive.journalDigest,current.journalDigest);
verifiedCommands=commands;
}
admitted=false;assert.notEqual((await post({operation:"journal-read",account,explicitTraining:true})).status,200);
process.stdout.write(JSON.stringify({kind:"done",head:cfg.head,commands:verifiedCommands,marker:"BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS",identityRevision:enabled.identityRevision,consentRevision:enabled.consentRevision,epoch:enabled.epoch})+"\n");
