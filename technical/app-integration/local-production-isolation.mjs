// Staged production boundary. Never opens a database, copies records, or authorizes training.
export const productionBoundary=Object.freeze({
 origin:"https://vtrackstar.github.io",basePath:"/bfit/app/",
 authorityDB:"bfit-local-public-authority-v1",
 draftDB:"bfit-local-public-unconfirmed-v1",
 timerLock:"bfit-local-public-5k-owner-v1",
 schemaVersion:1
});
const nativeKeys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
// All BFit-prefixed storage is observed, including new or unknown writers. Known
// non-integrated records are never copied into the four-guide authority.
const otherKnown=new Set(["bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-glutes-v1","bfit-weekend-warrior-v1","bfit-50plus-v1"]);
// Explicit legacy-only evidence. These are not admitted nine-routine rows.
// Preserve source and route to review; do not normalize/import or delete.
const legacyOnly=new Set(["foundation-prototype-v1","gamerGuideSkillTreeV2","bfit-ui","bfit-completed","bfit-session-notes","bfit-performance-v2"]);
const relevant=k=>/^bfit(?:[-.:_]|$)/i.test(k)||legacyOnly.has(k);
export function matchesProductionPage(loc,secure){
 if(secure!==true||loc?.origin!==productionBoundary.origin||typeof loc.pathname!=="string")return false;
 // Require an exact app path, not a sibling or encoded traversal path.
 const p=loc.pathname;
 return p.startsWith(productionBoundary.basePath)&&!/[\\%]/.test(p)&&!p.split("/").some(x=>x==="."||x==="..");
}
// Private in-memory capture, never return raw records in reports, write them to
// logs, or upload them. Double scan is an observation, not a transaction lock.
function capture(storage){
 const scan=()=>{
  const n=storage.length;if(!Number.isSafeInteger(n)||n<0||n>100000)throw Error("Storage unavailable");
  const seen=new Set(),rows=[];let size=0;
  for(let i=0;i<n;i++){
   const k=storage.key(i);if(typeof k!=="string"||seen.has(k))throw Error("Storage changed");seen.add(k);
   if(relevant(k)){const value=storage.getItem(k);if(typeof value!=="string"||value.length>8000000)throw Error("Record unavailable");
    size+=k.length+value.length;if(rows.length>=10000||size>8000000)throw Error("Legacy evidence limit");rows.push([k,value]);}
  }
  if(storage.length!==n)throw Error("Storage changed");
  return rows.sort(([a],[b])=>a.localeCompare(b));
 };
 const a=scan(),b=scan();if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Storage changed");
 return a;
}
// Diagnostic migration consumers may use exact captured bytes locally. Never
// expose this as a report, telemetry, upload, or production API.
export function captureLegacyMigrationRows(storage){
 if(globalThis.location?.origin!=="http://127.0.0.1:8765")throw Error("Diagnostic migration only");
 return capture(storage);
}
function counts(rows){
 const nativeRecords=rows.filter(([k])=>nativeKeys.has(k)).length,safetyRecords=rows.filter(([k])=>k.startsWith("bfit-safety-v1:")).length;
 const knownOther=rows.filter(([k])=>otherKnown.has(k)||legacyOnly.has(k)||k.startsWith("bfit-workout-v1:")||k.startsWith("bfit-paid-attempt-v1:")).length;
 return {status:rows.length?"legacy-evidence-present":"no-observed-legacy-evidence",nativeRecords,safetyRecords,otherTrainingRecords:rows.length-nativeRecords-safetyRecords,knownOther,unclassified:rows.length-nativeRecords-safetyRecords-knownOther,legacyWriterExclusionProven:false};
}
export function inspectLegacyWriters(storage){
 try{return counts(capture(storage));}catch{return {status:"unavailable",nativeRecords:0,safetyRecords:0,otherTrainingRecords:0,knownOther:0,unclassified:0,legacyWriterExclusionProven:false};}
}
// A persistent-in-session stop latch for cutover rehearsal. Events are hints;
// synchronous re-checks catch writes before an event arrives. Never auto-clear
// on an equal scan after a conflict, and never grant training/write permission.
export function createLegacyChangeGuard(storage){
 let baseline=null,reason=null;
 try{baseline=JSON.stringify(capture(storage));}catch{reason="Legacy records unavailable";}
 function result(){return {status:reason?"review-required":"unchanged-observation",reason,legacyWriterExclusionProven:false,trainingAuthorized:false,writeAuthorized:false,restoreAuthorized:false};}
 function check(){
  if(!reason){try{if(JSON.stringify(capture(storage))!==baseline)reason="Website records changed";}catch{reason="Legacy records unavailable";}}
  return result();
 }
 function observe(event){
  if(!reason&&(event?.key===null||typeof event?.key==="string"&&relevant(event.key)))reason="Website record change reported";
  return check();
 }
 return Object.freeze({check,observe});
}
export function productionPreflight({location,secureContext,storage}){
 const denied=reason=>({status:"blocked",reason,trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false});
 if(!matchesProductionPage(location,secureContext))return denied("Wrong production origin or app path");
 const legacy=inspectLegacyWriters(storage);
 // Even an empty scan cannot prove an older tab will not write later. Only a
 // separately reviewed website writer handoff can close that release gate.
 return {...denied(legacy.status==="unavailable"?"Legacy storage could not be checked":legacy.status==="legacy-evidence-present"?"Existing website records require reconciliation":"Legacy writer exclusion not established"),legacy,namespace:productionBoundary};
}
