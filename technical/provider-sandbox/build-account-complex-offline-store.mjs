// Generate a narrowly scoped account-store derivative from the pinned existing
// complex offline IndexedDB adapter. Never edit the pinned training engine.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const source=readFileSync("technical/advanced-tracking/complex-offline-store.fixture.mjs");
assert.equal(createHash("sha1").update("blob "+source.length+"\0").update(source).digest("hex"),"70610cf248fc494625904093d314c2fa4a90afd6");
let text=source.toString("utf8");
function exact(a,b){assert.equal(text.split(a).length,2,a);text=text.replace(a,b);}
text=text.replaceAll("from './","from '../advanced-tracking/");
exact("const id=x=>", "import {validateAccountComplexBinding} from './account-complex-offline-binding-candidate.mjs';\nconst indexKey='account-complex-download-v1';\nconst same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);\nconst match=(p,b)=>p&&p.packageId===b.packageId&&p.date===b.date&&p.baseVersion===b.baseVersion;\nconst id=x=>");
exact("export function createComplexOfflineStore(", "export function createAccountComplexOfflineStore(");
exact("||scope.epoch!==1)throw Error('scope');","||scope.epoch!==1||scope.tenant!=='fixture-bfit-personal'||scope.device!=='fixture-browser')throw Error('scope');");
exact("g=s.get(complexTimerKey);let result,error,denied;","g=s.get(complexTimerKey),ix=s.get(indexKey);let result,error,denied;");
// Check the account-package namespace within the very same read/write
// transaction, before creating a new account download. No TOCTOU gap.
exact("g.onsuccess=()=>{try{","const finish=()=>{try{");
exact("}catch(e){error=e;tx.abort();}};\n  });}finally{db.close();}", "}catch(e){error=e;tx.abort();}};\n    ix.onsuccess=()=>{try{\n      if(action.type!=='prepare'||ix.result!=null){finish();return;}\n      let count=0;const cursor=s.openCursor(IDBKeyRange.bound('complex-offline:','complex-offline:\\uffff'));\n      cursor.onsuccess=()=>{try{const row=cursor.result;if(!row){finish();return;}if(++count>128)throw Error('Too many local downloads');if(row.value?.package?.scope?.tenant==='fixture-bfit-personal')throw Error('Orphaned account download');row.continue();}catch(e){error=e;tx.abort();}};\n    }catch(e){error=e;tx.abort();}};\n  });}finally{db.close();}");
exact("const registry=g.result??null;", "const existing=ix.result??null;\n    if(existing!==null){if(!existing.scope||!same(existing.scope,scope)||!match(prior.package,validateAccountComplexBinding(existing.binding)))throw Error('Existing or orphaned account download');}\n    else if(prior.package!==null)throw Error('Missing original download binding');\n    let newBinding=null;\n    if(action.type==='prepare'){if(existing!==null)throw Error('Existing account download');newBinding=validateAccountComplexBinding(action.binding);if(newBinding.packageId!==action.packageId||newBinding.date!==action.report?.day?.date||newBinding.baseVersion!==action.report?.version)throw Error('Download binding mismatch');}\n    const registry=g.result??null;");
exact("const request=['prepare','append','observe-clock','review-clock'].includes(action.type)?{...action,now}:action;","const {binding:unusedBinding,...input}=action;\n    const request=['prepare','append','observe-clock','review-clock'].includes(input.type)?{...input,now}:input;");
exact("s.put(result,k);\n    }\n   }catch", "s.put(result,k);\n     if(newBinding){if(!match(result.package,newBinding))throw Error('Prepared package mismatch');s.put({scope:structuredClone(scope),binding:newBinding},indexKey);}\n     else if(prior.package&&result.package===null)s.delete(indexKey);\n    }\n   }catch");
text+=String.raw`
 // Discover a single locally downloaded day without live credentials.
 export async function discoverAccountComplexOffline({indexedDB:factory=globalThis.indexedDB}={}){
 const db=await new Promise((resolve,reject)=>{const r=factory.open('bfit-workspace-fixture-outbox-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('pending');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('blocked'));});
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('pending','readonly'),s=tx.objectStore('pending'),ix=s.get(indexKey);let result=null,error;
  tx.oncomplete=()=>error?reject(error):resolve(result);tx.onabort=()=>reject(error??tx.error??Error('aborted'));
  ix.onsuccess=()=>{try{
   const pointer=ix.result??null;
   if(pointer===null){
    let count=0;const q=s.openCursor(IDBKeyRange.bound('complex-offline:','complex-offline:\uffff'));
    q.onsuccess=()=>{try{const cur=q.result;if(!cur)return;if(++count>128)throw Error('Too many local downloads');if(cur.value?.package?.scope?.tenant==='fixture-bfit-personal')throw Error('Orphaned account download');cur.continue();}catch(e){error=e;tx.abort();}};return;
   }
   const scope=pointer.scope,binding=validateAccountComplexBinding(pointer.binding);
   if(!scope||Object.keys(scope).length!==4||![scope.tenant,scope.subject,scope.device].every(id)||scope.tenant!=='fixture-bfit-personal'||scope.device!=='fixture-browser'||scope.epoch!==1)throw Error('Invalid saved scope');
   const q=s.get(complexKey(JSON.stringify([scope.tenant,scope.subject,scope.device,scope.epoch])));
   q.onsuccess=()=>{try{const e=complexEnvelopeTransition(scope,q.result??null,{type:'read'});if(!match(e.package,binding))throw Error('Orphaned account download');result={scope:structuredClone(scope),binding};}catch(e){error=e;tx.abort();}};
  }catch(e){error=e;tx.abort();}};
 });}finally{db.close();}
 }
`;
writeFileSync(process.argv[2],text,{flag:"wx"});
