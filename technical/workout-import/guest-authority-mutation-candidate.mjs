// Pure atomic-mutation planner for the production-owned guest authority.
// It never opens IndexedDB or commits data; the caller must persist nextSnapshot
// and perform a transaction-scoped readback before reporting success.
const RECEIPT_PREFIX = "bfit-authority-receipt:";
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sameRows = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const error = message => ({ ok: false, error: message, nextSnapshot: null });

function validateReceipt(receipt) {
  if (receipt === null) return;
  if (!receipt || Array.isArray(receipt) ||
      Object.keys(receipt).sort().join(",") !== "action,id" ||
      !UUID_V4.test(receipt.id ?? "") ||
      typeof receipt.action !== "string" || !receipt.action ||
      receipt.action.length > 32000) {
    throw new Error("Invalid authority receipt request");
  }
}

export function applyGuestAuthorityMutation(snapshot, {
  expectedRevision,
  allowStaleSafety = false,
  decide,
  receipt = null
} = {}, validateSnapshot) {
  if (typeof validateSnapshot !== "function" || typeof decide !== "function") {
    throw new Error("Authority validator and synchronous decision are required");
  }
  validateReceipt(receipt);
  if (allowStaleSafety && receipt !== null) {
    throw new Error("Safety writes cannot create ordinary action receipts");
  }

  validateSnapshot(snapshot);
  if (snapshot.quarantined) return error("Authority is quarantined; review is required");
  if (!allowStaleSafety &&
      (!Number.isSafeInteger(expectedRevision) || expectedRevision !== snapshot.revision)) {
    return {
      ok: false, revision: snapshot.revision,
      error: "Records changed; review again", conflict: true, nextSnapshot: null
    };
  }

  const map = new Map(snapshot.rows);
  const receiptKey = receipt ? RECEIPT_PREFIX + receipt.id : null;
  if (receiptKey && map.has(receiptKey)) {
    return {
      ok: false, revision: snapshot.revision,
      error: "This action already has a receipt; review instead of replaying",
      duplicate: true, nextSnapshot: null
    };
  }

  const safetyOnly = key => typeof key === "string" && key.startsWith("bfit-safety-v1:");
  const visibleKeys = () => [...map.keys()].filter(key => !allowStaleSafety || safetyOnly(key));
  const storage = {
    get length() { return visibleKeys().length; },
    key(index) { return visibleKeys()[index] ?? null; },
    getItem(key) {
      if (allowStaleSafety && !safetyOnly(key)) throw new Error("Safety action out of scope");
      return map.get(String(key)) ?? null;
    },
    setItem(key, value) {
      key = String(key);
      if (allowStaleSafety && !safetyOnly(key)) throw new Error("Safety action out of scope");
      if (allowStaleSafety && map.has(key)) throw new Error("Safety ledger events are append-only");
      map.set(key, String(value));
    },
    removeItem(key) {
      key = String(key);
      if (allowStaleSafety) throw new Error("Safety ledger events are append-only");
      map.delete(key);
    }
  };
  const originalRows = snapshot.rows;
  let outcome;
  try {
    outcome = decide(storage);
    if (!outcome || typeof outcome.ok !== "boolean" ||
        typeof outcome.then === "function") {
      throw new Error("Decision must return a synchronous outcome");
    }
  } catch (cause) {
    return {
      ok: false, revision: snapshot.revision,
      error: "The proposed change could not be validated",
      quarantineRequired: !sameRows([...map], originalRows),
      nextSnapshot: null
    };
  }

  const stagedRows = [...map];
  const changed = !sameRows(stagedRows, originalRows);
  if (!outcome.ok) {
    return {
      ...outcome, ok: false, revision: snapshot.revision,
      quarantineRequired: changed, nextSnapshot: null
    };
  }
  if (allowStaleSafety && stagedRows.some(([key]) =>
      !safetyOnly(key) && !originalRows.some(([oldKey, oldValue]) => oldKey === key &&
        oldValue === map.get(key)))) {
    return error("Safety action attempted to change a non-safety record");
  }
  if (!changed && !receipt) {
    return { ...outcome, ok: true, revision: snapshot.revision,
      changed: false, nextSnapshot: snapshot };
  }
  if (snapshot.revision === Number.MAX_SAFE_INTEGER) {
    return error("Authority revision is exhausted");
  }

  if (receipt) {
    map.set(receiptKey, JSON.stringify({
      id: receipt.id, action: receipt.action, revision: snapshot.revision + 1
    }));
  }
  const nextSnapshot = {
    schema: snapshot.schema,
    revision: snapshot.revision + 1,
    quarantined: false,
    rows: [...map]
  };
  try {
    validateSnapshot(nextSnapshot);
  } catch {
    return {
      ok: false, revision: snapshot.revision,
      error: "The complete resulting snapshot failed validation",
      quarantineRequired: true, nextSnapshot: null
    };
  }
  return {
    ...outcome, ok: true, revision: nextSnapshot.revision,
    changed: true, nextSnapshot
  };
}
