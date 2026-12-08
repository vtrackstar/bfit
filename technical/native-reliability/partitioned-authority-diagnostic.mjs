// Isolated v2 experiment, not a migration, restore or production authority.
// Preserve canonical snapshot ordering while writing only changed row values.
const DB="bfit-partitioned-authority-diagnostic-v1",META="meta",ROWS="rows",KEY="authority";
const fail=m=>{throw Error(m)};
function valid(s){
 if(!s||Object.keys(s).sort().join(",")!=="quarantined,revision,rows,schema"||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.quarantined!=="boolean"||!Array.isArray(s.rows)||s.rows.length>10000)fail("Invalid partitioned snapshot");
 const seen=new Set();let size=0;
 for(const p of s.rows){if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="string"||!p[0].startsWith("bfit-")||typeof p[1]!=="string"||seen.has(p[0]))fail("Invalid row");seen.add(p[0]);size+=p[0].length+p[1].length;if(size>8000000)fail("Record limit");}
 return s;
}
function open(idb){
 if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")fail("Diagnostic loopback only");
 return new Promise((resolve,reject)=>{const q=idb.open(DB,1);q.onupgradeneeded=()=>{q.result.createObjectStore(META);q.result.createObjectStore(ROWS);};q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("Blocked"));q.onsuccess=()=>{const d=q.result;d.onversionchange=()=>d.close();resolve(d);};});
}
async function transact(idb,write,fn){
 const db=await open(idb);try{return await new Promise((resolve,reject)=>{
  let t,result,error;
  try{t=write?db.transaction([META,ROWS],"readwrite",{durability:"strict"}):db.transaction([META,ROWS],"readonly");if(write&&t.durability!=="strict")throw Error("Strict durability unavailable");}catch(e){try{t?.abort();}catch{}reject(e);return;}
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Aborted"));
  const meta=t.objectStore(META),rows=t.objectStore(ROWS),m=meta.get(KEY),all=rows.getAll();
  let completed=0;
  const ready=()=>{if(++completed!==2)return;try{
   let snapshot;
   if(m.result===undefined){if(all.result.length)fail("Orphan rows");}
   else{
    const x=m.result;if(!x||!Number.isSafeInteger(x.nextOrder)||x.nextOrder<0)fail("Invalid metadata");
    const sorted=all.result.sort((a,b)=>a.order-b.order),order=new Set();
    for(const row of sorted){if(!Number.isSafeInteger(row.order)||row.order<0||row.order>=x.nextOrder||order.has(row.order))fail("Invalid row order");order.add(row.order);}
    snapshot=valid({schema:1,revision:x.revision,quarantined:x.quarantined,rows:sorted.map(r=>[r.key,r.value])});
   }
   result=fn(snapshot,{meta,rows,stored:all.result,nextOrder:m.result?.nextOrder??0});
  }catch(e){error=e;t.abort();}};
  m.onsuccess=ready;all.onsuccess=ready;
 });}finally{db.close();}
}
const metadata=(s,nextOrder)=>({revision:s.revision,quarantined:s.quarantined,nextOrder});
export async function seed(idb,s,confirmed){
 if(confirmed!==true)fail("Explicit synthetic seed only");s=valid(structuredClone(s));
 return transact(idb,true,(old,{meta,rows})=>{if(old!==undefined)fail("Existing experiment");for(const [i,[key,value]] of s.rows.entries())rows.add({key,value,order:i},key);meta.add(metadata(s,s.rows.length),KEY);return true;});
}
export function inspect(idb){return transact(idb,false,s=>s===undefined?null:structuredClone(s));}
export function mutate(idb,{expectedRevision,decide,injectAbort=false}){
 return transact(idb,true,(s,{meta,rows,stored,nextOrder})=>{
  if(!s||s.quarantined)fail("Unavailable authority");
  if(expectedRevision!==s.revision)return {ok:false,revision:s.revision,puts:0,logicalBytes:0};
  const map=new Map(s.rows),old=new Map(stored.map(r=>[r.key,r])),touched=new Set(),removed=new Set();
  let keys=null;
  const store={get length(){return map.size},key:i=>(keys??=[...map.keys()])[i]??null,getItem:k=>map.get(k)??null,setItem(k,v){k=String(k);if(!map.has(k))keys=null;map.set(k,String(v));touched.add(k);},removeItem(k){if(map.delete(k)){keys=null;touched.add(k);removed.add(k);}}};
  let result;try{result=decide(store);if(!result||typeof result.ok!=="boolean"||typeof result.then==="function")fail("Invalid synchronous outcome");}catch(e){result={ok:false,quarantine:true,error:String(e)};}
  const changed=JSON.stringify([...map])!==JSON.stringify(s.rows),quarantined=result.quarantine===true||(!result.ok&&changed);
  if(!changed&&!quarantined)return {ok:result.ok,revision:s.revision,puts:0,logicalBytes:0};
  if(s.revision===Number.MAX_SAFE_INTEGER)fail("Revision exhausted");
  const next=valid({schema:1,revision:s.revision+1,quarantined,rows:[...map]});
  let puts=0,logicalBytes=0;
  const write=(os,k,v)=>{os.put(v,k);puts++;logicalBytes+=new TextEncoder().encode(JSON.stringify(v)).length;};
  for(const key of touched)if(!map.has(key)&&old.has(key))rows.delete(key);
  // Iterate canonical order, not touch order, including delete/reinsert.
  for(const [key,value] of next.rows){if(!touched.has(key))continue;const prior=old.get(key);if(prior&&!removed.has(key)&&prior.value===value)continue;write(rows,key,{key,value,order:prior&&!removed.has(key)?prior.order:nextOrder++});}
  if(!Number.isSafeInteger(nextOrder))fail("Order exhausted");
  write(meta,KEY,metadata(next,nextOrder));
  if(injectAbort)meta.transaction.abort();
  return {ok:result.ok&&!quarantined,revision:next.revision,puts,logicalBytes};
 });
}
