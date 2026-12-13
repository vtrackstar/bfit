import assert from "node:assert/strict";
import {createCustomerProxyReceiver} from "./customer-proxy-receiver.mjs";
import {createCustomerRuntime} from "./customer-runtime-composition.mjs";
import {createCustomerHostProxy} from "./customer-host-proxy.mjs";
const secret="a".repeat(64),origin="https://bfit-app.trainwithbfit.workers.dev",endpoint="https://example.test/functions/v1/bfit-customer-runtime";
let calls=0;
const receiver=createCustomerProxyReceiver({enabled:true,secret,runtime:async req=>{calls++;assert.equal(req.url,origin+"/bfit/api/customer-service");assert.equal(req.headers.has("x-bfit-proxy-secret"),false);assert.equal(await req.text(),'{"operation":"inspect"}');return new Response(null,{status:204});}});
const request=(s=secret,path="/bfit/api/customer-service",o=origin)=>new Request(endpoint,{method:"POST",headers:{"x-bfit-proxy-secret":s,"x-bfit-request-path":path,origin:o,"sec-fetch-site":"same-origin","content-type":"application/json"},body:'{"operation":"inspect"}'});
assert.equal((await receiver(request("b".repeat(64)))).status,403);
assert.equal((await receiver(request(secret,"/bfit/api/unknown"))).status,400);
assert.equal((await receiver(request(secret,undefined,"https://other.test"))).status,403);
assert.equal((await receiver(request())).status,204);
assert.equal(calls,1);
assert.equal((await createCustomerRuntime()(request())).status,503);
assert.equal((await createCustomerProxyReceiver()(request())).status,503);
console.log("BFIT_CUSTOMER_PROXY_BOUNDARY_PASS; not hosted end-to-end");

 // Two actual proxy layers in the same local process. Fictional upstream,
 // no hosted access, no new credentials. Preserve the default-off boundary.
 const scopePath="/bfit/api/customer-auth/receipt-scope",servicePath="/bfit/api/customer-service";
 const archive='{"schema":"bfit-current-mixed-journal-export-v1"}';
 const filename='attachment; filename="bfit-current-training-journal.json"';
 const fakeScope={status:"receipt-scope-verified",scope:{subject:"11111111-1111-4111-8111-111111111111",account:"22222222-2222-4222-8222-222222222222"},releaseAdmission:false};
 let forwarded=0,mode="valid";
 const bridge=createCustomerProxyReceiver({enabled:true,secret,runtime:async req=>{
  forwarded++;assert.equal(req.headers.has("x-bfit-proxy-secret"),false);
  assert.equal(req.headers.has("apikey"),false);
  if(new URL(req.url).pathname===scopePath){
   assert.equal(req.body,null);
   return Response.json(fakeScope,{headers:mode==="wrong-route"?{"content-disposition":filename}:{}});
  }
  assert.equal(new URL(req.url).pathname,servicePath);
  assert.equal(await req.text(),'{"operation":"mixed-journal-export"}');
  return new Response(archive,{status:mode==="bad-status"?409:200,headers:{"content-type":mode==="bad-type"?"text/html":"application/json","content-disposition":mode==="bad-filename"?'attachment; filename="unexpected.json"':filename}});
 }});
 const host=createCustomerHostProxy((url,opts)=>bridge(new Request(url,{...opts,...(opts.body?{duplex:"half"}:{})})));
 const env={BFIT_CONNECTED_PROXY:"enabled",BFIT_PROXY_SECRET:secret,BFIT_CUSTOMER_PUBLISHABLE_KEY:"sb_publishable_fixture-only",ASSETS:{fetch:async()=>new Response("guest")}};
 const browser=(path,body=null,extra={})=>new Request(origin+path,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin",...(body?{"content-type":"application/json"}:{}),...extra},body});
 assert.equal(await (await host.fetch(new Request(origin+"/bfit/app/app/index.html"),env)).text(),"guest");
 assert.equal((await host.fetch(browser(scopePath),{...env,BFIT_CONNECTED_PROXY:"disabled"})).status,503);
 assert.equal((await host.fetch(browser(scopePath,null,{"x-bfit-proxy-secret":secret}),env)).status,503);
 assert.equal(forwarded,0);
 const scopeResponse=await host.fetch(browser(scopePath),env);
 assert.equal(scopeResponse.status,200);assert.equal(scopeResponse.headers.get("cache-control"),"private, no-store");
 assert.deepEqual(await scopeResponse.json(),fakeScope);
 const body='{"operation":"mixed-journal-export"}';
 const attachment=await host.fetch(browser(servicePath,body),env);
 assert.equal(attachment.status,200);assert.equal(attachment.headers.get("content-disposition"),filename);
 assert.equal(attachment.headers.get("cache-control"),"private, no-store");assert.equal(await attachment.text(),archive);
 for(const failure of ["bad-filename","bad-status","bad-type"]){mode=failure;assert.equal((await host.fetch(browser(servicePath,body),env)).status,503);}
 mode="wrong-route";assert.equal((await host.fetch(browser(scopePath),env)).status,503);
 assert.equal(forwarded,6);
 console.log("BFIT_CONNECTED_HOST_PROXY_EXPORT_PASS; actual two-layer local proxy, scope and exact attachment, default-off, spoof and malformed attachment denied; no hosted claims");
