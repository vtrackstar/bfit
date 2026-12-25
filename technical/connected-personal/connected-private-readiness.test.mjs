import assert from "node:assert/strict";
import {verifyConnectedHostedReadiness} from "./connected-private-readiness.mjs";
import {relayConnectedAccount,isConnectedRelayRoute} from "./connected-cloudflare-relay.mjs";
const env={BFIT_PROXY_SECRET:"a".repeat(64),BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fixture123"};
const good={status:"hosted-connections-verified",protocol:2,lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false};
const request=async(body,status=200,headers={"content-type":"application/json"},e=env)=>verifyConnectedHostedReadiness(e,async(url,opts)=>{
 assert.equal(url,"https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal");
 assert.equal(opts.redirect,"manual");assert.equal(opts.method,"GET");assert.equal(opts.headers["x-bfit-request-path"],"/bfit/internal/connected-readiness");assert.equal(opts.headers["x-bfit-proxy-secret"],env.BFIT_PROXY_SECRET);
 return new Response(body,{status,headers});
},ms=>AbortSignal.timeout(ms));
assert.equal((await request(JSON.stringify(good))).status,"closed-gate-connections-verified");
for(const bad of [{...good,lanes:4},{...good,publicAdmission:true},{...good,billingMounted:true},{...good,syncMounted:true},{...good,extra:"fixture"},null])assert.equal((await request(JSON.stringify(bad))).status,"held");
assert.equal((await request(JSON.stringify(good),503)).status,"held");
assert.equal((await request(JSON.stringify(good),200,{"content-type":"text/html"})).status,"held");
assert.equal((await request(JSON.stringify(good),200,{"content-type":"application/json","location":"https://other.example/"})).status,"held");
assert.equal((await request(" ".repeat(1025))).status,"held");
assert.equal((await request("not-json")).status,"held");
assert.equal((await request(JSON.stringify(good).replace('"publicAdmission":false','"publicAdmission":true,"publicAdmission":false'))).status,"held");
assert.equal((await request(JSON.stringify(good,null,2))).status,"held");
assert.equal((await request(JSON.stringify(good),200,{"content-type":"application/json"},{})).status,"held");
assert.equal(isConnectedRelayRoute(new Request("https://bfit-app.trainwithbfit.workers.dev/bfit/internal/connected-readiness")),false);
console.log("PASS closed-gate private readiness client; fixture only, no hosted call");

// Run the actual server entry, receiver, driver and verifier with only the
// Deno runtime and network client replaced. No network or real credentials.
import {registerHooks} from "node:module";
assert.equal((await request(JSON.stringify({...good,protocol:undefined}))).status,"held");
const opened=[],closed=[];
let handler,gate,failedLane;
class FixtureClient {
 constructor(options){
  assert.equal(options.tls.enforce,true);
  this.login=options.user.split(".")[0];
 }
 async connect(){opened.push(this.login)}
 async end(){closed.push(this.login)}
 async queryObject({text,args}){
  const role=this.login.replace(/_login$/,"_gateway");
  if(text.includes("customer_public_release_enabled"))return {rows:gate};
  if(text.includes("rolcanlogin"))return {rows:[{restricted:args[0]===this.login}]};
  if(text.includes("pg_has_role"))return {rows:[{role:this.login===failedLane?"wrong":role}]};
  if(text.startsWith("SET LOCAL ROLE "))assert.equal(text,"SET LOCAL ROLE "+role);
  if(text.startsWith("SELECT current_user::text"))return {rows:[{role}]};
  return {rows:[]};
 }
}
const bindings={...env,BFIT_CUSTOMER_VAULT_KEY:"b".repeat(64),BFIT_CUSTOMER_FLOW_KEY:"c".repeat(64),
 BFIT_CUSTOMER_DB_CA:"-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----"};
globalThis.Deno={serve:fn=>{handler=fn},env:{get:key=>bindings[key]??"private-fixture-only"}};
globalThis.fixtureClient=FixtureClient;
const hooks=registerHooks({resolve(name,context,next){
 return name==="jsr:@db/postgres@0.19.5"?{shortCircuit:true,url:"data:text/javascript,export const Client=globalThis.fixtureClient"}:next(name,context);
}});
try{
 await import("./connected-edge-entry.mjs");
 const run=async rows=>{
  gate=rows;opened.length=closed.length=0;
  const result=await verifyConnectedHostedReadiness(env,(url,opts)=>handler(new Request(url,opts)),ms=>AbortSignal.timeout(ms));
  assert.deepEqual(closed,opened);
  return result.status;
 };
 assert.equal(await run([{enabled:false}]),"closed-gate-connections-verified");
 assert.equal(new Set(opened).size,5);
 for(const lane of [...opened]){
  failedLane=lane;
  assert.equal(await run([{enabled:false}]),"held");
 }
 failedLane=null;
 for(const rows of [[],[{}],[{enabled:null}],[{enabled:0}],[{enabled:"false"}],[{enabled:true}],[{enabled:false,extra:true}],[{enabled:false},{enabled:true}]])
  assert.equal(await run(rows),"held");
 // Exercise the public guest status through the relay with the gate closed.
 // The browser cannot choose the internal path, even via injected headers.
 const origin="https://bfit-app.trainwithbfit.workers.dev";
 const forward=(url,opts)=>handler(new Request(url,opts));
 for(const rows of [[{enabled:false}],[{enabled:null}],[],[{enabled:false},{enabled:true}]]){
  gate=rows;
  const response=await relayConnectedAccount(new Request(origin+"/bfit/api/connected-account",{
   headers:{"x-bfit-request-path":"/bfit/internal/connected-readiness","x-bfit-proxy-secret":"untrusted"}
  }),env,forward);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{status:"guest"});
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert(!response.headers.has("set-cookie"));
  assert.deepEqual(closed,opened);
 }
 console.log("PASS private protocol 2 through Edge and five simulated restricted connections");
}finally{hooks.deregister();delete globalThis.Deno;delete globalThis.fixtureClient}

