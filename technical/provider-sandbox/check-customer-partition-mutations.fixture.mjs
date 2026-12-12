// Disposable native-replayed generation-one mutation candidates.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {transition} from "../nutrition/nutrition-local-adapter.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
import {reviewStablePartitionMutation,reconstructStableNativeDiary} from "./customer-partitioned-diary.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const {subject,cutover,pages,expectedNextFood,entry}=JSON.parse(readFileSync(0,"utf8"));
let part={manifestRaw:cutover.manifestRaw,manifestDigest:cutover.manifestDigest,pages};
let root=JSON.parse(cutover.rootRaw),baseDigest=cutover.rootDigest;
let native=JSON.parse(await reconstructStableNativeDiary({subject,...part,trustedManifestDigest:part.manifestDigest}));
const results=[];
const actions=[{type:"add",entry},
 {type:"add",entry:{...entry,id:"partition-fixture-sept",date:"2026-09-01"}},
 {type:"add",entry:{...entry,id:"partition-fixture-oct",date:"2026-10-01"}},
 {type:"edit",entry:{...entry,date:"2026-11-01"}},
 {type:"delete",id:entry.id},
 {type:"edit",entry:{...entry,id:"partition-fixture-sept",date:"2026-08-01"}}];
for(const [i,action] of actions.entries()){
 const next=await reviewStablePartitionMutation({subject,...part,trustedManifestDigest:part.manifestDigest,expectedRevision:native.revision,action});
 assert.equal(next.status,"stable-partition-mutation-reviewed");
 native=transition(native,subject,native.revision,{type:"diary",action});
 const nativeRaw=await reconstructStableNativeDiary({subject,...next,trustedManifestDigest:next.manifestDigest});
 assert.equal(nativeRaw,JSON.stringify(native));
 if(i===0)assert.equal(nativeRaw,expectedNextFood);
 const existing=new Set(part.pages.map(x=>x[0]));
 const nextRoot={...root,revision:root.revision+1,nutritionManifestDigest:next.manifestDigest};
 const rootRaw=JSON.stringify(nextRoot),rootDigest=await sha(rootRaw);
 results.push({baseRevision:root.revision,baseDigest,rootRaw,rootDigest,manifestRaw:next.manifestRaw,manifestDigest:next.manifestDigest,newPages:next.pages.filter(([d])=>!existing.has(d)),pages:next.pages,actionRaw:JSON.stringify(action)});
 part=next;root=nextRoot;baseDigest=rootDigest;
}
console.log(JSON.stringify(results));
