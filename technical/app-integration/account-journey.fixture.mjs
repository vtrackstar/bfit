// Provider-independent account VIEW rehearsal; not authentication or session authority.
const kinds=new Set(["create","sign-in","recover"]);
const proofKeys=["subject","epoch","verified","fresh","lifecycle"];
const validProof=p=>p&&Object.keys(p).length===proofKeys.length&&proofKeys.every(k=>Object.hasOwn(p,k))&&/^fixture-[a-z0-9-]{1,80}$/.test(p.subject||"")&&Number.isSafeInteger(p.epoch)&&p.epoch>=0&&p.verified===true&&p.fresh===true&&["active","paused","deletion-review"].includes(p.lifecycle);
export function createAccountJourney(){
 let state="guest",generation=0,pending=null,identity=null;
 const view=()=>Object.freeze({state,generation,accountVisible:state==="settings",guestAvailable:true,automaticUpload:false,trainingAuthorized:false,productionEnabled:false});
 const reset=next=>{generation++;pending=null;identity=null;state=next;return view();};
 function begin(kind){
  if(!kinds.has(kind)||!["guest","unavailable"].includes(state))return null;
  generation++;state="pending";pending=Object.freeze({kind,generation});return pending;
 }
 function finish(intent,proof){
  if(!pending||state!=="pending"||intent!==pending)return view();
  pending=null;
  if(!validProof(proof))return reset("unavailable");
  // Recovery must return through fresh sign-in. No recovered credential is retained.
  if(intent.kind==="recover")return reset("recovery-reviewed");
  identity={subject:proof.subject,epoch:proof.epoch};state=proof.lifecycle==="active"?"settings":"unavailable";
  if(state!=="settings")identity=null;
  return view();
 }
 function observe(proof){
  if(state!=="settings")return view();
  if(!validProof(proof)||proof.lifecycle!=="active"||identity.subject!==proof.subject||identity.epoch!==proof.epoch)return reset("unavailable");
  return view();
 }
 return Object.freeze({view,begin,finish,observe,cancel:()=>reset("guest"),signOut:()=>reset("guest"),returnToGuest:()=>reset("guest")});
}
