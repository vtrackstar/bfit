// Synthetic strict-codec and independent replay negative cases, no network.
import assert from "node:assert/strict";
import {strict,canonical,sha,replay} from "./customer-edge-native-replay.mjs";
const key="bfit-first-pushup-v1",second="bfit-first-pullup-v1";
const id="11111111-1111-4111-8111-111111111111";
const rows=[[key,'{"history":[]}']],raw=canonical(rows),d=await sha(raw);
const next=[[second,'{"history":[]}'],...rows],nd=await sha(canonical(next));
const receipt={revision:1,intent:"customer-native-link-v1:"+id,fingerprint:"a".repeat(64),digest:d};
const anchors=[{revision:1,digest:d,body:{domain:"customer-native-initial-v1",revision:1,digest:d,rows}}];
const events=[{revision:2,intent:"customer-native-append-v1:"+id,base_digest:d,next_digest:nd,fingerprint:"b".repeat(64),body:{domain:"customer-native-family-addition-v1",revision:2,key:second,newBlobDigest:await sha(next[0][1]),newRaw:next[0][1],sourceDigest:"c".repeat(64)}}];
const head={revision:2,generation:0,digest:nd};
assert.equal(await replay(head,anchors,events,receipt,2,nd),canonical(next));
for(const x of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"a":1e999}','[1,]','{"a":null,}','"\\ud800"'])assert.throws(()=>strict(x));
for(const change of [
 e=>e[0].body.newBlobDigest="0".repeat(64),
 e=>e[0].body.key=key,
 e=>e[0].body.newRaw='{"history":[1]}',
 e=>e[0].body.domain="customer-native-row-replacement-v1",
 e=>e[0].base_digest="0".repeat(64),
 e=>e[0].intent="invalid",
 e=>e.pop(),
]){
 const bad=structuredClone(events);change(bad);
 await assert.rejects(()=>replay(head,anchors,bad,receipt,2,nd));
}
console.log("BFIT_CUSTOMER_EDGE_NATIVE_REPLAY_PASS; strict_json_denials=6; history_denials=7; hosted=false");
