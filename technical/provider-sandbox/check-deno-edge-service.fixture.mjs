// Real locked driver, four restricted logins, sealed native browser sources.
// Disposable CI only, never connects to provider or accepts production data.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";



import {createCustomerSessionResolver} from "./customer-session-resolver-candidate.mjs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerRuntime} from "./customer-runtime-composition.mjs";
import {createPrivatePartitionExportService} from "./customer-partition-export-service-candidate.mjs";
import {createHostedState} from "./customer-hosted-state-store.mjs";
import {createCustomerDenoDriver} from "./customer-deno-driver-candidate.mjs";
import process from "node:process";
import {Buffer} from "node:buffer";
import {createEstablishedSignIn} from "./customer-established-signin-candidate.mjs";

import {createCustomerEdgeTransactions} from "./customer-edge-transaction-candidate.mjs";
import {createCustomerEdgeService} from "./customer-edge-service-candidate.mjs";
import {createCustomerEdgeHttp} from "./customer-edge-http-candidate.mjs";
import {reviewCustomerNativeSource} from "./customer-native-source-subset-review.mjs";
import {reviewMilestoneTransition} from "../app-integration/milestone-transition-review.fixture.mjs";
import {createDisposableMixedReview} from "./customer-disposable-mixed-review-candidate.mjs";
import {createMixedLinkReview} from "./customer-mixed-link-review.mjs";
import {mixedGuestSourceDigest} from "./customer-mixed-guest-source-review.mjs";
import {reviewRecurringMixedHistory} from "./customer-mixed-history-review.mjs";
import {sha,strict} from "./customer-edge-native-replay.mjs";
assert.equal(process.env.CI,"true");
assert.equal(process.env.BFIT_CUSTOMER_SUBSET_SQL,"1");
console.error("fixture-stage=start");
const {packet,claims,passwords}=JSON.parse(readFileSync(0,"utf8"));
const root=process.env.RUNNER_TEMP;
const {createRequestSnapshotReview}=await import(pathToFileURL(join(root,"bfit-request-clock-native-review-candidate","review.mjs")).href);
const {replayStrength}=await import(pathToFileURL(join(root,"bfit-portable-increment-replay-candidate","strength-replay.mjs")).href);
const ca=readFileSync(join(root,"bfit-subset-tls","root.crt"),"utf8");
const names={control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login",state:"bfit_customer_state_login"};
const project="plymigufepnnlzgybpuh";
const lanes=[];
const FixtureClient=class extends Client{
 constructor(options){
  const lane=Object.keys(names).find(k=>options.user===names[k]+"."+project);
  assert(lane);lanes.push(lane);
  super({...options,hostname:"bfit-db-fixture.test",port:5432,database:"bfit_synthetic",user:lane==="state"?"bfit_customer_state_login":"bfit_lane_fixture_"+lane});
 }
};
// Live Chromium makes repeated foreground checks on the same disposable
// logins. Reuse at most one clean TLS connection per role within this process.
// Leave the standalone cold-connection and concurrent export paths unchanged.
const idle=new Map();
class BrowserClient {
 constructor(options){
  this.lane=Object.keys(names).find(k=>options.user===names[k]+"."+project);
  assert(this.lane);
  this.options=options;
 }
 async connect(){
  if(idle.has(this.lane)){
   this.db=idle.get(this.lane);
   idle.delete(this.lane);
   lanes.push(this.lane);
  }else{
   this.db=new FixtureClient(this.options);
   await this.db.connect();
  }
 }
 async queryObject(q){
  try{return await this.db.queryObject(q);}
  catch(e){this.failed=true;throw e;}
 }
 async end(){
  const db=this.db;this.db=null;
  if(!db)return;
  if(!this.failed&&!idle.has(this.lane)){
   try{
    // DISCARD ALL also refuses to run inside a transaction.
    await db.queryArray("DISCARD ALL");
    if(!idle.has(this.lane)){idle.set(this.lane,db);return;}
   }catch{ /* never reuse an unclean connection */ }
  }
  await db.end();
 }
}
const browserLive=process.env.BFIT_BROWSER_RECEIPT_LIVE_FIXTURE==="1";
let browserPhase=browserLive&&packet.populated!==true;
const closeBrowserConnections=async()=>{
 browserPhase=false;
 const clients=[...idle.values()];idle.clear();
 await Promise.all(clients.map(client=>client.end()));
};
const connect=createCustomerDenoDriver({enabled:true,Client:class {
 constructor(options){return browserPhase?new BrowserClient(options):new FixtureClient(options);}
},readLane:lane=>({host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:names[lane]+"."+project,password:passwords[lane],ca})});
const transactions=createCustomerEdgeTransactions({enabled:true,connectLane:connect});
const hold={status:"review-required",releaseAdmission:false};
let cookie=null,ref=null,account=null,at=packet.fixtureClock,sessionLive=true;
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
const {vault,confirmations,flows}=createHostedState({connectLane:connect,key,flowKey});
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const authorization="Bearer "+enc({alg:"ES256"})+"."+enc(claims)+".fictional";
let providerCalls=0,liveChecks=0;
const resolver=createCustomerSessionResolver({enabled:true,vault,publishableKey:"sb_publishable_fixture-only",
 fetcher:async(url,opts)=>{
  assert.equal(url,"https://plymigufepnnlzgybpuh.supabase.co/auth/v1/user");
  assert.equal(opts.headers.authorization,authorization);providerCalls++;
  return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 },
 verifyLive:async(b,c)=>{
  liveChecks++;
  const v=await transactions.control({claims:c,name:"control",args:[b.account,"inspect",null,null,null,false]});
  return v.status==="account-state"&&["active","paused"].includes(v.lifecycle);
 }
});
const source=async(who,body)=>reviewCustomerNativeSource({subject:who,snapshot:strict(body),reviewNative:createRequestSnapshotReview(at).reviewNative});
const reviewTransition=async(e,body)=>{
 const v=strict(e),proof=await source(claims.sub,body);
 if(v.operation!=="increment"||!["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(v.key)||proof.nextRaw!==v.nextRaw||proof.sourceDigest!==v.sourceDigest)return false;
 const prior=new Map(strict(v.priorRaw)).get(v.key),next=new Map(strict(v.nextRaw)).get(v.key);
 const r=await reviewMilestoneTransition({key:v.key,prior,next,replayNative:({prior,entry})=>replayStrength(v.key,prior,entry,at),fictional:true});
 return r.status==="milestone-transition-reviewed";
};
const service=createCustomerEdgeService({enabled:true,transactions,resolveSession:async token=>token===ref&&sessionLive?await resolver(token):null,consumeConfirmation:confirmations.consume,reviewNative:source,reviewTransition});
const http=createCustomerEdgeHttp({enabled:true,service});
const origin="https://bfit-app.trainwithbfit.workers.dev";
const call=async p=>{
 const body=JSON.stringify(p);
 const response=await http(new Request(origin+"/bfit/api/customer-service",{method:"POST",headers:{"origin":origin,"sec-fetch-site":"same-origin","content-type":"application/json","cookie":"__Host-bfit-customer="+cookie},body}));
 assert([200,409].includes(response.status));assert.equal(response.headers.get("cache-control"),"private, no-store");assert.equal(response.headers.get("set-cookie"),null);
 const v=await response.json();assert.equal(response.status,v.status==="review-required"?409:200);return v;
};
const confirm=async p=>{const ticket=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:p.operation,requestDigest:await sha(JSON.stringify(p))},{explicit:true});assert(ticket);return {...p,confirmation:ticket};};
assert.equal(await flows.begin({kind:"first-enrollment"}),null);
const populated=packet.populated===true;
const flow=await flows.begin({explicit:true,kind:populated?"established-sign-in":"first-enrollment"});assert(flow);
const flowRef=flow.state,browserProof=flow.cookie.split(";")[0].split("=")[1],code=crypto.randomUUID();
const reopened=createHostedState({connectLane:connect,key,flowKey}).flows;
assert.equal(await reopened.consume(flowRef,"f".repeat(64)),null);
let enrolled=null;
const createSignin=(flow,code,authorization)=>createEstablishedSignIn({enabled:true,publishableKey:"sb_publishable_fixture-only",vault,
 consumeFlow:reopened.consume,allowFirstEnrollment:true,
 enrollFirst:async c=>{enrolled=await transactions.control({claims:c,name:"enroll",args:[true]});return enrolled.status==="account-ready"?enrolled.accountId:null;},
 accountForSubject:async c=>{const r=await transactions.control({claims:c,name:"own-account",args:[]});return r.status==="own-account-verified"?r.accountId:null;},
 verifyLive:async(b,c)=>{const r=await transactions.control({claims:c,name:"control",args:[b.account,"inspect",null,null,null,false]});return r.status==="account-state"&&["active","paused"].includes(r.lifecycle);},
 fetcher:async(url,opts)=>{
  if(url.endsWith("?grant_type=pkce")){
   const p=JSON.parse(opts.body);assert.equal(p.auth_code,code);
   const challenge=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(p.code_verifier))).toString("base64url");assert.equal(challenge,flow.challenge);
   return new Response(JSON.stringify({access_token:authorization.slice(7),refresh_token:"fixture-direct-session-refresh-only",token_type:"bearer",user:{id:claims.sub}}),{headers:{"content-type":"application/json"}});
  }
  assert.equal(url,claims.iss+"/user");assert.equal(opts.headers.authorization,authorization);
  return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 }});
const signin=createSignin(flow,code,authorization);
console.error("fixture-stage=signin");
const signed=await signin({code,flowRef,browserProof});assert(signed);
if(populated){
 assert.equal(enrolled,null);
 account=packet.account;
}else{
 assert.equal(enrolled.status,"account-ready");account=enrolled.accountId;
}
cookie=signed.cookie.split(";")[0].split("=")[1];ref=await sha(cookie);
assert.equal(await signin({code,flowRef,browserProof}),null);
assert.deepEqual(await resolver(ref),{account,claims});
assert.equal((await vault.binding(ref)).account,account);
// Competing transactions must not both consume the same export permission.
const exportRequest={operation:"current-training-export",account,explicit:true};
const runtimeOptions={enabled:true,connectLane:connect,key,flowKey,publishableKey:"sb_publishable_fixture-only",
 allowTrainingWrites:false,allowProviderCreation:false,allowFirstEnrollment:false,
 admit:async()=>true,admitSubject:async sub=>sub===claims.sub,reviewNative:source,reviewTransition,
 fetcher:async(url,opts)=>{
  assert.equal(url,claims.iss+"/user");assert.equal(opts.headers.authorization,authorization);
  return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 }};
const exportRuntime=createCustomerRuntime({...runtimeOptions,allowAccountExport:true,createPartitionExport:createPrivatePartitionExportService});
const runtimePost=(payload,handler=exportRuntime,path="customer-auth/confirm-export")=>handler(new Request(origin+"/bfit/api/"+path,{
 method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:"__Host-bfit-customer="+cookie},body:JSON.stringify(payload)}));
