// Dedicated to the protected rehearsal workflow. No live application target.
import {createHash,createHmac,randomBytes} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {setTimeout as wait} from "node:timers/promises";
import assert from "node:assert/strict";
const host="https://bfit-host-rehearsal.trainwithbfit.workers.dev";
const sandbox="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal";
const path="/bfit/api/private-rehearsal";
const endpoint="https://api.cloudflare.com/client/v4/accounts/02a8df9eec3319ed55c6da346580efcf/workers/scripts/bfit-host-rehearsal";
const previous="a9714b9e-4f61-413c-92d8-9755cb4f0324";
const original="35c61d4d986f99321f53f48e7234ab74d9686d3b2591e93ad976675c594b0759";
const hash=v=>createHash("sha256").update(v).digest("hex");
const expected={status:"closed-gate-connections-verified",lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false,releaseAdmission:false,guestOnly:true};
const signedReceipt=token=>JSON.stringify({...expected,proof:createHmac("sha256",token).update("bfit-private-relay-v1:"+JSON.stringify(expected)).digest("hex")});
let phase="startup";
const demand=v=>{if(!v)throw Error("held")};
const checkpoint=name=>{phase=name;console.log("Rehearsal phase: "+name);};
const valid=v=>/^[0-9a-f]{64}$/.test(v);
function wrapLegacy(source,digest,expires){
 demand(valid(digest)&&Number.isSafeInteger(expires));
 const anchor="var worker_default = { async fetch(request, env) {";
 demand(source.split(anchor).length===2);
 return source.replace(anchor,()=>anchor+`
  if(request.url===${JSON.stringify(host+path)}){
   const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
   const auth=request.headers.get("authorization")||"";
   if(Date.now()>=${expires}||request.method!=="POST"||request.headers.has("cookie")||!/^Bearer [a-f0-9]{64}$/.test(auth))return deny();
   const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth.slice(7))));
   if(Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")!=="${digest}")return deny();
   const r=await fetch("${sandbox}",{method:"POST",redirect:"error",headers:{authorization:auth,"x-bfit-sandbox-check":"1"}});
   if(r.status!==200||!r.headers.get("cache-control")?.includes("no-store")||r.headers.has("set-cookie"))return deny();
   const text=await r.text();
   if(text!==${JSON.stringify(JSON.stringify(expected))})return deny();
   return new Response(text,{headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }
`);
}

function wrapPrior(source,digest,expires){
 demand(valid(digest)&&Number.isSafeInteger(expires));
 const anchor="var worker_default = { async fetch(request, env) {";
 demand(source.split(anchor).length===2);
 return source.replace(anchor,()=>anchor+`
  if(request.url===${JSON.stringify(host+path)}){
   const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
   const auth=request.headers.get("authorization")||"";
   if(Date.now()>=${expires}||request.method!=="POST"||request.headers.has("cookie")||!/^Bearer [a-f0-9]{64}$/.test(auth))return deny();
   let bytes;
   try{bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth.slice(7))));}catch{return deny();}
   if(Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")!=="${digest}")return deny();
   const held=stage=>new Response(null,{status:502,headers:{"cache-control":"private, no-store","x-bfit-rehearsal-stage":stage}});
   let r;
   try{r=await globalThis.fetch("${sandbox}",{method:"POST",redirect:"error",headers:{authorization:auth,"x-bfit-sandbox-check":"1"},signal:AbortSignal.timeout(20000)});}catch{return held("upstream-fetch");}
   if(r.status!==200)return held("upstream-status-"+r.status);
   if(!r.headers.get("cache-control")?.includes("no-store")||r.headers.has("set-cookie")||r.headers.has("location"))return held("upstream-headers");
   let text;
   try{
    const reader=r.body.getReader(),buffer=new Uint8Array(1024);let length=0;
    try{for(;;){const result=await reader.read();if(result.done)break;if(length+result.value.length>buffer.length){await reader.cancel();return held("upstream-size");}buffer.set(result.value,length);length+=result.value.length;}}finally{reader.releaseLock();}
    text=new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,length));
   }catch{return held("upstream-body");}
   if(text!==${JSON.stringify(JSON.stringify(expected))})return held("upstream-contract");
   if(Date.now()>=${expires})return held("expired");
   return new Response(text,{headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }
`);
}

