// Server-only QA candidate. No endpoint, signer, or mutation.
// Fresh provider session and consent required; a stale write ticket is never
// accepted as a credential. Receipt lookup returns only exact batch metadata.
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
import {createMixedInventoryLoader} from "./hosted-mixed-inventory-candidate.mjs";
import {sha} from "./portable-mixed-codec-candidate.mjs";
const F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const KEYS=["batchId","baseRevision","baseDigest","finalRevision","finalDigest","bundleDigest"];
const HEX=/^[0-9a-f]{64}$/,ID=/^fixture-provider-[a-z0-9-]{1,63}$/;
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hold=()=>({status:"review-required",releaseAdmission:false});
export function createMixedReceiptReview({publishableKey,qaAccount,qaSubject,fetcher=fetch,clock=Date.now,transition=false}={}){
 const get=createHostedMixedAccountContext({publishableKey,fetcher,clock});
 return async (authorization,input)=>{
  try{
   if(!exact(input,KEYS)||!ID.test(input.batchId??"")||!nat(input.baseRevision)||!nat(input.finalRevision)||input.finalRevision<=input.baseRevision||input.finalRevision-input.baseRevision>(transition===true?101:100)||![input.baseDigest,input.finalDigest,input.bundleDigest].every(x=>HEX.test(x??"")))return hold();
   const request=structuredClone(input),bound=await get(authorization,qaAccount);
   if(!bound||bound.context.subject!==qaSubject)return hold();
   const context=Object.fromEntries(F.map(k=>[k,bound.context[k]]));
   const load=createMixedInventoryLoader({publishableKey,authorization,qaAccount,qaSubject,fetcher,includeVerifiedReceipts:true});
   const stored=await load(context);
   if(!stored||!Object.hasOwn(stored.receipts,request.batchId))return hold();
   const receipt=stored.receipts[request.batchId];
   if(receipt.firstRevision!==request.baseRevision+(transition===true?2:1)||receipt.finalRevision!==request.finalRevision)return hold();
   let prefix=[];
   if(transition===true){
    const t=stored.events.find(e=>e.revision===request.baseRevision+1);
    if(!t||t.intent!=="fixture-format-transition"||t.baseDigest!==request.baseDigest||t.nextDigest!==receipt.baseDigest||JSON.parse(t.body.raw).domain!=="mixed-format-transition")return hold();
    prefix=[t];
   }else if(receipt.baseDigest!==request.baseDigest)return hold();
   // Reconstruct the exact signer bundle in its original outer field order.
   // JSONB object ordering may differ; the original inner raw bytes are intact.
   const events=stored.events.filter(e=>e.revision>=receipt.firstRevision&&e.revision<=receipt.finalRevision);
   if(events.length!==receipt.eventDigests.length||events.at(-1)?.nextDigest!==request.finalDigest)return hold();
   const bundle=[...prefix,...events].map(e=>{
    if(e!==prefix[0]&&JSON.parse(e.body.raw).event?.domain!=="advanced-command")throw Error("scope");
    return {revision:e.revision,intent:e.intent,baseDigest:e.baseDigest,nextDigest:e.nextDigest,fingerprint:e.fingerprint,body:{format:e.body.format,raw:e.body.raw}};
   });
   if(await sha(JSON.stringify(bundle))!==request.bundleDigest)return hold();
   const after=await bound.recheck(),now=clock();
   if(!after||F.some(k=>after[k]!==context[k])||!nat(now)||now>=Math.min(bound.context.expiresAt,after.expiresAt))return hold();
   return {status:"fixture-receipt-verified",batchId:request.batchId,revision:request.finalRevision,digest:request.finalDigest,writeAuthorized:false,releaseAdmission:false};
  }catch{return hold();}
 };
}
