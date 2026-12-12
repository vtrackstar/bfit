// Actual pinned portable engine, fictional legacy history; no network or signer.
import {prepareTransition} from "./portable-mixed-transition-candidate.mjs";
import {prepareAppend} from "./portable-mixed-append-candidate.mjs";
import {verifyInventory} from "./portable-mixed-head-candidate.mjs";
import {encodeCandidate,sha} from "./portable-mixed-codec-candidate.mjs";
const check=x=>{if(!x)throw Error("attended plan qualification");};
export async function buildFictionalExport(plan){
const account="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",subject="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const key="bfit-weekend-warrior-v1",old='{"logs":{"1-0":{"done":false,"note":"","mode":"Cardio"}}}',next=old.replace("false","true");
const rows=[[key,old]],after=[[key,next]],base=await sha(JSON.stringify(rows)),nd=await sha(JSON.stringify(after));
const anchor={revision:1,digest:base,body:{revision:1,digest:base,rows}};
const delta={revision:2,scope:"restored-weekend-completed-append-v1",key,baseDigest:base,nextDigest:nd,oldBlob:await sha(old),newBlob:await sha(next),prefix:old.indexOf("false"),remove:5,insert:"true"};
const legacy={revision:2,intent:"fixture-legacy-qa",baseDigest:base,nextDigest:nd,fingerprint:await sha(JSON.stringify(Object.fromEntries(Object.keys(delta).sort().map(k=>[k,delta[k]])))),body:delta};
const inv={account,subject,head:{revision:2,generation:0,digest:nd},anchors:[anchor],events:[legacy]};
const first=await prepareTransition({inventory:inv,batchId:plan.transition[0],commandsRaw:JSON.stringify(plan.transition[1])});
check(first.finalRevision===4&&first.writeAuthorized===false);
const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
const mixed={...inv,scope,head:{revision:4,generation:0,digest:first.finalDigest},events:[legacy,...JSON.parse(first.bundleRaw)]};
const loaded=await verifyInventory(mixed);
check(JSON.stringify(JSON.parse(loaded.snapshot.stateRaw).native)===JSON.stringify(after));
const commandsRaw=JSON.stringify(plan.append[1]),nextState=await encodeCandidate({stateRaw:loaded.snapshot.stateRaw,commandsRaw});
const review={status:"qa-workout-reviewed",batchId:plan.append[0],baseRevision:4,baseDigest:first.finalDigest,candidateDigest:nextState.digest,commandDigest:nextState.commandDigest,build:"35793e5feb085106e4875ae6acee93d96a650d5e",writeAuthorized:false,releaseAdmission:false};
const last=await prepareAppend({snapshot:loaded.snapshot,review,commandsRaw});
const finalRevision=4+plan.append[1].length;
check(last.finalRevision===finalRevision&&last.finalDigest===nextState.digest);
const final=await verifyInventory({...mixed,head:{revision:finalRevision,generation:0,digest:last.finalDigest},events:[...mixed.events,...JSON.parse(last.bundleRaw)]});
const state=JSON.parse(final.snapshot.stateRaw);
check(JSON.stringify(state.native)===JSON.stringify(after)&&state.advanced.length===1+plan.append[1].length&&Object.keys(final.receipts).length===2);
check(state.advanced[0].id===plan.transition[1][0].id&&plan.append[1].every((c,i)=>state.advanced[i+1].id===c.id));

const exportResponse={status:"training-export-reviewed",releaseAdmission:false,export:{format:"mixed-history-v1",scope:"training-history-only",head:{revision:finalRevision,generation:0,digest:last.finalDigest},anchors:[anchor],events:[...mixed.events,...JSON.parse(last.bundleRaw)],receipts:final.receipts,completeAccountExport:false,restoreAuthorized:false,releaseAdmission:false}};
const trusted={account,subject,head:exportResponse.export.head};
return {exportResponse,trusted,state,after};
}
