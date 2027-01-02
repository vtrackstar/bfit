// Counts-only partial evidence. Never infer absence from unobserved categories.
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0,need=v=>{if(!v)throw Error("inventory held");};
const legacyKeys=["head","anchor","event","initial_receipt","customer_journal","erasure_receipt","restore_review","publicSnapshot"],providerKeys=["authUsers","authSessions","authIdentities","authRefreshTokens","credentials","browserBindings","confirmations"];
const holds=()=>({status:"review-required",deletionAuthorized:false,releaseAdmission:false});
export async function reviewPartialDeletionInventory({enabled=false,readCheckpoint,readInventory}={}){
 if(enabled!==true)return holds();
 try{
  need(typeof readCheckpoint==="function"&&typeof readInventory==="function");
  const read=async()=>structuredClone(await Promise.all([readCheckpoint(),readInventory()]));
  // Bind count-only observations to a session-clear checkpoint and the same deletion job.
  const [c,i]=await read();
  need(exact(c,["status","jobId","identityRevision","sessionClearAtObservation","counts","providerInventoryComplete","deletionAuthorized","releaseAdmission"])&&c.status==="deletion-review-checkpoint"&&uid(c.jobId)&&uint(c.identityRevision)&&c.identityRevision>=2&&c.sessionClearAtObservation===true&&exact(c.counts,["activeCredentials","authSessions","refreshableTokens","browserBindings","confirmations"])&&Object.values(c.counts).every(x=>x===0)&&c.providerInventoryComplete===false&&c.deletionAuthorized===false&&c.releaseAdmission===false);
  need(exact(i,["status","jobId","identityRevision","legacy","scoped","provider","providerInventoryComplete","deletionAuthorized","releaseAdmission"])&&i.status==="post-logout-inventory-reviewed"&&i.jobId===c.jobId&&i.identityRevision===c.identityRevision&&i.providerInventoryComplete===false&&i.deletionAuthorized===false&&i.releaseAdmission===false);
  need(exact(i.legacy,legacyKeys)&&Object.values(i.legacy).every(uint)&&exact(i.provider,providerKeys)&&Object.values(i.provider).every(uint)&&exact(i.scoped,["training","nutrition"]));
  for(const x of Object.values(i.scoped))need(exact(x,["consent","initial","events"])&&Object.values(x).every(uint));
  // The inventory must still agree with the checkpoint's session and browser clearance evidence.
  need(i.provider.authSessions===0&&i.provider.browserBindings===0&&i.provider.confirmations===0);
  // Reject changing evidence rather than treating a moving inventory as a complete snapshot.
  need(canonicalJson([c,i])===canonicalJson(await read()));
  // Hash the observed count evidence without returning underlying private records.
  const digest=await sha256(["bfit-partial-deletion-inventory-v1",c,i]);
  // Explicitly list unverified categories; an observed zero cannot establish absence elsewhere.
  return {status:"partial-inventory-reviewed",jobId:c.jobId,identityRevision:c.identityRevision,evidenceDigest:digest,observed:{legacy:i.legacy,scoped:i.scoped,provider:i.provider},unverified:["importedHistory","importedSources","providerAudit","providerStorage","billing","backups","localDevice","unboundFlows","retentionDispositions"],providerInventoryComplete:false,deletionAuthorized:false,releaseAdmission:false};
 }catch{return holds();}
}
