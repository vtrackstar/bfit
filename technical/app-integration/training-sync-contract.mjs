// Pure fictional synchronization reconciliation. No network, credentials, writes or training clearance.
// Stable row keys and exact bytes preserve existing native engines. Conflicts are never merged implicitly.
const allowed=k=>typeof k==="string"&&(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt"].includes(k)||/^bfit-safety-v1:[a-z0-9:_-]{1,200}$/i.test(k));
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function rows(input){
 if(!Array.isArray(input)||input.length>10000)throw Error("Invalid rows");
 const map=new Map();let size=0;
 for(const p of input){
  if(!Array.isArray(p)||p.length!==2||!allowed(p[0])||typeof p[1]!=="string"||map.has(p[0]))throw Error("Invalid row");
  size+=p[0].length+p[1].length;if(size>8000000)throw Error("Row limit");
  const record=JSON.parse(p[1]);if(!record||typeof record!=="object"||Array.isArray(record))throw Error("Invalid row shape");
  map.set(p[0],p[1]);
 }
 return map;
}
const rev=n=>Number.isSafeInteger(n)&&n>=0;
export function reviewSync({base,local,remote,consent,expectedSubject}={}){
 const deny=reason=>({status:"review-required",reason,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false});
 try{
  if(typeof expectedSubject!=="string"||!/^fixture-[a-z0-9-]{1,80}$/.test(expectedSubject)||!exact(consent,["subject","explicit","scope"])||consent.subject!==expectedSubject||consent.explicit!==true||consent.scope!=="self-training-records")return deny("Explicit matching fictional consent required");
  for(const s of [base,local,remote])if(!exact(s,["subject","revision","rows","quarantined"])||s.subject!==expectedSubject||!rev(s.revision)||typeof s.quarantined!=="boolean")return deny("Snapshot identity or schema mismatch");
  if(local.revision<base.revision||remote.revision<base.revision||[base,local,remote].some(s=>s.quarantined))return deny("Stale or quarantined evidence");
  const b=rows(base.rows),l=rows(local.rows),r=rows(remote.rows);
  const keys=[...new Set([...b.keys(),...l.keys(),...r.keys()])].sort();
  const proposed=[],conflicts=[];
  for(const k of keys){
   const old=b.get(k),a=l.get(k),c=r.get(k);
   // Missing previously confirmed data is never a deletion instruction.
   if(old!==undefined&&(a===undefined||c===undefined)){conflicts.push(k);continue;}
   // Safety and active attempts require review for ANY divergence.
   if(a!==c&&(k.startsWith("bfit-safety-v1:")||k==="bfit-fixture-5k-attempt")){conflicts.push(k);continue;}
   if(a===c){if(a!==undefined)proposed.push([k,a]);continue;}
   if(a===old){proposed.push([k,c]);continue;}
   if(c===old){proposed.push([k,a]);continue;}
   conflicts.push(k);
  }
  if(conflicts.length)return {...deny("Divergent confirmed records require review"),conflicts:conflicts.length};
  return {status:"candidate-for-native-review",recordCount:proposed.length,rows:proposed,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false};
 }catch{return deny("Invalid synchronization evidence");}
}

 // Canonical ordering prevents storage enumeration order from changing evidence.
 // Digest binds exact bytes, not identity or authenticity; caller must supply
 // independently trusted baseline receipt in any future authenticated transport.
export async function snapshotDigest(snapshot){
 const ordered=[...rows(snapshot.rows)].sort(([a],[b])=>a<b?-1:a>b?1:0);
 const raw=JSON.stringify({subject:snapshot.subject,revision:snapshot.revision,quarantined:snapshot.quarantined,rows:ordered});
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function reviewBoundSync(input,receipt){
 const deny=reason=>({status:"review-required",reason,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false});
 try{
  const copy=structuredClone(input),proof=structuredClone(receipt);
  const result=reviewSync(copy);
  if(result.status!=="candidate-for-native-review")return result;
  if(!exact(proof,["subject","baseDigest","baseRevision","localRevision","remoteRevision","intent"])||proof.subject!==copy.expectedSubject||proof.baseRevision!==copy.base.revision||proof.localRevision!==copy.local.revision||proof.remoteRevision!==copy.remote.revision||typeof proof.intent!=="string"||!/^fixture-[a-z0-9-]{1,80}$/.test(proof.intent))return deny("Matching revision receipt required");
  const [baseDigest,localDigest,remoteDigest]=await Promise.all([snapshotDigest(copy.base),snapshotDigest(copy.local),snapshotDigest(copy.remote)]);
  if(baseDigest!==proof.baseDigest)return deny("Baseline digest mismatch");
  if(copy.local.revision===copy.base.revision&&localDigest!==baseDigest||copy.remote.revision===copy.base.revision&&remoteDigest!==baseDigest)return deny("Changed bytes without revision");
  const binding={subject:proof.subject,intent:proof.intent,baseDigest,localDigest,remoteDigest};
  return {...result,binding};
 }catch{return deny("Invalid synchronization receipt");}
}
