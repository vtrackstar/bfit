// Customer-facing same-origin transport. Provider credentials stay on the server.
const ROOT="/bfit/api/customer-auth/";
export function createConnectedAccountClient(fetcher=fetch){
 async function call(route,payload){
  try{
   const r=await fetcher(ROOT+route,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000),...(payload?{headers:{"content-type":"application/json"},body:JSON.stringify(payload)}:{})});
   if(route==="start")return {status:r.status===202?"check-email":"unavailable"};
   if(route==="logout")return {status:r.status===204?"signed-out":"logout-unconfirmed"};
   if(r.status!==200||!r.headers.get("content-type")?.includes("application/json"))return {status:"unavailable"};
   const v=await r.json();
   if(v.status!=="account-state"||v.releaseAdmission!==false||! /^[a-f0-9-]{36}$/.test(v.account)||!["active","paused","deletion-review"].includes(v.lifecycle)||typeof v.enabled!=="boolean")return {status:"unavailable"};
   return v;
  }catch{return {status:"unavailable"};}
 }
 return Object.freeze({start(email,create=false){return call("start",{email,kind:create?"first-enrollment":"established-sign-in",explicit:true});},status(){return call("status");},logout(){return call("logout");}});
}
