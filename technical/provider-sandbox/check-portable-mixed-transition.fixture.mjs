import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prepareTransition} from "./portable-mixed-transition-candidate.mjs";
const {inventory,expected,commands,expectedFinal}=JSON.parse(readFileSync(0,"utf8"));
const input={inventory,batchId:"fixture-provider-mixed-one",commandsRaw:JSON.stringify(commands)};
const result=await prepareTransition(input);
assert.deepEqual(result.legacyHead,inventory.head);
assert.deepEqual(JSON.parse(JSON.parse(result.bundleRaw)[0].body.raw),expected);
assert.equal(result.finalDigest,expectedFinal);
assert.equal(result.writeAuthorized,false);
for(const change of [{head:{...inventory.head,digest:"0".repeat(64)}},{events:inventory.events.slice(0,-1)},{anchors:[{...inventory.anchors[0],digest:"0".repeat(64)}]}]){
 await assert.rejects(()=>prepareTransition({...input,inventory:{...inventory,...change}}));
}
await assert.rejects(()=>prepareTransition({...input,commandsRaw:JSON.stringify(commands.slice(1))}));
await assert.rejects(()=>prepareTransition({...input,commandsRaw:"[]"}));
console.log("NATIVE_TO_MIXED_PREPARATION_PASS; legacy_bytes_preserved=true; independently_replayed=true; write_authorized=false");
