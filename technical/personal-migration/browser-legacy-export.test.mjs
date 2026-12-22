import assert from "node:assert/strict";
import { inspectLegacyBrowserStorage, createLegacyBrowserExport } from "./browser-legacy-export.mjs";
import { inspectPortableMigrationBundle } from "./portable-migration.mjs";

function makeStorage(entries) {
  const values = new Map(entries);
  return {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; }
  };
}
function request(value) {
  const result = { result: value, onsuccess: null, onerror: null };
  queueMicrotask(() => result.onsuccess?.());
  return result;
}
function makeDatabase(stores) {
  return {
    objectStoreNames: Object.keys(stores),
    close() {},
    transaction(name, mode) {
      assert.equal(mode, "readonly");
      const tx = {
        error: null, oncomplete: null, onabort: null, onerror: null,
        objectStore(storeName) {
          assert.equal(typeof tx.oncomplete, "function", "transaction completion must be observed before issuing reads");
          assert.equal(typeof tx.onabort, "function", "transaction abort must be observed before issuing reads");
          const rows = stores[storeName];
          return {
            getAllKeys() { return request(rows.map(row => row[0])); },
            getAll() { return request(rows.map(row => row[1])); },
            put() { throw Error("Exporter attempted a write."); },
            add() { throw Error("Exporter attempted a write."); },
            delete() { throw Error("Exporter attempted a write."); }
          };
        }
      };
      setTimeout(() => tx.oncomplete?.(), 0);
      return tx;
    }
  };
}
function makeIndexedDB(databases) {
  const known = new Map(Object.entries(databases));
  return {
    async databases() { return [...known.keys()].map(name => ({ name, version: 1 })); },
    open(name) {
      const request = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      if (!known.has(name)) throw Error("Exporter tried to open an unknown database.");
      request.result = makeDatabase(known.get(name));
      queueMicrotask(() => request.onsuccess?.());
      return request;
    }
  };
}

const exportedAt = "2026-12-17T17:00:00.000Z";
const storageEntries = [
  ["bfit-50plus-v1", JSON.stringify({ goals: ["balance"] })],
  ["bfit-safety-v1:hold:123", JSON.stringify({ version: 1, active: true })],
  ["bfit-nutrition-v1:owner-1", JSON.stringify({ owner: "owner-1", rows: [] })],
  ["unrelated-preference", "leave alone"]
];
const dbs = {
  "bfit-guest-records-v1": { authority: [["snapshot", { schema: 1, revision: 7, quarantined: false, rows: [["bfit-50plus-v1", "{\"goals\":[\"balance\"]}"]] }]] },
  "bfit-display-preferences-v1": { display: [["training-focus", "{\"schema\":1,\"revision\":2}"]] },
  "bfit-local-public-unconfirmed-v1": { drafts: [["first-5k", { schema: 1, action: { method: "start" } }]] }
};
const inspection = await inspectLegacyBrowserStorage({
  localStorageRef: makeStorage(storageEntries), indexedDBRef: makeIndexedDB(dbs), exportedAt
});
assert.equal(inspection.ready, true);
assert.equal(inspection.inventory.recordCount, 6);
assert.equal(inspection.records.filter(r => r.collection === "legacy.localStorage").length, 3);
assert.equal(inspection.records.filter(r => r.collection.includes("bfit-guest-records-v1")).length, 1);
assert.equal(inspection.records.find(r => r.id === "bfit-nutrition-v1:owner-1").payload.value, storageEntries[2][1]);

const cacheKey = "bfit-approved-feed-v1.1:https://bfit-app.trainwithbfit.workers.dev/bfit/app/exercise-library/catalog.json";
const cacheValue = JSON.stringify({checked: 1797958800000, data:{schema_version:"1.1", entries:[]}});
const cacheStorage = makeStorage([...storageEntries, [cacheKey, cacheValue]]);
const withCache = await createLegacyBrowserExport({
  localStorageRef: cacheStorage, indexedDBRef: makeIndexedDB(dbs),
  sourceOrigin: "https://bfit-app.trainwithbfit.workers.dev", exportedAt
});
assert.deepEqual(withCache.inventory.excludedPublicReferenceCaches,[cacheKey]);
assert.equal(withCache.bundle.records.length,6);
assert.equal(withCache.bundle.records.some(r=>r.id===cacheKey),false);
assert.equal(cacheStorage.getItem(cacheKey),cacheValue);
for(const unknown of [cacheKey+"?unknown",cacheKey.replace("bfit-app.","other-app."),"bfit-approved-feed-v1.1:private-records"]){
 const result=await inspectLegacyBrowserStorage({localStorageRef:makeStorage([...storageEntries,[cacheKey,cacheValue],[unknown,"preserve"]]),indexedDBRef:makeIndexedDB(dbs),exportedAt});
 assert.equal(result.ready,false);
 assert.deepEqual(result.held,[{type:"unmapped-localstorage-key",key:unknown}]);
}

const held = await inspectLegacyBrowserStorage({
  localStorageRef: makeStorage([...storageEntries, ["bfit-new-unknown-v1", "do not drop"]]),
  indexedDBRef: makeIndexedDB(dbs), exportedAt
});
assert.equal(held.ready, false);
assert.equal(held.held.some(item => item.type === "unmapped-localstorage-key" && item.key === "bfit-new-unknown-v1"), true);

const unsupported = await inspectLegacyBrowserStorage({
  localStorageRef: makeStorage(storageEntries),
  indexedDBRef: makeIndexedDB({ ...dbs, "bfit-unrecognized-db": { unknown: [] } }), exportedAt
});
assert.equal(unsupported.ready, false);
assert.equal(unsupported.held.some(item => item.type === "unmapped-indexeddb-database"), true);
const missingStore = await inspectLegacyBrowserStorage({
  localStorageRef: makeStorage(storageEntries),
  indexedDBRef: makeIndexedDB({ "bfit-guest-records-v1": { unexpected: [] } }), exportedAt
});
assert.equal(missingStore.ready, false);
assert.equal(missingStore.held.some(item => item.type === "missing-expected-indexeddb-store"), true);

const changingStorage = {
  length: 1,
  key(index) { return index === 0 ? "bfit-50plus-v1" : null; },
  reads: 0,
  getItem() { this.reads++; return this.reads === 1 ? "version-1" : "version-2"; }
};
await assert.rejects(
  createLegacyBrowserExport({
    localStorageRef: changingStorage, indexedDBRef: makeIndexedDB({}),
    sourceOrigin: "https://bfit-app.trainwithbfit.workers.dev", exportedAt
  }),
  /storage changed while the backup inventory was being read/
);

const bundleResult = await createLegacyBrowserExport({
  localStorageRef: makeStorage(storageEntries), indexedDBRef: makeIndexedDB(dbs),
  sourceOrigin: "https://bfit-app.trainwithbfit.workers.dev", exportedAt
});
const checked = await inspectPortableMigrationBundle(bundleResult.bundle, {
  targetOrigin: "https://migration-test.example.test"
});
assert.equal(checked.valid, true);
assert.equal(bundleResult.inventory.recordCount, bundleResult.bundle.records.length);
assert.equal(bundleResult.bundle.source.sourceRevision, 7);
console.log("PASS browser legacy exporter: allowlisted localStorage, read-only IndexedDB, unknown-key holds, complete bundle integrity.");
