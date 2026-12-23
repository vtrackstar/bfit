// Isolated Node runner: no browser, network, database or persistent global state.
// Native UMD modules run as ESM using an explicit generated package boundary.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const deny=()=>({verified:false,observedHistoryPreserved:false});
try{
 const {binding,prior,candidate}=JSON.parse(readFileSync(0,"utf8"));
 if(!Array.isArray(prior)||!Array.isArray(candidate))throw Error("Invalid evidence");
 const hash=rows=>createHash("sha256").update(JSON.stringify(rows),"utf8").digest("hex");
 if(hash(candidate)!==binding.candidateDigest||(prior.length?hash(prior):null)!==binding.priorDigest)throw Error("Database evidence mismatch");
 // Origin is a diagnostic compatibility shim, not an authentication assertion.
 Object.defineProperty(globalThis,"location",{value:Object.freeze({origin:"http://127.0.0.1:8765"}),configurable:false});
 const {reviewNativeSnapshot}=await import(pathToFileURL(resolve("app-assembled/app/native-recovery-review.mjs")).href);
 const {reviewNativeSync}=await import("./native-sync-review.fixture.mjs");
 const {snapshotDigest}=await import("../app-integration/training-sync-contract.mjs");
 const subject=binding.owner,base={subject,revision:binding.expected,quarantined:false,rows:prior},local={subject,revision:binding.expected+1,quarantined:false,rows:candidate};
 const [baseDigest,localDigest]=await Promise.all([snapshotDigest(base),snapshotDigest(local)]);
 if(baseDigest!==binding.baseDigest||baseDigest!==binding.remoteDigest||localDigest!==binding.localDigest)throw Error("Receipt evidence mismatch");
 const r=await reviewNativeSync({base,local,remote:base,consent:{subject,explicit:true,scope:"self-training-records"},expectedSubject:subject},{subject,intent:binding.intent,baseDigest,baseRevision:base.revision,localRevision:local.revision,remoteRevision:base.revision},reviewNativeSnapshot);
 console.log(JSON.stringify({binding,verified:r.status==="native-evidence-reviewed",observedHistoryPreserved:r.observedHistoryPreserved===true}));
}catch{console.log(JSON.stringify(deny()));}
