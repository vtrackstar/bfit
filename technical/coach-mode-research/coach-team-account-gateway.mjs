// Server-side composition seam for authenticated Coach/Team requests.
// This module creates no identity, membership store, journal, or writer.
// The host must supply its existing trusted account-session resolver and
// canonical membership/record transaction. Missing dependencies fail closed.
const ACTIONS = Object.freeze({
  "read-assignment": "view-assignment",
  "read-performance": "view-performance",
  "review-practice": "practice-review",
  "record-attendance": "attendance",
  "record-practice": "practice-record"
});
const WRITES = new Set(["record-attendance", "record-practice"]);
const exact = (value, keys) => value && typeof value === "object" &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const validId = value => typeof value === "string" &&
  value.length > 0 && value.length <= 128 && !/[\u0000-\u001f\u007f]/.test(value);
const json = (value, status) => new Response(JSON.stringify(value), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "private, no-store",
    "vary": "Authorization, Cookie",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff"
  }
});
const held = () => json({status:"review-required"}, 403);

export function createCoachTeamAccountGateway({
  origin,
  withTransaction,
  resolveTrustedSession,
  authorizeWorkspaceAction,
  readCanonicalProjection,
  writeCanonicalCommand,
  now = () => Math.floor(Date.now() / 1000),
  maxBodyBytes = 128 * 1024
} = {}) {
  let parsedOrigin;
  try { parsedOrigin = new URL(origin); } catch {}
  if (typeof origin !== "string" || !parsedOrigin || parsedOrigin.origin !== origin ||
      parsedOrigin.protocol !== "https:" || parsedOrigin.username || parsedOrigin.password ||
      typeof withTransaction !== "function" ||
      typeof resolveTrustedSession !== "function" ||
      typeof authorizeWorkspaceAction !== "function" ||
      typeof readCanonicalProjection !== "function" ||
      typeof writeCanonicalCommand !== "function" ||
      !Number.isSafeInteger(maxBodyBytes) || maxBodyBytes < 1024 ||
      maxBodyBytes > 1024 * 1024) {
    throw Error("Coach/Team gateway requires existing trusted host dependencies");
  }

  return async function handleCoachTeamRequest(request) {
    try {
      const url = new URL(request.url);
      if (request.method !== "POST" || url.origin !== origin ||
          url.pathname !== "/bfit/api/coach-team" || url.search || url.hash ||
          request.headers.get("origin") !== origin ||
          request.headers.get("sec-fetch-site") !== "same-origin" ||
          request.headers.get("content-type") !== "application/json" ||
          request.body === null) return held();

      const declared = Number(request.headers.get("content-length"));
      if (Number.isFinite(declared) && declared > maxBodyBytes) return held();
      const reader = request.body.getReader();
      const chunks = [];
      let byteCount = 0;
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          byteCount += part.value.byteLength;
          if (byteCount > maxBodyBytes) { await reader.cancel(); return held(); }
          chunks.push(part.value);
        }
      } finally {
        try { reader.releaseLock(); } catch {}
      }
      const bytes = new Uint8Array(byteCount);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      const raw = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
      const body = JSON.parse(raw);
      if (!body || typeof body !== "object" || Array.isArray(body)) return held();
      const operation = body.operation;
      const action = ACTIONS[operation];
      const isWrite = WRITES.has(operation);
      const keys = isWrite
        ? ["operation","workspace","occurrence","subject","command"]
        : ["operation","workspace","occurrence","subject"];
      if (!action || !exact(body, keys) ||
          !validId(body.workspace) || !validId(body.occurrence) ||
          !(body.subject === null || validId(body.subject)) ||
          isWrite && (!body.command || typeof body.command !== "object" ||
            Array.isArray(body.command))) return held();

      const timestamp = now();
      if (!Number.isSafeInteger(timestamp) || timestamp < 0) return held();

      return await withTransaction(async tx => {
        // Identity comes only from the existing server-side session/JWT
        // verifier. No actor, role, tenant, or permission is accepted from JSON.
        const session = await resolveTrustedSession(request, tx, timestamp);
        if (!exact(session, ["accountSubject","accountId","sessionId","active","expiresAt"]) ||
            ![session.accountSubject,session.accountId,session.sessionId].every(validId) ||
            session.active !== true || !Number.isSafeInteger(session.expiresAt) ||
            session.expiresAt <= timestamp) return held();

        // Membership, service lifecycle, occurrence and action grant must be
        // read fresh inside this same transaction for every request/retry.
        const authority = await authorizeWorkspaceAction(tx, {
          accountSubject: session.accountSubject,
          accountId: session.accountId,
          workspace: body.workspace,
          occurrence: body.occurrence,
          subject: body.subject,
          action,
          now: timestamp
        });
        if (!authority || authority.allowed !== true ||
            authority.actor !== session.accountSubject ||
            authority.accountId !== session.accountId ||
            authority.workspace !== body.workspace ||
            authority.occurrence !== body.occurrence ||
            authority.subject !== body.subject ||
            authority.action !== action ||
            !validId(authority.tenant) ||
            !["client","athlete","coach","team"].includes(authority.mode) ||
            authority.serviceActive !== true ||
            !Number.isSafeInteger(authority.membershipEpoch) ||
            authority.membershipEpoch < 1 ||
            (body.subject !== null &&
              (!Number.isSafeInteger(authority.subjectEpoch) || authority.subjectEpoch < 1)) ||
            (body.subject === null && authority.subjectEpoch != null)) {
          return held();
        }

        const scope = Object.freeze({
          tenant: authority.tenant,
          actor: authority.actor,
          workspace: authority.workspace,
          occurrence: authority.occurrence,
          subject: authority.subject,
          action: authority.action,
          mode: authority.mode,
          membershipEpoch: authority.membershipEpoch,
          subjectEpoch: authority.subjectEpoch ?? null,
          // The authorization adapter may attach an opaque, server-derived
          // roster/group scope for the canonical reader. It is never returned.
          serverScope: authority.serverScope ?? null
        });

        const result = isWrite
          ? await writeCanonicalCommand(tx, {scope, command: body.command})
          : await readCanonicalProjection(tx, {scope});
        if (!result || result.status === "held" || result.status === "review-required") {
          return held();
        }
        // Only the canonical projection/receipt crosses the boundary; never
        // return raw authority, session claims, tenant internals or grant rows.
        return json({status:"ok", result}, 200);
      });
    } catch {
      return json({status:"review-required"}, 503);
    }
  };
}
