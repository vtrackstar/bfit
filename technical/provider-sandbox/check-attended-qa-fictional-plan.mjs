// Actual pinned portable engine, fictional legacy history; no network or signer.
import {prepareTransition} from "./portable-mixed-transition-candidate.mjs";
import {prepareAppend} from "./portable-mixed-append-candidate.mjs";
import {verifyInventory} from "./portable-mixed-head-candidate.mjs";
import {encodeCandidate,sha} from "./portable-mixed-codec-candidate.mjs";
const check=x=>{if(!x)throw Error("attended plan qualification");};
const plan=JSON.parse(await new Response(Deno.stdin.readable).text());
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
check(last.finalRevision===5&&last.finalDigest===nextState.digest);
const final=await verifyInventory({...mixed,head:{revision:5,generation:0,digest:last.finalDigest},events:[...mixed.events,...JSON.parse(last.bundleRaw)]});
const state=JSON.parse(final.snapshot.stateRaw);
check(JSON.stringify(state.native)===JSON.stringify(after)&&state.advanced.length===2&&Object.keys(final.receipts).length===2);
check(state.advanced[0].id===plan.transition[1][0].id&&state.advanced[1].id===plan.append[1][0].id);
console.log("ATTENDED_FICTIONAL_PLAN_PASS; legacy_revision=2; transition_revision=4; final_revision=5; two_receipts=true; native_preserved=true; hosted=false");

import {createMixedWorkspaceReadReview,mountMixedWorkspaceReview} from "../ux-launch-audit/mixed-workspace-read-review.mjs";
import {createDurableClient} from "../advanced-tracking/durable-workspace-client.fixture.mjs";
const exportResponse={status:"training-export-reviewed",releaseAdmission:false,export:{format:"mixed-history-v1",scope:"training-history-only",head:{revision:5,generation:0,digest:last.finalDigest},anchors:[anchor],events:[...mixed.events,...JSON.parse(last.bundleRaw)],receipts:final.receipts,completeAccountExport:false,restoreAuthorized:false,releaseAdmission:false}};
const trusted={account,subject,head:exportResponse.export.head};
let assertions=0;
const ok=x=>{check(x);assertions++;};
const denied=async fn=>{let held=false;try{await fn();}catch{held=true;}ok(held);};
const bridge=await createMixedWorkspaceReadReview(exportResponse,trusted);
const read=await bridge.read("2027-09-01");
ok(read.version===2&&bridge.mixedHead.revision===5);
ok(read.day.date==="2027-09-01"&&read.recovery[0].sleep===7.25&&read.recovery[0].fatigue===2);
ok(read.trainingAuthorized===false&&bridge.trainingAuthorized===false&&bridge.releaseAdmission===false);
ok(!Object.hasOwn(read,"native")&&!Object.hasOwn(read,"events")&&!Object.hasOwn(read,"receipts"));
const client=createDurableClient({transport:bridge,scope:bridge.scope,newId:()=>{throw Error("Read-only client must not create IDs");}});
ok((await client.read("2027-09-01")).status==="loaded"&&client.state().snapshot.version===2);
ok(client.state().snapshot.recovery[0].soreness===3);
read.recovery[0].sleep=0;ok((await bridge.read("2027-09-01")).recovery[0].sleep===7.25);
await denied(()=>bridge.append(plan.append[1][0]));
await denied(()=>bridge.read("2027-10-01"));
await denied(()=>createMixedWorkspaceReadReview(exportResponse,{...trusted,account:"cccccccc-cccc-4ccc-8ccc-cccccccccccc"}));
await denied(()=>createMixedWorkspaceReadReview(exportResponse,{...trusted,head:{...trusted.head,revision:4}}));
await denied(()=>createMixedWorkspaceReadReview(exportResponse,{...trusted,head:{...trusted.head,digest:"0".repeat(64)}}));
for(const patch of [{receipts:{}},{events:exportResponse.export.events.slice(0,-1)},{restoreAuthorized:true},{completeAccountExport:true},{releaseAdmission:true},{format:"native-history-v1"}])await denied(()=>createMixedWorkspaceReadReview({...exportResponse,export:{...exportResponse.export,...patch}},trusted));
await denied(()=>createMixedWorkspaceReadReview({...exportResponse,releaseAdmission:true},trusted));
ok(JSON.stringify(state.native)===JSON.stringify(after));
console.log("MIXED_WORKSPACE_READ_REVIEW_PASS; assertions="+assertions+"; mixed_revision=5; advanced_version=2; actual_client=true; no_write=true; hosted=false");

// Exercise the real view controller with the qualified history bridge. Minimal
// DOM adapter is deliberately not a browser or a screen-reader qualification.
class Element {
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.textContent="";this.value="";this.disabled=false;this.attrs={};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attrs[k]=v;}
}
const doc={createElement(tag){return new Element(tag,this);}};
const root=doc.createElement("main");
const text=n=>[n.textContent,...n.children.map(text)].join(" ");
let current=true;
const view=mountMixedWorkspaceReview({root,bridge,isCurrent:()=>current});
const input=root.children[2].children[0],open=root.children[3],output=root.children[6];
ok(await view.review()&&text(output).includes("Saved training updates: 2"));
input.value="2027-09-01";input.onchange();
ok(await view.review()&&text(output).includes("Sleep: 7.25 hours")&&text(output).includes("Soreness: 3 / 5"));
input.value="2027-10-01";input.onchange();
ok(!(await view.review())&&!text(output).includes("7.25")&&output.children.length===0);
input.value="2027-09-01";input.onchange();ok(await view.review());
current=false;ok(!(await view.review())&&output.children.length===0&&open.disabled&&input.value==="");
// Late response after sign-out must never recreate the previous account view.
let settle;const delayed={...bridge,read:()=>new Promise(r=>{settle=r;})};
current=true;const late=mountMixedWorkspaceReview({root,bridge:delayed,isCurrent:()=>current});
const pending=late.review();late.invalidate();settle(await bridge.read(null));ok(!(await pending)&&root.children[6].children.length===0);
console.log("MIXED_WORKSPACE_READ_VIEW_PASS; actual_verified_report=true; read_only=true; scope_invalidation=true; simulated_dom=true; hosted=false");
