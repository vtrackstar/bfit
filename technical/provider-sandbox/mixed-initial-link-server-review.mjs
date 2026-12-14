// Trusted server-side review for an initial mixed workout + nutrition link.
// It validates a client-captured source but never trusts client-supplied reviewed
// rows, never writes, and never authorizes restore or production admission.
const enc = new TextEncoder();
const exact = (value, keys) => value !== null && typeof value === "object" &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const uuid = value => typeof value === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const uint = value => Number.isSafeInteger(value) && value >= 0;
const digestShape = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const order = ([left], [right]) => left < right ? -1 : left > right ? 1 : 0;
const hash = async value => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(value))),
  byte => byte.toString(16).padStart(2, "0")
).join("");
const hold = () => ({
  status: "review-required", uploadAuthorized: false,
  restoreAuthorized: false, applyAuthorized: false, releaseAdmission: false
});
const nutritionPrefix = "bfit-nutrition-v1:";
const deviceOwner = value => typeof value === "string" &&
  /^device-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);

function sourceSnapshot(sourceJson) {
  if (typeof sourceJson !== "string" || enc.encode(sourceJson).byteLength > 8_000_000) {
    throw Error("source bound");
  }
  const source = JSON.parse(sourceJson);
  if (!exact(source, ["schema", "revision", "quarantined", "rows"]) ||
      source.schema !== 1 || !uint(source.revision) || source.revision < 1 ||
      source.quarantined !== false || !Array.isArray(source.rows) ||
      source.rows.length > 10_000 || JSON.stringify(source) !== sourceJson) {
    throw Error("source shape");
  }
  const seen = new Set();
  const rows = source.rows.map(row => {
    if (!Array.isArray(row) || row.length !== 2 ||
        typeof row[0] !== "string" || typeof row[1] !== "string" ||
        seen.has(row[0])) throw Error("source row");
    seen.add(row[0]);
    return [row[0], row[1]];
  });
  if (JSON.stringify({...source, rows:[...rows].sort(order)}) !== sourceJson) {
    throw Error("source order");
  }
  return source;
}

