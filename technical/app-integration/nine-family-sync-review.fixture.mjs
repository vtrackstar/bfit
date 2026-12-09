// All-nine diagnostic reconciliation, separate from existing four-family transport.
// Never restores, uploads, changes safety or authorizes training. Inject trusted native review.
import {nativeKeys,additionalNativeKeys,connectedMilestoneKeys} from "./connected-family-coverage.mjs";
import {describeConnectedNativeEvidence} from "./connected-native-family-report.mjs";
import {reviewObservedRoutineContinuity} from "./connected-routine-continuity.mjs";
const keys=new Set(nativeKeys),routine=new Set(additionalNativeKeys);
const safety=k=>/^bfit-safety-v1:[a-z0-9:_-]{1,200}$/i.test(k);
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false,completeHistoryProven:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const subject=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
function read(s,owner){
 if(!exact(s,["subject","revision","quarantined","rows"])||s.subject!==owner||!Number.isSafeInteger(s.revision)||s.revision<0||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("Snapshot boundary");
 const map=new Map();let size=0;
 for(const p of s.rows){
  if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="string"||(!keys.has(p[0])&&!safety(p[0]))||typeof p[1]!=="string"||map.has(p[0]))throw Error("Unknown or duplicate record");
  size+=p[0].length+p[1].length;if(size>8000000)throw Error("Snapshot limit");
  const v=JSON.parse(p[1]);if(!v||typeof v!=="object"||Array.isArray(v)&&p[0]!=="bfit-mobility-draft-v1")throw Error("Record shape");
  map.set(...p);
 }
 return map;
}
const sorted=m=>[...m].sort(([a],[b])=>a<b?-1:a>b?1:0);
const same=(a,b)=>JSON.stringify(sorted(a))===JSON.stringify(sorted(b));
export async function reviewNineFamilySync(input,reviewNative){
 try{
  const q=structuredClone(input);
  if(!exact(q,["base","local","remote","consent","expectedSubject"])||!subject(q.expectedSubject)||!exact(q.consent,["subject","explicit","scope"])||q.consent.subject!==q.expectedSubject||q.consent.explicit!==true||q.consent.scope!=="self-training-records"||typeof reviewNative!=="function")return deny("Explicit matching fictional consent required");
  const [base,local,remote]=[q.base,q.local,q.remote].map(s=>read(s,q.expectedSubject));
  if(q.local.revision<q.base.revision||q.remote.revision<q.base.revision||q.local.revision===q.base.revision&&!same(local,base)||q.remote.revision===q.base.revision&&!same(remote,base))return deny("Stale or inconsistent revision");
  // Safety evidence, including any existing hold, must remain unchanged. No automatic clearance.
  for(const k of new Set([...base.keys(),...local.keys(),...remote.keys()]))if(safety(k)&&(base.get(k)!==local.get(k)||base.get(k)!==remote.get(k)))return deny("Safety evidence changed");
  const proposed=new Map();
  for(const k of new Set([...base.keys(),...local.keys(),...remote.keys()])){
   const old=base.get(k),a=local.get(k),b=remote.get(k);
   if(old!==undefined&&(a===undefined||b===undefined))return deny("Previously observed record missing");
   let v;if(a===b)v=a;else if(a===old)v=b;else if(b===old)v=a;else return deny("Concurrent record edits require review");
   if(v!==undefined)proposed.set(k,v);
  }
  const result={subject:q.expectedSubject,revision:Math.max(q.local.revision,q.remote.revision),quarantined:false,rows:sorted(proposed)};
  // Four milestones remain exact only in this candidate. Their existing transport
  // and per-family native history logic are deliberately not extended here.
  for(const k of connectedMilestoneKeys)if(base.get(k)!==proposed.get(k))return deny("Milestone change requires existing native history review");
  // New routine rows require separate native enrollment/initialization qualification.
  for(const k of additionalNativeKeys)if(!base.has(k)&&proposed.has(k))return deny("New routine requires initialization review");
  const continuity=reviewObservedRoutineContinuity(q.base,result);
  if(continuity.status!=="observed-continuity-only")return deny("Routine history requires review");
  // Validate each distinct observed snapshot, including baseline, not just selected result.
  const memo=new Map();
  async function review(s){
   const k=JSON.stringify(s.rows);
   if(!memo.has(k)){
    const native=await reviewNative(structuredClone(s));
    const report=describeConnectedNativeEvidence(s,native?.native,native?.routines);
    const valid=report.families.every(f=>!f.recoveryRequired&&(f.present?f.status===(routine.has(f.key)?"semantic-checks-passed":"native-valid"):f.status==="absent"));
    memo.set(k,valid&&report.attempt==="absent"&&report.safetyRows===0);
   }return memo.get(k);
  }
  for(const s of [q.base,q.local,q.remote,result])if(!await review(s))return deny("Native or safety review required");
  return {...boundary,status:"nine-family-candidate-reviewed",rows:result.rows,recordCount:result.rows.length,validatorCalls:memo.size};
 }catch{return deny("Invalid or unavailable evidence");}
}
