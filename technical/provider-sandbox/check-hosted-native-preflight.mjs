// Hosted protocol rehearsal using the real sealed native validator and the
// actual browser-captured records. Provider responses are controlled fixtures.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {preflight} from "./hosted-history-preflight/preflight.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
const dir=process.env.RUNNER_TEMP,rows=JSON.parse(readFileSync(join(dir,"bfit-native-qa-rows.json"),"utf8"));
const packet=JSON.parse(readFileSync(join(dir,"bfit-native-qa-source.json"),"utf8")),now=packet.fixtureNow,RealDate=Date;
assert(Number.isSafeInteger(now)&&Math.abs(now-RealDate.now())<=2*86400000);
globalThis.Date=new Proxy(RealDate,{construct(t,a){return Reflect.construct(t,a.length?a:[now]);},apply(){return new RealDate(now).toString();},get(t,k,r){return k==="now"?()=>now:Reflect.get(t,k,r);}});
try{
 const {reviewNativeRows}=await import(pathToFileURL(join(dir,"bfit-portable-native-review","review.mjs")).href);
 const payload=JSON.stringify(rows),digest=createHash("sha256").update(payload).digest("hex"),account="11111111-1111-4111-8111-111111111111";
 const state={status:"account-state",lifecycle:"active",enabled:true,identityRevision:2,consentRevision:2,epoch:3,releaseAdmission:false};
 const head={status:"readback",revision:1,digest,payload,releaseAdmission:false};
 const q={account,revision:1,digest};
 async function run({packet=q,first=head,second=first,before=state,after=before,session=true,finalSession=session,authenticated=true,review=reviewNativeRows}={}){
  let reads=0,controls=0,sessions=0;const called=[];
  const fetcher=async (url,init)=>{
   assert.equal(init.method,"POST");assert.equal(init.redirect,"error");assert.equal(init.headers.authorization,"Bearer fixture.token.value");
   const name=new URL(url).pathname.split("/").at(-1);called.push(name);
   let data;
   if(name==="bfit_qa_session_active")data=sessions++?finalSession:session;
   else if(name==="bfit_account_control"){assert.equal(JSON.parse(init.body).p_operation,"inspect");data=controls++?after:before;}
   else if(name==="bfit_qa_history_read")data=reads++?second:first;
   else throw Error("unexpected endpoint");
   return new Response(JSON.stringify(data),{headers:{"content-type":"application/json"}});
  };
  const handle=preflight({publishableKey:"fixture",authenticate:async()=>new Response(null,{status:authenticated?200:401}),fetcher,reviewNative:review});
  const response=await handle(new Request("https://fixture.invalid",{method:"POST",headers:{authorization:"Bearer fixture.token.value","content-type":"application/json"},body:JSON.stringify(packet)}));
  const body=await response.json();assert.equal(body.uploadAuthorized,false);assert.equal(body.releaseAdmission,false);assert(!Object.hasOwn(body,"payload"));
  return {status:response.status,body,called};
 }
 const positive=await run();assert.equal(positive.status,200);assert.equal(positive.body.nativeSemanticsVerified,true);assert.equal(positive.called.length,6);
 const legacy=await run({review:null});assert.equal(legacy.status,200);assert.equal(legacy.body.nativeSemanticsVerified,false);
 for(const o of [{authenticated:false},{session:false},{before:{...state,enabled:false}},{after:{...state,epoch:4}},{finalSession:false},{second:{...head,revision:2}},{packet:{...q,digest:"0".repeat(64)}},{packet:{...q,verified:true}}]){
  const r=await run(o);assert(r.status>=400);assert.equal(r.body.nativeSemanticsVerified,false);
 }
 for(let i=0;i<9;i++){
  const bad=structuredClone(rows);bad[i][1]="null";const payload=JSON.stringify(bad),digest=createHash("sha256").update(payload).digest("hex");
  const r=await run({packet:{...q,digest},first:{...head,payload,digest}});assert.equal(r.status,409);assert.equal(r.body.nativeSemanticsVerified,false);
 }
 console.log("HOSTED_NATIVE_PROTOCOL_FIXTURE_PASS; real_native_validators=true; denials=17; write_authority=false; live_provider=false");
}finally{globalThis.Date=RealDate;}
