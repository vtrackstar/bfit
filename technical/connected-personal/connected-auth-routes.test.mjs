import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createCustomerCredentialVault} from "./fixtures/historical-credential-vault.mjs";
import {createCustomerPkceFlowStore} from "./fixtures/historical-pkce-flow-store.mjs";
import {createConnectedAuthRoutes} from "./connected-auth-routes.mjs";
const origin="https://fixture.example.invalid",base=origin+"/bfit/api/customer-auth/",clock=1800000000;
const SESSION="__Host-bfit-customer",FLOW="__Host-bfit-flow",subject="11111111-1111-4111-8111-111111111111",account="22222222-2222-4222-8222-222222222222",session="33333333-3333-4333-8333-333333333333",code="44444444-4444-4444-8444-444444444444";
const token="a".repeat(64),sha=async v=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))).toString("hex");
const ref=await sha(token),authorization="Bearer fixture.header.signature";
const good={email:"fixture@example.invalid",kind:"established-sign-in",explicit:true};
const binding={ref,subject,account,session,generation:0,issuedAt:clock-1,expiresAt:clock+300,localUntil:clock+3600};
let count=0;
const req=(path,{method="POST",cookie,body,headers={},url}={})=>new Request(url??base+path,{method,headers:{origin,"sec-fetch-site":"same-origin",...(body!==undefined?{"content-type":"application/json"}:{}),...(cookie?{cookie}:{}),...headers},...(body!==undefined?{body:typeof body==="string"?body:JSON.stringify(body)}:{})});
async function fixture(o={}){
 const db=new DatabaseSync(":memory:");
 const storage={sql:{exec(s,...a){return {toArray:()=>db.prepare(s).all(...a)}}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
 let time=clock,admissions=0,starts=0,signin=0,remote=0,confirm=0;
 const vault=createCustomerCredentialVault({storage,key:await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),clock:()=>time});
 const flows=createCustomerPkceFlowStore({storage,key:await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]),clock:()=>time*1000});
 const seed=()=>vault.create({binding,authorization,refreshToken:"fixture-refresh-token"});
 const retired=async r=>{const x=db.prepare("SELECT state,nonce,ciphertext FROM customer_credential WHERE ref=?").get(r);return !!x&&x.state==="retired"&&x.nonce===null&&x.ciphertext===null;};
 const absent=async tok=>!db.prepare("SELECT 1 FROM customer_pkce_flow_v1 WHERE browser_hash=?").get(await sha(tok));
 const route=createConnectedAuthRoutes({enabled:o.enabled??true,origin,vault:o.vaultOverride?.(vault)??vault,flows,
  verifyRetired:o.retirementFail?async()=>false:retired,verifyFlowAbsent:o.flowFail?async()=>false:absent,
  confirmations:{async revokeSession(r){assert.equal(r,ref);assert(await retired(r));confirm++;return !o.confirmFail;}},
  admit:async()=>{admissions++;return !o.closed&&admissions!==o.closeAt;},allowStart:async()=>!o.rateLimit,
  beginProvider:async v=>{starts++;assert.equal(v.email,good.email);assert.equal(new URL(v.redirectTo).origin,origin);return !o.providerFail;},
  revokeProvider:async a=>{remote++;assert.equal(a,authorization);assert(await retired(ref));return !o.remoteFail;},
  signIn:async input=>{signin++;const f=await flows.consume(input.flowRef,input.browserProof);if(!f)return {status:"review-required",uploadAuthorized:false,releaseAdmission:false};assert(await seed());return {status:"established-sign-in",cookie:SESSION+"="+token+"; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax",uploadAuthorized:o.unsafe===true,releaseAdmission:false};}});
 const flow=async()=>{const f=await flows.begin({explicit:true,kind:"established-sign-in"});assert(f);return {url:"callback?state="+f.state+"&code="+code,cookie:f.cookie.split(";")[0]};};
 return {db,route,vault,seed,retired,flow,advance:s=>time+=s,stats:()=>({admissions,starts,signin,remote,confirm})};
}
async function check(name,fn,o={}){const f=await fixture(o);try{await fn(f);count++;console.log("PASS "+name);}finally{f.db.close()}}
async function status(f,request,expected){const r=await f.route(request);assert.equal(r.status,expected);assert.equal(r.headers.get("cache-control"),"private, no-store");assert.equal(r.headers.get("referrer-policy"),"no-referrer");assert.equal(await r.text(),"");return r;}
const start=(cookie,body=good,headers)=>req("start",{cookie,body,headers});
const logout=(cookie,headers)=>req("logout",{cookie,headers});
await check("default off",async f=>{await status(f,start(),503);assert.equal(f.stats().starts,0);},{enabled:false});
await check("start generic response, secure flow cookie",async f=>{const r=await status(f,start(),202);assert.match(r.headers.get("set-cookie"),/^__Host-bfit-flow=[a-f0-9]{64}; Max-Age=300; Path=\/; Secure; HttpOnly; SameSite=Lax$/);});
await check("provider refusal indistinguishable start",async f=>{const r=await status(f,start(),202);assert.match(r.headers.get("set-cookie"),/^__Host-bfit-flow=/);},{providerFail:true});
await check("rate limit enforced",async f=>{await status(f,start(),429);assert.equal(f.stats().starts,0);},{rateLimit:true});
await check("existing cookie blocks start even when expired",async f=>{assert(await f.seed());f.advance(400);await status(f,start(SESSION+"="+token),409);assert.equal(f.stats().starts,0);});
await check("existing cookie blocks callback and leaves session",async f=>{assert(await f.seed());const x=await f.flow();await status(f,req(x.url,{method:"GET",cookie:x.cookie+"; "+SESSION+"="+token}),409);assert(await f.vault.get(ref));assert.equal(f.stats().signin,0);});
await check("duplicate customer cookie rejected",async f=>{await status(f,start(SESSION+"="+token+"; "+SESSION+"="+token),400);});
await check("malformed customer cookie rejected",async f=>{await status(f,start(SESSION+"=bad"),400);});
await check("cross-origin start rejected",async f=>{await status(f,start(undefined,good,{origin:"https://other.invalid"}),403);});
await check("cross-site logout rejected",async f=>{assert(await f.seed());await status(f,logout(SESSION+"="+token,{"sec-fetch-site":"cross-site"}),403);assert(await f.vault.get(ref));});
await check("foreign host rejected",async f=>{await status(f,req("start",{url:"https://other.invalid/bfit/api/customer-auth/start",body:good}),400);});
await check("browser bearer refused",async f=>{await status(f,start(undefined,good,{authorization}),400);});
await check("duplicate body keys rejected",async f=>{await status(f,start(undefined,'{"email":"fixture@example.invalid","explicit":true,"kind":"established-sign-in","explicit":true}'),400);});
await check("first enrollment route not activated",async f=>{await status(f,start(undefined,{...good,kind:"first-enrollment"}),400);});
await check("oversized start rejected",async f=>{await status(f,start(undefined,{...good,email:"x".repeat(600)}),400);});
await check("callback consumes one flow and sets only opaque session",async f=>{const x=await f.flow();const r=await status(f,req(x.url,{method:"GET",cookie:x.cookie}),303);assert.equal(r.headers.get("location"),origin+"/bfit/app/app/account.html");assert(r.headers.getSetCookie().some(c=>c.startsWith(SESSION+"="+token)));await status(f,req(x.url,{method:"GET",cookie:x.cookie}),409);assert(await f.vault.get(ref));});
await check("callback duplicate code rejected",async f=>{const x=await f.flow();await status(f,req(x.url+"&code="+code,{method:"GET",cookie:x.cookie}),400);assert.equal(f.stats().signin,0);});
await check("callback admission closes after sign-in, retire orphan",async f=>{const x=await f.flow();const r=await status(f,req(x.url,{method:"GET",cookie:x.cookie}),409);assert(await f.retired(ref));assert(!r.headers.getSetCookie().some(c=>c.startsWith(SESSION+"=")));},{closeAt:2});
await check("unsafe callback result retires credential",async f=>{const x=await f.flow();await status(f,req(x.url,{method:"GET",cookie:x.cookie}),409);assert(await f.retired(ref));},{unsafe:true});
await check("explicit logout retires ciphertext before provider revocation",async f=>{assert(await f.seed());const r=await status(f,logout(SESSION+"="+token),204);assert(await f.retired(ref));assert(r.headers.getSetCookie().some(x=>x.startsWith(SESSION+"=;")));assert.equal(f.stats().remote,1);await status(f,start(),202);});
await check("logout still works while admission closed",async f=>{assert(await f.seed());await status(f,logout(SESSION+"="+token),204);assert(await f.retired(ref));},{closed:true});
await check("remote failure local retirement confirmed, distinct 202",async f=>{assert(await f.seed());const r=await status(f,logout(SESSION+"="+token),202);assert(await f.retired(ref));assert(r.headers.getSetCookie().some(x=>x.startsWith(SESSION+"=;")));},{remoteFail:true});
await check("expired bearer still retired, remote unconfirmed",async f=>{assert(await f.seed());f.advance(301);await status(f,logout(SESSION+"="+token),202);assert(await f.retired(ref));assert.equal(f.stats().remote,0);});
await check("pending generation retired, remote unconfirmed",async f=>{assert(await f.seed());assert(await f.vault.reserve(binding));await status(f,logout(SESSION+"="+token),202);assert(await f.retired(ref));});
await check("retirement readback failure retains cookie",async f=>{assert(await f.seed());const r=await status(f,logout(SESSION+"="+token),409);assert.equal(r.headers.getSetCookie().length,0);assert.equal(f.stats().remote,0);},{retirementFail:true});
await check("confirmation cleanup failure retains cookie",async f=>{assert(await f.seed());const r=await status(f,logout(SESSION+"="+token),409);assert.equal(r.headers.getSetCookie().length,0);assert(await f.retired(ref));},{confirmFail:true});
await check("logout cancels pending flow",async f=>{const x=await f.flow();await status(f,logout(x.cookie),204);await status(f,req(x.url,{method:"GET",cookie:x.cookie}),409);assert.equal(f.stats().remote,0);});
await check("flow cancellation uncertainty retains cookie",async f=>{const x=await f.flow();const r=await status(f,logout(x.cookie),409);assert.equal(r.headers.getSetCookie().length,0);},{flowFail:true});
await check("unknown reference not mistaken for retired",async f=>{await status(f,logout(SESSION+"="+token),409);});
await check("no-session logout idempotent",async f=>{await status(f,logout(),204);});
console.log("PASS "+count+" isolated auth route scenarios; actual encrypted SQLite vault and PKCE flow, simulated provider/confirmation/rate limit; no hosted route");
