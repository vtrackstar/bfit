import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewPartitionHistory} from "./customer-partition-history-review.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const {subject,account,initial,trustedInitialDigest,trustedHead,pages,finalManifestDigest,metadataContext}=JSON.parse(readFileSync(0,"utf8"));
const args={subject,account,initial,trustedInitialDigest,trustedHead,readPage:async after=>pages.find(p=>p.after===after),resolveMetadataContext:async()=>metadataContext};
const r=await reviewPartitionHistory(args);
assert.equal(r.status,"partition-complete-history-reviewed");assert.equal(r.eventCount,13);assert.equal(r.pageCount,7);assert.equal(r.manifestDigest,finalManifestDigest);assert.equal(r.restoreAuthorized,false);
const changes=[
 p=>p.splice(1,1),p=>p[1].events.shift(),p=>p[0].complete=true,p=>p[1].events[0].intent=p[0].events[0].intent,
 p=>p[1].events[0].body.actionRaw="{}",p=>p[3].events[1].body.oldBlobDigest="0".repeat(64),p=>p[4].events[0].body.commandRaw="{}",p=>p[2].digest="0".repeat(64),p=>p[1].events[0].base_digest="0".repeat(64)
];
for(const change of changes){const bad=structuredClone(pages);change(bad);assert.equal((await reviewPartitionHistory({...args,readPage:async after=>bad.find(p=>p.after===after)})).status,"review-required");}
assert.equal((await reviewPartitionHistory({...args,trustedInitialDigest:"0".repeat(64)})).status,"review-required");
assert.equal((await reviewPartitionHistory({...args,resolveMetadataContext:undefined})).status,"review-required");
console.log("BFIT_PARTITION_HISTORY_SQL_PASS; six diary mutations, two workout changes and five metadata commands; seven complete ordered pages; eleven independent denials; no restore");
