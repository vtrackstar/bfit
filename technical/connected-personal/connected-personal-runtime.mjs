// Single connected application HTTP dispatcher. Reuses the established
// provider authentication and browser vault; request bodies never select an
// account or supply an entitlement. Hosted composition supplies the ports.
import {createConnectedAccountRoute} from "./connected-account-route.mjs";
import {createConnectedHistoryRoute} from "./connected-history-route.mjs";
export {createConnectedRequestSession} from "./connected-request-session.mjs";
const hold=(code=503)=>new Response(JSON.stringify({status:"unavailable"}),{status:code,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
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