// Qualify the temporary pairing helper against the same receiver contract,
// using only disposable fixture credentials. It is not mounted in Edge.
import {createTemporaryRelayPairing} from "./temporary-relay-pairing.mjs";
import {createHash,createHmac} from "node:crypto";
const token="d".repeat(64),fingerprint=createHash("sha256").update(token).digest("hex"),endpoint="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal";
let clock=10000,calls=0,open=false;
const pair=()=>createTemporaryRelayPairing({fingerprint,expires:clock+60000,clock:()=>clock,readSecret:()=>env.BFIT_PROXY_SECRET,receiver:async req=>{
 calls++;assert.equal(req.headers.get("x-bfit-proxy-secret"),env.BFIT_PROXY_SECRET);assert.equal(req.headers.get("x-bfit-request-origin"),"https://bfit-host-rehearsal.trainwithbfit.workers.dev");
 const path=req.headers.get("x-bfit-request-path");assert(["/bfit/internal/connected-readiness","/bfit/api/connected-account"].includes(path));
 return new Response(JSON.stringify(path.endsWith("readiness")?{...good,publicAdmission:open}:{status:"guest"}),{headers:{"cache-control":"private, no-store"}});
}});
const call=(h,method="GET",url=endpoint)=>new Request(url,{method,headers:h});
const paired=pair();assert.equal(await paired(call({})),null);
assert.equal((await paired(call({"x-bfit-pair":fingerprint}))).status,204);
for(const q of [call({"x-bfit-pair":"e".repeat(64)}),call({"x-bfit-pair":fingerprint,cookie:"x=y"}),call({"x-bfit-pair":fingerprint},"GET",endpoint+"?x=y"),call({"x-bfit-sandbox-check":"1",authorization:"Bearer "+"f".repeat(64)},"POST")])assert.equal((await paired(q)).status,403);
assert.equal(calls,0);
const authenticated=()=>call({"x-bfit-sandbox-check":"1",authorization:"Bearer "+token},"POST");
const receipt=await paired(authenticated());assert.equal(receipt.status,200);const receiptValue={status:"closed-gate-connections-verified",lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false,releaseAdmission:false,guestOnly:true};
assert.deepEqual(await receipt.json(),{...receiptValue,proof:createHmac("sha256",token).update("bfit-private-relay-v1:"+JSON.stringify(receiptValue)).digest("hex")});
assert.equal(calls,2);assert.equal((await paired(authenticated())).status,403);
open=true;assert.equal((await pair()(authenticated())).status,403);assert.equal(calls,3);
const expired=pair();clock+=60000;assert.equal((await expired(authenticated())).status,403);assert.equal(calls,3);
console.log("PASS temporary relay fingerprint, bearer proof, expiry, guest-only and closed-gate contract");

