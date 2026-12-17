import assert from "node:assert/strict";
import {
  createPortableMigrationBundle, inspectPortableMigrationBundle, planPortableMigration, commitPortableMigration, sha256
} from "./portable-migration.mjs";

const records = [
  { collection: "personal.programs", id: "program-1", schemaVersion: 1, updatedAt: "2026-12-17T10:00:00.000Z", payload: { name: "Base plan", sessions: [{ id: "day-1" }] } },
  { collection: "personal.sessions", id: "attempt-1", schemaVersion: 1, updatedAt: "2026-12-17T11:00:00.000Z", payload: { programId: "program-1", completed: false, sets: [{ reps: 5 }] } },
  { collection: "personal.history", id: "history-1", schemaVersion: 1, updatedAt: "2026-12-17T11:30:00.000Z", payload: { sessionId: "attempt-1", status: "in-progress" } }
];
const bundle = await createPortableMigrationBundle({ sourceOrigin: "https://old.example.test/app/", records });
const valid = await inspectPortableMigrationBundle(bundle, { targetOrigin: "https://new.example.test" });
assert.equal(valid.valid, true);
assert.equal(valid.crossOrigin, true);
assert.equal(valid.recordCount, 3);
const sameOrigin = await inspectPortableMigrationBundle(bundle, { targetOrigin: "https://old.example.test/another-path" });
assert.equal(sameOrigin.valid, true);
assert.equal(sameOrigin.crossOrigin, false);
assert.equal((await inspectPortableMigrationBundle(bundle, { targetOrigin: "not a URL" })).valid, false);
assert.equal((await inspectPortableMigrationBundle(bundle, { targetOrigin: "http://example.test" })).valid, false);

const plan = await planPortableMigration(bundle, [records[0]], { targetOrigin: "https://new.example.test" });
assert.equal(plan.ready, true);
assert.equal(plan.insertCount, 2);
assert.equal(plan.unchangedCount, 1);
assert.equal(plan.conflicts.length, 0);

const changed = { ...records[0], payload: { name: "Changed plan" } };
const conflict = await planPortableMigration(bundle, [changed], { targetOrigin: "https://new.example.test" });
assert.equal(conflict.ready, false);
assert.equal(conflict.conflicts.length, 1);
await assert.rejects(() => planPortableMigration({ ...bundle, integrity: { algorithm: "sha256", digest: "0".repeat(64) } }, [], { targetOrigin: "https://new.example.test" }), /Integrity check failed/);

const missingManifest = structuredClone(bundle);
delete missingManifest.manifest.collections;
assert.equal((await inspectPortableMigrationBundle(missingManifest, { targetOrigin: "https://new.example.test" })).valid, false);
const extraEnvelope = structuredClone(bundle);
extraEnvelope.unrecognized = true;
extraEnvelope.integrity.digest = await sha256(Object.fromEntries(Object.entries(extraEnvelope).filter(([key]) => key !== "integrity")));
const extraCheck = await inspectPortableMigrationBundle(extraEnvelope, { targetOrigin: "https://new.example.test" });
assert.equal(extraCheck.valid, false);
assert.equal(extraCheck.errors.includes("Migration envelope fields are invalid."), true);
const extraRecord = structuredClone(bundle);
extraRecord.records[0].unexpected = "field";
extraRecord.integrity.digest = await sha256(Object.fromEntries(Object.entries(extraRecord).filter(([key]) => key !== "integrity")));
assert.equal((await inspectPortableMigrationBundle(extraRecord, { targetOrigin: "https://new.example.test" })).valid, false);
const tampered = structuredClone(bundle);
tampered.records[0].payload.name = "Tampered";
assert.equal((await inspectPortableMigrationBundle(tampered, { targetOrigin: "https://new.example.test" })).valid, false);
const wrongApp = await inspectPortableMigrationBundle(bundle, { expectedAppId: "other-app", targetOrigin: "https://new.example.test" });
assert.equal(wrongApp.valid, false);
await assert.rejects(() => createPortableMigrationBundle({ sourceOrigin: "https://old.example.test", records: [records[0], records[0]] }), /Duplicate record identity/);
await assert.rejects(() => createPortableMigrationBundle({
  sourceOrigin: "https://old.example.test",
  records: [{ ...records[0], id: "bad\u0000identity" }]
}), /Invalid Personal migration record/);
const polluted = JSON.parse('{"collection":"personal.test","id":"test-00000001","schemaVersion":1,"updatedAt":"2026-12-17T10:00:00.000Z","payload":{"__proto__":{"admin":true}}}');
await assert.rejects(() => createPortableMigrationBundle({ sourceOrigin: "https://old.example.test", records: [polluted] }), /Invalid Personal migration record/);
await assert.rejects(() => createPortableMigrationBundle({ sourceOrigin: "https://old.example.test", records: [], sourceRevision: -1 }), /metadata/);

let backupMade = false, committed = false;
const result = await commitPortableMigration({
  plan, expectedRevision: 4,
  adapter: {
    async createVerifiedBackup() { backupMade = true; return { verified: true, id: "backup-1" }; },
    async commitMigrationAtomically(input) {
      committed = true; assert.equal(input.expectedRevision, 4); assert.equal(input.operations.length, 2);
      assert.equal(input.receipt.backupId, "backup-1"); return { ok: true, revision: 5 };
    }
  }
});
assert.equal(backupMade, true);
assert.equal(committed, true);
assert.equal(result.revision, 5);

let unsafeCommitCalled = false;
await assert.rejects(() => commitPortableMigration({
  plan: conflict,
  adapter: { async createVerifiedBackup() { return { verified: true, id: "backup-2" }; }, async commitMigrationAtomically() { unsafeCommitCalled = true; } }
}), /Resolve migration conflicts/);
assert.equal(unsafeCommitCalled, false);
await assert.rejects(() => commitPortableMigration({
  plan, adapter: { async createVerifiedBackup() { return { verified: false, id: "backup-3" }; }, async commitMigrationAtomically() { throw Error("must not commit"); } }
}), /verified pre-import backup/);

console.log("PASS portable migration: browser Web Crypto, integrity, cross-origin plan, deduplication, conflicts, backup-before-atomic-commit, fail-closed.");
