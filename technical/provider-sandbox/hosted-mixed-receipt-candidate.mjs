// Server-only QA candidate. No endpoint, signer, or mutation.
// Fresh provider session and consent required; a stale write ticket is never
// accepted as a credential. Receipt lookup returns only exact batch metadata.
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
import {createMixedInventoryLoader} from "./hosted-mixed-inventory-candidate.mjs";
import {sha,parse,render,field} from "./portable-mixed-codec-candidate.mjs";
const F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const KEYS=["batchId","baseRevision","baseDigest","finalRevision","finalDigest","bundleDigest"];
const HEX=/^[0-9a-f]{64}$/,ID=/^fixture-provider-[a-z0-9-]{1,63}$/;
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hold=()=>({status:"review-required",releaseAdmission:false});
export function createMixedReceiptReview({publishableKey,qaAccount,qaSubject,fetcher=fetch,clock=Date.now,transition=false,originalIntent=false}={}){
 const get=createHostedMixedAccountContext({publishableKey,fetcher,clock});
 return async (authorization,input)=>{
  try{
   if(originalIntent===true){
    if(!exact(input,["batchId","baseRevision","baseDigest","commands"])||!ID.test(input.batchId??"")||!nat(input.baseRevision)||!HEX.test(input.baseDigest??"")||!Array.isArray(input.commands)||input.commands.length<1||input.commands.length>100||new TextEncoder().encode(JSON.stringify(input.commands)).length>1048576)return hold();
   }else if(!exact(input,KEYS)||!ID.test(input.batchId??"")||!nat(input.baseRevision)||!nat(input.finalRevision)||input.finalRevision<=input.baseRevision||input.finalRevision-input.baseRevision>(transition===true?101:100)||![input.baseDigest,input.finalDigest,input.bundleDigest].every(x=>HEX.test(x??"")))return hold();
   const request=structuredClone(input),bound=await get(authorization,qaAccount);
   if(!bound||bound.context.subject!==qaSubject)return hold();
   const context=Object.fromEntries(F.map(k=>[k,bound.context[k]]));
   const load=createMixedInventoryLoader({publishableKey,authorization,qaAccount,qaSubject,fetcher,includeVerifiedReceipts:true});
   const stored=await load(context);
   if(!stored||!Object.hasOwn(stored.receipts,request.batchId))return hold();
   const receipt=stored.receipts[request.batchId];
   if(receipt.firstRevision!==request.baseRevision+(transition===true?2:1)||(originalIntent!==true&&receipt.finalRevision!==request.finalRevision))return hold();
   let prefix=[];
   if(transition===true){
    const t=stored.events.find(e=>e.revision===request.baseRevision+1);
    if(!t||t.intent!=="fixture-format-transition"||t.baseDigest!==request.baseDigest||t.nextDigest!==receipt.baseDigest||JSON.parse(t.body.raw).domain!=="mixed-format-transition")return hold();
    prefix=[t];
   }else if(receipt.baseDigest!==request.baseDigest)return hold();
   // Reconstruct the exact signer bundle in its original outer field order.
   // JSONB object ordering may differ; the original inner raw bytes are intact.
   const events=stored.events.filter(e=>e.revision>=receipt.firstRevision&&e.revision<=receipt.finalRevision);
   if(events.length!==receipt.eventDigests.length||(originalIntent!==true&&events.at(-1)?.nextDigest!==request.finalDigest))return hold();
   if(originalIntent===true){
    if(events.length!==request.commands.length)return hold();
    for(const [i,e] of events.entries()){
     const command=field(field(parse(e.body.raw),"event"),"command");
     if(!command||render(command)!==render(parse(JSON.stringify(request.commands[i]),{stored:false})))return hold();
    }
   }
   const bundle=[...prefix,...events].map(e=>{
    if(e!==prefix[0]&&JSON.parse(e.body.raw).event?.domain!=="advanced-command")throw Error("scope");
    return {revision:e.revision,intent:e.intent,baseDigest:e.baseDigest,nextDigest:e.nextDigest,fingerprint:e.fingerprint,body:{format:e.body.format,raw:e.body.raw}};
   });
   const bundleDigest=await sha(JSON.stringify(bundle));
   if(originalIntent!==true&&bundleDigest!==request.bundleDigest)return hold();
   const after=await bound.recheck(),now=clock();
   if(!after||F.some(k=>after[k]!==context[k])||!nat(now)||now>=Math.min(bound.context.expiresAt,after.expiresAt))return hold();
   const result={status:"fixture-receipt-verified",batchId:request.batchId,revision:receipt.finalRevision,digest:events.at(-1).nextDigest,writeAuthorized:false,releaseAdmission:false};
   return originalIntent===true?{...result,receipt:{batchId:request.batchId,baseRevision:request.baseRevision,baseDigest:request.baseDigest,finalRevision:receipt.finalRevision,finalDigest:result.digest,bundleDigest}}:result;
  }catch{return hold();}
 };
}
