// Offline qualification of the real HTTP handler using fictional sessions.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildFictionalExport} from "../provider-sandbox/attended-qa-fictional-export.fixture.mjs";
import {createAccountServiceHttp} from "./account-service-http-candidate.mjs";
const plan=JSON.parse(readFileSync("technical/provider-sandbox/attended-qa-fictional-plan.json","utf8"));
const {exportResponse,trusted}=await buildFictionalExport(plan);
const origin="https://bfit-review.example",path="/bfit/account/",now=Date.now();
const sample={...trusted,session:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",checkedAtMs:now,validUntilMs:now+60000,releaseAdmission:false};
let state=sample,reads=0,contexts=0,starts=0,outs=0,pages=0,alter=false;
const json=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json","cache-control":"no-store"}});
const handler=createAccountServiceHttp({origin,clock:()=>now,session:{
 async start(){starts++;return json({status:"sign-in-ready",releaseAdmission:false});},
 async signIn(){pages++;return new Response("Private sign-in review",{headers:{"cache-control":"no-store"}});},
 async resolveContext(){contexts++;return state;},
 async loadVerifiedExport(){reads++;if(alter)state={...sample,session:"dddddddd-dddd-4ddd-8ddd-dddddddddddd"};return exportResponse;},
 async signOut(){outs++;state=null;return json({status:"signed-out",releaseAdmission:false});}
}});
let assertions=0;
function ok(x){assert(x);assertions++;}
const send=(route,input={},opts={})=>handler(new Request(origin+path+route,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",...opts.headers},body:opts.raw??JSON.stringify(input),...opts.init}));
let r=await send("context");ok(r.status===200);ok((await r.json()).context.account===sample.account);ok(r.headers.get("cache-control")==="no-store");
r=await send("training-review",{explicit:true});ok(r.status===200);ok((await r.json()).export.head.digest===sample.head.digest);ok(reads===1);
const before=contexts;
for(const [route,input,options] of [
 ["context",{account:sample.account},{}],["context",{},{headers:{origin:"https://foreign.example"}}],
 ["context",{},{headers:{"sec-fetch-site":"cross-site"}}],["context",{},{headers:{authorization:"fixture"}}],
 ["context",{},{raw:'{"x":1,"x":1}'}],["context",{},{raw:" ".repeat(1025)}],
 ["training-review",{explicit:false},{}],["unknown",{},{ }],["context?account=other",{},{ }]
]){
 r=await send(route,input,options);ok(r.status>=400);
}
ok(contexts===before);ok(reads===1);
state={...sample,head:null};r=await send("context");ok((await r.json()).context.head===null);
r=await send("training-review",{explicit:true});ok(r.status===409);ok(reads===1);
state={...sample,validUntilMs:now-1};r=await send("context");ok((await r.json()).status==="account-unavailable");
state=sample;alter=true;r=await send("training-review",{explicit:true});ok(r.status===409);ok((await r.json()).status==="review-required");
alter=false;state=sample;r=await send("start",{intent:"sign-in"});ok(r.status===200);ok(starts===1);
r=await handler(new Request(origin+path+"sign-in",{headers:{"sec-fetch-site":"cross-site"}}));ok(r.status===403);ok(pages===0);
r=await handler(new Request(origin+path+"sign-in",{headers:{"sec-fetch-site":"same-origin"}}));ok(r.status===200);ok(pages===1);
r=await send("sign-out",{explicit:true});ok((await r.json()).status==="signed-out");ok(outs===1);
r=await send("context");ok((await r.json()).status==="account-unavailable");
// A trusted adapter can still accidentally leak an upstream response. Only
// canonical control payloads and exact opaque-cookie shapes may cross HTTP.
let adapterReply;
const controls=createAccountServiceHttp({origin,clock:()=>now,session:{
 async start(){return adapterReply();},async signIn(){return new Response(null,{status:409});},
 async resolveContext(){return null;},async loadVerifiedExport(){throw Error("unused");},async signOut(){return adapterReply();}
}});
const callControl=kind=>controls(new Request(origin+path+kind,{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json"},body:JSON.stringify(kind==="start"?{intent:"sign-in"}:{explicit:true})}));
const make=(payload,headers={},status=200)=>new Response(JSON.stringify(payload),{status,headers:{"content-type":"application/json","cache-control":"no-store",...headers}});
for(const kind of ["start","sign-out"]){
 const good={status:kind==="start"?"sign-in-ready":"signed-out",releaseAdmission:false};
 adapterReply=()=>make({...good,providerCredential:"must-not-cross"});
 r=await callControl(kind);ok(r.status===409);ok(!(await r.text()).includes("must-not-cross"));
 adapterReply=()=>make(good,{"set-cookie":"provider-token=must-not-cross; Path=/"});
 r=await callControl(kind);ok(r.status===409);ok(r.headers.get("set-cookie")===null);
 adapterReply=()=>make(good,{"x-provider-token":"must-not-cross","access-control-allow-origin":"*"});
 r=await callControl(kind);ok(r.status===200);ok(r.headers.get("x-provider-token")===null);ok(r.headers.get("access-control-allow-origin")===null);
 adapterReply=()=>make(good,{"cache-control":"x-no-store"});
 r=await callControl(kind);ok(r.status===409);
 adapterReply=()=>make(good,{},201);
 r=await callControl(kind);ok(r.status===409);
 adapterReply=()=>make(good,{"location":"https://foreign.example/"});
 r=await callControl(kind);ok(r.status===409);
 adapterReply=()=>make({...good,extra:"x".repeat(1100)});
 r=await callControl(kind);ok(r.status===409);
}
const flowCookie="__Host-bfit-flow="+"a".repeat(64)+"; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax";
adapterReply=()=>make({status:"sign-in-ready",releaseAdmission:false},{"set-cookie":flowCookie});
r=await callControl("start");ok(r.status===200);ok(r.headers.get("set-cookie")===flowCookie);
adapterReply=()=>make({status:"sign-in-ready",releaseAdmission:false},{"set-cookie":flowCookie.replace("300","301")});
r=await callControl("start");ok(r.status===409);
const clearCookie="__Host-bfit-review=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict";
adapterReply=()=>make({status:"review-required",releaseAdmission:false},{"set-cookie":clearCookie},409);
r=await callControl("sign-out");ok(r.status===409);ok(r.headers.get("set-cookie")===clearCookie);
adapterReply=()=>make({status:"signed-out",releaseAdmission:false},{"set-cookie":clearCookie+", unexpected=1"});
r=await callControl("sign-out");ok(r.status===409);ok(r.headers.get("set-cookie")===null);
console.log("BFIT_ACCOUNT_HTTP_CANDIDATE_PASS; assertions="+assertions+"; fictional_sessions=true; hosted=false");
