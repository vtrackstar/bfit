// QA-only preparation. No signer, writer, or release permission.
// Must receive authenticated legacy inventory from server, never client.
import {verifyLegacyInventory,verifyInventory} from "./portable-mixed-head-candidate.mjs";
import {encodeCandidate,sha} from "./portable-mixed-codec-candidate.mjs";
import {prepareAppend} from "./portable-mixed-append-candidate.mjs";
const PIN="35793e5feb085106e4875ae6acee93d96a650d5e";
const check=v=>{if(!v)throw Error("transition held");};
export async function prepareTransition({inventory,batchId,commandsRaw}){
 const verified=await verifyLegacyInventory(inventory);
 const {snapshot,transition,legacyHead}=verified;
 const next=await encodeCandidate({stateRaw:snapshot.stateRaw,commandsRaw});
 const review={status:"qa-workout-reviewed",batchId,baseRevision:snapshot.revision,baseDigest:snapshot.digest,candidateDigest:next.digest,commandDigest:next.commandDigest,build:PIN,writeAuthorized:false,releaseAdmission:false};
 // prepareAppend independently runs actual engine validation for every command.
 const appended=await prepareAppend({snapshot,review,commandsRaw});
 const events=[transition,...JSON.parse(appended.bundleRaw)];
 const head={revision:appended.finalRevision,generation:0,digest:appended.finalDigest};
 const scope=JSON.parse(snapshot.stateRaw).scope;
 const recovered=await verifyInventory({...inventory,scope,head,events:[...inventory.events,...events]});
 check(recovered.snapshot.stateRaw===next.stateRaw&&recovered.snapshot.digest===next.digest&&JSON.stringify(recovered.receipts[batchId])===JSON.stringify(appended.receipt));
 const bundleRaw=JSON.stringify(events);
 check(new TextEncoder().encode(bundleRaw).length<=4194304);
 return {legacyHead,transitionRevision:snapshot.revision,transitionDigest:snapshot.digest,finalRevision:head.revision,finalDigest:head.digest,bundleRaw,bundleDigest:await sha(bundleRaw),receipt:appended.receipt,writeAuthorized:false,releaseAdmission:false};
}

const F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function signTransition({inventory,batchId,commandsRaw,context,recheck,key,kid,clock=Date.now}){
 check(typeof recheck==="function"&&key?.type==="secret"&&key.extractable===false&&key.algorithm?.name==="HMAC"&&key.algorithm?.hash?.name==="SHA-256"&&key.algorithm?.length===256&&key.usages.length===1&&key.usages[0]==="sign"&&/^fixture-[a-z0-9-]{1,48}$/.test(kid));
 check(context?.qaSessionVerified===true&&context.writeAuthorized===false&&context.releaseAdmission===false&&context.account===inventory.account&&context.subject===inventory.subject&&uuid.test(context.session)&&["identityRevision","consentRevision","consentEpoch","issuedAt","expiresAt"].every(k=>nat(context[k])));
 const plan=await prepareTransition({inventory,batchId,commandsRaw}),fresh=await recheck(),now=clock();
 check(fresh?.qaSessionVerified===true&&fresh.writeAuthorized===false&&fresh.releaseAdmission===false&&F.every(k=>fresh[k]===context[k])&&nat(now)&&nat(fresh.issuedAt)&&nat(fresh.expiresAt)&&context.issuedAt<=now&&fresh.issuedAt<=now&&now<Math.min(context.expiresAt,fresh.expiresAt));
 const expiresAt=Math.min(now+30000,context.expiresAt,fresh.expiresAt);
 const e={purpose:"mixed-transition",build:PIN,kid,...Object.fromEntries(F.map(k=>[k,context[k]])),generation:plan.legacyHead.generation,baseRevision:plan.legacyHead.revision,baseDigest:plan.legacyHead.digest,finalRevision:plan.finalRevision,finalDigest:plan.finalDigest,batchId,bundleDigest:plan.bundleDigest,issuedAt:now,expiresAt};
 const envelopeRaw=JSON.stringify(e),tag=Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("bfit-qa-portable-mixed-transition-v1\n"+envelopeRaw))),v=>v.toString(16).padStart(2,"0")).join("");
 check(clock()<expiresAt);
 return {envelopeRaw,tag,bundleRaw:plan.bundleRaw,releaseAdmission:false};
}