export function createMixedInitialLinkServerReviewer({
  nativeKeys, reviewNativeSource, validateNutrition, readDestination
} = {}) {
  if (!Array.isArray(nativeKeys) || nativeKeys.length !== 9 ||
      new Set(nativeKeys).size !== 9 || nativeKeys.some(k => typeof k !== "string") ||
      typeof reviewNativeSource !== "function" ||
      typeof validateNutrition !== "function" ||
      typeof readDestination !== "function") {
    throw Error("trusted mixed-link reviewers required");
  }
  const allowedNative = new Set(nativeKeys);

  return async function reviewMixedInitialLink({subject, session, claims, control, request} = {}) {
    try {
      if (!uuid(subject) || !uuid(session) || claims?.sub !== subject ||
          claims?.session_id !== session || claims?.is_anonymous !== false ||
          !uuid(request?.account) || request.account === subject ||
          !uuid(request?.request) || !uint(request?.sourceRevision) ||
          request.sourceRevision < 1 || !digestShape(request.sourceDigest) ||
          request.explicitTraining !== true || request.explicitNutrition !== true ||
          typeof request.source !== "string") return hold();

      if (!control || control.lifecycle !== "active" || control.enabled !== true ||
          !uint(control.identityRevision) || control.identityRevision < 1 ||
          !uint(control.consentRevision) || !uint(control.epoch) || control.epoch < 1) return hold();

      const source = sourceSnapshot(request.source);
      if (source.revision !== request.sourceRevision) return hold();
      const sourceDigest = await hash(request.source);
      if (sourceDigest !== request.sourceDigest) return hold();

      const destination = await readDestination({
        subject, account:request.account, session,
        identityRevision:control.identityRevision,
        consentRevision:control.consentRevision, epoch:control.epoch
      });
      if (!exact(destination, ["subject","account","verified","fresh","history","revision","rows"]) ||
          destination.subject !== subject || destination.account !== request.account ||
          destination.verified !== true || destination.fresh !== true ||
          destination.history !== "verified-empty" || destination.revision !== 0 ||
          !Array.isArray(destination.rows) || destination.rows.length !== 0) return hold();

      const foods = source.rows.filter(([key]) => key.startsWith(nutritionPrefix));
      if (foods.length !== 1) return hold();
      const [sourceFoodKey, sourceFoodRaw] = foods[0];
      const owner = sourceFoodKey.slice(nutritionPrefix.length);
      if (!deviceOwner(owner)) return hold();

      const nativeSnapshot = {
        schema: source.schema, revision: source.revision, quarantined: false,
        rows: source.rows.filter(([key]) => key !== sourceFoodKey)
      };
      const nativeReview = await reviewNativeSource({subject, snapshot:nativeSnapshot});
      const nativeSourceDigest = await hash(JSON.stringify(nativeSnapshot));
      if (!exact(nativeReview, ["status","subject","sourceRevision","sourceDigest","nextRaw","nextDigest","recordCount","retainedLocal",
          "uploadAuthorized","restoreAuthorized","releaseAdmission"]) ||
          nativeReview.status !== "source-subset-reviewed" || nativeReview.subject !== subject ||
          nativeReview.sourceRevision !== source.revision || nativeReview.sourceDigest !== nativeSourceDigest ||
          nativeReview.uploadAuthorized !== false || nativeReview.restoreAuthorized !== false ||
          nativeReview.releaseAdmission !== false || !digestShape(nativeReview.nextDigest) ||
          typeof nativeReview.nextRaw !== "string" ||
          enc.encode(nativeReview.nextRaw).byteLength > 262_144 ||
          await hash(nativeReview.nextRaw) !== nativeReview.nextDigest ||
          !Number.isSafeInteger(nativeReview.recordCount) ||
          nativeReview.recordCount < 1 || nativeReview.recordCount > 9 ||
          !exact(nativeReview.retainedLocal, ["baseline","receipts"]) ||
          nativeReview.retainedLocal.baseline !== 1 ||
          !uint(nativeReview.retainedLocal.receipts)) return hold();

      const nativeRows = JSON.parse(nativeReview.nextRaw);
      const sourceNativeRows = source.rows.filter(([key]) => allowedNative.has(key)).sort(order);
      const baselineCount = source.rows.filter(([key]) => key === "bfit-fixture-cutover-baseline-v1").length;
      const receiptCount = source.rows.filter(([key]) => key.startsWith("bfit-fixture-receipt:")).length;
      if (!Array.isArray(nativeRows) || nativeRows.length !== nativeReview.recordCount ||
          nativeRows.some(row => !Array.isArray(row) || row.length !== 2 ||
            !allowedNative.has(row[0]) || typeof row[1] !== "string") ||
          new Set(nativeRows.map(row => row[0])).size !== nativeRows.length ||
          JSON.stringify([...nativeRows].sort(order)) !== nativeReview.nextRaw ||
          JSON.stringify(nativeRows) !== JSON.stringify(sourceNativeRows) ||
          baselineCount !== 1 || nativeReview.retainedLocal.baseline !== baselineCount ||
          nativeReview.retainedLocal.receipts !== receiptCount ||
          nativeRows.length + baselineCount + receiptCount + 1 !== source.rows.length) return hold();

      const original = await validateNutrition(sourceFoodKey, sourceFoodRaw);
      if (!original || original.owner !== owner ||
          JSON.stringify(original) !== sourceFoodRaw) return hold();
      const targetKey = nutritionPrefix + subject;
      const mapped = structuredClone(original);
      mapped.owner = subject;
      mapped.nutrition.owner = subject;
      const targetRaw = JSON.stringify(mapped);
      const target = await validateNutrition(targetKey, targetRaw);
      if (!target || JSON.stringify(target) !== targetRaw) return hold();
      const roundTrip = structuredClone(target);
      roundTrip.owner = owner;
      roundTrip.nutrition.owner = owner;
      if (JSON.stringify(roundTrip) !== sourceFoodRaw) return hold();

      const reviewedRows = JSON.stringify([...nativeRows, [targetKey,targetRaw]].sort(order));
      if (enc.encode(reviewedRows).byteLength > 2_400_000) return hold();
      const nextDigest = await hash(reviewedRows);
      const fresh = await readDestination({
        subject, account:request.account, session,
        identityRevision:control.identityRevision,
        consentRevision:control.consentRevision, epoch:control.epoch
      });
      if (JSON.stringify(fresh) !== JSON.stringify(destination)) return hold();

      const binding = {
        subject, account:request.account,
        controlRevision:control.identityRevision,
        consentGeneration:control.consentRevision,
        sessionEpoch:control.epoch,
        sourceRevision:source.revision,
        sourceDigest
      };
      return {
        status:"mixed-link-evidence-reviewed",
        request:request.request,
        binding,
        reviewedRows,
        nextDigest,
        workoutRecords:nativeRows.length,
        nutritionRecords:1,
        retainedLocal:nativeReview.retainedLocal,
        uploadAuthorized:false,
        restoreAuthorized:false,
        applyAuthorized:false,
        releaseAdmission:false
      };
    } catch {
      return hold();
    }
  };
}
