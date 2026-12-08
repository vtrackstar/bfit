// Reusable isolated diagnostic transaction boundary. NOT a production database or migration.
const DB="bfit-common-native-fixture-v1",STORE="authority",KEY="snapshot";
const fail=message=>{throw Error(message)};
class MissingAuthority extends Error{}
function valid(s){
 if(!s||Object.keys(s).sort().join(",")!=="quarantined,revision,rows,schema"||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.quarantined!=="boolean"||!Array.isArray(s.rows)||s.rows.length>10000)fail("Invalid diagnostic authority");
 let size=0;const seen=new Set();
 for(const pair of s.rows){if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="string"||typeof pair[1]!=="string"||!(/^(bfit-workout-v1:|bfit-paid-attempt-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])||["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1","bfit-fixture-personalized-v1","bfit-fixture-video-v1","bfit-fixture-coaching-v1"].includes(pair[0]))||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);size+=pair[0].length+pair[1].length;if(size>8000000)fail("Diagnostic record limit");}
 return s;
}
async function connection(idb,{create=true}={}){
 if(globalThis.location?.hostname!=="127.0.0.1"||globalThis.location.protocol!=="http:")fail("Local diagnostic origin required");
 return new Promise((resolve,reject)=>{const r=idb.open(DB,1);let blocked=false;r.onupgradeneeded=()=>{if(!create){r.transaction.abort();reject(new MissingAuthority("No diagnostic database"));return;}r.result.createObjectStore(STORE);};r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error("Diagnostic database blocked"));};r.onsuccess=()=>{const db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};});
}
async function run(idb,fn,{write=true,create=write}={}){
 const db=await connection(idb,{create});
 try{return await new Promise((resolve,reject)=>{
  let t,value,error;
  try{t=write?db.transaction(STORE,"readwrite",{durability:"strict"}):db.transaction(STORE,"readonly");if(write&&t.durability!=="strict"){t.abort();reject(Error("Strict durability unavailable"));return;}}catch(e){reject(e);return;}
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error||t.error||Error("Diagnostic transaction aborted"));
  const os=t.objectStore(STORE),r=os.get(KEY);
  r.onsuccess=()=>{try{value=fn(r.result,os);}catch(e){error=e;t.abort();}};
 });}finally{db.close();}
}
export async function initializeFixture(idb,confirmed,initialRows=[]){
 if(confirmed!==true)fail("Explicit fictional initialization required");
 // Only the two empty native strength snapshots are admitted at combined-app initialization.
 if(!Array.isArray(initialRows)||initialRows.length>2||initialRows.some(([k,v])=>!["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(k)||typeof v!=="string"||JSON.parse(v).profile!==null||!Array.isArray(JSON.parse(v).history)||JSON.parse(v).history.length))fail("Only empty fictional native starting records");
 const seed=valid({schema:1,revision:0,quarantined:false,rows:structuredClone(initialRows)});
 return run(idb,(current,os)=>{if(current!==undefined)fail("Existing diagnostic authority");os.add(seed,KEY);return true;});
}
// Engine-supplied synchronous decision operates only on a transaction-local map.
// No asynchronous side effects permitted. The adapter is trusted test code, not an end-user input.
export async function mutateFixture(idb,{expectedRevision,allowStaleSafety=false,decide,receipt=null}){
 if(receipt!==null&&(!/^[a-f0-9-]{36}$/.test(receipt.id||"")||typeof receipt.action!=="string"||receipt.action.length>32000||allowStaleSafety))fail("Invalid fictional action receipt");
 return run(idb,(current,os)=>{
  const s=valid(current);
  if(s.quarantined)fail("Diagnostic authority quarantined");
  if(!allowStaleSafety&&(!Number.isSafeInteger(expectedRevision)||expectedRevision!==s.revision))return {ok:false,revision:s.revision,error:"Record changed; review again",trainingAuthorized:false};
  const map=new Map(s.rows),receiptKey=receipt?"bfit-fixture-receipt:"+receipt.id:null;
  if(receiptKey&&map.has(receiptKey))return {ok:false,revision:s.revision,error:"Action already has a receipt; review, do not replay",trainingAuthorized:false};
  let keys=null;
  const storage={get length(){return map.size},key:i=>(keys??=[...map.keys()])[i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>{k=String(k);if(!map.has(k))keys=null;map.set(k,String(v));},removeItem:k=>{if(map.delete(k))keys=null;}};
  let result;try{result=decide(storage);if(!result||typeof result.ok!=="boolean"||typeof result.then==="function")fail("Invalid native outcome");}catch(e){result={ok:false,quarantine:true,error:String(e)};}
  const nativeChanged=JSON.stringify([...map])!==JSON.stringify(s.rows),quarantined=result.quarantine===true||(!result.ok&&nativeChanged);
  if(receiptKey&&result.ok&&!quarantined)map.set(receiptKey,JSON.stringify({id:receipt.id,action:receipt.action,revision:s.revision+1}));
  const rows=[...map],changed=JSON.stringify(rows)!==JSON.stringify(s.rows);
  const next=changed||quarantined?valid({schema:1,revision:s.revision+1,quarantined,rows}):s;
  if(next!==s){if(s.revision===Number.MAX_SAFE_INTEGER)fail("Diagnostic revision exhausted");os.put(next,KEY);}
  return {...result,ok:result.ok&&!quarantined,revision:next.revision,quarantined,trainingAuthorized:false};
 },{create:false});
}
export async function inspectFixture(idb){
 try{return await run(idb,current=>{if(current===undefined)return {status:"missing",snapshot:null};try{const s=valid(current);return {status:s.quarantined?"quarantined":"ready",snapshot:s};}catch{return {status:"invalid",snapshot:null};}},{write:false});}catch(e){return {status:e instanceof MissingAuthority?"missing":"unavailable",snapshot:null};}
}
export function validateFixtureSnapshot(s){return valid(s);}
// Read-only shell projection; not an export, a recovery snapshot or a write authority.
// All safety-prefixed rows are retained even if malformed so the ledger fails closed.
const shellKeys=new Set(["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1"]);
export function projectShellRows(snapshot){
 const s=valid(snapshot);
 return {revision:s.revision,quarantined:s.quarantined,rows:s.rows.filter(([k])=>shellKeys.has(k)||k.startsWith("bfit-safety-v1:"))};
}
export async function inspectShellFixture(idb){
 try{return await run(idb,current=>{
  if(current===undefined)return {status:"missing",projection:null};
  try{const projection=projectShellRows(current);return {status:projection.quarantined?"quarantined":"ready",projection};}
  catch{return {status:"invalid",projection:null};}
 },{write:false});}catch(e){return {status:e instanceof MissingAuthority?"missing":"unavailable",projection:null};}
}
export async function exportFixture(idb,confirmed){
 if(confirmed!==true)fail("Explicit fictional export required");
 return run(idb,current=>({kind:"fictional-recovery-evidence",snapshot:structuredClone(valid(current)),trainingAuthorized:false}),{write:false});
}

 // Recovery candidate deliberately cannot authorize training. An absent destination is
 // checked inside the same strict transaction, not inferred from an earlier UI preview.
export async function stageQuarantinedFixture(idb,snapshot,{confirmed=false}={}){
 if(confirmed!==true)fail("Explicit recovery staging required");
 const source=valid(structuredClone(snapshot));
 if(source.revision===Number.MAX_SAFE_INTEGER)fail("Diagnostic revision exhausted");
 const staged=valid({...source,revision:source.revision+1,quarantined:true});
 return run(idb,(current,os)=>{
  if(current!==undefined)fail("Existing diagnostic authority; no replacement");
  os.add(staged,KEY);
  return {status:"staged-quarantined",revision:staged.revision,trainingAuthorized:false,restoreAuthorized:false};
 });
}
