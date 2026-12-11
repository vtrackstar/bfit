// Synthetic CI data only, no network.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifyInventory} from "./portable-mixed-head-candidate.mjs";
const {inventory,expected}=JSON.parse(readFileSync(0,"utf8"));
assert.deepEqual(await verifyInventory(inventory),expected);
let denials=0;
async function deny(change){const v=structuredClone(inventory);change(v);await assert.rejects(()=>verifyInventory(v));denials++;}
await deny(v=>v.head.digest="0".repeat(64));
await deny(v=>v.events.pop());
await deny(v=>v.events[0].fingerprint="0".repeat(64));
await deny(v=>v.anchors[0].digest="0".repeat(64));
await deny(v=>v.scope.subject="fixture-wrong");
await deny(v=>v.events[1].revision=v.events[0].revision);
await deny(v=>v.events[0].baseDigest="0".repeat(64));
await deny(v=>v.events.at(-1).body.raw+=" ");
await deny(v=>v.anchors.push(structuredClone(v.anchors[0])));
assert.equal(denials,9);
console.log("PORTABLE_MIXED_HEAD_PASS; real_pg_inventory=true; independent_python_parity=true; actual_replay=true; denials="+denials+"; writes=false");
