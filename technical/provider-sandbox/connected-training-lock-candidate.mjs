// Private integration: one origin-wide lock for connected training operations.
// Every participating account handler must use this same lock. Unsupported
// browsers hold new account writes; existing local guest recording is unchanged.
const name="bfit-connected-training-review-v1";
export async function withConnectedTrainingLock(fn,{locks=globalThis.navigator?.locks}={}){
 if(!locks||typeof locks.request!=="function"||typeof fn!=="function")throw Error("Connected review unavailable");
 return locks.request(name,{mode:"exclusive",ifAvailable:true},async lock=>{
  if(!lock)throw Error("Another account review is active");
  return fn();
 });
}