assert.equal((await runtimePost(exportRequest,createCustomerRuntime(runtimeOptions))).status,503);
assert.equal((await runtimePost({...exportRequest,claims})).status,503);
assert.equal((await runtimePost({operation:"inspect",account},exportRuntime,"customer-service")).status,409);
let bridgeExpected=null,bridgeForward=null,bridgeScope=null,bridgeCalls=0;
const scopeRequest=(runtime,sessionCookie)=>runtime(new Request(origin+"/bfit/api/customer-auth/receipt-scope",{
 method:"POST",headers:{origin,"sec-fetch-site":"same-origin",cookie:sessionCookie}}));
const ownScope=()=>scopeRequest(createCustomerRuntime({...runtimeOptions,allowReceiptRecovery:true}),"__Host-bfit-customer="+cookie);
const bridge=browserLive?Deno.serve({hostname:"127.0.0.1",port:0,onListen:()=>{}},async req=>{
 const u=new URL(req.url);
 if(u.search||u.hostname!=="127.0.0.1")return new Response(null,{status:404});
 if(req.method==="GET"&&(populated||u.pathname.startsWith("/technical/")||u.pathname==="/bfit/app/app/account.html")){
  if(!["/bfit/app/app/account.html","/technical/ux-launch-audit/connected-account-entry.mjs",
     "/technical/provider-sandbox/customer-browser-receipt-outbox-candidate.mjs"].includes(u.pathname))return new Response(null,{status:404});
  return new Response(readFileSync(join(root,"bfit-private-connected/private-overlay",u.pathname.slice(1))),
   {headers:{"content-type":u.pathname.endsWith(".html")?"text/html; charset=utf-8":"text/javascript","cache-control":"private, no-store"}});
 }
 if(req.method==="GET"&&u.pathname==="/")return new Response("<!doctype html><title>Disposable receipt qualification</title>",{headers:{"content-type":"text/html","cache-control":"no-store"}});
 if(req.method==="GET"&&u.pathname==="/module.mjs")return new Response(readFileSync(new URL("./customer-browser-receipt-outbox-candidate.mjs",import.meta.url)),{headers:{"content-type":"text/javascript","cache-control":"no-store"}});
 if(req.method==="POST"&&u.pathname==="/bfit/api/customer-auth/receipt-scope"&&req.headers.get("origin")===u.origin&&bridgeScope){
  const resolveScope=bridgeScope;
  // Deno.serve can expose an empty POST as a stream. Require immediate EOF,
  // never buffer a payload or trust a declared length as proof of absence.
  if(req.body!==null){
   const reader=req.body.getReader();
   let timer,empty=false;
   try{
    empty=await Promise.race([
     reader.read().then(chunk=>chunk.done===true),
     new Promise(resolve=>{timer=setTimeout(()=>resolve(false),2000);})
    ]);
   }catch{empty=false;}
   finally{
    clearTimeout(timer);
    if(!empty)void reader.cancel().catch(()=>{});
    reader.releaseLock();
   }
   if(!empty)return Response.json(hold,{status:409});
  }
  if(bridgeScope!==resolveScope)return Response.json(hold,{status:409});
  return await resolveScope();
 }
 // Only relay the exact fixture request. No general proxy or provider access;
 // browser cookies are not used as real provider credentials in this harness.
 const route=populated&&packet.mixedInitialOnly!==true&&bridgeCalls===0?"/bfit/api/customer-auth/confirm-export":"/bfit/api/customer-service";
 if(req.method!=="POST"||u.pathname!==route||req.headers.get("origin")!==u.origin||req.headers.get("content-type")!=="application/json"||!bridgeForward)
  return new Response(JSON.stringify(hold),{status:409,headers:{"content-type":"application/json"}});
 const body=await req.text();
 let matched=body===bridgeExpected;
 if(typeof bridgeExpected==="function"&&new TextEncoder().encode(body).length<=1024){
  try{matched=bridgeExpected(strict(body))===true;}catch{matched=false;}
 }
 if(packet.mixedInitialOnly===true&&bridgeCalls===0&&new TextEncoder().encode(body).length<=8500000){
  try{
   const {source,...metadata}=strict(body);
   matched=JSON.stringify(metadata)===bridgeExpected&&source.revision===metadata.sourceRevision&&
    await mixedGuestSourceDigest(source)===metadata.sourceDigest;
  }catch{matched=false;}
 }
 if(!matched)return new Response(JSON.stringify(hold),{status:409,headers:{"content-type":"application/json"}});
 bridgeCalls++;
 return await bridgeForward(body);
}):null;
const runBrowser=async packet=>{
 const node=process.env.BFIT_BROWSER_NODE,script=process.env.BFIT_BROWSER_SCRIPT;
 assert(node?.startsWith("/")&&script?.endsWith("/check-customer-browser-live-recovery.fixture.mjs"));
 const child=new Deno.Command(node,{args:[script],stdin:"piped",stdout:"piped",stderr:"piped",clearEnv:true,
  env:{CI:"true",BFIT_BROWSER_RECEIPT_LIVE_FIXTURE:"1",RUNNER_TEMP:root,HOME:process.env.BFIT_BROWSER_HOME}}).spawn();
 const input=child.stdin.getWriter();
 await input.write(new TextEncoder().encode(JSON.stringify({...packet,origin:"http://127.0.0.1:"+bridge.addr.port,...packet.phase==="history"?{}:{scope:{subject:claims.sub,account},intent:packet.intent}})));
 await input.close();
 const result=await child.output();
 const marker=packet.keepBoth||packet.restartBoth?"BFIT_LOCAL_KEEP_PASS;":packet.combined?"BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_BROWSER_PASS;":packet.afterCatchup?"BFIT_ORIGINAL_DISK_CATCHUP_RESTART_PASS;":packet.diskReview&&packet.familyPull?"BFIT_ORIGINAL_DISK_FAMILY_CATCHUP_PASS;":packet.journal?"BFIT_JOURNAL_BROWSER_PASS;":packet.familyPull?"BFIT_PEER_FAMILY_APPLY_PASS;":packet.order?"BFIT_PEER_WORKOUT_APPLY_PASS;":packet.conflict?"BFIT_PEER_DIARY_CONFLICT_PASS;":packet.pull?"BFIT_PEER_DIARY_APPLY_PASS;":packet.phase==="mixed-readback"?"BFIT_LIVE_MIXED_BROWSER_RECOVERY_PASS;":packet.phase==="history"?"BFIT_CONNECTED_ACCOUNT_BROWSER_PASS;":packet.phase==="write"?"BFIT_LIVE_BROWSER_WRITE_LOST_PASS;":"BFIT_LIVE_BROWSER_PEER_RECOVERY_PASS;";
 if(!result.success){
  const log=new TextDecoder().decode(result.stderr);
  for(const [,line] of log.matchAll(/check-customer-browser-live-recovery[.]fixture[.]mjs:(\d+):/g))console.error("browser-line="+line);
  for(const match of log.matchAll(/browser-nav-hold=(more|account-link|account-url|native-readback):(timeout|assertion|other)/g)){
   console.error("fixture-nav-hold="+match[1]+":"+match[2]);
  }
  for(const step of ["guest","saved","account","returned","status-ok","bytes","digest-ok","rendered","cleared","pull","received","applied"]){
   if(log.includes("browser-stage="+step))console.error("fixture-stage="+step);
  }
 }
 assert(result.success,"disposable browser phase "+packet.phase+" failed (exit "+result.code+")");
 assert(new TextDecoder().decode(result.stdout).includes(marker));
 if(packet.journal){for(const marker of packet.journal==="conflict"?["BFIT_JOURNAL_CONFLICT_REVIEW_PASS;"]:packet.journal==="win5"?["BFIT_JOURNAL_NAVIGATION_PASS;"]:packet.journal==="win6"?["BFIT_JOURNAL_SESSION_LIFECYCLE_PASS;","BFIT_JOURNAL_EXPORT_BROWSER_PASS;"]:[]){assert(new TextDecoder().decode(result.stdout).includes(marker));console.log(marker);}}
 if(packet.order){assert(new TextDecoder().decode(result.stdout).includes("BFIT_PEER_DIARY_APPLY_PASS;"));console.log("BFIT_PEER_DIARY_APPLY_PASS;");}
 if(packet.diskReview&&!packet.keepBoth&&!packet.restartBoth&&!packet.reconcileWrite&&!packet.journal&&!packet.familyPull&&!packet.afterCatchup){assert(new TextDecoder().decode(result.stdout).includes("BFIT_ACCOUNT_DISK_DIARY_HOLD_PASS;"));console.log("BFIT_ACCOUNT_DISK_DIARY_HOLD_PASS;");}
 console.log(marker);
};
// The isolated mixed link uses only the exact output of the sealed
// dual-consent review. The browser never supplies destination rows.
if(packet.mixedInitialOnly===true){
 assert(populated&&browserLive&&bridge);
 const follow=packet.follow,recurring=!!follow,family=follow?.label==="family",workout=follow?.label==="workout";
 const i=recurring?packet.diaryIntent:packet.initialIntent,b=packet.reviewBinding;
 const revision=recurring?i.baseRevision+1:1;
 const headOperation=workout?"current-mixed-workout-head":family?"current-mixed-family-head":recurring?"current-mixed-diary-head":"current-mixed-initial-head";
 const headStatus=workout?"mixed-workout-head-verified":family?"mixed-family-head-verified":recurring?"mixed-diary-head-verified":"mixed-initial-head-verified";
 assert.equal(i.account,account);assert.equal(i.operation,workout?"mixed-workout-receipt":family?"mixed-family-receipt":recurring?"mixed-diary-receipt":"mixed-initial-receipt");
 // Load only the sealed guest modules from the verified package. No browser
 // validator output, proposed account rows or reviewed flags are supplied.
 const guest=name=>pathToFileURL(join(root,"bfit-private-connected/guest/nutrition",name)).href;
 const {validateNutritionRow}=await import(guest("nutrition-authority-bridge.mjs"));
 const {transition}=await import(guest("nutrition-local-adapter.mjs"));
 const {snapshot,...base}=packet.destination;
 if(recurring){
  const originIntent=packet.initialIntent;
  const history=await reviewRecurringMixedHistory({subject:claims.sub,packet:snapshot,trustedRevision:base.revision,
   trustedDigest:base.digest,trustedInitialDigest:originIntent.nextDigest,trustedSourceDigest:originIntent.sourceDigest,
   trustedRequest:originIntent.request,onVerifiedRows:rows=>{base.rows=rows;}});
  assert.equal(history.status,"mixed-recurring-history-integrity-verified");
  assert(Array.isArray(base.rows));
 }
 const baseReader=createCustomerEdgeTransactions({enabled:true,connectLane:connect,mixedInitialReadEnabled:true});
 const admitSource=createDisposableMixedReview({enabled:true,readBase:c=>baseReader.mixedReviewBase(c),newRequestId:()=>i.request,
  allowDisposable:async scope=>scope.subject===claims.sub&&scope.session===claims.session_id&&scope.account===account,
  makeReviewOptions:async()=>({reviewNative:createRequestSnapshotReview(packet.serverTime).reviewNative,validateNutrition:validateNutritionRow,
  replayDiary:(before,owner,entry)=>transition(before,owner,before.revision,{type:"diary",action:{type:"add",entry}}),
  createMixedLinkReview,reviewCustomerNativeSource,mixedGuestSourceDigest,
  reviewStrength:async t=>{
   if(!["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(t.key))return false;
   const prior=new Map(strict(t.priorRaw)).get(t.key),next=new Map(strict(t.nextRaw)).get(t.key);
   let derived;
   const result=await reviewMilestoneTransition({key:t.key,prior,next,fictional:true,
    replayNative:async({prior,entry})=>{derived=await replayStrength(t.key,prior,entry,packet.serverTime);return derived;}});
   return result.status==="milestone-transition-reviewed"&&derived===next;
  }})});
 const review={account,request:i.request,identityRevision:b.controlRevision,consentRevision:b.consentGeneration,
  epoch:b.sessionEpoch,sourceRevision:recurring?follow.sourceRevision:b.sourceRevision,sourceDigest:i.sourceDigest,nextDigest:i.nextDigest,
  ...recurring?{baseRevision:i.baseRevision,baseDigest:i.baseDigest}:{}};
 const payload={operation:workout?"mixed-workout-edit":family?"mixed-family-add":recurring?"mixed-diary-add":"mixed-initial-link",...review,explicitTraining:true,explicitNutrition:true};
 const lookup={operation:workout?"review-mixed-workout":family?"review-mixed-family":recurring?"review-mixed-diary":"review-mixed-initial",account,sourceRevision:review.sourceRevision,sourceDigest:i.sourceDigest,explicitTraining:true,explicitNutrition:true};
 const issue={operation:"confirm-training",payload};
 const options={...runtimeOptions,allowReceiptRecovery:true,allowMixedInitialRecovery:true,allowMixedWorkout:workout,allowMixedDiary:recurring&&!family&&!workout,allowMixedFamily:family,
  readMixedOrigin:async r=>r.subject===claims.sub&&r.session===claims.session_id&&r.account===account?packet.initialIntent:null};
 const mixedRuntime=createCustomerRuntime(options);
 const writer=createCustomerRuntime({...options,allowTrainingWrites:true,allowTrainingConfirmation:true,allowMixedLink:!recurring,
  [workout?"reviewMixedWorkout":family?"reviewMixedFamily":"reviewMixedDiary"]:admitSource,reviewMixedLink:admitSource});
 const send=value=>runtimePost(value,writer,"customer-service");
 const read=async payload=>{
  const response=await runtimePost(payload,mixedRuntime,"customer-service");
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  return [response.status,await response.json()];
 };
 const expected={status:"receipt-verified",operation:i.operation,account,request:i.request,sourceDigest:i.sourceDigest,revision,digest:i.nextDigest,releaseAdmission:false};
 browserPhase=true;
 assert.deepEqual(await read(i),[409,hold]);
 assert.deepEqual(await read(issue),[409,hold]);
 for(const change of [{explicitNutrition:false},{explicitTraining:false},{sourceDigest:"0".repeat(64)},{account:claims.sub},{reviewedRows:"[]"}]){
  assert.equal((await send({...issue,payload:{...payload,...change}})).status,409);
 }
 assert(!lanes.includes("writer"));
 let committed;
 bridgeScope=()=>scopeRequest(mixedRuntime,"__Host-bfit-customer="+cookie);
 assert.deepEqual(await read(lookup),[409,hold]);
 assert.equal((await send({...lookup,sourceDigest:"0".repeat(64)})).status,409);
 bridgeExpected=JSON.stringify(lookup);
 bridgeCalls=0;
 bridgeForward=async body=>{
  const step=bridgeCalls-1;
  console.error("mixed-stage="+step);
  bridgeExpected=null;
  const reply=await runtimePost(JSON.parse(body),step<=2?writer:mixedRuntime,"customer-service");
  if(step===0){
   assert.deepEqual(await reply.clone().json(),{status:"mixed-review-ready",...review,releaseAdmission:false});
   console.log("BFIT_FRESH_DEVICE_ADMISSION_PASS;");
   bridgeExpected=JSON.stringify(issue);
  }else if(step===1){
   const grant=await reply.clone().json();
   assert.equal(grant.status,"confirmation-ready");
   committed={...payload,confirmation:grant.confirmation};
   bridgeExpected=JSON.stringify(committed);
  }else if(step===2){
   assert.equal(reply.status,200);
   assert.deepEqual(await reply.clone().json(),{status:"committed",revision,digest:i.nextDigest,releaseAdmission:false});
   bridgeExpected=JSON.stringify(i);
  }else if(step===3)bridgeExpected=JSON.stringify({...i,operation:headOperation});
  return reply;
 };
 let qualifyIndependentExport=null;
 try{
  await runBrowser({phase:"mixed-readback",intent:i,receipt:expected,device:follow?.label??"device",diskReview:packet.reconcile===true,reconcileWrite:packet.reconcile===true});
  assert.equal(bridgeCalls,5);
  assert.equal((await send(committed)).status,409);
  assert.equal(lanes.filter(l=>l==="writer").length,1);
  console.log(workout?"BFIT_AUTHENTICATED_MIXED_WORKOUT_PASS;":family?"BFIT_AUTHENTICATED_MIXED_FAMILY_PASS;":recurring?"BFIT_AUTHENTICATED_MIXED_DIARY_PASS;":"BFIT_AUTHENTICATED_MIXED_LINK_PASS;");
  const afterWrite=lanes.length;
  assert.deepEqual(await read(i),[200,expected]);
  assert.deepEqual(await read({...i,operation:headOperation}),[200,{...expected,status:headStatus,subject:claims.sub}]);
  assert.deepEqual(await read({...i,request:crypto.randomUUID()}),[409,hold]);
  assert.deepEqual(await read({...i,operation:headOperation,nextDigest:"0".repeat(64)}),[409,hold]);
  assert.deepEqual(await read({...i,operation:headOperation,sourceDigest:"0".repeat(64)}),[409,hold]);
  assert(lanes.slice(afterWrite).includes("receipt")&&lanes.slice(afterWrite).includes("history")&&!lanes.slice(afterWrite).includes("writer"));
  if(packet.reconcile){
   assert.equal(revision,3);
   const {reviewKeepBothDevice}=await import("./customer-mixed-reconciliation-review.mjs");
   const {emptyBundle}=await import(guest("nutrition-local-adapter.mjs"));
   const now=Math.floor(Date.now()/1000),peer={...claims,session_id:packet.otherSession,iat:now-1,exp:now+240};
   assert(peer.session_id&&peer.session_id!==claims.session_id);
   const auth="Bearer "+enc({alg:"ES256"})+"."+enc(peer)+".fictional";
   const flow=await flows.begin({explicit:true,kind:"established-sign-in"}),code=crypto.randomUUID();
   const login=await createSignin(flow,code,auth)({code,flowRef:flow.state,browserProof:flow.cookie.split(";")[0].split("=")[1]});
   const peerCookie=login.cookie.split(";")[0];
   assert.notEqual(await sha(peerCookie.split("=")[1]),ref);
   let hashes;
   const devices=[follow.label,follow.label==="primary"?"peer":"primary"];
   for(const device of devices){
    const own=device===follow.label,sessionCookie=own?"__Host-bfit-customer="+cookie:peerCookie;
    const reader=createCustomerRuntime({...options,allowTrainingWrites:false,allowTrainingConfirmation:true,allowDiaryPull:true,
     ...own?{}:{fetcher:async(url,opts)=>{
      assert.equal(url,claims.iss+"/user");assert.equal(opts.headers.authorization,auth);
      return Response.json({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
     }},
     readMixedOrigin:async r=>r.subject===claims.sub&&r.session===(own?claims:peer).session_id&&r.account===account?packet.initialIntent:null,
     replayDiaryPull:async({subject,chain,beforeDigest,prior,next})=>{
      const key="bfit-nutrition-v1:"+subject;
      if(chain){
       assert.equal(await sha(JSON.stringify(base.rows.map(([k,v])=>[k,k===key?chain[2]:v]))),i.nextDigest);
       hashes=(await Promise.all(strict(chain[2]).nutrition.diary.entries.map(e=>sha(JSON.stringify(e))))).sort();
       return reviewKeepBothDevice({subject,chain,beforeDigest,emptyBundle,transition});
      }
      const before=validateNutritionRow(key,prior),entry=validateNutritionRow(key,next).nutrition.diary.entries.at(-1);
      return JSON.stringify(transition(before,subject,before.revision,{type:"diary",action:{type:"add",entry}}))===next?entry:null;
     }});
    const post=body=>reader(new Request(origin+"/bfit/api/customer-service",{method:"POST",body,
     headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:sessionCookie}}));
    bridgeScope=()=>scopeRequest(reader,sessionCookie);
    const prefix=!own&&device==="primary";
    let remaining=device==="primary"?1:2,previous;
    const issuePull=beforeDigest=>({operation:"confirm-training",payload:{operation:"mixed-diary-pull",account,beforeDigest,explicitNutrition:true,...prefix&&remaining?{}:{keepBoth:true}}});
    const allowed=req=>/^[a-f0-9]{64}$/.test(req.payload.beforeDigest)&&(!previous||req.payload.beforeDigest===previous)&&JSON.stringify(req)===JSON.stringify(issuePull(req.payload.beforeDigest));
    assert.equal((await post(JSON.stringify(issuePull("0".repeat(64))))).status,409);
    const start=bridgeCalls,count=2*remaining+1;
    bridgeExpected=allowed;
    bridgeForward=async body=>{
     bridgeExpected=null;
     const reply=await post(body),req=strict(body);
     console.error("mixed-stage="+(100+bridgeCalls));
     if(!remaining){assert.equal(reply.status,409);return reply;}
     assert.equal(reply.status,200);
     const result=await reply.clone().json();
     assert.equal(result.revision,3);assert.equal(result.digest,i.nextDigest);
     if(req.operation==="confirm-training"){
      const {revision,digest,afterDigest,identityRevision,consentRevision,epoch,confirmation}=result;
      bridgeExpected=JSON.stringify({...req.payload,revision,digest,afterDigest,identityRevision,consentRevision,epoch,confirmation});
     }else{
      assert.equal(result.status,"diary-entry-verified");assert.equal((await post(body)).status,409);
      previous=result.afterDigest;remaining--;bridgeExpected=allowed;
     }
     return reply;
    };
    await runBrowser({phase:"mixed-readback",device,diskReview:true,keepBoth:true,prefix});
    assert.equal(bridgeCalls-start,count);assert.equal(remaining,0);
   }
   assert(await vault.revoke(await sha(peerCookie.split("=")[1])));
   assert.equal(hashes.length,3);
   bridgeExpected=null;bridgeForward=null;bridgeScope=null;
   for(const device of devices.reverse())await runBrowser({phase:"mixed-readback",device,diskReview:true,restartBoth:true,hashes});
   assert(!lanes.slice(afterWrite).includes("writer"));
   assert.deepEqual(await read({...i,operation:headOperation}),[200,{...expected,status:headStatus,subject:claims.sub}]);
   console.log("BFIT_KEEP_BOTH_DISKS_PASS;");
  }
  if(workout){
   {
   const {replayWorkspace}=await import(pathToFileURL(join(root,"bfit-verified-workspace","durable-workspace-replay.fixture.mjs")).href);
   const journalOptions={...options,allowJournal:true,replayWorkspace,allowTrainingConfirmation:true,allowTrainingWrites:true};
   let journalPost=async data=>runtimePost(data,createCustomerRuntime(journalOptions),"customer-service");
   const get={operation:"journal-read",account,explicitTraining:true};
   assert.equal((await send(get)).status,409);
   const current=async()=>{
    const reply=await journalPost(get);assert.equal(reply.status,200);
    const state=await reply.json();
    assert.equal(state.status,"journal-verified");assert.equal(state.revision,5);assert.equal(state.digest,i.nextDigest);
    return state;
   };
   const {status,releaseAdmission,commands:empty,...baseJournal}=await current();
   assert.deepEqual(empty,[]);assert.equal(baseJournal.version,0);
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
   const lines=day().source.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
   assert.equal(lines.length,2);
   log("assign-day",{date,rows:lines.map(line=>({draftLineId:line.id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,
    setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working",loadConvention:"total-external"}})),confirmed:true});
   const [session,secondSession]=day().workout.sessions;
   log("start",{date,sessionId:session.id});
   log("record",{date,sessionId:session.id,lineId:session.lines[0].id,bout:1,status:"completed",values:{reps:5,load:60,strength_direct_set:1},correctionId:null});
   const save={operation:"journal-append",...baseJournal,explicitTraining:true,commands:commands.slice(0,5)};
   const grant=payload=>journalPost({operation:"confirm-training",payload});
   for(const bad of [{version:5},{journalDigest:i.nextDigest},{commands:commands.slice(1)},{explicitTraining:false}]){
    assert.equal((await grant({...save,...bad})).status,409);
   }
   const issued=await grant(save);assert.equal(issued.status,200);
   const confirmed={...save,confirmation:(await issued.json()).confirmation};
   const result=await journalPost(confirmed);assert.equal(result.status,200);
   const receipt=await result.json();assert.equal(receipt.status,"journal-committed");assert.equal(receipt.version,5);
   assert.equal((await journalPost(confirmed)).status,409);
   assert.equal((await grant(save)).status,409);
   const {commands:priorCommands,status:verified,releaseAdmission:release,...cursor}=await current();
   assert.equal(cursor.journalDigest,receipt.journalDigest);
   assert.deepEqual(priorCommands,commands.slice(0,5));
   const establish=async session_id=>{
    const now=Math.floor(Date.now()/1000),live={...claims,session_id,iat:now-1,exp:now+240};
    const token="Bearer "+enc({alg:"ES256"})+"."+enc(live)+".fictional";
    const flow=await flows.begin({explicit:true,kind:"established-sign-in"}),code=crypto.randomUUID();
    const login=await createSignin(flow,code,token)({code,flowRef:flow.state,browserProof:flow.cookie.split(";")[0].split("=")[1]});
    const cookie=login.cookie.split(";")[0],ref=await sha(cookie.split("=")[1]);
    const config={...options,allowTrainingConfirmation:true,replayWorkspace,
     readMixedOrigin:async r=>r.subject===live.sub&&r.session===session_id&&r.account===account?packet.initialIntent:null,
     fetcher:async(url,opts)=>{
      assert.equal(url,live.iss+"/user");assert.equal(opts.headers.authorization,token);
      return Response.json({id:live.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
     }};
    const runtime=createCustomerRuntime({...config,allowJournal:true,allowTrainingWrites:true});
    return {ref,live,config,scope:()=>scopeRequest(runtime,cookie),
     post:(data,handler=runtime)=>handler(new Request(origin+"/bfit/api/customer-service",{method:"POST",body:JSON.stringify(data),
      headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie}}))};
   };
   const begin=bridgeCalls;
   let offset=0,start=0;
   let confirmedEntry,lifecycleGrant;
   const lifecycle=[{type:"close",date,sessionId:session.id,completion:"partial"},{type:"start",date,sessionId:secondSession.id}];
   const lifecycleSaved=[];
   bridgeExpected=JSON.stringify(get);
   bridgeForward=async body=>{
    const n=offset+bridgeCalls-start;
    console.error("mixed-stage="+(20+n));
    bridgeExpected=null;
    const response=await journalPost(strict(body));
    assert.equal(response.status,200);
    if(n===2){
     bridgeExpected=req=>{
      const command=req.payload.commands[0];
      assert.match(command.id,/^fixture-[a-f0-9-]{36}$/);
      assert.deepEqual(command,{...commands[5],id:command.id});
      assert.deepEqual(req,{operation:"confirm-training",payload:{operation:"journal-append",...cursor,explicitTraining:true,commands:[command]}});
      return true;
     };
    }else if(n===3){
     const grant=await response.clone().json();
     confirmedEntry={...strict(body).payload,confirmation:grant.confirmation};
     bridgeExpected=JSON.stringify(confirmedEntry);
    }else if(n===9||n===13){
     const {status,releaseAdmission,commands:verifiedCommands,...version}=await response.clone().json();
     const index=n===9?0:1;
     assert.equal(status,"journal-verified");assert.equal(version.version,6+index);
     assert.deepEqual(verifiedCommands,[...commands.slice(0,5),confirmedEntry.commands[0],...lifecycleSaved]);
     bridgeExpected=req=>{
      const command=req.payload.commands[0];
      assert.match(command.id,/^fixture-[a-f0-9-]{36}$/);
      assert.deepEqual(command,{id:command.id,epoch:1,expectedVersion:version.version,...lifecycle[index]});
      assert.deepEqual(req,{operation:"confirm-training",payload:{operation:"journal-append",...version,explicitTraining:true,commands:[command]}});
      return true;
     };
    }else if(n===10||n===14){
     const grant=await response.clone().json();
     lifecycleGrant={...strict(body).payload,confirmation:grant.confirmation};
     bridgeExpected=JSON.stringify(lifecycleGrant);
    }else if(n===11||n===15){
     const receipt=await response.clone().json();
     assert.equal(receipt.status,"journal-committed");assert.equal(receipt.version,n===11?7:8);
     lifecycleSaved.push(lifecycleGrant.commands[0]);
     bridgeExpected=JSON.stringify(get);
    }else if(n<21)bridgeExpected=JSON.stringify(get);
    return response;
   };
   const disk=async(actor,device,journal,version,base,count,fields={})=>{
    journalPost=actor.post;bridgeScope=actor.scope;
    offset=base;start=bridgeCalls;bridgeExpected=JSON.stringify(get);
    await runBrowser({phase:"mixed-readback",device,journal,workspace:scope,version,diskReview:true,...fields});
    assert.equal(bridgeCalls,start+count);
   };
   const [left,right,other,last]=packet.journalSessions;
   const first=await establish(left),second=await establish(right);
   await disk(first,"primary","queue",5,0,1,{bout:1,load:60});
   await disk(second,"peer","queue",5,0,1,{bout:1,load:55});
   await disk(first,"primary","win5",5,1,7);
   await disk(second,"peer","conflict",5,18,3,{load:55});
   assert(await vault.revoke(first.ref));assert(await vault.revoke(second.ref));
   const third=await establish(other),fourth=await establish(last);
   await disk(third,"primary","queue",6,0,1,{bout:2,load:58});
   await disk(fourth,"peer","queue",6,0,1,{close:true});
   await disk(fourth,"peer","win6",6,8,10);
   await disk(third,"primary","conflict",6,18,3,{load:58});
   assert.equal(bridgeCalls,begin+27);
   assert(await vault.revoke(third.ref));assert(await vault.revoke(fourth.ref));
   const audit=await establish(packet.auditSession);
   journalPost=audit.post;
   commands[5]=confirmedEntry.commands[0];
   commands.push(...lifecycleSaved);
   const saved=await current();assert.equal(saved.version,8);
   assert.deepEqual(saved.commands,commands);
   const verifiedDay=replayWorkspace({scope,history:saved.commands,readDate:date});
   assert.equal(verifiedDay.ledger.attemptHeads.length,1);
   assert.equal(verifiedDay.day.workout.sessions[0].status.completion,"partial");
   assert.equal(verifiedDay.day.workout.sessions[1].status.lifecycle,"started");
   // Combine the current verified mixed records and complete journal at
   // the same locked head. Internal candidate only; no HTTP delivery.
   const request={claims:audit.live,account,initial:packet.initialIntent,explicitTraining:true,explicitNutrition:true};
   const exportReader=createCustomerEdgeTransactions({enabled:true,connectLane:connect,journal:true,journalExport:true,replayExportWorkspace:replayWorkspace});
   assert.deepEqual(await createCustomerEdgeTransactions({enabled:true,connectLane:connect,journal:true}).mixedJournalExportRead(request),hold);
   assert.deepEqual(await exportReader.mixedJournalExportRead({...request,explicitNutrition:false}),hold);
   const beforeExport=lanes.length;
   const reviewed=await exportReader.mixedJournalExportRead(request);
   assert.equal(reviewed.status,"mixed-journal-export-reviewed");
   assert.equal(reviewed.completeAccountExport,false);assert.equal(reviewed.historyComplete,false);
   assert.equal(reviewed.deliveryAuthorized,false);assert.equal(reviewed.restoreAuthorized,false);assert.equal(reviewed.releaseAdmission,false);
   const archive=reviewed.archive;
   assert.deepEqual(Object.keys(archive).sort(),["journal","mixedDigest","mixedRevision","rows","schema"]);
   assert.equal(archive.schema,"bfit-current-mixed-journal-export-v1");
   assert.equal(archive.mixedRevision,5);assert.equal(archive.mixedDigest,i.nextDigest);
   assert.equal(await sha(JSON.stringify(archive.rows)),i.nextDigest);
   assert.deepEqual(archive.journal,{scope,version:8,journalDigest:saved.journalDigest,commands:saved.commands});
   assert.equal(reviewed.archiveDigest,await sha(JSON.stringify(archive)));
   assert(lanes.slice(beforeExport).every(lane=>lane==="history"));
   assert.deepEqual(await current(),saved);
   console.log("BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_REVIEW_PASS; exact current mixed revision five and all eight journal commands, restricted read only, dual consent, no delivery or restore authority");
   // Exercise the same combined archive via the existing private HTTP
   // boundary, with training writes disabled and one-use confirmation.
   const combinedRequest={operation:"mixed-journal-export",account,explicitTraining:true,explicitNutrition:true};
   const originReader=createCustomerEdgeTransactions({enabled:true,connectLane:connect,mixedInitialReadEnabled:true});
   assert.deepEqual(await originReader.mixedOrigin({claims:audit.live,account}),packet.initialIntent);
   const observedBase=await originReader.mixedReviewBase({claims:audit.live,account});
   assert.equal(observedBase.status,"mixed-review-base-verified");
   assert.deepEqual(observedBase.base,{subject:audit.live.sub,account,verified:true,fresh:true,history:"verified-mixed",revision:archive.mixedRevision,digest:archive.mixedDigest,rows:archive.rows});
   assert.deepEqual(await originReader.mixedReviewBase({claims:audit.live,account:crypto.randomUUID()}),hold);
   assert.deepEqual(await originReader.mixedOrigin({claims:audit.live,account:crypto.randomUUID()}),hold);
   const combinedRuntime=createCustomerRuntime({...audit.config,readMixedOriginFromHistory:true,allowCombinedExport:true,allowTrainingConfirmation:true,allowTrainingWrites:false,replayWorkspace});
   const combinedPost=payload=>audit.post(payload,combinedRuntime);
   const combinedIssue=payload=>({operation:"confirm-training",payload});
   const previewRequest={...combinedRequest,operation:"mixed-journal-export-preview"};
   assert.equal((await send(previewRequest)).status,409);
   assert.equal((await combinedPost({...previewRequest,explicitTraining:false})).status,409);
   assert.equal((await combinedPost({...previewRequest,explicitNutrition:false})).status,409);
   assert.equal((await combinedPost({...previewRequest,account:crypto.randomUUID()})).status,409);
   assert.equal((await combinedPost(combinedIssue(previewRequest))).status,409);
   const previewResponse=await combinedPost(previewRequest);assert.equal(previewResponse.status,200);
   assert.equal(previewResponse.headers.get("cache-control"),"private, no-store");
   const previewMeta=await previewResponse.json();
   assert.deepEqual(previewMeta,{status:"mixed-journal-export-preview-ready",account,archiveDigest:reviewed.archiveDigest,...reviewed.fence,revision:archive.mixedRevision,digest:archive.mixedDigest,version:archive.journal.version,journalDigest:archive.journal.journalDigest,releaseAdmission:false});

   assert.equal((await send(combinedIssue(combinedRequest))).status,409);
   assert.equal((await combinedPost(combinedIssue({...combinedRequest,explicitNutrition:false}))).status,409);
   const grantResponse=await combinedPost(combinedIssue(combinedRequest));assert.equal(grantResponse.status,200);
   const combinedGrant=await grantResponse.json();assert.equal(combinedGrant.status,"mixed-journal-export-ready");assert.equal(combinedGrant.archiveDigest,reviewed.archiveDigest);
   assert.deepEqual(Object.keys(combinedGrant).sort(),["archiveDigest","confirmation","consentRevision","epoch","identityRevision","releaseAdmission","status"]);
   const downloadRequest={...combinedRequest,...Object.fromEntries(["archiveDigest","identityRevision","consentRevision","epoch","confirmation"].map(k=>[k,combinedGrant[k]]))};
   const download=await combinedPost(downloadRequest);assert.equal(download.status,200);
   assert.equal(download.headers.get("content-disposition"),'attachment; filename="bfit-current-training-journal.json"');
   assert.equal(download.headers.get("cache-control"),"private, no-store");assert.equal(download.headers.get("set-cookie"),null);
   assert.equal(await download.text(),JSON.stringify(archive));
   assert.equal((await combinedPost(downloadRequest)).status,409);
   assert.equal((await combinedPost(get)).status,409);
   assert.deepEqual(await current(),saved);
   const finalPreview=await combinedPost(previewRequest);assert.equal(finalPreview.status,200);assert.deepEqual(await finalPreview.json(),previewMeta);
   console.log("BFIT_INDEPENDENT_EXPORT_HTTP_PREVIEW_PASS; actual restricted TLS history, metadata-only preview, dual consent and foreign denial, unchanged exact preview after download");
   console.log("BFIT_COMBINED_CURRENT_JOURNAL_EXPORT_HTTP_PASS; dual consent, exact archive bound to one-use confirmation, private download, replay held, no training writes");
   assert(await vault.revoke(audit.ref));
   // A fresh browser downloads via the actual private account UI, using
   // journal reads only and the separate read-only combined export runtime.
   // Give the new browser its own established session, without extending
   // the earlier session or weakening the real runtime's expiry checks.
   const exportNow=Math.floor(Date.now()/1000);
   const exportClaims={...claims,session_id:packet.combinedBrowserSession,iat:exportNow-1,exp:exportNow+240};
   assert(exportClaims.session_id&&exportClaims.session_id!==claims.session_id&&exportClaims.session_id!==packet.pullSession&&exportClaims.session_id!==packet.primaryPullSession);
   const exportAuth="Bearer "+enc({alg:"ES256"})+"."+enc(exportClaims)+".fictional";
   const exportFlow=await flows.begin({explicit:true,kind:"established-sign-in"}),exportCode=crypto.randomUUID();
   assert(exportFlow);
   const exportSigned=await createSignin(exportFlow,exportCode,exportAuth)({code:exportCode,flowRef:exportFlow.state,browserProof:exportFlow.cookie.split(";")[0].split("=")[1]});
   assert(exportSigned);
   const exportCookie=exportSigned.cookie.split(";")[0],exportRef=await sha(exportCookie.split("=")[1]);
   assert.notEqual(exportRef,ref);assert.equal((await vault.binding(exportRef)).account,account);
   const exportOptions={...options,readMixedOrigin:async r=>r.subject===claims.sub&&r.session===exportClaims.session_id&&r.account===account?packet.initialIntent:null,
    fetcher:async(url,opts)=>{
     assert.equal(url,claims.iss+"/user");assert.equal(opts.headers.authorization,exportAuth);
     return Response.json({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
    },allowTrainingConfirmation:true,replayWorkspace};
   const exportOnly=createCustomerRuntime({...exportOptions,readMixedOriginFromHistory:true,allowCombinedExport:true,allowTrainingWrites:false});
   const exportJournalReader=createCustomerRuntime({...exportOptions,allowJournal:true,allowTrainingWrites:true});
   const exportPost=(payload,runtime)=>runtime(new Request(origin+"/bfit/api/customer-service",{method:"POST",
    headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:exportCookie},body:JSON.stringify(payload)}));
   const beforeCombinedBrowser=bridgeCalls;
   bridgeScope=()=>scopeRequest(exportOnly,exportCookie);
   assert.equal((await bridgeScope()).status,200);
   bridgeExpected=JSON.stringify(get);
   bridgeForward=async body=>{
    const n=bridgeCalls-beforeCombinedBrowser;
    assert(n>=1&&n<=5);
    bridgeExpected=null;
    const payload=strict(body);
    if(n!==3&&n!==4)assert.deepEqual(payload,get);
    const reply=await exportPost(payload,n===3||n===4?exportOnly:exportJournalReader);
    if(reply.status!==200)console.error("combined-browser-hold="+n+":"+reply.status);
    assert.equal(reply.status,200);
    if(n===1||n===4)bridgeExpected=JSON.stringify(get);
    else if(n===2)bridgeExpected=JSON.stringify(combinedIssue(combinedRequest));
    else if(n===3){
     const g=await reply.clone().json();assert.equal(g.archiveDigest,reviewed.archiveDigest);
     bridgeExpected=JSON.stringify({...combinedRequest,...Object.fromEntries(["archiveDigest","identityRevision","consentRevision","epoch","confirmation"].map(k=>[k,g[k]]))});
    }
    return reply;
   };
   await runBrowser({phase:"mixed-readback",device:"device",combined:true,archiveDigest:reviewed.archiveDigest,mixedDigest:i.nextDigest,journalDigest:saved.journalDigest});
   assert.equal(bridgeCalls,beforeCombinedBrowser+5);
   const afterExport=await exportPost(get,exportJournalReader);
   assert.equal(afterExport.status,200);assert.deepEqual(await afterExport.json(),saved);
   assert(await vault.revoke(exportRef));assert.equal((await scopeRequest(exportOnly,exportCookie)).status,503);
   // Run after all existing peer reconciliation. Fresh synthetic identity
   // session, real lifecycle controls, no alteration of training history.
   qualifyIndependentExport=async()=>{
    const actor=await establish(packet.pausedExportSession);
    const reader=createCustomerRuntime({...actor.config,readMixedOriginFromHistory:true,allowCombinedExport:true,allowTrainingWrites:false});
    const post=payload=>actor.post(payload,reader);
    const state=()=>transactions.control({claims:actor.live,name:"control",args:[account,"inspect",null,null,null,false]});
    const change=async op=>{
     const s=await state();
     const v=await transactions.control({claims:actor.live,name:"control",args:[account,op,s.identityRevision,s.consentRevision,s.epoch,true]});
     assert.equal(v.status,"control-applied");return v;
    };
    const preview=async()=>{const r=await post(previewRequest);assert.equal(r.status,200);return r.json();};
    const grant=async()=>{const r=await post(combinedIssue(combinedRequest));assert.equal(r.status,200);return r.json();};
    const redeem=g=>({...combinedRequest,...Object.fromEntries(["archiveDigest","identityRevision","consentRevision","epoch","confirmation"].map(k=>[k,g[k]]))});
    const mark=lanes.length;
    const initialState=await state();assert.equal(initialState.lifecycle,"active");assert.equal(initialState.enabled,true);
    const stale=await grant();
    const paused=await change("pause");assert.equal(paused.lifecycle,"paused");assert.equal(paused.enabled,false);
    assert.equal((await post(redeem(stale))).status,409);
    const exercise=async life=>{
     const before=await state();assert.equal(before.lifecycle,life);assert.equal(before.enabled,false);
     assert.equal((await actor.post(get)).status,409);
     const meta=await preview();assert.equal(meta.archiveDigest,reviewed.archiveDigest);
     const start=bridgeCalls;bridgeScope=actor.scope;
     bridgeExpected=JSON.stringify(previewRequest);
     let redeemed;
     bridgeForward=async body=>{
      const n=bridgeCalls-start,payload=strict(body);
      bridgeExpected=null;
      const r=await post(payload);
      assert.equal(r.status,200);
      if(n===1){assert.deepEqual(payload,previewRequest);bridgeExpected=JSON.stringify(combinedIssue(combinedRequest));}
      else if(n===2){assert.deepEqual(payload,combinedIssue(combinedRequest));redeemed=redeem(await r.clone().json());bridgeExpected=JSON.stringify(redeemed);}
      else if(n===3){assert.deepEqual(payload,redeemed);bridgeExpected=JSON.stringify(previewRequest);}
      else {assert.equal(n,4);assert.deepEqual(payload,previewRequest);}
      return r;
     };
     await runBrowser({phase:"mixed-readback",device:"device",combined:true,independentExport:true,archiveDigest:reviewed.archiveDigest,mixedDigest:i.nextDigest,journalDigest:saved.journalDigest});
     assert.equal(bridgeCalls,start+4);
     assert.equal((await post(redeemed)).status,409);
     assert.deepEqual(await preview(),meta);assert.deepEqual(await state(),before);
    };
    await exercise("paused");
    const pausedGrant=await grant();
    const disabled=await change("resume");assert.equal(disabled.lifecycle,"active");assert.equal(disabled.enabled,false);
    assert.equal((await post(redeem(pausedGrant))).status,409);
    await exercise("active");
    assert(!lanes.slice(mark).includes("writer"));
    const enabled=await change("enable-sync");assert.equal(enabled.enabled,true);
    assert.deepEqual(await actor.post(get).then(r=>r.json()).then(v=>v.commands),saved.commands);
    assert(await vault.revoke(actor.ref));assert.equal((await actor.scope()).status,503);
    console.log("BFIT_PAUSED_DISABLED_INDEPENDENT_EXPORT_BROWSER_PASS; real disposable lifecycle, two exact browser downloads, stale grants held, active journal reader denied, no writer lane");
   };
   console.log("BFIT_ACCOUNT_JOURNAL_PASS;");
   }
   const now=Math.floor(Date.now()/1000),peerClaims={...claims,session_id:packet.pullSession,iat:now-1,exp:now+240};
   assert(peerClaims.session_id&&peerClaims.session_id!==claims.session_id);
   const peerAuth="Bearer "+enc({alg:"ES256"})+"."+enc(peerClaims)+".fictional";
   const flow=await flows.begin({explicit:true,kind:"established-sign-in"}),code=crypto.randomUUID();
   const peer=await createSignin(flow,code,peerAuth)({code,flowRef:flow.state,browserProof:flow.cookie.split(";")[0].split("=")[1]});
   assert(peer);
   const cookie=peer.cookie.split(";")[0],peerRef=await sha(cookie.split("=")[1]);assert.notEqual(peerRef,ref);
   const makeReader=(session,authorization)=>createCustomerRuntime({...runtimeOptions,allowReceiptRecovery:true,allowMixedInitialRecovery:true,
    allowTrainingConfirmation:true,allowDiaryPull:true,allowFamilyPull:true,allowTrainingWrites:false,
    reviewNative:async(who,body)=>reviewCustomerNativeSource({subject:who,snapshot:strict(body),reviewNative:createRequestSnapshotReview(packet.serverTime).reviewNative}),
    readMixedOrigin:async r=>r.subject===claims.sub&&r.session===session&&r.account===account?packet.initialIntent:null,
    fetcher:async(url,opts)=>{
     assert.equal(url,claims.iss+"/user");assert.equal(opts.headers.authorization,authorization);
     return Response.json({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
    },
    allowWorkoutPull:true,
    replayWorkoutPull:async({key,prior,next})=>{
     let derived;
     const checked=await reviewMilestoneTransition({key,prior,next,fictional:true,
      replayNative:async({prior,entry})=>{derived=await replayStrength(key,prior,entry,packet.serverTime);return derived;}});
     return checked.status==="milestone-transition-reviewed"&&derived===next?{key,raw:derived}:null;
    },
    replayDiaryPull:async({subject,prior,next})=>{
     const key="bfit-nutrition-v1:"+subject;
     const before=validateNutritionRow(key,prior),after=validateNutritionRow(key,next);
     const entry=after.nutrition.diary.entries.at(-1);
     const replay=transition(before,subject,before.revision,{type:"diary",action:{type:"add",entry}});
     return JSON.stringify(replay)===next?entry:null;
    }});
   const reader=makeReader(peerClaims.session_id,peerAuth);
   const postTo=(runtime,sessionCookie,body)=>runtime(new Request(origin+"/bfit/api/customer-service",{method:"POST",body,
    headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:sessionCookie}}));
   const post=body=>postTo(reader,cookie,body);
   const firstFood=snapshot.events.find(e=>e.body.domain==="customer-mixed-diary-addition-v1").body;
   const request={operation:"mixed-diary-pull",account,beforeDigest:firstFood.oldBlobDigest,explicitNutrition:true};
   const issuePull=payload=>JSON.stringify({operation:"confirm-training",payload});
   const mark=lanes.length;
   assert.equal((await post(issuePull({...request,beforeDigest:"0".repeat(64)}))).status,409);
   assert.equal((await post(JSON.stringify(issue))).status,409);
   bridgeScope=()=>scopeRequest(reader,cookie);
   const beforePull=bridgeCalls;
   const divergent=issuePull({...request,beforeDigest:packet.offlineDigest});
   const conflict=async()=>{
    bridgeExpected=divergent;
    bridgeForward=async body=>{
     bridgeExpected=null;
     const reply=await post(body);assert.equal(reply.status,409);
     return reply;
    };
    await runBrowser({phase:"mixed-readback",device:"peer",pull:true,conflict:true});
   };
   await conflict();
   assert.equal(bridgeCalls,beforePull+1);
   const key="bfit-first-pushup-v1";
   const training={operation:"mixed-workout-pull",account,beforeDigest:await sha(new Map(base.rows).get(key)),key,explicitTraining:true};
   assert.equal((await post(issuePull({...training,explicitTraining:false}))).status,409);
   for(const order of [["food","session"],["session","food"]]){
    const queue=order.map(type=>type==="food"?request:training);
    queue.push({...training,beforeDigest:packet.expectedSessionDigest});
    bridgeExpected=issuePull(queue[0]);
    const spent=[];
    let redeem=false;
    bridgeForward=async body=>{
     console.error("mixed-stage="+bridgeCalls);
     bridgeExpected=null;
     const reply=await post(body);
     if(queue.length===1){assert.equal(reply.status,409);queue.shift();return reply;}
     assert.equal(reply.status,200);
     const data=await reply.clone().json(),current=queue[0],kind=current===request?"diary":"workout";
     if(!redeem){
      const {revision,digest,afterDigest,identityRevision,consentRevision,epoch,confirmation}=data;
      assert.equal(data.status,kind+"-pull-ready");assert.equal(revision,5);assert.equal(digest,i.nextDigest);
      assert.equal(afterDigest,current===request?firstFood.newBlobDigest:packet.expectedSessionDigest);
      bridgeExpected=JSON.stringify({...current,revision,digest,afterDigest,identityRevision,consentRevision,epoch,confirmation});
     }else{
      assert.equal(data.status,kind+"-entry-verified");spent.push(body);
      queue.shift();bridgeExpected=issuePull(queue[0]);
     }
     redeem=!redeem;
     return reply;
    };
    await runBrowser({phase:"mixed-readback",device:"device",pull:true,order,key,sessionDigest:packet.expectedSessionDigest,foodDigest:firstFood.newBlobDigest});
    assert.equal(queue.length,0);assert.equal(spent.length,2);
    for(const body of spent)assert.equal((await post(body)).status,409);
   }
   await conflict();
   assert.equal(bridgeCalls,beforePull+12);
   // Same real restricted reader and original linked device snapshot.
   // Deliver only the new family at revision four, not the full head.
   const familyEvent=snapshot.events.find(e=>e.body.domain==="customer-mixed-family-addition-v1").body;
   const familyRequest={operation:"mixed-family-pull",account,key:familyEvent.key,sourceRevision:packet.reviewBinding.sourceRevision,
    sourceDigest:packet.initialIntent.sourceDigest,explicitTraining:true};
   assert.equal((await post(issuePull({...familyRequest,explicitTraining:false}))).status,409);
   assert.equal((await post(issuePull({...familyRequest,key:"bfit-first-pushup-v1"}))).status,409);
   bridgeExpected=issuePull(familyRequest);
   let familyRedeem,spentFamily;
   bridgeForward=async body=>{
    bridgeExpected=null;
    const reply=await post(body);assert.equal(reply.status,200);
    const value=await reply.clone().json();
    if(!familyRedeem){
     assert.equal(value.status,"family-pull-ready");assert.equal(value.revision,5);assert.equal(value.digest,i.nextDigest);
     assert.equal(value.eventRevision,familyEvent.revision);assert.equal(value.afterDigest,familyEvent.newBlobDigest);
     assert(!Object.hasOwn(value,"entry"));
     familyRedeem=JSON.stringify({...familyRequest,...Object.fromEntries(["revision","digest","eventRevision","afterDigest","identityRevision","consentRevision","epoch","confirmation"].map(k=>[k,value[k]]))});
     bridgeExpected=familyRedeem;
    }else{
     assert.equal(value.status,"family-entry-verified");assert.deepEqual(value.entry,{key:familyEvent.key,raw:familyEvent.newRaw});
     spentFamily=body;
    }
    return reply;
   };
   await runBrowser({phase:"mixed-readback",device:"device",familyPull:true,key:familyEvent.key,familyDigest:familyEvent.newBlobDigest});
   assert.equal(bridgeCalls,beforePull+14);assert.equal(spentFamily,familyRedeem);
   assert.equal((await post(spentFamily)).status,409);
   // The same two disk-backed profiles created and independently edited
   // in the source stage now reopen against the actual verified account.
   // Both are ahead of or divergent from the eligible next diary event.
   // No upload, overwrite or automatic merge may be inferred from this hold.
   // Give the primary disk a separate fresh established sign-in. Keep the
   // peer's existing session, and bind each runtime to its own credential.
   const primaryNow=Math.floor(Date.now()/1000);
   const primaryClaims={...claims,session_id:packet.primaryPullSession,iat:primaryNow-1,exp:primaryNow+240};
   assert(primaryClaims.session_id&&new Set([primaryClaims.session_id,peerClaims.session_id,claims.session_id]).size===3);
   const primaryAuth="Bearer "+enc({alg:"ES256"})+"."+enc(primaryClaims)+".fictional";
   const primaryFlow=await flows.begin({explicit:true,kind:"established-sign-in"}),primaryCode=crypto.randomUUID();
   const primarySigned=await createSignin(primaryFlow,primaryCode,primaryAuth)({code:primaryCode,flowRef:primaryFlow.state,browserProof:primaryFlow.cookie.split(";")[0].split("=")[1]});
   assert(primarySigned);
   const primaryCookie=primarySigned.cookie.split(";")[0],primaryRef=await sha(primaryCookie.split("=")[1]);
   assert(new Set([primaryRef,peerRef,ref]).size===3);
   const primaryReader=makeReader(primaryClaims.session_id,primaryAuth);
   const diskReaders={primary:{runtime:primaryReader,cookie:primaryCookie},peer:{runtime:reader,cookie}};
   // Verify distinct live bindings directly, not merely two UI labels.
   assert.equal((await vault.binding(primaryRef)).account,account);
   assert.equal((await vault.binding(peerRef)).account,account);
   assert.equal((await scopeRequest(primaryReader,primaryCookie)).status,200);
   assert.equal((await scopeRequest(reader,cookie)).status,200);
   for(const order of [["primary","peer"],["peer","primary"]]){
    for(const device of order){
     const beforeDigest=device==="primary"?packet.primaryOfflineDigest:packet.offlineDigest;
     assert(/^[a-f0-9]{64}$/.test(beforeDigest));
     const selected=diskReaders[device];
     bridgeScope=()=>scopeRequest(selected.runtime,selected.cookie);
     bridgeExpected=issuePull({...request,beforeDigest});
     bridgeForward=async body=>{
      bridgeExpected=null;
      const reply=await postTo(selected.runtime,selected.cookie,body);assert.equal(reply.status,409);
      return reply;
     };
     await runBrowser({phase:"mixed-readback",device,pull:true,conflict:true,diskReview:true});
    }
   }
   assert.equal(bridgeCalls,beforePull+18);
   // Apply one nonconflicting missing program to the actual peer profile.
   // Its independently edited diary is not the account's diary base.
   assert(Number.isSafeInteger(packet.peerCatchup.sourceRevision)&&/^[a-f0-9]{64}$/.test(packet.peerCatchup.sourceDigest));
   const catchupRequest={...familyRequest,...packet.peerCatchup};
   bridgeScope=()=>scopeRequest(reader,cookie);
   bridgeExpected=issuePull(catchupRequest);
   let catchupRedeem,catchupSpent;
   bridgeForward=async body=>{
    bridgeExpected=null;
    const reply=await post(body);assert.equal(reply.status,200);
    const value=await reply.clone().json();
    if(!catchupRedeem){
     assert.equal(value.status,"family-pull-ready");assert.equal(value.revision,5);assert.equal(value.digest,i.nextDigest);
     assert.equal(value.eventRevision,familyEvent.revision);assert.equal(value.afterDigest,familyEvent.newBlobDigest);
     assert(!Object.hasOwn(value,"entry"));
     catchupRedeem=JSON.stringify({...catchupRequest,...Object.fromEntries(["revision","digest","eventRevision","afterDigest","identityRevision","consentRevision","epoch","confirmation"].map(k=>[k,value[k]]))});
     bridgeExpected=catchupRedeem;
    }else{
     assert.equal(value.status,"family-entry-verified");assert.deepEqual(value.entry,{key:familyEvent.key,raw:familyEvent.newRaw});
     catchupSpent=body;
    }
    return reply;
   };
   await runBrowser({phase:"mixed-readback",device:"peer",diskReview:true,familyPull:true,key:familyEvent.key,familyDigest:familyEvent.newBlobDigest});
   assert.equal(bridgeCalls,beforePull+20);assert.equal(catchupSpent,catchupRedeem);
   assert.equal((await post(catchupSpent)).status,409);
   // Reopen the very same now-updated profile, not an imported snapshot.
   // Its original divergent diary is still held and the added program survives.
   bridgeExpected=issuePull({...request,beforeDigest:packet.offlineDigest});
   bridgeForward=async body=>{
    bridgeExpected=null;const reply=await post(body);assert.equal(reply.status,409);return reply;
   };
   await runBrowser({phase:"mixed-readback",device:"peer",diskReview:true,pull:true,conflict:true,afterCatchup:true,familyKey:familyEvent.key,familyDigest:familyEvent.newBlobDigest});
   assert.equal(bridgeCalls,beforePull+21);
   assert(!lanes.slice(mark).includes("writer")&&lanes.slice(mark).includes("history"));
   assert(await vault.revoke(primaryRef));
   assert.equal((await scopeRequest(primaryReader,primaryCookie)).status,503);
   assert.equal((await scopeRequest(reader,cookie)).status,200);
   assert(await vault.revoke(peerRef));
   assert.equal((await scopeRequest(reader,cookie)).status,503);
   console.log("BFIT_ACCOUNT_TWO_DISK_REVIEW_PASS; same independently edited disk profiles, distinct authenticated sessions, both account reconnect orders, exact local records retained, ineligible diary append held, independent revocation");
  }
  if(qualifyIndependentExport)await qualifyIndependentExport();
 }finally{
  bridgeExpected=null;bridgeForward=null;bridgeScope=null;
  await bridge.shutdown();await closeBrowserConnections();
 }
 assert(await vault.revoke(ref));
 assert.deepEqual(await read(i),[409,hold]);
 console.log("BFIT_LIVE_MIXED_INITIAL_RECOVERY_PASS; established synthetic provider session, TLS restricted receipt and independent history lanes, exact positive readback, wrong intent and revoked session held, no replay writes");
 Deno.exit(0);
}
let accountResponse=null,browserIssued;
if(populated&&bridge){
 // Require the browser's exact explicit request and let the runtime issue
 // its own grant. The peer independently downloads the same reviewed state.
 bridgeScope=ownScope;bridgeExpected=JSON.stringify(exportRequest);
 let issuedReply;
 bridgeForward=async body=>{
  bridgeExpected=null;
  if(bridgeCalls===1){
   console.error("fixture-stage=issued");
   const reply=await runtimePost(JSON.parse(body));
   issuedReply=reply.clone();
   const grant=await reply.clone().json();
   assert.equal(grant.status,"confirmation-ready");
   bridgeExpected=JSON.stringify({...exportRequest,confirmation:grant.confirmation});
   return reply;
  }
  const reply=await runtimePost(JSON.parse(body),exportRuntime,"customer-service");
  console.error("fixture-stage=received");
  assert.equal(reply.status,200);
  assert.equal(await sha(await reply.clone().text()),packet.archiveDigest);
  accountResponse=reply.clone();
  return reply;
 };
 try{
  console.error("fixture-stage=populated");
  assert(["100","125"].includes(packet.portion));
  await runBrowser({phase:"history",portion:packet.portion,revision:packet.revision,archiveDigest:packet.archiveDigest});
  assert.equal(bridgeCalls,2);assert(accountResponse);
 }finally{await bridge.shutdown();await closeBrowserConnections();}
 browserIssued=issuedReply;
}
const issued=browserIssued??await runtimePost(exportRequest);
assert.equal(issued.status,200);
const exportGrant=await issued.json();
assert.equal(exportGrant.status,"confirmation-ready");
if(populated){
 console.error("fixture-stage=populated");
 const payload={...exportRequest,confirmation:exportGrant.confirmation};
 const download=()=>runtimePost(payload,exportRuntime,"customer-service");
 const response=accountResponse??await download();
 assert.equal(response.status,200);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.equal(response.headers.get("content-disposition"),'attachment; filename="bfit-training-export.json"');
 const body=await response.text(),archive=JSON.parse(body);
 assert.equal(await sha(body),packet.archiveDigest);
 assert.equal(archive.revision,packet.revision);
 assert(archive.workouts.length>=2&&archive.nutrition.diary.entries.length>0&&archive.habits);
 assert(lanes.includes("history"));
 const replay=await download();
 assert.equal(replay.status,409);assert.deepEqual(await replay.json(),hold);
 assert(!lanes.includes("writer"));
 // The original initial mixed intent is real, but this account has since
 // advanced to partition history. A verified session must not retire it
 // using the current partition digest or a native receipt. This exercises
 // the actual restricted history lane in disposable PostgreSQL.
 const initial=packet.initialIntent;
 assert.equal(initial.operation,"mixed-initial-receipt");
 assert.equal(initial.account,account);
 const stale={...initial,operation:"current-mixed-initial-head"};
 const historyCalls=()=>lanes.filter(l=>l==="history").length;
 const beforeMixed=historyCalls();
 const disabledMixed=await runtimePost(stale,exportRuntime,"customer-service");
 assert.equal(disabledMixed.status,409);assert.deepEqual(await disabledMixed.json(),hold);
 assert.equal(historyCalls(),beforeMixed);
 const mixedRuntime=createCustomerRuntime({...runtimeOptions,allowReceiptRecovery:true,allowMixedInitialRecovery:true});
 const deniedAccount=await runtimePost({...stale,account:crypto.randomUUID()},mixedRuntime,"customer-service");
 assert.equal(deniedAccount.status,409);assert.deepEqual(await deniedAccount.json(),hold);
 assert.equal(historyCalls(),beforeMixed);
 const staleReply=await runtimePost(stale,mixedRuntime,"customer-service");
 assert.equal(staleReply.status,409);assert.deepEqual(await staleReply.json(),hold);
 assert.equal(historyCalls(),beforeMixed+1);
 assert(!lanes.includes("writer"));
 console.log("BFIT_LIVE_MIXED_STALE_HEAD_HOLD_PASS; authenticated restricted history lane; original initial intent held at later partition head; no writes");
 // Leave one real unconsumed grant per session for the deletion fence.
 const pending=await runtimePost(exportRequest);
 assert.equal(pending.status,200);
 assert.equal((await pending.json()).status,"confirmation-ready");
 console.log("BFIT_POPULATED_RUNTIME_PASS; established session, TLS, PostgreSQL grant, mixed archive and replay denial");
}else{
const binding={sessionRef:ref,subject:claims.sub,session:claims.session_id,account,
 operation:exportRequest.operation,requestDigest:await sha(JSON.stringify(exportRequest))};
const contenders=await Promise.all([1,2].map(()=>confirmations.consume(exportGrant.confirmation,binding)));
assert.deepEqual(contenders.sort(),[false,true]);
assert.equal(await confirmations.consume(exportGrant.confirmation,binding),false);
const denied=await runtimePost({...exportRequest,confirmation:exportGrant.confirmation},exportRuntime,"customer-service");
assert.equal(denied.status,409);assert.deepEqual(await denied.json(),hold);
console.log("BFIT_EXPORT_POSTGRES_CONFIRMATION_PASS; runtime opt-in, writes disabled; competing transactions; replay denied");
const state=enrolled.consent;
console.error("fixture-stage=consent");
const enabled=await call(await confirm({operation:"enable-sync",account,identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch,explicit:true}));
assert.equal(enabled.enabled,true);
const request=async(snapshot,op,extra={})=>{const proof=await source(claims.sub,JSON.stringify(snapshot));assert.equal(proof.status,"source-subset-reviewed");return {operation:op,account,request:crypto.randomUUID(),identityRevision:enabled.identityRevision,consentRevision:enabled.consentRevision,epoch:enabled.epoch,sourceRevision:proof.sourceRevision,sourceDigest:proof.sourceDigest,nextDigest:proof.nextDigest,explicit:true,source:JSON.stringify(snapshot),...extra};};
const first=await request(packet.snapshot,"initial-link");
const receipt={operation:"initial-receipt",account,request:first.request,nextDigest:first.nextDigest};
assert.deepEqual(await call(receipt),hold);
console.error("fixture-stage=write");
const initial=await confirm(first);
assert.deepEqual(await call(initial),{status:"committed",revision:1,digest:first.nextDigest,releaseAdmission:false});
assert.deepEqual(await call(initial),hold);
assert.deepEqual(await call(receipt),{status:"receipt-verified",revision:1,digest:first.nextDigest,releaseAdmission:false});
at=packet.increment.fixtureClock;
console.error("fixture-stage=increment");
const second=await request(packet.increment.snapshot,"increment",{baseRevision:1,baseDigest:first.nextDigest});
const nextReceipt={operation:"increment-receipt",account,request:second.request,baseRevision:1,baseDigest:first.nextDigest,nextDigest:second.nextDigest,sourceDigest:second.sourceDigest};
assert.deepEqual(await call(nextReceipt),hold);
// Simulate the client losing the response after the server commits. Only
// the harness observes the response. Recovery has just the original intent.
const guestBefore=JSON.stringify(packet.increment.snapshot);
let confirmedIncrement;
const expectedScope={status:"receipt-scope-verified",scope:{subject:claims.sub,account},releaseAdmission:false};
assert.equal((await scopeRequest(createCustomerRuntime(runtimeOptions),"__Host-bfit-customer="+cookie)).status,503);
const ownScopeResponse=await ownScope();assert.equal(ownScopeResponse.status,200);assert.deepEqual(await ownScopeResponse.json(),expectedScope);
const sendConfirmed=body=>http(new Request(origin+"/bfit/api/customer-service",{method:"POST",
 headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json","cookie":"__Host-bfit-customer="+cookie},body}));
try{
 if(bridge){
  browserPhase=true;
  const settings={...runtimeOptions,allowReceiptRecovery:true,allowTrainingWrites:true};
  const training=createCustomerRuntime({...settings,allowTrainingConfirmation:true});
  const send=payload=>runtimePost(payload,training,"customer-service");
  const issuance={operation:"confirm-training",payload:second};
  // Independent rejection cases use separate transactions before issuance.
  const denied=await Promise.all([
   runtimePost(issuance,createCustomerRuntime(settings),"customer-service"),
   send({...issuance,payload:{...second,explicit:false}}),
   send({...issuance,payload:{...second,account:claims.sub}}),
   send({...issuance,payload:{...second,consentRevision:second.consentRevision+1}})
  ]);
  for(const reply of denied)assert.equal(reply.status,409);
  bridgeExpected=JSON.stringify(issuance);bridgeScope=ownScope;bridgeCalls=0;
  bridgeForward=async body=>{
   bridgeExpected=null;
   const response=await send(JSON.parse(body));
   if(!confirmedIncrement&&response.status===200){
    const grant=await response.clone().json();
    assert.equal(grant.status,"confirmation-ready");
    confirmedIncrement={...second,confirmation:grant.confirmation};
    bridgeExpected=JSON.stringify(confirmedIncrement);
   }
   return response;
  };
  console.error("fixture-stage=browser-write");
  await runBrowser({phase:"write",request:second,intent:nextReceipt});
  await closeBrowserConnections();
  assert.equal(bridgeCalls,2);
  bridgeExpected=null;bridgeForward=null;bridgeScope=null;
 }else{
  confirmedIncrement=await confirm(second);
  const lost=await sendConfirmed(JSON.stringify(confirmedIncrement));
  assert.equal(lost.status,200);
  assert.deepEqual(await lost.json(),{status:"committed",revision:2,digest:second.nextDigest,releaseAdmission:false});
 }
assert.deepEqual(await call(confirmedIncrement),hold);
{
 const now=Math.floor(Date.now()/1000);
 browserPhase=browserLive;
 console.error("fixture-stage=peer");
 const peerClaims={...claims,session_id:packet.recoverySession,iat:now-1,exp:now+240};
 assert(peerClaims.session_id&&peerClaims.session_id!==claims.session_id);
 const peerAuth="Bearer "+enc({alg:"ES256"})+"."+enc(peerClaims)+".fictional";
 const f=await flows.begin({explicit:true,kind:"established-sign-in"});assert(f);
 const peerCode=crypto.randomUUID();
 const peer=await createSignin(f,peerCode,peerAuth)({code:peerCode,flowRef:f.state,browserProof:f.cookie.split(";")[0].split("=")[1]});
 assert(peer);
 const peerCookie=peer.cookie.split(";")[0],peerRef=await sha(peerCookie.split("=")[1]);
 assert.notEqual(peerRef,ref);
 const options={...runtimeOptions,allowReceiptRecovery:true,fetcher:async(url,opts)=>{
  assert.equal(url,claims.iss+"/user");assert.equal(opts.headers.authorization,peerAuth);
  return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{headers:{"content-type":"application/json"}});
 }};
 const post=async(body,admitted=true)=>{
  // Recreate the application between requests using server-owned key material.
  const runtime=createCustomerRuntime({...options,allowReceiptRecovery:admitted});
  return runtime(new Request(origin+"/bfit/api/customer-service",{method:"POST",
   headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:peerCookie},body:JSON.stringify(body)}));
 };
 const mark=lanes.length;
 // Receipt-only recovery must reject altered intent fields independently,
 // without accessing the writer lane or changing the committed history.
 await Promise.all([
  {...nextReceipt,baseRevision:2},
  {...nextReceipt,baseDigest:"0".repeat(64)},
  {...nextReceipt,nextDigest:"0".repeat(64)},
  {...nextReceipt,sourceDigest:"0".repeat(64)},
  {...nextReceipt,account:claims.sub},
  {...nextReceipt,request:crypto.randomUUID()}
 ].map(async altered=>{
  const response=await post(altered);
  assert.equal(response.status,409);
  assert.deepEqual(await response.json(),hold);
 }));
 assert(!lanes.slice(mark).includes("writer"));
 console.log("BFIT_RECOVERY_INTENT_BINDING_PASS; five altered receipt bindings denied; writer unused");
 assert.equal((await post(nextReceipt,false)).status,503);
 assert.equal((await post(confirmedIncrement)).status,409);

 const expected={status:"receipt-verified",revision:2,digest:second.nextDigest,releaseAdmission:false};
 for(const response of await Promise.all([post(nextReceipt),post(nextReceipt)])){
  assert.equal(response.status,200);assert.deepEqual(await response.json(),expected);
 }
 assert(!lanes.slice(mark).includes("writer"));
 const peerHistory=await transactions.history({claims:peerClaims,account});
 assert.equal(peerHistory.revision,2);assert.equal(peerHistory.digest,second.nextDigest);
 assert.equal(JSON.stringify(peerHistory.rows),packet.increment.proof.nextRaw);
 assert.equal(JSON.stringify(packet.increment.snapshot),guestBefore);
 if(bridge){
  browserPhase=true;
  const headRequest={operation:"current-training-head",account};
  assert.equal((await post(headRequest)).status,409);
  const readRuntime=createCustomerRuntime({...options,allowHistoryHead:true});
  bridgeExpected=JSON.stringify(nextReceipt);bridgeScope=()=>scopeRequest(readRuntime,peerCookie);bridgeCalls=0;
  bridgeForward=async body=>{
   bridgeExpected=bridgeCalls===1?JSON.stringify(headRequest):null;
   return readRuntime(new Request(origin+"/bfit/api/customer-service",{method:"POST",
    headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:peerCookie},body}));
  };
  console.error("fixture-stage=browser-read");
  await runBrowser({phase:"recover",receipt:expected,intent:nextReceipt});
  assert.equal(bridgeCalls,2);
  console.log("BFIT_BROWSER_TRAINING_CONFIRMATION_AND_HEAD_PASS; runtime-issued grant, lost response, peer history read and retirement");
  assert(!lanes.slice(mark).includes("writer"));
  bridgeExpected=null;bridgeForward=null;bridgeScope=null;
 }
 // Transfer only synthetic receipt metadata from the real disposable
 // service to the browser qualification. No credentials, grant or rows.
 if(process.env.BFIT_BROWSER_RECEIPT_EVIDENCE==="1"){
  const response=await post(nextReceipt);
  assert.equal(response.status,200);
  const observed=await response.json();assert.deepEqual(observed,expected);
  writeFileSync(join(root,"bfit-browser-receipt-evidence.json"),JSON.stringify({
   scope:{subject:claims.sub,account},intent:nextReceipt,receipt:observed,
   head:{subject:claims.sub,account,revision:peerHistory.revision,digest:peerHistory.digest}
  }),{flag:"wx",mode:0o600});
 }
 assert(await vault.revoke(peerRef));
 assert.equal((await post(nextReceipt)).status,409);
 assert.equal((await scopeRequest(createCustomerRuntime(options),peerCookie)).status,503);
 console.log("BFIT_RECEIPT_SCOPE_FENCE_PASS; private opt-in, current authenticated subject and account, revoked session denied");
 console.log("BFIT_SECOND_SESSION_RECOVERY_PASS; lost response, second PKCE session and fresh runtimes, exact receipt and history, no duplicate write, revoked session denied");
}
}finally{if(bridge)await bridge.shutdown();await closeBrowserConnections();}
assert.deepEqual(await call(nextReceipt),{status:"receipt-verified",revision:2,digest:second.nextDigest,releaseAdmission:false});
console.error("fixture-stage=history");
const history=await transactions.history({claims,account});
assert.equal(history.revision,2);assert.equal(JSON.stringify(history.rows),packet.increment.proof.nextRaw);
const stale=await confirm({...second,request:crypto.randomUUID()});
const [foreign,injected,staleResult,inspected]=await Promise.all([
 call({...nextReceipt,account:claims.sub}),call({...nextReceipt,claims}),call(stale),call({operation:"inspect",account})
]);
for(const rejected of [foreign,injected,staleResult])assert.deepEqual(rejected,hold);
assert.deepEqual(inspected,enabled.status==="control-applied"?{...enabled,status:"account-state"}:enabled);
assert(providerCalls>0&&liveChecks===providerCalls);
console.error("fixture-stage=retire");
assert(await confirmations.revokeSession(ref));
assert(await vault.revoke(ref));
assert.equal(await resolver(ref),null);
assert.deepEqual(await call(nextReceipt),hold);
sessionLive=false;

assert.equal(new Set(lanes).size,5);
console.log("BFIT_CUSTOMER_DENO_EDGE_SERVICE_PASS; locked_native_driver=true; tls=true; five_lanes=true; actual_native_browser_source=true; independent_strength_replay=true; enrollment_bootstrap=real_sql; pkce_flow=postgres; provider=simulated; encrypted_session=postgres; live_fence=postgres; confirmation=postgres; transport=fetch; hosted=false");
}
