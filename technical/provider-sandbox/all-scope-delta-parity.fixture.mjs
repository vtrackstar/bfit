// Local synthetic parity subprocess; no keys, network, provider authority or writes.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deriveDelta,applyDelta,fingerprintDelta} from "./all-scope-raw-delta-candidate.mjs";
assert.equal(process.env.CI,"true");
const raw=readFileSync(0);assert(raw.length<=4000000);
const q=JSON.parse(raw);assert(Array.isArray(q)&&q.length<=16);
const results=[];
for(const {old,next,revision} of q){
 const e=await deriveDelta(old,next,revision);
 assert.equal(await applyDelta(old,e,revision),next);
 results.push({event:e,fingerprint:await fingerprintDelta(e)});
}
console.log(JSON.stringify(results));
