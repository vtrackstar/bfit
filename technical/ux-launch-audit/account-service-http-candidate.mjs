// Private same-origin HTTP server boundary for the account review screen.
// Never deployed by this module. All identity and session operations belong
// to server-owned adapters; no client-selected account or bearer accepted.
import {createMixedWorkspaceReadReview} from "./mixed-workspace-read-review.mjs";
const path="/bfit/account/";
const exact=(x,keys)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const headOk=h=>h===null||exact(h,["revision","generation","digest"])&&Number.isSafeInteger(h.revision)&&h.revision>=2&&h.revision<=401&&Number.isSafeInteger(h.generation)&&h.generation>=0&&typeof h.digest==="string"&&/^[0-9a-f]{64}$/.test(h.digest);
const baseHeaders={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'","cross-origin-resource-policy":"same-origin"};
const held={status:"review-required",releaseAdmission:false};
const unavailable={status:"account-unavailable",releaseAdmission:false};
const response=(status,payload)=>new Response(JSON.stringify(payload),{status,headers:baseHeaders});
const maxRequest=1024,maxResponse=4194304;
async function body(req){
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!req.body)throw Error("body");
 const len=req.headers.get("content-length");
 if(len!==null&&(!/^\d{1,4}$/.test(len)||Number(len)>maxRequest))throw Error("length");
 const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let raw="",size=0,timer;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("timeout")),2000);});
 try{
  for(;;){
   const r=await Promise.race([reader.read(),deadline]);if(r.done)break;
   size+=r.value.byteLength;if(size>maxRequest)throw Error("bound");raw+=decoder.decode(r.value,{stream:true});
  }
  raw+=decoder.decode();if(len!==null&&size!==Number(len))throw Error("length");
  // All accepted request bodies have an exact canonical spelling; this also
  // denies duplicate fields, ambiguous whitespace and unexpected account IDs.
  const v=JSON.parse(raw);if(JSON.stringify(v)!==raw)throw Error("shape");return v;
 }finally{clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
}
// Rebuild control responses rather than forward provider adapter headers or
// arbitrary data. The only permitted cookies are opaque flow handles at start
// and the fixed review-cookie deletion at sign-out. No provider token.
const clearReview="__Host-bfit-review=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict";
function allowedCookie(cookie,kind){
 if(cookie===null)return true;
 if(kind==="sign-out")return cookie===clearReview;
 const m=/^__Host-bfit-flow=[a-f0-9]{64}; Max-Age=([1-9][0-9]{0,2}); Path=\/; Secure; HttpOnly; SameSite=Lax$/.exec(cookie);
 return !!m&&Number(m[1])<=300;
}
async function controlReply(r,kind){
 if(!(r instanceof Response)||r.headers.has("location")||!r.headers.get("cache-control")?.toLowerCase().split(",").some(x=>x.trim()==="no-store"))return response(409,held);
 const good=r.status===200,denied=r.status===409;
 if(!good&&!denied)return response(409,held);
 const cookie=r.headers.get("set-cookie");
 if(!allowedCookie(cookie,kind)||kind==="start"&&denied&&cookie!==null)return response(409,held);
 const expected=good?(kind==="start"?"sign-in-ready":"signed-out"):"review-required";
 const v=await body(r);
 if(!exact(v,["status","releaseAdmission"])||v.status!==expected||v.releaseAdmission!==false)return response(409,held);
 const headers={...baseHeaders,...(cookie===null?{}:{"set-cookie":cookie})};
 return new Response(JSON.stringify({status:expected,releaseAdmission:false}),{status:r.status,headers});
}
export function createAccountServiceHttp({origin,session,clock=Date.now}={}){
 const u=new URL(origin);
 if(u.origin!==origin||u.protocol!=="https:"&&!(u.protocol==="http:"&&u.hostname==="127.0.0.1")||
 ![session?.start,session?.signIn,session?.resolveContext,session?.loadVerifiedExport,session?.signOut].every(f=>typeof f==="function"))throw Error("trusted service configuration required");
 const valid=c=>{
  const now=clock();
  return exact(c,["account","subject","session","head","validUntilMs","checkedAtMs","releaseAdmission"])&&uuid(c.account)&&uuid(c.subject)&&uuid(c.session)&&c.account!==c.subject&&headOk(c.head)&&c.releaseAdmission===false&&Number.isSafeInteger(now)&&Number.isSafeInteger(c.checkedAtMs)&&Number.isSafeInteger(c.validUntilMs)&&c.checkedAtMs<=now&&now<c.validUntilMs&&now-c.checkedAtMs<=300000&&c.validUntilMs-c.checkedAtMs<=300000;
 };
 const same=(a,b)=>a.account===b.account&&a.subject===b.subject&&a.session===b.session&&JSON.stringify(a.head)===JSON.stringify(b.head)&&b.checkedAtMs>=a.checkedAtMs;
 return async req=>{
  try{
   const url=new URL(req.url);
   if(url.origin!==origin||url.search||url.hash||req.headers.has("authorization"))return response(403,held);
   const route=url.pathname;
   // A server-owned sign-in page may be served only by the explicit adapter.
   // It must implement its own protected form and callback; no open redirect.
   if(route===path+"sign-in"&&req.method==="GET"){
    if(req.headers.get("sec-fetch-site")!=="same-origin")return response(403,held);
    return await session.signIn(req);
   }
   if(req.method!=="POST")return response(405,held);
   if(req.headers.get("origin")!==origin||req.headers.get("sec-fetch-site")!==null&&req.headers.get("sec-fetch-site")!=="same-origin")return response(403,held);
   if(![path+"start",path+"context",path+"training-review",path+"sign-out"].includes(route))return response(404,held);
   const input=await body(req);
   if(route===path+"start"){
    if(!exact(input,["intent"])||input.intent!=="sign-in")return response(400,held);
    // Adapter controls the session-start cookie; the browser never sees a
    // token or arbitrary provider redirect. Reject unrecognized outcomes.
    return await controlReply(await session.start(req),"start");
   }
   if(route===path+"sign-out"){
    if(!exact(input,["explicit"])||input.explicit!==true)return response(400,held);
    return await controlReply(await session.signOut(req),"sign-out");
   }
   if(route===path+"context"&&!exact(input,[])||route===path+"training-review"&&(!exact(input,["explicit"])||input.explicit!==true))return response(400,held);
   const first=structuredClone(await session.resolveContext(req));
   if(!valid(first))return response(200,unavailable);
   if(route===path+"context")return response(200,{status:"account-context-reviewed",context:first,releaseAdmission:false});
   if(first.head===null)return response(409,held);
   // No caller-controlled locator. The server adapter reads only the
   // current session's verified history. Revalidate before response.
   const packet=await session.loadVerifiedExport(req,first);
   const after=structuredClone(await session.resolveContext(req));
   if(!valid(after)||!same(first,after))return response(409,held);
   await createMixedWorkspaceReadReview(packet,{account:after.account,subject:after.subject,head:after.head});
   if(!valid(after)||new TextEncoder().encode(JSON.stringify(packet)).byteLength>maxResponse)return response(409,held);
   return response(200,packet);
  }catch{return response(409,held);}
 };
}
