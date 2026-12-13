// Fetch transport contract, runnable without Deno permissions.
import {createCustomerEdgeHttp} from "./customer-edge-http-candidate.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
const assert=v=>{if(!v)throw Error("transport fixture assertion");};
const origin="https://bfit-app.trainwithbfit.workers.dev",path="/bfit/api/customer-service",token="a".repeat(64),body='{"operation":"inspect"}';
const valid={status:"receipt-verified",revision:1,digest:"b".repeat(64),releaseAdmission:false};
let calls=0,result=valid;
const app=createCustomerEdgeHttp({enabled:true,service:async(ref,raw)=>{assert(ref===await sha(token)&&raw===body);calls++;return result;}});
async function call({url=origin+path,method="POST",headers={},data=body,handler=app}={}){
 const r=await handler(new Request(url,{method,headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:"__Host-bfit-customer="+token,...headers},body:method==="GET"?undefined:data}));
 assert(r.headers.get("cache-control")==="private, no-store"&&!r.headers.has("set-cookie")&&!r.headers.has("access-control-allow-origin"));return r.status;
}
assert(await call({handler:createCustomerEdgeHttp()})===503);
assert(await call()===200&&calls===1);
for(const [v,code] of [
 [{method:"GET"},405],[{url:origin+path+"?x=1"},400],[{url:"https://other.invalid"+path},400],
 [{headers:{origin:"https://other.invalid"}},403],[{headers:{"sec-fetch-site":"cross-site"}},403],
 [{headers:{authorization:"Bearer fixture"}},400],[{headers:{"content-encoding":"gzip"}},400],
 [{headers:{"content-type":"text/plain"}},415],[{headers:{cookie:""}},401],
 [{headers:{cookie:"__Host-bfit-customer="+token+"; __Host-bfit-customer="+token}},401],
 [{headers:{"content-length":"8500001"}},413],[{headers:{"content-length":"99"}},400],
 [{headers:{"content-length":"0"}},400],[{data:""},400]
])assert(await call(v)===code);
assert(calls===1);
for(const v of [{...valid,rows:[]},{...valid,releaseAdmission:true},{...valid,digest:"bad"},{...valid,revision:true},{status:"review-required",releaseAdmission:false}]){
 result=v;assert(await call()===409);
}
console.log("BFIT_CUSTOMER_EDGE_HTTP_PASS; request_denials=14; response_denials=5; no_permissions=true; hosted=false");

 // Explicit opt-in for the mixed read-only envelopes. Synthetic transport
 // results must not be interchangeable with native receipt responses.
 const account="22222222-2222-4222-8222-222222222222",subject="11111111-1111-4111-8111-111111111111";
 const mixed={operation:"mixed-initial-receipt",account,request:"33333333-3333-4333-8333-333333333333",sourceDigest:"c".repeat(64),nextDigest:"d".repeat(64)};
 const mixedReceipt={status:"receipt-verified",operation:mixed.operation,account,request:mixed.request,sourceDigest:mixed.sourceDigest,revision:1,digest:mixed.nextDigest,releaseAdmission:false};
 const mixedHead={...mixedReceipt,status:"mixed-initial-head-verified",subject};
 const headRequest={...mixed,operation:"current-mixed-initial-head"};
 let mixedCalls=0,mixedResult=mixedReceipt;
 const service=async(ref,raw)=>{assert(ref===await sha(token));mixedCalls++;return mixedResult;};
 const denied=createCustomerEdgeHttp({enabled:true,service}),admitted=createCustomerEdgeHttp({enabled:true,service,mixedInitialReadEnabled:true});
 const run=(handler,data)=>call({handler,data:JSON.stringify(data)});
 assert(await run(denied,mixed)===409&&mixedCalls===0);
 assert(await run(admitted,{...mixed,subject})===409&&mixedCalls===0);
 assert(await run(admitted,mixed)===200&&mixedCalls===1);
 for(const bad of [valid,{...mixedReceipt,sourceDigest:"0".repeat(64)},{...mixedReceipt,account:subject},{...mixedReceipt,revision:2},{...mixedReceipt,releaseAdmission:true},mixedHead]){
  mixedResult=bad;assert(await run(admitted,mixed)===409);
 }
 mixedResult=mixedHead;assert(await run(admitted,headRequest)===200);
 mixedResult={...mixedHead,subject:account};assert(await run(admitted,headRequest)===409);
 mixedResult=mixedReceipt;assert(await run(admitted,headRequest)===409);
 assert(await call({handler:admitted})===409);
 console.log("BFIT_MIXED_INITIAL_HTTP_CONTRACT_PASS; opt-in, bound envelopes, wrong domain and unbound proof denied; no hosted transport");
