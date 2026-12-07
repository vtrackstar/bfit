import assert from "node:assert/strict";
import {productionBoundary,matchesProductionPage,inspectLegacyWriters,productionPreflight} from "./local-production-isolation.mjs";
const good={origin:productionBoundary.origin,pathname:productionBoundary.basePath+"index.html"};
const make=rows=>({length:rows.length,key:i=>rows[i]?.[0]??null,getItem:k=>rows.find(r=>r[0]===k)?.[1]??null});
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
ck(matchesProductionPage(good,true),"exact app");
for(const p of ["/bfit/app","/bfit/app-other/index.html","/bfit/milestones/first-5k/","/bfit/app/../private","/bfit/app/%2e%2e/","/bfit/app/a\\b"])ck(!matchesProductionPage({...good,pathname:p},true),"path "+p);
ck(!matchesProductionPage(good,false),"secure");
ck(!matchesProductionPage({...good,origin:"http://127.0.0.1:8765"},true),"wrong origin");
const rows=[["bfit-first-pushup-v1","{}"],["bfit-safety-v1:hold:old","{}"],["bfit-workout-v1:old","{}"],["other","{}"]];
const r=inspectLegacyWriters(make(rows));
ck(r.status==="legacy-evidence-present"&&r.nativeRecords===1&&r.safetyRecords===1&&r.otherTrainingRecords===1,"legacy classification");
ck(inspectLegacyWriters(make([])).status==="no-observed-legacy-evidence","empty scan");
ck(inspectLegacyWriters({get length(){throw Error("denied")}}).status==="unavailable","denied");
ck(inspectLegacyWriters(make([["x","1"],["x","2"]])).status==="unavailable","duplicate");
let reads=0;
ck(inspectLegacyWriters({length:1,key:()=>rows[0][0],getItem:()=>String(++reads)}).status==="unavailable","changed");
for(const storage of [make(rows),make([]),{get length(){throw Error("denied")}}]){
 const r=productionPreflight({location:good,secureContext:true,storage});
 ck(r.status==="blocked"&&!r.writeAuthorized&&!r.trainingAuthorized&&!r.restoreAuthorized,"always blocked");
 ck(r.legacy.legacyWriterExclusionProven===false,"no inference");
}
ck(new Set([productionBoundary.authorityDB,productionBoundary.draftDB,productionBoundary.timerLock,"bfit-common-native-fixture-v1","bfit-fictional-action-recovery-v1","bfit-fictional-5k-page-owner-v1"]).size===6,"namespace distinct");
console.log(JSON.stringify({checks,scope:"production isolation policy only",releaseAdmission:false}));
