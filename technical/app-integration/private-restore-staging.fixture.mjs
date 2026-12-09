// Private scratch-only quarantine rehearsal. Never package into the guest app.
// No active-authority imports, local training writes, upload or activation.
const ORIGIN="https://bfit-account-restore-stage.invalid",DB="bfit-account-restore-scratch-fixture-v1",STORE="candidate",KEY="one-reviewed-candidate";
const KEYS=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x),id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x),int=x=>Number.isSafeInteger(x)&&x>=0;
const enc=new TextEncoder(),digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,"0")).join("");
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=()=>({status:"review-required",...boundary});
function fixture(){if(location.origin!==ORIGIN||!isSecureContext)throw Error("Private fixture origin required");}
async function build(review,record){
 if(!exact(review,["status","binding",...Object.keys(boundary)])||review.status!=="restore-evidence-reviewed"||Object.keys(boundary).some(k=>review[k]!==false))throw Error("Reviewed evidence required");
 const b=review.binding;
 if(!exact(b,["subject","tenant","epoch","device","scope","sourceRevision","sourceDigest","exportDigest","destinationDigest","recordCount"])||![b.subject,b.tenant,b.device].every(id)||!int(b.epoch)||b.scope!=="restore-initial-self-training-records"||b.sourceRevision!==1||![b.sourceDigest,b.exportDigest,b.destinationDigest].every(hex)||!int(b.recordCount)||b.recordCount<1||b.recordCount>9)throw Error("Invalid binding");
 if(!exact(record,["revision","digest","payload"])||record.revision!==1||record.digest!==b.exportDigest||!Array.isArray(record.payload)||record.payload.length!==b.recordCount)throw Error("Invalid record");
 const rows=structuredClone(record.payload),seen=new Set();let bytes=0,previous="";
 for(const p of rows){
  if(!Array.isArray(p)||p.length!==2||!KEYS.has(p[0])||seen.has(p[0])||p[0]<=previous||typeof p[1]!=="string"||p[1].length>8_000_000)throw Error("Unmapped or noncanonical record");
  previous=p[0];seen.add(p[0]);bytes+=enc.encode(p[0]).length+enc.encode(p[1]).length;if(bytes>8_000_000)throw Error("Record byte limit");
  const v=JSON.parse(p[1]);if(!v||typeof v!=="object"||Array.isArray(v)&&p[0]!=="bfit-mobility-draft-v1")throw Error("Invalid native shape");
 }
 if(await digest(rows)!==record.digest||await digest({subject:b.subject,revision:1,quarantined:false,rows})!==b.sourceDigest)throw Error("Source digest mismatch");
 const entry={version:1,quarantined:true,binding:structuredClone(b),record:{revision:1,digest:record.digest,payload:rows}};
 return {entry,stageDigest:await digest(entry)};
}
async function open(create){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB,1);let stopped=false;
  r.onupgradeneeded=()=>{if(!create){r.transaction.abort();return;}r.result.createObjectStore(STORE);};
  r.onblocked=()=>{stopped=true;reject(Error("Scratch blocked"));};r.onerror=()=>reject(r.error);
  r.onsuccess=()=>{const db=r.result;if(stopped){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};
 });
}
async function transaction(write,fn){
 const db=await open(write);
 try{return await new Promise((resolve,reject)=>{
  const t=write?db.transaction(STORE,"readwrite",{durability:"strict"}):db.transaction(STORE,"readonly");
  if(write&&t.durability!=="strict"){t.abort();reject(Error("Strict durability unavailable"));return;}
  const s=t.objectStore(STORE),r=s.get(KEY);let value,error;
  r.onsuccess=()=>{try{value=fn(r.result,s);}catch(e){error=e;t.abort();}};
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error||t.error||Error("Scratch aborted"));
 });}finally{db.close();}
}
// Trusted CI caller must obtain a fresh reviewed destination immediately before
// calling. Scratch origin is NOT an atomic lock on the active app origin.
export async function stageReviewedFixture({review,record,fictional=false}={}){
 try{
  fixture();if(fictional!==true)return deny();
  const next=await build(structuredClone(review),structuredClone(record));
  const status=await transaction(true,(prior,s)=>{
   if(prior!==undefined){if(JSON.stringify(prior)!==JSON.stringify(next))throw Error("Existing scratch candidate; no replacement");return "already-staged-quarantined";}
   s.add(next,KEY);return "staged-quarantined";
  });
  const saved=await transaction(false,v=>v);
  if(JSON.stringify(saved)!==JSON.stringify(next))return deny();
  return {status,recordCount:next.entry.record.payload.length,stageDigest:next.stageDigest,...boundary};
 }catch{return deny();}
}
export async function inspectStagedFixture({fictional=false}={}){
 try{
  fixture();if(fictional!==true)return deny();
  const saved=await transaction(false,v=>v);
  if(!exact(saved,["entry","stageDigest"])||!exact(saved.entry,["version","quarantined","binding","record"])||saved.entry.version!==1||saved.entry.quarantined!==true||await digest(saved.entry)!==saved.stageDigest)return deny();
  const rebuilt=await build({status:"restore-evidence-reviewed",binding:saved.entry.binding,...boundary},saved.entry.record);
  if(JSON.stringify(rebuilt)!==JSON.stringify(saved))return deny();
  return {status:"staged-quarantined",recordCount:saved.entry.record.payload.length,stageDigest:saved.stageDigest,...boundary};
 }catch{return deny();}
}