// Provider-internal function routing must retain exactly the same bearer and
// fingerprint checks. A gateway host is not itself an authorization signal.
{
 clock=10000;open=false;const gateway=pair();const internal="http://edge-runtime/bfit-connected-personal";
 for(const url of [internal+"/other",internal+"?x=y","http://edge-runtime/other","http://user@edge-runtime/bfit-connected-personal"]){
  if(url.includes("@"))continue; // Fetch itself rejects credential-bearing URLs.
  assert.equal((await gateway(call({"x-bfit-pair":fingerprint},"GET",url))).status,403);
 }
 assert.equal((await gateway(call({"x-bfit-pair":"e".repeat(64)},"GET",internal))).status,403);
 assert.equal((await gateway(call({"x-bfit-pair":fingerprint},"GET",internal))).status,204);
 const r=await gateway(call({"x-bfit-sandbox-check":"1",authorization:"Bearer "+token},"POST",internal));assert.equal(r.status,200);assert.equal((await r.json()).guestOnly,true);
 assert.equal((await gateway(call({"x-bfit-sandbox-check":"1",authorization:"Bearer "+token},"POST",internal))).status,403);
 console.log("PASS gateway-routed function root pairing and unchanged bearer authorization");
}

// An actual HTTP server may represent a zero-length POST as a readable stream.
// Only a valid one-shot bearer may trigger bounded inspection. Nonempty,
// inconsistent length, and stalled bodies fail without invoking any receiver.
{
 clock=10000;open=false;const before=calls;
 const authHeaders={"x-bfit-sandbox-check":"1",authorization:"Bearer "+token};
 const post=(body,headers=authHeaders)=>new Request(endpoint,{method:"POST",body,headers,duplex:"half"});
 const empty=pair();assert.equal((await empty(post(new Uint8Array(0)))).status,200);assert.equal(calls,before+2);
 for(const req of [post(new Uint8Array([1])),post(new Uint8Array(0),{...authHeaders,"content-length":"1"}),post(new ReadableStream({start(){}}))]){
  const guarded=pair(),r=await guarded(req);assert.equal(r.status,403);assert.equal(r.headers.get("x-bfit-pairing-stage"),"body");assert.equal(calls,before+2);assert.equal((await guarded(authenticated())).status,403);
 }
 const wrong=pair(),denied=await wrong(post(new Uint8Array(0),{...authHeaders,authorization:"Bearer "+"f".repeat(64)}));assert.equal(denied.status,403);assert.equal(denied.headers.has("x-bfit-pairing-stage"),false);
 assert.equal((await wrong(authenticated())).status,200);assert.equal(calls,before+4);
 open=true;const held=await pair()(authenticated());assert.equal(held.status,403);assert.equal(held.headers.get("x-bfit-pairing-stage"),"readiness");open=false;
 console.log("PASS proved zero-byte stream, nonempty/stalled rejection, consumed proof, bounded private stages");
}
