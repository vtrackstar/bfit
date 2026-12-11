// Private server-to-server control boundary, not a deployed HTTP route.
// No cookies, CORS, public signup, refresh token handling, or training writes.
// A separately qualified executor must bind verified claims to a transaction,
// assume ONLY the control gateway role, and invoke fixed parameterized SQL.
// The SQL resolver independently checks live session, owner and release gate.
import {providerAuth} from "./hosted-history-preflight/provider-auth-http.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const hold={status:"review-required",releaseAdmission:false};
const reply=(status,body=hold)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
function command(v){
 if(exact(v,["operation","explicit"])&&v.operation==="enroll"&&v.explicit===true)return {name:"enroll",args:[true]};
 if(exact(v,["operation","account"])&&v.operation==="inspect"&&UUID.test(v.account??""))return {name:"control",args:[v.account,"inspect",null,null,null,false]};
 if(exact(v,["operation","account","identityRevision","consentRevision","epoch","explicit"])&&["enable-sync","pause","resume","request-deletion"].includes(v.operation)&&UUID.test(v.account??"")&&v.explicit===true&&[v.identityRevision,v.consentRevision,v.epoch].every(integer)&&v.identityRevision>=1&&v.epoch>=1)return {name:"control",args:[v.account,v.operation,v.identityRevision,v.consentRevision,v.epoch,true]};
 return null;
}
function consent(v,status){
 return exact(v,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&v.status===status&&["active","paused","deletion-review"].includes(v.lifecycle)&&[v.identityRevision,v.consentRevision,v.epoch].every(integer)&&v.identityRevision>=1&&v.epoch>=1&&typeof v.enabled==="boolean"&&(!v.enabled||v.lifecycle==="active")&&v.uploadAuthorized===false&&v.releaseAdmission===false;
}
function resultOk(v,c){
 if(c.name==="enroll")return exact(v,["status","accountId","revision","consent","uploadAuthorized","releaseAdmission"])&&v.status==="account-ready"&&UUID.test(v.accountId??"")&&consent(v.consent,"account-state")&&v.revision===v.consent.identityRevision&&["active","paused"].includes(v.consent.lifecycle)&&v.uploadAuthorized===false&&v.releaseAdmission===false;
 if(c.args[1]==="inspect")return consent(v,"account-state");
 return consent(v,"control-applied")&&v.identityRevision===c.args[2]+1&&v.consentRevision===c.args[3]+1&&v.epoch===c.args[4]+1&&v.enabled===(c.args[1]==="enable-sync")&&v.lifecycle===({pause:"paused","request-deletion":"deletion-review"}[c.args[1]]??"active");
}
async function body(req){
 if(!req.body||req.headers.get("content-type")!=="application/json")throw Error("body");
 const len=req.headers.get("content-length");if(len!==null&&(!/^[0-9]{1,4}$/.test(len)||Number(len)>2048))throw Error("length");
 const reader=req.body.getReader(),chunks=[];let n=0,timer;
 try{
  const read=async()=>{for(;;){const r=await reader.read();if(r.done)return;n+=r.value.byteLength;if(n>2048)throw Error("bound");chunks.push(r.value);}};
  await Promise.race([read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("timeout")),1000);})]);
 }catch(e){void reader.cancel().catch(()=>{});throw e;}finally{clearTimeout(timer);reader.releaseLock();}
 const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
export function createCustomerControlHttp({enabled=false,publishableKey,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000),execute}={}){
 // The default disabled path performs no provider, database, or body reads.
 if(enabled!==true)return async()=>reply(503);
 if(typeof execute!=="function"||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??""))throw Error("private gateway configuration");
 const authenticate=providerAuth({publishableKey,fetcher,clock});
 return async req=>{
  try{
   const u=new URL(req.url);
   if(req.method!=="POST")return reply(405);
   if(u.pathname!=="/private/customer-control"||u.search||u.hash||req.headers.has("cookie")||req.headers.has("origin"))return reply(400);
   const authorization=req.headers.get("authorization")??"";
   if(authorization.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return reply(401);
   const c=command(await body(req));if(!c)return reply(400);
   const proof=await authenticate(new Request(BASE+"/functions/v1/bfit-auth-qualification",{method:"POST",headers:{authorization}}));
   if(proof.status!==200)return reply(proof.status===401?401:503);
   const p=authorization.slice(7).split(".")[1];
   const claims=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(p.replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0))));
   const now=clock();if(!integer(now)||!integer(claims.iat)||!integer(claims.exp)||now<claims.iat||now-claims.iat>300||now>=claims.exp)return reply(401);
   // Only verified allowlisted claims reach the executor. No raw bearer or
   // user_metadata, arbitrary SQL, caller-supplied role or unverified identity.
   const projection=Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,claims[k]])));
   const result=await execute(Object.freeze({claims:projection,name:c.name,args:Object.freeze(c.args)}));
   // Unknown outcomes are holds, never auto-retry or imply non-commit.
   return resultOk(result,c)?reply(200,result):reply(409);
  }catch{return reply(409);}
 };
}
