// Migration review only. Never creates a timer owner, modifies rows or admits training.
// A native-valid record is not necessarily a safe active import.
export function reviewImported5K(snapshot,native){
 const result=(status,reason)=>({status,reason,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false});
 try{
  if(snapshot?.schema!==1||!Array.isArray(snapshot.rows)||!Array.isArray(native?.guides))throw Error();
  const rows=new Map(snapshot.rows);
  if(rows.size!==snapshot.rows.length)throw Error();
  const key="bfit-first-5k-dev-v1",marker="bfit-fixture-5k-attempt";
  const g=native.guides.find(g=>g.guide==="first-5k");
  if(!g||native.guides.filter(g=>g.guide==="first-5k").length!==1)throw Error();
  if(!rows.has(key))return rows.has(marker)||g.status!=="absent"?result("blocked-invalid","orphan-or-mismatched-record"):result("absent","no-imported-5k");
  if(g.status!=="native-valid"||!["held","no-recorded-hold"].includes(g.safety)||native.attempt==="invalid")return result("blocked-invalid","native-or-safety-review-required");
  const v=JSON.parse(rows.get(key));
  if(v.version!==1||!v.state||!Object.hasOwn(v,"active")||!Object.hasOwn(v,"pending"))throw Error();
  if(g.interrupted!==Boolean(v.active||v.pending||v.state.paused))throw Error();
  if(rows.has(marker)&&(!v.active||native.attempt!=="needs-interruption-review"))return result("blocked-invalid","attempt-mismatch");
  if(!rows.has(marker)&&native.attempt!=="absent")throw Error();
  if(g.safety==="held"||v.state.paused)return result("archive-only","safety-review-required");
  if(v.active!==null||v.pending!==null||rows.has(marker))return result("archive-only","imported-attempt-or-pending-recovery");
  return result("review-only","no-unfinished-attempt; separate-authority-admission-required");
 }catch{return result("blocked-invalid","unavailable-or-inconsistent-evidence");}
}
