// Same-origin customer authentication callback and sign-out routing.
// Mount only in a trusted host after provider callback configuration and
// admission have been verified. No public activation by importing this file.
import {sha,digest} from "./customer-edge-native-replay.mjs";
const ORIGIN="https://bfit-app.trainwithbfit.workers.dev";
const CALLBACK="/bfit/api/customer-auth/callback",LOGOUT="/bfit/api/customer-auth/logout";
const FLOW="__Host-bfit-flow",SESSION="__Host-bfit-customer";
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const clear=n=>n+"=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax";
const headers=()=>new Headers({"cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; frame-ancestors 'none'","vary":"Cookie"});
function cookie(req,name){
 const raw=req.headers.get("cookie")??"";if(raw.length>8192)return null;
 const values=raw.split(";").map(x=>x.trim()).filter(x=>x.split("=")[0].trim()===name);
 if(values.length!==1||!values[0].startsWith(name+"="))return null;
 const v=values[0].slice(name.length+1);return digest(v)?v:null;
}
function response(status,cookies=[]){
 const h=headers();for(const c of cookies)h.append("set-cookie",c);
 return new Response(null,{status,headers:h});
}
function back(cookies=[]){
 const h=headers();h.set("location",ORIGIN+"/bfit/");for(const c of cookies)h.append("set-cookie",c);
 return new Response(null,{status:303,headers:h});
}
export function createCustomerAuthRoutes({enabled=false,signIn,vault,confirmations,flows,revokeProvider}={}){
 if(enabled!==true)return async()=>response(503);
 if(![signIn,vault?.get,vault?.revoke,confirmations?.revokeSession,flows?.cancel,revokeProvider].every(x=>typeof x==="function"))throw Error("private auth route configuration");
 return async req=>{
  try{
   const u=new URL(req.url);
   if(u.origin!==ORIGIN||u.hash||u.username||u.password||req.headers.has("authorization"))return response(400);
   if(u.pathname===CALLBACK){
    if(req.method!=="GET")return response(405);
    const browser=cookie(req,FLOW),state=u.searchParams.get("state"),code=u.searchParams.get("code");
    if(!browser||!digest(state)||!uid(code)||[...u.searchParams.keys()].length!==2||u.searchParams.getAll("state").length!==1||u.searchParams.getAll("code").length!==1)return response(400);
    const result=await signIn({code,flowRef:state,browserProof:browser});
    if(!result||result.releaseAdmission!==false||!/^__Host-bfit-customer=[a-f0-9]{64}; Max-Age=3600; Path=\/; Secure; HttpOnly; SameSite=Lax$/.test(result.cookie))return response(409,[clear(FLOW)]);
    return back([clear(FLOW),result.cookie]);
   }
   if(u.pathname===LOGOUT){
    if(req.method!=="POST")return response(405);
    if(u.search||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"||req.body!==null)return response(403);
    const token=cookie(req,SESSION),flow=cookie(req,FLOW);
    if(!token)return response(401);
    const ref=await sha(token),before=await vault.get(ref);
    // Retire local authorization before attempting remote sign-out.
    const retired=await vault.revoke(ref),removed=await confirmations.revokeSession(ref);
    if(flow)await flows.cancel(flow);
    let remote=false;
    if(before?.authorization)try{remote=await revokeProvider(before.authorization)===true;}catch{}
    return response(retired===true&&removed===true&&remote?204:409,[clear(SESSION),clear(FLOW)]);
   }
   return response(404);
  }catch{return response(409);}
 };
}
