export const PERSONAL_MIGRATION_FORMAT = "bfit.personal.portable-migration";
export const PERSONAL_MIGRATION_FORMAT_VERSION = 1;

const text = (value, max = 512) => typeof value === "string" && value.trim().length > 0 &&
  value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
// Bound nesting and collection sizes and reject prototype-sensitive keys before admitting portable payloads.
const jsonValue = (value, depth = 0) => {
  if (depth > 32) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 50000 && value.every(item => jsonValue(item, depth + 1));
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const keys = Object.keys(value);
  return keys.length <= 2000 && keys.every(key =>
    !["__proto__", "prototype", "constructor"].includes(key) && jsonValue(value[key], depth + 1)
  );
};

// Sort object keys but retain array order: record ordering remains part of the exact digest contract.
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  if (typeof value === "number" && !Number.isFinite(value)) throw new TypeError("Non-finite number in migration data.");
  if (value === undefined) throw new TypeError("Undefined value in migration data.");
  return JSON.stringify(value);
}

export async function sha256(value, cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.subtle?.digest) throw new Error("Web Crypto SHA-256 is required for migration files.");
  // Strings are hashed as supplied; structured values use canonical JSON. Neither digest establishes ownership or permission.
  const bytes = new TextEncoder().encode(typeof value === "string" ? value : canonicalJson(value));
  const digest = await cryptoProvider.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function exactKeys(value, expected) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    canonicalJson(Object.keys(value).sort()) === canonicalJson([...expected].sort());
}
function assertRecord(record) {
  if (!exactKeys(record, ["collection", "id", "schemaVersion", "updatedAt", "payload"]) ||
      !text(record.collection, 128) || !text(record.id, 512) ||
      !Number.isSafeInteger(record.schemaVersion) || record.schemaVersion < 1 ||
      !text(record.updatedAt, 40) || !Number.isFinite(Date.parse(record.updatedAt)) ||
      !jsonValue(record.payload)) throw new TypeError("Invalid Personal migration record.");
}
// Collection and record identity together define the collision boundary, not display labels or timestamps.
const recordKey = record => `${record.collection}\u0000${record.id}`;
// Normalize to a browser origin; unencrypted HTTP is supported only for local development.
function canonicalOrigin(value) {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new TypeError("Migration origins must be HTTP(S) URLs without credentials.");
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new TypeError("HTTP migration origins are allowed only for local development.");
  return url.origin;
}

export async function createPortableMigrationBundle({
  appId = "bfit-personal", sourceOrigin, exportedAt = new Date().toISOString(), sourceRevision = null, records,
  cryptoProvider = globalThis.crypto
}) {
  if (!text(appId) || !text(sourceOrigin) || !text(exportedAt) || !Array.isArray(records) ||
      !(sourceRevision === null || Number.isSafeInteger(sourceRevision) && sourceRevision >= 0)) throw new TypeError("Migration bundle metadata and records are required.");
  if (!Number.isFinite(Date.parse(exportedAt))) throw new TypeError("Export timestamp is invalid.");
  const origin = canonicalOrigin(sourceOrigin), seen = new Set();
  for (const record of records) {
    assertRecord(record);
    const key = recordKey(record);
    if (seen.has(key)) throw new TypeError("Duplicate record identity in migration bundle.");
    seen.add(key);
  }
  // Bind manifest, origin, source revision and payloads in the portable envelope digest.
  const body = {
    format: PERSONAL_MIGRATION_FORMAT, formatVersion: PERSONAL_MIGRATION_FORMAT_VERSION, appId,
    source: { origin, exportedAt, sourceRevision },
    manifest: { recordCount: records.length, collections: [...new Set(records.map(record => record.collection))].sort() },
    records
  };
  return { ...body, integrity: { algorithm: "sha256", digest: await sha256(body, cryptoProvider) } };
}

