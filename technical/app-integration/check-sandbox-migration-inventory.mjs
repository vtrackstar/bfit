import assert from "node:assert/strict";
import {inventoryProviderSandbox} from "./sandbox-migration-inventory.mjs";
const a=inventoryProviderSandbox();
assert.equal(a.migrations.length,2);assert(a.migrations.every(x=>x.bytes>0&&/^[a-f0-9]{64}$/.test(x.sha256)));assert.equal(a.digest,inventoryProviderSandbox().digest);assert.equal(a.deploy,false);assert.equal(a.network,false);
console.log(JSON.stringify({scope:"offline exact migration inventory",...a}));
