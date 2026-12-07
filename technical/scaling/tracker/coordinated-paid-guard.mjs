// Candidate asynchronous boundary for native paid guard calls. Not a production admission or auth mechanism.
// All participating callers (including inspect, which may mark interruptions) must use this one lock.
// Legacy writers, other origins, and independent safety ledger calls are NOT covered.
import {createPaidSessionGuard} from "./paid-session-guard.mjs";
const LOCK="bfit-native-training-write-v1";
export function createCoordinatedPaidGuard({plan,storage,ledger,locks,clock,admitted=false}){
 if(admitted!==true||typeof locks?.request!=="function")throw Error("Coordinated training storage is unavailable. Keep your records and review before training.");
 const guard=createPaidSessionGuard({plan,storage,ledger,...(clock?{clock}:{})});
 let failed=false;
 function invoke(method,args){
  if(failed)return Promise.reject(Error("Training record needs review. No new action was confirmed."));
  // Native calls remain synchronous within the exclusive section. Never retry an ambiguous mutation.
  return locks.request(LOCK,{mode:"exclusive"},()=>{
   if(failed)throw Error("Training record needs review.");
   // Native guard owns validation and error handling. A thrown native domain rejection is not itself an uncertain write.
   return guard[method](...args);
  });
 }
 // Expose no raw guard and no clear capability in this candidate.
 const api={source:guard.source,markUnavailable:()=>{failed=true;}};
 for(const method of ["inspect","begin","finish","report","abandon","requestReview","restore"]){
  api[method]=(...args)=>invoke(method,args);
 }
 return Object.freeze(api);
}
