// Review-only nine-family consent binding; not transport, authorization, or durable receipt.
// Trusted injected adapters must supply current verified identity, receipt and native proof.
import {nativeKeys} from "./connected-family-coverage.mjs";
import {reviewNineFamilySync} from "./nine-family-sync-review.fixture.mjs";
const keys=new Set(nativeKeys),enc=new TextEncoder(),max=8_000_000;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const id=v=>typeof v==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(v),hex=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v),integer=v=>Number.isSafeInteger(v)&&v>=0;
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,"0")).join("");
const sorted=rows=>rows.slice().sort(([a],[b])=>a<b?-1:a>b?1:0);
function snapshot(s,subject){
 if(!exact(s,["subject","revision","quarantined","rows"])||s.subject!==subject||!integer(s.revision)||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>keys.size)throw Error("Native snapshot requires review");
 let bytes=0;const seen=new Set(),rows=[];
 for(const p of s.rows){
  if(!Array.isArray(p)||p.length!==2||!keys.has(p[0])||typeof p[1]!=="string"||seen.has(p[0])||p[1].length>max)throw Error("Unmapped or duplicate row");
  // Actual UTF-8 bytes, not JS code units. Unknown, safety and preference keys fail closed.
  bytes+=enc.encode(p[0]).length+enc.encode(p[1]).length;if(bytes>max)throw Error("Record byte limit");
  seen.add(p[0]);rows.push([p[0],p[1]]);
 }
 return {subject,revision:s.revision,quarantined:false,rows:sorted(rows)};
}
export async function nineSnapshotDigest(s){if(!id(s?.subject))throw Error("Invalid diagnostic subject");return digest(snapshot(s,s.subject));}
const identityKeys=["subject","tenant","epoch","verified","fresh"];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createBoundNineReview({observe,reviewNative,now=Date.now,maxAgeMs=120000}={}){
 if(typeof observe!=="function"||typeof reviewNative!=="function"||typeof now!=="function"||!integer(maxAgeMs)||maxAgeMs<1000||maxAgeMs>300000)throw Error("Diagnostic adapters required");
 let generation=0,preview=null;
 const reset=()=>{preview=null;return ++generation;};
 async function gather(ticket){
  const v=await observe();
  if(ticket!==generation||!exact(v,["identity","base","local","remote","receipt"])||!exact(v.identity,identityKeys))throw Error("Account review changed");
  const a=v.identity;if(!id(a.subject)||!id(a.tenant)||!integer(a.epoch)||a.verified!==true||a.fresh!==true)throw Error("Account needs verification");
  const subject=a.subject,base=snapshot(v.base,subject),local=snapshot(v.local,subject),remote=snapshot(v.remote,subject),receipt=v.receipt;
  if(!exact(receipt,["subject","tenant","baseRevision","baseDigest","intent"])||receipt.subject!==subject||receipt.tenant!==a.tenant||receipt.baseRevision!==base.revision||!hex(receipt.baseDigest)||!id(receipt.intent))throw Error("Trusted baseline receipt needed");
  const [baseDigest,localDigest,remoteDigest]=await Promise.all([digest(base),digest(local),digest(remote)]);
  if(ticket!==generation||baseDigest!==receipt.baseDigest)throw Error("Baseline changed");
  const review=await reviewNineFamilySync({base,local,remote,expectedSubject:subject,consent:{subject,explicit:true,scope:"self-training-records"}},reviewNative);
  if(ticket!==generation||review.status!=="nine-family-candidate-reviewed")throw Error("Native review required");
  const candidateDigest=await digest({subject,rows:sorted(review.rows)});
  if(ticket!==generation)throw Error("Review superseded");
  return {subject,tenant:a.tenant,epoch:a.epoch,intent:receipt.intent,scope:"self-training-records",baseRevision:base.revision,localRevision:local.revision,remoteRevision:remote.revision,baseDigest,localDigest,remoteDigest,candidateDigest,recordCount:review.recordCount};
 }
 async function review(){
  const ticket=reset(),issuedAt=now();
  try{
   if(!integer(issuedAt))throw Error("Clock unavailable");
   const bound=await gather(ticket),current=await gather(ticket);
   if(ticket!==generation||!same(bound,current)||!integer(now())||now()<issuedAt||now()-issuedAt>maxAgeMs)return deny("Records changed during review");
   preview={...bound,issuedAt,reviewGeneration:ticket};
   return {...boundary,status:"consent-preview",preview:structuredClone(preview)};
  }catch{return deny("Account or records require review");}
 }
 async function confirm(consent){
  const prior=preview,ticket=reset();
  if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return deny("Exact explicit consent required");
  try{
   const {issuedAt,reviewGeneration,...binding}=prior;
   if(!integer(now())||now()<issuedAt||now()-issuedAt>maxAgeMs)return deny("Review expired");
   const current=await gather(ticket),again=await gather(ticket);
   if(ticket!==generation||!same(current,binding)||!same(current,again)||!integer(now())||now()<issuedAt||now()-issuedAt>maxAgeMs)return deny("Account or records changed");
   // No raw records, upload or durable receipt are returned. A future transaction
   // must atomically recheck session, receipt and revision under its own authority.
   return {...boundary,status:"bound-review-evidence",binding:current};
  }catch{return deny("Account or records changed");}
 }
 return Object.freeze({review,confirm,reset});
}
