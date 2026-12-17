import assert from "node:assert/strict";
import { PersonalSchemaMigrationRegistry } from "./schema-migrations.mjs";

const registry = new PersonalSchemaMigrationRegistry()
  .register({
    collection: "personal.programs",
    fromVersion: 1,
    toVersion: 2,
    migrate: payload => ({ ...payload, notes: payload.notes ?? "", migratedFrom: 1 })
  })
  .register({
    collection: "personal.programs",
    fromVersion: 2,
    toVersion: 3,
    migrate: payload => ({ ...payload, status: payload.status ?? "active" })
  });

const original = {
  collection: "personal.programs", id: "program-1", schemaVersion: 1,
  updatedAt: "2026-12-17T12:00:00.000Z", payload: { name: "Base", exercises: [] }
};
const result = registry.migrateRecord(original, { targetVersions: { "personal.programs": 3 } });
assert.equal(result.status, "migrated");
assert.equal(result.steps, 2);
assert.equal(result.record.schemaVersion, 3);
assert.equal(result.record.payload.notes, "");
assert.equal(result.record.payload.status, "active");
assert.equal(original.schemaVersion, 1);
assert.equal(original.payload.notes, undefined);

assert.equal(registry.migrateRecord(original, { targetVersions: { "personal.programs": 1 } }).status, "current");
assert.equal(registry.migrateRecord({ ...original, schemaVersion: 4 }, { targetVersions: { "personal.programs": 3 } }).reason, "record-newer-than-target");
assert.equal(registry.migrateRecord({ ...original, collection: "personal.sessions" }, { targetVersions: { "personal.sessions": 2 } }).reason, "missing-schema-migration");
assert.equal(registry.migrateRecord(original, { targetVersions: {} }).reason, "target-schema-not-registered");
assert.equal(registry.migrateRecord(original, { targetVersions: { "personal.programs": 3 }, maxSteps: 1 }).reason, "schema-migration-step-limit");
assert.throws(() => registry.register({ collection: "personal.programs", fromVersion: 1, toVersion: 2, migrate: x => x }), /already registered/);
assert.throws(() => registry.register({ collection: "personal.programs", fromVersion: 1, toVersion: 3, migrate: x => x }), /advance one version/);
assert.throws(() => new PersonalSchemaMigrationRegistry().migrateRecord({ ...original, id: "" }, { targetVersions: { "personal.programs": 3 } }), /Invalid Personal record/);
assert.throws(() => new PersonalSchemaMigrationRegistry().migrateRecord({ ...original, id: "bad\u0000id" }, { targetVersions: { "personal.programs": 3 } }), /Invalid Personal record/);
assert.throws(() => new PersonalSchemaMigrationRegistry().migrateRecord({ ...original, payload: { created: new Date() } }, { targetVersions: { "personal.programs": 3 } }), /Invalid Personal record/);
const invalidTransform = new PersonalSchemaMigrationRegistry().register({
  collection: "personal.programs", fromVersion: 1, toVersion: 2, migrate: () => new Date()
});
assert.throws(() => invalidTransform.migrateRecord(original, { targetVersions: { "personal.programs": 2 } }), /object payload/);

const mixed = registry.migrateRecords([
  original,
  { ...original, id: "future", schemaVersion: 5 },
  { ...original, id: "missing", collection: "personal.sessions" }
], { targetVersions: { "personal.programs": 3, "personal.sessions": 2 } });
assert.equal(mixed.ready, false);
assert.deepEqual(mixed.records, [], "A mixed batch must not expose a partial commit-ready record list.");
assert.equal(mixed.held.length, 2);
assert.equal(mixed.proposedMigratedCount, 1);
assert.equal(mixed.proposedCurrentCount, 0);

const duplicateBatch = registry.migrateRecords([
  original,
  { ...original, payload: { ...original.payload } }
], { targetVersions: { "personal.programs": 3 } });
assert.equal(duplicateBatch.ready, false);
assert.deepEqual(duplicateBatch.records, []);
assert.equal(duplicateBatch.held.length, 2);
assert(duplicateBatch.held.every(item => item.reason === "duplicate-record-identity"));
// Keep this test file executable directly under Node.js.
console.log("PASS Personal schema migration registry: deterministic forward-only transforms, immutable source records, unknown/newer schema holds, duplicate registration and bounded steps.");
