// Assembled private QA review service. All components use the same
// server-owned storage, scope and clock. No public login, customer enrollment,
// write authority, refresh credential, deployment config or automatic I/O.
// Requires separate qualification of actual hosting, key custody and auth flow.
import {createSqliteAccountReviewStore} from "./account-review-sqlite-store.mjs";
import {createQaCredentialVault} from "./account-review-qa-vault.mjs";
import {createQaReviewProvider} from "./account-review-qa-provider.mjs";
import {createAccountReviewSession} from "./account-review-session-candidate.mjs";
import {createAccountServiceHttp} from "./account-service-http-candidate.mjs";
import {createHostedSessionContext} from "../provider-sandbox/hosted-session-context-candidate.mjs";
const hold=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:409,headers:{"content-type":"application/json","cache-control":"no-store"}});
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
export function assembleQaReviewService({storage,key,origin,qaAccount,qaSubject,publishableKey,fetcher=fetch,clock=Date.now}={}){
 if(new URL(origin).protocol!=="https:")throw Error("secure QA origin required");
 const store=createSqliteAccountReviewStore({storage,clock,capacity:1});
 const vault=createQaCredentialVault({storage,key,qaAccount,qaSubject,clock,capacity:1});
 const provider=createQaReviewProvider({publishableKey,qaAccount,qaSubject,vault,fetcher,clock});
 const verify=createHostedSessionContext({publishableKey,fetcher,clock:()=>Math.floor(clock()/1000)});
 // Sign-in is deliberately unavailable: no callback or credential form exists.
 const boundary=createAccountReviewSession({store,provider,flow:{start:hold,signIn:hold},clock});
 const handle=createAccountServiceHttp({origin,session:boundary.session,clock});
 async function admitVerifiedQaSession(req,input,{attended=false}={}){
  // This is a trusted server-side integration call, NOT an HTTP endpoint.
  // Caller owns attended authorization and credential acquisition. It is
  // intentionally not routed from handle() or a browser-supplied payload.
  if(attended!==true||!exact(input,["authorization"])||typeof input.authorization!=="string")return null;
  let ref=null,binding=null,stored=false;
  try{
   if(new URL(req.url).origin!==origin||req.headers.has("authorization")||req.headers.has("cookie"))return null;
   const first=await verify(input.authorization),t=clock();
   if(!first||first.context.subject!==qaSubject||!Number.isSafeInteger(t))return null;
   const expiresAtMs=Math.min(t+120000,first.context.expiresAt*1000,(first.context.issuedAt+300)*1000);
   if(expiresAtMs-t<10000)return null;
   ref=random();
   binding={providerRef:ref,account:qaAccount,subject:qaSubject,session:first.context.session,expiresAtMs};
   stored=await vault.create(ref,{authorization:input.authorization,account:qaAccount,subject:qaSubject,session:binding.session,expiresAtMs});
   if(!stored)return null;
   const cookie=await boundary.issue(req,binding);
   if(cookie===null){await vault.consume(ref);return null;}
   return cookie;
  }catch{
   // Remove only this attempt's private access material. No provider logout
   // on ambiguous admission, no retry, no claim of remote session retirement.
   if(stored&&ref)try{await vault.consume(ref);}catch{}
   return null;
  }
 }
 return Object.freeze({handle,admitVerifiedQaSession,releaseAdmission:false,trainingAuthorized:false});
}
