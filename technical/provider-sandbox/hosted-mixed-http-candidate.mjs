// Candidate HTTP adapter only. No listener or deployed function.
// Production configuration is not accepted from incoming requests.
import {createMixedExport} from "./hosted-mixed-export-candidate.mjs";
import {createMixedRestoreReview} from "./hosted-mixed-restore-candidate.mjs";
import {createMixedOrchestrator} from "./hosted-mixed-orchestration-candidate.mjs";
import {parse} from "./portable-mixed-codec-candidate.mjs";
const LIMIT=1048576,AUTH=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const reply=(status,v)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const hold=()=>({status:"review-required",releaseAdmission:false});
// Absolute body deadline, not a fresh timer for every chunk. A stalled
// client cannot occupy a free-tier worker for its full wall-clock lifetime.
export async function readBoundedMixedBody(body,length,timeoutMs=5000){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)return {status:400};
 if(!body)return {status:415};
 if(length!==null&&(!/^[0-9]{1,7}$/.test(length)||Number(length)>LIMIT))return {status:413};
 const rd=body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let raw="",n=0,timer,finished=false;
 const timed=Symbol("timeout"),deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(timed),timeoutMs);});
 try{
  for(;;){
   const next=await Promise.race([rd.read(),deadline]);
   if(next===timed)return {status:408};
   if(next.done){finished=true;break;}
   n+=next.value.byteLength;
   if(n>LIMIT)return {status:413};
   raw+=decoder.decode(next.value,{stream:true});
  }
  if(length!==null&&n!==Number(length))return {status:400};
  raw+=decoder.decode();
  return {status:200,raw};
 }catch{return {status:400};}
 finally{
  clearTimeout(timer);
  if(!finished){try{void rd.cancel().catch(()=>{});}catch{}}
  rd.releaseLock();
 }
}
export function createMixedHttp(config={}){
 if(config.enabled!==true)return async()=>reply(503,hold());
 const run=createMixedOrchestrator(config),restore=createMixedRestoreReview(config),exportHistory=createMixedExport(config);
 return async request=>{
  try{
   if(request.method!=="POST")return reply(405,hold());
   // No cross-origin browser entry in controlled QA.
   if(request.headers.has("origin")||request.headers.has("cookie"))return reply(403,hold());
   const url=new URL(request.url);if(url.search||url.hash)return reply(400,hold());
   const auth=request.headers.get("authorization");
   if(!auth||auth.length>8200||!AUTH.test(auth))return reply(401,hold());
   if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!request.body)return reply(415,hold());
   const received=await readBoundedMixedBody(request.body,request.headers.get("content-length"));
   if(received.status!==200)return reply(received.status,hold());
   const raw=received.raw;
   // Parse first with bounded depth and duplicate-key rejection.
   parse(raw,{stored:false,limit:LIMIT});
   const input=JSON.parse(raw);
   const isStatus=input&&Object.keys(input).length===2&&input.operation==="qa-runtime-status"&&Object.hasOwn(input,"expected");
   if(isStatus){
    if(typeof config.runtimeStatus!=="function")return reply(409,hold());
    const result=await config.runtimeStatus(auth,input.expected);
    return reply(result?.status==="qa-runtime-verified"?200:409,result);
   }
   const isRestore=input&&Object.keys(input).length===2&&input.operation==="restore-review"&&Object.hasOwn(input,"review");
   const isExport=input&&Object.keys(input).length===2&&input.operation==="training-export"&&Object.hasOwn(input,"explicit");
   if(isRestore&&(typeof config.restoreAllowed==="function"?config.restoreAllowed()!==true:config.writeEnabled===false||(typeof config.writeAllowed==="function"&&config.writeAllowed()!==true)))return reply(409,hold());
   const result=isExport?await exportHistory(auth,{explicit:input.explicit}):isRestore?await restore(auth,input.review):await run(auth,input);
   return reply(["fixture-receipt-verified","restore-preview","restore-copy-reviewed","restore-review-cancelled","training-export-reviewed"].includes(result.status)?200:result.status==="outcome-unconfirmed"?202:409,result);
  }catch{return reply(400,hold());}
 };
}
