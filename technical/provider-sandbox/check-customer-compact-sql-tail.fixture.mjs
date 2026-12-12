// Independent integrity check of a compact packet from restricted SQL.
// Trusted checkpoint and head evidence supplied separately by the fixture.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewCheckpointTail} from "./customer-mixed-delta-history.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
const input=JSON.parse(readFileSync(0,"utf8"));
const {packet,trustedCheckpoint,trustedHead}=input;
assert.equal(packet.status,"compact-tail-ready");
assert.equal(packet.releaseAdmission,false);
const args={subject:trustedHead.subject,checkpoint:packet.checkpoint,tail:packet.tail,trustedCheckpoint,trustedHead};
const result=await reviewCheckpointTail(args);
assert.equal(result.status,"compact-tail-integrity-verified");
assert.equal(result.digest,trustedHead.digest);
assert.equal(result.restoreAuthorized,false);
assert.equal(result.applyAuthorized,false);
assert.equal(result.eventsReplayed,packet.tail.length);
for(const bad of [{...args,tail:[]},{...args,trustedCheckpoint:{...trustedCheckpoint,digest:"0".repeat(64)}},{...args,trustedHead:{...trustedHead,revision:trustedHead.revision+1}}]){
 assert.equal((await reviewCheckpointTail(bad)).status,"review-required");
}
console.log("BFIT_COMPACT_SQL_TAIL_REPLAY_PASS; independent trusted checkpoint and head; no apply");
