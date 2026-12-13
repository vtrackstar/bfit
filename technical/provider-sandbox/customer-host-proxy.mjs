// Same-origin host proxy for the connected app. Disabled unless explicitly
// configured; the existing guest assets remain the default for all other URLs.
// The upstream must independently verify the proxy credential and admission.
const ORIGIN="https://bfit-app.trainwithbfit.workers.dev";
const UPSTREAM="https://plymigufepnnlzgybpuh.supabase.co/functions/v1/bfit-customer-runtime";
const ROUTES=new Map([["/bfit/api/customer-auth/start","POST"],["/bfit/api/customer-auth/callback","GET"],["/bfit/api/customer-auth/logout","POST"],["/bfit/api/customer-auth/status","POST"],["/bfit/api/customer-auth/receipt-scope","POST"],["/bfit/api/customer-auth/confirm-control","POST"],["/bfit/api/customer-service","POST"]]);
const HOLD=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer"}});
export function createCustomerHostProxy(fetcher=fetch){return {async fetch(req,env){
 const u=new URL(req.url);
 if(!u.pathname.startsWith("/bfit/api/"))return env.ASSETS.fetch(req);
 if(u.origin!==ORIGIN||u.username||u.password||u.hash||ROUTES.get(u.pathname)!==req.method)return HOLD();
 if(env.BFIT_CONNECTED_PROXY!=="enabled"||! /^[a-f0-9]{64}$/.test(env.BFIT_PROXY_SECRET??"")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(env.BFIT_CUSTOMER_PUBLISHABLE_KEY??""))return HOLD();
 if(req.method==="POST"&&(u.search||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"))return HOLD();
 if(["authorization","x-bfit-proxy-secret","x-bfit-request-path","content-encoding","x-http-method-override"].some(k=>req.headers.has(k)))return HOLD();
 try{
  const h=new Headers({"apikey":env.BFIT_CUSTOMER_PUBLISHABLE_KEY,"x-bfit-proxy-secret":env.BFIT_PROXY_SECRET,"x-bfit-request-path":u.pathname+u.search,"cache-control":"no-store"});
  for(const k of ["cookie","origin","sec-fetch-site","content-type","content-length"]){const v=req.headers.get(k);if(v!==null)h.set(k,v);}
  const r=await fetcher(UPSTREAM,{method:req.method,headers:h,body:req.method==="POST"?req.body:null,redirect:"manual",cache:"no-store"});
  const out=new Headers({"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","vary":"Cookie"});
  const type=r.headers.get("content-type");if(type)out.set("content-type",type);
  const disposition=r.headers.get("content-disposition");
  if(disposition!==null){
   if(u.pathname!=="/bfit/api/customer-service"||r.status!==200||!type?.toLowerCase().startsWith("application/json")||disposition!=='attachment; filename="bfit-current-training-journal.json"')return HOLD();
   out.set("content-disposition",disposition);
  }
  if(r.status===303){const dest=r.headers.get("location");if(dest!==ORIGIN+"/bfit/app/app/account.html")return HOLD();out.set("location",dest);}
  else if(r.status>=300&&r.status<400)return HOLD();
  for(const c of r.headers.getSetCookie()){if(!/^__Host-bfit-(?:flow|customer)=(?:[a-f0-9]{64})?; Max-Age=(?:0|300|3600); Path=\/; Secure; HttpOnly; SameSite=Lax$/.test(c))return HOLD();out.append("set-cookie",c);}
  return new Response(r.body,{status:r.status,headers:out});
 }catch{return HOLD();}
}};}
export default createCustomerHostProxy();
