// Reusable isolated diagnostic transaction boundary. NOT a production database or migration.
const DB="bfit-common-native-fixture-v1",STORE="authority",KEY="snapshot";
const fail=message=>{throw Error(message)};
function valid(s){
 if(!s||Object.keys(s).sort().join(",")!=="quarantined,revision,rows,schema"||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.quarantined!=="boolean"||!Array.isArray(s.rows)||s.rows.length>10000)fail("Invalid diagnostic authority");
 let size=0;const seen=new Set();
 for(const pair of s.rows){if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="string"||typeof pair[1]!=="string"||!(/^(bfit-workout-v1:|bfit-paid-attempt-v1:|bfit-safety-v1:)/.test(pair[0])||["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(pair[0]))||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);size+=pair[0].length+pair[1].length;if(size>8000000)fail("Diagnostic record limit");}
 return s;
}
async function connection(idb){
 if(globalThis.location?.hostname!=="127.0.0.1"||globalThis.location.protocol!=="http:")fail("Local diagnostic origin required");
 return new Promise((resolve,reject)=>{const r=idb.open(DB,1);let blocked=false;r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error("Diagnostic database blocked"));};r.onsuccess=()=>{const db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};});
}
async function run(idb,fn){
 const db=await connection(idb);
 try{return await new Promise((resolve,reject)=>{
  let t,value,error;
  try{t=db.transaction(STORE,"readwrite",{durability:"strict"});if(t.durability!=="strict"){t.abort();reject(Error("Strict durability unavailable"));return;}}catch(e){reject(e);return;}
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error||t.error||Error("Diagnostic transaction aborted"));
  const os=t.objectStore(STORE),r=os.get(KEY);
  r.onsuccess=()=>{try{value=fn(r.result,os);}catch(e){error=e;t.abort();}};
 });}finally{db.close();}
}
export async function initializeFixture(idb,confirmed){
 if(confirmed!==true)fail("Explicit fictional initialization required");
 return run(idb,(current,os)=>{if(current!==undefined)fail("Existing diagnostic authority");os.add({schema:1,revision:0,quarantined:false,rows:[]},KEY);return true;});
}
// Engine-supplied synchronous decision operates only on a transaction-local map.
// No asynchronous side effects permitted. The adapter is trusted test code, not an end-user input.
export async function mutateFixture(idb,{expectedRevision,allowStaleSafety=false,decide}){
 return run(idb,(current,os)=>{
  const s=valid(current);
  if(s.quarantined)fail("Diagnostic authority quarantined");
  if(!allowStaleSafety&&(!Number.isSafeInteger(expectedRevision)||expectedRevision!==s.revision))return {ok:false,revision:s.revision,error:"Record changed; review again",trainingAuthorized:false};
  const map=new Map(s.rows),storage={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(String(k),String(v)),removeItem:k=>map.delete(k)};
  let result;try{result=decide(storage);if(!result||typeof result.ok!=="boolean"||typeof result.then==="function")fail("Invalid native outcome");}catch(e){result={ok:false,quarantine:true,error:String(e)};}
  const rows=[...map],changed=JSON.stringify(rows)!==JSON.stringify(s.rows),quarantined=result.quarantine===true||(!result.ok&&changed);
  const next=changed||quarantined?valid({schema:1,revision:s.revision+1,quarantined,rows}):s;
  if(next!==s){if(s.revision===Number.MAX_SAFE_INTEGER)fail("Diagnostic revision exhausted");os.put(next,KEY);}
  return {...result,ok:result.ok&&!quarantined,revision:next.revision,quarantined,trainingAuthorized:false};
 });
}
export async function exportFixture(idb,confirmed){
 if(confirmed!==true)fail("Explicit fictional export required");
 return run(idb,current=>({kind:"fictional-recovery-evidence",snapshot:structuredClone(valid(current)),trainingAuthorized:false}));
}
