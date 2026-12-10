# Hosted all-scope transport and recovery — staging
December 10, 2026. Separate candidate branch; no migration, deployed endpoint, secrets or live permissions. Active regression 79bae534 must pass before adoption.

## Blocking dependency
The deployed QA append and recover functions in bfit_admitted_qa_history_increment-applied-20261210071819.sql accept only Weekend Warrior. Generalizing append alone would invalidate subsequent read, export and restore. Preserve the retained revision-2 QA chain and its existing qualified endpoints until a replacement is independently qualified. Do not reseed or erase it.

## Staged codec
all-scope-raw-delta-candidate.mjs mirrors the existing raw-string delta shape, codepoint offsets and canonical row digest, restricts to nine exact keys and one changed family, 16 revisions and 262144 bytes per snapshot. Recover only a contiguous immutable chain with matching fingerprint and digest. Transport integrity is not native semantics, signature verification, authorization or an authenticated receipt. Synthetic checks cover nine scopes, each older revision, Unicode, corruption and bounds; execution and cross-runtime parity with exact deployed PostgreSQL canonicalization are pending. Keep read/export/restore compatibility in one gate.

## Candidate trusted service boundary
Prefer a dedicated narrowly scoped database identity with private invocation and TLS, transaction-pooler compatibility, explicit short transactions and pinned driver. Verify custom role support in the existing sandbox first. Avoid default elevated DB URL, service-role API client or broad permissions; a normal browser token must never invoke an expanded writer. Supabase's current docs recommend transaction pooling for short-lived serverless/Edge connections; prepared statements and pipelining have limits. Its Dec 9 database-token-access feature is invite-only private alpha, not a dependency. References:
- https://supabase.com/changelog.md
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/functions/connect-to-postgres
- https://supabase.com/docs/guides/functions/secrets
- https://supabase.com/docs/guides/functions/auth

Proposed distinct trusted roles: reviewer (read exact owner-scoped history, independent portable native replay), writer (private narrowly scoped append only, independently reconstructed context and signed receipt, same transaction and account lock), operator (separate explicit control/deletion authority). Recheck actual provider session, identity, lifecycle, consent revision, epoch, generation, exact base bytes, signature validity/expiry before commit. Keep secrets server-side, no raw records or tokens in logs, no client review claims. Existing role ownership, grants, forced RLS, search paths and direct API denial require catalog verification and rollback tests. No provider credential is created by this branch.

## Admission order
1. Current 79bae534 regression: ten native transitions, signed fixture writer and rollback.
2. Portable independent increment replay in deployment-owned runtime, not Node-only harness or client-provided derived record; separate exact running observation.
3. Cross-runtime transport parity using exact native source and retained legacy event, all nine read/export/restore paths; build SQL candidate in rollback-only local PostgreSQL 17.
4. Verify least-privilege hosted connector/role feasibility with read-only catalog inspection and local negative tests, no new spend. Decide private signing and rotation boundary before provisioning.
5. Separate disposable QA identity/history, never reuse retained revision-2 chain; verify fresh login, consent, initial anchor, nine scoped appends, lost ack, stale intent, logout, revoked consent, older revisions and export/recovery. Check readback and controls after every mutation. If a distinct safe test identity cannot be supported, halt rather than broaden the existing pin.
6. Qualify privacy/retention/operator/backup, final hosted integration and beta release separately. No customer authorization until release gates.

## Stop/rollback
Reject scope mismatch, unknown record, stale or foreign state, expired ticket, unverifiable recovery or quota breach. Preserve all existing data; isolate new candidate, disable new writer, retain read/export path. Never truncate history or delete QA evidence to make a test pass. Do not use the local synthetic identity mapping in hosted implementation.

## Cross-runtime SQL parity candidate (staged)
Added pure SECURITY INVOKER transport functions in a non-migration candidate file, with public execution revoked, no tables or write privileges. The local rollback-only test extracts the exact existing deployed canonicalizer, fingerprint and Weekend Warrior delta function definitions from source (not the migrations), compares all nine JS/SQL deltas, Python fingerprints, Unicode codepoint offsets, exact reconstruction, tampering and revision limits. Weekend Warrior legacy compatibility uses a synthetic blank-visit-to-done example, not the retained hosted account. Actual native-origin parity and read/export/restore service wiring remain separate gates. New code unexecuted; no live database change.

## Independent execution evidence — December 10
Local Node 22.16.0 execution of exact GitHub blob c4da180d24b793bc8ec30ad3311d20e3b86ca28a and test blob 53e5015f871944bcf8e497888a144f883fe6dc07 passed all nine scopes, ten recovered revisions and 51 denials. Exact parity CLI blob 387e413ea398564766dfc50d26973aca76ade034 matched an independently constructed Python reference for nine events and fingerprints, including Unicode and escaped text. Synthetic transport only. PostgreSQL executable unavailable locally; attempt to create candidate-only CI workflow was rejected and candidate ref did not change. SQL parity not run; adopt it in existing PostgreSQL qualification after the active regression gate. No hosted or production changes.

## Recovery chain SQL extension and preceding gate evidence
The exact active integration run 48598474601, final job 149343617723, emitted native-admission-bridge-all-nine (9 scopes, 10 transitions, 7+8 denials each) and actual-native-cross-family-increment (revision 11, original preserved). All substantive steps and cleanup completed successfully; workflow final reporting was still in progress at observation. Attempted integration into the existing PostgreSQL17 workflow was rejected by GitHub; active ref remains 79bae534. On the isolated branch, add pure SECURITY INVOKER chain recovery (bounded anchor, contiguous event inventory, receipt fingerprints, exact event application), plus historical readback and corruption/order/boundary negatives. No table access, grants, migration, hosted changes, or authority expansion. SQL execution remains outstanding; integrate in existing CI when access and final gate permit.

## Portable milestone replay extraction — staged separately
Active combined run 48598474601 is now completed/success; all five workflows passed. Isolated PG17 run 48601289780 remains queued at last observation. On separate portable candidate branch, add build-portable-increment-replay-candidate.mjs: verify all 95 pinned guest inventory entries, extract the exact qualified strength/pistol/5K blocks from the existing Node reviewer, substitute dependency injection for Node filesystem and engine globals, remove audit logging from generated blocks, use explicit America/New_York day calculation, inventory implicit clock references. No mutation of Date, TZ, location or native global engines by the generated adapter. Generated files are fixture-only and never deployed. Must execute builder, syntax-check output, compare actual sealed native-origin replays and negative cases against current Node reviewer, qualify any remaining implicit time/engine dependencies in a concurrent runtime, and add exact routine continuity and authenticated identity/digest boundary before any live use. No broadening of permitted training flows or hosted permissions. Current source fixture supports only qualified narrow transitions; not all possible user activity.
