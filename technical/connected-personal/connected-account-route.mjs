// Public-facing account status projection. The trusted host resolves
// browser identity and current membership, not customer request fields.
const send=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","x-content-type-options":"nosniff"}});
export function createConnectedAccountRoute({enabled=false,origin,resolveIdentity,resolveMembership,canEnroll}={}){
 if(enabled!==true)return async()=>send({status:"unavailable"},503);
 if(typeof origin!=="string"||new URL(origin).origin!==origin||typeof resolveIdentity!=="function")throw Error("account host configuration");
 return async req=>{
  try{
   const u=new URL(req.url);if(u.origin!==origin||u.pathname!=="/bfit/api/connected-account"||u.search||req.method!=="GET")return send({status:"unavailable"},404);
   const i=await resolveIdentity(req);
   if(i?.status==="guest")return send({status:"guest",...(typeof canEnroll==="function"&&await canEnroll()===true?{enrollmentAvailable:true}:{})});
   if(i?.status!=="identity-inspected"||!["active","paused"].includes(i.lifecycle))return send({status:"unavailable"},401);
   const m=i.lifecycle==="active"&&typeof resolveMembership==="function"?await resolveMembership(req,i):null;
   const verified=m?.verified===true&&m.ownerId===i.accountId&&Number.isSafeInteger(m.validUntilMs)&&m.validUntilMs>Date.now()&&["free","active-plus","active-coaching","expired","cancelled","pending"].includes(m.state);
   return send({status:"account-ready",lifecycle:i.lifecycle,membership:verified?m.state:"unknown",reportsAvailable:verified&&["active-plus","active-coaching"].includes(m.state)&&m.reportsAvailable===true,checkoutAvailable:verified&&m.state==="free"&&m.checkoutAvailable===true,portalAvailable:verified&&m.portalAvailable===true});
  }catch{return send({status:"unavailable"},503);}
 };
}
