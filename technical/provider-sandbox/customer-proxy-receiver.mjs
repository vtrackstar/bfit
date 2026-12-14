// Trusted receiving boundary for the Cloudflare customer proxy.
// The deployment must supply an independent pilot admission policy and native
// reviewers. Disabled by default; never grants SQL release admission.
const ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev";
const ROUTES=new Map([["/bfit/api/customer-auth/start","POST"],["/bfit/api/customer-auth/callback","GET"],["/bfit/api/customer-auth/logout","POST"],["/bfit/api/customer-auth/status","POST"],["/bfit/api/customer-auth/receipt-scope","POST"],["/bfit/api/customer-auth/confirm-control","POST"],["/bfit/api/customer-service","POST"]]);
const hold=(status=503)=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer"}});
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const equal=(a,b)=>{if(!hex(a)||!hex(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
export function createCustomerProxyReceiver({enabled=false,secret,runtime}={}){
 if(enabled!==true)return async()=>hold();
 if(!hex(secret)||typeof runtime!=="function")throw Error("private proxy configuration");
 return async req=>{
  try{
   if(!equal(req.headers.get("x-bfit-proxy-secret"),secret))return hold(403);
   const path=req.headers.get("x-bfit-request-path");
   if(typeof path!=="string"||path.length>1024||!path.startsWith("/bfit/api/")||path.includes("\\"))return hold(400);
   const u=new URL(path,ORIGIN);
   if(u.origin!==ORIGIN||u.hash||u.username||u.password||ROUTES.get(u.pathname)!==req.method||u.pathname+u.search!==path)return hold(400);
   if(req.method==="POST"&&(u.search||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"))return hold(403);
   const headers=new Headers();
   for(const k of ["cookie","origin","sec-fetch-site","content-type","content-length"]){const v=req.headers.get(k);if(v!==null)headers.set(k,v);}
   return await runtime(new Request(u.href,{method:req.method,headers,body:req.method==="POST"?req.body:null,...(req.method==="POST"&&req.body?{duplex:"half"}:{})}));
  }catch{return hold();}
 };
}
