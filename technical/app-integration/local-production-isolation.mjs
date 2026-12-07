// Staged production boundary. Never opens a database, copies records, or authorizes training.
export const productionBoundary=Object.freeze({
 origin:"https://vtrackstar.github.io",basePath:"/bfit/app/",
 authorityDB:"bfit-local-public-authority-v1",
 draftDB:"bfit-local-public-unconfirmed-v1",
 timerLock:"bfit-local-public-5k-owner-v1",
 schemaVersion:1
});
const nativeKeys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
const relevant=k=>nativeKeys.has(k)||k.startsWith("bfit-safety-v1:")||k.startsWith("bfit-workout-v1:")||k.startsWith("bfit-paid-attempt-v1:");
export function matchesProductionPage(loc,secure){
 if(secure!==true||loc?.origin!==productionBoundary.origin||typeof loc.pathname!=="string")return false;
 // Require an exact app path, not a sibling or encoded traversal path.
 const p=loc.pathname;
 return p.startsWith(productionBoundary.basePath)&&!/[\\%]/.test(p)&&!p.split("/").some(x=>x==="."||x==="..");
}
export function inspectLegacyWriters(storage){
 const unavailable=()=>({status:"unavailable",nativeRecords:0,safetyRecords:0,otherTrainingRecords:0,legacyWriterExclusionProven:false});
 try{
  const scan=()=>{
   const n=storage.length;if(!Number.isSafeInteger(n)||n<0||n>100000)throw Error("Storage unavailable");
   const seen=new Set(),rows=[];
   for(let i=0;i<n;i++){
    const k=storage.key(i);if(typeof k!=="string"||seen.has(k))throw Error("Storage changed");seen.add(k);
    if(relevant(k)){const value=storage.getItem(k);if(typeof value!=="string"||value.length>8000000)throw Error("Record unavailable");rows.push([k,value]);}
   }
   if(storage.length!==n)throw Error("Storage changed");
   return rows.sort(([a],[b])=>a.localeCompare(b));
  };
  const a=scan(),b=scan();if(JSON.stringify(a)!==JSON.stringify(b))return unavailable();
  const nativeRecords=a.filter(([k])=>nativeKeys.has(k)).length,safetyRecords=a.filter(([k])=>k.startsWith("bfit-safety-v1:")).length;
  return {status:a.length?"legacy-evidence-present":"no-observed-legacy-evidence",nativeRecords,safetyRecords,otherTrainingRecords:a.length-nativeRecords-safetyRecords,legacyWriterExclusionProven:false};
 }catch{return unavailable();}
}
export function productionPreflight({location,secureContext,storage}){
 const denied=reason=>({status:"blocked",reason,trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false});
 if(!matchesProductionPage(location,secureContext))return denied("Wrong production origin or app path");
 const legacy=inspectLegacyWriters(storage);
 // Even an empty scan cannot prove an older tab will not write later. Only a
 // separately reviewed website writer handoff can close that release gate.
 return {...denied(legacy.status==="unavailable"?"Legacy storage could not be checked":legacy.status==="legacy-evidence-present"?"Existing website records require reconciliation":"Legacy writer exclusion not established"),legacy,namespace:productionBoundary};
}
