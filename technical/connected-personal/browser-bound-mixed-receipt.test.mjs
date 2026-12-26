import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createBrowserBoundMixedReceipt} from "./browser-bound-mixed-receipt.mjs";
const sha=v=>createHash("sha256").update(v).digest("hex");
const issuer="https://fictional.supabase.co/auth/v1",subject="11111111-1111-4111-8111-111111111111",account="22222222-2222-4222-8222-222222222222",session="33333333-3333-4333-8333-333333333333",t=1800000000;
const input={browserToken:"a".repeat(64),sessionToken:"b".repeat(64)};
const review={account,request:"44444444-4444-4444-8444-444444444444",identityRevision:1,consentRevision:0,epoch:1,sourceDigest:sha("source"),nextDigest:sha("target"),explicitTraining:true,explicitNutrition:true};
function setup(o={}){
 let active=true,gen=0,open=true,identityRevision=1,reads=0,proofs=0;
 const binding=()=>({ref:sha(input.sessionToken),account,subject,session,generation:gen,issuedAt:t-10,expiresAt:t+100,localUntil:t+3600});
 const receipt={status:"receipt-verified",subject,account,request:review.request,sourceDigest:review.sourceDigest,revision:1,digest:review.nextDigest,uploadAuthorized:false,releaseAdmission:false};
 const f={logout:()=>active=false,rotate:()=>gen++,close:()=>open=false,revise:()=>identityRevision++,reads:()=>reads,proofs:()=>proofs};
 const check=createBrowserBoundMixedReceipt({enabled:o.enabled??true,issuer,clock:()=>t,admit:async()=>open,browserFence:{atomicPublication:true,snapshot:async(browser,ref)=>active&&browser===input.browserToken&&ref===binding().ref?{epoch:0,binding:binding()}:null},vault:{get:async()=>active?{binding:binding(),authorization:"Bearer header.payload.signature"}:null},verifyProvider:async()=>{proofs++;return {claims:{sub:subject,session_id:session,iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,iat:t-10,exp:t+100},user:{id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-01-01T00:00:00Z"}};},inspectSession:async()=>({subject,sessionId:session,active:true,restrictedTrial:true,accountId:account,identityRevision,lifecycle:"active"}),readReceipt:async(c,r)=>{reads++;assert.equal(c.sub,subject);assert.deepEqual(r,review);if(o.during)await o.during(f);return {...receipt,...o.receipt};}});
 return {...f,run:(i=input,r=review)=>check(i,r)};
}
let n=0;async function check(name,fn){await fn();n++;console.log("PASS "+name);}
const held=r=>assert.equal(r.status,"review-required");
await check("default off receipt does not read provider or database",async()=>{const f=setup({enabled:false});held(await f.run());assert.equal(f.reads(),0);assert.equal(f.proofs(),0);});
await check("receipt is bound to authenticated browser and exact migration intent",async()=>{const f=setup(),v=await f.run();assert.equal(v.status,"receipt-verified");assert.equal(v.operation,"mixed-initial-receipt");assert.equal(v.uploadAuthorized,false);assert.equal(f.reads(),1);assert.equal(f.proofs(),2);});
await check("wrong browser session or account cannot query receipt",async()=>{const f=setup();held(await f.run({...input,browserToken:"c".repeat(64)}));held(await f.run({...input,sessionToken:"c".repeat(64)}));held(await f.run(input,{...review,account:subject}));assert.equal(f.reads(),0);});
await check("mismatched receipt evidence rejected",async()=>{for(const receipt of [{sourceDigest:sha("other")},{digest:sha("other")},{revision:2},{subject:account},{request:subject},{uploadAuthorized:true}])held(await setup({receipt}).run());});
await check("logout or credential rotation during receipt denies result",async()=>{for(const during of [f=>f.logout(),f=>f.rotate()])held(await setup({during}).run());});
await check("gate closure or identity revision change during receipt denies result",async()=>{for(const during of [f=>f.close(),f=>f.revise()])held(await setup({during}).run());});
console.log("PASS "+n+" browser-bound receipt adapter cases; dependency doubles, no writer");
