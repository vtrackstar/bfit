// Owner-only account proxy. Separate from the future customer write proxy.
// No browser access to provider secrets; all routes disabled by default.
const ORIGIN="https://bfit-app.trainwithbfit.workers.dev";
const UPSTREAM="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-owner-account-pilot";
const AUTH="/bfit/api/customer-auth/";
const ROUTES=new Map([["start","POST"],["callback","GET"],["status","POST"],["logout","POST"]]);
const HEADERS={"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; frame-ancestors 'none'","vary":"Cookie"};
const HOLD=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{...HEADERS,"content-type":"application/json"}});
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function createOwnerPilotProxy(fetcher=fetch){
 return {async fetch(req,env){
  const u=new URL(req.url);
  if(!u.pathname.startsWith("/bfit/api/"))return env.ASSETS.fetch(req);
  const route=u.pathname.startsWith(AUTH)?u.pathname.slice(AUTH.length):"";
  if(u.origin!==ORIGIN||u.hash||u.username||u.password||ROUTES.get(route)!==req.method)return HOLD();
  if(env.BFIT_OWNER_PILOT_PROXY!=="enabled"||!hex(env.BFIT_PROXY_SECRET)||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(env.BFIT_CUSTOMER_PUBLISHABLE_KEY??""))return HOLD();
  if(["authorization","x-bfit-proxy-secret","x-bfit-request-path","content-encoding","x-http-method-override"].some(k=>req.headers.has(k)))return HOLD();
  if(req.method==="POST"&&(u.search||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"))return HOLD();
  if(route==="callback"&&(u.search.length>256||req.body!==null))return HOLD();
  if((req.headers.get("cookie")??"").length>8192)return HOLD();
  let body=null;
  try{
   if(route==="start"){
    if(req.headers.get("content-type")!=="application/json"||!req.body)return HOLD();
    const length=req.headers.get("content-length");
    if(length!==null&&(!/^[1-9][0-9]{0,2}$/.test(length)||Number(length)>512))return HOLD();
    const reader=req.body.getReader(),chunks=[];let size=0,timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("deadline")),1000);});
    try{for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;size+=p.value.length;if(size>512)return HOLD();chunks.push(p.value);}}
    finally{clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
    if(!size||length!==null&&Number(length)!==size)return HOLD();
    const bytes=new Uint8Array(size);let offset=0;for(const p of chunks){bytes.set(p,offset);offset+=p.length;}
    const v=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if(!v||Object.keys(v).length!==3||!(v.kind==="established-sign-in"||v.kind==="first-enrollment"&&env.BFIT_OWNER_PILOT_ENROLLMENT==="enabled"&&typeof env.BFIT_OWNER_PILOT_EMAIL==="string"&&typeof v.email==="string"&&v.email.toLowerCase()===env.BFIT_OWNER_PILOT_EMAIL.toLowerCase())||v.explicit!==true||typeof v.email!=="string"||v.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(v.email))return HOLD();
    body=JSON.stringify({email:v.email,kind:v.kind,explicit:true});
   }else if(req.body!==null)return HOLD();
   const h=new Headers({"apikey":env.BFIT_CUSTOMER_PUBLISHABLE_KEY,"x-bfit-proxy-secret":env.BFIT_PROXY_SECRET,"x-bfit-request-path":u.pathname+u.search,"cache-control":"no-store"});
   for(const k of ["cookie","origin","sec-fetch-site"]){const v=req.headers.get(k);if(v!==null)h.set(k,v);}
   if(body!==null)h.set("content-type","application/json");
   const r=await fetcher(UPSTREAM,{method:req.method,headers:h,body,redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000)});
   const out=new Headers(HEADERS);
   const allowed={start:[202],callback:[303],status:[200],logout:[204]}[route];
   if(!allowed.includes(r.status)&&![400,401,403,405,409,413,429,503].includes(r.status))return HOLD();
   if(r.status===303){if(r.headers.get("location")!==ORIGIN+"/bfit/app/app/account.html")return HOLD();out.set("location",ORIGIN+"/bfit/app/app/account.html");}
   const seen=new Set();
   for(const c of r.headers.getSetCookie()){
    const m=/^(__Host-bfit-(flow|customer))=([a-f0-9]{64})?; Max-Age=(0|300|3600); Path=\/; Secure; HttpOnly; SameSite=Lax$/.exec(c);
    if(!m||seen.has(m[1])||(m[3]?m[4]!==({flow:"300",customer:"3600"}[m[2]]):m[4]!=="0"))return HOLD();
    if(m[3]&&!((route==="start"&&m[2]==="flow"&&r.status===202)||(route==="callback"&&m[2]==="customer"&&r.status===303)))return HOLD();
    seen.add(m[1]);out.append("set-cookie",c);
   }
   if(r.status===200){
    if(route!=="status"||!r.headers.get("content-type")?.includes("application/json"))return HOLD();
    const v=await r.json();
    if(!v||v.status!=="account-state"||v.releaseAdmission!==false||! /^[a-f0-9-]{36}$/.test(v.account)||!["active","paused"].includes(v.lifecycle)||typeof v.enabled!=="boolean"||!["identityRevision","consentRevision","epoch"].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0))return HOLD();
    out.set("content-type","application/json");return new Response(JSON.stringify({status:v.status,account:v.account,lifecycle:v.lifecycle,enabled:v.enabled,identityRevision:v.identityRevision,consentRevision:v.consentRevision,epoch:v.epoch,releaseAdmission:false}),{status:200,headers:out});
   }
   // In particular, never construct a Response with a body for status 204.
   if(r.body)void r.body.cancel().catch(()=>{});
   return new Response(null,{status:r.status,headers:out});
  }catch{return HOLD();}
 }};
}
export default createOwnerPilotProxy();
