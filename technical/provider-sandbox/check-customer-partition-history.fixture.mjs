import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewPartitionHistory,bindMetadataHistory} from "./customer-partition-history-review.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const {subject,account,initial,trustedInitialDigest,trustedHead,pages,finalManifestDigest,metadataContext}=JSON.parse(readFileSync(0,"utf8"));
const args={subject,account,initial,trustedInitialDigest,trustedHead,readPage:async after=>pages.find(p=>p.after===after),resolveMetadataContext:bindMetadataHistory({subject,account,records:metadataContext})};
const r=await reviewPartitionHistory(args);
assert.equal(r.status,"partition-complete-history-reviewed");assert.equal(r.eventCount,13);assert.equal(r.pageCount,7);assert.equal(r.manifestDigest,finalManifestDigest);assert.equal(r.restoreAuthorized,false);
const changes=[
 p=>p.splice(1,1),p=>p[1].events.shift(),p=>p[0].complete=true,p=>p[1].events[0].intent=p[0].events[0].intent,
 p=>p[1].events[0].body.actionRaw="{}",p=>p[3].events[1].body.oldBlobDigest="0".repeat(64),p=>p[4].events[0].body.commandRaw="{}",p=>p[2].digest="0".repeat(64),p=>p[1].events[0].base_digest="0".repeat(64)
];
for(const change of changes){const bad=structuredClone(pages);change(bad);assert.equal((await reviewPartitionHistory({...args,readPage:async after=>bad.find(p=>p.after===after)})).status,"review-required");}
assert.equal((await reviewPartitionHistory({...args,trustedInitialDigest:"0".repeat(64)})).status,"review-required");
assert.equal((await reviewPartitionHistory({...args,resolveMetadataContext:undefined})).status,"review-required");
for(const change of [
 records=>records.shift(),records=>records[0].context.today="2026-12-11",
 records=>records[0].context.catalog[0].title="changed",
 records=>records.at(-1).commandDigest="0".repeat(64),
 records=>records[0].request="11111111-1111-4111-8111-111111111111"
]){
 const records=structuredClone(metadataContext);change(records);
 const resolveMetadataContext=bindMetadataHistory({subject,account,records});
 assert.equal((await reviewPartitionHistory({...args,resolveMetadataContext})).status,"review-required");
}
assert.throws(()=>bindMetadataHistory({subject,account,records:[...metadataContext,metadataContext[0]]}));
console.log("BFIT_PARTITION_HISTORY_SQL_PASS; six diary mutations, two workout changes and five metadata commands; seven complete ordered pages; date, catalog, request and command drift held; no restore");
