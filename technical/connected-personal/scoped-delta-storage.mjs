// Experimental in-memory lossless delta format. Never replaces existing storage.
import {reviewVerifiedScopedHistory} from "./scoped-history-review.mjs";
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const bytes=s=>new TextEncoder().encode(s).byteLength,MAX=16777216,ONE=8000000;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const need=v=>{if(!v)throw Error("delta history held");};
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const flags=()=>({storageWriteAuthorized:false,uploadAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
const split=(s,i)=>i>0&&i<s.length&&s.charCodeAt(i-1)>=0xD800&&s.charCodeAt(i-1)<=0xDBFF&&s.charCodeAt(i)>=0xDC00&&s.charCodeAt(i)<=0xDFFF;
function delta(before,after){
 let p=0,z=0;
 while(p<Math.min(before.length,after.length)&&before[p]===after[p])p++;
 if(split(before,p)||split(after,p))p--;
 while(z<Math.min(before.length-p,after.length-p)&&before[before.length-1-z]===after[after.length-1-z])z++;
 if(split(before,before.length-z)||split(after,after.length-z))z--;
 return {prefix:p,suffix:z,insert:after.slice(p,after.length-z)};
}
// Reconstruct entire history with original digests and semantic validators.
// Bounded by the existing candidate limits, including cumulative output.
export async function replayScopedDeltaHistory({scope,domain,records}){
 need(["training","nutrition"].includes(domain)&&Array.isArray(records)&&records.length>=1&&records.length<=64);
 let previous=null,baseDigest=null,total=0,encoded=0;const history=[];
 for(let i=0;i<records.length;i++){
  const e=records[i],common=["revision","baseDigest","digest","kind"];
  need(e&&e.revision===i+1&&e.baseDigest===baseDigest&&hex(e.digest));
  encoded+=bytes(JSON.stringify(e));need(encoded<=MAX+65536);
  let raw;
  if(e.kind==="snapshot"){need(exact(e,[...common,"raw"])&&typeof e.raw==="string");raw=e.raw;}
  else{
   need(e.kind==="delta"&&i%8!==0&&typeof previous==="string"&&exact(e,[...common,"prefix","suffix","insert"])&&uint(e.prefix)&&uint(e.suffix)&&e.prefix+e.suffix<=previous.length&&typeof e.insert==="string");
   need(!split(previous,e.prefix)&&!split(previous,previous.length-e.suffix));
   need(e.prefix+e.suffix+e.insert.length<=ONE);
   raw=previous.slice(0,e.prefix)+e.insert+previous.slice(previous.length-e.suffix);
  }
  need(bytes(raw)<=ONE&&await sha256(raw)===e.digest);
  total+=bytes(raw);need(total<=MAX);
  const v={accountId:scope.accountId,subject:scope.subject,domain,revision:e.revision,digest:e.digest,raw};
  await validateScopedSnapshot(v,scope,domain);
  history.push({...v,baseDigest:e.baseDigest});previous=raw;baseDigest=e.digest;
 }
 return history;
}
export async function reviewScopedDeltaStorage({enabled=false,includePrivateRecords=false,readHistory,readScope,...readers}={}){
 if(enabled!==true)return hold();
 try{
  need(typeof readHistory==="function"&&typeof readScope==="function");
  const scope=structuredClone(await readScope()),chain=structuredClone(await readHistory());
  need(Array.isArray(chain)&&chain.length>=1&&chain.length<=64);
  const pinned=async(reader,expected)=>{const v=structuredClone(await reader());need(same(v,expected));return v;};
  const proof=await reviewVerifiedScopedHistory({...readers,enabled:true,readScope:()=>pinned(readScope,scope),readHistory:()=>pinned(readHistory,chain)});
  need(proof.status==="history-reviewed");
  const full=chain.map(e=>({revision:e.revision,baseDigest:e.baseDigest,digest:e.digest,kind:"snapshot",raw:e.raw}));
  const records=full.map((e,i)=>{
   if(i%8===0)return e;
   const patch={revision:e.revision,baseDigest:e.baseDigest,digest:e.digest,kind:"delta",...delta(chain[i-1].raw,e.raw)};
   return bytes(JSON.stringify(patch))<bytes(JSON.stringify(e))?patch:e;
  });
  const restored=await replayScopedDeltaHistory({scope,domain:readers.domain,records});
  need(same(restored,chain));await pinned(readScope,scope);await pinned(readHistory,chain);
  const fullEncodedBytes=bytes(JSON.stringify(full)),candidateEncodedBytes=bytes(JSON.stringify(records));
  need(candidateEncodedBytes<=fullEncodedBytes);
  return {status:"delta-storage-reviewed",domain:readers.domain,revisions:chain.length,fullEncodedBytes,candidateEncodedBytes,savedBytes:fullEncodedBytes-candidateEncodedBytes,deltaCount:records.filter(e=>e.kind==="delta").length,headDigest:proof.headDigest,physicalStorageMeasured:false,...flags(),...(includePrivateRecords===true?{privateRecords:records}:{})};
 }catch{return hold();}
}
