// Isolated cutover rehearsal. No production install, no new ledger or writer.
import {createLegacyChangeGuard} from "../app-integration/local-production-isolation.mjs";
import {inspectFixture,mutateFixture} from "./common-transaction.fixture.mjs";
export function createCutoverMonitor({storage,idb}){
 if(location.origin!=="http://127.0.0.1:8765")throw Error("Diagnostic only");
 const guard=createLegacyChangeGuard(storage);
 let pending=null;
 async function persist(){
  const result=await inspectFixture(idb);
  if(result.status==="quarantined")return {status:"conflict-quarantined",confirmed:true,trainingAuthorized:false};
  if(result.status!=="ready")return {status:"review-required",confirmed:false,trainingAuthorized:false};
  try{
   // Use the same atomic authority transaction; no row replacement, no
   // clearing safety or rewriting history. A stale revision cannot bypass stop.
   await mutateFixture(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Website record conflict"})});
  }catch{}
  const check=await inspectFixture(idb);
  return {status:check.status==="quarantined"?"conflict-quarantined":"review-required",confirmed:check.status==="quarantined",trainingAuthorized:false};
 }
 function check(){
  const observed=guard.check();
  if(observed.status!=="review-required")return Promise.resolve({status:"unchanged-observation",confirmed:false,trainingAuthorized:false});
  if(!pending)pending=persist().finally(()=>{pending=null;});
  return pending;
 }
 function observe(event){guard.observe(event);return check();}
 return Object.freeze({check,observe});
}
