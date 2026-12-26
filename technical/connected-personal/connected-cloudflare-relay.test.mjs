import assert from "node:assert/strict";
import {isConnectedRelayRoute,relayConnectedAccount} from "./connected-cloudflare-relay.mjs";
import {createConnectedEdgeReceiver} from "./connected-edge-receiver.mjs";
const origin="https://bfit-app.trainwithbfit.workers.dev",secret="a".repeat(64),env={BFIT_PROXY_SECRET:secret,BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fixture123"};
let received=0;
const receiver=createConnectedEdgeReceiver({secret,resolveRuntime:async o=>async req=>{received++;assert.equal(o,origin);assert.equal(req.headers.get("x-bfit-proxy-secret"),null);assert.equal(req.headers.get("authorization"),null);return Response.json({status:"guest"});},readiness:async()=>new Response(null,{status:204})});
const fetcher=(url,opts)=>{assert.equal(url,"https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal");assert.equal(opts.redirect,"manual");return receiver(new Request(url,opts));};
const account=new Request(origin+"/bfit/api/connected-account",{headers:{"x-bfit-proxy-secret":"attacker","x-bfit-request-path":"/wrong"}});
assert(isConnectedRelayRoute(account));assert.equal((await (await relayConnectedAccount(account,env,fetcher)).json()).status,"guest");assert.equal(received,1);
assert.equal((await relayConnectedAccount(account,{},fetcher)).status,503);
assert.equal((await relayConnectedAccount(new Request(origin+"/bfit/api/customer-auth/start",{method:"POST",headers:{origin:"https://other.example","sec-fetch-site":"cross-site"},body:"{}"}),env,fetcher)).status,403);
assert.equal((await receiver(new Request("https://edge.example",{headers:{"x-bfit-request-origin":origin,"x-bfit-request-path":"/bfit/api/connected-account"}}))).status,403);
const cb=new Request(origin+"/bfit/api/customer-auth/callback?code=fixture&state=fixture");
const response=await relayConnectedAccount(cb,env,async()=>new Response(null,{status:303,headers:[["location",origin+"/bfit/app/app/account.html"],["set-cookie","__Host-bfit-flow=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax"],["set-cookie","__Host-bfit-customer="+"b".repeat(64)+"; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax"]]}));
assert.equal(response.status,303);assert.equal(response.headers.getSetCookie().length,2);
assert.equal((await relayConnectedAccount(cb,env,async()=>new Response(null,{status:303,headers:{location:"https://other.example/"}}))).status,503);
assert.equal((await relayConnectedAccount(cb,env,async()=>new Response(null,{status:303,headers:{location:origin+"/bfit/app/app/account.html","set-cookie":"__Host-bfit-customer=x; Domain=other.example"}}))).status,503);
console.log("PASS connected Cloudflare relay preserves existing secret, exact route and cookie boundary");

// Actual browser bootstrap contract from connected-auth-routes, not a synthetic lifetime.
const boot=new Request(origin+"/bfit/api/customer-auth/browser",{method:"POST",headers:{origin,"sec-fetch-site":"same-origin"}});
const browserCookie="__Host-bfit-browser="+"c".repeat(64)+"; Max-Age=2592000; Path=/; Secure; HttpOnly; SameSite=Lax";
const bootstrap=await relayConnectedAccount(boot,env,async()=>new Response(null,{status:204,headers:{"set-cookie":browserCookie}}));
assert.equal(bootstrap.status,204);assert.equal(bootstrap.headers.get("set-cookie"),browserCookie);
assert.equal((await relayConnectedAccount(account,env,async()=>new Response(null,{status:204,headers:{"set-cookie":browserCookie}}))).status,503);
assert.equal((await relayConnectedAccount(boot,env,async()=>new Response(null,{status:202,headers:{"set-cookie":browserCookie}}))).status,503);
assert.equal((await relayConnectedAccount(boot,env,async()=>new Response(null,{status:204,headers:[["set-cookie",browserCookie],["set-cookie",browserCookie]]}))).status,503);
assert.equal((await relayConnectedAccount(boot,env,async()=>new Response(null,{status:204,headers:{"set-cookie":browserCookie.replace("2592000","3600")}}))).status,503);
console.log("PASS browser bootstrap cookie lifetime, route and duplicate boundaries");

const startBody=(body,headers={})=>new Request(origin+"/bfit/api/customer-auth/start",{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",...headers},body});
let forwarded=0;
const boundedFetch=async(url,opts)=>{forwarded++;assert.equal(opts.signal.aborted,false);assert.equal(opts.headers.has("content-length"),false);assert.equal(new TextDecoder().decode(opts.body),'{"kind":"established-sign-in"}');return new Response(null,{status:202});};
assert.equal((await relayConnectedAccount(startBody('{"kind":"established-sign-in"}'),env,boundedFetch)).status,202);
for(const req of [startBody("a".repeat(513)),startBody("{}",{"content-length":"3"}),startBody("{}",{"content-type":"text/plain"}),startBody(""),startBody("{}",{"content-length":"999"})])assert.equal((await relayConnectedAccount(req,env,boundedFetch)).status,400);
assert.equal(forwarded,1);
assert.equal((await relayConnectedAccount(boot,env,async()=>{throw Error("no response");})).status,503);
console.log("PASS bounded relay request and provider timeout contract");
