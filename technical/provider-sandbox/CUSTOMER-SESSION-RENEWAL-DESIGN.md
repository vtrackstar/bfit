# Customer session renewal — launch-critical boundary, December 11, 2026

Status: reviewed design, not a deployed refresh endpoint. Reuse the existing
opaque HttpOnly-cookie account session, server-side credential vault, and
provider-verified identity architecture. Do not expand the retired QA account
or add a paid service.

## Contract

- Supabase refresh exchanges rotate the access/refresh pair. Keep the refresh
  token exclusively in an encrypted server-side vault. The browser receives
  only the opaque session handle. Do not persist provider tokens in guest
  workout storage or browser JavaScript. Current QA vault/exchange intentionally
  discards refresh tokens; it is not a customer renewal implementation.
- Current customer SQL session fence accepts a token issued within 300 seconds
  and independently verifies live provider session, confirmed non-QA subject,
  non-anonymous account and release gate. Renew on an authenticated foreground
  request before that age limit, not on a background timer. Use server time.
  No provider traffic while training offline. Preserve local workouts when
  authentication or cloud synchronization is unavailable.
- For a single opaque session, reserve the exact stored token generation with
  an atomic durable compare-and-set before one provider exchange. Competing
  workers must not send the same refresh token. Wait-free competing request
  returns review-required or re-reads only a subsequently committed generation;
  it never renews the reserved generation.
- Use only the fixed project Auth refresh endpoint, bounded request/response,
  verified TLS, no redirects, no credential logging, no retry after ambiguous
  provider response. Review provider contract against current Auth API.
- Verify the new bearer through the provider, check same subject and
  session_id, fresh issued/expiry times, then recheck live customer SQL session
  eligibility and local binding generation. Reject changed account/subject,
  changed session ID, stale token, missing/unchanged refresh token, foreign
  issuer, anonymous or QA identity, revoked session or release-gate closure.
- Atomically publish only the newly verified credential pair into the exact
  reserved generation if local session remains active. Logout, account switch,
  deletion request and local expiry win against in-flight completion. Failed
  or ambiguous rotation retires local credential authority; require explicit
  sign-in rather than automatically reusing an old refresh token. Retain only
  nonsecret outcome metadata for review; no blind remote logout of an
  unidentified session. No old token resurrection after restoration.
- Keep account consent and workout authorization independent: renewal only
  reestablishes authentication. No enrollment, consent enable, upload, restore
  or merge as a side effect. An unresolved workout-save receipt remains unknown
  across session renewal and must use its own owner-scoped reconciliation path.

## Qualification

Test two simultaneous renewals, different users, refresh response lost after
rotation, malformed/oversized response, foreign session and subject, expired
local binding, logout racing rotation, storage write failure, worker restart
with pending reservation, account-switch, stale clock, no provider call while
offline, and successful owner-scoped receipt lookup after renewal. Verify
actual durable reservation and encryption/key custody separately from the
mock transport. Do not activate real customer accounts until deployed origin,
provider session fence, private connection and release evidence are qualified.
Measure refresh rate and quota before enabling foreground renewal; no paid
upgrade or default recurring network polling.

References reviewed: https://supabase.com/docs/guides/auth/sessions and
https://supabase.com/changelog.md (2026-12-11). Supabase documents refresh
rotation and limited reuse exceptions; BFit deliberately does not rely on
those exceptions for automatic retries. Actual refresh exchange and vault
rotation have not been implemented or hosted-tested in this checkpoint.
