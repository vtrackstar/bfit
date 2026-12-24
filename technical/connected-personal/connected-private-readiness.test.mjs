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
