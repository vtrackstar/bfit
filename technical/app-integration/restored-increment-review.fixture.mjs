// Local-only restored-source change review. The original cloud revision and
// the device transaction revision are different counters. Bind both exactly;
// never substitute a local revision for a server revision.
import {reviewFreshLocalSource} from "./fresh-local-source-review.fixture.mjs";
import {reviewSingleMilestoneCandidate} from "./single-milestone-candidate.fixture.mjs";
import {connectedMilestoneKeys} from "./connected-family-coverage.mjs";
import {describeConnectedNativeEvidence} from "./connected-native-family-report.mjs";
import {reviewNineFamilySync} from "./nine-family-sync-review.fixture.mjs";
import {nineSnapshotDigest} from "./nine-family-bound-consent.fixture.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,"0")).join("");
export async function reviewRestoredIncrement({observation,admission,base,remote,subject,reviewNative,resolveCheckpoint,reviewTransition,fictional=false}={}){
 try{
  if(fictional!==true||typeof reviewNative!=="function")return deny("Trusted fixture adapters required");
  [observation,admission,base,remote]=structuredClone([observation,admission,base,remote]);
  if(!exact(admission,["version","kind","releaseAdmission","destinationObservation","stageDigest","sourceDigest","recordCount","sourceRevision","activationDigest"])||admission.version!==1||admission.kind!=="restore-active-fixture"||admission.releaseAdmission!==false||admission.sourceRevision!==1||![admission.destinationObservation,admission.stageDigest,admission.sourceDigest,admission.activationDigest].every(hex)||admission.destinationObservation!==await digest([]))return deny("Restored admission required");
  const revision=base?.revision;
  if(!Number.isSafeInteger(revision)||revision<1||revision>=64||remote?.revision!==revision||base.subject!==subject||remote.subject!==subject||base.rows.length!==admission.recordCount)return deny("Cloud history changed");
  const baseDigest=await nineSnapshotDigest(base);
  if(await nineSnapshotDigest(remote)!==baseDigest)return deny("Cloud history changed");
  // Subsequent reviews require independently resolved committed checkpoint
  // evidence. Never treat a caller's proposed revision as a receipt.
  const checkpointKeys=["subject","revision","snapshotDigest","activationDigest","sourceRevision","sourceDigest","state"];
  let checkpoint=null;
  const readCheckpoint=async()=>{
   if(typeof resolveCheckpoint!=="function")throw Error("Trusted checkpoint required");
   const p=structuredClone(await resolveCheckpoint({subject,revision,activationDigest:admission.activationDigest}));
   if(!exact(p,checkpointKeys)||p.subject!==subject||p.revision!==revision||p.snapshotDigest!==baseDigest||p.activationDigest!==admission.activationDigest||p.state!=="committed"||!Number.isSafeInteger(p.sourceRevision)||p.sourceRevision<=1||!hex(p.sourceDigest))throw Error("Checkpoint mismatch");
   return p;
  };
  if(revision===1){if(baseDigest!==admission.sourceDigest)return deny("Original cloud history changed");}
  else checkpoint=await readCheckpoint();
  // Use the proven local source classifier only for row classification; it
  // cannot establish a restored device's provenance. That is checked above
  // against its native authority admission evidence and original cloud digest.
  const local=await reviewFreshLocalSource({observation,subject,reviewNative});
  if(local.status!=="local-candidate-reviewed"||local.sourceRevision<=(checkpoint?.sourceRevision??1)||local.candidate.rows.length!==base.rows.length)return deny("Local history requires review");
  // Normalized review revision represents one candidate transition from the
  // verified remote revision; original device revision remains bound below.
  const normalized={...local.candidate,revision:revision+1};
  const milestoneScopes={"bfit-first-pushup-v1":"restored-pushup-session-v1","bfit-first-pullup-v1":"restored-pullup-session-v1","bfit-first-pistol-squat-v1":"restored-pistol-journal-v1","bfit-first-5k-dev-v1":"restored-5k-finalized-session-v1"};
  const changes=normalized.rows.filter(([k,v])=>new Map(base.rows).get(k)!==v);
  if(changes.some(([k])=>connectedMilestoneKeys.includes(k))){
   if(changes.length!==1)return deny("Separate milestone review required");
   // Validate prior and current native evidence independently of transition proof.
   for(const s of [base,normalized]){
    const n=await reviewNative(structuredClone(s));
    const report=describeConnectedNativeEvidence(s,n?.native,n?.routines);
    if(report.attempt!=="absent"||report.safetyRows!==0||!report.families.every(f=>f.present&&!f.recoveryRequired&&["native-valid","semantic-checks-passed"].includes(f.status)))return deny("Native or safety review required");
   }
   const q=await reviewSingleMilestoneCandidate({base,local:normalized,remote,subject,reviewTransition,fictional:true});
   if(q.status!=="single-milestone-candidate-reviewed"||!Object.hasOwn(milestoneScopes,q.key))return deny("Independent milestone transition required");
   if(checkpoint&&JSON.stringify(await readCheckpoint())!==JSON.stringify(checkpoint))return deny("Checkpoint changed during review");
   return {status:"restored-increment-reviewed",binding:{subject,scope:milestoneScopes[q.key],baseRevision:revision,remoteRevision:revision,sourceRevision:local.sourceRevision,sourceDigest:local.sourceDigest,baseDigest,localDigest:await nineSnapshotDigest(normalized),candidateDigest:await digest({subject,rows:q.rows}),activationDigest:admission.activationDigest,recordCount:q.recordCount},rows:q.rows,...boundary};
  }
  const q=await reviewNineFamilySync({base,local:normalized,remote,expectedSubject:subject,consent:{subject,explicit:true,scope:"self-training-records"}},reviewNative);
  if(q.status!=="nine-family-candidate-reviewed"||q.recordCount!==base.rows.length)return deny("Native continuity requires review: "+(q.reason||"inventory mismatch"));
  if(JSON.stringify(q.rows)===JSON.stringify(base.rows))return deny("No changed native record");
  const changed=q.rows.filter(([k,v])=>new Map(base.rows).get(k)!==v).map(([k])=>k);
  // Match the durable server's narrow one-family append scopes.
  const scopes={"bfit.conditioning.public.v1":"restored-conditioning-outside-append-v1","bfit-50plus-v1":"restored-50plus-review-append-v1","bfit-glutes-v1":"restored-glutes-review-append-v1","bfit-weekend-warrior-v1":"restored-weekend-completed-append-v1","bfit-mobility-draft-v1":"restored-mobility-stable-practice-v1"};
  if(changed.length!==1||!Object.hasOwn(scopes,changed[0]))return deny("Separate change qualification required");
  const key=changed[0],scope=scopes[key];
  const old=JSON.parse(new Map(base.rows).get(key)),next=JSON.parse(new Map(q.rows).get(key));
  const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
  const canonical=v=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  if(key==="bfit.conditioning.public.v1"){
   const a=old.app.history.external,b=next.app.history.external;
   if(!Array.isArray(a)||!Array.isArray(b)||b.length!==a.length+1||!equal(b.slice(0,a.length),a)||!Number.isSafeInteger(old.app.revision)||old.app.revision<0||next.app.revision!==old.app.revision+1)return deny("Outside activity continuity required");
   next.app.history.external=a;next.app.revision=old.app.revision;
  }else if(key==="bfit-mobility-draft-v1"){
   if(!obj(old)||!obj(next)||old.version!==2||next.version!==2||old.safetyHold!==null||next.safetyHold!==null)return deny("Stable mobility routine required");
   const changes=[];
   for(const field of ["plan","archive"]){
    const a=old[field],b=next[field],seen=new Set(),entries=[];
    if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||a.length>200)return deny("Movement inventory changed");
    for(let i=0;i<a.length;i++){
     const x=a[i],y=b[i];
     if(!obj(x)||!obj(y)||typeof x.key!=="string"||!["left","right","both"].includes(x.side)||x.key!==y.key||x.side!==y.side)return deny("Movement identity changed");
     const id=JSON.stringify([x.key,x.side]);if(seen.has(id))return deny("Duplicate movement");seen.add(id);
     if(equal(x,y))continue;
     const h=x.history,j=y.history;
     if(!Array.isArray(h)||!Array.isArray(j)||j.length!==h.length+1||!equal(j.slice(0,-1),h))return deny("Exact prior mobility history required");
     const e=j.at(-1);
     if(!obj(e)||e.result!=="comfortable"||e.recovered!==false||typeof e.date!=="string"||e.level!==x.level||e.reps!==x.reps||x.paused!==false||y.paused!==false||e.interrupted)return deny("Stable comfortable practice required");
     y.history=h;if(!equal(x,y))return deny("Mobility progression requires separate review");
     entries.push([id,e]);
    }
    if(entries.length!==1)return deny("One mobility movement required");changes.push(entries[0]);
   }
   if(!equal(changes[0],changes[1]))return deny("Plan and archive must preserve the same practice");
  }else if(key==="bfit-weekend-warrior-v1"){
   if(!obj(old.logs)||!obj(next.logs))return deny("Native logs required");
   const added=Object.keys(next.logs).filter(k=>!Object.hasOwn(old.logs,k));
   if(added.length!==1||Object.keys(next.logs).length!==Object.keys(old.logs).length+1||!Object.entries(old.logs).every(([k,v])=>Object.hasOwn(next.logs,k)&&equal(next.logs[k],v))||!obj(next.logs[added[0]])||next.logs[added[0]].done!==true)return deny("One newly completed session required");
   next.logs=old.logs;
  }else{
   if(!obj(old.reviews)||!obj(next.reviews)||Object.keys(next.reviews).length!==Object.keys(old.reviews).length+1||!Object.entries(old.reviews).every(([k,v])=>Object.hasOwn(next.reviews,k)&&equal(next.reviews[k],v)))return deny("Exact prior check-ins required");
   next.reviews=old.reviews;
  }
  if(!equal(old,next))return deny("Other training state changed");
  if(checkpoint&&JSON.stringify(await readCheckpoint())!==JSON.stringify(checkpoint))return deny("Checkpoint changed during review");
  return {status:"restored-increment-reviewed",binding:{subject,scope,baseRevision:revision,remoteRevision:revision,sourceRevision:local.sourceRevision,sourceDigest:local.sourceDigest,baseDigest,localDigest:await nineSnapshotDigest(normalized),candidateDigest:await digest({subject,rows:q.rows}),activationDigest:admission.activationDigest,recordCount:q.recordCount},rows:q.rows,...boundary};
 }catch{return deny("Invalid or unavailable evidence");}
}
