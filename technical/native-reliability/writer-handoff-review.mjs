// Review-only handoff evidence. Never grants production writes.
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const hash=(s,n)=>typeof s==="string"&&s.length===n&&/^[a-f0-9]+$/.test(s);
export const routes=Object.freeze(["first-push-up","first-pull-up","first-pistol-squat","first-5k"]);
export function reviewHandoff(candidate,evidence){
 const deny=reason=>({status:"blocked",reason,writeAuthorized:false,releaseAdmission:false});
 if(!exact(candidate,["commit","artifact","authority","legacyBaseline"])||!hash(candidate.commit,40)||!hash(candidate.artifact,64)||!hash(candidate.legacyBaseline,64)||candidate.authority!=="bfit-local-public-authority-v1")return deny("Invalid candidate");
 if(!exact(evidence,["routes","oldTab","offlineCache","migration","rollback"])||!Array.isArray(evidence.routes)||evidence.routes.length!==routes.length)return deny("Incomplete handoff");
 const seen=new Set();
 for(const r of evidence.routes){
  if(!exact(r,["route","commit","artifact","authority","mode","verified"])||!routes.includes(r.route)||seen.has(r.route)||r.commit!==candidate.commit||r.artifact!==candidate.artifact||r.authority!==candidate.authority||r.mode!=="canonical-only"||r.verified!==true)return deny("Unverified route");
  seen.add(r.route);
 }
 for(const [key,mode] of [["oldTab","no-independent-writes"],["offlineCache","legacy-writer-excluded"],["migration","history-and-holds-preserved"],["rollback","same-authority-or-readonly"]]){
  const v=evidence[key];
  if(!exact(v,["commit","artifact","baseline","mode","verified"])||v.commit!==candidate.commit||v.artifact!==candidate.artifact||v.baseline!==candidate.legacyBaseline||v.mode!==mode||v.verified!==true)return deny("Unverified "+key);
 }
 return {status:"ready-for-owner-review",writeAuthorized:false,releaseAdmission:false};
}
