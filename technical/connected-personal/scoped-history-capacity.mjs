// Read-only sizing for the existing disposable full-snapshot history format.
// These are candidate limits, not product quotas or physical database sizes.
import {reviewVerifiedScopedHistory} from "./scoped-history-review.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const MAX_BYTES=16777216,MAX_REVISIONS=64,MAX_SNAPSHOT=8000000;
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const hold=()=>({status:"review-required",uploadAuthorized:false,releaseAdmission:false});
export async function measureScopedHistoryCapacity({enabled=false,readHistory,proposedSnapshotBytes,...readers}={}){
 if(enabled!==true)return hold();
 try{
  if(typeof readHistory!=="function"||!Number.isSafeInteger(proposedSnapshotBytes)||proposedSnapshotBytes<1||proposedSnapshotBytes>MAX_SNAPSHOT)return hold();
  const chain=structuredClone(await readHistory());
  if(!Array.isArray(chain)||chain.length<1||chain.length>MAX_REVISIONS)return hold();
  const pinned=async()=>{const current=structuredClone(await readHistory());if(!same(chain,current))throw Error("history changed");return current;};
  const proof=await reviewVerifiedScopedHistory({...readers,enabled:true,readHistory:pinned});
  if(proof.status!=="history-reviewed"||proof.headRevision!==chain.length)return hold();
  const sizes=chain.map(v=>new TextEncoder().encode(v.raw).byteLength);
  const historyBytes=sizes.reduce((a,b)=>a+b,0),latestBytes=sizes.at(-1);
  if(historyBytes>MAX_BYTES||sizes.some(n=>n>MAX_SNAPSHOT)||!same(chain,await pinned()))return hold();
  const remainingBytes=MAX_BYTES-historyBytes,remainingRevisions=MAX_REVISIONS-chain.length;
  const possibleAdditionalSnapshots=Math.min(remainingRevisions,Math.floor(remainingBytes/proposedSnapshotBytes));
  const measurementDigest=await sha256(["bfit-scoped-capacity-v1",proof.proofDigest,sizes,proposedSnapshotBytes]);
  return {status:"capacity-measured",domain:readers.domain,historyRevision:chain.length,historyBytes,latestBytes,remainingBytes,remainingRevisions,proposedSnapshotBytes,possibleAdditionalSnapshots,proposedAppendFits:possibleAdditionalSnapshots>=1,measurementDigest,physicalStorageMeasured:false,uploadAuthorized:false,releaseAdmission:false};
 }catch{return hold();}
}
