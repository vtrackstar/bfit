// Reopen a device's last applied cloud checkpoint from its existing atomic
// authority markers. Local edits after sync must not move the cloud baseline.
// These are local evidence, not authentication: the server independently
// checks the proposed revision/digest against the complete owned history.
import {inspectGuestAuthority} from "../../runtime/guest-record-authority.mjs";
import {assertDurableTrainingAttachment} from "./scoped-local-attachment.mjs";
import {assertDurableNutritionAttachment} from "./scoped-local-nutrition-attachment.mjs";
import {canonicalJson} from "../personal-migration/portable-migration.mjs";
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const need=v=>{if(!v)throw Error("device checkpoint held");};
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const trainingTag="bfit-scoped-local-apply-v1",nutritionTag="bfit-scoped-local-nutrition-apply-v1",prefix="bfit-fixture-receipt:";
export function createDurableDeviceCheckpointReader({enabled=false,indexedDBRef=globalThis.indexedDB,scope,readTrainingAttachment,readNutritionAttachment}={}){
 if(enabled!==true)return async()=>null;
 if(!indexedDBRef||scope?.status!=="scope-verified"||!uuid(scope.accountId)||!uuid(scope.subject)||scope.accountId===scope.subject||!integer(scope.identityRevision)||scope.identityRevision<1||scope.releaseAdmission!==false||![readTrainingAttachment,readNutritionAttachment].every(v=>typeof v==="function"))throw Error("verified device configuration required");
 scope=structuredClone(scope);
 return async domain=>{
  try{
   need(["training","nutrition"].includes(domain));const food=domain==="nutrition",read=food?readNutritionAttachment:readTrainingAttachment;
   const a=structuredClone(await read());
   need(a?.status===(food?"nutrition-attachment-verified":"local-attachment-verified")&&a.accountId===scope.accountId&&a.subject===scope.subject&&a.identityRevision===scope.identityRevision&&a.backupVerified===true&&a.releaseAdmission===false);
   const o=await inspectGuestAuthority(indexedDBRef);need(o.status==="ready");const s=o.snapshot;
   (food?assertDurableNutritionAttachment:assertDurableTrainingAttachment)(s,a);
   const initial=JSON.parse(a.action);need(initial[0]===(food?"bfit-scoped-nutrition-attachment-v1":"bfit-scoped-attachment-v1")&&hex(initial[8]));
   let revision=1,digest=initial[8],lastLocal=a.attachmentRevision,epoch=1;
   const markers=[];
   for(const [key,value] of s.rows){
    if(!key.startsWith(prefix))continue;
    const row=JSON.parse(value);let m;
    try{m=JSON.parse(row.action);}catch{need(!row.action.includes(trainingTag)&&!row.action.includes(nutritionTag));continue;}
    if(!Array.isArray(m)||![trainingTag,nutritionTag].includes(m[0]))continue;
    need((m.length===10||m.length===11)&&m[1]===scope.accountId&&m[2]===scope.subject&&uuid(m[3])&&key===prefix+m[3]&&row.id===m[3]&&m[4]===scope.identityRevision&&integer(m[5])&&integer(m[6])&&m[6]>=1&&integer(m[7])&&m[7]>=2&&m[7]<=64&&hex(m[8])&&hex(m[9])&&integer(row.revision)&&row.revision<=s.revision&&(m.length===10||integer(m[10])&&m[10]>=3&&m[10]%2===1));
    if(m[0]===(food?nutritionTag:trainingTag))markers.push({local:row.revision,revision:m[7],digest:m[8],epoch:m[10]??1});
   }
   markers.sort((a,b)=>a.local-b.local);
   for(const m of markers){need(m.local>lastLocal&&m.revision>revision&&m.epoch>=epoch);lastLocal=m.local;revision=m.revision;digest=m.digest;epoch=m.epoch;}
   const after=await inspectGuestAuthority(indexedDBRef);
   need(after.status==="ready"&&same(s,after.snapshot)&&same(a,await read()));
   return {accountId:scope.accountId,subject:scope.subject,domain,revision,digest};
  }catch{return null;}
 };
}
