// Private review-only customer source candidate. Does not authenticate or write.
// The caller must supply the sealed native validator and trusted server clock.
// Source observations are submitted data, not proof of device provenance.
import {nativeKeys} from "../app-integration/connected-family-coverage.mjs";
import {describeConnectedNativeEvidence} from "../app-integration/connected-native-family-report.mjs";
const keys=new Set(nativeKeys),enc=new TextEncoder();
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const deny=()=>({status:"review-required",uploadAuthorized:false,restoreAuthorized:false,releaseAdmission:false});
const order=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
export async function reviewCustomerNativeSource({subject,snapshot,reviewNative}={}){
 try{
  if(!uuid(subject)||typeof reviewNative!=="function"||!exact(snapshot,["schema","revision","quarantined","rows"]))return deny();
  const s=structuredClone(snapshot);
  if(s.schema!==1||!uint(s.revision)||s.revision<1||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>10000||enc.encode(JSON.stringify(s)).length>8000000)return deny();
  const native=[],seen=new Set(),revisions=new Set();let baseline=0,receipts=0;
  const empty=await hash("[]");
  for(const row of s.rows){
   if(!Array.isArray(row)||row.length!==2||typeof row[0]!=="string"||typeof row[1]!=="string"||seen.has(row[0]))return deny();
   const [k,raw]=row;seen.add(k);
   if(keys.has(k)){native.push(row);continue;}
   if(k==="bfit-fixture-cutover-baseline-v1"){
    const v=JSON.parse(raw);if(!exact(v,["version","sha256"])||v.version!==1||v.sha256!==empty)return deny();baseline++;continue;
   }
   if(k.startsWith("bfit-fixture-receipt:")){
    const id=k.slice("bfit-fixture-receipt:".length),v=JSON.parse(raw);
    if(!uuid(id)||!exact(v,["id","action","revision"])||v.id!==id||typeof v.action!=="string"||v.action.length>32000||!uint(v.revision)||v.revision<1||v.revision>s.revision||revisions.has(v.revision))return deny();
    revisions.add(v.revision);receipts++;continue;
   }
   // Safety rows, active attempts, legacy/unknown rows are never dropped.
   return deny();
  }
  if(baseline!==1||native.length<1||native.length>9)return deny();
  const full=await reviewNative(structuredClone(s));
  const report=describeConnectedNativeEvidence(s,full?.native,full?.routines);
  if(report.attempt!=="absent"||report.safetyRows!==0||!report.families.every(f=>!f.recoveryRequired&&(f.present?f.status===(f.validator==="native-recovery"?"native-valid":"semantic-checks-passed"):f.status==="absent")))return deny();
  const rows=native.sort(order),raw=JSON.stringify(rows);
  if(enc.encode(raw).length>262144)return deny();
  // All local metadata remains in the source, included in its digest. Only
  // native rows enter the candidate. No missing family is synthesized.
  return {status:"source-subset-reviewed",subject,sourceRevision:s.revision,sourceDigest:await hash(JSON.stringify({schema:1,revision:s.revision,quarantined:false,rows:s.rows.slice().sort(order)})),nextRaw:raw,nextDigest:await hash(raw),recordCount:rows.length,retainedLocal:{baseline,receipts},uploadAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 }catch{return deny();}
}
