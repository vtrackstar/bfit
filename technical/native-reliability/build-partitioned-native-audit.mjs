// Fresh, separate diagnostic DB; preserve original candidate and native decision code.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,existsSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
const source="consolidated-app-audit",root="partitioned-native-audit",path="runtime/common-transaction.fixture.mjs";
assert(!existsSync(root));cpSync(source,root,{recursive:true,errorOnExist:true});
const original=readFileSync(join(root,path),"utf8");
let s=original;
const rep=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,b);};
rep('const DB="bfit-local-public-writer-rehearsal-v1",STORE="authority",KEY="snapshot";','const DB="bfit-local-public-row-experiment-v1",STORE="authority",KEY="snapshot",ROW_STORE="record-rows";');
rep("r.result.createObjectStore(STORE);","r.result.createObjectStore(STORE);r.result.createObjectStore(ROW_STORE);");
const start=s.indexOf("async function run(idb,fn,"),end=s.indexOf("async function initializeUnwrapped(",start);
assert(start>=0&&end>start&&s.slice(start,end).includes("const os=t.objectStore(STORE),r=os.get(KEY);"));
const replacement=String.raw`async function run(idb,fn,{write=true,create=write}={}){
 if(write&&!REHEARSAL&&!PUBLIC_WRITE_ADMITTED)fail("Production cutover not admitted");
 const db=await connection(idb,{create});
 try{return await new Promise((resolve,reject)=>{
  let t,value,error;
  try{t=write?db.transaction([STORE,ROW_STORE],"readwrite",{durability:"strict"}):db.transaction([STORE,ROW_STORE],"readonly");if(write&&t.durability!=="strict"){t.abort();reject(Error("Strict durability unavailable"));return;}}catch(e){reject(e);return;}
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error||t.error||Error("Diagnostic transaction aborted"));
  const meta=t.objectStore(STORE),rows=t.objectStore(ROW_STORE),m=meta.get(KEY),all=rows.getAll(),keys=rows.getAllKeys();
  let done=0;
  const ready=()=>{if(++done!==3)return;try{
   const x=m.result,stored=all.result,ids=keys.result;
   let current,order=0;
   if(x===undefined){if(stored.length)fail("Orphan partitioned rows");}
   else{
    if(!x||Object.keys(x).sort().join(",")!=="nextOrder,quarantined,revision,schema"||!Number.isSafeInteger(x.nextOrder)||x.nextOrder<0)fail("Invalid partitioned metadata");
    order=x.nextOrder;const seen=new Set();
    for(let i=0;i<stored.length;i++){const row=stored[i];if(!row||row.key!==ids[i]||!Number.isSafeInteger(row.order)||row.order<0||row.order>=order||seen.has(row.order))fail("Invalid partitioned row");seen.add(row.order);}
    current=valid({schema:x.schema,revision:x.revision,quarantined:x.quarantined,rows:[...stored].sort((a,b)=>a.order-b.order).map(r=>[r.key,r.value])});
   }
   const prior=new Map(stored.map(r=>[r.key,r]));let wrote=false;
   function persist(next,key,adding){
    if(!write||wrote||key!==KEY||adding!==(current===undefined))fail("Unexpected snapshot write");
    wrote=true;next=valid(next);
    const newKeys=new Set(next.rows.map(([k])=>k));for(const k of prior.keys())if(!newKeys.has(k))rows.delete(k);
    let last=-1,append=false;
    for(const [k,v] of next.rows){
     const old=prior.get(k);if(!old||old.order<=last)append=true;
     const position=append?order++:old.order;last=position;
     if(!Number.isSafeInteger(order))fail("Partitioned order exhausted");
     if(!old||old.value!==v||old.order!==position)rows.put({key:k,value:v,order:position},k);
    }
    meta.put({schema:next.schema,revision:next.revision,quarantined:next.quarantined,nextOrder:order},KEY);
   }
   value=fn(current,{add:(next,k)=>persist(next,k,true),put:(next,k)=>persist(next,k,false)});
  }catch(e){error=e;t.abort();}};
  m.onsuccess=ready;all.onsuccess=ready;keys.onsuccess=ready;
 });}finally{db.close();}
}
`;
s=s.slice(0,start)+replacement+s.slice(end);
assert(s.includes("async function observeRead")&&s.includes("export async function stageProtectedArchive")&&s.includes("const PUBLIC_WRITE_ADMITTED=false;"));
writeFileSync(join(root,path),s);execFileSync(process.execPath,["--check",join(root,path)],{stdio:"inherit"});
const mp=join(root,"app/package-inventory.json"),manifest=JSON.parse(readFileSync(mp));
manifest.scope="private partitioned native audit; fresh diagnostic database only";
for(const e of manifest.entries){const b=readFileSync(join(root,e.path));e.bytes=b.length;e.gzipBytes=gzipSync(b).length;e.sha256=createHash("sha256").update(b).digest("hex");}
manifest.stats.bytes=manifest.entries.reduce((n,e)=>n+e.bytes,0);manifest.stats.gzipBytesEstimate=manifest.entries.reduce((n,e)=>n+e.gzipBytes,0);
writeFileSync(mp,JSON.stringify(manifest,null,2));
console.log(JSON.stringify({scope:manifest.scope,sourceAuthoritySha256:createHash("sha256").update(original).digest("hex"),releaseAdmission:false}));
