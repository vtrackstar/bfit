// Local diagnostic projection for the exact Release 2 fresh-start authority.
// No upload, apply, restore, migration or permission. Source remains intact.
import {nativeKeys} from "./connected-family-coverage.mjs";
import {describeConnectedNativeEvidence} from "./connected-native-family-report.mjs";
const keys=new Set(nativeKeys),enc=new TextEncoder(),LIMIT=8_000_000;
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const sha=async x=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(x))),b=>b.toString(16).padStart(2,"0")).join("");
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
export async function reviewFreshLocalSource({observation,subject,reviewNative}={}){
 try{
  if(!id(subject)||observation?.status!=="ready"||typeof reviewNative!=="function")return deny("Admitted local source required");
  const s=structuredClone(observation.snapshot);
  if(!exact(s,["schema","revision","quarantined","rows"])||s.schema!==1||!integer(s.revision)||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>10000)return deny("Source unavailable");
  const native=[],seen=new Set(),revisions=new Set();let baseline=0,receipts=0,size=0;
  const emptyDigest=await sha("[]");
  for(const p of s.rows){
   if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="string"||typeof p[1]!=="string"||p[1].length>LIMIT||seen.has(p[0]))return deny("Invalid source row");
   const [k,raw]=p;seen.add(k);size+=enc.encode(k).length+enc.encode(raw).length;if(size>LIMIT)return deny("Source byte limit");
   if(keys.has(k)){native.push([...p]);continue;}
   if(k==="bfit-fixture-cutover-baseline-v1"){
    const v=JSON.parse(raw);if(!exact(v,["version","sha256"])||v.version!==1||v.sha256!==emptyDigest)return deny("Fresh-start baseline requires review");
    baseline++;continue;
   }
   if(k.startsWith("bfit-fixture-receipt:")){
    const receiptId=k.slice("bfit-fixture-receipt:".length),v=JSON.parse(raw);
    if(!uuid(receiptId)||!exact(v,["id","action","revision"])||v.id!==receiptId||typeof v.action!=="string"||v.action.length>32000||!integer(v.revision)||v.revision<1||v.revision>s.revision||revisions.has(v.revision))return deny("Local transaction receipt requires review");
    revisions.add(v.revision);receipts++;continue;
   }
   // Any safety evidence, active timer, preference, paid or unknown metadata
   // needs a separate qualified policy. Never silently remove it.
   return deny("Local record requires separate review");
  }
  if(baseline!==1||!native.length)return deny("Fresh-start evidence required");
  const proof=await reviewNative(structuredClone(s));
  const report=describeConnectedNativeEvidence(s,proof?.native,proof?.routines);
  if(report.attempt!=="absent"||report.safetyRows!==0||report.families.some(f=>f.recoveryRequired||(f.present?f.status!==(f.validator==="native-recovery"?"native-valid":"semantic-checks-passed"):f.status!=="absent")))return deny("Native recovery or history review required");
  const sourceDigest=await sha(JSON.stringify({schema:1,revision:s.revision,quarantined:false,rows:s.rows.slice().sort(([a],[b])=>a<b?-1:a>b?1:0)}));
  // The candidate is local-only. The source digest commits to every original
  // row, including receipts. It is not a proof of provider identity.
  return {...boundary,status:"local-candidate-reviewed",sourceDigest,sourceRevision:s.revision,retainedLocal:{baseline,receipts},candidate:{subject,revision:s.revision,quarantined:false,rows:native.sort(([a],[b])=>a<b?-1:a>b?1:0)}};
 }catch{return deny("Local evidence invalid or unavailable");}
}
