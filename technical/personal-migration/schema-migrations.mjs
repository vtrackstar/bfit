const validText = value => typeof value === "string" && value.trim().length > 0 &&
  value.length <= 512 && !/[\u0000-\u001f\u007f]/.test(value);
const validVersion = value => Number.isSafeInteger(value) && value >= 1;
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
const cloneJson = value => JSON.parse(JSON.stringify(value));

/**
 * Pure, deterministic schema migration registry.
 * It never writes storage and never downgrades records. Every transform must
 * return a new payload; the original record remains available to the caller.
 */
export class PersonalSchemaMigrationRegistry {
  #transforms = new Map();

  register({ collection, fromVersion, toVersion, migrate }) {
    if (!validText(collection) || !validVersion(fromVersion) || !validVersion(toVersion) ||
        toVersion !== fromVersion + 1 || typeof migrate !== "function") {
      throw new TypeError("A schema migration must advance one version for a named collection.");
    }
    const key = this.#key(collection, fromVersion);
    if (this.#transforms.has(key)) throw new Error("A migration is already registered for this collection and version.");
    this.#transforms.set(key, migrate);
    return this;
  }

  #key(collection, version) { return collection + "\u0000" + version; }

  migrateRecord(record, { targetVersions, maxSteps = 20 } = {}) {
    if (!record || !validText(record.collection) || !validText(record.id) ||
        !validVersion(record.schemaVersion) || !validText(record.updatedAt) ||
        !Number.isFinite(Date.parse(record.updatedAt)) || !jsonValue(record.payload) ||
        !record.payload || typeof record.payload !== "object" || Array.isArray(record.payload)) {
      throw new TypeError("Invalid Personal record for schema migration.");
    }
    const targetVersion = targetVersions?.[record.collection];
    if (!validVersion(targetVersion)) {
      return { status: "held", reason: "target-schema-not-registered", record: cloneJson(record) };
    }
    if (record.schemaVersion > targetVersion) {
      return { status: "held", reason: "record-newer-than-target", record: cloneJson(record) };
    }
    if (record.schemaVersion === targetVersion) {
      return { status: "current", record: cloneJson(record), steps: 0 };
    }
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > 100) {
      throw new TypeError("Schema migration step limit is invalid.");
    }
    let current = cloneJson(record), steps = 0;
    while (current.schemaVersion < targetVersion) {
      if (steps >= maxSteps) {
        return { status: "held", reason: "schema-migration-step-limit", record: cloneJson(record) };
      }
      const migrate = this.#transforms.get(this.#key(current.collection, current.schemaVersion));
      if (!migrate) {
        return { status: "held", reason: "missing-schema-migration", record: cloneJson(record) };
      }
      const beforeVersion = current.schemaVersion;
      const beforeIdentity = current.collection + "\u0000" + current.id;
      const nextPayload = migrate(cloneJson(current.payload), cloneJson(current));
      if (!nextPayload || typeof nextPayload !== "object" || Array.isArray(nextPayload) || !jsonValue(nextPayload)) {
        throw new TypeError("Schema migration must return an object payload.");
      }
      current = {
        ...current,
        payload: cloneJson(nextPayload),
        schemaVersion: beforeVersion + 1
      };
      if (current.collection + "\u0000" + current.id !== beforeIdentity) {
        throw new Error("Schema migration cannot change record identity.");
      }
      steps++;
    }
    return { status: "migrated", record: current, steps };
  }

  migrateRecords(records, options = {}) {
    if (!Array.isArray(records) || records.length > 50000) throw new TypeError("Schema migration record list is invalid.");
    const results = records.map(record => this.migrateRecord(record, options));
    const identity = record => record.collection + String.fromCharCode(0) + record.id;
    const seen = new Set(), duplicates = new Set();
    for (const result of results) {
      if (result.status === "held") continue;
      const key = identity(result.record);
      if (seen.has(key)) duplicates.add(key);
      seen.add(key);
    }
    const held = results.filter(result => result.status === "held").map(result => ({
      collection: result.record.collection, id: result.record.id, reason: result.reason
    }));
    for (const result of results) {
      if (result.status !== "held" && duplicates.has(identity(result.record))) {
        held.push({
          collection: result.record.collection, id: result.record.id,
          reason: "duplicate-record-identity"
        });
      }
    }
    const ready = held.length === 0;
    return {
      ready,
      // Never expose a partial record batch as migration-ready. A caller must
      // not accidentally commit a valid subset while dropping held records.
      records: ready ? results.map(result => result.record) : [],
      held,
      // These are diagnostic counts for the preview only, not commit authority.
      proposedMigratedCount: results.filter(result => result.status === "migrated").length,
      proposedCurrentCount: results.filter(result => result.status === "current").length
    };
  }
}
