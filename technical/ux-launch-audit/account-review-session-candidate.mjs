// Server-side account review session boundary. No network, public route,
// credential acquisition or production enrollment. A real provider adapter
// and durable atomic session repository must be independently qualified.
// Browser receives an opaque HttpOnly cookie, never a provider credential.
const COOKIE="__Host-bfit-review";
const hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const digest=async token=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
const flags="; Path=/; Secure; HttpOnly; SameSite=Strict";
const clear=COOKIE+"=; Max-Age=0"+flags;
const json=(status,body,cookie)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","vary":"Cookie","x-content-type-options":"nosniff","referrer-policy":"no-referrer",...(cookie?{"set-cookie":cookie}:{})}});
const hold=()=>({status:"review-required",releaseAdmission:false});
function hasReviewCookie(req){
 const raw=req.headers.get("cookie")||"";
 return raw.length>8192||raw.split(";").some(x=>x.trim().split("=")[0].trim()===COOKIE);
}
function tokenOf(req){
 const raw=req.headers.get("cookie")||"";
 if(raw.length>8192)return null;
 const values=raw.split(";").map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+"="));
 if(values.length!==1)return null;
 const token=values[0].slice(COOKIE.length+1);
 return hex(token)?token:null;
}
function bindingOk(b){
 return exact(b,["providerRef","account","subject","session","expiresAtMs"])&&hex(b.providerRef)&&uuid(b.account)&&uuid(b.subject)&&uuid(b.session)&&b.account!==b.subject&&ms(b.expiresAtMs);
}
const identity=(a,b)=>a.account===b.account&&a.subject===b.subject&&a.session===b.session;
const equal=(a,b)=>bindingOk(a)&&bindingOk(b)&&identity(a,b)&&a.providerRef===b.providerRef&&a.expiresAtMs===b.expiresAtMs;
function contextOk(c,b,now){
 return exact(c,["account","subject","session","head","validUntilMs","checkedAtMs","releaseAdmission"])&&identity(c,b)&&c.releaseAdmission===false&&ms(now)&&ms(c.checkedAtMs)&&ms(c.validUntilMs)&&c.checkedAtMs<=now&&now<c.validUntilMs&&c.validUntilMs<=b.expiresAtMs&&now-c.checkedAtMs<=300000&&c.validUntilMs-c.checkedAtMs<=300000;
}
export function createAccountReviewSession({store,provider,flow,clock=Date.now}={}){
 // Store contract: create is insert-only; get is a fresh read; consume is
 // atomic delete/tombstone returning the prior binding at most once.
 // These methods MUST be server-only, not public RPCs or browser storage.
 if(![store?.create,store?.get,store?.consume,provider?.resolveContext,provider?.loadVerifiedExport,provider?.revoke,flow?.start,flow?.signIn,clock].every(f=>typeof f==="function"))throw Error("review session configuration required");
 async function current(req){
  const token=tokenOf(req);if(!token)return null;
  const key=await digest(token),binding=structuredClone(await store.get(key)),now=clock();
  if(!bindingOk(binding)||!ms(now)||now>=binding.expiresAtMs)return null;
  const context=structuredClone(await provider.resolveContext(binding));
  if(!contextOk(context,binding,clock())||!equal(binding,await store.get(key)))return null;
  return {key,binding,context};
 }
 // Trusted server callback only, after a provider flow has been independently
 // completed. This cannot accept browser request data as a verified binding.
 // No new cookie if an existing one is present: caller must complete sign-out
 // first. Limit duration to the verified upstream session and five minutes.
 async function issue(req,binding){
  try{
   if(hasReviewCookie(req)||!bindingOk(binding))return null;
   const now=clock();
   if(!ms(now)||binding.expiresAtMs<=now||binding.expiresAtMs-now>300000)return null;
   binding=structuredClone(binding);
   if(!contextOk(await provider.resolveContext(binding),binding,clock()))return null;
   const token=random(),key=await digest(token);
   if(await store.create(key,binding)!==true)return null;
   // If storage admission outlasted the lease, discard this handle instead
   // of emitting an expired cookie. No provider logout is inferred.
   const after=clock(),remaining=Math.floor((binding.expiresAtMs-after)/1000);
   if(!ms(after)||after<now||remaining<1){await store.consume(key);return null;}
   // Cookie contains only random handle; database stores its digest.
   return COOKIE+"="+token+"; Max-Age="+remaining+flags;
  }catch{return null;}
 }
 const session=Object.freeze({
  async start(req){return flow.start(req);},
  async signIn(req){return flow.signIn(req);},
  async resolveContext(req){
   try{return (await current(req))?.context??null;}catch{return null;}
  },
  async loadVerifiedExport(req,expected){
   const before=await current(req);
   if(!before||!identity(before.context,expected)||JSON.stringify(before.context.head)!==JSON.stringify(expected.head)||before.context.head===null)throw Error("review unavailable");
   const packet=await provider.loadVerifiedExport(before.binding,before.context);
   const after=await current(req);
   if(!after||!equal(before.binding,after.binding)||!identity(before.context,after.context)||JSON.stringify(before.context.head)!==JSON.stringify(after.context.head))throw Error("review unavailable");
   return packet;
  },
  async signOut(req){
   const token=tokenOf(req);
   if(!token)return json(409,hold(),clear);
   try{
    // Immediately remove local review authority, even when external logout
    // fails. Never retry an uncertain revoke or claim provider success.
    const key=await digest(token),binding=await store.consume(key);
    if(!bindingOk(binding))return json(409,hold(),clear);
    const revoked=await provider.revoke(binding);
    if(revoked!==true||await store.get(key)!==null)return json(409,hold(),clear);
    return json(200,{status:"signed-out",releaseAdmission:false},clear);
   }catch{return json(409,hold(),clear);}
  }
 });
 return Object.freeze({session,issue,releaseAdmission:false,trainingAuthorized:false});
}
