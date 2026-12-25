// Isolated, default-off adaptation of historical customer-auth-routes.
// Existing flow/vault authority only; not mounted; no enrollment, recovery,
// data import, account deletion or sync. Explicit logout before another login.
import {strictAuthJson} from "./strict-auth-json.mjs";
const START="/bfit/api/customer-auth/start",CALLBACK="/bfit/api/customer-auth/callback",LOGOUT="/bfit/api/customer-auth/logout";
const FLOW="__Host-bfit-flow",SESSION="__Host-bfit-customer",BROWSER="__Host-bfit-browser";
const BOOTSTRAP="/bfit/api/customer-auth/browser";
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const clear=n=>n+"=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax";
const flowPattern=/^__Host-bfit-flow=([a-f0-9]{64}); Max-Age=300; Path=\/; Secure; HttpOnly; SameSite=Lax$/;
const sessionPattern=/^__Host-bfit-customer=([a-f0-9]{64}); Max-Age=3600; Path=\/; Secure; HttpOnly; SameSite=Lax$/;
const auth=v=>typeof v==="string"&&v.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
function response(status,cookies=[],location){
 const headers=new Headers({"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; frame-ancestors 'none'","vary":"Cookie"});
 for(const c of cookies)headers.append("set-cookie",c);if(location)headers.set("location",location);
 return new Response(null,{status,headers});
}
function cookies(req){
 const raw=req.headers.get("cookie")??"";if(raw.length>8192)return null;
 const result={flow:null,session:null,browser:null};
 for(const part of raw.split(";")){
  const s=part.trim(),name=s.split("=")[0].trim();
  if(name!==FLOW&&name!==SESSION&&name!==BROWSER)continue;
  const k=name===FLOW?"flow":name===SESSION?"session":"browser",v=s.slice(name.length+1);
  if(result[k]!==null||!s.startsWith(name+"=")||!hex(v))return null;
  result[k]=v;
 }
 return result;
}
async function body(req){
 const length=req.headers.get("content-length");
 if(length!==null&&(!/^[1-9][0-9]{0,2}$/.test(length)||Number(length)>512))return null;
 if(!req.body)return null;
 const reader=req.body.getReader();let timer,size=0;const chunks=[];
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("body timeout")),1000)});
 try{for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;if(!(p.value instanceof Uint8Array))return null;size+=p.value.length;if(size>512)return null;chunks.push(p.value);}
 const bytes=new Uint8Array(size);let offset=0;for(const p of chunks){bytes.set(p,offset);offset+=p.length;}
 return strictAuthJson(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }catch{return null;}finally{clearTimeout(timer);void reader.cancel().catch(()=>{});try{reader.releaseLock()}catch{}}
}
export function createConnectedAuthRoutes({enabled=false,enrollmentEnabled=false,browserFence=null,origin,signIn,vault,confirmations,flows,verifyRetired,verifyFlowAbsent,beginProvider,revokeProvider,admit,allowStart}={}){
 if(enabled!==true)return async()=>response(503);
 if(typeof origin!=="string"||!/^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(origin)||new URL(origin).origin!==origin||
 ![signIn,vault?.get,vault?.revoke,confirmations?.revokeSession,flows?.cancel,flows?.begin,verifyRetired,verifyFlowAbsent,beginProvider,revokeProvider,admit,allowStart].every(v=>typeof v==="function"))throw Error("private route configuration");
 // A null vault.get does NOT prove retirement (pending, expired, unavailable).
 // The injected readback must check the exact tombstone and erased ciphertext.
 if(browserFence!==null&&![browserFence.initialize,browserFence.begin,browserFence.claim,browserFence.publish,browserFence.abort,browserFence.logout,browserFence.allows].every(v=>typeof v==="function"))throw Error("private browser fence configuration");
 if(browserFence?.atomicPublication===true&&![browserFence.verifyPublication,browserFence.abortPublication].every(v=>typeof v==="function"))throw Error("private atomic browser configuration");
 const cancel=async token=>{if(!token)return true;try{await flows.cancel(token);return await verifyFlowAbsent(token)===true;}catch{return false;}};
 async function retire(token){
  try{
   const ref=await sha(token);let before=null;
   try{before=await vault.get(ref);}catch{}
   try{await vault.revoke(ref);}catch{}
   if(await verifyRetired(ref)!==true)return {local:false,remote:false};
   if(await confirmations.revokeSession(ref)!==true)return {local:false,remote:false};
   let remote=false;
   if(before?.binding?.ref===ref&&auth(before.authorization))try{remote=await revokeProvider(before.authorization)===true;}catch{}
   return {local:true,remote};
  }catch{return {local:false,remote:false};}
 }
 return async req=>{
  let minted=null,delivered=false,browser=null,generation=null;
  try{
   const u=new URL(req.url);
   if(u.origin!==origin||u.hash||u.username||u.password||req.headers.has("authorization"))return response(400);
   const c=cookies(req);if(!c)return response(400);
   const sameOrigin=req.headers.get("origin")===origin&&req.headers.get("sec-fetch-site")==="same-origin";
   browser=c.browser;
   if(u.pathname===BOOTSTRAP){
    if(!browserFence)return response(404);
    if(req.method!=="POST"||!sameOrigin||u.search||req.body!==null)return response(403);
    if(browser||c.session||c.flow)return response(409);
    if(await admit()!==true)return response(503);
    const t=await browserFence.initialize();
    return hex(t)?response(204,[BROWSER+"="+t+"; Max-Age=2592000; Path=/; Secure; HttpOnly; SameSite=Lax"]):response(503);
   }
   if(browserFence&&!browser)return response(409);
   if(u.pathname===START){
    if(req.method!=="POST")return response(405);
    if(u.search||!sameOrigin||req.headers.get("content-type")!=="application/json")return response(403);
    if(c.session)return response(409);
    if(await admit()!==true)return response(503);
    const v=await body(req);
    if(!exact(v,["email","explicit","kind"])||v.explicit!==true||!(v.kind==="established-sign-in"||(enrollmentEnabled===true&&v.kind==="first-enrollment"))||typeof v.email!=="string"||v.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(v.email))return response(400);
    if(await allowStart({email:v.email})!==true)return response(429);
    if(!browserFence&&!await cancel(c.flow))return response(409);
    const f=await flows.begin({explicit:true,kind:v.kind});
    const token=typeof f?.cookie==="string"?flowPattern.exec(f.cookie)?.[1]:null;
    if(!token||!hex(f.state)||f.method!=="S256"||! /^[A-Za-z0-9_-]{43}$/.test(f.challenge))return response(503);
    if(browserFence){generation=await browserFence.begin(browser,token);if(generation===null){await cancel(token);return response(409);}}
    const callback=new URL(origin+CALLBACK);callback.searchParams.set("state",f.state);
    // Same generic response whether provider accepts an email or denies it.
    // Rate-limit and delivery-policy implementation remains a separate host gate.
    let sent=false;
    try{if(await admit()===true)sent=await beginProvider({email:v.email,kind:v.kind,challenge:f.challenge,redirectTo:callback.href})===true;}catch{}
    if(!sent){if(browserFence){if(!await browserFence.abort(browser,generation))return response(409);generation=null;}else if(!await cancel(token))return response(503);}
    delivered=true;return response(202,[f.cookie]);
   }
   if(u.pathname===CALLBACK){
    if(req.method!=="GET")return response(405);
    if(c.session)return response(409);
    if(await admit()!==true)return response(503);
    const state=u.searchParams.get("state"),code=u.searchParams.get("code");
    if(!c.flow||!hex(state)||!uid(code)||[...u.searchParams.keys()].length!==2||u.searchParams.getAll("state").length!==1||u.searchParams.getAll("code").length!==1)return response(400);
    if(browserFence){generation=await browserFence.claim(browser,c.flow);if(generation===null)return response(409);}
    const context=browserFence?.atomicPublication===true?Object.freeze({browserToken:browser,flowToken:c.flow,epoch:generation}):null;
    const result=await signIn({code,flowRef:state,browserProof:c.flow},context);
    minted=typeof result?.cookie==="string"?sessionPattern.exec(result.cookie)?.[1]:null;
    if(!minted||!exact(result,["status","cookie","uploadAuthorized","releaseAdmission"])||result.status!=="established-sign-in"||result.uploadAuthorized!==false||result.releaseAdmission!==false)return response(409,[clear(FLOW)]);
    if(await admit()!==true)return response(409,[clear(FLOW)]);
    if(browserFence){const ref=await sha(minted);const published=browserFence.atomicPublication===true?await browserFence.verifyPublication(browser,generation,ref):await browserFence.publish(browser,generation,ref);if(!published)return response(409,[clear(FLOW)]);}
    const res=response(303,[clear(FLOW),result.cookie],origin+"/bfit/app/app/account.html");delivered=true;return res;
   }
   if(u.pathname===LOGOUT){
    if(req.method!=="POST")return response(405);
    if(u.search||!sameOrigin||req.body!==null)return response(403);
    if(browserFence){
     let before=null,ref=null;
     if(c.session){ref=await sha(c.session);try{before=await vault.get(ref);}catch{}}
     const result=await browserFence.logout(browser);if(!result)return response(409);
     let remote=result.ref===null;
     if(result.ref!==null&&result.ref===ref&&before?.binding?.ref===ref&&auth(before.authorization))try{remote=await revokeProvider(before.authorization)===true;}catch{}
     return response(remote?204:202,[clear(SESSION),clear(FLOW)]);
    }
    if(!c.session&&!c.flow)return response(204);
    // Logout remains available even when admission is disabled.
    const retired=c.session?await retire(c.session):{local:true,remote:true};
    const canceled=await cancel(c.flow);
    if(!retired.local||!canceled)return response(409);
    return response(retired.remote?204:202,[clear(SESSION),clear(FLOW)]);
   }
   return response(404);
  }catch{return response(409);}
  finally{if(minted&&!delivered)await retire(minted);if(browserFence&&!delivered&&browser&&generation!==null){if(browserFence.atomicPublication===true)await browserFence.abortPublication(browser,generation);else await browserFence.abort(browser,generation);}}
 };
}
