import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createCustomerCredentialVault} from "./fixtures/historical-credential-vault.mjs";
import {createCustomerPkceFlowStore} from "./fixtures/historical-pkce-flow-store.mjs";
import {createConnectedSessionLifecycle} from "./session-lifecycle.mjs";
const issuer="https://fictional.supabase.co/auth/v1",key="sb_publishable_fixture-only",start=1800000000000;
const subject="11111111-1111-4111-8111-111111111111",session="22222222-2222-4222-8222-222222222222",account="33333333-3333-4333-8333-333333333333",other="44444444-4444-4444-8444-444444444444",code="55555555-5555-4555-8555-555555555555";
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const claims=t=>({iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,sub:subject,session_id:session,iat:t-1,exp:t+300});
const token=c=>enc({alg:"ES256"})+"."+enc(c)+".fictional";
const user={id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-01-01T00:00:00Z"};
const gate={subject,sessionId:session,active:true,restrictedTrial:true,accountId:account,identityRevision:1,lifecycle:"active"};
const json=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}});
const hold=r=>assert.deepEqual(r,{status:"review-required",uploadAuthorized:false,releaseAdmission:false});
const sha=async v=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))).toString("hex");
let count=0;
async function test(name,fn){const f=await fixture();try{await fn(f);count++;console.log("PASS "+name);}catch(e){throw Error(name,{cause:e});}finally{f.db.close();}}
async function fixture(){
 // Use disposable SQLite-backed storage and synthetic provider exchanges; this does not exercise a hosted identity provider.
 const db=new DatabaseSync(":memory:");
 const storage={sql:{exec(s,...a){return {toArray:()=>db.prepare(s).all(...a)}}},transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
 let time=start,exchange=0,verify=0,reads=0,expectedChallenge=null,issued=null;
 const hooks={};
 const vault=createCustomerCredentialVault({storage,key:await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),clock:()=>Math.floor(time/1000)});
 const flows=createCustomerPkceFlowStore({storage,key:await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]),clock:()=>time});
 const lifecycle=createConnectedSessionLifecycle({enabled:true,issuer,publishableKey:key,vault,flows,clock:()=>time,timeoutMs:50,
  inspectSession:async p=>{reads++;if(hooks.inspect)return hooks.inspect(p,reads);return {...gate};},
  fetcher:async(url,o)=>{
   assert.equal(o.redirect,"error");assert.equal(o.cache,"no-store");assert.equal(o.headers.apikey,key);
   if(url===issuer+"/user"){verify++;assert.equal(o.headers.authorization,"Bearer "+issued.access_token);return hooks.user?hooks.user():json(user);}
   exchange++;assert.equal(o.method,"POST");const b=JSON.parse(o.body);
   const renewal=url===issuer+"/token?grant_type=refresh_token";
   if(renewal){assert.equal(b.refresh_token,"fixture-refresh-original");}
   else{assert.equal(url,issuer+"/token?grant_type=pkce");assert.equal(b.auth_code,code);assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(b.code_verifier))).toString("base64url"),expectedChallenge);}
   if(hooks.exchange)return hooks.exchange({renewal});
   issued={access_token:token({...claims(Math.floor(time/1000)),...hooks.claims}),refresh_token:renewal?"fixture-refresh-rotated":"fixture-refresh-original",token_type:"bearer",user:{id:subject}};
   if(hooks.pair)issued={...issued,...hooks.pair};
   return json(issued);
  }});
 const begin=async()=>{const flow=await flows.begin({explicit:true,kind:"established-sign-in"});assert(flow);expectedChallenge=flow.challenge;return {code,flowRef:flow.state,browserProof:flow.cookie.split(";")[0].split("=")[1]};};
 const signin=async()=>{const r=await lifecycle.signIn(await begin());assert.equal(r.status,"established-sign-in");assert.deepEqual(Object.keys(r).sort(),["cookie","releaseAdmission","status","uploadAuthorized"]);assert.equal(r.uploadAuthorized,false);assert.match(r.cookie,/^__Host-bfit-customer=[a-f0-9]{64}; Max-Age=3600; Path=\/; Secure; HttpOnly; SameSite=Lax$/);const ref=await sha(r.cookie.split(";")[0].split("=")[1]);const v=await vault.get(ref);assert(v);return v.binding;};
 return {db,vault,flows,lifecycle,hooks,begin,signin,advance:ms=>time+=ms,stats:()=>({exchange,verify,reads}),count:()=>db.prepare("SELECT count(*) n FROM customer_credential WHERE state='ready'").get().n};
}
await test("established PKCE code exchange with actual durable browser proof",async f=>{await f.signin();assert.equal(f.count(),1);assert.deepEqual(f.stats(),{exchange:1,verify:1,reads:2});});
await test("wrong browser proof makes no provider call",async f=>{const x=await f.begin();hold(await f.lifecycle.signIn({...x,browserProof:"b".repeat(64)}));assert.equal(f.stats().exchange,0);});
await test("expired flow makes no provider call",async f=>{const x=await f.begin();f.advance(300001);hold(await f.lifecycle.signIn(x));assert.equal(f.stats().exchange,0);});
await test("callback extra account parameter rejected",async f=>{hold(await f.lifecycle.signIn({...await f.begin(),account}));assert.equal(f.stats().exchange,0);});
// Concurrent callbacks may consume the same flow only once, with a single provider exchange and retained credential.
await test("one-use PKCE concurrency",async f=>{const x=await f.begin();const a=await Promise.all([f.lifecycle.signIn(x),f.lifecycle.signIn(x)]);assert.equal(a.filter(v=>v.status==="established-sign-in").length,1);assert.equal(f.stats().exchange,1);assert.equal(f.count(),1);});
await test("first enrollment not admitted by established flow fixture",async f=>{assert.equal(await f.flows.begin({explicit:true,kind:"first-enrollment"}),null);assert.equal(f.count(),0);});
await test("unknown account held",async f=>{f.hooks.inspect=()=>null;hold(await f.lifecycle.signIn(await f.begin()));assert.equal(f.count(),0);});
await test("provider denial consumes flow, no retry",async f=>{const x=await f.begin();f.hooks.exchange=()=>new Response("denied",{status:401});hold(await f.lifecycle.signIn(x));hold(await f.lifecycle.signIn(x));assert.equal(f.stats().exchange,1);assert.equal(f.count(),0);});
await test("provider timeout consumes flow, no retry",async f=>{const x=await f.begin();f.hooks.exchange=()=>new Promise(()=>{});hold(await f.lifecycle.signIn(x));hold(await f.lifecycle.signIn(x));assert.equal(f.stats().exchange,1);});
// A change after credential creation must prevent cookie publication and remove the attempted entry.
await test("identity revision changes after vault create",async f=>{f.hooks.inspect=(_p,n)=>({...gate,identityRevision:n});hold(await f.lifecycle.signIn(await f.begin()));assert.equal(f.count(),0);});
await test("revoked session after vault create",async f=>{f.hooks.inspect=(_p,n)=>({...gate,active:n===1});hold(await f.lifecycle.signIn(await f.begin()));assert.equal(f.count(),0);});
await test("expired flow after provider verification",async f=>{f.hooks.inspect=()=>{f.advance(300001);return gate;};hold(await f.lifecycle.signIn(await f.begin()));assert.equal(f.count(),0);});
// Foreground and online conditions are both required before renewal contacts the provider.
await test("offline and background never refresh",async f=>{const b=await f.signin();f.advance(250000);for(const o of [{online:true},{foreground:true},{}])assert.equal((await f.lifecycle.renew(b,o)).status,"local-only");assert.equal(f.stats().exchange,1);});
await test("fresh credential no refresh",async f=>{const b=await f.signin();assert.equal((await f.lifecycle.renew(b,{foreground:true,online:true})).status,"renewal-not-needed");assert.equal(f.stats().exchange,1);});
// Verify exact generation advancement while preserving account, session and original local lifetime.
await test("foreground refresh advances exact generation",async f=>{const b=await f.signin();f.advance(250000);const res=await f.lifecycle.renew(b,{foreground:true,online:true});assert.deepEqual(res,{status:"renewed",uploadAuthorized:false,releaseAdmission:false});const v=await f.vault.get(b.ref);assert.equal(v.binding.generation,1);assert.equal(v.binding.account,b.account);assert.equal(v.binding.session,b.session);assert.equal(v.binding.localUntil,b.localUntil);assert.equal(f.stats().exchange,2);});
// Reserve the credential before rotating so simultaneous renewals cannot both use its refresh token.
await test("concurrent renewal exchanges once",async f=>{const b=await f.signin();f.advance(250000);const a=await Promise.all([f.lifecycle.renew(b,{foreground:true,online:true}),f.lifecycle.renew(b,{foreground:true,online:true})]);assert.equal(a.filter(x=>x.status==="renewed").length,1);assert.equal(f.stats().exchange,2);});
await test("wrong account during renewal retires pending generation",async f=>{const b=await f.signin();f.advance(250000);f.hooks.inspect=()=>({...gate,accountId:other});hold(await f.lifecycle.renew(b,{foreground:true,online:true}));assert.equal(await f.vault.get(b.ref),null);assert.equal(f.count(),0);});
await test("changed provider session during renewal retires generation",async f=>{const b=await f.signin();f.advance(250000);f.hooks.claims={session_id:other};f.hooks.inspect=()=>({...gate,sessionId:other});hold(await f.lifecycle.renew(b,{foreground:true,online:true}));assert.equal(await f.vault.get(b.ref),null);});
// A concurrent revocation must not be undone by a delayed renewal.
await test("logout wins during refresh DB verification",async f=>{const b=await f.signin();f.advance(250000);f.hooks.inspect=async()=>{assert(await f.vault.revoke(b.ref));return gate;};hold(await f.lifecycle.renew(b,{foreground:true,online:true}));assert.equal(await f.vault.get(b.ref),null);});
// An uncertain provider rotation retires the pending credential instead of reusing the token.
await test("provider refresh timeout retires without retry",async f=>{const b=await f.signin();f.advance(250000);f.hooks.exchange=()=>new Promise(()=>{});hold(await f.lifecycle.renew(b,{foreground:true,online:true}));hold(await f.lifecycle.renew(b,{foreground:true,online:true}));assert.equal(f.stats().exchange,2);assert.equal(f.count(),0);});
await test("same refresh token held",async f=>{const b=await f.signin();f.advance(250000);f.hooks.pair={refresh_token:"fixture-refresh-original"};hold(await f.lifecycle.renew(b,{foreground:true,online:true}));assert.equal(f.count(),0);});
await test("local lifetime expired no provider call",async f=>{const b=await f.signin();f.advance(3601000);hold(await f.lifecycle.renew(b,{foreground:true,online:true}));assert.equal(f.stats().exchange,1);});
await test("default off no dependencies needed",async()=>{const v=createConnectedSessionLifecycle();hold(await v.signIn({}));hold(await v.renew({},{foreground:true,online:true}));});
console.log("PASS "+count+" established PKCE and foreground renewal scenarios; real disposable encrypted SQLite vault and PKCE flow; simulated provider and gate");
