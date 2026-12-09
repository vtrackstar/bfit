// Account conflict presentation only. Never select a winning training record,
 // merge prescriptions, clear safety evidence, or authorize writes.
import {nativeKeys} from "./connected-family-coverage.mjs";
const keys=new Set(nativeKeys);
const safety=k=>/^bfit-safety-v1:[a-z0-9:_-]{1,200}$/i.test(k);
const boundary=Object.freeze({uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false});
const result=(state,details={})=>({state,...details,...boundary});
function read(s,subject){
 if(!s||s.subject!==subject||!Number.isSafeInteger(s.revision)||s.revision<1||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("Invalid snapshot");
 const m=new Map();let size=0;
 for(const r of s.rows){
  if(!Array.isArray(r)||r.length!==2||typeof r[0]!=="string"||(!keys.has(r[0])&&!safety(r[0]))||typeof r[1]!=="string"||m.has(r[0]))throw Error("Invalid record");
  size+=r[0].length+r[1].length;if(size>8000000)throw Error("Snapshot limit");
  const v=JSON.parse(r[1]);if(v===null||typeof v!=="object")throw Error("Invalid record shape");
  m.set(...r);
 }
 return m;
}
export function describeAccountConflict({subject,base,local,remote,fictional=false}={}){
 try{
  if(fictional!==true||typeof subject!=="string"||!/^fixture-[a-z0-9-]{1,80}$/.test(subject))return result("review-unavailable");
  [base,local,remote]=structuredClone([base,local,remote]);
  const a=read(base,subject),b=read(local,subject),c=read(remote,subject);
  const inventory=[...new Set([...a.keys(),...b.keys(),...c.keys()])];
  if(local.revision<base.revision||remote.revision<base.revision)return result("review-unavailable");
  if(inventory.some(k=>safety(k)))return result("safety-review");
  const localChanges=inventory.filter(k=>a.get(k)!==b.get(k)),remoteChanges=inventory.filter(k=>a.get(k)!==c.get(k));
  if(local.revision===base.revision&&localChanges.length||remote.revision===base.revision&&remoteChanges.length)return result("review-unavailable");
  if(inventory.some(k=>a.has(k)&&(!b.has(k)||!c.has(k))))return result("missing-record-review");
  if(inventory.some(k=>!a.has(k)))return result("new-program-review");
  const overlap=localChanges.filter(k=>remoteChanges.includes(k)&&b.get(k)!==c.get(k));
  const details={localChangedPrograms:localChanges.length,accountChangedPrograms:remoteChanges.length,conflictingPrograms:overlap.length};
  if(overlap.length)return result("same-program-conflict",details);
  if(localChanges.length&&remoteChanges.length)return result(inventory.every(k=>b.get(k)===c.get(k))?"matching-changes-review":"separate-changes-review",details);
  if(localChanges.length)return result("device-changes-review",details);
  if(remoteChanges.length)return result("account-changes-review",details);
  return result("no-record-difference",details);
 }catch{return result("review-unavailable");}
}
