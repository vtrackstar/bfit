// Disposable native-replayed generation-one mutation candidates.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {transition} from "../nutrition/nutrition-local-adapter.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
import {reviewStablePartitionMutation,reviewStablePartitionMetadata,reconstructStableNativeDiary} from "./customer-partitioned-diary.mjs";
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
// Fictional metadata commands, compared byte-for-byte against full native
// adapter transitions on the same actual browser-derived diary.
const today="2026-12-12",catalog=[{id:"fixture-water",version:1,reminderCategory:"nutrition",title:"Water",action:"Drink water",why:"Hydration",cue:"At lunch",easier:"One sip",next:"Repeat"}];
const foodRefs=[{id:"fixture-admitted-food",version:"1"}];
const metadataCommands=[
 {type:"habit",action:{type:"choose",id:"fixture-habit",templateId:"fixture-water",version:1,schedule:{days:[0,1,2,3,4,5,6],remind:false,minute:null}}},
 {type:"habit",action:{type:"record",id:"fixture-habit",date:today,status:"done"}},
 {type:"favorite",id:"fixture-admitted-food",version:"1",value:true},
 {type:"favorite",id:"fixture-admitted-food",version:"1",value:false},
 {type:"save-library",customFoods:native.nutrition.customFoods,recipes:native.nutrition.recipes}
];
const initialPages=structuredClone(part.pages);
const metadata=[];
let metadataPart=part,metadataNative=native;
for(const command of metadataCommands){
 const args={subject,...metadataPart,trustedManifestDigest:metadataPart.manifestDigest,expectedRevision:metadataNative.revision,command,today,catalog,foodRefs};
 const next=await reviewStablePartitionMetadata(args);
 assert.equal(next.status,"stable-partition-metadata-reviewed");
 metadataNative=transition(metadataNative,subject,metadataNative.revision,command,{today,catalog,foodRefs});
 assert.equal(await reconstructStableNativeDiary({subject,...next,trustedManifestDigest:next.manifestDigest}),JSON.stringify(metadataNative));
 assert.deepEqual(next.pages,initialPages);
 assert.equal(next.reusedPages,initialPages.length);
 assert.equal((await reviewStablePartitionMetadata({...args,expectedRevision:args.expectedRevision-1})).status,"review-required");
 metadata.push({manifestRaw:next.manifestRaw,manifestDigest:next.manifestDigest,commandRaw:JSON.stringify(command)});
 metadataPart=next;
}
const metaArgs={subject,...metadataPart,trustedManifestDigest:metadataPart.manifestDigest,expectedRevision:metadataNative.revision,today,catalog,foodRefs};
for(const command of [
 {type:"diary",action:{type:"delete",id:entry.id}},
 {type:"favorite",id:"unadmitted",version:"1",value:true},
 {type:"habit",action:{type:"schedule",id:"fixture-habit",schedule:{days:[1],remind:true,minute:600}}},
 {type:"save-library",customFoods:[],recipes:[],diary:[]},
 {type:"habit",action:{type:"record",id:"fixture-habit",date:"2026-12-13",status:"done"}}
])assert.equal((await reviewStablePartitionMetadata({...metaArgs,command})).status,"review-required");
assert.equal((await reviewStablePartitionMetadata({...metaArgs,pages:[],command:metadataCommands[2]})).status,"review-required");
console.error("BFIT_PARTITION_METADATA_REVIEW_PASS; five native metadata commands; exact diary pages; stale and six invalid candidates held; no persistence");
console.log(JSON.stringify({mutations:results,metadata,context:{today,catalog,foodRefs}}));
