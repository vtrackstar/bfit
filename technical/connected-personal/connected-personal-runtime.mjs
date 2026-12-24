// Single connected application HTTP dispatcher. Reuses the established
// provider authentication and browser vault; request bodies never select an
// account or supply an entitlement. Hosted composition supplies the ports.
import {createConnectedAccountRoute} from "./connected-account-route.mjs";
import {createConnectedHistoryRoute} from "./connected-history-route.mjs";
export {createConnectedRequestSession} from "./connected-request-session.mjs";
const hold=(code=503)=>new Response(JSON.stringify({status:"unavailable"}),{status:code,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
// Device transfer needs both an owner-bound paid grant and the independent
// domain consent checks in each route. Never derive a grant from request data.
function permitsDevice(g,s,feature,fixture){
 const now=Date.now();
 return g?.status==="authorized"&&g.feature===feature&&
  typeof g.ownerId==="string"&&g.ownerId.length>0&&g.ownerId===s.identity.accountId&&
  typeof g.sessionBinding==="string"&&g.sessionBinding.length>0&&g.sessionBinding===s.claims?.session_id&&
  Number.isSafeInteger(g.entitlementRevision)&&g.entitlementRevision>0&&
  Number.isSafeInteger(g.checkedAtMs)&&g.checkedAtMs<=now&&g.checkedAtMs>=now-120000&&
  Number.isSafeInteger(g.validUntilMs)&&now<g.validUntilMs&&g.validUntilMs<=g.checkedAtMs+120000&&
  (g.synthetic===false||(fixture===true&&g.synthetic===true));
}
export function createConnectedPersonalRuntime({enabled=false,origin,catalog,auth,resolveSession,openHistory,resolveMembership,openReport,openBilling,openSync,openInitial,readDeviceGrant,deviceTransactionFence,fixtureMode=false,canEnroll}={}){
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
   if(u.pathname.endsWith("billing"))return await action(req,session);
   if(u.search||req.headers.get("content-type")!=="application/json"||typeof readDeviceGrant!=="function")return hold(403);
   // Production device routes remain held until the same-transaction durable
   // membership authority is mounted. Fixture-only grants cannot activate it.
   if(fixtureMode!==true&&typeof deviceTransactionFence!=="function")return hold();
   const feature=u.pathname.endsWith("initial")?"cloud-backup":"cross-device-sync";
   const grant=structuredClone(await readDeviceGrant(session,feature));
   if(!permitsDevice(grant,session,feature,fixtureMode))return hold(403);
   // Refresh outside the writer transaction to avoid holding one lane
   // while waiting for another. Never extend this request's original lease.
   let until=grant.validUntilMs;
   const valid=()=>Date.now()<until&&permitsDevice(grant,session,feature,fixtureMode);
   const refresh=async()=>{
    const current=await readDeviceGrant(session,feature);
    if(!valid()||!permitsDevice(current,session,feature,fixtureMode)||current.entitlementRevision!==grant.entitlementRevision)return false;
    until=Math.min(until,current.validUntilMs);
    return valid();
   };
   const fence=async one=>{
    if(!valid()||typeof one!=="function")return false;
    if(typeof deviceTransactionFence!=="function")return fixtureMode===true;
    const identity=Object.freeze({ownerId:grant.ownerId,subject:session.claims.sub,sessionBinding:grant.sessionBinding,identityRevision:session.identity.identityRevision,entitlementRevision:grant.entitlementRevision,feature,validUntilMs:until,synthetic:grant.synthetic});
    return await deviceTransactionFence(one,identity)===true&&valid();
   };
   const response=await action(req,session,Object.freeze({valid,refresh,fence}));
   if(!response.ok)return response;
   // A write may have committed. Withhold stale output and let the existing
   // receipt flow reconcile it after access is verified again.
   if(!await refresh())return hold(409);
   return response;
  }catch{return hold();}
 };
}
