import { createPortableMigrationBundle } from "./portable-migration.mjs";

const EXACT_LOCAL_KEYS = new Set([
  "bfit-50plus-v1", "bfit-weekend-warrior-v1", "bfit.conditioning.public.v1",
  "bfit-mobility-draft-v1", "bfit-glutes-v1", "bfit-first-5k-dev-v1",
  "bfit-first-pistol-squat-v1", "bfit-first-pushup-v1", "bfit-first-pullup-v1",
  "bfit-first-5k-dev-v1", "bfit-reference-visible-v1", "bfit-library-filters-v1"
]);
// Public, regenerable reference content written by the deployed exercise catalog.
// Exact key only: no wildcard cache exclusion and no localStorage mutation.
const PUBLIC_REFERENCE_CACHE_KEYS = new Set([
  "bfit-approved-feed-v1.1:https://bfit-app.trainwithbfit.workers.dev/bfit/app/exercise-library/catalog.json"
]);
const LOCAL_PREFIXES = ["bfit-safety-v1:", "bfit-nutrition-v1:"];
const DATABASES = Object.freeze({
  "bfit-guest-records-v1": ["authority"],
  "bfit-display-preferences-v1": ["display"],
  "bfit-local-public-unconfirmed-v1": ["drafts"],
  "bfit-fixture-cohort-metadata": ["state"]
});
const isBfitKey = key => key.startsWith("bfit-") || key.startsWith("bfit.");
const allowedLocalKey = key => EXACT_LOCAL_KEYS.has(key) || LOCAL_PREFIXES.some(prefix => key.startsWith(prefix));
const safeId = value => {
  if (typeof value === "string" && value.length && value.length <= 512) return `s:${value}`;
  if (typeof value === "number" && Number.isFinite(value)) return `n:${value}`;
  throw new TypeError("Unsupported IndexedDB key type; export held for review.");
};
function jsonSafe(value, depth = 0) {
  if (depth > 32) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(item => jsonSafe(item, depth + 1));
  return !!value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.entries(value).every(([key, item]) => !["__proto__", "prototype", "constructor"].includes(key) && jsonSafe(item, depth + 1));
}
function readRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB read failed."));
  });
}
async function readExistingDatabase(indexedDBRef, name, expectedStores, inventoryVersion, held) {
  let db;
  try {
    const request = indexedDBRef.open(name);
    request.onupgradeneeded = () => {
      try { request.transaction.abort(); } catch {}
    };
    db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open existing IndexedDB database."));
      request.onblocked = () => reject(new Error("IndexedDB database is blocked by another tab."));
    });
    const actualStores = [...db.objectStoreNames];
    for (const storeName of actualStores) {
      if (!expectedStores.includes(storeName)) held.push({ type: "unmapped-indexeddb-store", database: name, store: storeName });
    }
    for (const storeName of expectedStores) {
      if (!actualStores.includes(storeName)) {
        held.push({ type: "missing-expected-indexeddb-store", database: name, store: storeName });
        continue;
      }
      const transaction = db.transaction(storeName, "readonly");
      const transactionDone = new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error || new Error("IndexedDB read transaction aborted."));
        transaction.onerror = () => reject(transaction.error || new Error("IndexedDB read transaction failed."));
      });
      const store = transaction.objectStore(storeName);
      const [keys, values] = await Promise.all([readRequest(store.getAllKeys()), readRequest(store.getAll())]);
      await transactionDone;
      if (keys.length !== values.length) throw new Error("IndexedDB key/value count mismatch.");
      for (let index = 0; index < keys.length; index++) {
        const id = safeId(keys[index]);
        if (!jsonSafe(values[index])) {
          held.push({ type: "unsupported-indexeddb-value", database: name, store: storeName, id });
          continue;
        }
        inventoryVersion.records.push({
          collection: `legacy.indexeddb.${name}.${storeName}`, id, schemaVersion: 1,
          updatedAt: inventoryVersion.exportedAt,
          payload: { key: keys[index], value: values[index] }
        });
      }
    }
  } catch (error) {
    held.push({ type: "indexeddb-read-failed", database: name, reason: String(error?.message || error).slice(0, 240) });
  } finally {
    db?.close();
  }
}

