# BFit account + Client/Athlete/Coach/Team integration — canonical handoff

**Review vehicle:** [PR #154](https://github.com/vtrackstar/bfit/pull/154)  
**Status:** Draft / integration-only / not launch-approved  
**Updated:** 2026-12-14

## What is in this branch

- Supabase email OTP/PKCE account-sync transport candidate with explicit-consent snapshot GET/PUT, bounded payload validation and revision-conflict handling.
- Mocked account transport qualification (28 assertions).
- Coach/Team trusted-session and membership gateway contract with injected host dependencies (26 assertions).
- Client/Athlete outbox, connected-authority fixture, Coach/Team practice/store research surfaces and the complete source-branch visual handoff selectively ported from PR #151.
- This is a selective source port, not a merge of either experimental branch history.

## Canonical architecture decision

[Account Session Boundary Decision](ACCOUNT-SESSION-BOUNDARY-DECISION-2026-12-14.md) selects **Path B: server-owned cookie/session** as the one canonical customer identity boundary. The bearer/PKCE snapshot client remains an isolated migration candidate and must not be mounted as a second identity path. The cookie runtime rejects bearer authorization; no hybrid fallback is allowed. Account sync and Coach/Team must consume the same verified server session. Sync records, email, purchase tier, UI state or local role selection never establish Coach/Team authority.

## Current qualification and limits

- Mocked gateway and account transport contracts passed (24 + 28 assertions). The local capture and server mixed-link review candidates passed 43 + 31 assertions. These do not use live credentials or customer data.
- Added `local-authority-account-bridge.mjs`: a read-only local capture adapter that calls the app authority's inspect/export/inspect sequence, requires byte-identical stable snapshots across the sequence, hashes the complete bounded snapshot, and builds a `review-mixed-initial` request without uploading, restoring, or mutating anything. Its qualification passed 43 assertions on the current PR head. It deliberately preserves every source row for server review; unsupported safety/legacy/unknown rows are not silently filtered. This is a local source adapter only, not an account session or upload path.
- All nine current-head checks passed on `1010c5a23e42712930388f3e17a1f9c218aa76e8`: both Cloudflare Worker build checks, gateway contract, purpose journeys, audit, coaching, synthetic backend, First 5K browser, and Python/SQL. These qualify candidate contracts and smoke tests only, not a live customer runtime.
- PR #151 contains its own full research-parent visual environment and source-branch evidence. Its visual workflows are intentionally retained there; they are not copied into this clean main-based PR because their transitive fixture dependencies are not present here.
- The generic repository audit has previously stopped at the app-guide source fingerprint guard. Do not refresh or bypass that seal without reviewing the actual app-source diff and guide evidence.
- Cloudflare preview/rehearsal checks have documented configuration blockers. The production Worker deployment remains deliberately blocked. No production deployment was performed by this integration work.

## Production app-source finding

The live Cloudflare-hosted app shell imports `/bfit/app/runtime/common-transaction.fixture.mjs`. Direct source inspection confirms the local IndexedDB authority is `bfit-local-public-authority-v1` / object store `authority` / key `snapshot`; the module calls itself a diagnostic/fictional authority, sets `REHEARSAL=true` and `PUBLIC_WRITE_ADMITTED=false`, and exposes `inspectFixture` plus `exportFixture`. The deployed shell uses those methods for local records, including nine native guide families, nutrition rows and safety-prefixed records. This is the app's observed local record surface, but its implementation is explicitly still a diagnostic fixture, not an approved production writer or restore interface. The nutrition validator is not the storage authority.

The new local bridge only reads this exact interface and refuses if the authority is missing, quarantined, invalid, changing during capture, oversized, or inconsistent. It does not write to IndexedDB or send the snapshot anywhere. It prepares bytes for a separate trusted server review. The existing source reviewer intentionally holds unsupported safety, active-attempt, legacy and unknown rows; no rows are dropped to force a successful link. Do not turn this capture helper into an upload/restore path until the production authority and the full record-family review are admitted.

Added `mixed-initial-link-server-review.mjs`, a server-side semantic review candidate. It binds the verified subject/session/account and current consent epochs, checks the destination is still empty, validates the complete source digest, requires the native reviewer to return the exact native source rows without omissions, rekeys the nutrition owner to the authenticated account, verifies a lossless reverse mapping, and hashes the exact reviewed destination rows. Unsupported safety/unknown/legacy rows, stale or nonempty destinations, invalid nutrition, and changed source bytes all hold. Its 31-check qualification passed. This is review only: it does not call the database writer or authorize upload, restore, or release admission.

A server-side `customer-runtime-composition.mjs` candidate already composes provider sign-in, server-owned cookie sessions, renewal, account status/control confirmations, and the mixed-history service. However, the only hosted entry (`customer-hosted-runtime-entry.ts`) is a five-lane read-only connection probe. It deliberately returns `releaseAdmission:false` and `trainingWrites:false`; it does not mount the customer routes. The deployed `bfit-app` Worker currently exposes only the account-sync proxy; its other customer-auth/customer-service routes are not mounted. Its current secret bindings are only the publishable key and proxy secret; the cookie runtime's DB lane credentials, vault/flow keys and CA binding are absent. Therefore the existing composition is a reusable candidate, not a live sign-in/sync service.


## Coach/Team persistence audit — December 15, 2026

A read-only inspection of all non-system database schemas confirms that the current Supabase project contains customer identity, customer runtime state, account-sync snapshots, and dormant training-candidate/review tables, but no Coach/Team workspace, membership, role-epoch, practice-occurrence, roster, attendance, or canonical workout-operation tables. The live project therefore cannot yet back the injected `authorizeWorkspaceAction` / `readCanonicalProjection` / `writeCanonicalCommand` dependencies. The local Coach/Team SQLite stores and browser demos remain research/qualification fixtures; they are not a hosted multi-tenant persistence layer.

The gateway qualification now runs 26 injected-host assertions. It separately denies expired sessions and mismatches for actor, workspace, occurrence, subject, action, and subject epoch; it also checks service/membership revocation, caller-supplied role/grant rejection, write isolation, request-origin/body guards, and private no-store responses. The test's own output explicitly identifies the host dependencies as injected and the release admission as false. No Coach/Team schema migration was applied, and no customer data was written.

## Remaining launch gates — in order

1. **Implement the selected identity boundary.** Path B (server-owned cookie/session) is selected. Mount and qualify that single boundary behind closed gates; keep the competing bearer/PKCE snapshot transport dormant and retire it only after migration evidence is accepted.
2. **Production app storage admission.** Replace the diagnostic fixture with an approved production authority through a reviewed migration that preserves all existing records, guest mode, safety holds and offline operation. The current local bridge is read-only and is not that migration.
3. **Cookie runtime and safe account transfer.** Provision the private runtime's dedicated DB lane credentials and vault/flow keys, then mount the existing server-owned cookie/session composition behind closed release gates. Verify sign-in/callback/renewal/logout/status and control confirmations before enabling any data writes. Then complete the reviewed native+nutrition initial-link path, bounded incremental upload, revision conflicts, empty-device restore, deletion/export and revocation.
4. **Coach/Team host adapters.** Connect the gateway to the same trusted session, server-owned membership/roster and canonical workout ledger. Enforce tenant, role, lifecycle and action checks in the write transaction.
5. **End-to-end qualification.** Verify sign-in/callback/refresh/logout/revocation; authenticated read-write-readback; two-device conflict handling; role separation; local/offline regression; and restore without overwriting newer local records.
6. **Release rehearsal.** Fix the source-guide fingerprint only after evidence review; repair Cloudflare preview build configuration; verify the production artifact and rollback path; then obtain explicit release approval.

## PR map

- **#154:** single combined review point for current account + Client/Athlete/Coach/Team integration.
- **#152:** account transport source/provenance; do not merge separately.
- **#151:** full Coach/Team and Client/Athlete research parent, visual workflows and source-branch evidence; do not merge wholesale.
- **#150:** sealed athlete-first private app-shell package; remains separate until exact package parity and source seals can be requalified.

## Safety / release boundary

No live authenticated account roundtrip, two-device sync, production role switch, approved production writer, or safe restore is currently claimed. No customer records were uploaded or modified. Guest/local records and deployed assets remain unchanged. Keep all related PRs draft; do not merge or deploy this branch as a completed account feature.

## Preview build guard correction — December 14, 2026

Cloudflare build-log inspection found the PR checks were invoking `technical/native-reliability/prepare-cloudflare-final-version.mjs`, which is not present in this clean integration branch, followed by an intentional `exit 1` preview deploy command. This was a preview-check configuration mismatch, not an app runtime failure.

Updated only the `previews_base_config` for `bfit-app` and `bfit-host-rehearsal`: blank build command and a successful echo-only deploy command stating that PR preview deployment is disabled. Both Workers still have `previews_enabled=false`. Production settings, production branches, build tokens, deployed Worker code, routes and secrets were not changed. No preview or production deployment was performed. New PR checks must confirm the updated preview configuration before treating this as resolved.