function wrapManual(source,digest,expires){
 demand(valid(digest)&&Number.isSafeInteger(expires));
 const anchor="var worker_default = { async fetch(request, env) {";
 demand(source.split(anchor).length===2);
 return source.replace(anchor,()=>anchor+`
  if(request.url===${JSON.stringify(host+path)}){
   const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
   const auth=request.headers.get("authorization")||"";
   if(Date.now()>=${expires}||request.method!=="POST"||request.headers.has("cookie")||!/^Bearer [a-f0-9]{64}$/.test(auth))return deny();
   let bytes;
   try{bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth.slice(7))));}catch{return deny();}
   if(Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")!=="${digest}")return deny();
   const held=stage=>new Response(null,{status:502,headers:{"cache-control":"private, no-store","x-bfit-rehearsal-stage":stage}});
   let r;
   try{r=await globalThis.fetch("${sandbox}",{method:"POST",redirect:"manual",headers:{authorization:auth,"x-bfit-sandbox-check":"1"},signal:AbortSignal.timeout(20000)});}catch{return held("upstream-fetch");}
   if(r.status>=300&&r.status<400)return held("upstream-redirect");
   if(r.status!==200)return held("upstream-status-"+r.status);
   if(!r.headers.get("cache-control")?.includes("no-store")||r.headers.has("set-cookie")||r.headers.has("location"))return held("upstream-headers");
   let text;
   try{
    const reader=r.body.getReader(),buffer=new Uint8Array(1024);let length=0;
    try{for(;;){const result=await reader.read();if(result.done)break;if(length+result.value.length>buffer.length){await reader.cancel();return held("upstream-size");}buffer.set(result.value,length);length+=result.value.length;}}finally{reader.releaseLock();}
    text=new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,length));
   }catch{return held("upstream-body");}
   if(text!==${JSON.stringify(JSON.stringify(expected))})return held("upstream-contract");
   if(Date.now()>=${expires})return held("expired");
   return new Response(text,{headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }
`);
}

function wrapDiagnostic(source,digest,expires){
 demand(valid(digest)&&Number.isSafeInteger(expires));
 const anchor="var worker_default = { async fetch(request, env) {";
 demand(source.split(anchor).length===2);
 return source.replace(anchor,()=>anchor+`
  if(request.url===${JSON.stringify(host+path)}){
   const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
   const auth=request.headers.get("authorization")||"";
   if(Date.now()>=${expires}||request.method!=="POST"||request.headers.has("cookie")||!/^Bearer [a-f0-9]{64}$/.test(auth))return deny();
   let bytes;
   try{bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth.slice(7))));}catch{return deny();}
   if(Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")!=="${digest}")return deny();
   const held=stage=>new Response(null,{status:502,headers:{"cache-control":"private, no-store","x-bfit-rehearsal-stage":stage}});
   let r;
   try{r=await globalThis.fetch("${sandbox}",{method:"POST",redirect:"manual",headers:{authorization:auth,"x-bfit-sandbox-check":"1"},signal:AbortSignal.timeout(20000)});}catch{return held("upstream-fetch");}
   if(r.status>=300&&r.status<400)return held("upstream-redirect");
   if(r.status===403&&r.headers.get("cache-control")?.includes("no-store")&&!r.headers.has("set-cookie")&&!r.headers.has("location")){
    const reason=r.headers.get("x-bfit-pairing-stage");
    if(["body","expired","configuration","readiness","guest"].includes(reason))return held("sandbox-"+reason);
   }
   if(r.status!==200)return held("upstream-status-"+r.status);
   if(!r.headers.get("cache-control")?.includes("no-store")||r.headers.has("set-cookie")||r.headers.has("location"))return held("upstream-headers");
   let text;
   try{
    const reader=r.body.getReader(),buffer=new Uint8Array(1024);let length=0;
    try{for(;;){const result=await reader.read();if(result.done)break;if(length+result.value.length>buffer.length){await reader.cancel();return held("upstream-size");}buffer.set(result.value,length);length+=result.value.length;}}finally{reader.releaseLock();}
    text=new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,length));
   }catch{return held("upstream-body");}
   if(text!==${JSON.stringify(JSON.stringify(expected))})return held("upstream-contract");
   if(Date.now()>=${expires})return held("expired");
   return new Response(text,{headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }
`);
}

