// Server-only PKCE code exchange for the existing disposable QA scope.
// Provider Auth API (NOT the third-party OAuth server /oauth/token):
// https://github.com/supabase/auth/blob/master/openapi.yaml
// https://supabase.com/docs/guides/auth/sessions/pkce-flow
// No email sending, signup, recovery, refresh, public route or deployment.
// A trusted callback must consume its browser-bound state before calling.
// Never return provider credentials to a browser or retry an uncertain exchange.
import {createHostedSessionContext} from "../provider-sandbox/hosted-session-context-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const URL=BASE+"/auth/v1/token?grant_type=pkce";
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const verifierOk=x=>typeof x==="string"&&/^[A-Za-z0-9._~-]{43,128}$/.test(x);
const tokenOk=x=>typeof x==="string"&&x.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
async function read(r){
 if(!(r instanceof Response)||r.status!==200||r.redirected||r.headers.has("set-cookie")||!r.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!r.body)return null;
 const rd=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let size=0,raw="",timer;
 const stop=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("deadline")),5000);});
 try{
  for(;;){const part=await Promise.race([rd.read(),stop]);if(part.done)break;size+=part.value.byteLength;if(size>65536)return null;raw+=decoder.decode(part.value,{stream:true});}
  raw+=decoder.decode();return JSON.parse(raw);
 }finally{clearTimeout(timer);void rd.cancel().catch(()=>{});rd.releaseLock();}
}
export function createQaPkceExchange({publishableKey,qaSubject,fetcher=fetch,clock=Date.now}={}){
 if(!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??"")||!uuid(qaSubject)||typeof fetcher!=="function"||typeof clock!=="function")throw Error("QA exchange configuration");
 const verify=createHostedSessionContext({publishableKey,fetcher,clock:()=>Math.floor(clock()/1000)});
 return async ({code,verifier,kind,expiresAtMs}={})=>{
  try{
   const t=clock();
   if(kind!=="sign-in"||!uuid(code)||!verifierOk(verifier)||!Number.isSafeInteger(t)||!Number.isSafeInteger(expiresAtMs)||t>=expiresAtMs||expiresAtMs-t>300000)return null;
   const r=await fetcher(URL,{method:"POST",headers:{apikey:publishableKey,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({auth_code:code,code_verifier:verifier}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
   const v=await read(r);
   if(!v||typeof v!=="object"||!tokenOk(v.access_token)||v.token_type?.toLowerCase()!=="bearer"||v.user?.id!==qaSubject||clock()>=expiresAtMs)return null;
   // Refresh/provider tokens never enter storage or the returned value.
   const authorization="Bearer "+v.access_token;
   const verified=await verify(authorization);
   if(!verified||verified.context.subject!==qaSubject||clock()>=expiresAtMs)return null;
   const after=await verified.recheck();
   if(!after||after.subject!==qaSubject||clock()>=expiresAtMs)return null;
   return Object.freeze({authorization});
  }catch{return null;}
 };
}
