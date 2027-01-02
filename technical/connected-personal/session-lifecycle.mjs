// Isolated established sign-in and foreground renewal using the existing
// opaque-cookie, PKCE and generation-CAS vault contracts. NOT a mounted route.
// No first enrollment, recovery, sync, browser tokens or hosted state creation.
import {strictAuthJson} from "./strict-auth-json.mjs";
import {createProviderCurrentUser} from "./provider-current-user.mjs";
import {inspectConnectedIdentity} from "./identity-inspection.mjs";
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const refresh=v=>typeof v==="string"&&/^(?:[a-z0-9]{12}|[A-Za-z0-9_-]{13,512})$/.test(v);
const jwt=v=>typeof v==="string"&&v.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
const fields=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
// The vault binding separates application account, provider subject and provider session; times here are Unix seconds.
const bound=b=>exact(b,fields)&&hex(b.ref)&&[b.account,b.subject,b.session].every(uid)&&b.account!==b.subject&&
 [b.generation,b.issuedAt,b.expiresAt,b.localUntil].every(uint)&&b.generation<Number.MAX_SAFE_INTEGER&&b.expiresAt>b.issuedAt&&b.expiresAt-b.issuedAt<=3600&&b.localUntil>b.issuedAt;
const same=(a,b)=>bound(a)&&bound(b)&&fields.every(k=>a[k]===b[k]);
const hold=()=>({status:"review-required",uploadAuthorized:false,releaseAdmission:false});
const state=status=>({status,uploadAuthorized:false,releaseAdmission:false});
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
export function createConnectedSessionLifecycle({enabled=false,issuer,publishableKey,flows,vault,inspectSession,admissionMode="restricted-trial",enrollSession=null,fetcher=fetch,clock=Date.now,timeoutMs=5000}={}){
 if(enabled!==true)return Object.freeze({signIn:async()=>hold(),renew:async()=>hold()});
 if(![flows?.consume,vault?.create,vault?.get,vault?.revoke,vault?.reserve,vault?.commit,vault?.retire,inspectSession,fetcher,clock].every(v=>typeof v==="function"))throw Error("private lifecycle configuration");
 if(enrollSession!==null&&(admissionMode!=="public"||typeof enrollSession!=="function"))throw Error("explicit enrollment configuration");
 // Public and restricted-trial admission are distinct states, not interchangeable sign-in outcomes.
 const admitted=s=>admissionMode==="public"?s?.publicAdmission===true&&s?.restrictedTrial===false:s?.restrictedTrial===true;
 const verify=createProviderCurrentUser({enabled:true,issuer,publishableKey,fetcher,timeoutMs});
 // The injected clock reports milliseconds; provider claim and vault lifetimes use whole seconds.
 const seconds=()=>Math.floor(clock()/1000);
 async function exchange(grant,body){
  let timer,reader,controller;
  try{
   controller=new AbortController();
   // One timeout covers the token exchange and its streamed response body.
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error("timeout"));},timeoutMs)});
   const r=await Promise.race([fetcher(issuer+"/token?grant_type="+grant,{method:"POST",headers:{apikey:publishableKey,"content-type":"application/json",accept:"application/json"},body:JSON.stringify(body),redirect:"error",cache:"no-store",signal:controller.signal}),deadline]);
   if(!r||r.status!==200||r.redirected||r.headers.has("set-cookie")||r.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!r.body)return null;
   reader=r.body.getReader();const chunks=[];let n=0;
   for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;if(!(p.value instanceof Uint8Array))return null;n+=p.value.length;if(n>65536)return null;chunks.push(p.value);}
   const bytes=new Uint8Array(n);let i=0;for(const p of chunks){bytes.set(p,i);i+=p.length;}
   const v=strictAuthJson(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   return jwt(v?.access_token)&&refresh(v.refresh_token)&&v.token_type?.toLowerCase()==="bearer"&&uid(v.user?.id)?v:null;
  }catch{return null;}finally{clearTimeout(timer);controller?.abort();if(reader){void reader.cancel().catch(()=>{});try{reader.releaseLock();}catch{}}}
 }
 // Same provider verifier and account/session gate as the read-only inspection.
 // Capture the provider-verified claims from this invocation only; no shared proof cache.
 async function inspectPair(v,expectedBinding,enroll=false){
  if(!v)return null;let proof;
  const status=await inspectConnectedIdentity(v.access_token,{isolatedEnabled:true,issuer,admissionMode,inspectSession:enroll?enrollSession:inspectSession,expectedBinding,now:seconds,
   verifyProvider:async token=>{proof=await verify(token);return proof;}});
  const c=proof?.claims,t=seconds();
  if(status.status!=="identity-inspected"||v.user.id!==c?.sub||!uint(t)||t<c.iat||t-c.iat>60||t>=c.exp)return null;
  return {status,c};
 }
 return Object.freeze({
  async signIn(input,publicationContext=null){
   let ref=null,attempted=false,success=false;
   try{
    if(!exact(input,["code","flowRef","browserProof"])||!uid(input.code)||!hex(input.flowRef)||!hex(input.browserProof))return hold();
    if(publicationContext!==null&&(!exact(publicationContext,["browserToken","flowToken","epoch"])||!hex(publicationContext.browserToken)||publicationContext.flowToken!==input.browserProof||!uint(publicationContext.epoch)))return hold();
    const context=publicationContext===null?null:Object.freeze(structuredClone(publicationContext));
    // Consume the browser-bound PKCE flow before exchanging the code; a used or expired flow cannot be retried.
    const flow=await flows.consume(input.flowRef,input.browserProof),start=clock();
    if(!exact(flow,["kind","verifier","expiresAtMs"])||!(flow.kind==="established-sign-in"||(flow.kind==="first-enrollment"&&enrollSession!==null))||typeof flow.verifier!=="string"||
       !/^[A-Za-z0-9._~-]{43,128}$/.test(flow.verifier)||!uint(start)||!uint(flow.expiresAtMs)||start>=flow.expiresAtMs||flow.expiresAtMs-start>300000)return hold();
    // Provider exchange alone is insufficient; inspect the resulting identity and session under the selected admission mode.
    const pair=await exchange("pkce",{auth_code:input.code,code_verifier:flow.verifier});
    const inspected=await inspectPair(pair,undefined,flow.kind==="first-enrollment");
    if(!inspected||clock()<start||clock()>=flow.expiresAtMs)return hold();
    const {status,c}=inspected,token=random();ref=await hash(token);
    // Generate a new opaque local cookie reference and retain provider credentials only in the vault.
    const binding=Object.freeze({ref,account:status.accountId,subject:c.sub,session:c.session_id,generation:0,issuedAt:c.iat,expiresAt:c.exp,localUntil:seconds()+3600});
    const authorization="Bearer "+pair.access_token;
    // A false/throwing create can be ambiguous; retire the exact generated ref.
    attempted=true;
    if(await vault.create({binding,authorization,refreshToken:pair.refresh_token},context)!==true)return hold();
    // Recheck identity and exact stored binding before publishing the browser cookie.
    const again=await inspectSession({subject:c.sub,sessionId:c.session_id},Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,c[k]])))),saved=await vault.get(ref),t=seconds(),end=clock();
    if(again?.subject!==c.sub||again.sessionId!==c.session_id||again.active!==true||!admitted(again)||
       again.accountId!==binding.account||again.identityRevision!==status.identityRevision||again.lifecycle!==status.lifecycle||
       !same(saved?.binding,binding)||saved.authorization!==authorization||!uint(t)||!uint(end)||end<start||end>=flow.expiresAtMs||t<c.iat||t>=c.exp||t-c.iat>60)return hold();
    success=true;
    return {...state("established-sign-in"),cookie:"__Host-bfit-customer="+token+"; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax"};
   }catch{return hold();}finally{if(attempted&&!success)try{await vault.revoke(ref);}catch{}}
  },
  async renew(binding,{foreground=false,online=false,browserContext=null}={}){
   // Offline or background activity remains local; it must not silently rotate provider credentials.
   if(foreground!==true||online!==true)return state("local-only");
   let reserved=false,committed=false,b,next=null,context=null;
   try{
    if(!bound(binding))return hold();b=Object.freeze(structuredClone(binding));
    if(browserContext!==null){if(!exact(browserContext,["browserToken","epoch"])||!hex(browserContext.browserToken)||!uint(browserContext.epoch)||typeof vault.verifyRenewal!=="function"||typeof vault.retireFailedRenewal!=="function")return hold();context=Object.freeze(structuredClone(browserContext));}
    const start=seconds();if(!uint(start)||start<b.issuedAt||start>=b.localUntil)return hold();
    // Avoid unnecessary renewal while the existing credential is sufficiently fresh.
    if(start-b.issuedAt<240&&b.expiresAt-start>60)return state("renewal-not-needed");
    // Reserve the exact existing credential generation before requesting a provider rotation.
    const entry=await vault.reserve(b,context);
    if(entry===null)return hold();reserved=true;
    if(!exact(entry,["binding","refreshToken"])||!same(entry.binding,b)||!refresh(entry.refreshToken))return hold();
    const pre=seconds();if(!uint(pre)||pre<start||pre>=b.localUntil)return hold();
    const pair=await exchange("refresh_token",{refresh_token:entry.refreshToken});
    // Require an actually rotated refresh token; ambiguous or unchanged rotation is held.
    if(!pair||pair.refresh_token===entry.refreshToken)return hold();
    // New claims must match the reserved subject/account/session. Times are checked separately
    // before commit; the new token's issuance must strictly advance.
    const inspected=await inspectPair(pair);
    if(!inspected)return hold();
    const {status,c}=inspected,t=seconds();
    if(status.accountId!==b.account||c.sub!==b.subject||c.session_id!==b.session||c.iat<=b.issuedAt||
       !uint(t)||t<pre||t>=Math.min(b.localUntil,c.exp)||t-c.iat>60)return hold();
    // Advance exactly one generation and preserve the original account, session and local lifetime.
    next=Object.freeze({...b,generation:b.generation+1,issuedAt:c.iat,expiresAt:c.exp});
    const authorization="Bearer "+pair.access_token;
    // Commit against the reserved prior binding rather than accepting a concurrent overwrite.
    const saved=await vault.commit(b,{binding:next,authorization,refreshToken:pair.refresh_token},context)===true;
    if(!saved)return hold();
    // Browser-bound renewal must recheck the provider admission and exact published vault state before reporting success.
    if(context){
     const again=await inspectSession({subject:c.sub,sessionId:c.session_id},Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,c[k]]))));
     if(again?.subject!==c.sub||again.sessionId!==c.session_id||again.active!==true||!admitted(again)||again.accountId!==b.account||again.identityRevision!==status.identityRevision||again.lifecycle!==status.lifecycle||!await vault.verifyRenewal(next,context,authorization))return hold();
    }
    committed=true;return state("renewed");
   }catch{return hold();}finally{
    // Never retry an ambiguous provider rotation. Retire only the pending generation.
    if(reserved&&!committed)try{if(context&&next)await vault.retireFailedRenewal(b,next,context);else await vault.retire(b);}catch{}
   }
  }
 });
}
