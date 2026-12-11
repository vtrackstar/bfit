// Real locked driver, four restricted logins, sealed native browser sources.
// Disposable CI only, never connects to provider or accepts production data.
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createEdgeConfirmationStore} from "../customer-edge-confirmation-store.mjs";
import {createCustomerCredentialVault} from "../customer-credential-vault-candidate.mjs";
import {createCustomerSessionResolver} from "../customer-session-resolver-candidate.mjs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {Client} from "jsr:@db/postgres@0.19.5";
import {createCustomerDenoDriver} from "../customer-deno-driver-candidate.mjs";
import process from "node:process";
import {Buffer} from "node:buffer";
import {createEstablishedSignIn} from "../customer-established-signin-candidate.mjs";
import {createCustomerPkceFlowStore} from "../customer-pkce-flow-store.mjs";
import {createCustomerEdgeTransactions} from "../customer-edge-transaction-candidate.mjs";
import {createCustomerEdgeService} from "../customer-edge-service-candidate.mjs";
import {createCustomerEdgeHttp} from "../customer-edge-http-candidate.mjs";
import {reviewCustomerNativeSource} from "../customer-native-source-subset-review.mjs";
import {reviewMilestoneTransition} from "../../app-integration/milestone-transition-review.fixture.mjs";
import {sha,strict} from "../customer-edge-native-replay.mjs";
assert.equal(process.env.CI,"true");
assert.equal(process.env.BFIT_CUSTOMER_SUBSET_SQL,"1");
const {packet,claims,passwords}=JSON.parse(readFileSync(0,"utf8"));
const root=process.env.RUNNER_TEMP;
const {createRequestSnapshotReview}=await import(pathToFileURL(join(root,"bfit-request-clock-native-review-candidate","review.mjs")).href);
const {replayStrength}=await import(pathToFileURL(join(root,"bfit-portable-increment-replay-candidate","strength-replay.mjs")).href);
const ca=readFileSync(join(root,"bfit-subset-tls","root.crt"),"utf8");
const names={control:"bfit_customer_control_login",receipt:"bfit_customer_receipt_login",history:"bfit_customer_history_login",writer:"bfit_customer_native_write_login"};
const project="plymigufepnnlzgybpuh";
const lanes=[];
const FixtureClient=class extends Client{
 constructor(options){
  const lane=Object.keys(names).find(k=>options.user===names[k]+"."+project);
  assert(lane);lanes.push(lane);
  super({...options,hostname:"bfit-db-fixture.test",port:5432,database:"bfit_synthetic",user:"bfit_lane_fixture_"+lane});
 }
};
const connect=createCustomerDenoDriver({enabled:true,Client:FixtureClient,readLane:lane=>({host:"aws-2-us-east-1.pooler.supabase.com",port:6543,database:"postgres",user:names[lane]+"."+project,password:passwords[lane],ca})});
const transactions=createCustomerEdgeTransactions({enabled:true,connectLane:connect});
const hold={status:"review-required",releaseAdmission:false};
let cookie="a".repeat(64),ref=await sha(cookie);
const dir=mkdtempSync(join(root,"bfit-direct-confirmation-")),db=new DatabaseSync(join(dir,"confirmation.sqlite"));
const storage={sql:{exec(s,...a){return {toArray:()=>db.prepare(s).all(...a)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
const confirmations=createEdgeConfirmationStore({storage});
let account=null,at=packet.fixtureClock,sessionLive=true;
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const vault=createCustomerCredentialVault({storage,key});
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
const service=createCustomerEdgeService({enabled:true,transactions,resolveSession:async token=>token===ref&&sessionLive?(account===null?{account:null,claims}:await resolver(token)):null,consumeConfirmation:confirmations.consume,reviewNative:source,reviewTransition});
const http=createCustomerEdgeHttp({enabled:true,service});
const origin="https://bfit-app.trainwithbfit.workers.dev";
const call=async p=>{
 const body=JSON.stringify(p);
 const response=await http(new Request(origin+"/bfit/api/customer-service",{method:"POST",headers:{"origin":origin,"sec-fetch-site":"same-origin","content-type":"application/json","cookie":"__Host-bfit-customer="+cookie},body}));
 assert([200,409].includes(response.status));assert.equal(response.headers.get("cache-control"),"private, no-store");assert.equal(response.headers.get("set-cookie"),null);
 const v=await response.json();assert.equal(response.status,v.status==="review-required"?409:200);return v;
};
const confirm=async p=>{const ticket=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:p.operation,requestDigest:await sha(JSON.stringify(p))},{explicit:true});assert(ticket);return {...p,confirmation:ticket};};
const enrolled=await call(await confirm({operation:"enroll",explicit:true}));assert.equal(enrolled.status,"account-ready");
account=enrolled.accountId;
// Use actual private PKCE exchange/bootstrap candidate for the established
// account. Provider network and initial account enrollment are simulated.
const flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
const flows=createCustomerPkceFlowStore({storage,key:flowKey});
assert.equal(await flows.begin({kind:"established-sign-in"}),null);
const flow=await flows.begin({explicit:true,kind:"established-sign-in"});assert(flow);
const flowRef=flow.state,browserProof=flow.cookie.split(";")[0].split("=")[1],code=crypto.randomUUID();
const reopened=createCustomerPkceFlowStore({storage,key:flowKey});
assert.equal(await reopened.consume(flowRef,"f".repeat(64)),null);
const signin=createEstablishedSignIn({enabled:true,publishableKey:"sb_publishable_fixture-only",vault,
 consumeFlow:reopened.consume,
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
const signed=await signin({code,flowRef,browserProof});assert(signed);
cookie=signed.cookie.split(";")[0].split("=")[1];ref=await sha(cookie);
assert.equal(await signin({code,flowRef,browserProof}),null);
assert.deepEqual(await resolver(ref),{account,claims});
assert(!readFileSync(join(dir,"confirmation.sqlite")).includes(Buffer.from(authorization)));
const state=enrolled.consent;
const enabled=await call(await confirm({operation:"enable-sync",account,identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch,explicit:true}));
assert.equal(enabled.enabled,true);
const request=async(snapshot,op,extra={})=>{const proof=await source(claims.sub,JSON.stringify(snapshot));assert.equal(proof.status,"source-subset-reviewed");return {operation:op,account,request:crypto.randomUUID(),identityRevision:enabled.identityRevision,consentRevision:enabled.consentRevision,epoch:enabled.epoch,sourceRevision:proof.sourceRevision,sourceDigest:proof.sourceDigest,nextDigest:proof.nextDigest,explicit:true,source:JSON.stringify(snapshot),...extra};};
const first=await request(packet.snapshot,"initial-link");
const receipt={operation:"initial-receipt",account,request:first.request,nextDigest:first.nextDigest};
assert.deepEqual(await call(receipt),hold);
const initial=await confirm(first);
assert.deepEqual(await call(initial),{status:"committed",revision:1,digest:first.nextDigest,releaseAdmission:false});
assert.deepEqual(await call(initial),hold);
assert.deepEqual(await call(receipt),{status:"receipt-verified",revision:1,digest:first.nextDigest,releaseAdmission:false});
at=packet.increment.fixtureClock;
const second=await request(packet.increment.snapshot,"increment",{baseRevision:1,baseDigest:first.nextDigest});
const nextReceipt={operation:"increment-receipt",account,request:second.request,baseRevision:1,baseDigest:first.nextDigest,nextDigest:second.nextDigest,sourceDigest:second.sourceDigest};
assert.deepEqual(await call(nextReceipt),hold);
assert.deepEqual(await call(await confirm(second)),{status:"committed",revision:2,digest:second.nextDigest,releaseAdmission:false});
assert.deepEqual(await call(nextReceipt),{status:"receipt-verified",revision:2,digest:second.nextDigest,releaseAdmission:false});
const history=await transactions.history({claims,account});
assert.equal(history.revision,2);assert.equal(JSON.stringify(history.rows),packet.increment.proof.nextRaw);
assert.deepEqual(await call({...nextReceipt,account:claims.sub}),hold);
assert.deepEqual(await call({...nextReceipt,claims}),hold);
assert.deepEqual(await call(await confirm({...second,request:crypto.randomUUID()})),hold);
assert.deepEqual(await call({operation:"inspect",account}),enabled.status==="control-applied"?{...enabled,status:"account-state"}:enabled);
assert(providerCalls>0&&liveChecks===providerCalls);
assert(await confirmations.revokeSession(ref));
assert(await vault.revoke(ref));
assert.equal(await resolver(ref),null);
assert.deepEqual(await call(nextReceipt),hold);
sessionLive=false;
db.close();rmSync(dir,{recursive:true,force:true});
assert.equal(new Set(lanes).size,4);
console.log("BFIT_CUSTOMER_DENO_EDGE_SERVICE_PASS; locked_native_driver=true; tls=true; four_lanes=true; actual_native_browser_source=true; independent_strength_replay=true; enrollment_bootstrap=simulated; established_signin=integrated; pkce_flow=sqlite; provider=simulated; encrypted_session=sqlite; live_fence=postgres; confirmation=sqlite; transport=fetch; hosted=false");