export async function inspectLegacyBrowserStorage({
  localStorageRef = globalThis.localStorage,
  indexedDBRef = globalThis.indexedDB,
  exportedAt = new Date().toISOString()
} = {}) {
  const records = [], held = [], observedLocalKeys = [];
  if (!localStorageRef || !indexedDBRef?.databases) {
    return { ready: false, records, held: [{ type: "required-browser-storage-api-unavailable" }], inventory: null };
  }
  try {
    for (let index = 0; index < localStorageRef.length; index++) {
      const key = localStorageRef.key(index);
      if (typeof key !== "string") continue;
      if (isBfitKey(key)) observedLocalKeys.push(key);
      if (!allowedLocalKey(key)) continue;
      const value = localStorageRef.getItem(key);
      if (typeof value !== "string") {
        held.push({ type: "localstorage-read-failed", key });
        continue;
      }
      records.push({
        collection: "legacy.localStorage", id: key, schemaVersion: 1, updatedAt: exportedAt,
        payload: { encoding: "utf-8-string", value }
      });
    }
  } catch (error) {
    held.push({ type: "localstorage-enumeration-failed", reason: String(error?.message || error).slice(0, 240) });
  }
  for (const key of observedLocalKeys) {
    if (!allowedLocalKey(key) && !PUBLIC_REFERENCE_CACHE_KEYS.has(key)) held.push({ type: "unmapped-localstorage-key", key });
  }

  let databases = [];
  try { databases = await indexedDBRef.databases(); }
  catch (error) { held.push({ type: "indexeddb-inventory-failed", reason: String(error?.message || error).slice(0, 240) }); }
  const observedNames = new Set(databases.map(database => database.name).filter(Boolean));
  for (const name of observedNames) {
    if (!Object.hasOwn(DATABASES, name) && name.startsWith("bfit-")) held.push({ type: "unmapped-indexeddb-database", database: name });
  }
  const inventoryVersion = { records, exportedAt };
  for (const [name, stores] of Object.entries(DATABASES)) {
    if (observedNames.has(name)) await readExistingDatabase(indexedDBRef, name, stores, inventoryVersion, held);
  }
  const summary = {
    localStorageKeys: observedLocalKeys.sort(),
    excludedPublicReferenceCaches: observedLocalKeys.filter(key => PUBLIC_REFERENCE_CACHE_KEYS.has(key)),
    knownDatabases: [...observedNames].filter(name => Object.hasOwn(DATABASES, name)).sort(),
    recordCount: records.length,
    recordCountsByCollection: Object.fromEntries([...new Set(records.map(record => record.collection))].sort().map(collection => [collection, records.filter(record => record.collection === collection).length])),
    heldCount: held.length
  };
  return { ready: held.length === 0, records, held, inventory: summary };
}

export async function createLegacyBrowserExport(options = {}) {
  const exportedAt = options.exportedAt ?? new Date().toISOString();
  const inspection = await inspectLegacyBrowserStorage({ ...options, exportedAt });
  if (!inspection.ready) {
    const error = new Error("Export held: review unmapped or unreadable browser records before creating a complete backup.");
    error.inspection = inspection;
    throw error;
  }
  // Browser storage has no transaction spanning localStorage and all IndexedDB databases.
  // Require two consecutive identical read-only inventories so a concurrent app write
  // during the scan cannot silently produce a mixed-time backup.
  const confirmation = await inspectLegacyBrowserStorage({ ...options, exportedAt });
  if (!confirmation.ready || JSON.stringify(inspection.records) !== JSON.stringify(confirmation.records)) {
    const error = new Error("Export held: browser storage changed while the backup inventory was being read. Close other BFit tabs and try again.");
    error.inspection = confirmation;
    throw error;
  }
  const sourceOrigin = options.sourceOrigin ?? globalThis.location?.origin;
  if (!sourceOrigin) throw new Error("Current app origin is unavailable.");
  const authorityRecord = inspection.records.find(record =>
    record.collection === "legacy.indexeddb.bfit-guest-records-v1.authority" &&
    record.payload?.key === "snapshot"
  );
  const sourceRevision = Number.isSafeInteger(authorityRecord?.payload?.value?.revision)
    ? authorityRecord.payload.value.revision : null;
  const bundle = await createPortableMigrationBundle({
    sourceOrigin, exportedAt,
    sourceRevision, records: inspection.records,
    cryptoProvider: options.cryptoProvider
  });
  const serializedBytes = new TextEncoder().encode(JSON.stringify(bundle)).byteLength;
  if (serializedBytes > 25_000_000) throw new Error("Export exceeds the 25 MB safety limit. Preserve this browser data and request a reviewed export path.");
  return { bundle, inventory: inspection.inventory, serializedBytes };
}

export function downloadPortableMigrationBundle(bundle, {
  documentRef = globalThis.document,
  URLRef = globalThis.URL
} = {}) {
  if (!documentRef?.createElement || !URLRef?.createObjectURL) throw new Error("File download is unavailable in this browser.");
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  const url = URLRef.createObjectURL(blob);
  try {
    const anchor = documentRef.createElement("a");
    anchor.href = url;
    anchor.download = `bfit-personal-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.hidden = true;
    documentRef.body.append(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URLRef.revokeObjectURL(url), 60_000);
  }
}
