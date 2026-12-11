// Private PKCE sign-in bootstrap; first enrollment is explicit and separately enabled.
// The trusted host must consume one-use browser-bound PKCE state first.
// accountForSubject must be a separately qualified read-only own-account
// lookup, never an account ID supplied by the browser. No public route.
import {providerAuth} from "./hosted-history-preflight/provider-auth-http.mjs";
import {strict,sha} from "./customer-edge-native-replay.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co",F=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
const uid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
async function read(response){
 if(response.status!==200||response.redirected||response.headers.has("set-cookie")||!response.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!response.body)return null;
 const reader=response.body.getReader(),parts=[];let size=0,timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("deadline")),5000);});
 try{
  for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;size+=p.value.byteLength;if(size>65536)return null;parts.push(p.value);}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
  return strict(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }finally{clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createEstablishedSignIn({enabled=false,publishableKey,vault,accountForSubject,verifyLive,consumeFlow,allowFirstEnrollment=false,enrollFirst,fetcher=fetch,clock=()=>Date.now()}={}){
 if(enabled!==true)return async()=>null;
 if(!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||![vault?.create,vault?.revoke,accountForSubject,verifyLive,consumeFlow,fetcher,clock].every(x=>typeof x==="function"))throw Error("private bootstrap configuration");
 if(allowFirstEnrollment===true&&typeof enrollFirst!=="function")throw Error("private enrollment configuration");
 const authenticate=providerAuth({publishableKey,fetcher,clock:()=>Math.floor(clock()/1000)});
 return async input=>{
  let ref=null,created=false,success=false;
  try{
   if(!exact(input,["code","flowRef","browserProof"])||!uid(input.code)||![input.flowRef,input.browserProof].every(v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v)))return null;
   // Consuming state atomically is a host responsibility. No retries after
   // either consumption or exchange; browser never receives provider tokens.
   const flow=await consumeFlow(input.flowRef,input.browserProof),start=clock();
   if(!exact(flow,["verifier","expiresAtMs","kind"])||!(flow.kind==="established-sign-in"||allowFirstEnrollment===true&&flow.kind==="first-enrollment")||typeof flow.verifier!=="string"||!/^[A-Za-z0-9._~-]{43,128}$/.test(flow.verifier)||!Number.isSafeInteger(start)||!Number.isSafeInteger(flow.expiresAtMs)||start>=flow.expiresAtMs||flow.expiresAtMs-start>300000)return null;
   const response=await fetcher(BASE+"/auth/v1/token?grant_type=pkce",{method:"POST",headers:{apikey:publishableKey,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({auth_code:input.code,code_verifier:flow.verifier}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
   const v=await read(response);
   if(!v||typeof v.access_token!=="string"||v.access_token.length>8192||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(v.access_token)||typeof v.refresh_token!=="string"||!/^(?:[a-z0-9]{12}|[A-Za-z0-9_-]{13,512})$/.test(v.refresh_token)||v.token_type?.toLowerCase()!=="bearer"||clock()>=flow.expiresAtMs)return null;
   const authorization="Bearer "+v.access_token;
   const proof=await authenticate(new Request(BASE+"/functions/v1/bfit-auth-qualification",{method:"POST",headers:{authorization}}));
   if(proof.status!==200)return null;
   const payload=strict(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(v.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))));
   if(v.user?.id!==payload.sub)return null;
   const claims=Object.freeze(Object.fromEntries(F.map(k=>[k,payload[k]])));
   // A consumed first-enrollment flow is a distinct explicit user choice.
   // No account ID, claims or enrollment authority from browser input.
   let account=await accountForSubject(claims);
   if(account===null&&flow.kind==="first-enrollment"&&allowFirstEnrollment===true){
    if(clock()>=flow.expiresAtMs)return null;
    const enrolled=await enrollFirst(claims);
    if(!uid(enrolled)||await accountForSubject(claims)!==enrolled)return null;
    account=enrolled;
   }
   if(!uid(account)||account===claims.sub||clock()>=flow.expiresAtMs)return null;
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));ref=await sha(token);
   const binding=Object.freeze({ref,account,subject:claims.sub,session:claims.session_id,generation:0,issuedAt:claims.iat,expiresAt:claims.exp,localUntil:Math.floor(clock()/1000)+3600});
   if(await verifyLive(binding,claims)!==true)return null;
   created=await vault.create({binding,authorization,refreshToken:v.refresh_token})===true;
   if(!created||clock()>=flow.expiresAtMs||await verifyLive(binding,claims)!==true||clock()>=flow.expiresAtMs)return null;
   success=true;
   return Object.freeze({cookie:"__Host-bfit-customer="+token+"; Max-Age=3600; Path=/; Secure; HttpOnly; SameSite=Lax",releaseAdmission:false});
  }catch{return null;}finally{if(created&&!success)try{await vault.revoke(ref);}catch{}}
 };
}
