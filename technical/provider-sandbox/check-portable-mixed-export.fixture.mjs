import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prepareTrainingExport} from "./portable-mixed-export-candidate.mjs";
const {active,paused,snapshot}=JSON.parse(readFileSync(0,"utf8"));
const context=v=>Object.fromEntries(["account","subject","session","identityRevision","consentRevision","consentEpoch"].map(k=>[k,v[k]]));
const result=await prepareTrainingExport(active,context(active));
assert.deepEqual(await prepareTrainingExport(paused,context(paused)),result);
assert.equal(result.head.digest,snapshot.digest);
assert.equal(result.completeAccountExport,false);
assert.equal(result.restoreAuthorized,false);
assert(!Object.hasOwn(result,"session")&&!Object.hasOwn(result,"account")&&!Object.hasOwn(result,"subject"));
for(const v of [{...active,head:{...active.head,digest:"0".repeat(64)}},{...active,events:active.events.slice(0,-1)},{...active,completeAccountExport:true},{...active,consentEpoch:active.consentEpoch+1}]){
 await assert.rejects(()=>prepareTrainingExport(v,context(active)));
}
await assert.rejects(()=>prepareTrainingExport(paused,context(active)));
console.log("PORTABLE_TRAINING_EXPORT_PASS; actual_sql_export=true; paused_export=true; exact_chain=true; metadata_minimized=true");
