// Read-only observed-source migration review. No write, import, proof of complete history or clearance.
export function captureSnapshotEvidence({storage,guide,sourceHash}){
 const keys={"first-push-up":"bfit-first-pushup-v1","first-pull-up":"bfit-first-pullup-v1"};
 const fail=reason=>({ok:false,reason,migrationAuthorized:false,trainingAuthorized:false});
 if(!Object.hasOwn(keys,guide)||!/^[a-f0-9]{40}$/.test(sourceHash||""))return fail("Unsupported source");
 function scan(){
  const raw=storage.getItem(keys[guide]);if(typeof raw!=="string"||raw.length>4000000)throw Error("Missing or oversized native snapshot");
  const state=JSON.parse(raw);if(!state||!Array.isArray(state.history))throw Error("Native snapshot needs review");
  const n=storage.length;if(!Number.isSafeInteger(n)||n<0||n>100000)throw Error("Storage unavailable");
  const rows=[],seen=new Set();
  for(let i=0;i<n;i++){const k=storage.key(i);if(typeof k!=="string"||seen.has(k))throw Error("Source changed");seen.add(k);if(k.startsWith("bfit-safety-v1:")){const v=storage.getItem(k);if(typeof v!=="string"||v.length>2000)throw Error("Safety evidence unavailable");rows.push([k,v]);}}
  if(storage.length!==n||storage.getItem(keys[guide])!==raw||rows.length>1000)throw Error("Source changed");
  rows.sort(([a],[b])=>a.localeCompare(b));return {raw,rows};
 }
 try{
  const first=scan(),second=scan();if(JSON.stringify(first)!==JSON.stringify(second))return fail("Source changed");
  return {ok:true,kind:"observed-snapshot-review",guide,sourceHash,raw:first.raw,safetyEvents:first.rows,completeHistoryProven:false,migrationAuthorized:false,trainingAuthorized:false};
 }catch(e){return fail(String(e));}
}
export function reviewMigrationEvidence({preview,current,destination,legacyWritersExcluded=false,nativeValidationVerified=false}){
 const fail=reason=>({ok:false,reason,migrationAuthorized:false,trainingAuthorized:false});
 if(!preview?.ok||!current?.ok||preview.kind!=="observed-snapshot-review"||JSON.stringify(preview)!==JSON.stringify(current))return fail("Review source again; exact bytes changed or unavailable");
 if(destination!=="verified-empty")return fail("Destination missing, conflicting or not independently verified");
 if(!legacyWritersExcluded||!nativeValidationVerified)return fail("Native validation and legacy writer exclusion required");
 // Even verified input is evidence only. Source provenance and actual migration policy remain outstanding.
 return {ok:true,reviewRequired:true,completeHistoryProven:false,migrationAuthorized:false,trainingAuthorized:false};
}
