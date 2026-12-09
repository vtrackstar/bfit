// Local-only restored-source change review. The original cloud revision and
// the device transaction revision are different counters. Bind both exactly;
// never substitute a local revision for a server revision.
import {reviewFreshLocalSource} from "./fresh-local-source-review.fixture.mjs";
import {reviewNineFamilySync} from "./nine-family-sync-review.fixture.mjs";
import {nineSnapshotDigest} from "./nine-family-bound-consent.fixture.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,"0")).join("");
export async function reviewRestoredIncrement({observation,admission,base,remote,subject,reviewNative,fictional=false}={}){
 try{
  if(fictional!==true||typeof reviewNative!=="function")return deny("Trusted fixture adapters required");
  [observation,admission,base,remote]=structuredClone([observation,admission,base,remote]);
  if(!exact(admission,["version","kind","releaseAdmission","destinationObservation","stageDigest","sourceDigest","recordCount","sourceRevision","activationDigest"])||admission.version!==1||admission.kind!=="restore-active-fixture"||admission.releaseAdmission!==false||admission.sourceRevision!==1||![admission.destinationObservation,admission.stageDigest,admission.sourceDigest,admission.activationDigest].every(hex)||admission.destinationObservation!==await digest([]))return deny("Restored admission required");
  if(base?.revision!==1||remote?.revision!==1||base.subject!==subject||remote.subject!==subject||await nineSnapshotDigest(base)!==admission.sourceDigest||await nineSnapshotDigest(remote)!==admission.sourceDigest||base.rows.length!==admission.recordCount)return deny("Cloud history changed");
  // Use the proven local source classifier only for row classification; it
  // cannot establish a restored device's provenance. That is checked above
  // against its native authority admission evidence and original cloud digest.
  const local=await reviewFreshLocalSource({observation,subject,reviewNative});
  if(local.status!=="local-candidate-reviewed"||local.sourceRevision<=1||local.candidate.rows.length!==base.rows.length)return deny("Local history requires review");
  // Normalized review revision represents one candidate transition from the
  // verified remote revision; original device revision remains bound below.
  const normalized={...local.candidate,revision:2};
  const q=await reviewNineFamilySync({base,local:normalized,remote,expectedSubject:subject,consent:{subject,explicit:true,scope:"self-training-records"}},reviewNative);
  if(q.status!=="nine-family-candidate-reviewed"||q.recordCount!==base.rows.length)return deny("Native continuity requires review: "+(q.reason||"inventory mismatch"));
  if(JSON.stringify(q.rows)===JSON.stringify(base.rows))return deny("No changed native record");
  const changed=q.rows.filter(([k,v])=>new Map(base.rows).get(k)!==v).map(([k])=>k);
  // Narrow first increment: only one Conditioning row, outside append only.
  if(changed.length!==1||changed[0]!=="bfit.conditioning.public.v1")return deny("Separate change qualification required");
  const old=JSON.parse(new Map(base.rows).get(changed[0])),next=JSON.parse(new Map(q.rows).get(changed[0]));
  const a=old.app.history.external,b=next.app.history.external;
  if(!Array.isArray(a)||!Array.isArray(b)||b.length!==a.length+1||JSON.stringify(b.slice(0,a.length))!==JSON.stringify(a)||JSON.stringify(old.app.history.logs)!==JSON.stringify(next.app.history.logs))return deny("Outside activity continuity required");
  return {status:"restored-increment-reviewed",binding:{subject,scope:"restored-conditioning-outside-append-v1",baseRevision:1,remoteRevision:1,sourceRevision:local.sourceRevision,sourceDigest:local.sourceDigest,baseDigest:admission.sourceDigest,localDigest:await nineSnapshotDigest(normalized),candidateDigest:await digest({subject,rows:q.rows}),activationDigest:admission.activationDigest,recordCount:q.recordCount},rows:q.rows,...boundary};
 }catch{return deny("Invalid or unavailable evidence");}
}
