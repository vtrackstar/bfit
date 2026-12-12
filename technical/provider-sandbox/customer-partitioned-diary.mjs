// Private partitioned diary codec. Immutable content-addressed pages,
// stable entry IDs and original sequence. No persistence, network or restore.
// This is not a replacement for the native local diary authority.
import {normalizeBundle} from "../nutrition/nutrition-local-adapter.mjs";
import {normalize as normalizeDiary,empty as emptyDiary} from "../nutrition/diary-core.mjs";
import {strict,sha,digest} from "./customer-edge-native-replay.mjs";
export const PAGE_ENTRIES=128,PAGE_BYTES=262144,MAX_PAGES=4096,MAX_ENTRIES=100000,MAX_LOGICAL_BYTES=67108864;
const bytes=s=>new TextEncoder().encode(s).length;
const uid=s=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
const uint=n=>Number.isSafeInteger(n)&&n>=0;
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const need=v=>{if(!v)throw Error("partition review held");};
const flags={restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
const hold=()=>({status:"review-required",...flags});
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function entry(e){
 const checked=normalizeDiary({...emptyDiary(),entries:[e]}).entries[0];
 need(JSON.stringify(checked)===JSON.stringify(e));return checked;
}
function shellOf(bundle,subject){
 const shell=structuredClone(bundle);shell.nutrition.diary.entries=[];
 const checked=normalizeBundle(shell,subject);need(JSON.stringify(shell)===JSON.stringify(checked));return shell;
}
async function page(subject,month,index,records){
 const raw=JSON.stringify({schema:1,subject,month,index,records});
 need(records.length>0&&records.length<=PAGE_ENTRIES&&bytes(raw)<=PAGE_BYTES);
 return {descriptor:{month,index,count:records.length,bytes:bytes(raw),digest:await sha(raw)},raw};
}
async function build(subject,shell,entries,revision){
 need(uid(subject)&&uint(revision)&&Array.isArray(entries)&&entries.length<=MAX_ENTRIES);
 const shellRaw=JSON.stringify(shellOf(shell,subject));need(bytes(shellRaw)<=2000000);
 const groups=new Map(),ids=new Set(),days=new Map();
 for(let sequence=0;sequence<entries.length;sequence++){
  const e=entry(entries[sequence]);need(!ids.has(e.id));ids.add(e.id);
  const count=(days.get(e.date)??0)+1;need(count<=500);days.set(e.date,count);
  const month=e.date.slice(0,7);if(!groups.has(month))groups.set(month,[]);groups.get(month).push({sequence,entry:e});
 }
 const pages=[],descriptors=[];let total=bytes(shellRaw);
 for(const month of [...groups.keys()].sort(cmp)){
  let records=[],index=0;
  const flush=async()=>{if(!records.length)return;const p=await page(subject,month,index++,records);pages.push([p.descriptor.digest,p.raw]);descriptors.push(p.descriptor);total+=p.descriptor.bytes;need(pages.length<=MAX_PAGES&&total<=MAX_LOGICAL_BYTES);records=[];};
  for(const r of groups.get(month)){
   const candidate=[...records,r];
   if(candidate.length>PAGE_ENTRIES||bytes(JSON.stringify({schema:1,subject,month,index,records:candidate}))>PAGE_BYTES)await flush();
   records.push(r);
  }
  await flush();
 }
 const manifest={domain:"bfit-partitioned-diary-v1",subject,revision,entryCount:entries.length,shellRaw,shellDigest:await sha(shellRaw),pages:descriptors};
 const manifestRaw=JSON.stringify(manifest);need(bytes(manifestRaw)<=2000000);
 return {manifestRaw,manifestDigest:await sha(manifestRaw),pages};
}
export async function partitionNativeDiary({subject,nativeRaw,sourceDigest,validateNutrition}={}){
 try{
  need(uid(subject)&&digest(sourceDigest)&&typeof nativeRaw==="string"&&bytes(nativeRaw)<=2000000&&await sha(nativeRaw)===sourceDigest&&typeof validateNutrition==="function");
  const original=await validateNutrition("bfit-nutrition-v1:"+subject,nativeRaw);
  need(JSON.stringify(original)===nativeRaw);
  const result=await build(subject,original,original.nutrition.diary.entries,original.revision);
  const review=await verifyPartitionedDiary({subject,...result,trustedManifestDigest:result.manifestDigest});
  need(review.status==="partitioned-diary-reviewed");
  const recovered=await reconstructNativeDiary({subject,...result,trustedManifestDigest:result.manifestDigest});
  need(recovered===nativeRaw);
  return {status:"partitioned-native-diary-reviewed",...result,sourceDigest,...flags};
 }catch{return hold();}
}
// All supplied pages must match independently trusted manifest; no partial
// export, missing pages, duplicate IDs, wrong subject or sequence gaps.
async function inspect({subject,manifestRaw,pages,trustedManifestDigest}){
 need(uid(subject)&&typeof manifestRaw==="string"&&bytes(manifestRaw)<=2000000&&digest(trustedManifestDigest)&&await sha(manifestRaw)===trustedManifestDigest);
 const m=strict(manifestRaw);need(JSON.stringify(m)===manifestRaw&&exact(m,["domain","subject","revision","entryCount","shellRaw","shellDigest","pages"])&&m.domain==="bfit-partitioned-diary-v1"&&m.subject===subject&&uint(m.revision)&&uint(m.entryCount)&&m.entryCount<=MAX_ENTRIES&&Array.isArray(m.pages)&&m.pages.length<=MAX_PAGES&&Array.isArray(pages)&&pages.length===m.pages.length);
 need(typeof m.shellRaw==="string"&&bytes(m.shellRaw)<=2000000&&await sha(m.shellRaw)===m.shellDigest);
 const shell=strict(m.shellRaw);need(shell.revision===m.revision&&shell.nutrition.diary.entries.length===0&&JSON.stringify(shellOf(shell,subject))===m.shellRaw);
 const supplied=new Map();for(const p of pages){need(Array.isArray(p)&&p.length===2&&digest(p[0])&&typeof p[1]==="string"&&bytes(p[1])<=PAGE_BYTES&&!supplied.has(p[0]));supplied.set(p[0],p[1]);}
 const ordered=new Array(m.entryCount),ids=new Set(),days=new Map(),seen=new Set();let total=bytes(m.shellRaw),previous="",idx=-1,count=0;
 for(const d of m.pages){
  need(exact(d,["month","index","count","bytes","digest"])&&typeof d.month==="string"&&/^\d{4}-\d{2}$/.test(d.month)&&uint(d.index)&&uint(d.count)&&d.count>=1&&d.count<=PAGE_ENTRIES&&uint(d.bytes)&&d.bytes<=PAGE_BYTES&&digest(d.digest)&&!seen.has(d.digest));
  if(d.month!==previous){need(d.month>previous&&d.index===0);previous=d.month;idx=0;}else need(d.index===++idx);
  seen.add(d.digest);const raw=supplied.get(d.digest);need(raw&&bytes(raw)===d.bytes&&await sha(raw)===d.digest);total+=d.bytes;need(total<=MAX_LOGICAL_BYTES);
  const p=strict(raw);need(JSON.stringify(p)===raw&&exact(p,["schema","subject","month","index","records"])&&p.schema===1&&p.subject===subject&&p.month===d.month&&p.index===d.index&&Array.isArray(p.records)&&p.records.length===d.count);
  let last=-1;for(const r of p.records){need(exact(r,["sequence","entry"])&&uint(r.sequence)&&r.sequence>last&&r.sequence<m.entryCount&&ordered[r.sequence]===undefined);last=r.sequence;const e=entry(r.entry);need(e.date.slice(0,7)===p.month&&!ids.has(e.id));ids.add(e.id);const day=(days.get(e.date)??0)+1;need(day<=500);days.set(e.date,day);ordered[r.sequence]=e;count++;}
 }
 need(count===m.entryCount&&seen.size===supplied.size);return {manifest:m,shell,entries:ordered,total};
}
export async function verifyPartitionedDiary(args){
 try{const r=await inspect(args);return {status:"partitioned-diary-reviewed",entryCount:r.entries.length,pageCount:r.manifest.pages.length,logicalBytes:r.total,...flags};}catch{return hold();}
}
export async function reconstructNativeDiary(args){
 try{const r=await inspect(args);r.shell.nutrition.diary.entries=r.entries;const raw=JSON.stringify(r.shell);need(r.entries.length<=5000&&bytes(raw)<=2000000&&JSON.stringify(normalizeBundle(r.shell,args.subject))===raw);return raw;}catch{return null;}
}
// Prototype append: validates a complete confirmed manifest, creates an
// immutable replacement manifest, and identifies reused content pages.
// Full scan/rebuild is intentional here; bounded incremental lookup and
// atomic durable manifest publication are later storage-adapter gates.
export async function appendPartitionedDiary({subject,manifestRaw,pages,trustedManifestDigest,expectedRevision,newEntry}={}){
 try{
  const r=await inspect({subject,manifestRaw,pages,trustedManifestDigest});
  need(r.manifest.revision===expectedRevision&&uint(expectedRevision+1)&&uint(r.shell.nutrition.diary.revision+1));
  const checked=entry(newEntry);need(!r.entries.some(x=>x.id===checked.id));
  const shell=structuredClone(r.shell);shell.revision++;shell.nutrition.diary.revision++;
  const next=await build(subject,shell,[...r.entries,checked],shell.revision);
  const old=new Set(r.manifest.pages.map(x=>x.digest));
  return {status:"partitioned-append-reviewed",...next,previousManifestDigest:trustedManifestDigest,reusedPages:next.pages.filter(([d])=>old.has(d)).length,...flags};
 }catch{return hold();}
}
// Fictional benchmark entrypoint. Does not claim migration of a native
// envelope beyond its cap or authorization to import arbitrary records.
export async function buildPartitionSizingFixture({subject,entries,shell}){
 try{need(shell.nutrition.diary.entries.length===0);return {status:"partition-sizing-fixture",...await build(subject,shell,entries,shell.revision),...flags};}catch{return hold();}
}
