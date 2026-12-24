// Single connected application HTTP dispatcher. Reuses the established
// provider authentication and browser vault; request bodies never select an
// account or supply an entitlement. Hosted composition supplies the ports.
import {createConnectedAccountRoute} from "./connected-account-route.mjs";
import {createConnectedHistoryRoute} from "./connected-history-route.mjs";
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const hold=(code=503)=>new Response(JSON.stringify({status:"unavailable"}),{status:code,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function cookies(req){
 const raw=req.headers.get("cookie")??"";if(raw.length>8192||req.headers.has("authorization"))return null;
 const tokens={browserToken:null,sessionToken:null};
 for(const part of raw.split(";")){const s=part.trim(),name=s.split("=")[0],key=name==="__Host-bfit-browser"?"browserToken":name==="__Host-bfit-customer"?"sessionToken":null;if(!key)continue;const value=s.slice(name.length+1);if(tokens[key]!==null||!hex(value))return null;tokens[key]=value;}
 return tokens;
}
export function createConnectedRequestSession({enabled=false,inspectBrowser,browserFence,vault,verifyProvider}={}){
 if(enabled!==true)return async()=>null;
 if(![inspectBrowser,browserFence?.snapshot,vault?.get,verifyProvider].every(v=>typeof v==="function"))throw Error("Connected identity ports required");
 return async req=>{
  try{
   const c=cookies(req);if(!c)return null;
   if(!c.sessionToken)return {status:"guest"};
   if(!c.browserToken)return null;
   const i=await inspectBrowser(c);if(i?.status!=="identity-inspected")return null;
   const ref=await hash(c.sessionToken),before=await browserFence.snapshot(c.browserToken,ref),saved=await vault.get(ref);
   if(!before||!saved||!equal(before.binding,saved.binding)||saved.binding.account!==i.accountId)return null;
   const proof=await verifyProvider(saved.authorization.slice(7)),claims=Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,proof?.claims?.[k]]));
   if(claims.sub!==saved.binding.subject||claims.session_id!==saved.binding.session||claims.iat!==saved.binding.issuedAt||claims.exp!==saved.binding.expiresAt)return null;
   const after=await browserFence.snapshot(c.browserToken,ref);
   if(!equal(before,after))return null;
   return {status:"connected-session",identity:i,claims,sessionRef:ref,browserToken:c.browserToken,sessionToken:c.sessionToken,browserEpoch:before.epoch,generation:before.binding.generation};
  }catch{return null;}
 };
}
export function createConnectedPersonalRuntime({enabled=false,origin,catalog,auth,resolveSession,openHistory,resolveMembership,openReport,openBilling,openSync,openInitial,canEnroll}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof auth!=="function"||typeof resolveSession!=="function"||typeof openHistory!=="function")throw Error("Connected runtime ports required");
 return async req=>{
  try{
   const u=new URL(req.url);if(u.origin!==origin)return hold(404);
   if(u.pathname.startsWith("/bfit/api/customer-auth/"))return auth(req);
   if(!["/bfit/api/connected-account","/bfit/api/connected-history","/bfit/api/connected-billing","/bfit/api/connected-sync","/bfit/api/connected-initial"].includes(u.pathname))return hold(404);
   const session=await resolveSession(req);
   if(u.pathname==="/bfit/api/connected-account"){
    const route=createConnectedAccountRoute({enabled:true,origin,resolveIdentity:async()=>session?.status==="guest"?session:session?.identity,resolveMembership:async(q,i)=>resolveMembership?.(session,q,i),canEnroll});
    return route(req);
   }
   if(session?.status!=="connected-session"||session.identity.lifecycle!=="active")return hold(401);
   if(u.pathname==="/bfit/api/connected-history"){
    const api=await openHistory(session);if(!api)return hold();
    const route=createConnectedHistoryRoute({enabled:true,origin,catalog,resolveHistory:async()=>api,resolveReport:openReport?async()=>openReport(session,api):undefined});
    return route(req);
   }
   if(req.method!=="POST"||req.headers.get("origin")!==origin)return hold(403);
   const action=u.pathname.endsWith("billing")?openBilling:u.pathname.endsWith("initial")?openInitial:openSync;
   if(typeof action!=="function")return hold();
   return action(req,session);
  }catch{return hold();}
 };
}
