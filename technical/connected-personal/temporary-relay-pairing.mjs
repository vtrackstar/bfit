// Review-only helper for the owner-dispatched protected relay rehearsal.
// Never include in the permanent Edge package. No new database privileges,
// records, keys, or public account admission. The caller restores the original
// exact Edge source immediately after the protected run.
const sandbox="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-connected-personal";
const origin="https://bfit-host-rehearsal.trainwithbfit.workers.dev";
// The Edge gateway may present the internal function root rather than the
// external URL. This handler is installed only in this named function. Never
// trust forwarded authority; the exact root and cryptographic proof are required.
function validPath(value){try{const u=new URL(value);return !u.search&&!u.hash&&!u.username&&!u.password&&(u.protocol==="https:"||u.protocol==="http:")&&(u.pathname==="/bfit-connected-personal"||u.pathname==="/functions/v1/bfit-connected-personal");}catch{return false;}}
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const equal=(a,b)=>{if(!hex(a)||!hex(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
const headers={"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"};
const deny=()=>new Response(null,{status:403,headers});
export function createTemporaryRelayPairing({fingerprint,expires,receiver,readSecret,clock=Date.now}){
 if(!hex(fingerprint)||!Number.isSafeInteger(expires)||expires<=clock()||expires-clock()>600000||typeof receiver!=="function"||typeof readSecret!=="function")throw Error("temporary pairing configuration held");
 let used=false;
 return async req=>{
  const pair=req.headers.has("x-bfit-pair"),check=req.headers.has("x-bfit-sandbox-check");
  if(!pair&&!check)return null; // permanent shared-secret receiver remains authoritative
  try{
   if(clock()>=expires||used||!validPath(req.url)||req.body!==null||req.headers.has("cookie")||req.headers.has("x-bfit-proxy-secret")||req.headers.has("x-bfit-request-path")||req.headers.has("x-bfit-request-origin")||pair===check)return deny();
   if(pair){
    if(req.method!=="GET"||req.headers.has("authorization")||!equal(req.headers.get("x-bfit-pair"),fingerprint))return deny();
    return new Response(null,{status:204,headers:{...headers,"x-bfit-pair":fingerprint}});
   }
   const auth=req.headers.get("authorization")??"";
   if(req.method!=="POST"||req.headers.get("x-bfit-sandbox-check")!=="1"||!/^Bearer [a-f0-9]{64}$/.test(auth))return deny();
   const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(auth.slice(7))));
   const digest=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
   if(clock()>=expires||used||!equal(digest,fingerprint))return deny();
   used=true;
   const secret=readSecret();if(!hex(secret))return deny();
   const get=path=>receiver(new Request(sandbox,{headers:{"x-bfit-proxy-secret":secret,"x-bfit-request-origin":origin,"x-bfit-request-path":path}}));
   const ready=await get("/bfit/internal/connected-readiness");
   const expected={status:"hosted-connections-verified",protocol:2,lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false};
   if(ready.status!==200||ready.headers.has("set-cookie")||ready.headers.has("location")||!ready.headers.get("cache-control")?.includes("no-store")||await ready.text()!==JSON.stringify(expected))return deny();
   const guest=await get("/bfit/api/connected-account");
   if(clock()>=expires||guest.status!==200||guest.headers.has("set-cookie")||guest.headers.has("location")||!guest.headers.get("cache-control")?.includes("no-store")||await guest.text()!==JSON.stringify({status:"guest"}))return deny();
   return new Response(JSON.stringify({status:"closed-gate-connections-verified",lanes:5,publicAdmission:false,billingMounted:false,syncMounted:false,releaseAdmission:false,guestOnly:true}),{headers:{...headers,"content-type":"application/json"}});
  }catch{return deny();}
 };
}