function wrap(source,digest,expires){
 demand(valid(digest)&&Number.isSafeInteger(expires));
 const anchor="var worker_default = { async fetch(request, env) {";
 demand(source.split(anchor).length===2);
 return source.replace(anchor,()=>anchor+`
  if(request.url===${JSON.stringify(host+path)}){
   const deny=()=>new Response(null,{status:403,headers:{"Cache-Control":"no-store"}});
   const auth=request.headers.get("authorization")||"";
   if(Date.now()>=${expires}||request.method!=="POST"||request.headers.has("cookie")||!/^Bearer [a-f0-9]{64}$/.test(auth))return deny();
   let bytes;
   try{bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth.slice(7))));}catch{return deny();}
   if(Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")!=="${digest}")return deny();
   const held=stage=>new Response(null,{status:502,headers:{"cache-control":"private, no-store","x-bfit-rehearsal-stage":stage}});
   let r;
   try{r=await globalThis.fetch("${sandbox}",{method:"POST",redirect:"manual",cache:"no-store",headers:{authorization:auth,"x-bfit-sandbox-check":"1","cache-control":"no-store"},signal:AbortSignal.timeout(20000)});}catch{return held("upstream-fetch");}
   if(r.status>=300&&r.status<400)return held("upstream-redirect");
   if(r.status===403&&r.headers.get("cache-control")?.includes("no-store")&&!r.headers.has("set-cookie")&&!r.headers.has("location")){
    const reason=r.headers.get("x-bfit-pairing-stage");
    if(["body","expired","configuration","readiness","guest"].includes(reason))return held("sandbox-"+reason);
   }
   if(r.status!==200)return held("upstream-status-"+r.status);
   if(r.headers.has("location"))return held("upstream-location");
   if(r.headers.has("set-cookie"))return held("upstream-cookie");
   const cc=r.headers.get("cache-control");
   if(cc!==null&&!cc.toLowerCase().split(",").map(v=>v.trim()).includes("no-store"))return held("upstream-cache");
   if(cc!==null&&cc.toLowerCase().split(",").some(v=>{const directive=v.trim();return /^public(?:\\s*=|$)/.test(directive)||/^(?:s-maxage|max-age)(?:\\s*=|$)/.test(directive)&&!/^(?:s-maxage|max-age)\\s*=\\s*0$/.test(directive);}))return held("upstream-cache");
   if(r.headers.has("age")&&r.headers.get("age")!=="0")return held("upstream-cache");
   const cacheStatus=r.headers.get("cf-cache-status");
   if(cacheStatus!==null&&!["DYNAMIC","BYPASS","MISS","NONE","UNKNOWN"].includes(cacheStatus.toUpperCase()))return held("upstream-cache");
   if(!/^application\\/json(?:;|$)/i.test(r.headers.get("content-type")||""))return held("upstream-content-type");
   let text;
   try{
    const reader=r.body.getReader(),buffer=new Uint8Array(1024);let length=0;
    try{for(;;){const result=await reader.read();if(result.done)break;if(length+result.value.length>buffer.length){await reader.cancel();return held("upstream-size");}buffer.set(result.value,length);length+=result.value.length;}}finally{reader.releaseLock();}
    text=new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,length));
   }catch{return held("upstream-body");}
   const receipt=${JSON.stringify(JSON.stringify(expected))};
   let proof;
   try{
    const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(auth.slice(7)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const signature=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("bfit-private-relay-v1:"+receipt)));
    proof=Array.from(signature,b=>b.toString(16).padStart(2,"0")).join("");
   }catch{return held("upstream-proof");}
   if(text!==JSON.stringify({...JSON.parse(receipt),proof}))return held("upstream-contract");
   if(Date.now()>=${expires})return held("expired");
   return new Response(receipt,{headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }
`);
}

