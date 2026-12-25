// Private review checkpoints only. Isolated candidate DB, no native workout or account writes.
const DB='bfit-history-review-candidate-v1', STORE='drafts', SLOT='active';
const maxBytes=5000000;
export function validateLocalReviewPayload(payload){
 if(typeof payload!=='string'||new TextEncoder().encode(payload).length>maxBytes)throw Error('Review checkpoint exceeds local storage limit');
 const x=JSON.parse(payload);
 if(x?.schema!==1||typeof x.sourceText!=='string'||typeof x.catalogStamp!=='string'||!Array.isArray(x.events)||x.events.length>10000)throw Error('Invalid review checkpoint');
 const duplicate=x.events.find(e=>e?.type==='begin-duplicates');
 if(duplicate&&(!['snapshot','rehearsal'].includes(x.comparisonMode)||!(/^[a-f0-9]{64}$/).test(duplicate.args?.comparisonFingerprint??'')))throw Error('Duplicate checkpoint requires a bound comparison context');
 return payload;
}
function open(factory){
 return new Promise((resolve,reject)=>{
  const req=factory.open(DB,1);let blocked=false;
  req.onupgradeneeded=()=>{req.result.createObjectStore(STORE)};
  req.onerror=()=>reject(req.error??Error('Local review storage unavailable'));
  req.onblocked=()=>{blocked=true;reject(Error('Local review storage is blocked by another tab'))};
  req.onsuccess=()=>{if(blocked){req.result.close();return;}resolve(req.result)};
 });
}
const verifyRecord=r=>{
 if(r===undefined)return {version:0,payload:null};
 if(!r||!Number.isSafeInteger(r.version)||r.version<1||!(r.payload===null||typeof r.payload==='string'))throw Error('Local review record needs recovery');
 if(r.payload!==null)validateLocalReviewPayload(r.payload);
 return {version:r.version,payload:r.payload};
};
async function transact(factory,mode,operation){
 if(!factory)throw Error('Local review storage unavailable');
 const db=await open(factory);
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);
  let result,error;
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(error??tx.error??Error('Local review save interrupted'));
  tx.onerror=()=>{error??=tx.error};
  const req=store.get(SLOT);
  req.onsuccess=()=>{try{result=operation(verifyRecord(req.result),store);}catch(e){error=e;tx.abort()}};
 });}finally{db.close()}
}
export const readLocalHistoricalReview=(factory=globalThis.indexedDB)=>transact(factory,'readonly',record=>record);
function replace(factory,expectedVersion,payload){
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw Error('Invalid review storage version');
 return transact(factory,'readwrite',(record,store)=>{
  if(record.version!==expectedVersion)throw Error('Saved review changed in another tab. Resume it before replacing.');
  if(record.version>=Number.MAX_SAFE_INTEGER)throw Error('Review version limit reached');
  const next={version:record.version+1,payload};
  // A tombstone retains only the version, preventing an old tab from reviving deleted notes.
  store.put(next,SLOT);return next;
 });
}
export function saveLocalHistoricalReview(payload,expectedVersion,factory=globalThis.indexedDB){
 return replace(factory,expectedVersion,validateLocalReviewPayload(payload));
}
export function discardLocalHistoricalReview(expectedVersion,factory=globalThis.indexedDB){
 return replace(factory,expectedVersion,null);
}
