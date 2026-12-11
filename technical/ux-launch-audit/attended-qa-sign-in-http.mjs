// Private attended sign-in HTTP composition. No route registration or hosting.
// Existing QA scope only. Initiation needs independently approved provider
// delivery and redirect configuration. Browser cannot select email/account.
// The reserved fictional QA address is not deliverable. Do not send to it.
// This adapter takes a server-owned initiation function; its return confirms
// request acceptance only, never actual delivery or authenticated access.
const BASE="/bfit/account/",FLOW="__Host-bfit-flow";
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const headers={"cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; frame-ancestors 'none'","cross-origin-resource-policy":"same-origin"};
const held=()=>new Response('{"status":"review-required","releaseAdmission":false}',{status:409,headers:{...headers,"content-type":"application/json"}});
const flowCookie=x=>typeof x==="string"&&/^__Host-bfit-flow=[a-f0-9]{64}; Max-Age=300; Path=\/; Secure; HttpOnly; SameSite=Lax$/.test(x);
const reviewCookie=x=>{const m=typeof x==="string"&&/^__Host-bfit-review=[a-f0-9]{64}; Max-Age=([1-9][0-9]{0,2}); Path=\/; Secure; HttpOnly; SameSite=Strict$/.exec(x);return !!m&&Number(m[1])<=120;};
const clear=FLOW+"=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax";
function flowPresent(req){
 const raw=req.headers.get("cookie")??"";if(raw.length>8192)return false;
 const related=raw.split(";").map(x=>x.trim()).filter(x=>[FLOW,"__Host-bfit-review"].includes(x.split("=")[0].trim()));
 return related.length===1&&related[0].startsWith(FLOW+"=")&&hex(related[0].slice(FLOW.length+1));
}
async function canonicalStart(req){
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!req.body)return false;
 const r=req.body.getReader();let n=0,raw="",timer;const dec=new TextDecoder("utf-8",{fatal:true});
 const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("deadline")),2000);});
 try{for(;;){const x=await Promise.race([r.read(),stop]);if(x.done)break;n+=x.value.byteLength;if(n>128)return false;raw+=dec.decode(x.value,{stream:true});}raw+=dec.decode();return raw==='{"intent":"sign-in"}';}
 finally{clearTimeout(timer);void r.cancel().catch(()=>{});r.releaseLock();}
}
export function createAttendedQaSignInHttp({origin,flow,service,initiate,admitted=()=>false,clock=Date.now}={}){
 if(new URL(origin).origin!==origin||new URL(origin).protocol!=="https:"||![flow?.begin,flow?.cancel,flow?.complete,service?.handle,initiate,admitted,clock].every(f=>typeof f==="function"))throw Error("private attended configuration");
 const allowed=async()=>await admitted()===true;
 return async req=>{
  try{
   const u=new URL(req.url);
   if(u.origin!==origin||req.headers.has("authorization")||u.hash)return held();
   if(![BASE+"start",BASE+"sign-in",BASE+"callback"].includes(u.pathname))return service.handle(req);
   if(!await allowed())return held();
   if(u.pathname===BASE+"start"){
    if(req.method!=="POST"||u.search||req.headers.get("origin")!==origin||req.headers.get("sec-fetch-site")!=="same-origin"||!await canonicalStart(req))return held();
    const pending=await flow.begin(req,{attended:true});
    if(!pending||!hex(pending.state)||!flowCookie(pending.cookie)||!/^[-_A-Za-z0-9]{43}$/.test(pending.challenge??"")||pending.method!=="S256"||!Number.isSafeInteger(pending.expiresAtMs)||clock()>=pending.expiresAtMs)return held();
    const callback=new URL(origin+BASE+"callback");callback.searchParams.set("state",pending.state);
    // No browser-supplied address, redirect or verifier. A future provider
    // adapter must qualify this exact redirect pattern and delivery policy.
    const initiated=await initiate({redirectTo:callback.href,challenge:pending.challenge,method:"S256",expiresAtMs:pending.expiresAtMs});
    if(initiated!==true||!await allowed()||clock()>=pending.expiresAtMs){
     // Failed/uncertain initiation remains held until the original flow
     // lease expires; no automatic retry or resend.
     return held();
    }
    return new Response('{"status":"sign-in-ready","releaseAdmission":false}',{status:200,headers:{...headers,"content-type":"application/json","set-cookie":pending.cookie}});
   }
   if(u.pathname===BASE+"sign-in"){
    if(req.method!=="GET"||u.search||req.headers.get("sec-fetch-site")!=="same-origin"||!flowPresent(req))return held();
    // No credentials or dynamic HTML. This page never asserts delivery.
    const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Check your sign-in</title><main><h1>Check your sign-in</h1><p>Open the sign-in link on this device when it arrives. You can keep training as a guest.</p><p><a href="/bfit/app/app/index.html">Return to training</a></p></main></html>';
    return new Response(html,{headers:{...headers,"content-type":"text/html; charset=utf-8"}});
   }
   if(req.method!=="GET"||!flowPresent(req))return held();
   const result=await flow.complete(req,{attended:true});
   if(!exact(result,["reviewCookie","clearFlowCookie","releaseAdmission"])||result.releaseAdmission!==false||!reviewCookie(result.reviewCookie)||result.clearFlowCookie!==clear)return held();
   if(!await allowed()){
    try{await service.handle(new Request(origin+BASE+"sign-out",{method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:result.reviewCookie.split(";")[0]},body:'{"explicit":true}'}));}catch{}
    return held();
   }
   // Remove the provider code/state from the visible URL. No query, token,
   // account identifier or external destination in the fixed redirect.
   const out=new Headers({...headers,location:origin+"/bfit/app/app/index.html"});
   out.append("set-cookie",result.reviewCookie);out.append("set-cookie",clear);
   return new Response(null,{status:303,headers:out});
  }catch{return held();}
 };
}