// The script-content API returns the most recently uploaded source, not
// necessarily the version serving traffic after a rollback. Reconstruct only
// the exact, previously reviewed wrapper; never learn a new baseline hash.
function recoverPinnedSource(source,pin=original){
 if(hash(source)===pin)return source;
 const anchor="var worker_default = { async fetch(request, env) {";
 demand(source.split(anchor).length===2);
 const start=source.indexOf(anchor)+anchor.length;
 const end=source.indexOf("\n  const url = new URL(request.url);",start);
 demand(end>start);
 const wrapper=source.slice(start,end);
 const expiry=wrapper.match(/Date\.now\(\)>=(\d+)\|\|/);
 const digest=wrapper.match(/\.join\(""\)!=="([a-f0-9]{64})"/);
 demand(expiry&&digest&&Number.isSafeInteger(Number(expiry[1])));
 const base=source.slice(0,start)+source.slice(end);
 demand(hash(base)===pin&&[wrapLegacy,wrapPrior,wrapManual,wrapDiagnostic,wrap].some(build=>build(base,digest[1],Number(expiry[1]))===source));
 return base;
}
async function publicStatus(url,headers={},timeout=10000){
 const r=await fetch(host+url,{method:"POST",headers,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(timeout)});
 return r;
}
async function waitForStatus(url,wanted,transient,request=publicStatus,clock=Date.now,pause=wait){
 const until=clock()+30000;
 for(;;){
  const r=await request(url);
  console.log("Rehearsal status "+r.status);
  if(r.status===wanted)return;
  demand(transient.includes(r.status)&&clock()<until);
  await pause(1000);
 }
}

