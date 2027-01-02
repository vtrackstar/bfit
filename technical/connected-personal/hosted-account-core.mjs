// Shared host composition, used by the real Auth regression and intended
// for a restricted hosted deployment. No embedded credentials or fixture
// flags. The host must provide actual isolated lanes, keys and admission.
import {createConnectedHostedState} from "./connected-hosted-state.mjs";
import {createConnectedSessionLifecycle} from "./session-lifecycle.mjs";
import {createControlLaneIdentityInspection} from "./control-lane-identity.mjs";
import {createProviderCurrentUser} from "./provider-current-user.mjs";
import {createVaultIdentityInspection} from "./vault-identity-inspection.mjs";
import {createBrowserBoundIdentityInspection} from "./browser-bound-identity.mjs";
import {createBrowserBoundRenewal} from "./browser-bound-renewal.mjs";
import {createConnectedAuthRoutes} from "./connected-auth-routes.mjs";
import {createConnectedRequestSession} from "./connected-request-session.mjs";
import {createHostedProviderEmail} from "./hosted-provider-email.mjs";
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const reply=(status,value={status:"review-required"})=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","x-content-type-options":"nosniff","vary":"Cookie"}});
// Accept only one well-formed value per recognized host cookie; ambiguous credentials cannot select a session.
function renewalCookies(req){
 const raw=req.headers.get("cookie")??"";if(raw.length>8192)return null;
 const v={browserToken:null,sessionToken:null};
 for(const part of raw.split(";")){
  const x=part.trim(),name=x.split("=")[0],key=name==="__Host-bfit-browser"?"browserToken":name==="__Host-bfit-customer"?"sessionToken":null;
  if(!key)continue;const token=x.slice(name.length+1);if(v[key]!==null||!hex(token))return null;v[key]=token;
 }
 return v;
}
export function createConnectedRenewalRoute({enabled=false,origin,renew,allowRenew}={}){
 // The renewal endpoint remains unavailable unless the host explicitly enables it.
 if(enabled!==true)return async()=>reply(503);
 if(typeof renew!=="function"||typeof allowRenew!=="function"||new URL(origin).origin!==origin)throw Error("renewal configuration");
 return async req=>{
  try{
   const url=new URL(req.url);
   // Require the exact same-origin, bodyless browser renewal request rather than accepting a bearer credential or arbitrary route.
   if(url.origin!==origin||url.pathname!=="/bfit/api/customer-auth/renew"||url.search||req.method!=="POST"||req.headers.get("origin")!==origin||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.has("authorization")||req.body!==null)return reply(403);
   const c=renewalCookies(req);if(!c?.browserToken||!c.sessionToken)return reply(401);
   // Apply the supplied host rate/admission check before asking the lifecycle to renew.
   if(await allowRenew(c)!==true)return reply(429);
   const v=await renew({...c,foreground:true,online:true});
   // Renewal changes session lifecycle only; success must not confer upload or release permission.
   if(!["renewed","renewal-not-needed"].includes(v?.status)||v.uploadAuthorized!==false||v.releaseAdmission!==false)return reply(409);
   return reply(200,{status:v.status});
  }catch{return reply(503);}
 };
}
export function createHostedAccountCore({enabled=false,origin,issuer,publishableKey,trialApprovalDigest,admissionMode="restricted-trial",enrollmentEnabled=false,connectLane,key,flowKey,fetcher=fetch,admit,allowStart,allowRenew,beginProvider,revokeProvider}={}){
 if(enabled!==true)return null;
 // Host admission and rate-limit ports are mandatory dependencies; this composition does not substitute permissive defaults.
 if(![admit,allowStart,allowRenew].every(v=>typeof v==="function"))throw Error("explicit host admission and rate limit ports required");
 // Enrollment is separate from restricted-trial admission and requires the public mode.
 if(enrollmentEnabled===true&&admissionMode!=="public")throw Error("enrollment requires public admission");
 const state=createConnectedHostedState({enabled:true,browserFenceEnabled:true,atomicBrowserPublication:true,enrollmentEnabled,origin,key,flowKey,connectLane});
 const {vault,flows,browserFence,confirmations}=state;
 const inspectSession=createControlLaneIdentityInspection({enabled:true,issuer,trialApprovalDigest,admissionMode,connectLane});
 const verifyProvider=createProviderCurrentUser({enabled:true,issuer,publishableKey,fetcher});
 // Only an explicitly enabled enrollment path may ask the control lane to enroll an identity.
 const enrollSession=enrollmentEnabled===true?(binding,claims)=>inspectSession(binding,claims,{enroll:true}):null;
 const lifecycle=createConnectedSessionLifecycle({enabled:true,issuer,publishableKey,vault,flows,inspectSession,admissionMode,enrollSession,fetcher});
 const inspectIdentity=createVaultIdentityInspection({enabled:true,vault,issuer,verifyProvider,inspectSession,admissionMode});
 const inspect=createBrowserBoundIdentityInspection({enabled:true,browserFence,inspectIdentity});
 // Resolve request credentials through the browser fence, vault and provider verification; do not trust a client account identifier.
 const resolveSession=createConnectedRequestSession({enabled:true,inspectBrowser:inspect,browserFence,vault,verifyProvider});
 const renew=createBrowserBoundRenewal({enabled:true,browserFence,lifecycle,admit});
 const renewRoute=createConnectedRenewalRoute({enabled:true,origin,renew,allowRenew});
 const provider=createHostedProviderEmail({issuer,publishableKey,origin,fetcher});
 const authRoute=createConnectedAuthRoutes({enabled:true,enrollmentEnabled,origin,browserFence,vault,flows,confirmations,verifyRetired:vault.verifyRetired,verifyFlowAbsent:flows.verifyAbsent,admit,allowStart,signIn:lifecycle.signIn,beginProvider:beginProvider??provider.begin,revokeProvider:revokeProvider??provider.revoke});
 const auth=req=>new URL(req.url).pathname==="/bfit/api/customer-auth/renew"?renewRoute(req):authRoute(req);
 // Resolve the browser identity afresh for every routed operation. These
 // ports are server-only; no cookie, claims or secret is serialized here.
 return Object.freeze({state,inspectSession,verifyProvider,lifecycle,inspectIdentity,inspect,resolveSession,auth});
}
