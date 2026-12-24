import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {createConnectedHostedState} from "./connected-hosted-state.mjs";
import {createConnectedSessionLifecycle} from "./session-lifecycle.mjs";
import {createBrowserBoundRenewal} from "./browser-bound-renewal.mjs";
import {connectFixtureState} from "./fixtures/state-psql-driver.mjs";
const origin="https://fixture.example.invalid",issuer="https://fictional.supabase.co/auth/v1",publishableKey="sb_publishable_fixture-only",sha=v=>createHash("sha256").update(v).digest("hex"),start=1800000000000;
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url"),json=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}});
async function setup(o={}){
 let now=start,exchanges=0,inspections=0,closed=false;
 const config={enabled:true,browserFenceEnabled:true,atomicBrowserPublication:true,origin,key,flowKey,clock:()=>now,connectLane:connectFixtureState};
 const a=createConnectedHostedState(config),b=createConnectedHostedState(config),f=a.browserFence,g=b.browserFence;
 const browserToken=await f.initialize(),flow=await a.flows.begin({explicit:true,kind:"established-sign-in"}),flowToken=flow.cookie.split(";")[0].split("=")[1],epoch=await f.begin(browserToken,flowToken);assert(Number.isInteger(epoch));assert.equal(await g.claim(browserToken,flowToken),epoch);assert(await a.flows.consume(flow.state,flowToken));
 const sessionToken=sha(randomUUID()),ref=sha(sessionToken),sec=start/1000,binding={ref,account:randomUUID(),subject:randomUUID(),session:randomUUID(),generation:0,issuedAt:sec-1,expiresAt:sec+300,localUntil:sec+3600};
 assert(await a.vault.create({binding,authorization:"Bearer fixture.header.signature",refreshToken:"fixture-refresh-original"},{browserToken,flowToken,epoch}));
 const context={browserToken,epoch};
 const claims=()=>({iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,sub:binding.subject,session_id:binding.session,iat:Math.floor(now/1000),exp:Math.floor(now/1000)+300});
 const user={id:binding.subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-01-01T00:00:00Z"};
 const vault=o.vault?.(a.vault,b.vault)??a.vault;
 const lifecycle=createConnectedSessionLifecycle({enabled:true,issuer,publishableKey,vault,flows:a.flows,clock:()=>now,timeoutMs:150,inspectSession:async()=>{inspections++;if(o.inspect)await o.inspect({inspections,a,b,browserToken});return {subject:binding.subject,sessionId:binding.session,active:!(o.denyAt===inspections),restrictedTrial:true,accountId:binding.account,identityRevision:1,lifecycle:"active"};},fetcher:async(url,req)=>{if(url.endsWith("/user"))return json(user);exchanges++;assert.equal(JSON.parse(req.body).refresh_token,"fixture-refresh-original");return json({access_token:enc({alg:"ES256"})+"."+enc(claims())+".fixture",refresh_token:"fixture-refresh-rotated",token_type:"bearer",user:{id:binding.subject}});}});
 const renew=createBrowserBoundRenewal({enabled:true,browserFence:f,lifecycle,admit:async()=>!closed});
 const input={browserToken,sessionToken,foreground:true,online:true};
 return {a,b,f,g,binding,context,input,renew,lifecycle,advance:ms=>now+=ms,close:()=>{closed=true;},stats:()=>({exchanges,inspections})};
}
let count=0;async function check(name,fn,o){const x=await setup(o);await fn(x);await x.g.logout(x.input.browserToken);count++;console.log("PASS "+name);}
const held=r=>assert.equal(r.status,"review-required");
await check("fresh browser session avoids provider refresh",async x=>{assert.equal((await x.renew(x.input)).status,"renewal-not-needed");assert.equal(x.stats().exchanges,0);});
await check("foreground browser renewal after access expiry",async x=>{x.advance(301000);assert.equal((await x.renew(x.input)).status,"renewed");assert.equal((await x.a.vault.get(x.binding.ref)).binding.generation,1);assert.equal(x.stats().exchanges,1);});
await check("missing or wrong browser blocks refresh",async x=>{x.advance(250000);held(await x.renew({...x.input,browserToken:sha("unknown")}));held(await x.renew({...x.input,epoch:0}));held(await x.lifecycle.renew(x.binding,{foreground:true,online:true}));assert.equal(x.stats().exchanges,0);});
await check("offline/background and closed admission never refresh",async x=>{x.advance(250000);assert.equal((await x.renew({...x.input,online:false})).status,"local-only");assert.equal((await x.renew({...x.input,foreground:false})).status,"local-only");x.close();held(await x.renew(x.input));assert.equal(x.stats().exchanges,0);});
await check("concurrent renewal exchanges once",async x=>{x.advance(250000);const r=await Promise.all([x.renew(x.input),x.renew(x.input)]);assert.equal(r.filter(v=>v.status==="renewed").length,1);assert.equal(x.stats().exchanges,1);});
await check("logout wins before rotation commit",async x=>{x.advance(250000);held(await x.renew(x.input));assert(await x.a.vault.verifyRetired(x.binding.ref));},{inspect:async({inspections,b,browserToken})=>{if(inspections===1)assert(await b.browserFence.logout(browserToken));}});
await check("postcommit gate denial retires exact rotated credential",async x=>{x.advance(250000);held(await x.renew(x.input));assert(await x.a.vault.verifyRetired(x.binding.ref));},{denyAt:2});
await check("logout after commit blocks successful renewal result",async x=>{x.advance(250000);held(await x.renew(x.input));assert(await x.a.vault.verifyRetired(x.binding.ref));},{inspect:async({inspections,b,browserToken})=>{if(inspections===2)assert(await b.browserFence.logout(browserToken));}});
await check("ambiguous commit cannot leave usable rotated credential",async x=>{x.advance(250000);held(await x.renew(x.input));assert(await x.a.vault.verifyRetired(x.binding.ref));},{vault:v=>({...v,commit:async(...args)=>{assert(await v.commit(...args));throw Error("lost ack");}})});
await check("ambiguous reservation stays pending and never exchanges",async x=>{x.advance(250000);held(await x.renew(x.input));held(await x.renew(x.input));assert.equal(x.stats().exchanges,0);assert.equal(await x.a.vault.get(x.binding.ref),null);assert.equal(await x.a.vault.verifyRetired(x.binding.ref),false);},{vault:v=>({...v,reserve:async(...args)=>{const r=await v.reserve(...args);if(r)throw Error("lost reserve ack");return r;}})});
await check("stale failure cleanup cannot retire a newer generation",async x=>{x.advance(250000);assert.equal((await x.renew(x.input)).status,"renewed");const current=(await x.a.vault.get(x.binding.ref)).binding;const oldNext={...current,issuedAt:current.issuedAt-1};assert.equal(await x.a.vault.retireFailedRenewal(x.binding,oldNext,x.context),false);assert(await x.a.vault.get(x.binding.ref));});
console.log("PASS "+count+" browser-bound renewal scenarios; actual PostgreSQL, lifecycle, simulated provider and injected acknowledgement failures");
