// Diagnostic only. Existing website data stays untouched; staging does not activate training.
import {captureLegacyMigrationRows,createLegacyChangeGuard} from "../app-integration/local-production-isolation.mjs";
import {inspectFixture,stageQuarantinedFixture,validateFixtureSnapshot} from "./common-transaction.fixture.mjs";
const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,"0")).join("");
export function createWebsiteCarryover({storage,idb,reviewNativeSnapshot}){
 if(location.origin!=="http://127.0.0.1:8765"||typeof reviewNativeSnapshot!=="function")throw Error("Diagnostic migration only");
 const guard=createLegacyChangeGuard(storage);let reviewed=null,consumed=false;
 const deny=reason=>({status:"review-required",reason,trainingAuthorized:false,restoreAuthorized:false});
 function capture(){
  if(guard.check().status!=="unchanged-observation")throw Error("Website records changed or unavailable");
  const all=captureLegacyMigrationRows(storage);
  const rows=all.filter(([k])=>keys.has(k)||k.startsWith("bfit-safety-v1:"));
  const snapshot=validateFixtureSnapshot({schema:1,revision:0,quarantined:true,rows});
  const native=reviewNativeSnapshot(snapshot);
  if(native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.attempt==="invalid")throw Error("Native or safety evidence needs review");
  return {all,snapshot,native};
 }
 async function review(){
  reviewed=null;if(consumed)return deny("Already staged; retain current records");
  try{
   const captured=capture();if(!captured.snapshot.rows.length)return deny("No observed native or safety records");
   const destination=await inspectFixture(idb);
   if(destination.status!=="missing")return deny("Existing or unavailable destination; do not replace");
   const token=await digest(captured.all);
   if(guard.check().status!=="unchanged-observation")return deny("Website records changed");
   reviewed={...captured,token};
   return {status:"ready-for-quarantine-review",token,native:captured.native,recordCount:captured.snapshot.rows.length,otherRecordsRetainedOnWebsite:captured.all.length-captured.snapshot.rows.length,completeHistoryProven:false,trainingAuthorized:false,restoreAuthorized:false};
  }catch{return deny("Website records unavailable or invalid");}
 }
 async function stage({confirmed=false,token}={}){
  if(consumed||confirmed!==true||!reviewed||token!==reviewed.token)return deny("Explicit matching review required");
  const prior=reviewed;reviewed=null;
  try{
   const current=capture();
   if(!same(current.all,prior.all)||guard.check().status!=="unchanged-observation")return deny("Website records changed");
   // Persist the reviewed source fingerprint in the same atomic staged snapshot.
   // This survives reload/interruption and is not an authorization or raw duplicate.
   const snapshot=validateFixtureSnapshot({...current.snapshot,rows:[...current.snapshot.rows,["bfit-fixture-cutover-baseline-v1",JSON.stringify({version:1,sha256:prior.token})]]});
   const result=await stageQuarantinedFixture(idb,snapshot,{confirmed:true});
   consumed=true;
   // A change during the asynchronous transaction cannot authorize use of the
   // copy. Both pre- and post-check outcomes remain quarantined; no deletion.
   const sourceChanged=guard.check().status!=="unchanged-observation";
   return {...result,sourceChanged,completeHistoryProven:false,trainingAuthorized:false,restoreAuthorized:false};
  }catch{return deny("Staging refused; preserve both sources");}
 }
 return Object.freeze({review,stage,observe:event=>guard.observe(event)});
}
