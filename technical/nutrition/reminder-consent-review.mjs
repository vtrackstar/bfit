// Synthetic control fence for PR138's existing reminder decision. Never requests permission or sends.
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const fail=x=>{throw Error(x)};
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function emptyControl(owner){
 if(!id(owner))fail("owner");return {owner,generation:0,enabled:false,paused:false};
}
function validate(s,owner){
 if(!id(owner)||!exact(s,["owner","generation","enabled","paused"])||s.owner!==owner||!integer(s.generation)||typeof s.enabled!=="boolean"||typeof s.paused!=="boolean"||(!s.enabled&&s.paused))fail("control");
 return {...s};
}
export function changeControl(raw,owner,expectedGeneration,action,context){
 const s=validate(raw,owner);
 if(s.generation!==expectedGeneration||s.generation===Number.MAX_SAFE_INTEGER)fail("stale");
 if(!context||context.actor!==owner||context.verified!==true||context.fresh!==true)fail("identity");
 if(action==="disable"){s.enabled=false;s.paused=false;}
 else if(action==="pause"){if(!s.enabled)fail("disabled");s.paused=true;}
 else if(action==="enable"||action==="resume"){
  if(context.explicitConsent!==true||context.accountActive!==true||context.deletionPending!==false||context.permission!=="granted"||context.subscriptionActive!==true)fail("consent");
  if(action==="resume"&&(!s.enabled||!s.paused))fail("not-paused");
  s.enabled=true;s.paused=false;
 }else fail("action");
 s.generation++;return s;
}
// Called with fresh authoritative state before claim and again before dispatch.
// This is NOT atomic claim/send, does not replace PR138, and cannot recall queued OS messages.
export function checkFence(raw,claim,context){
 try{
  if(!context||context.verified!==true||context.fresh!==true||context.accountActive!==true||context.deletionPending!==false||context.permission!=="granted"||context.subscriptionActive!==true||context.habitActive!==true||context.habitOptIn!==true||context.habitDone!==false)return {allowed:false,send:false};
  const s=validate(raw,context.owner);
  if(!exact(claim,["owner","generation","habitId"])||claim.owner!==s.owner||!id(claim.habitId)||claim.habitId!==context.habitId||claim.generation!==s.generation||!s.enabled||s.paused)return {allowed:false,send:false};
  return {allowed:true,send:false};
 }catch{return {allowed:false,send:false};}
}
