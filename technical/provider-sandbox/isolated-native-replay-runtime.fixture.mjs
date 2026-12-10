// CI-only bounded request-isolation rehearsal. Not an Edge Function, service
// credential, authorization issuer or write path. A worker/process must never
// share mutable native clock or engine state with another review.
import {spawn} from "node:child_process";
const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
const MAX_INPUT=1048576,MAX_OUTPUT=4096;
const exact=(o,k)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const deny=reason=>Object.freeze({status:"review-required",reason,releaseAdmission:false,uploadAuthorized:false});
const fixture=()=>{if(process.env.CI!=="true"||process.env.BFIT_SERVER_NATIVE_REVIEW!=="1")throw Error("isolated fixture only");};
function validate(input){
 if(!input||!exact(input,Object.hasOwn(input,"runningObservation")?["base","next","key","fixtureNow","runningObservation"]:["base","next","key","fixtureNow"])||!keys.has(input.key)||!Number.isSafeInteger(input.fixtureNow)||!/^fixture-[a-z0-9-]{1,80}$/.test(input.base?.subject??"")||input.next?.subject!==input.base.subject||input.base?.quarantined!==false||input.next?.quarantined!==false||!Number.isSafeInteger(input.base?.revision)||input.base.revision<1||input.next.revision!==input.base.revision+1||!Array.isArray(input.base.rows)||!Array.isArray(input.next.rows)||input.base.rows.length!==9||input.next.rows.length!==9)return null;
 const data=JSON.stringify(input);
 if(Buffer.byteLength(data)>MAX_INPUT)return null;
 return data;
}
function accepted(x,key){
 return exact(x,["status","key","wrapperDenials","isolatedFixtureClock","concurrentRuntimeQualified","releaseAdmission"])&&x.status==="portable-native-origin-replayed"&&x.key===key&&x.wrapperDenials===3&&x.isolatedFixtureClock===true&&x.concurrentRuntimeQualified===false&&x.releaseAdmission===false;
}
// Fixed trusted script path is resolved by the harness; request bytes can
// never supply a command, shell options, environment or filesystem path.
export function createProcessRunner({script,runnerTemp}){
 fixture();
 if(typeof script!=="string"||!script.endsWith(".mjs")||typeof runnerTemp!=="string"||!runnerTemp)throw Error("trusted fixture paths required");
 const env={CI:"true",BFIT_SERVER_NATIVE_REVIEW:"1",BFIT_NATIVE_ORIGIN_TRANSPORT:"1",RUNNER_TEMP:runnerTemp,TZ:"America/New_York"};
 return (data,signal)=>new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error("cancelled"));return;}
  const child=spawn(process.execPath,[script],{env,stdio:["pipe","pipe","pipe"],shell:false,windowsHide:true});
  let chunks=[],size=0,done=false,failed=false;
  const abort=()=>{failed=true;child.kill("SIGKILL");};
  signal.addEventListener("abort",abort,{once:true});
  const finish=(err,value)=>{
   if(done)return;done=true;signal.removeEventListener("abort",abort);
   err?reject(Error("isolated review unavailable")):resolve(value);
  };
  child.on("error",()=>finish(true));
  child.stdout.on("data",b=>{
   size+=b.length;
   if(size>MAX_OUTPUT){failed=true;child.kill("SIGKILL");chunks=[];}
   else if(!failed)chunks.push(b);
  });
  // Drain stderr without logging request-derived diagnostics.
  let errBytes=0;child.stderr.on("data",b=>{errBytes+=b.length;if(errBytes>MAX_OUTPUT){failed=true;child.kill("SIGKILL");}});
  child.stdin.on("error",()=>{failed=true;child.kill("SIGKILL");});
  child.on("close",code=>{
   if(failed||code!==0||signal.aborted){finish(true);return;}
   try{finish(false,JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{finish(true);}
  });
  child.stdin.end(data);
 });
}
// Bounded admission before creating a worker. Queue time counts against the
// absolute request deadline. No result cache, client-supplied key, retry or
// cross-request data reuse. A slot remains occupied until the worker exits.
export function createIsolatedReplayQueue({execute,maxActive=2,maxQueued=4,timeoutMs=45000}={}){
 fixture();
 if(typeof execute!=="function"||!Number.isSafeInteger(maxActive)||maxActive<1||maxActive>4||!Number.isSafeInteger(maxQueued)||maxQueued<0||maxQueued>8||!Number.isSafeInteger(timeoutMs)||timeoutMs<50||timeoutMs>60000)throw Error("bounded fixture configuration required");
 let active=0,closed=false,peak=0;const queue=[],running=new Set();
 const settle=(job,result)=>{
  if(job.settled)return;job.settled=true;clearTimeout(job.timer);
  job.signal?.removeEventListener("abort",job.cancel);
  job.resolve(result);
 };
 function drain(){
  while(!closed&&active<maxActive&&queue.length){
   const job=queue.shift();
   if(job.settled)continue;
   if(job.controller.signal.aborted){settle(job,deny("cancelled"));continue;}
   job.running=true;running.add(job);active++;peak=Math.max(peak,active);
   Promise.resolve().then(()=>execute(job.data,job.controller.signal)).then(x=>{
    if(!job.controller.signal.aborted&&accepted(x,job.key))settle(job,Object.freeze({status:"isolated-fixture-replayed",key:job.key,releaseAdmission:false,uploadAuthorized:false}));
    else settle(job,deny("review-unavailable"));
   },()=>settle(job,deny("review-unavailable"))).finally(()=>{
    running.delete(job);active--;job.data=null;drain();
   });
  }
 }
 function review(input,{signal}={}){
  let data;
  try{data=validate(input);}catch{return Promise.resolve(deny("invalid-evidence"));}
  if(!data)return Promise.resolve(deny("invalid-evidence"));
  if(closed||signal?.aborted)return Promise.resolve(deny("cancelled"));
  if(active>=maxActive&&queue.length>=maxQueued)return Promise.resolve(deny("capacity"));
  return new Promise(resolve=>{
   const job={key:input.key,data,resolve,controller:new AbortController(),signal,settled:false,running:false};
   const cancel=reason=>{
    job.controller.abort();
    if(!job.running){const i=queue.indexOf(job);if(i>=0)queue.splice(i,1);job.data=null;}
    settle(job,deny(reason));drain();
   };
   job.cancel=()=>cancel("cancelled");
   job.timer=setTimeout(()=>cancel("deadline"),timeoutMs);
   signal?.addEventListener("abort",job.cancel,{once:true});
   queue.push(job);drain();
  });
 }
 return Object.freeze({review,stats:()=>({active,queued:queue.length,peak}),close:()=>{closed=true;for(const job of [...queue,...running])job.cancel();}});
}
