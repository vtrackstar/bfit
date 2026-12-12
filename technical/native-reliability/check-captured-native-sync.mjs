// Isolated developer diagnostic: report only guide statuses, not raw workout data.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import assert from "node:assert/strict";
Object.defineProperty(globalThis,"location",{value:Object.freeze({origin:"http://127.0.0.1:8765"})});
const {reviewNativeSnapshot}=await import(pathToFileURL(resolve("app-assembled/app/native-recovery-review.mjs")).href);
const {reviewNativeSync}=await import("./native-sync-review.fixture.mjs");
const {snapshotDigest}=await import("../app-integration/training-sync-contract.mjs");
const rows=process.argv.slice(2).flatMap(p=>JSON.parse(readFileSync(p,"utf8"))).sort(([a],[b])=>a<b?-1:a>b?1:0);
assert.equal(rows.length,4);
const subject="fixture-diagnostic",base={subject,revision:0,quarantined:false,rows:[]},baseDigest=await snapshotDigest(base);
let failures=0;
for(const group of [...rows.map(r=>[r]),rows]){
 const native=reviewNativeSnapshot({schema:1,revision:1,quarantined:false,rows:group});
 const local={...base,revision:1,rows:group};
 const r=await reviewNativeSync({base,local,remote:base,consent:{subject,explicit:true,scope:"self-training-records"},expectedSubject:subject},{subject,intent:"fixture-diagnostic-intent",baseDigest,baseRevision:0,localRevision:1,remoteRevision:0},reviewNativeSnapshot);
 console.log(JSON.stringify({keys:group.map(([k])=>k),guides:native.guides,attempt:native.attempt,status:r.status,reason:r.reason??null}));
 if(r.status!=="native-evidence-reviewed")failures++;
}
assert.equal(failures,0,"Individual native synchronization qualification failed");
