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
