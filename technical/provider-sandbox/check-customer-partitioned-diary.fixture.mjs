import assert from "node:assert/strict";
import {emptyBundle,normalizeBundle} from "../nutrition/nutrition-local-adapter.mjs";
import {note,scaleFood} from "../nutrition/nutrition-core.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
import {buildPartitionSizingFixture,verifyPartitionedDiary,partitionNativeDiary,reconstructNativeDiary,appendPartitionedDiary,PAGE_BYTES,PAGE_ENTRIES} from "./customer-partitioned-diary.mjs";
const subject="77777777-7777-4777-8777-777777777777";
const food=scaleFood({id:"fixture-food",version:"v1",name:"Fictional benchmark food",state:"raw",source:{kind:"fixture",record:"benchmark",revision:"v1"},basisGrams:100,nutrients:{kcal:90,protein_g:3,carbs_g:17,fat_g:1,fiber_g:2,sodium_mg:10},portions:[]},100,"g");
const entry=i=>({id:"fixture-"+i,date:new Date(Date.UTC(2022,0,1)+Math.floor(i/4)*86400000).toISOString().slice(0,10),meal:["Breakfast","Lunch","Snack","Dinner"][i%4],item:i%2?note("Fictional meal note","One portion"):food});
const native=emptyBundle(subject);native.revision=3;native.nutrition.diary.revision=3;native.nutrition.diary.entries=[entry(129),entry(0),entry(128)];
const raw=JSON.stringify(normalizeBundle(native,subject));
const migrated=await partitionNativeDiary({subject,nativeRaw:raw,sourceDigest:await sha(raw),validateNutrition:(_k,v)=>normalizeBundle(JSON.parse(v),subject)});
assert.equal(migrated.status,"partitioned-native-diary-reviewed");
const args=p=>({subject,manifestRaw:p.manifestRaw,pages:p.pages,trustedManifestDigest:p.manifestDigest});
assert.equal(await reconstructNativeDiary(args(migrated)),raw);
// More entries than the current monolithic native diary can admit.
// Four entries/day over five fictional years; same semantic entry validator.
const count=7300,shell=emptyBundle(subject);shell.revision=count;shell.nutrition.diary.revision=count;
const start=performance.now();
const built=await buildPartitionSizingFixture({subject,shell,entries:Array.from({length:count},(_,i)=>entry(i))});
assert.equal(built.status,"partition-sizing-fixture");
const checked=await verifyPartitionedDiary(args(built));
assert.equal(checked.status,"partitioned-diary-reviewed");assert.equal(checked.entryCount,count);
assert.equal(await reconstructNativeDiary(args(built)),null,"never exceed existing native envelope");
const m=JSON.parse(built.manifestRaw);
assert(m.pages.every(p=>p.count<=PAGE_ENTRIES&&p.bytes<=PAGE_BYTES));
const backdated={...entry(7300),date:"2022-02-03"};
const next=await appendPartitionedDiary({...args(built),expectedRevision:count,newEntry:backdated});
assert.equal(next.status,"partitioned-append-reviewed");
assert(next.reusedPages>=built.pages.length-1);
assert.equal((await verifyPartitionedDiary(args(next))).entryCount,count+1);
assert.equal((await verifyPartitionedDiary(args(built))).entryCount,count,"old manifest unchanged");
for(const bad of [
 {...args(built),trustedManifestDigest:"0".repeat(64)},
 {...args(built),subject:"11111111-1111-4111-8111-111111111111"},
 {...args(built),pages:built.pages.slice(1)},
 {...args(built),pages:[...built.pages,built.pages[0]]},
 {...args(built),pages:built.pages.map(([d,r],i)=>[d,i?r:r+" "])},
]){
 assert.equal((await verifyPartitionedDiary(bad)).status,"review-required");
}
for(const altered of [{...m,entryCount:m.entryCount+1},{...m,pages:[...m.pages].reverse()},{...m,shellDigest:"0".repeat(64)}]){
 const manifestRaw=JSON.stringify(altered);
 assert.equal((await verifyPartitionedDiary({...args(built),manifestRaw,trustedManifestDigest:await sha(manifestRaw)})).status,"review-required");
}
assert.equal((await appendPartitionedDiary({...args(built),expectedRevision:count-1,newEntry:backdated})).status,"review-required");
assert.equal((await appendPartitionedDiary({...args(built),expectedRevision:count,newEntry:entry(0)})).status,"review-required");
assert.equal((await appendPartitionedDiary({...args(built),expectedRevision:count,newEntry:{...backdated,date:"2022-02-30"}})).status,"review-required");
console.log(JSON.stringify({audit:"BFIT_PARTITIONED_DIARY_SIZING_PASS",entries:count,pages:checked.pageCount,logicalBytes:checked.logicalBytes,manifestBytes:Buffer.byteLength(built.manifestRaw),largestPage:Math.max(...m.pages.map(p=>p.bytes)),reusedPages:next.reusedPages,nativeRoundtrip:true,nativeOverCapHeld:true,denials:11,fixtureMs:Math.round(performance.now()-start)}));
