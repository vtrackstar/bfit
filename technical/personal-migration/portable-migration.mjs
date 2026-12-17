import { createHash } from "node:crypto";

export const PERSONAL_MIGRATION_FORMAT = "bfit.personal.portable-migration";
export const PERSONAL_MIGRATION_FORMAT_VERSION = 1;

const text = value => typeof value === "string" && value.trim().length > 0;
const jsonValue = value => {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(jsonValue);
  if (typeof value !== "object") return false;
  return Object.getPrototypeOf(value) === Object.prototype &&
    Object.values(value).every(jsonValue);
};

export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonicalJson(value[key])}`
    ).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function sha256(value) {
  return createHash("sha256").update(
    typeof value === "string" ? value : canonicalJson(value)
  ).digest("hex");
}

function assertRecord(record) {
  if (!record || !text(record.collection) || !text(record.id) ||
      !Number.isSafeInteger(record.schemaVersion) || record.schemaVersion < 1 ||
      !text(record.updatedAt) || !jsonValue(record.payload)) {
    throw new TypeError("Invalid Personal migration record.");
  }
}

function recordKey(record) {
  return `${record.collection}\u0000${record.id}`;
}

export function createPortableMigrationBundle({
  appId = "bfit-personal",
  sourceOrigin,
  exportedAt = new Date().toISOString(),
  sourceRevision = null,
  records
}) {
  if (!text(appId) || !text(sourceOrigin) || !text(exportedAt) || !Array.isArray(records)) {
    throw new TypeError("Migration bundle metadata and records are required.");
  }
  const origin = new URL(sourceOrigin).origin;
  const seen = new Set();
  for (const record of records) {
    assertRecord(record);
    const key = recordKey(record);
    if (seen.has(key)) throw new TypeError("Duplicate record identity in migration bundle.");
    seen.add(key);
  }
  const body = {
    format: PERSONAL_MIGRATION_FORMAT,
    formatVersion: PERSONAL_MIGRATION_FORMAT_VERSION,
    appId,
    source: { origin, exportedAt, sourceRevision },
    manifest: {
      recordCount: records.length,
      collections: [...new Set(records.map(record => record.collection))].sort()
    },
    records
  };
  return { ...body, integrity: { algorithm: "sha256", digest: sha256(body) } };
}

export function inspectPortableMigrationBundle(bundle, {
  expectedAppId = "bfit-personal",
  targetOrigin
} = {}) {
  const errors = [];
  if (!bundle || bundle.format !== PERSONAL_MIGRATION_FORMAT) errors.push("Unsupported migration file.");
  if (bundle?.formatVersion !== PERSONAL_MIGRATION_FORMAT_VERSION) errors.push("Unsupported migration format version.");
  if (bundle?.appId !== expectedAppId) errors.push("This file belongs to a different app.");
  if (!text(targetOrigin)) errors.push("Target app origin is required.");
  let canonicalTargetOrigin = null;
  try {
    if (new URL(bundle.source.origin).origin !== bundle.source.origin) errors.push("Source origin is not canonical.");
  } catch { errors.push("Source origin is invalid."); }
  try {
    if (!text(targetOrigin)) throw new Error("missing");
    canonicalTargetOrigin = new URL(targetOrigin).origin;
  } catch { errors.push("Target origin is invalid."); }
  if (!Array.isArray(bundle.records)) errors.push("Migration records are missing.");
  if (Array.isArray(bundle.records)) {
    const seen = new Set();
    for (const record of bundle.records) {
      try {
        assertRecord(record);
        const key = recordKey(record);
        if (seen.has(key)) errors.push("Duplicate record identity.");
        seen.add(key);
      } catch { errors.push("A migration record is malformed."); }
    }
    if (bundle.manifest?.recordCount !== bundle.records.length) errors.push("Record count does not match the manifest.");
    const expectedCollections = [...new Set(bundle.records.map(record => record.collection))].sort();
    if (canonicalJson(bundle.manifest?.collections) !== canonicalJson(expectedCollections)) errors.push("Collection manifest does not match the records.");
  }
  if (bundle.integrity?.algorithm !== "sha256" ||
      bundle.integrity?.digest !== sha256(Object.fromEntries(
        Object.entries(bundle ?? {}).filter(([key]) => key !== "integrity")
      ))) errors.push("Integrity check failed. The file may be damaged or modified.");
  return {
    valid: errors.length === 0,
    errors,
    sourceOrigin: bundle?.source?.origin ?? null,
    targetOrigin: canonicalTargetOrigin,
    crossOrigin: Boolean(canonicalTargetOrigin && bundle?.source?.origin &&
      canonicalTargetOrigin !== bundle.source.origin),
    recordCount: Array.isArray(bundle?.records) ? bundle.records.length : 0
  };
}

export function planPortableMigration(bundle, existingRecords = [], options = {}) {
  const inspection = inspectPortableMigrationBundle(bundle, options);
  if (!inspection.valid) throw new Error(`Cannot plan migration: ${inspection.errors.join(" ")}`);
  const existing = new Map();
  for (const record of existingRecords) {
    assertRecord(record);
    const key = recordKey(record);
    if (existing.has(key)) throw new TypeError("Existing store contains duplicate record identities.");
    existing.set(key, record);
  }
  const operations = [];
  const conflicts = [];
  let unchanged = 0;
  for (const incoming of bundle.records) {
    const key = recordKey(incoming);
    const current = existing.get(key);
    if (!current) operations.push({ type: "insert", record: incoming });
    else if (sha256(current) === sha256(incoming)) unchanged++;
    else conflicts.push({
      collection: incoming.collection,
      id: incoming.id,
      existingUpdatedAt: current.updatedAt,
      incomingUpdatedAt: incoming.updatedAt,
      reason: "same-identity-different-content"
    });
  }
  return {
    migrationId: bundle.integrity.digest,
    sourceOrigin: inspection.sourceOrigin,
    targetOrigin: inspection.targetOrigin,
    crossOrigin: inspection.crossOrigin,
    incomingCount: bundle.records.length,
    insertCount: operations.length,
    unchangedCount: unchanged,
    conflicts,
    operations,
    ready: conflicts.length === 0
  };
}

/**
 * The production adapter must implement this as one atomic transaction:
 * verify expected revision, write all records and the migration receipt, or write nothing.
 * A verified backup must be made before this method is called.
 */
export async function commitPortableMigration({ adapter, plan, expectedRevision }) {
  if (!plan?.ready) throw new Error("Resolve migration conflicts before importing.");
  if (!adapter || typeof adapter.createVerifiedBackup !== "function" ||
      typeof adapter.commitMigrationAtomically !== "function") {
    throw new TypeError("A production Personal migration adapter is required.");
  }
  const backup = await adapter.createVerifiedBackup();
  if (!backup?.verified || !text(backup.id)) throw new Error("A verified pre-import backup is required.");
  return adapter.commitMigrationAtomically({
    migrationId: plan.migrationId,
    expectedRevision,
    operations: plan.operations,
    receipt: {
      migrationId: plan.migrationId,
      sourceOrigin: plan.sourceOrigin,
      importedAt: new Date().toISOString(),
      backupId: backup.id,
      recordCount: plan.insertCount
    }
  });
}
