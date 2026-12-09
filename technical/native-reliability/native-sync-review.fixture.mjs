// Diagnostic bridge to the same native recovery validators used for website migration.
// No writes, uploads, restoration or training authorization.
import {reviewBoundSync} from "../app-integration/training-sync-contract.mjs";
export async function reviewNativeSync(input,receipt,reviewNativeSnapshot){
 const deny=reason=>({status:"review-required",reason,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false});
 if(globalThis.location?.origin!=="http://127.0.0.1:8765"||typeof reviewNativeSnapshot!=="function")return deny("Diagnostic native review required");
 try{
  const copy=structuredClone(input),result=await reviewBoundSync(copy,receipt);
  if(result.status!=="candidate-for-native-review")return result;
  // Request-scoped only: exact ordered raw bytes AND revision must match.
  // No persistent cache, digest collision assumption or cross-account reuse.
  const reviewed=[];
  const review=s=>{
   const snapshot={schema:1,revision:s.revision,quarantined:false,rows:s.rows};
   const same=reviewed.find(({snapshot:p})=>p.revision===snapshot.revision&&p.rows.length===snapshot.rows.length&&p.rows.every(([k,v],i)=>k===snapshot.rows[i][0]&&v===snapshot.rows[i][1]));
   if(same)return same.report;
   const report=reviewNativeSnapshot(snapshot);
   reviewed.push({snapshot,report});return report;
  };
  const sources=[copy.base,copy.local,copy.remote].map(review);
  const candidate=review({revision:Math.max(copy.local.revision,copy.remote.revision),rows:result.rows});
  const reviews=[...sources,candidate];
  if(reviews.some(r=>!Array.isArray(r?.guides)||r.guides.length!==4||r.guides.some(g=>!["native-valid","absent"].includes(g.status)||!["held","no-recorded-hold"].includes(g.safety))||r.attempt==="invalid"))return deny("Native or safety evidence invalid");
  if(reviews.some(r=>r.attempt!=="absent"||r.guides.some(g=>g.interrupted||g.safety==="held")))return deny("Safety or interrupted workout requires review");
  // Preserve exact observed historical entries, not just their counts.
  // Use only known history paths; unsupported native formats fail closed.
  const history=(key,raw)=>{
   const v=JSON.parse(raw);
   if(key==="bfit-first-pushup-v1"||key==="bfit-first-pullup-v1")return v.history;
   if(key==="bfit-first-5k-dev-v1")return v.state?.history;
   // Pistol is handled separately using its existing journal replay and restore preview.
   return null;
  };
  const candidateRows=new Map(result.rows);
  for(const source of [copy.base,copy.local,copy.remote]){
   for(const [key,raw] of source.rows){
    const next=candidateRows.get(key);
    if(raw===next)continue;
    if(next===undefined)return deny("Confirmed record missing");
    if(key==="bfit-first-pistol-squat-v1"){
     const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
     const journal=globalThis.BFitPistolJournal;
     const old=journal?.decode(raw,today);
     if(!old?.ok||journal.previewRestore(old.journal,next,today)?.ok!==true)return deny("Observed Pistol journal changed; review required");
     continue;
    }
    const a=history(key,raw),b=history(key,next);
    if(!Array.isArray(a)||!Array.isArray(b)||a.length>b.length||!a.every((entry,i)=>JSON.stringify(entry)===JSON.stringify(b[i])))return deny("Observed workout history changed; review required");
   }
  }
  // This establishes preservation of observed entries only, not completeness
  // of historical data, identity, or permission to import.
  return {status:"native-evidence-reviewed",binding:result.binding,recordCount:result.recordCount,native:candidate,observedHistoryPreserved:true,historyPreservationProven:false,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false};
 }catch{return deny("Unable to review native synchronization evidence");}
}
