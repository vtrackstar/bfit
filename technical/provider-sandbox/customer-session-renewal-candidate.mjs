// Private server-side renewal candidate; no route, deployment, vault or
// database connection. The injected vault MUST implement durable atomic CAS.
// Only trusted local session bindings may enter this module.
import {providerAuth} from "./hosted-history-preflight/provider-auth-http.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const URL=BASE+"/auth/v1/token?grant_type=refresh_token";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX=/^[a-f0-9]{64}$/;
const TOKEN=/^(?:[a-z0-9]{12}|[A-Za-z0-9_-]{13,512})$/;
const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const fields=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const bindingOk=b=>exact(b,fields)&&HEX.test(b.ref??"")&&[b.account,b.subject,b.session].every(x=>typeof x==="string"&&UUID.test(x))&&b.account!==b.subject&&[b.generation,b.issuedAt,b.expiresAt,b.localUntil].every(uint)&&b.generation<Number.MAX_SAFE_INTEGER&&b.expiresAt>b.issuedAt&&b.expiresAt-b.issuedAt<=3600;
const same=(a,b)=>bindingOk(a)&&bindingOk(b)&&fields.every(k=>a[k]===b[k]);
const result=status=>({status,releaseAdmission:false,trainingAuthorized:false});
const hold=()=>result("review-required");
async function read(r){
 if(!(r instanceof Response)||r.status!==200||r.redirected||r.headers.has("set-cookie")||!r.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!r.body)throw Error("response");
 const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let timer,n=0,raw="";
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("deadline")),5000);});
 try{
  for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;n+=p.value.byteLength;if(n>65536)throw Error("bound");raw+=decoder.decode(p.value,{stream:true});}
  return JSON.parse(raw+decoder.decode());
 }finally{clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
}
function claims(token){
 const p=token.split(".")[1];
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(p.replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0))));
}
export function createCustomerRenewal({enabled=false,publishableKey,vault,verifyLive,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>hold();
 if(![vault?.reserve,vault?.commit,vault?.retire,verifyLive,fetcher,clock].every(x=>typeof x==="function")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??""))throw Error("private renewal configuration");
 const verify=providerAuth({publishableKey,fetcher,clock});
 return async (binding,{foreground=false,online=false}={})=>{
  if(foreground!==true||online!==true)return result("local-only");
  let reserved=false,committed=false,b=null;
  try{
   if(!bindingOk(binding))return hold();
   b=Object.freeze(structuredClone(binding));
   const start=clock();if(!uint(start)||start<b.issuedAt||start>=b.localUntil)return hold();
   if(start-b.issuedAt<240&&b.expiresAt-start>60)return result("renewal-not-needed");
   // reserve returns exact current binding and decrypted refresh token once;
   // competing workers or a pending/crashed reservation MUST return null.
   const entry=await vault.reserve(b);
   if(entry===null)return hold();
   reserved=true;
   if(!exact(entry,["binding","refreshToken"])||!same(entry.binding,b)||typeof entry.refreshToken!=="string"||!TOKEN.test(entry.refreshToken))return hold();
   const pre=clock();if(!uint(pre)||pre<start||pre>=b.localUntil)return hold();
   const r=await fetcher(URL,{method:"POST",headers:{apikey:publishableKey,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({refresh_token:entry.refreshToken}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
   const v=await read(r);
   if(!v||typeof v!=="object"||typeof v.access_token!=="string"||v.access_token.length>8192||!JWT.test(v.access_token)||typeof v.refresh_token!=="string"||!TOKEN.test(v.refresh_token)||v.refresh_token===entry.refreshToken||v.token_type?.toLowerCase()!=="bearer"||v.user?.id!==b.subject||v.user?.email==="bfit-qa-test@example.com")return hold();
   const authorization="Bearer "+v.access_token;
   const proof=await verify(new Request(BASE+"/functions/v1/bfit-auth-qualification",{method:"POST",headers:{authorization}}));
   if(proof.status!==200)return hold();
   const p=claims(v.access_token),t=clock();
   if(!uint(t)||t<pre||t>=b.localUntil||p.sub!==b.subject||p.session_id!==b.session||!uint(p.iat)||!uint(p.exp)||p.iat<=b.issuedAt||p.iat>t||t-p.iat>60||p.exp<=t||p.exp-p.iat>3600)return hold();
   const projection=Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,p[k]])));
   if(await verifyLive(b,projection)!==true)return hold();
   const after=clock();if(!uint(after)||after<t||after>=Math.min(b.localUntil,p.exp)||after-p.iat>60)return hold();
   const next=Object.freeze({...b,generation:b.generation+1,issuedAt:p.iat,expiresAt:p.exp});
   // Durable CAS must reject revoked, expired, changed or non-reserved state.
   // No old credential can be restored. Never return the credential pair.
   committed=await vault.commit(b,{binding:next,authorization,refreshToken:v.refresh_token})===true;
   return committed?result("renewed"):hold();
  }catch{return hold();}
  finally{
   // Exact reserved generation only. An ambiguous commit must not retire
   // a newer generation. A failed retire leaves reservation held, not usable.
   if(reserved&&!committed)try{await vault.retire(b);}catch{}
  }
 };
}
