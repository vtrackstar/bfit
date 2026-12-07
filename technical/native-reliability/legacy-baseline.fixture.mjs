// Private rehearsal: bind an observed legacy baseline to the SAME authority
// snapshot. No alternate training ledger, no deletion or auto-clear.
import {captureLegacyMigrationRows} from "../app-integration/local-production-isolation.mjs";
import {inspectFixture,mutateFixture} from "./common-transaction.fixture.mjs";
const KEY="bfit-fixture-cutover-baseline-v1";
const encode=rows=>JSON.stringify(rows);
const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,"0")).join("");
const denied=reason=>({status:"review-required",reason,trainingAuthorized:false,writeAuthorized:false,restoreAuthorized:false});
export function createLegacyBaseline({storage,idb}){
 if(location.origin!=="http://127.0.0.1:8765")throw Error("Diagnostic only");
 const scan=()=>encode(captureLegacyMigrationRows(storage));
 async function establish({confirmed=false}={}){
  if(confirmed!==true)return denied("Explicit baseline review required");
  try{
   const raw=scan(),hash=await digest(raw);
   const result=await mutateFixture(idb,{allowStaleSafety:true,decide:s=>{
    if(s.getItem(KEY)!==null)return {ok:false,error:"Existing baseline; never replace"};
    if(scan()!==raw)return {ok:false,quarantine:true,error:"Legacy records changed"};
    s.setItem(KEY,JSON.stringify({version:1,sha256:hash}));return {ok:true};
   }});
   return result.ok?{status:"baseline-recorded",trainingAuthorized:false,writeAuthorized:false,restoreAuthorized:false}:denied("Baseline not recorded");
  }catch{return denied("Storage unavailable");}
 }
 async function check(){
  let raw,hash;try{raw=scan();hash=await digest(raw);}catch{}
  try{
   const inspected=await inspectFixture(idb);
   if(inspected.status!=="ready")return denied("Authority unavailable or quarantined");
   const r=await mutateFixture(idb,{allowStaleSafety:true,decide:s=>{
    let expected;try{expected=JSON.parse(s.getItem(KEY));}catch{}
    let unchanged=false;
    try{unchanged=expected?.version===1&&/^[a-f0-9]{64}$/.test(expected.sha256)&&expected.sha256===hash&&scan()===raw;}catch{}
    if(!unchanged)return {ok:false,quarantine:true,error:"Legacy baseline missing or changed"};
    return {ok:true};
   }});
   return r.ok?{status:"unchanged-observation",trainingAuthorized:false,writeAuthorized:false,restoreAuthorized:false}:denied("Website records changed or baseline unavailable");
  }catch{return denied("Unable to confirm records");}
 }
 return Object.freeze({establish,check});
}
