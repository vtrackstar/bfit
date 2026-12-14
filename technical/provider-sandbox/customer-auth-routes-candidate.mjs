// Same-origin customer authentication callback and sign-out routing.
// Mount only in a trusted host after provider callback configuration and
// admission have been verified. No public activation by importing this file.
import {sha,digest} from "./customer-edge-native-replay.mjs";
const ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev";
const START="/bfit/api/customer-auth/start";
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
 const h=headers();h.set("location",ORIGIN+"/bfit/app/app/account.html");for(const c of cookies)h.append("set-cookie",c);
 return new Response(null,{status:303,headers:h});
}
export function createCustomerAuthRoutes({enabled=false,signIn,vault,confirmations,flows,revokeProvider,beginProvider,admit=async()=>false}={}){
 if(enabled!==true)return async()=>response(503);
 if(![signIn,vault?.get,vault?.revoke,confirmations?.revokeSession,flows?.cancel,flows?.begin,revokeProvider,beginProvider,admit].every(x=>typeof x==="function"))throw Error("private auth route configuration");
 return async req=>{
  try{
   const u=new URL(req.url);
   if(u.origin!==ORIGIN||u.hash||u.username||u.password||req.headers.has("authorization"))return response(400);
   if(u.pathname===START){
    if(req.method!=="POST")return response(405);
    if(u.search||req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin"||req.headers.get("content-type")!=="application/json")return response(403);
    if(await admit(req)!==true)return response(503);
    const length=req.headers.get("content-length");
    if(length!==null&&(!/^[1-9][0-9]{0,2}$/.test(length)||Number(length)>512))return response(400);
    if(!req.body)return response(400);
    const reader=req.body.getReader();let size=0,timer,parts=[];
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("body timeout")),1000);});
    try{for(;;){const p=await Promise.race([reader.read(),deadline]);if(p.done)break;size+=p.value.length;if(size>512)return response(413);parts.push(p.value);}}
    finally{clearTimeout(timer);void reader.cancel().catch(()=>{});reader.releaseLock();}
    const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
    const v=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if(!v||Object.keys(v).length!==3||v.explicit!==true||!["established-sign-in","first-enrollment"].includes(v.kind)||typeof v.email!=="string"||v.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(v.email))return response(400);
    const old=cookie(req,FLOW);if(old)await flows.cancel(old);
    const flow=await flows.begin({explicit:true,kind:v.kind});
    if(!flow||!digest(flow.state)||!/^__Host-bfit-flow=[a-f0-9]{64}; Max-Age=300; Path=\/; Secure; HttpOnly; SameSite=Lax$/.test(flow.cookie)||flow.method!=="S256"||! /^[A-Za-z0-9_-]{43}$/.test(flow.challenge))return response(503);
    const callback=new URL(ORIGIN+CALLBACK);callback.searchParams.set("state",flow.state);
    let sent=false;try{sent=await beginProvider({email:v.email,kind:v.kind,challenge:flow.challenge,redirectTo:callback.href})===true;}catch{}
    if(!sent){await flows.cancel(flow.cookie.slice(FLOW.length+1,FLOW.length+65));return response(503,[clear(FLOW)]);}
    return response(202,[flow.cookie]);
   }
   if(u.pathname===CALLBACK){
    if(req.method!=="GET")return response(405);
    if(await admit(req)!==true)return response(503);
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
