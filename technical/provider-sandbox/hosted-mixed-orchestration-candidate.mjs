// Staged server module only. No HTTP route or live deployment.
// Trusted server configuration, not request input, owns account/key/enablement.
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
import {createMixedInventoryLoader} from "./hosted-mixed-inventory-candidate.mjs";
import {createHostedMixedWorkoutReview} from "./hosted-mixed-workout-review-candidate.mjs";
import {createMixedReceiptReview} from "./hosted-mixed-receipt-candidate.mjs";
import {signAppend} from "./portable-mixed-append-candidate.mjs";
import {signTransition} from "./portable-mixed-transition-candidate.mjs";
import {encodeCandidate} from "./portable-mixed-codec-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co",F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const HEX=/^[a-f0-9]{64}$/,ID=/^fixture-provider-[a-z0-9-]{1,63}$/;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hold=()=>({status:"review-required",releaseAdmission:false});
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const size=s=>new TextEncoder().encode(s).length;
export function createMixedOrchestrator({enabled=false,publishableKey,qaAccount,qaSubject,appendKey,transitionKey,writeEnabled=true,writeAllowed=()=>true,fetcher=fetch,clock=Date.now}={}){
 if(enabled!==true)return async()=>hold();
 if(writeEnabled===true&&(!appendKey||!transitionKey||appendKey.kid===transitionKey.kid||appendKey.key===transitionKey.key))throw Error("distinct QA key configuration");
 const get=createHostedMixedAccountContext({publishableKey,fetcher,clock});
 return async (authorization,request)=>{
  let receiptInput=null,operation=null;
  try{
   if(!request||typeof request!=="object")return hold();
   operation=request.operation;
   if(operation==="append-intent"||operation==="transition-intent"){
    if(!exact(request,["operation","intent"]))return hold();
    return await createMixedReceiptReview({publishableKey,qaAccount,qaSubject,fetcher,clock,transition:operation==="transition-intent",originalIntent:true})(authorization,request.intent);
   }
   if(operation==="receipt"||operation==="transition-receipt"){
    if(!exact(request,["operation","receipt"]))return hold();
    return await createMixedReceiptReview({publishableKey,qaAccount,qaSubject,fetcher,clock,transition:operation==="transition-receipt"})(authorization,request.receipt);
   }
   if(writeEnabled!==true||writeAllowed()!==true)return hold();
   if(!["append","transition"].includes(operation)||!exact(request,["operation","batchId","baseRevision","baseDigest","commands","explicit"])||request.explicit!==true||!ID.test(request.batchId??"")||!nat(request.baseRevision)||!HEX.test(request.baseDigest??"")||!Array.isArray(request.commands)||request.commands.length<1||request.commands.length>100||size(JSON.stringify(request))>1048576)return hold();
   request=structuredClone(request);
   const bound=await get(authorization,qaAccount);
   if(!bound||bound.context.subject!==qaSubject)return hold();
   const context=bound.context,lookup=Object.fromEntries(F.map(k=>[k,context[k]]));
   const recheck=async()=>{const fresh=await bound.recheck();return fresh&&F.every(k=>fresh[k]===context[k])?fresh:null;};
   const legacy=operation==="transition";
   const load=createMixedInventoryLoader({publishableKey,authorization,qaAccount,qaSubject,fetcher,legacyOnly:legacy});
   const snapshot=await load(lookup);
   if(!snapshot)return hold();
   const h=legacy?snapshot.head:snapshot;
   if(h.revision!==request.baseRevision||h.digest!==request.baseDigest)return hold();
   const commandsRaw=JSON.stringify(request.commands);
   if(writeAllowed()!==true)return hold();
   let signed;
   if(legacy){
    signed=await signTransition({inventory:snapshot,batchId:request.batchId,commandsRaw,context,recheck,key:transitionKey.key,kid:transitionKey.kid,clock});
   }else{
    // The verified snapshot can be reused only for the exact same context;
    // SQL independently checks the current head and session before commit.
    const review=await createHostedMixedWorkoutReview({publishableKey,fetcher,clock,qaAccount,qaSubject,encodeCandidate,loadVerifiedHead:async c=>F.every(k=>c[k]===lookup[k])?snapshot:null})(authorization,{batchId:request.batchId,baseRevision:request.baseRevision,baseDigest:request.baseDigest,commands:request.commands});
    if(review.status!=="qa-workout-reviewed")return hold();
    if(writeAllowed()!==true)return hold();
    signed=await signAppend({snapshot,review,commandsRaw,context,recheck,key:appendKey.key,kid:appendKey.kid,clock});
   }
   if(writeAllowed()!==true)return hold();
   const e=JSON.parse(signed.envelopeRaw);
   receiptInput=Object.fromEntries(["batchId","baseRevision","baseDigest","finalRevision","finalDigest","bundleDigest"].map(k=>[k,e[k]]));
   // No signed envelope or key is ever returned. A timeout or invalid response
   // is an unknown outcome, not permission to submit a new batch.
   const r=await fetcher(BASE+"/rest/v1/rpc/bfit_fixture_portable_append",{method:"POST",headers:{apikey:publishableKey,authorization,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({p_envelope:signed.envelopeRaw,p_tag:signed.tag,p_bundle:signed.bundleRaw}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
   if(r.ok&&r.headers.get("content-type")?.includes("application/json")&&r.body){
    const rd=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
    try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>4096){await rd.cancel();throw Error("bound");}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{rd.releaseLock();}
    const v=JSON.parse(raw);
    if(exact(v,["status","releaseAdmission"])&&v.status==="review-required"&&v.releaseAdmission===false)return hold();
   }
  }catch{if(!receiptInput)return hold();}
  if(!receiptInput)return hold();
  const verified=await createMixedReceiptReview({publishableKey,qaAccount,qaSubject,fetcher,clock,transition:operation==="transition"})(authorization,receiptInput);
  if(verified.status==="fixture-receipt-verified")return {...verified,receipt:receiptInput};
  return {status:"outcome-unconfirmed",receipt:receiptInput,operation:operation==="transition"?"transition-receipt":"receipt",releaseAdmission:false};
 };
}
