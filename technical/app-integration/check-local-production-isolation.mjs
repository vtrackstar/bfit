import assert from "node:assert/strict";
import {productionBoundary,matchesProductionPage,inspectLegacyWriters,productionPreflight,createLegacyChangeGuard} from "./local-production-isolation.mjs";
const good={origin:productionBoundary.origin,pathname:productionBoundary.basePath+"index.html"};
const make=rows=>({get length(){return rows.length},key:i=>rows[i]?.[0]??null,getItem:k=>rows.find(r=>r[0]===k)?.[1]??null});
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
const extras=["bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-glutes-v1","bfit-weekend-warrior-v1","bfit-50plus-v1","bfit-future-unclassified"];
const other=inspectLegacyWriters(make(extras.map(k=>[k,"{}"])));
ck(other.knownOther===5&&other.unclassified===1&&other.otherTrainingRecords===6,"other website writers counted");
for(const k of [...extras,"bfit-first-pushup-v1","bfit-safety-v1:hold:later","bfit-workout-v1:old"]){
 const values=[],g=createLegacyChangeGuard(make(values));
 ck(g.check().status==="unchanged-observation"&&!g.check().writeAuthorized,"baseline not admission");
 values.push([k,"{}"]);
 ck(g.check().status==="review-required","change before storage event "+k);
 values.pop();
 ck(g.check().status==="review-required","conflict latched after bytes revert");
}
const unchanged=[],eventGuard=createLegacyChangeGuard(make(unchanged));
ck(eventGuard.observe({key:"unrelated"}).status==="unchanged-observation","unrelated event");
ck(eventGuard.observe({key:"bfit-safety-v1:hold:later"}).status==="review-required","reverted event still latches");
ck(createLegacyChangeGuard(make([])).observe({key:null}).status==="review-required","clear storage latches");
ck(createLegacyChangeGuard({get length(){throw Error("denied")}}).check().status==="review-required","unavailable fails closed");
const legacyOnly=["foundation-prototype-v1","gamerGuideSkillTreeV2","bfit-ui","bfit-completed","bfit-session-notes","bfit-performance-v2"];
const legacyExtra=inspectLegacyWriters(make(legacyOnly.map(k=>[k,"{}"])));
ck(legacyExtra.knownOther===6&&legacyExtra.otherTrainingRecords===6&&legacyExtra.unclassified===0,"legacy-only evidence classified but not imported");
for(const k of legacyOnly){
 const values=[],guard=createLegacyChangeGuard(make(values));values.push([k,"{}"]);
 ck(guard.check().status==="review-required","legacy-only record changed "+k);
 ck(createLegacyChangeGuard(make([])).observe({key:k}).status==="review-required","legacy-only event "+k);
}
ck(productionPreflight({location:good,secureContext:true,storage:make(legacyOnly.map(k=>[k,"{}"]))}).writeAuthorized===false,"legacy-only evidence never admits writer");
console.log(JSON.stringify({checks,scope:"production isolation policy only",releaseAdmission:false}));
