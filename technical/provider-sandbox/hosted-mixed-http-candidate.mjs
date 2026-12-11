// Candidate HTTP adapter only. No listener or deployed function.
// Production configuration is not accepted from incoming requests.
import {createMixedExport} from "./hosted-mixed-export-candidate.mjs";
import {createMixedRestoreReview} from "./hosted-mixed-restore-candidate.mjs";
import {createMixedOrchestrator} from "./hosted-mixed-orchestration-candidate.mjs";
import {parse} from "./portable-mixed-codec-candidate.mjs";
const LIMIT=1048576,AUTH=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const reply=(status,v)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const hold=()=>({status:"review-required",releaseAdmission:false});
export function createMixedHttp(config={}){
 if(config.enabled!==true)return async()=>reply(503,hold());
 const run=createMixedOrchestrator(config),restore=createMixedRestoreReview(config),exportHistory=createMixedExport(config);
 return async request=>{
  try{
   if(request.method!=="POST")return reply(405,hold());
   // No cross-origin browser entry in controlled QA.
   if(request.headers.has("origin"))return reply(403,hold());
   const auth=request.headers.get("authorization");
   if(!auth||auth.length>8200||!AUTH.test(auth))return reply(401,hold());
   if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!request.body)return reply(415,hold());
   const length=request.headers.get("content-length");
   if(length!==null&&(!/^[0-9]{1,7}$/.test(length)||Number(length)>LIMIT))return reply(413,hold());
   const rd=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
   try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>LIMIT){await rd.cancel();return reply(413,hold());}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{rd.releaseLock();}
   // Parse first with bounded depth and duplicate-key rejection.
   parse(raw,{stored:false,limit:LIMIT});
   const input=JSON.parse(raw);
   const isRestore=input&&Object.keys(input).length===2&&input.operation==="restore-review"&&Object.hasOwn(input,"review");
   const isExport=input&&Object.keys(input).length===2&&input.operation==="training-export"&&Object.hasOwn(input,"explicit");
   if(isRestore&&(typeof config.restoreAllowed==="function"?config.restoreAllowed()!==true:config.writeEnabled===false||(typeof config.writeAllowed==="function"&&config.writeAllowed()!==true)))return reply(409,hold());
   const result=isExport?await exportHistory(auth,{explicit:input.explicit}):isRestore?await restore(auth,input.review):await run(auth,input);
   return reply(["fixture-receipt-verified","restore-preview","restore-copy-reviewed","restore-review-cancelled","training-export-reviewed"].includes(result.status)?200:result.status==="outcome-unconfirmed"?202:409,result);
  }catch{return reply(400,hold());}
 };
}
