// Reuse the established shared-secret relay contract. Only trusted server
// proxy requests are reconstructed; browser-supplied forwarding headers are
// never authority. Account-only stage does not mount billing or data writes.
const origins=new Set(["https://bfit-host-rehearsal.trainwithbfit.workers.dev","https://bfit-app.trainwithbfit.workers.dev"]);
const routes=new Map([["/bfit/api/connected-account","GET"],["/bfit/api/customer-auth/browser","POST"],["/bfit/api/customer-auth/start","POST"],["/bfit/api/customer-auth/callback","GET"],["/bfit/api/customer-auth/renew","POST"],["/bfit/api/customer-auth/logout","POST"],["/bfit/internal/connected-readiness","GET"]]);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const equal=(a,b)=>{if(!hex(a)||!hex(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
const hold=(status=503)=>new Response(JSON.stringify({status:"unavailable"}),{status,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer"}});
export function createConnectedEdgeReceiver({secret,resolveRuntime,readiness}={}){
 if(!hex(secret)||typeof resolveRuntime!=="function"||typeof readiness!=="function")throw Error("private relay configuration");
 return async req=>{
  try{
   if(!equal(req.headers.get("x-bfit-proxy-secret"),secret))return hold(403);
   const path=req.headers.get("x-bfit-request-path"),origin=req.headers.get("x-bfit-request-origin");
   if(!origins.has(origin)||typeof path!=="string"||path.length>1024||!path.startsWith("/bfit/")||path.includes("\\"))return hold(400);
   const u=new URL(path,origin);
   if(u.origin!==origin||u.hash||u.username||u.password||u.pathname+u.search!==path||routes.get(u.pathname)!==req.method)return hold(400);
   if(u.pathname==="/bfit/internal/connected-readiness"){if(u.search||req.headers.has("cookie")||req.body!==null)return hold(400);return readiness();}
   if(req.method==="POST"&&(u.search||req.headers.get("origin")!==origin||req.headers.get("sec-fetch-site")!=="same-origin"))return hold(403);
   const headers=new Headers();for(const k of ["cookie","origin","sec-fetch-site","content-type","content-length"]){const v=req.headers.get(k);if(v!==null)headers.set(k,v);}
   const runtime=await resolveRuntime(origin);
   return runtime(new Request(u.href,{method:req.method,headers,body:req.method==="POST"?req.body:null,...(req.method==="POST"&&req.body?{duplex:"half"}:{})}));
  }catch{return hold();}
 };
}
