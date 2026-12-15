// Read-only bridge from the app's existing local authority to a server review request.
// It never mutates IndexedDB, uploads records, activates an account, or restores data.
// The injected authority must be the exact same-origin app authority module.
const enc = new TextEncoder();
const exact = (value, keys) => value !== null && typeof value === "object" &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const hold = (reason) => ({
  status: "review-required", reason,
  uploadAuthorized: false, restoreAuthorized: false,
  trainingAuthorized: false, releaseAdmission: false
});
const sha256 = async (value) => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value))),
  byte => byte.toString(16).padStart(2, "0")
).join("");
const order = ([left], [right]) => left < right ? -1 : left > right ? 1 : 0;

function snapshotBytes(snapshot) {
  if (!exact(snapshot, ["schema", "revision", "quarantined", "rows"]) ||
      snapshot.schema !== 1 || !Number.isSafeInteger(snapshot.revision) ||
      snapshot.revision < 0 || snapshot.quarantined !== false ||
      !Array.isArray(snapshot.rows) || snapshot.rows.length > 10000) {
    throw Error("Local record snapshot is not eligible for review");
  }
  const seen = new Set();
  let bytes = 0;
  const rows = snapshot.rows.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 2 ||
        typeof pair[0] !== "string" || typeof pair[1] !== "string" ||
        seen.has(pair[0])) throw Error("Local record rows are invalid");
    seen.add(pair[0]);
    bytes += enc.encode(pair[0]).byteLength + enc.encode(pair[1]).byteLength;
    if (bytes > 8_000_000) throw Error("Local record snapshot exceeds its bound");
    return [pair[0], pair[1]];
  }).sort(order);
  const source = {schema: 1, revision: snapshot.revision, quarantined: false, rows};
  const sourceJson = JSON.stringify(source);
  if (enc.encode(sourceJson).byteLength > 8_000_000) throw Error("Local record snapshot exceeds its bound");
  return {source, sourceJson};
}

export async function captureLocalAuthority({authority, indexedDB, explicit} = {}) {
  try {
    if (explicit !== true || !authority ||
        typeof authority.inspectFixture !== "function" ||
        typeof authority.exportFixture !== "function" || !indexedDB) return hold("explicit-review-required");

    const before = await authority.inspectFixture(indexedDB);
    if (before?.status !== "ready" || !before.snapshot) return hold("local-authority-not-ready");
    const first = snapshotBytes(before.snapshot);

    const exported = await authority.exportFixture(indexedDB, true);
    if (exported?.kind !== "fictional-recovery-evidence" ||
        exported.trainingAuthorized !== false || !exported.snapshot) {
      return hold("local-export-contract-mismatch");
    }
    const captured = snapshotBytes(exported.snapshot);

    const after = await authority.inspectFixture(indexedDB);
    if (after?.status !== "ready" || !after.snapshot) return hold("local-authority-changed");
    const last = snapshotBytes(after.snapshot);

    const [firstDigest, capturedDigest, lastDigest] = await Promise.all([
      sha256(first.sourceJson), sha256(captured.sourceJson), sha256(last.sourceJson)
    ]);
    if (firstDigest !== capturedDigest || capturedDigest !== lastDigest) {
      return hold("local-authority-changed-during-review");
    }

    return {
      status: "local-source-captured",
      snapshot: captured.source,
      sourceJson: captured.sourceJson,
      sourceRevision: captured.source.revision,
      sourceDigest: capturedDigest,
      rowCount: captured.source.rows.length,
      byteLength: enc.encode(captured.sourceJson).byteLength,
      uploadAuthorized: false,
      restoreAuthorized: false,
      trainingAuthorized: false,
      releaseAdmission: false
    };
  } catch {
    return hold("local-authority-review-failed");
  }
}

// Build only the review request. A separate explicit confirmation and a
// trusted server-side semantic review are still required before any upload.
export function createMixedInitialReviewRequest({capture, account} = {}) {
  if (capture?.status !== "local-source-captured" ||
      capture.uploadAuthorized !== false || capture.restoreAuthorized !== false ||
      capture.trainingAuthorized !== false || capture.releaseAdmission !== false ||
      typeof account !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(account) ||
      typeof capture.sourceJson !== "string" ||
      !/^[a-f0-9]{64}$/.test(capture.sourceDigest) ||
      !Number.isSafeInteger(capture.sourceRevision) || capture.sourceRevision < 1) {
    throw Error("Local records are not eligible for account review");
  }
  return {
    operation: "review-mixed-initial",
    account,
    sourceRevision: capture.sourceRevision,
    sourceDigest: capture.sourceDigest,
    explicitTraining: true,
    explicitNutrition: true,
    source: capture.sourceJson
  };
}
