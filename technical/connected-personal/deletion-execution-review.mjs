// Read-only execution preparation. Trusted readers only; no erasure adapter.
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const same=(a,b)=>canonicalJson(a)===canonicalJson(b),need=v=>{if(!v)throw Error("deletion review held");};
const flags=()=>({deletionAuthorized:false,releaseAdmission:false}),hold=()=>({status:"review-required",...flags()});
const sessionKeys=["activeCredentials","authSessions","refreshableTokens","browserBindings","confirmations"];
// Every category requires a disposition, not a blanket claim of deletion.
// Actual provider/financial retention authority must supply independent proof.
export const DELETION_CATEGORIES=Object.freeze(["training","nutrition","legacySnapshots","syncReceipts","accountIdentity","providerIdentity","providerAudit","providerStorage","billing","backups","localDevice","unboundFlows"]);
export async function prepareDeletionExecutionReview({enabled=false,readCheckpoint,readInventory,readRetention,readGate}={}){
 if(enabled!==true)return hold();
 try{
  need([readCheckpoint,readInventory,readRetention,readGate].every(v=>typeof v==="function"));
  const read=async()=>structuredClone(await Promise.all([readCheckpoint(),readInventory(),readRetention(),readGate()]));
  const [c,i,r,g]=await read();
  need(exact(c,["status","jobId","identityRevision","sessionClearAtObservation","counts","providerInventoryComplete","deletionAuthorized","releaseAdmission"])&&c.status==="deletion-review-checkpoint"&&uid(c.jobId)&&uint(c.identityRevision)&&c.identityRevision>=2&&c.sessionClearAtObservation===true&&exact(c.counts,sessionKeys)&&sessionKeys.every(k=>c.counts[k]===0)&&c.providerInventoryComplete===false&&c.deletionAuthorized===false&&c.releaseAdmission===false);
  const bound=x=>x.jobId===c.jobId&&x.identityRevision===c.identityRevision;
  need(exact(i,["status","jobId","identityRevision","categories","inventoryDigest","releaseAdmission"])&&i.status==="inventory-reviewed"&&bound(i)&&hex(i.inventoryDigest)&&i.releaseAdmission===false&&exact(i.categories,DELETION_CATEGORIES));
  need(exact(r,["status","jobId","identityRevision","inventoryDigest","dispositions","policyDigest","releaseAdmission"])&&r.status==="retention-reviewed"&&bound(r)&&r.inventoryDigest===i.inventoryDigest&&hex(r.policyDigest)&&r.releaseAdmission===false&&exact(r.dispositions,DELETION_CATEGORIES));
  need(exact(g,["status","jobId","identityRevision","approvalDigest","releaseAdmission"])&&g.status==="review-gate-verified"&&bound(g)&&hex(g.approvalDigest)&&g.releaseAdmission===false);
  const pending=[],steps=[];
  // Fixed dependency order; local-device deletion is never a cloud operation.
  for(const k of DELETION_CATEGORIES){
   const row=i.categories[k],rule=r.dispositions[k];
   need(exact(row,["count","evidenceDigest"])&&uint(row.count)&&hex(row.evidenceDigest)&&exact(rule,["action","evidenceDigest"])&&["erase","retain","separate","unknown"].includes(rule.action)&&hex(rule.evidenceDigest));
   if(rule.action==="unknown")pending.push(k);
   if(k==="localDevice")need(rule.action==="separate");
   else if(rule.action==="erase")steps.push(k);
  }
  need(same([c,i,r,g],await read()));
  const digest=await sha256(["bfit-deletion-execution-review-v1",c,i,r,g]);
  return {status:pending.length?"deletion-review-incomplete":"deletion-execution-reviewed",jobId:c.jobId,identityRevision:c.identityRevision,reviewDigest:digest,pending,plannedCategories:steps,...flags()};
 }catch{return hold();}
}