export async function inspectPortableMigrationBundle(bundle, {
  expectedAppId = "bfit-personal", targetOrigin, cryptoProvider = globalThis.crypto
} = {}) {
  // Validate the complete envelope, manifest and digest independently; cross-origin status is reported separately from validity.
  const errors = [];
  if (!bundle || bundle.format !== PERSONAL_MIGRATION_FORMAT) errors.push("Unsupported migration file.");
  if (bundle?.formatVersion !== PERSONAL_MIGRATION_FORMAT_VERSION) errors.push("Unsupported migration format version.");
  if (bundle?.appId !== expectedAppId) errors.push("This file belongs to a different app.");
  if (!exactKeys(bundle, ["format", "formatVersion", "appId", "source", "manifest", "records", "integrity"])) errors.push("Migration envelope fields are invalid.");
  if (!exactKeys(bundle?.source, ["origin", "exportedAt", "sourceRevision"])) errors.push("Migration source metadata is invalid.");
  if (!exactKeys(bundle?.manifest, ["recordCount", "collections"])) errors.push("Migration manifest fields are invalid.");
  if (!exactKeys(bundle?.integrity, ["algorithm", "digest"])) errors.push("Migration integrity metadata is invalid.");
  if (!text(bundle?.source?.exportedAt, 40) || !Number.isFinite(Date.parse(bundle.source.exportedAt))) errors.push("Migration export timestamp is invalid.");
  if (!(bundle?.source?.sourceRevision === null || Number.isSafeInteger(bundle?.source?.sourceRevision) && bundle.source.sourceRevision >= 0)) errors.push("Migration source revision is invalid.");
  let sourceOrigin = null, canonicalTargetOrigin = null;
  try { sourceOrigin = canonicalOrigin(bundle.source.origin); if (sourceOrigin !== bundle.source.origin) errors.push("Source origin is not canonical."); }
  catch { errors.push("Source origin is invalid."); }
  try { canonicalTargetOrigin = canonicalOrigin(targetOrigin); }
  catch { errors.push("Target origin is invalid."); }
  if (!Array.isArray(bundle.records)) errors.push("Migration records are missing.");
  if (Array.isArray(bundle.records)) {
    const seen = new Set();
    for (const record of bundle.records) {
      try { assertRecord(record); const key = recordKey(record); if (seen.has(key)) errors.push("Duplicate record identity."); seen.add(key); }
      catch { errors.push("A migration record is malformed."); }
    }
    if (bundle.manifest?.recordCount !== bundle.records.length) errors.push("Record count does not match the manifest.");
    if (!Array.isArray(bundle.manifest?.collections) || bundle.manifest.collections.some(value => !text(value, 128))) errors.push("Migration collection manifest is invalid.");
    const collections = [...new Set(bundle.records.filter(r => r && text(r.collection)).map(r => r.collection))].sort();
    try {
      if (canonicalJson(bundle.manifest?.collections) !== canonicalJson(collections)) errors.push("Collection manifest does not match the records.");
    } catch { errors.push("Collection manifest is missing or malformed."); }
  }
  try {
    const expected = await sha256(Object.fromEntries(Object.entries(bundle ?? {}).filter(([key]) => key !== "integrity")), cryptoProvider);
    if (bundle.integrity?.algorithm !== "sha256" || !/^[a-f0-9]{64}$/.test(bundle.integrity?.digest ?? "") || bundle.integrity.digest !== expected) errors.push("Integrity check failed. The file may be damaged or modified.");
  } catch { errors.push("Migration integrity could not be verified."); }
  return {
    valid: errors.length === 0, errors, sourceOrigin,
    targetOrigin: canonicalTargetOrigin,
    crossOrigin: Boolean(canonicalTargetOrigin && sourceOrigin && canonicalTargetOrigin !== sourceOrigin),
    recordCount: Array.isArray(bundle?.records) ? bundle.records.length : 0
  };
}

export async function planPortableMigration(bundle, existingRecords = [], options = {}) {
  const inspection = await inspectPortableMigrationBundle(bundle, options);
  if (!inspection.valid) throw new Error(`Cannot plan migration: ${inspection.errors.join(" ")}`);
  const existing = new Map();
  for (const record of existingRecords) {
    assertRecord(record); const key = recordKey(record);
    if (existing.has(key)) throw new TypeError("Existing store contains duplicate record identities.");
    existing.set(key, record);
  }
  // The generic plan inserts absent identities and identifies exact matches; differing contents remain conflicts rather than choosing the newest timestamp.
  const operations = [], conflicts = []; let unchanged = 0;
  for (const incoming of bundle.records) {
    const current = existing.get(recordKey(incoming));
    if (!current) operations.push({ type: "insert", record: incoming });
    else if (await sha256(current, options.cryptoProvider) === await sha256(incoming, options.cryptoProvider)) unchanged++;
    else conflicts.push({ collection: incoming.collection, id: incoming.id, existingUpdatedAt: current.updatedAt, incomingUpdatedAt: incoming.updatedAt, reason: "same-identity-different-content" });
  }
  return {
    migrationId: bundle.integrity.digest, sourceOrigin: inspection.sourceOrigin, targetOrigin: inspection.targetOrigin,
    crossOrigin: inspection.crossOrigin, incomingCount: bundle.records.length, insertCount: operations.length,
    unchangedCount: unchanged, conflicts, operations, ready: conflicts.length === 0
  };
}

/** The production adapter must atomically verify revision, write records and receipt, or write nothing. */
export async function commitPortableMigration({ adapter, plan, expectedRevision }) {
  if (!plan?.ready) throw new Error("Resolve migration conflicts before importing.");
  if (!adapter || typeof adapter.createVerifiedBackup !== "function" || typeof adapter.commitMigrationAtomically !== "function") throw new TypeError("A production Personal migration adapter is required.");
  // A verified checkpoint is a prerequisite; the adapter still owns revision checks, atomic writes and receipt persistence.
  const backup = await adapter.createVerifiedBackup();
  if (!backup?.verified || !text(backup.id)) throw new Error("A verified pre-import backup is required.");
  return adapter.commitMigrationAtomically({
    migrationId: plan.migrationId, expectedRevision, operations: plan.operations,
    receipt: { migrationId: plan.migrationId, sourceOrigin: plan.sourceOrigin, importedAt: new Date().toISOString(), backupId: backup.id, recordCount: plan.insertCount }
  });
}
