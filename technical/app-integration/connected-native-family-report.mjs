// Diagnostic report only; consume existing validators, never implement a parallel training engine.
import {nativeKeys,connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const guides=["first-push-up","first-pull-up","first-pistol-squat","first-5k"];
const enc=new TextEncoder();
export function describeConnectedNativeEvidence(snapshot, native, routines){
 if(!Array.isArray(snapshot?.rows)||snapshot.rows.length>10000||!Array.isArray(native?.guides)||!Array.isArray(routines?.records))throw Error("Review evidence unavailable");
 const rows=new Map();
 for(const pair of snapshot.rows){
  if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="string"||typeof pair[1]!=="string"||rows.has(pair[0]))throw Error("Invalid or duplicate observed row");
  rows.set(pair[0],pair[1]);
 }
 const index=(items,field,expected)=>{
  const m=new Map();
  for(const v of items){if(!expected.includes(v?.[field])||m.has(v[field]))throw Error("Unexpected or duplicate native review");m.set(v[field],v);}
  if(m.size!==expected.length)throw Error("Incomplete native review");return m;
 };
 const ms=index(native.guides,"guide",guides),rs=index(routines.records,"key",additionalNativeKeys);
 const families=nativeKeys.map(key=>{
  const raw=rows.get(key),present=raw!==undefined,position=connectedMilestoneKeys.indexOf(key),milestone=position>=0;
  const review=milestone?ms.get(guides[position]):rs.get(key),status=milestone?review.status:review.semanticStatus;
  if((status==="absent")===present)throw Error("Observed row and review disagree");
  const bytes=present?enc.encode(raw).byteLength:0;
  return {key,present,bytes,validator:milestone?"native-recovery":"routine-semantics",status,
   safety:milestone?review.safety:"shared-ledger-review-separate",
   recoveryRequired:milestone?review.interrupted===true||review.safety!=="no-recorded-hold":review.interrupted===true||review.recoveryRequired===true,
   admission:milestone?"four-family-diagnostic-only":"additional-family-blocked"};
 });
 const safetyRows=[...rows.keys()].filter(k=>k.startsWith("bfit-safety-v1:")).length;
 return {families,observedNativeBytes:families.reduce((sum,x)=>sum+x.bytes,0),safetyRows,attempt:native.attempt,completeHistoryProven:false,restoreAuthorized:false,uploadAuthorized:false,trainingAuthorized:false};
}
