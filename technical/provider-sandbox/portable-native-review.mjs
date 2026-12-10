// Private read-only native semantic adapter. It never authenticates a caller,
// issues an authorization, changes history, or supplies training authority.
import {reviewNativeSnapshot} from "./app/native-recovery-review.mjs";
import {reviewRoutineSemantics} from "./app/routine-record-review.mjs";
import {describeConnectedNativeEvidence} from "./connected-native-family-report.mjs";
import {nativeKeys} from "./connected-family-coverage.mjs";
export function reviewNativeRows(rows,revision){
 try{
  if(!Number.isSafeInteger(revision)||revision<1||!Array.isArray(rows)||rows.length!==9)return false;
  const expected=[...nativeKeys].sort();
  if(!rows.every((r,i)=>Array.isArray(r)&&r.length===2&&r[0]===expected[i]&&typeof r[1]==="string"))return false;
  if(new TextEncoder().encode(JSON.stringify(rows)).length>262144)return false;
  const s={schema:1,revision,quarantined:false,rows:structuredClone(rows)};
  const report=describeConnectedNativeEvidence(s,reviewNativeSnapshot(s),reviewRoutineSemantics(s));
  return report.attempt==="absent"&&report.safetyRows===0&&report.families.length===9&&report.families.every(f=>f.present&&!f.recoveryRequired&&f.status===(f.validator==="native-recovery"?"native-valid":"semantic-checks-passed"));
 }catch{return false;}
}
