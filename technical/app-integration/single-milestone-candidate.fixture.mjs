// Diagnostic bridge for a single milestone change inside an otherwise exact
// nine-family account snapshot. Does not grant durable or release authority.
import {connectedMilestoneKeys,nativeKeys} from "./connected-family-coverage.mjs";
const deny=reason=>({status:"review-required",reason,uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false});
const allowed=new Set(nativeKeys),milestones=new Set(connectedMilestoneKeys);
function index(s,subject){
 if(!s||s.subject!==subject||s.quarantined!==false||!Number.isSafeInteger(s.revision)||s.revision<1||!Array.isArray(s.rows)||s.rows.length!==allowed.size)throw Error("Invalid account snapshot");
 const m=new Map();let size=0;
 for(const row of s.rows){
  if(!Array.isArray(row)||row.length!==2||!allowed.has(row[0])||m.has(row[0])||typeof row[1]!=="string")throw Error("Invalid native record");
  size+=row[0].length+row[1].length;if(size>8000000)throw Error("Snapshot limit");
  m.set(...row);
 }return m;
}
export async function reviewSingleMilestoneCandidate({base,local,remote,subject,reviewTransition,fictional=false}={}){
 try{
  if(fictional!==true||typeof subject!=="string"||!/^fixture-[a-z0-9-]{1,80}$/.test(subject)||typeof reviewTransition!=="function")return deny("Independent fictional transition evidence required");
  [base,local,remote]=structuredClone([base,local,remote]);
  const a=index(base,subject),b=index(local,subject),c=index(remote,subject);
  if(remote.revision!==base.revision||local.revision!==base.revision+1||[...a].some(([k,v])=>c.get(k)!==v))return deny("Account baseline changed");
  const changed=[...a.keys()].filter(k=>a.get(k)!==b.get(k));
  if(changed.length!==1||!milestones.has(changed[0]))return deny("Exactly one milestone change required");
  const key=changed[0];
  const proof=await reviewTransition({key,prior:a.get(key),next:b.get(key)});
  if(proof?.status!=="milestone-transition-reviewed"||proof.key!==key||proof.uploadAuthorized!==false||proof.applyAuthorized!==false||proof.trainingAuthorized!==false||proof.releaseAdmission!==false)return deny("Native transition not qualified");
  return {status:"single-milestone-candidate-reviewed",key,recordCount:b.size,rows:[...b].sort(([a],[b])=>a<b?-1:a>b?1:0),uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
 }catch{return deny("Invalid or unavailable milestone evidence");}
}
