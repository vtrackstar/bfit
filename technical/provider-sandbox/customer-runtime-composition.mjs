// Shared customer runtime composition. The host supplies the qualified native
// reviewers and explicit admission policy. Importing never activates routes.
import {createHostedState} from "./customer-hosted-state-store.mjs";
import {createCustomerEdgeTransactions} from "./customer-edge-transaction-candidate.mjs";
import {createEstablishedSignIn} from "./customer-established-signin-candidate.mjs";
import {createCustomerSessionResolver} from "./customer-session-resolver-candidate.mjs";
import {createCustomerRenewal} from "./customer-session-renewal-candidate.mjs";
import {createCustomerProviderAuth} from "./customer-provider-auth-adapter.mjs";
import {createCustomerAuthRoutes} from "./customer-auth-routes-candidate.mjs";
import {createCustomerEdgeService} from "./customer-edge-service-candidate.mjs";
import {createCustomerEdgeHttp} from "./customer-edge-http-candidate.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
const ORIGIN="https://bfit-app.trainwithbfit.workers.dev";
const hold=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer"}});
export function createCustomerRuntime({enabled=false,connectLane,key,flowKey,publishableKey,admit,reviewNative,reviewTransition,fetcher=fetch}={}){
 if(enabled!==true)return async()=>hold();
 if(![connectLane,admit,reviewNative,reviewTransition,fetcher].every(f=>typeof f==="function"))throw Error("private runtime configuration");
 const {vault,confirmations,flows}=createHostedState({connectLane,key,flowKey});
 const transactions=createCustomerEdgeTransactions({enabled:true,connectLane});
 const accountForSubject=async claims=>{
  const r=await transactions.control({claims,name:"own-account",args:[]});
  return r.status==="own-account-verified"?r.accountId:null;
 };
 const verifyLive=async(binding,claims)=>{
  const r=await transactions.control({claims,name:"control",args:[binding.account,"inspect",null,null,null,false]});
  return r.status==="account-state"&&["active","paused"].includes(r.lifecycle);
 };
 const provider=createCustomerProviderAuth({enabled:true,publishableKey,fetcher});
 const signIn=createEstablishedSignIn({enabled:true,publishableKey,vault,accountForSubject,verifyLive,consumeFlow:flows.consume,allowFirstEnrollment:true,
  enrollFirst:async claims=>{const r=await transactions.control({claims,name:"enroll",args:[true]});return r.status==="account-ready"?r.accountId:null;},fetcher});
 const resolve=createCustomerSessionResolver({enabled:true,vault,publishableKey,verifyLive,fetcher});
 const renew=createCustomerRenewal({enabled:true,vault,publishableKey,verifyLive,fetcher});
 const auth=createCustomerAuthRoutes({enabled:true,signIn,vault,confirmations,flows,revokeProvider:provider.revoke,beginProvider:provider.begin,admit});
 // Explicit same-origin foreground requests may renew only an existing
 // server-owned binding. Never use caller-provided tokens or account IDs.
 const resolveSession=async ref=>{
  const binding=await vault.binding(ref);
  if(!binding)return null;
  const status=await renew(binding,{foreground:true,online:true});
  if(!["renewed","renewal-not-needed"].includes(status.status))return null;
  return resolve(ref);
 };
 // Account discovery is read-only. The browser never supplies a subject or
 // chooses an account; the current server binding is authoritative.
 const accountStatus=async req=>{
  if(req.method!=="POST"||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.has("authorization")||new URL(req.url).search||req.body!==null)return hold();
  const cookies=(req.headers.get("cookie")??"").split(";").map(x=>x.trim()).filter(x=>x.startsWith("__Host-bfit-customer="));
  if(cookies.length!==1||! /^__Host-bfit-customer=[a-f0-9]{64}$/.test(cookies[0]))return hold();
  const ref=await sha(cookies[0].split("=")[1]),session=await resolveSession(ref);
  if(!session?.account)return hold();
  const state=await transactions.control({claims:session.claims,name:"control",args:[session.account,"inspect",null,null,null,false]});
  if(state.status!=="account-state")return hold();
  return new Response(JSON.stringify({status:"account-state",account:session.account,lifecycle:state.lifecycle,enabled:state.enabled,identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch,releaseAdmission:false}),{headers:{"content-type":"application/json","cache-control":"private, no-store","vary":"Cookie","referrer-policy":"no-referrer"}});
 };
 const service=createCustomerEdgeService({enabled:true,transactions,resolveSession,consumeConfirmation:confirmations.consume,reviewNative,reviewTransition});
 const http=createCustomerEdgeHttp({enabled:true,service});
 return async req=>{
  try{
   const u=new URL(req.url);
   if(u.origin!==ORIGIN||u.hash||u.username||u.password)return hold();
   if(u.pathname==="/bfit/api/customer-auth/logout")return auth(req);
   if(await admit(req)!==true)return hold();
   if(["/bfit/api/customer-auth/start","/bfit/api/customer-auth/callback"].includes(u.pathname))return auth(req);
   if(u.pathname==="/bfit/api/customer-auth/status")return accountStatus(req);
   if(u.pathname==="/bfit/api/customer-service")return http(req);
   return hold();
  }catch{return hold();}
 };
}
