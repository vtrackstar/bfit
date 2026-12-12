import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewPartitionHistory} from "./customer-partition-history-review.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const {subject,account,initial,trustedInitialDigest,trustedHead,pages,finalManifestDigest}=JSON.parse(readFileSync(0,"utf8"));
const args={subject,account,initial,trustedInitialDigest,trustedHead,readPage:async after=>pages.find(p=>p.after===after)};
const r=await reviewPartitionHistory(args);
assert.equal(r.status,"partition-complete-history-reviewed");assert.equal(r.eventCount,8);assert.equal(r.pageCount,4);assert.equal(r.manifestDigest,finalManifestDigest);assert.equal(r.restoreAuthorized,false);
const changes=[
 p=>p.splice(1,1),p=>p[1].events.shift(),p=>p[0].complete=true,p=>p[1].events[0].intent=p[0].events[0].intent,
 p=>p[1].events[0].body.actionRaw="{}",p=>p[3].events[1].body.oldBlobDigest="0".repeat(64),p=>p[2].digest="0".repeat(64),p=>p[1].events[0].base_digest="0".repeat(64)
];
for(const change of changes){const bad=structuredClone(pages);change(bad);assert.equal((await reviewPartitionHistory({...args,readPage:async after=>bad.find(p=>p.after===after)})).status,"review-required");}
assert.equal((await reviewPartitionHistory({...args,trustedInitialDigest:"0".repeat(64)})).status,"review-required");
console.log("BFIT_PARTITION_HISTORY_SQL_PASS; six diary mutations, one workout addition and one workout update; four complete ordered pages; nine independent denials; no restore");
