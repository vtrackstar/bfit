// Exact private HTTPS rehearsal: add durable legacy observation to every native action.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
const source="production-writer-preview/authority-rehearsal.mjs",target="production-writer-preview/authority-handoff-rehearsal.mjs";
assert(!existsSync(target));
let raw=readFileSync(source,"utf8");
assert(raw.includes("const REHEARSAL=true;")&&raw.includes("const PUBLIC_WRITE_ADMITTED=false;"));
const once=(a,b)=>{assert.equal(raw.split(a).length,2,a);raw=raw.replace(a,b);};
once("export async function initializeAuthority","async function initializeUnwrapped");
once("export async function mutateAuthority","async function mutateUnwrapped");
once("export async function stageQuarantinedAuthority","async function stageUnwrapped");
once("export async function inspectAuthority","async function inspectUnwrapped");
raw+=`
const BASELINE="bfit-fixture-cutover-baseline-v1";
let watching=false,observedLegacyEvent=false,legacyEpoch=0,authorityObserved=false;
const relevant=k=>/^bfit(?:[-.:_]|$)/i.test(k);
function scanLegacy(){
 const scan=()=>{
  const storage=globalThis.localStorage,n=storage.length,seen=new Set(),rows=[];let bytes=0;
  if(!Number.isSafeInteger(n)||n<0||n>100000)fail("Legacy evidence unavailable");
  for(let i=0;i<n;i++){
   const k=storage.key(i);if(typeof k!=="string"||seen.has(k))fail("Legacy storage changed");seen.add(k);
   if(relevant(k)){const v=storage.getItem(k);if(typeof v!=="string")fail("Legacy storage changed");bytes+=k.length+v.length;if(bytes>8000000||rows.length>=10000)fail("Legacy evidence limit");rows.push([k,v]);}
  }
  if(storage.length!==n)fail("Legacy storage changed");
  return JSON.stringify(rows.sort(([a],[b])=>a.localeCompare(b)));
 };
 const a=scan(),b=scan();if(a!==b)fail("Legacy storage changed");return a;
}
async function capture(){const epoch=legacyEpoch,bytes=scanLegacy();const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(bytes))),x=>x.toString(16).padStart(2,"0")).join("");return {bytes,sha256,epoch};}
function sameSource(c){try{return c&&!observedLegacyEvent&&legacyEpoch===c.epoch&&scanLegacy()===c.bytes;}catch{return false;}}
// Event evidence is sticky even when another tab restores the same bytes.
// Track the observation epoch before a new authority exists as well. A
// protected copy can be explicitly re-reviewed; an established authority
// never clears its event latch. This is not writer exclusion.
function watchLegacy(idb){
 if(watching)return;watching=true;
 addEventListener("storage",e=>{
  if(e.storageArea!==globalThis.localStorage||!(e.key===null||typeof e.key==="string"&&relevant(e.key)))return;
  legacyEpoch++;
  if(!authorityObserved)return;
  observedLegacyEvent=true;
  void mutateUnwrapped(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Legacy storage event observed"})}).catch(()=>{});
 });
}
export async function inspectAuthority(idb){
 // Install event observation before asynchronous reads, including startup.
 watchLegacy(idb);
 const epoch=legacyEpoch,result=await inspectUnwrapped(idb);
 if(result.status!=="ready")return result;
 authorityObserved=true;
 if(epoch!==legacyEpoch)observedLegacyEvent=true;
 let c,m;try{c=await capture();m=JSON.parse(result.snapshot.rows.find(([k])=>k===BASELINE)?.[1]);}catch{}
 if(m?.version===1&&m.sha256===c?.sha256&&sameSource(c))return result;
 // A previously closed page may have missed all storage events. Do not
 // present readiness on reload when its saved baseline no longer matches.
 // Quarantine is a durable safety write, not a record replacement.
 try{await mutateUnwrapped(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Legacy baseline changed before inspection"})});}catch{}
 const checked=await inspectUnwrapped(idb);
 return checked.status==="quarantined"?checked:{status:"unavailable",snapshot:null};
}
export async function initializeAuthority(idb,confirmed,rows=[]){
 if(confirmed!==true)fail("Explicit initialization required");
 watchLegacy(idb);
 // Never create a fresh history alongside existing legacy evidence.
 const c=await capture();if(c.bytes!=="[]"||!sameSource(c))fail("Legacy records require migration review");
 // Same strict transaction: record baseline with the seed, not a second write.
 if(!Array.isArray(rows)||rows.length>2||rows.some(([k,v])=>!["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(k)||typeof v!=="string"||JSON.parse(v).profile!==null||!Array.isArray(JSON.parse(v).history)||JSON.parse(v).history.length))fail("Invalid empty seed");
 const seed=valid({schema:1,revision:0,quarantined:false,rows:[...structuredClone(rows),[BASELINE,JSON.stringify({version:1,sha256:c.sha256})]]});
 const result=await run(idb,(current,os)=>{if(current!==undefined||!sameSource(c))fail("Initialization conflict");os.add(seed,KEY);return true;});
 authorityObserved=true;
 if(!sameSource(c)){observedLegacyEvent=true;await inspectAuthority(idb);fail("Initialization needs review");}
 return result;
}
export async function mutateAuthority(idb,options){
 if(!options||typeof options.decide!=="function")fail("Native decision required");
 watchLegacy(idb);
 let c;try{c=await capture();}catch{}
 // Check even if the requested revision is stale; a discovered conflict must latch.
 const inspected=await inspectUnwrapped(idb);
 if(inspected.status!=="ready")fail("Authority unavailable or quarantined");
 authorityObserved=true;
 watchLegacy(idb);
 const marker=inspected.snapshot.rows.find(([k])=>k===BASELINE);
 let expected;try{expected=JSON.parse(marker[1]);}catch{}
 const matches=storage=>{try{const m=JSON.parse(storage.getItem(BASELINE));return m.version===1&&m.sha256===c?.sha256&&sameSource(c);}catch{return false;}};
 if(expected?.version!==1||expected.sha256!==c?.sha256||!sameSource(c)){
  return mutateUnwrapped(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Legacy records changed or missing"})});
 }
 const result=await mutateUnwrapped(idb,{...options,decide:storage=>{
  if(!matches(storage))return {ok:false,quarantine:true,error:"Legacy conflict"};
  const before=new Map(Array.from({length:storage.length},(_,i)=>{const k=storage.key(i);return [k,storage.getItem(k)];})),pending=new Map(before);
  // Reuse key order only inside this guarded decision; invalidate on membership changes.
  let stagedKeys=null;
  const staged={get length(){return pending.size},key:i=>(stagedKeys??=[...pending.keys()])[i]??null,getItem:k=>pending.get(k)??null,setItem:(k,v)=>{k=String(k);if(!pending.has(k))stagedKeys=null;pending.set(k,String(v));},removeItem:k=>{if(pending.delete(k))stagedKeys=null;}};
  const outcome=options.decide(staged);
  if(!outcome||typeof outcome.ok!=="boolean"||typeof outcome.then==="function")fail("Invalid native outcome");
  if(pending.get(BASELINE)!==before.get(BASELINE)||!matches(storage))return {ok:false,quarantine:true,error:"Legacy conflict during decision"};
  for(const k of before.keys())if(!pending.has(k))storage.removeItem(k);
  for(const [k,v] of pending)if(before.get(k)!==v)storage.setItem(k,v);
  return outcome;
 }});
 // Detect any observed change after commit. Never report success if conflict discovered.
 if(!sameSource(c)){
  try{await mutateUnwrapped(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Legacy records changed during commit"})});}catch{}
  return {...result,ok:false,quarantined:(await inspectAuthority(idb)).status==="quarantined",trainingAuthorized:false,error:"Review required after concurrent legacy change"};
 }
 return result;
}
export async function stageQuarantinedAuthority(idb,snapshot,options){
 // Staging is never activation; preserve reviewed originals and their baseline.
 watchLegacy(idb);
 const c=await capture(),marker=snapshot?.rows?.find(([k])=>k===BASELINE);
 let m;try{m=JSON.parse(marker[1]);}catch{}
 if(m?.version!==1||m.sha256!==c.sha256||!sameSource(c))fail("Legacy migration baseline mismatch");
 const result=await stageUnwrapped(idb,snapshot,options);authorityObserved=true;return result;
}
`;
writeFileSync(target,raw);
console.log(JSON.stringify({scope:"private guarded HTTPS writer rehearsal",releaseAdmission:false}));
