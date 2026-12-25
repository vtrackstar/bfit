// Read-only initial Personal migration comparison. No upload, merge, writer,
// account attachment or receipt. Inputs must come from trusted local checkpoint
// and complete verified destination history adapters (not yet mounted).
import {validatePersonalProgramsRow,validatePersonalHistoryRow} from "../workout-import/personal-records.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const P="bfit-personal-programs-v1",H="bfit-personal-session-history-v1";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0,hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const flags=()=>({uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
function records(rows,personalOnly){
 if(!Array.isArray(rows)||rows.length>10000)throw Error("row count");
 const map=new Map();let size=0;
 for(const r of rows){if(!Array.isArray(r)||r.length!==2||typeof r[0]!=="string"||typeof r[1]!=="string"||map.has(r[0])||(personalOnly&&r[0]!==P&&r[0]!==H))throw Error("row shape");size+=r[0].length+r[1].length;if(size>8000000)throw Error("row limit");map.set(...r);}
 const p=validatePersonalProgramsRow(P,map.get(P)??'{"schema":1,"programs":[]}');
 const a=validatePersonalHistoryRow(H,map.get(H)??'{"schema":1,"attempts":[]}',p);
 return {programs:p.programs,attempts:a.attempts};
}
function compare(source,dest,programConflicts=null){
 const a=new Map(source.map(x=>[x.id,x])),b=new Map(dest.map(x=>[x.id,x]));
 const counts={new:0,identical:0,conflicting:0,destinationOnly:0,held:0},conflicts=new Set();
 for(const [id,v] of a){
  const old=b.get(id);
  if(programConflicts&&(programConflicts.has(v.programId)||v.status==="active")){counts.held++;continue;}
  if(!old)counts.new++;
  else if(canonicalJson(v)===canonicalJson(old))counts.identical++;
  else{counts.conflicting++;conflicts.add(id);}
 }
 for(const id of b.keys())if(!a.has(id))counts.destinationOnly++;
 return {counts,conflicts};
}
export async function reviewInitialPersonalTraining({enabled=false,readSource,validateSource,readDestination,readVerifiedReview}={}){
 if(enabled!==true)return hold();
 try{
  if(![readSource,validateSource,readDestination,readVerifiedReview].every(v=>typeof v==="function"))return hold();
  const review=structuredClone(await readVerifiedReview());
  if(!exact(review,["accountId","identityRevision","sourceRevision","sourceDigest","reviewDigest","checkpointDigest","trainingSelected"])||!uid(review.accountId)||!uint(review.identityRevision)||review.identityRevision<1||!uint(review.sourceRevision)||![review.sourceDigest,review.reviewDigest,review.checkpointDigest].every(hex)||review.trainingSelected!==true)return hold();
  const source=async()=>{const o=await readSource();if(o?.status!=="ready")throw Error("source unavailable");const s=structuredClone(o.snapshot);if(s?.schema!==1||s.quarantined!==false||s.revision!==review.sourceRevision||validateSource(s)!==s||await sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows]))!==review.sourceDigest)throw Error("source changed");return records(s.rows,false);};
  const dest=async()=>{const o=structuredClone(await readDestination());if(!exact(o,["status","accountId","identityRevision","revision","complete","rows"])||o.status!=="verified-personal-history"||o.accountId!==review.accountId||o.identityRevision!==review.identityRevision||!uint(o.revision)||o.complete!==true)throw Error("destination unavailable");return {data:records(o.rows,true),revision:o.revision,digest:await sha256(o)};};
  const s=await source(),a=await dest(),p=compare(s.programs,a.data.programs),v=compare(s.attempts,a.data.attempts,p.conflicts);
  const b=await dest();await source();
  if(a.revision!==b.revision||a.digest!==b.digest||canonicalJson(await readVerifiedReview())!==canonicalJson(review))return hold();
  const counts={programs:p.counts,attempts:v.counts};
  const status=p.counts.conflicting||v.counts.conflicting||v.counts.held?"conflicts-require-review":"personal-reconciliation-reviewed";
  return {status,counts,destinationRevision:a.revision,reviewDigest:await sha256(["bfit-initial-personal-review-v1",review,a.revision,a.digest,counts]),sourcePreserved:true,destinationPreserved:true,otherRecordFamilies:"not-reconciled",...flags()};
 }catch{return hold();}
}
