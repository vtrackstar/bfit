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
export const DELETION_CATEGORIES=Object.freeze(["training","nutrition","importedHistory","importedSources","legacySnapshots","syncReceipts","accountIdentity","providerIdentity","providerAudit","providerStorage","billing","backups","localDevice","unboundFlows"]);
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

// Independent, default-off retention schedule review. V1 remains a preliminary
// disposition review; it cannot establish retention deadlines or FK release.
// No policy duration is invented here; trusted approved policy and actual
// inventory readers must provide evidence. No scheduler or deletion authority.
export const RETENTION_CATEGORIES=Object.freeze([...DELETION_CATEGORIES,"retiredCredentials","deletionJobs","providerRefreshTokens","providerSessions","providerIdentities"]);
export async function reviewRetentionSchedule({enabled=false,readInventory,readPolicy,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return hold();
 try{
  need(typeof readInventory==="function"&&typeof readPolicy==="function"&&typeof clock==="function");
  const start=clock();need(uint(start)&&start>0);
  const read=async()=>structuredClone(await Promise.all([readInventory(),readPolicy()]));
  const [i,p]=await read();
  need(exact(i,["status","jobId","identityRevision","inventoryDigest","categories","releaseAdmission"])&&i.status==="retention-inventory-reviewed"&&uid(i.jobId)&&uint(i.identityRevision)&&i.identityRevision>=2&&hex(i.inventoryDigest)&&i.releaseAdmission===false&&exact(i.categories,RETENTION_CATEGORIES));
  need(exact(p,["status","jobId","identityRevision","inventoryDigest","policyDigest","approvalDigest","reviewedAt","validUntil","rules","releaseAdmission"])&&p.status==="retention-policy-approved"&&p.jobId===i.jobId&&p.identityRevision===i.identityRevision&&p.inventoryDigest===i.inventoryDigest&&hex(p.policyDigest)&&hex(p.approvalDigest)&&uint(p.reviewedAt)&&uint(p.validUntil)&&p.reviewedAt<=start&&start<p.validUntil&&p.releaseAdmission===false&&exact(p.rules,RETENTION_CATEGORIES));
  const pending=[],retained=[],erase=[],separate=[],dependencyHolds=[];
  for(const k of RETENTION_CATEGORIES){
   const item=i.categories[k],rule=p.rules[k];
   need(exact(item,["count","evidenceDigest","linkage"])&&uint(item.count)&&hex(item.evidenceDigest)&&["none","account","provider","both","unknown"].includes(item.linkage));
   need(exact(rule,["action","authorityDigest","evidenceDigest","reviewDue","retainUntil","minimizationDigest"])&&["erase","retain","separate","unknown"].includes(rule.action)&&hex(rule.authorityDigest)&&rule.evidenceDigest===item.evidenceDigest&&hex(rule.minimizationDigest));
   if(k==="localDevice")need(rule.action==="separate");else need(rule.action!=="separate");
   if(rule.action==="retain"){
    need(uint(rule.retainUntil)&&uint(rule.reviewDue)&&start<rule.reviewDue&&rule.reviewDue<=rule.retainUntil&&start<rule.retainUntil);
    retained.push({category:k,count:item.count,reviewDue:rule.reviewDue,retainUntil:rule.retainUntil,linkage:item.linkage});
   }else{
    need(rule.retainUntil===null&&rule.reviewDue===null);
    if(rule.action==="unknown")pending.push(k);
    if(rule.action==="erase")erase.push(k);
    if(rule.action==="separate")separate.push(k);
   }
   if(item.linkage==="unknown"&&item.count>0&&!pending.includes(k))pending.push(k);
  }
  // Conservative: retained linked rows can obstruct removal of identity,
  // even if the policy otherwise asks for erasure. Never guess FK detachment.
  for(const row of retained)if(row.count>0){
   if(erase.includes("accountIdentity")&&["account","both","unknown"].includes(row.linkage))dependencyHolds.push({category:row.category,blocks:"accountIdentity"});
   if(erase.includes("providerIdentity")&&["provider","both","unknown"].includes(row.linkage))dependencyHolds.push({category:row.category,blocks:"providerIdentity"});
  }
  if(erase.includes("providerIdentity")&&!erase.includes("accountIdentity")&&i.categories.accountIdentity.count>0)dependencyHolds.push({category:"accountIdentity",blocks:"providerIdentity"});
  need(same([i,p],await read()));const end=clock();need(uint(end)&&end>=start&&end<p.validUntil&&retained.every(x=>end<x.reviewDue&&end<x.retainUntil));
  const reviewDigest=await sha256(["bfit-retention-schedule-v1",i,p]);
  return {status:pending.length||dependencyHolds.length?"retention-review-incomplete":"retention-schedule-reviewed",jobId:i.jobId,identityRevision:i.identityRevision,reviewDigest,pending,retained,erase,separate,dependencyHolds,...flags()};
 }catch{return hold();}
}
