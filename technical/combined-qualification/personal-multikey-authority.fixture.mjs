// Loopback-only storage-layout experiment. No production migration or
// second database. Existing snapshot reader deliberately fails closed until
// explicit conversion back. All reads still reconstruct/validate the whole
// logical snapshot; this isolates the physical write-amplification question.
import {validatePageArchiveSnapshot,PREFIX} from "./personal-page-authority.fixture.mjs";
const ROW_PREFIX="fixture-multikey-row:";
const fail=()=>{throw Error("Multi-key authority requires review");};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const held=reason=>({ok:false,error:reason,trainingAuthorized:false});
export function createMultiKeyAuthority({indexedDB:idb,dbName,storeName,snapshotKey,validate}){
 if(location.hostname!=="127.0.0.1"||location.protocol!=="http:"||!location.pathname.startsWith("/bfit/app/")||typeof validate!=="function"||![dbName,storeName,snapshotKey].every(k=>typeof k==="string"&&k.length>0)||snapshotKey.startsWith(ROW_PREFIX))fail();
 async function open(){
  return new Promise((resolve,reject)=>{
   const r=idb.open(dbName);let rejected=false;
   r.onupgradeneeded=()=>{r.transaction.abort();rejected=true;reject(Error("Existing authority required"));};
   r.onblocked=()=>{rejected=true;reject(Error("Authority blocked"));};
   r.onerror=()=>reject(r.error);
   r.onsuccess=()=>{const db=r.result;if(rejected||!db.objectStoreNames.contains(storeName)){db.close();reject(Error("Existing store required"));return;}db.onversionchange=()=>db.close();resolve(db);};
  });
 }
 async function run(write,fn){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   let t,result,error,keys,values;
   try{t=write?db.transaction(storeName,"readwrite",{durability:"strict"}):db.transaction(storeName,"readonly");if(write&&t.durability!=="strict"){t.abort();reject(Error("Strict durability unavailable"));return;}}catch(e){reject(e);return;}
   t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Transaction aborted"));
   const os=t.objectStore(storeName),k=os.getAllKeys(),v=os.getAll();
   function ready(){
    if(keys===undefined||values===undefined)return;
    try{if(keys.length!==values.length)fail();result=fn(new Map(keys.map((key,i)=>[key,values[i]])),os,t);if(result?.then)fail();}
    catch(e){error=e;t.abort();}
   }
   k.onsuccess=()=>{keys=k.result;ready();};v.onsuccess=()=>{values=v.result;ready();};
  });}finally{db.close();}
 }
 function unpack(map){
  const h=map.get(snapshotKey);
  if(!exact(h,["kind","version","revision","quarantined","keys"])||h.kind!=="fixture-multikey-authority"||h.version!==1||!Array.isArray(h.keys)||h.keys.length>10000||new Set(h.keys).size!==h.keys.length||map.size!==h.keys.length+1||h.keys.some(k=>typeof k!=="string"||!map.has(ROW_PREFIX+k)))fail();
  const snapshot={schema:1,revision:h.revision,quarantined:h.quarantined,rows:h.keys.map(k=>[k,map.get(ROW_PREFIX+k)])};
  validate(snapshot);return snapshot;
 }
 function header(s){return {kind:"fixture-multikey-authority",version:1,revision:s.revision,quarantined:s.quarantined,keys:s.rows.map(([k])=>k)};}
 function writeDiff(os,before,after){
  const old=new Map(before.rows),next=new Map(after.rows);let changed=0,deleted=0,characters=0;
  for(const [k,v] of next)if(old.get(k)!==v){os.put(v,ROW_PREFIX+k);changed++;characters+=v.length;}
  for(const k of old.keys())if(!next.has(k)){os.delete(ROW_PREFIX+k);deleted++;}
  const h=header(after);os.put(h,snapshotKey);characters+=JSON.stringify(h).length;
  return {rowPuts:changed,rowDeletes:deleted,headerPuts:1,characters};
 }
 return Object.freeze({
  async inspect(){
   try{return await run(false,map=>{const s=unpack(map);return {status:s.quarantined?"quarantined":"ready",snapshot:s};});}catch{return {status:"invalid",snapshot:null};}
  },
  async split({expectedRevision,confirmed}={}){
   if(confirmed!==true)return held("Explicit conversion required");
   try{
    const before=await run(false,map=>{if(map.size!==1)fail();const s=map.get(snapshotKey);validate(s);return s;});
    if(before.revision!==expectedRevision||before.quarantined||before.revision===Number.MAX_SAFE_INTEGER||!before.rows.some(([k])=>k.startsWith(PREFIX)))return held("Source changed");
    await validatePageArchiveSnapshot(before);
    return await run(true,(map,os)=>{
     if(map.size!==1||!same(map.get(snapshotKey),before))return held("Source changed");
     const next={...before,revision:before.revision+1};validate(next);
     const stats=writeDiff(os,{rows:[]},next);
     return {ok:true,revision:next.revision,stats,trainingAuthorized:false};
    });
   }catch{return held("Conversion held");}
  },
  async mutate({expectedRevision,allowStaleSafety=false,decide,receipt=null}={}){
   if(typeof decide!=="function"||receipt!==null)return held("Unsupported experiment operation");
   try{return await run(true,(map,os)=>{
    const before=unpack(map);
    if(before.quarantined||(!allowStaleSafety&&before.revision!==expectedRevision))return held("Shared records changed");
    const rows=new Map(before.rows);
    const storage={get length(){return rows.size;},key:i=>[...rows.keys()][i]??null,getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(String(k),String(v)),removeItem:k=>rows.delete(k)};
    const result=decide(storage);
    if(!result||typeof result.ok!=="boolean"||result.then)fail();
    const nextRows=[...rows],changed=!same(nextRows,before.rows);
    // Never publish a denied or quarantining partial mutation. This
    // experiment holds rather than implementing the production quarantine UI.
    if(result.quarantine||!result.ok&&changed)fail();
    if(!result.ok||!changed)return {...result,revision:before.revision,quarantined:false,trainingAuthorized:false,stats:{rowPuts:0,rowDeletes:0,headerPuts:0,characters:0}};
    if(before.revision===Number.MAX_SAFE_INTEGER)fail();
    const next={...before,revision:before.revision+1,rows:nextRows};validate(next);
    const stats=writeDiff(os,before,next);
    return {...result,revision:next.revision,quarantined:false,trainingAuthorized:false,stats};
   });}catch{return held("Transaction aborted");}
  },
  async join({expectedRevision,confirmed}={}){
   if(confirmed!==true)return held("Explicit conversion required");
   try{
    const before=await run(false,map=>unpack(map));
    if(before.revision!==expectedRevision||before.quarantined||before.revision===Number.MAX_SAFE_INTEGER)return held("Source changed");
    await validatePageArchiveSnapshot(before);
    return await run(true,(map,os)=>{
     const current=unpack(map);if(!same(current,before))return held("Source changed");
     const next={...current,revision:current.revision+1};validate(next);
     for(const [k] of current.rows)os.delete(ROW_PREFIX+k);
     os.put(next,snapshotKey);
     return {ok:true,revision:next.revision,trainingAuthorized:false};
    });
   }catch{return held("Conversion held");}
  }
 });
}
