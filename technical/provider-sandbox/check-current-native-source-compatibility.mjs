// Private compatibility probe: run the existing native builders against the
// exact current sealed source, without changing their historical default pins.
// Candidate-only substitutions are limited to the source seal and entry count.
// No production release authority, provider calls, or customer operations.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {dirname,join,basename} from "node:path";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.RUNNER_TEMP);
const historical="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564",current="c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619";
const paths=["technical/provider-sandbox/build-portable-native-review.mjs","technical/provider-sandbox/build-request-clock-native-review-candidate.mjs","technical/provider-sandbox/build-portable-increment-replay-candidate.mjs"];
for(const path of paths){
 const original=readFileSync(path,"utf8");
 const pin='const seal="'+historical+'";';
 assert.equal(original.split(pin).length,2,"Legacy pin anchor");
 let candidate=original.replace(pin,'const seal="'+current+'";');
 const counts=["assert.equal(entries.length,95);","assert.equal(inventory.length,95);"];
 let changes=0;
 for(const anchor of counts)if(candidate.includes(anchor)){
  assert.equal(candidate.split(anchor).length,2);
  candidate=candidate.replace(anchor,anchor.replace("95","173"));changes++;
 }
 assert.equal(changes,path.includes("request-clock")?0:1,"Expected count anchor");
 // Same directory preserves relative imports. Temporary source is never published.
 const temp=join(dirname(path),".current-source-"+basename(path));
 writeFileSync(temp,candidate,{flag:"wx"});
 try{
  const run=spawnSync(process.execPath,[temp],{stdio:"inherit",env:process.env});
  assert.equal(run.status,0,"Current source compatibility: "+basename(path));
 }finally{unlinkSync(temp);}
}
console.log("BFIT_CURRENT_NATIVE_SOURCE_BUILD_PASS; compatibility only; no live sync authority");