async function cf(suffix,method="GET",body){
 const headers={Authorization:"Bearer "+process.env.CF_TOKEN};
 if(typeof body==="string")headers["Content-Type"]="application/json";
 const r=await fetch(endpoint+suffix,{method,body,headers,redirect:"error",signal:AbortSignal.timeout(20000)});
 demand(r.ok);
 if(!suffix&&method==="GET"){
  const parts=await r.formData();
  demand(parts.getAll("worker.js").length===1);
  const item=parts.get("worker.js");
  return typeof item==="string"?item:await item.text();
 }
 const obj=await r.json();demand(obj.success);return obj.result;
}
async function current(){
 const list=(await cf("/deployments")).deployments[0].versions;
 demand(list.length===1&&list[0].percentage===100);
 return list[0].version_id;
}
async function baseline(){
 demand(await current()===previous);
 const settings=await cf("/settings"),domain=await cf("/subdomain");
 demand(domain.enabled===true&&domain.previews_enabled===false);
 demand(settings.bindings.length===1&&settings.bindings[0].type==="assets"&&settings.bindings[0].name==="ASSETS");
 const source=recoverPinnedSource(await cf(""));
 demand(await current()===previous);
 return source;
}
async function restore(read=cf,active=current,verify=baseline,markerFile="attempt"){
 if(await active()!==previous){
  const marker=readFileSync(markerFile,"utf8");
  demand(valid(marker)&&hash(await read(""))===marker);
  await read("/deployments","POST",JSON.stringify({strategy:"percentage",versions:[{version_id:previous,percentage:100}]}));
 }
 await verify();
 if(read===cf){await waitForStatus(path,503,[403]);demand((await publicStatus("/bfit/api/connected-account")).status===503);console.log("Verified original rehearsal version, pinned source, assets binding and disabled routes");}
}
async function publish(){
 checkpoint("baseline-before-pairing");
 const base=await baseline();
 await waitForStatus(path,503,[]);
 demand((await publicStatus("/bfit/api/connected-account")).status===503);
 const token=readFileSync("credential","utf8"),digest=hash(token);
 demand(valid(token)&&digest===readFileSync("fingerprint","utf8"));
 // Wait for explicit sandbox pairing before any Cloudflare mutation.
 checkpoint("sandbox-pairing");
 const until=Date.now()+420000;
 for(;;){
  demand(Date.now()<until);
  const r=await fetch(sandbox,{method:"GET",headers:{"x-bfit-pair":digest},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(r.status===204&&r.headers.get("x-bfit-pair")===digest)break;
  demand(r.status===403);await wait(15000);
 }
 checkpoint("paired-baseline");
 demand(await baseline()===base);
 const source=wrap(base,digest,Date.now()+120000);
 const body=new FormData();
 body.set("metadata",JSON.stringify({main_module:"worker.js",compatibility_date:"2026-12-08",keep_assets:true,bindings:[{name:"ASSETS",type:"assets"}]}));
 body.set("worker.js",new Blob([source],{type:"application/javascript+module"}),"worker.js");
 writeFileSync("attempt",hash(source),{flag:"wx"});
 try{
  checkpoint("upload-rehearsal");
  demand(await current()===previous);
  await cf("","PUT",body);
  checkpoint("uploaded-source");
  demand(hash(await cf(""))===hash(source));
  demand(await current()!==previous);
  checkpoint("wait-for-private-route");
  await waitForStatus(path,403,[503]);
  checkpoint("ordinary-route-denial");
  demand((await publicStatus("/bfit/api/connected-account")).status===503);
  checkpoint("authenticated-relay");
  const r=await publicStatus(path,{authorization:"Bearer "+token},45000);
  console.log("Authenticated relay response status "+r.status);
  const stage=r.headers.get("x-bfit-rehearsal-stage");
  if(stage&&/^(upstream-(fetch|redirect|status-[1-5][0-9]{2}|headers|size|body|contract|cache|cookie|location|content-type|proof)|sandbox-(body|expired|configuration|readiness|guest)|expired)$/.test(stage))console.log("Authenticated relay held stage "+stage);
  demand(r.status===200&&!r.headers.has("set-cookie")&&r.headers.get("cache-control")?.includes("no-store")&&await r.text()===JSON.stringify(expected));
  console.log("PASS authenticated Worker-to-sandbox transport, guest only, five lanes closed");
 }finally{const failedPhase=phase;try{checkpoint("restore-rehearsal");await restore();}finally{phase=failedPhase;}}
}
async function test(){
 const token=randomBytes(32).toString("hex");
 const source="var worker_default = { async fetch(request, env) {return new Response(null,{status:503})} };return worker_default;";
 let calls=0;
 const build=time=>new Function("globalThis",wrap(source,hash(token),time))({fetch:async(url,opts)=>{
  calls++;assert.equal(url,sandbox);assert.equal(opts.redirect,"manual");assert.equal(opts.cache,"no-store");assert.equal(opts.headers["cache-control"],"no-store");assert.equal(opts.headers.authorization,"Bearer "+token);
  return new Response(signedReceipt(token),{headers:{"content-type":"application/json","cache-control":"private, no-store"}});
 }});
 const worker=build(Date.now()+5000),auth={authorization:"Bearer "+token};
 const call=(w,headers={},url=host+path)=>w.fetch(new Request(url,{method:"POST",headers}));
 assert.equal((await call(worker)).status,403);
 assert.equal((await call(worker,{...auth,cookie:"x=1"})).status,403);
 assert.equal((await call(worker,auth,host+"/bfit/api/connected-account")).status,503);
 assert.equal((await call(build(0),auth)).status,403);
 assert.equal(calls,0);assert.equal((await call(worker,auth)).status,200);assert.equal(calls,1);
 const marker="test-rollback";
 writeFileSync(marker,hash(source),{flag:"wx"});
 let rolled=false;
 const fake=async(suffix,method,body)=>{
  if(!suffix)return source;
  assert.equal(method,"POST");assert.equal(suffix,"/deployments");
  assert.deepEqual(JSON.parse(body).versions,[{version_id:previous,percentage:100}]);
  rolled=true;
 };
 await assert.rejects(restore(async()=>source+"other",async()=>"changed",()=>{},marker));
 assert.equal(rolled,false);
 await restore(fake,async()=>"temporary",()=>assert(rolled),marker);
 const {unlinkSync}=await import("node:fs");
 unlinkSync(marker);
 const base=source.replace("return new Response(null,{status:503})","\n  const url = new URL(request.url);\n  return new Response(null,{status:503})");
 const wrapped=wrap(base,hash(token),123456);
 assert.equal(recoverPinnedSource(base,hash(base)),base);
 assert.equal(recoverPinnedSource(wrapped,hash(base)),base);
 assert.equal(recoverPinnedSource(wrapLegacy(base,hash(token),123456),hash(base)),base);
 assert.equal(recoverPinnedSource(wrapPrior(base,hash(token),123456),hash(base)),base);
 assert.equal(recoverPinnedSource(wrapManual(base,hash(token),123456),hash(base)),base);
 assert.equal(recoverPinnedSource(wrapDiagnostic(base,hash(token),123456),hash(base)),base);
 const withUpstream=fn=>new Function("globalThis",wrap(source,hash(token),Date.now()+5000))({fetch:fn});
 for(const [fn,stage] of [[async()=>{throw Error("private details");},"upstream-fetch"],[async()=>new Response(null,{status:503}),"upstream-status-503"],[async()=>new Response(null,{status:307,headers:{location:"https://invalid.example/"}}),"upstream-redirect"],[async()=>new Response("bad"),"upstream-content-type"],[async()=>new Response("x".repeat(1025),{headers:{"cache-control":"no-store","content-type":"application/json"}}),"upstream-size"],[async()=>new Response("wrong",{headers:{"cache-control":"no-store","content-type":"application/json"}}),"upstream-contract"]]){const r=await call(withUpstream(fn),auth);assert.equal(r.status,502);assert.equal(r.headers.get("x-bfit-rehearsal-stage"),stage);assert.equal(await r.text(),"");}
 const fresh=await call(withUpstream(async()=>new Response(signedReceipt(token),{headers:{"content-type":"application/json","cf-cache-status":"DYNAMIC"}})),auth);
 assert.equal(fresh.status,200);assert.deepEqual(await fresh.json(),expected);assert.equal(fresh.headers.get("cache-control"),"private, no-store");
 for(const [h,stage] of [[{"cache-control":"public,max-age=60"},"upstream-cache"],[{"cache-control":"no-store, public"},"upstream-cache"],[{"cache-control":"no-store, max-age=01"},"upstream-cache"],[{"cache-control":"no-store, s-maxage=broken"},"upstream-cache"],[{"cf-cache-status":"HIT"},"upstream-cache"],[{age:"1"},"upstream-cache"],[{"set-cookie":"x=y"},"upstream-cookie"],[{location:"https://invalid.example"},"upstream-location"]]){
  const r=await call(withUpstream(async()=>new Response(signedReceipt(token),{headers:{"content-type":"application/json",...h}})),auth);
  assert.equal(r.status,502);assert.equal(r.headers.get("x-bfit-rehearsal-stage"),stage);assert(!r.headers.has("set-cookie"));
 }
 for(const body of [JSON.stringify(expected),signedReceipt("f".repeat(64)),signedReceipt(token).replace('"guestOnly":true','"guestOnly":false')]){
  const r=await call(withUpstream(async()=>new Response(body,{headers:{"content-type":"application/json"}})),auth);assert.equal(r.status,502);assert.equal(r.headers.get("x-bfit-rehearsal-stage"),"upstream-contract");
 }
 for(const stage of ["body","expired","configuration","readiness","guest"]){const r=await call(withUpstream(async()=>new Response(null,{status:403,headers:{"cache-control":"private, no-store","x-bfit-pairing-stage":stage}})),auth);assert.equal(r.status,502);assert.equal(r.headers.get("x-bfit-rehearsal-stage"),"sandbox-"+stage);}
 for(const headers of [{"cache-control":"private, no-store","x-bfit-pairing-stage":"not-allowlisted"},{"x-bfit-pairing-stage":"body"},{"cache-control":"private, no-store","x-bfit-pairing-stage":"body","set-cookie":"x=y"},{"cache-control":"private, no-store","x-bfit-pairing-stage":"body",location:"https://invalid.example"}]){const r=await call(withUpstream(async()=>new Response(null,{status:403,headers})),auth);assert.equal(r.headers.get("x-bfit-rehearsal-stage"),"upstream-status-403");}
 assert.equal((await call(withUpstream(async()=>{throw Error("unexpected");}))).headers.has("x-bfit-rehearsal-stage"),false);
 assert.throws(()=>recoverPinnedSource(wrapped.replace("redirect:\"manual\"","redirect:\"follow\""),hash(base)));
 assert.throws(()=>recoverPinnedSource(wrapped,hash(base+"other")));
 let t=0,i=0;await waitForStatus(path,403,[503],async()=>({status:[503,503,403][i++]}),()=>t,async()=>{t+=1000;});
 assert.equal(i,3);
 await assert.rejects(waitForStatus(path,403,[503],async()=>({status:200}),()=>0,async()=>{}));
 console.log("PASS private route, fallback, expiry, cookie rejection, pinned rollback-source recovery and bounded propagation");
}
async function runtimeTest(){
 const {createRequire}=await import("node:module");
 const require=createRequire(process.env.BFIT_WRANGLER_BIN);
 const {Miniflare,convertV4MiniflareOptions}=require("miniflare");
 assert.equal(typeof convertV4MiniflareOptions,"function");
 const token="d".repeat(64),auth={authorization:"Bearer "+token};
 const base="var worker_default = { async fetch(request, env) {return new Response(null,{status:503})} };export default worker_default;";
 const make=(build,outboundService)=>new Miniflare(convertV4MiniflareOptions({
  modules:true,compatibilityDate:"2026-12-08",compatibilityFlags:[],cf:false,
  script:build(base,hash(token),Date.now()+120000),outboundService
 }));
 const call=mf=>mf.dispatchFetch(host+path,{method:"POST",headers:auth});
 let oldCalls=0;
 const previousWorker=make(wrapPrior,()=>{oldCalls++;return new Response(null,{status:403});});
 try{
  const r=await call(previousWorker);assert.equal(r.status,502);assert.equal(r.headers.get("x-bfit-rehearsal-stage"),"upstream-fetch");
  assert.equal(oldCalls,0);
 }finally{await previousWorker.dispose();}
 // Every outbound request is routed to this local service. No fallback to
 // the network, and no real credentials or provider requests.
 let calls=0,unexpected=0;
 const mf=make(wrap,req=>{
  if(req.url!==sandbox||req.method!=="POST"||req.headers.get("authorization")!==auth.authorization||req.headers.get("x-bfit-sandbox-check")!=="1"){unexpected++;return new Response(null,{status:403});}
  calls++;
  if(calls===1)return new Response(signedReceipt(token),{headers:{"content-type":"application/json","cf-cache-status":"DYNAMIC"}});
  if(calls===2)return new Response(null,{status:307,headers:{location:"https://redirect-target.invalid/"}});
  if(calls===3)return new Response(null,{status:403,headers:{"cache-control":"private, no-store","x-bfit-pairing-stage":"readiness"}});
  if(calls===4)return new Response(signedReceipt("f".repeat(64)),{headers:{"content-type":"application/json"}});
  if(calls===5)return new Response(signedReceipt(token),{headers:{"content-type":"application/json","set-cookie":"x=y"}});
  unexpected++;return new Response(null,{status:403});
 });
 try{
  const denied=await mf.dispatchFetch(host+path,{method:"POST"});assert.equal(denied.status,403);
  const ordinary=await mf.dispatchFetch(host+"/bfit/api/connected-account",{method:"POST",headers:auth});assert.equal(ordinary.status,503);
  assert.equal(calls,0);
  const success=await call(mf);assert.equal(success.status,200);assert.deepEqual(await success.json(),expected);assert.equal(calls,1);
  const redirect=await call(mf);assert.equal(redirect.status,502);assert.equal(redirect.headers.get("x-bfit-rehearsal-stage"),"upstream-redirect");assert.equal(await redirect.text(),"");
  const held=await call(mf);assert.equal(held.status,502);assert.equal(held.headers.get("x-bfit-rehearsal-stage"),"sandbox-readiness");assert.equal(await held.text(),"");
  const stale=await call(mf);assert.equal(stale.status,502);assert.equal(stale.headers.get("x-bfit-rehearsal-stage"),"upstream-contract");
  const cookie=await call(mf);assert.equal(cookie.status,502);assert.equal(cookie.headers.get("x-bfit-rehearsal-stage"),"upstream-cookie");assert(!cookie.headers.has("set-cookie"));
  assert.equal(calls,5);assert.equal(unexpected,0);
 }finally{await mf.dispose();}
 console.log("PASS workerd December 8 compatibility: old redirect mode reproduces failure without outbound request, manual succeeds, redirects never followed");
}

const mode=process.argv[2];
if(mode==="test")await test();
else if(mode==="runtime-test")await runtimeTest();
else try{
 demand(process.env.GITHUB_REPOSITORY==="vtrackstar/bfit"&&process.env.GITHUB_REF==="refs/heads/main"&&process.env.GITHUB_ACTOR==="vtrackstar"&&process.env.GITHUB_EVENT_NAME==="workflow_dispatch");
 if(mode==="prepare"){
  const token=randomBytes(32).toString("hex");
  writeFileSync("credential",token,{mode:0o600,flag:"wx"});
  writeFileSync("fingerprint",hash(token),{flag:"wx"});
 }else{
  demand(process.env.CF_TOKEN);
  if(mode==="run")await publish();else if(mode==="restore")await restore();else throw Error();
 }
}catch{console.error("Rehearsal held at phase: "+phase+". Verify pinned rehearsal deployment before retrying.");process.exitCode=1}
