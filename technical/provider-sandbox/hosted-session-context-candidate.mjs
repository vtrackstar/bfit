// Server-only QA session context. No client route, signing, account selection
// or mutation authority. Credentials are never returned or logged.
import {providerAuth} from "./hosted-history-preflight/provider-auth-http.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXACT=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const AUTH=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
async function bounded(response,limit=4096){
 if(!response.ok||!response.headers.get("content-type")?.includes("application/json"))throw Error("response");
 const reader=response.body?.getReader();if(!reader)throw Error("body");
 const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error("bound");}chunks.push(value);}}finally{reader.releaseLock();}
 const raw=new Uint8Array(size);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
}
function claimsOf(auth){
 const p=auth.slice(7).split(".")[1];
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(p.replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0))));
}
export function createHostedSessionContext({publishableKey,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 const authenticate=providerAuth({publishableKey,fetcher,clock});
 // All dependencies are server-owned. Never pass client data as options.
 return async authorization=>{
  if(typeof authorization!=="string"||authorization.length>8200||!AUTH.test(authorization))return null;
  async function check(){
   try{
    const auth=await authenticate(new Request(BASE+"/functions/v1/bfit-auth-qualification",{method:"POST",headers:{authorization}}));
    if(auth.status!==200)return null;
    const proof=await bounded(auth);
    if(!EXACT(proof,["authenticationVerified","sessionRevocationVerified","releaseAdmission","trainingWrites"])||proof.authenticationVerified!==true||proof.sessionRevocationVerified!==false||proof.releaseAdmission!==false||proof.trainingWrites!==false)return null;
    // Only inspect claims after the provider validates this exact bearer.
    const p=claimsOf(authorization),before=clock();
    if(!UUID.test(p.sub??"")||!UUID.test(p.session_id??"")||!Number.isSafeInteger(before)||!Number.isSafeInteger(p.iat)||!Number.isSafeInteger(p.exp)||before<p.iat||before-p.iat>300||before>=p.exp)return null;
    const r=await fetcher(BASE+"/rest/v1/rpc/bfit_qa_session_active",{method:"POST",headers:{apikey:publishableKey,authorization,"content-type":"application/json",accept:"application/json"},body:"{}",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(await bounded(r,32)!==true)return null;
    const after=clock();
    if(!Number.isSafeInteger(after)||after<before||after-p.iat>300||after>=p.exp)return null;
    return Object.freeze({subject:p.sub,session:p.session_id,issuer:p.iss,issuedAt:p.iat,expiresAt:p.exp,checkedAt:after,qaSessionVerified:true,releaseAdmission:false});
   }catch{return null;}
  }
  const first=await check();if(first===null)return null;
  // Closure rechecks the SAME bearer, not a caller-supplied identity or proof.
  // No session context is durable or equivalent to a locked writer fence.
  return Object.freeze({context:first,async recheck(){
   const next=await check();
   return next&&next.subject===first.subject&&next.session===first.session&&next.issuer===first.issuer&&next.issuedAt===first.issuedAt&&next.expiresAt===first.expiresAt&&next.checkedAt>=first.checkedAt?next:null;
  }});
 };
}
