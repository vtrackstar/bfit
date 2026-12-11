// Customer-facing same-origin transport. Provider credentials stay on the server.
const ROOT="/bfit/api/customer-auth/";
export function createConnectedAccountClient(fetcher=fetch){
 async function call(route,payload){
  try{
   const r=await fetcher(route==="service"?"/bfit/api/customer-service":ROOT+route,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000),...(payload?{headers:{"content-type":"application/json"},body:JSON.stringify(payload)}:{})});
   if(route==="start")return {status:r.status===202?"check-email":"unavailable"};
   if(route==="logout")return {status:r.status===204?"signed-out":"logout-unconfirmed"};
   if(r.status!==200||!r.headers.get("content-type")?.includes("application/json"))return {status:"unavailable"};
   const v=await r.json();
   if(route==="confirm-control")return v.status==="confirmation-ready"&&v.releaseAdmission===false&&/^[a-f0-9]{64}$/.test(v.confirmation)?v:{status:"unavailable"};
   if(route==="service")return v.status==="control-applied"&&v.releaseAdmission===false?v:{status:"unavailable"};
   if(v.status!=="account-state"||v.releaseAdmission!==false||! /^[a-f0-9-]{36}$/.test(v.account)||!["active","paused","deletion-review"].includes(v.lifecycle)||typeof v.enabled!=="boolean")return {status:"unavailable"};
   return v;
  }catch{return {status:"unavailable"};}
 }
 async function change(operation,state,explicit){
  if(explicit!==true||state?.status!=="account-state"||!["enable-sync","pause","resume"].includes(operation)||!["identityRevision","consentRevision","epoch"].every(k=>Number.isSafeInteger(state[k])&&state[k]>=0))return {status:"unavailable"};
  const payload={operation,account:state.account,identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch,explicit:true};
  const c=await call("confirm-control",payload);if(c.status!=="confirmation-ready")return {status:"unavailable"};
  const result=await call("service",{...payload,confirmation:c.confirmation});if(result.status!=="control-applied")return {status:"unavailable"};
  const next=await call("status");return next.status==="account-state"&&next.account===state.account&&["identityRevision","consentRevision","epoch"].every(k=>next[k]===state[k]+1&&next[k]===result[k])&&next.enabled===result.enabled&&next.lifecycle===result.lifecycle?next:{status:"unavailable"};
 }
 return Object.freeze({change,start(email,create=false){return call("start",{email,kind:create?"first-enrollment":"established-sign-in",explicit:true});},status(){return call("status");},logout(){return call("logout");}});
}
