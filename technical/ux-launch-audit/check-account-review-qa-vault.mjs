// Local synthetic credential only; real SQLite and WebCrypto, no network.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createQaCredentialVault} from "./account-review-qa-vault.mjs";
import {createQaReviewProvider} from "./account-review-qa-provider.mjs";
import {assembleQaReviewService} from "./assembled-qa-review-service.mjs";
import {createQaPkceExchange} from "./account-review-qa-pkce-exchange.mjs";
import {createQaPkceFlow} from "./account-review-qa-pkce-flow.mjs";
import {createAttendedQaSignInHttp} from "./attended-qa-sign-in-http.mjs";
import {buildFictionalExport} from "../provider-sandbox/attended-qa-fictional-export.fixture.mjs";
const root=mkdtempSync(join(tmpdir(),"bfit-qa-vault-")),file=join(root,"fixture.sqlite");
let db,now=1796990000000,n=0;
const ok=v=>{assert(v);n++;};
const account="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",subject="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",session="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const authorization="Bearer "+enc({alg:"ES256"})+"."+enc({iss:BASE+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:subject,session_id:session,iat:Math.floor(now/1000)-10,exp:Math.floor(now/1000)+600})+".fictional";
const b={authorization,account,subject,session,expiresAtMs:now+60000},ref="1".repeat(64),rival="2".repeat(64);
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),wrong=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
function openStorage(){
 db=new DatabaseSync(file);
 return {sql:{exec(q,...args){const s=db.prepare(q);return {toArray:()=>s.all(...args)};}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const out=fn();db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}}};
}
function open(k=key){
 return createQaCredentialVault({storage:openStorage(),key:k,qaAccount:account,qaSubject:subject,clock:()=>now,capacity:2});
}
try{
 let v=open();ok(await v.create(ref,b));
 ok(!await v.create(ref,b));ok(!await v.create(rival,b));
 ok(!await v.create(rival,{...b,subject:account}));ok(!await v.create(rival,{...b,refreshToken:"fictional"}));
 const row=db.prepare("SELECT nonce,ciphertext FROM qa_review_credential").get();
 ok(row.nonce.length===12&&row.ciphertext.length>authorization.length);ok(!Buffer.from(row.ciphertext).includes(Buffer.from(authorization)));
 db.close();ok(!readFileSync(file).includes(Buffer.from(authorization)));v=open();
 ok((await v.get(ref)).authorization===authorization);db.close();v=open(wrong);
 ok(await v.get(ref)===null);db.close();v=open();
 db.prepare("UPDATE qa_review_credential SET expiresAtMs=expiresAtMs+1").run();ok(await v.get(ref)===null);
 db.prepare("UPDATE qa_review_credential SET expiresAtMs=expiresAtMs-1").run();
 ok((await v.get(ref)).authorization===authorization);
 const consumed=await Promise.all([v.consume(ref),v.consume(ref)]);ok(consumed.filter(Boolean).length===1);ok(await v.get(ref)===null);
 ok(await v.create(ref,b));const changed=Uint8Array.from(row.ciphertext);changed[0]^=1;
 db.prepare("UPDATE qa_review_credential SET ciphertext=? WHERE ref=?").run(changed,ref);ok(await v.get(ref)===null);ok(await v.consume(ref)===null);
 ok(await v.create(ref,b));now=b.expiresAtMs;ok(await v.get(ref)===null);ok(await v.prune()===1);ok(await v.prune()===0);
 // Exercise the existing QA provider connector with persistent ciphertext,
 // verified mixed inventory and fictional provider responses.
 now-=60000;ok(await v.create(ref,b));
 const plan=JSON.parse(readFileSync("technical/provider-sandbox/attended-qa-fictional-plan.json","utf8"));
 const {exportResponse,trusted}=await buildFictionalExport(plan);
 let active=true;
 const json=x=>new Response(JSON.stringify(x),{headers:{"content-type":"application/json"}});
 const inv={account,subject,session,identityRevision:1,consentRevision:2,consentEpoch:2,head:trusted.head,anchors:exportResponse.export.anchors,events:exportResponse.export.events,releaseAdmission:false};
 const fetcher=async(url,opt)=>{
  assert.equal(opt.headers.authorization,authorization);assert.equal(opt.redirect,"error");
  switch(url){
   case BASE+"/auth/v1/user":return json({id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-12-01T00:00:00Z"});
   case BASE+"/rest/v1/rpc/bfit_qa_session_active":return json(active);
   case BASE+"/rest/v1/rpc/bfit_account_control":return json({status:"account-state",lifecycle:"active",identityRevision:1,consentRevision:2,epoch:2,enabled:true,uploadAuthorized:false,releaseAdmission:false});
   case BASE+"/rest/v1/rpc/bfit_fixture_mixed_inventory":return json({status:"qa-inventory",...inv});
   case BASE+"/rest/v1/rpc/bfit_fixture_mixed_export":return json({status:"qa-training-export",...inv,completeAccountExport:false});
   case BASE+"/auth/v1/logout?scope=local":active=false;return new Response(null,{status:204});
   default:throw Error("unexpected endpoint");
  }
 };
 const provider=createQaReviewProvider({publishableKey:"sb_publishable_fixture_only",qaAccount:account,qaSubject:subject,vault:v,fetcher,clock:()=>now});
 const binding={providerRef:ref,account,subject,session,expiresAtMs:b.expiresAtMs};
 const c=await provider.resolveContext(binding);ok(c?.head.digest===trusted.head.digest);
 ok((await provider.loadVerifiedExport(binding,c)).export.head.digest===trusted.head.digest);
 ok(await provider.revoke(binding));ok(!active&&await v.get(ref)===null);ok(await provider.resolveContext(binding)===null);
 // Exercise the actual assembled service with real persistent binding and
 // ciphertext storage, exact handler, and synthetic provider responses.
 active=true;db.close();
 const origin="https://review.example",path="/bfit/account/";
 const assemble=()=>assembleQaReviewService({storage:openStorage(),key,origin,qaAccount:account,qaSubject:subject,publishableKey:"sb_publishable_fixture_only",fetcher,clock:()=>now});
 let service=assemble();
 const req=(route,body={},cookie)=>new Request(origin+path+route,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",...(cookie?{cookie}:{})},body:JSON.stringify(body)});
 const admission=()=>new Request(origin+path+"context");
 const code="dddddddd-dddd-4ddd-8ddd-dddddddddddd",verifier="a".repeat(64);
 let expectedChallenge=null;
 let exchanges=0,mode="good";
 const exchangeFetcher=async(url,opts)=>{
  if(url!==BASE+"/auth/v1/token?grant_type=pkce")return fetcher(url,opts);
  exchanges++;assert.equal(opts.method,"POST");assert.equal(opts.redirect,"error");
  assert.equal(opts.headers.authorization,undefined);
  const sent=JSON.parse(opts.body);assert.equal(sent.auth_code,code);
  if(expectedChallenge!==null)assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sent.code_verifier))).toString("base64url"),expectedChallenge);
  else assert.equal(sent.code_verifier,verifier);
  if(mode==="error")throw Error("uncertain exchange");
  if(mode==="oversize")return json({data:"x".repeat(65537)});
  if(mode==="cookie")return new Response(JSON.stringify({access_token:authorization.slice(7),token_type:"bearer",user:{id:subject}}),{headers:{"content-type":"application/json","set-cookie":"unexpected=1"}});
  return json({access_token:authorization.slice(7),token_type:"bearer",refresh_token:"fictional-refresh-not-stored",user:{id:mode==="other"?account:subject}});
 };
 const exchange=createQaPkceExchange({publishableKey:"sb_publishable_fixture_only",qaSubject:subject,fetcher:exchangeFetcher,clock:()=>now});
 const input={code,verifier,kind:"sign-in",expiresAtMs:now+60000};
 ok(await exchange({...input,kind:"recover"})===null);ok(await exchange({...input,verifier:"short"})===null);
 ok(await exchange({...input,expiresAtMs:now})===null);ok(exchanges===0);
 for(const m of ["error","oversize","cookie","other"]){mode=m;const prior=exchanges;ok(await exchange(input)===null);ok(exchanges===prior+1);}
 mode="good";active=false;ok(await exchange(input)===null);active=true;
 const exchanged=await exchange(input);ok(JSON.stringify(exchanged)===JSON.stringify({authorization}));
 ok(!JSON.stringify(exchanged).includes("fictional-refresh"));
 console.log("BFIT_QA_PKCE_EXCHANGE_PASS; provider_fixture=true; hosted=false");

 ok(await service.admitVerifiedQaSession(admission(),{authorization})===null);
 let response=await service.handle(req("start",{intent:"sign-in"}));ok(response.status===409);
 response=await service.handle(req("context"));ok((await response.json()).status==="account-unavailable");
 const cookieHeader=await service.admitVerifiedQaSession(admission(),exchanged,{attended:true});
 ok(typeof cookieHeader==="string"&&cookieHeader.includes("HttpOnly")&&!cookieHeader.includes(authorization));
 const cookie=cookieHeader.split(";")[0];
 ok(await service.admitVerifiedQaSession(admission(),{authorization},{attended:true})===null);
 ok(db.prepare("SELECT count(*) n FROM qa_review_credential").get().n===1);
 ok(db.prepare("SELECT count(*) n FROM review_binding").get().n===1);
 db.close();service=assemble();
 response=await service.handle(req("context",{},cookie));
 ok((await response.json()).context.head.digest===trusted.head.digest);
 response=await service.handle(req("training-review",{explicit:true},cookie));
 const reviewed=await response.json();ok(response.status===200&&reviewed.export.head.digest===trusted.head.digest);
 ok(!JSON.stringify(reviewed).includes(authorization));
 const outcomes=await Promise.all([service.handle(req("sign-out",{explicit:true},cookie)),service.handle(req("sign-out",{explicit:true},cookie))]);
 ok(outcomes.filter(r=>r.status===200).length===1);ok(!active);
 ok(db.prepare("SELECT count(*) n FROM qa_review_credential").get().n===0);
 ok(db.prepare("SELECT count(*) n FROM review_binding").get().n===0);
 response=await service.handle(req("context",{},cookie));ok((await response.json()).status==="account-unavailable");
 ok(service.releaseAdmission===false&&service.trainingAuthorized===false);
 console.log("BFIT_QA_ASSEMBLED_REVIEW_PASS; real_sqlite=true; real_webcrypto=true; provider_fixture=true; hosted=false");
 // Durable browser-bound PKCE callback: actual exchange and admission,
 // real SQLite reopen, synthetic provider response only.
 const flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
 const assembleBoth=()=>{
  const storage=openStorage();
  service=assembleQaReviewService({storage,key,origin,qaAccount:account,qaSubject:subject,publishableKey:"sb_publishable_fixture_only",fetcher,clock:()=>now});
  return createQaPkceFlow({storage,flowKey,origin,exchange,service,clock:()=>now});
 };
 db.close();let flow=assembleBoth();active=true;
 ok(await flow.begin(admission())===null);
 const start=await flow.begin(admission(),{attended:true});
 ok(start?.method==="S256"&&start.cookie.includes("HttpOnly"));
 ok(await flow.begin(admission(),{attended:true})===null);
 expectedChallenge=start.challenge;
 const flowCookie=start.cookie.split(";")[0];
 const callback=(state=start.state,ck=flowCookie)=>new Request(origin+path+"callback?state="+state+"&code="+code,{headers:{cookie:ck}});
 const baselineCalls=exchanges;
 ok(await flow.complete(callback(),{})===null);
 ok(await flow.complete(callback("0".repeat(64)),{attended:true})===null);
 ok(await flow.complete(callback(start.state,"__Host-bfit-flow="+"0".repeat(64)),{attended:true})===null);
 ok(await flow.complete(callback(start.state,flowCookie+"; "+flowCookie),{attended:true})===null);
 ok(exchanges===baselineCalls);
 db.close();flow=assembleBoth();
 const results=await Promise.all([flow.complete(callback(),{attended:true}),flow.complete(callback(),{attended:true})]);
 const admitted=results.find(Boolean);
 ok(results.filter(Boolean).length===1&&exchanges===baselineCalls+1);
 ok(admitted?.clearFlowCookie.includes("Max-Age=0")&&!JSON.stringify(admitted).includes(authorization));
 ok(db.prepare("SELECT count(*) n FROM qa_pkce_pending").get().n===0);
 response=await service.handle(req("context",{},admitted.reviewCookie.split(";")[0]));
 ok((await response.json()).context.head.digest===trusted.head.digest);
 ok(await flow.complete(callback(),{attended:true})===null);
 response=await service.handle(req("sign-out",{explicit:true},admitted.reviewCookie.split(";")[0]));ok(response.status===200);
 // Actual HTTP composition with server-owned fictional initiation; no email.
 active=true;let permitted=false,initiated=0,redirectTo=null;
 const http=createAttendedQaSignInHttp({origin,flow,service,clock:()=>now,admitted:()=>permitted,initiate:async p=>{
  initiated++;expectedChallenge=p.challenge;redirectTo=p.redirectTo;
  assert.equal(p.method,"S256");assert.equal(new URL(redirectTo).origin,origin);
  return true;
 }});
 response=await http(req("start",{intent:"sign-in"}));ok(response.status===409&&initiated===0);
 permitted=true;
 response=await http(req("start",{intent:"sign-in",email:"fictional"}));ok(response.status===409&&initiated===0);
 response=await http(req("start",{intent:"sign-in"}));
 ok(response.status===200&&initiated===1);ok((await response.json()).status==="sign-in-ready");
 const browserCookie=response.headers.get("set-cookie").split(";")[0];
 response=await http(new Request(origin+path+"sign-in",{headers:{"sec-fetch-site":"same-origin",cookie:browserCookie}}));
 ok(response.status===200&&(await response.text()).includes("when it arrives"));
 response=await http(new Request(redirectTo+"&code="+code,{headers:{cookie:browserCookie}}));
 ok(response.status===303&&response.headers.get("location")===origin+"/bfit/app/app/index.html");
 ok(!response.headers.get("location").includes(code));
 const cookies=response.headers.getSetCookie();
 ok(cookies.length===2&&cookies.some(v=>v.startsWith("__Host-bfit-flow=;")));
 const issuedCookie=cookies.find(v=>v.startsWith("__Host-bfit-review=")).split(";")[0];
 response=await http(req("context",{},issuedCookie));ok((await response.json()).context.head.digest===trusted.head.digest);
 response=await http(new Request(redirectTo+"&code="+code,{headers:{cookie:browserCookie}}));ok(response.status===409);
 response=await http(req("sign-out",{explicit:true},issuedCookie));ok(response.status===200&&!active);
 console.log("BFIT_ATTENDED_QA_SIGNIN_HTTP_PASS; fictional_delivery=true; hosted=false");
 const second=await flow.begin(admission(),{attended:true});ok(!!second);
 ok(await flow.cancel(callback(second.state,second.cookie.split(";")[0])));
 ok(await flow.complete(callback(second.state,second.cookie.split(";")[0]),{attended:true})===null);
 ok(await flow.begin(admission(),{attended:true})===null);
 now=second.expiresAtMs;
 ok(await flow.complete(callback(second.state,second.cookie.split(";")[0]),{attended:true})===null);
 ok(!!await flow.begin(admission(),{attended:true}));
 console.log("BFIT_DURABLE_QA_PKCE_FLOW_PASS; real_sqlite=true; provider_fixture=true; hosted=false");
 console.log("BFIT_QA_ENCRYPTED_VAULT_PASS; assertions="+n+"; real_sqlite=true; real_webcrypto=true; provider_fixture=true; hosted=false");
}finally{try{db?.close();}catch{}rmSync(root,{recursive:true,force:true});}
