// Deliberately lossy, non-premium silhouette. Derived only from recorded
// completion counts already eligible for Free use. Never accept a premium
// report/chart payload. Output contains no raw counts, time labels, IDs,
// timestamps, units, notes, exact ratios or hidden detailed SVG metadata.
// Privacy minimization, not a guarantee against all inference.
import {validCivilDay} from "./welcome-activity.mjs";
const DAY=86400000,BUCKETS=4,MAX=10000;
const unavailable=()=>Object.freeze({status:"insufficient-data",releaseAdmission:false});
function timestamp(value){
 if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value))return NaN;
 const n=Date.parse(value);return Number.isFinite(n)&&new Date(n).toISOString()===value?n:NaN;
}
export function buildOpaqueActivityPreview(readback,{endDay}={}){
 if(readback?.status!=="ready"||!Number.isSafeInteger(readback.revision)||readback.revision<0||!Array.isArray(readback.attempts)||readback.attempts.length>MAX||!validCivilDay(endDay))return unavailable();
 const end=Date.parse(endDay+"T00:00:00.000Z"),start=end-28*DAY;
 if(!Number.isFinite(start)||start<0)return unavailable();
 const groups=Array(BUCKETS).fill(0),dates=new Set(),seen=new Set();
 for(const a of readback.attempts){
  if(!a||typeof a.id!=="string"||!a.id||seen.has(a.id)||!["active","completed","completed-with-skips"].includes(a.status))return unavailable();
  seen.add(a.id);const begun=timestamp(a.startedAt);
  if(!Number.isFinite(begun))return unavailable();
  if(a.status==="active"){if(a.completedAt!==null)return unavailable();continue;}
  const ended=timestamp(a.completedAt);
  if(!Number.isFinite(ended)||ended<begun)return unavailable();
  if(ended<start||ended>=end)continue;
  groups[Math.floor((ended-start)/(7*DAY))]++;dates.add(Math.floor(ended/DAY));
 }
 // Require broadly distributed history. All sparse/missing states collapse
 // to one response. No fake silhouettes and no date range picker/oracle.
 if(dates.size<4||groups.filter(n=>n>0).length<3)return unavailable();
 // Coarse fixed categories only, not exact count or per-user normalized scale.
 // Use the same low silhouette for empty and one-completion windows.
 const bands=groups.map(n=>n<2?"low":n<5?"medium":"high");
 if(new Set(bands).size<2)return unavailable();
 return Object.freeze({status:"available",bands:Object.freeze(bands),releaseAdmission:false});
}
