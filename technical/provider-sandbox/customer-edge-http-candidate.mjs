// Same-origin Fetch transport candidate. Not a deployed worker or proxy.
// The host must separately qualify origin routing, request timeouts, log
// suppression, authenticated cookie issuance and storage/key custody.
import {sha,digest,strict} from "./customer-edge-native-replay.mjs";
const ORIGIN="https://bfit-connected-qa.trainwithbfit.workers.dev",PATH="/bfit/api/customer-service",COOKIE="__Host-bfit-customer",MAX=8500000;
const HOLD={status:"review-required",releaseAdmission:false};
const HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"private, no-store","vary":"Cookie","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const reply=(status,value=HOLD)=>new Response(JSON.stringify(value),{status,headers:HEADERS});
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
function cookie(raw){
 if(typeof raw!=="string"||raw.length>8192)return null;
 const found=[];
 for(const part of raw.split(";")){
  const p=part.trim(),i=p.indexOf("="),key=i<0?p:p.slice(0,i);
  if(key.trim()!==COOKIE)continue;
  if(i<0||key!==COOKIE||!digest(p.slice(i+1)))return null;
  found.push(p.slice(i+1));
 }
 return found.length===1?found[0]:null;
}
function consent(v,status){return exact(v,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&v.status===status&&["active","paused","deletion-review"].includes(v.lifecycle)&&[v.identityRevision,v.consentRevision,v.epoch].every(uint)&&v.identityRevision>=1&&v.epoch>=1&&typeof v.enabled==="boolean"&&(!v.enabled||v.lifecycle==="active")&&v.uploadAuthorized===false&&v.releaseAdmission===false;}
function responseOk(v){
 if(v?.status==="account-ready")return exact(v,["status","accountId","revision","consent","uploadAuthorized","releaseAdmission"])&&uid(v.accountId)&&uint(v.revision)&&consent(v.consent,"account-state")&&v.revision===v.consent.identityRevision&&v.uploadAuthorized===false&&v.releaseAdmission===false;
 if(["account-state","control-applied"].includes(v?.status))return consent(v,v.status);
 return exact(v,["status","revision","digest","releaseAdmission"])&&["committed","replay-noop","receipt-verified"].includes(v.status)&&uint(v.revision)&&v.revision>=1&&digest(v.digest)&&v.releaseAdmission===false;
}
export function createCustomerEdgeHttp({enabled=false,service,journal=false,combinedExport=false,workoutPull=false,diaryPull=false,familyPull=false,workoutRead=false,workoutWrite=false,familyRead=false,familyWrite=false,diaryRead=false,diaryWrite=false,trainingConfirmationEnabled=false,headReadEnabled=false,partitionExportEnabled=false,mixedInitialReadEnabled=false}={}){
 if(enabled!==true)return async()=>reply(503);
 if(typeof service!=="function")throw Error("private service required");
 return async req=>{
  try{
   if(req.method!=="POST")return reply(405);
   const u=new URL(req.url);
   if(u.origin!==ORIGIN||u.pathname!==PATH||u.search||u.hash||u.username||u.password)return reply(400);
   if(req.headers.get("origin")!==ORIGIN||req.headers.get("sec-fetch-site")!=="same-origin")return reply(403);
   if(["authorization","transfer-encoding","content-encoding","x-http-method-override"].some(k=>req.headers.has(k)))return reply(400);
   if(req.headers.get("content-type")!=="application/json")return reply(415);
   const token=cookie(req.headers.get("cookie"));if(!token)return reply(401);
   const length=req.headers.get("content-length");
   if(length!==null&&!/^[1-9][0-9]{0,7}$/.test(length))return reply(400);
   if(length!==null&&Number(length)>MAX)return reply(413);
   if(!req.body)return reply(400);
   const reader=req.body.getReader();let total=0,parts=[];
   const deadline=Date.now()+3000;
   try{
    for(;;){
     const left=deadline-Date.now();if(left<=0){void reader.cancel().catch(()=>{});return reply(408);}
     let timer;const item=await Promise.race([reader.read(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),left);})]).finally(()=>clearTimeout(timer));
     if(item===null){void reader.cancel().catch(()=>{});return reply(408);}
     if(item.done)break;
     if(!(item.value instanceof Uint8Array))return reply(400);
     total+=item.value.length;if(total>MAX){void reader.cancel().catch(()=>{});return reply(413);}
     parts.push(item.value);
    }
   }finally{reader.releaseLock();}
   if(total===0||(length!==null&&total!==Number(length)))return reply(400);
   const data=new Uint8Array(total);let offset=0;
   for(const p of parts){data.set(p,offset);offset+=p.length;}parts=[];
   const body=new TextDecoder("utf-8",{fatal:true}).decode(data);
   const request=strict(body);
   const mixed=["mixed-initial-receipt","current-mixed-initial-head"].includes(request?.operation);
   if(mixed&&(mixedInitialReadEnabled!==true||!exact(request,["operation","account","request","sourceDigest","nextDigest"])||!uid(request.account)||!uid(request.request)||!digest(request.sourceDigest)||!digest(request.nextDigest)))return reply(409);
   const pull=request?.operation==="confirm-training";
   const target=pull?request.payload?.operation:request?.operation;
   if(target==="mixed-family-pull"&&(familyPull!==true||trainingConfirmationEnabled!==true||mixedInitialReadEnabled!==true))return reply(409);
   if(["mixed-journal-export","mixed-journal-export-preview"].includes(target)&&(combinedExport!==true||trainingConfirmationEnabled!==true||mixedInitialReadEnabled!==true))return reply(409);
   const result=await service(await sha(token),body);
   if(target==="mixed-journal-export-preview"){
    if(pull||!exact(request,["operation","account","explicitTraining","explicitNutrition"])||request.explicitTraining!==true||request.explicitNutrition!==true||!uid(request.account)||!exact(result,["status","account","archiveDigest","identityRevision","consentRevision","epoch","revision","digest","version","journalDigest","releaseAdmission"])||result.status!=="mixed-journal-export-preview-ready"||result.account!==request.account||result.releaseAdmission!==false||![result.archiveDigest,result.digest,result.journalDigest].every(digest)||![result.identityRevision,result.consentRevision,result.epoch,result.revision,result.version].every(uint)||result.revision<2||result.version>1000)return reply(409);
    return reply(200,result);
   }
   if(target==="mixed-journal-export"){
    if(pull){
     if(!exact(result,["status","archiveDigest","identityRevision","consentRevision","epoch","confirmation","releaseAdmission"])||
      result.status!=="mixed-journal-export-ready"||result.releaseAdmission!==false||!digest(result.archiveDigest)||!digest(result.confirmation)||
      ![result.identityRevision,result.consentRevision,result.epoch].every(uint))return reply(409);
     return reply(200,result);
    }
    if(!exact(result,["status","body","archiveDigest","releaseAdmission"])||result.status!=="mixed-journal-export-delivery-ready"||result.releaseAdmission!==false||
     typeof result.body!=="string"||new TextEncoder().encode(result.body).length>7000000||!digest(result.archiveDigest)||result.archiveDigest!==request.archiveDigest||await sha(result.body)!==result.archiveDigest)return reply(409);
    const archive=strict(result.body);
    if(!exact(archive,["schema","mixedRevision","mixedDigest","rows","journal"])||archive.schema!=="bfit-current-mixed-journal-export-v1"||
     !uint(archive.mixedRevision)||archive.mixedRevision<2||!digest(archive.mixedDigest)||!Array.isArray(archive.rows)||
     await sha(JSON.stringify(archive.rows))!==archive.mixedDigest||!exact(archive.journal,["scope","version","journalDigest","commands"])||
     !uint(archive.journal.version)||archive.journal.version>1000||!Array.isArray(archive.journal.commands)||archive.journal.commands.length!==archive.journal.version||
     await sha(JSON.stringify([archive.journal.scope,archive.journal.commands]))!==archive.journal.journalDigest)return reply(409);
    return new Response(result.body,{headers:{...HEADERS,"content-disposition":'attachment; filename="bfit-current-training-journal.json"'}});
   }
   if(target==="mixed-family-pull"){
    const meta=["revision","digest","eventRevision","afterDigest","identityRevision","consentRevision","epoch"];
    if(!exact(result,["status",...meta,"releaseAdmission",...pull?["confirmation"]:["subject","account","key","sourceRevision","sourceDigest","entry"]])||
       result.releaseAdmission!==false||!digest(result.digest)||!digest(result.afterDigest)||
       ![result.revision,result.eventRevision,result.identityRevision,result.consentRevision,result.epoch].every(uint)||
       result.eventRevision<2||result.eventRevision>result.revision||result.identityRevision<1||result.epoch<1||
       (pull?result.status!=="family-pull-ready"||!digest(result.confirmation):
        result.status!=="family-entry-verified"||!uid(result.subject)||result.subject===result.account||!uid(result.account)||
        ["account","key","sourceRevision","sourceDigest",...meta].some(k=>result[k]!==request[k])||
        !exact(result.entry,["key","raw"])||result.entry.key!==request.key||typeof result.entry.raw!=="string"||
        new TextEncoder().encode(JSON.stringify(result.entry)).length>32000||await sha(result.entry.raw)!==result.afterDigest))return reply(409);
    return reply(200,result);
   }
   if(target==="mixed-workout-pull"||target==="mixed-diary-pull"){
    const strength=target==="mixed-workout-pull";
    const meta=["revision","digest","afterDigest","identityRevision","consentRevision","epoch"];
    if((strength?workoutPull:diaryPull)!==true||trainingConfirmationEnabled!==true||mixedInitialReadEnabled!==true||
       !exact(result,["status",...meta,"releaseAdmission",...pull?["confirmation"]:["subject","account","beforeDigest","entry"]])||
       result.releaseAdmission!==false||!digest(result.digest)||!digest(result.afterDigest)||
       ![result.revision,result.identityRevision,result.consentRevision,result.epoch].every(uint)||result.revision<2||
       (pull?result.status!==(strength?"workout-pull-ready":"diary-pull-ready")||!digest(result.confirmation):
        result.status!==(strength?"workout-entry-verified":"diary-entry-verified")||!uid(result.subject)||!uid(result.account)||result.account!==request.account||
        result.beforeDigest!==request.beforeDigest||!digest(result.beforeDigest)||meta.some(k=>result[k]!==request[k])||
        !result.entry||new TextEncoder().encode(JSON.stringify(result.entry)).length>32000))return reply(409);
    return reply(200,result);
   }
   if(["mixed-diary-receipt","current-mixed-diary-head","mixed-family-receipt","current-mixed-family-head","mixed-workout-receipt","current-mixed-workout-head"].includes(request?.operation)){
    const workout=request.operation.includes("-workout-"),family=request.operation.includes("-family-"),receiptOp=workout?"mixed-workout-receipt":family?"mixed-family-receipt":"mixed-diary-receipt";
    const receipt=request.operation===receiptOp;
    if((workout?workoutRead:family?familyRead:diaryRead)!==true||!exact(request,["operation","account","request","baseRevision","baseDigest","sourceDigest","nextDigest"])||
       !uid(request.account)||!uid(request.request)||!uint(request.baseRevision)||request.baseRevision<1||request.baseRevision>1024||
       !digest(request.baseDigest)||!digest(request.sourceDigest)||!digest(request.nextDigest)||
       !exact(result,["status","operation","account","request","sourceDigest","revision","digest","releaseAdmission",...receipt?[]:["subject"]])||
       result.status!==(receipt?"receipt-verified":workout?"mixed-workout-head-verified":family?"mixed-family-head-verified":"mixed-diary-head-verified")||result.operation!==receiptOp||
       result.account!==request.account||result.request!==request.request||result.sourceDigest!==request.sourceDigest||
       result.revision!==request.baseRevision+1||result.digest!==request.nextDigest||result.releaseAdmission!==false||
       (!receipt&&(!uid(result.subject)||result.subject===result.account)))return reply(409);
    return reply(200,result);
   }
   if(["review-mixed-initial","review-mixed-diary","review-mixed-family","review-mixed-workout"].includes(request?.operation)){
    const recurring=request.operation!=="review-mixed-initial";
    if(recurring&&((request.operation==="review-mixed-workout"?workoutWrite:request.operation==="review-mixed-family"?familyWrite:diaryWrite)!==true||!uint(result?.baseRevision)||result.baseRevision<1||result.baseRevision>1024||
       !digest(result.baseDigest)||result.baseDigest===result.nextDigest))return reply(409);
    if(trainingConfirmationEnabled!==true||mixedInitialReadEnabled!==true||
       !exact(request,["operation","account","sourceRevision","sourceDigest","explicitTraining","explicitNutrition","source"])||
       request.explicitTraining!==true||request.explicitNutrition!==true||
       !exact(result,["status","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","releaseAdmission",...recurring?["baseRevision","baseDigest"]:[]])||
       result.status!=="mixed-review-ready"||result.releaseAdmission!==false||result.account!==request.account||
       !uid(result.account)||!uid(result.request)||result.sourceRevision!==request.sourceRevision||
       ![result.identityRevision,result.consentRevision,result.epoch,result.sourceRevision].every(uint)||
       result.sourceDigest!==request.sourceDigest||!digest(result.sourceDigest)||!digest(result.nextDigest))return reply(409);
    return reply(200,result);
   }
   if(mixed){
    const receipt=request.operation==="mixed-initial-receipt";
    const keys=["status","operation","account","request","sourceDigest","revision","digest","releaseAdmission",...receipt?[]:["subject"]];
    if(!exact(result,keys)||result.status!==(receipt?"receipt-verified":"mixed-initial-head-verified")||
       result.operation!=="mixed-initial-receipt"||result.account!==request.account||result.request!==request.request||
       result.sourceDigest!==request.sourceDigest||result.revision!==1||result.digest!==request.nextDigest||result.releaseAdmission!==false||
       (!receipt&&(!uid(result.subject)||result.subject===result.account)))return reply(409);
    return reply(200,result);
   }
   if(result?.operation==="mixed-initial-receipt"||result?.status==="mixed-initial-head-verified")return reply(409);
   if(result?.status==="current-export-delivery-ready"){
    if(partitionExportEnabled!==true||strict(body)?.operation!=="current-training-export"||
       !exact(result,["status","contentType","contentDisposition","cacheControl","body","archiveDigest","historyComplete","restoreAuthorized","releaseAdmission"])||
       result.historyComplete!==false||result.restoreAuthorized!==false||result.releaseAdmission!==false||
       typeof result.body!=="string"||new TextEncoder().encode(result.body).length>70000000||
       !digest(result.archiveDigest)||await sha(result.body)!==result.archiveDigest)return reply(409);
    const archive=JSON.parse(result.body);
    if(!exact(archive,["schema","revision","workouts","nutrition","habits"])||
       archive.schema!=="bfit-current-training-nutrition-export-v1"||!uint(archive.revision)||!Array.isArray(archive.workouts))return reply(409);
    return new Response(result.body,{headers:{...HEADERS,"content-disposition":'attachment; filename="bfit-training-export.json"'}});
   }
   if(request?.operation==="journal-read"||request?.operation==="journal-append"){
    const read=request.operation==="journal-read";
    if(journal!==true||!exact(result,["status","version","journalDigest","releaseAdmission",...read?
     ["account","revision","digest","identityRevision","consentRevision","epoch","commands"]:[]])||
     result.releaseAdmission!==false||!uint(result.version)||result.version>1000||!digest(result.journalDigest)||
     (read?result.status!=="journal-verified"||!uid(result.account)||result.account!==request.account||
      !digest(result.digest)||![result.revision,result.identityRevision,result.consentRevision,result.epoch].every(uint)||
      !Array.isArray(result.commands)||result.commands.length!==result.version:result.status!=="journal-committed"))return reply(409);
    return reply(200,result);
   }
   if(result?.status==="confirmation-ready"){
    if(trainingConfirmationEnabled!==true||strict(body)?.operation!=="confirm-training"||
       !exact(result,["status","confirmation","releaseAdmission"])||!digest(result.confirmation)||result.releaseAdmission!==false)return reply(409);
    return reply(200,result);
   }
   if(result?.status==="current-head-verified"){
    if(headReadEnabled!==true||strict(body)?.operation!=="current-training-head"||
       !exact(result,["status","revision","digest","releaseAdmission"])||!uint(result.revision)||result.revision<1||
       !digest(result.digest)||result.releaseAdmission!==false)return reply(409);
    return reply(200,result);
   }
   return responseOk(result)?reply(200,result):reply(409);
  }catch{return reply(409);}
 };
}
