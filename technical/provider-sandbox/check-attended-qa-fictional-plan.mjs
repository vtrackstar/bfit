import {buildFictionalExport} from "./attended-qa-fictional-export.fixture.mjs";
const check=x=>{if(!x)throw Error("attended plan qualification");};
const plan=JSON.parse(await new Response(Deno.stdin.readable).text());
const {exportResponse,trusted,state,after}=await buildFictionalExport(plan);
console.log("ATTENDED_FICTIONAL_PLAN_PASS; legacy_revision=2; transition_revision=4; final_revision=5; two_receipts=true; native_preserved=true; hosted=false");

import {createMixedWorkspaceReadReview,mountMixedWorkspaceReview} from "../ux-launch-audit/mixed-workspace-read-review.mjs";
import {createDurableClient} from "../advanced-tracking/durable-workspace-client.fixture.mjs";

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
