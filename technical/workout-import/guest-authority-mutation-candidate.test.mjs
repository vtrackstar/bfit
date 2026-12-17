import assert from "node:assert/strict";
import { applyGuestAuthorityMutation } from "./guest-authority-mutation-candidate.mjs";

const validate = snapshot => {
  if (!snapshot || snapshot.schema !== 1 || !Number.isSafeInteger(snapshot.revision) ||
      !Array.isArray(snapshot.rows) || snapshot.rows.some(row => !Array.isArray(row) || row.length !== 2)) {
    throw new Error("invalid snapshot");
  }
  if (snapshot.rows.some(([key, value]) =>
    typeof key !== "string" || typeof value !== "string" ||
    !(/^(bfit-safety-v1:|bfit-authority-receipt:)/.test(key) ||
      ["bfit-personal-programs-v1","bfit-personal-session-history-v1"].includes(key)))) {
    throw new Error("unknown key");
  }
  return snapshot;
};
const empty = () => ({ schema: 1, revision: 0, quarantined: false, rows: [] });
const results = [];
const test = (name, fn) => {
  try { fn(); results.push({ name, pass: true }); }
  catch (error) { results.push({ name, pass: false, error: String(error) }); }
};
const id = "00000000-0000-4000-8000-000000000000";

test("requires both a full-snapshot validator and a synchronous decision", () => {
  assert.throws(() => applyGuestAuthorityMutation(empty(), { decide: () => ({ ok: true }) }));
  assert.throws(() => applyGuestAuthorityMutation(empty(), {}, validate));
});
test("rejects a stale revision before running the decision", () => {
  let called = false;
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 9, decide: () => { called = true; return { ok: true }; }
  }, validate);
  assert.equal(result.conflict, true);
  assert.equal(called, false);
  assert.equal(result.nextSnapshot, null);
});
test("commits one validated snapshot revision for a successful change", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0,
    decide: storage => { storage.setItem("bfit-personal-programs-v1", JSON.stringify({ schema: 1, programs: [] })); return { ok: true }; }
  }, validate);
  assert.equal(result.ok, true);
  assert.equal(result.revision, 1);
  assert.equal(result.nextSnapshot.rows.length, 1);
});
test("does not increment the revision for a successful no-op", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0, decide: () => ({ ok: true, unchanged: true })
  }, validate);
  assert.equal(result.ok, true);
  assert.equal(result.changed, false);
  assert.equal(result.revision, 0);
});
test("writes a canonical idempotency receipt in the same next snapshot", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0, receipt: { id, action: "personal:save-program" },
    decide: () => ({ ok: true })
  }, validate);
  assert.equal(result.ok, true);
  assert.equal(result.revision, 1);
  assert.deepEqual(result.nextSnapshot.rows[0], [
    "bfit-authority-receipt:" + id,
    JSON.stringify({ id, action: "personal:save-program", revision: 1 })
  ]);
});
test("refuses to replay an action with an existing receipt", () => {
  const snapshot = empty();
  snapshot.revision = 1;
  snapshot.rows.push(["bfit-authority-receipt:" + id,
    JSON.stringify({ id, action: "personal:save-program", revision: 1 })]);
  let called = false;
  const result = applyGuestAuthorityMutation(snapshot, {
    expectedRevision: 1, receipt: { id, action: "personal:save-program" },
    decide: () => { called = true; return { ok: true }; }
  }, validate);
  assert.equal(result.duplicate, true);
  assert.equal(called, false);
  assert.equal(result.nextSnapshot, null);
});
test("rejects invalid receipts before evaluating the decision", () => {
  assert.throws(() => applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0, receipt: { id: "not-a-uuid", action: "save" }, decide: () => ({ ok: true })
  }, validate));
});
test("rejects receipt requests containing undeclared fields", () => {
  assert.throws(() => applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0, receipt: { id, action: "save", payload: "not allowed" },
    decide: () => ({ ok: true })
  }, validate));
});
test("does not commit when the full resulting snapshot fails validation", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0,
    decide: storage => { storage.setItem("unknown-row", "{}"); return { ok: true }; }
  }, validate);
  assert.equal(result.ok, false);
  assert.equal(result.nextSnapshot, null);
});
test("does not commit a failed decision that staged partial changes", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0,
    decide: storage => { storage.setItem("bfit-personal-programs-v1", "{}"); return { ok: false, error: "no" }; }
  }, validate);
  assert.equal(result.ok, false);
  assert.equal(result.quarantineRequired, true);
  assert.equal(result.nextSnapshot, null);
});
test("rejects asynchronous decisions rather than committing later side effects", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    expectedRevision: 0, decide: () => Promise.resolve({ ok: true })
  }, validate);
  assert.equal(result.ok, false);
  assert.equal(result.nextSnapshot, null);
});
test("stale-safety mode can write Safety rows but cannot read or write Personal rows", () => {
  const result = applyGuestAuthorityMutation(empty(), {
    allowStaleSafety: true,
    decide: storage => {
      storage.setItem("bfit-safety-v1:hold:abcdefghijklmnop", "{}");
      return { ok: true };
    }
  }, validate);
  assert.equal(result.ok, true);
  assert.equal(result.revision, 1);
  const blocked = applyGuestAuthorityMutation(empty(), {
    allowStaleSafety: true,
    decide: storage => { storage.setItem("bfit-personal-programs-v1", "{}"); return { ok: true }; }
  }, validate);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.nextSnapshot, null);
});
test("stale-safety mode cannot delete an existing Safety event", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-safety-v1:hold:abcdefghijklmnop", "{}"]);
  const result = applyGuestAuthorityMutation(snapshot, {
    allowStaleSafety: true,
    decide: storage => { storage.removeItem("bfit-safety-v1:hold:abcdefghijklmnop"); return { ok: true }; }
  }, validate);
  assert.equal(result.ok, false);
  assert.equal(result.nextSnapshot, null);
});
test("stale-safety mode cannot overwrite an existing Safety event", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-safety-v1:hold:abcdefghijklmnop", "{}"]);
  const result = applyGuestAuthorityMutation(snapshot, {
    allowStaleSafety: true,
    decide: storage => { storage.setItem("bfit-safety-v1:hold:abcdefghijklmnop", "{\"changed\":true}"); return { ok: true }; }
  }, validate);
  assert.equal(result.ok, false);
  assert.equal(result.nextSnapshot, null);
});
test("does not allow ordinary receipts on stale-safety writes", () => {
  assert.throws(() => applyGuestAuthorityMutation(empty(), {
    allowStaleSafety: true, receipt: { id, action: "safety" }, decide: () => ({ ok: true })
  }, validate));
});

if (results.some(result => !result.pass)) {
  console.error(JSON.stringify(results, null, 2));
  process.exitCode = 1;
} else console.log(JSON.stringify(results, null, 2));
