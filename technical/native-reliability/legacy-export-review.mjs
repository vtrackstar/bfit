// Private legacy website export rehearsal. No storage writes, networking or active restore.
// Selected source records preserve raw strings; unsupported records stay at source.
const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
const legacyOnly=new Set(["foundation-prototype-v1","gamerGuideSkillTreeV2","bfit-ui","bfit-completed","bfit-session-notes","bfit-performance-v2"]);
const relevant=k=>/^bfit(?:[-.:_]|$)/i.test(k)||legacyOnly.has(k);
const admitted=k=>keys.has(k)||k.startsWith("bfit-safety-v1:");
const sha=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,"0")).join("");
function scan(storage){
 const n=storage.length;if(!Number.isSafeInteger(n)||n<0||n>100000)throw Error("Source unavailable");
 const rows=[],seen=new Set();let size=0;
 for(let i=0;i<n;i++){
  const k=storage.key(i);if(typeof k!=="string"||seen.has(k))throw Error("Source changed");seen.add(k);
  if(!relevant(k))continue;
  const v=storage.getItem(k);if(typeof v!=="string")throw Error("Source changed");
  size+=k.length+v.length;if(size>8000000||rows.length>=10000)throw Error("Source review limit");rows.push([k,v]);
 }
 if(storage.length!==n)throw Error("Source changed");
 return rows.sort(([a],[b])=>a<b?-1:a>b?1:0);
}
function capture(storage){const a=scan(storage),b=scan(storage);if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Source changed");return a;}
export function createLegacyExportReview(storage){
 let prepared=null,stopped=false;
 const deny=()=>({status:"review-required",trainingAuthorized:false,restoreAuthorized:false,completeHistoryProven:false,legacyWriterExclusionProven:false});
 const invalidate=()=>{stopped=true;prepared=null;return deny();};
 async function review(){
  prepared=null;stopped=false;
  try{
   const rows=capture(storage),raw=JSON.stringify(rows),digest=await sha(raw);
   if(stopped||JSON.stringify(capture(storage))!==raw)return invalidate();
   const selected=rows.filter(([k])=>admitted(k));
   const summary={status:selected.length?"export-review-ready":"no-supported-records",sourceDigest:digest,trainingRows:selected.filter(([k])=>keys.has(k)).length,safetyRows:selected.filter(([k])=>k.startsWith("bfit-safety-v1:")).length,legacyOnlyRows:rows.filter(([k])=>legacyOnly.has(k)).length,otherRows:rows.filter(([k])=>!admitted(k)&&!legacyOnly.has(k)).length,trainingAuthorized:false,restoreAuthorized:false,completeHistoryProven:false,legacyWriterExclusionProven:false};
   if(selected.length)prepared={raw,selected,summary};return summary;
  }catch{return invalidate();}
 }
 async function exportReviewed({confirmed=false,review:expected}={}){
  if(confirmed!==true||!prepared||stopped||JSON.stringify(expected)!==JSON.stringify(prepared.summary))throw Error("Review and explicit confirmation required");
  const p=prepared;prepared=null;
  if(JSON.stringify(capture(storage))!==p.raw)throw Error("Source changed; review again");
  // Existing canonical diagnostic envelope. Preserve legacy rows verbatim,
  // including malformed or held states; destination native review may reject.
  // Legacy source has no authoritative transactional revision or receipt history.
  const payload={kind:"bfit-local-fixture-evidence",version:1,trainingAuthorized:false,restoreAuthorized:false,snapshot:{schema:1,revision:0,quarantined:true,rows:p.selected}};
  const digest=await sha(JSON.stringify(payload)),raw=JSON.stringify({payload,sha256:digest});
  if(stopped||JSON.stringify(capture(storage))!==p.raw||new TextEncoder().encode(raw).length>32*1024*1024)throw Error("Source changed or export exceeds limit");
  return raw;
 }
 return Object.freeze({review,exportReviewed,observe(event){if(event?.key===null||typeof event?.key==="string"&&relevant(event.key))return invalidate();return {status:"no-relevant-event"};}});
}
