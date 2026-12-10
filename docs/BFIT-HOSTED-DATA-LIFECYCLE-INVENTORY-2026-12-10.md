# BFit hosted sandbox data lifecycle inventory — 2026-12-10
Read-only actual catalog/aggregate-count evidence. No payload, UUID, subject, email, credential or actual user record read. Counts are sandbox QA state only, not customer metrics.

| Table | Rows observed | Class | Required lifecycle action |
|---|---:|---|---|
| bfit_account.identity | 1 | account identity and lifecycle | preserve deletion fence until reviewed identity/auth removal |
| bfit_account.qa_native_probe | 0 | temporary raw native test payload | keep empty outside approved QA tests; prove cleanup |
| bfit_account.qa_native_subject | 1 | QA allowlist | remove on QA retirement; do not treat as production eligibility |
| bfit_account.qa_sync_probe | 0 | temporary sync test payload | keep empty outside approved QA tests |
| bfit_training_candidate.anchor | 1 | synchronized training history | owner export, scoped erasure and independent backup reconciliation |
| bfit_training_candidate.event | 1 | synchronized training delta | same; preserve immutable revision continuity until authorized erasure |
| bfit_training_candidate.head | 1 | current history pointer/digest | reconcile with immutable history and erase scope |
| bfit_training_candidate.initial_receipt | 1 | first-link idempotency evidence | include in scoped erasure inventory |
| bfit_training_candidate.consent | 1 | authorization state | retain disabled lifecycle fence as required; not workout history |
| bfit_training_candidate.restore_review | 1 | short-lived review metadata | verify logical expiry and separately define physical cleanup |
| bfit_training_candidate.erasure_receipt | 0 | deletion evidence | minimal receipt, independent ledger, approved retention |

All 11 tables RLS enabled and forced. No anon table/column privileges observed. Authenticated has no table/column privileges on ten tables; identity has SELECT on account_id,lifecycle,revision,created_at only, no auth_subject, write, schema CREATE. Prior "no direct grants" summary must be corrected to this precise statement. Legacy own_verified_identity_status policy scopes rows to auth.uid() and non-anonymous JWT, but does not independently check current session row. This is a least-privilege gap, not a proven external route or cross-account exposure. Original migration intended schema outside exposed PostgREST schemas; actual exposed-schema configuration not verified. Current hosted-account-client uses enrollment/control/session RPCs, not direct projection. Historical isolated schema tests intentionally exercise old projection and remain historical evidence, not current release requirements.

Rollback-only actual sandbox closeout rehearsal: revoke four column grants and drop ONLY own_verified_identity_status; verified direct SELECT columns=0, authenticated-only public BFit RPCs=11, remaining identity policies=8; intentional P0001 rollback; readback confirmed original grant and policy restored. Candidate identity_projection_closeout.sql staged, NOT applied. Before permanent change verify all consumers, actual exposed schema configuration, exact hosted QA browser and existing RPC paths; after authorized change requalify login, consent inspection, revocation and history read without touching QA history. No broader privilege, no replacement public RPC required by current client.

## Retention and scope
No blanket expiry of synchronized active workout history. Questionnaire/training service records and raw video follow separately approved retention targets and legal holds; verify applicability before scheduled deletion. No numeric new retention policy. Auth sessions/user lifecycle, provider logs/backups, commercial records, files, local device records, derived analytics and external ledger are distinct stores. No actual backup restore or full account deletion proven. Restore review logical lifetime is not physical removal; existing QA row preserved. No automatic deletion or new data transfer. Business analytics remains unqualified; inventory sources and propagate deletions before activating personal-data-derived feeds.

## Release gates
Secure credential delivery, actual restricted TLS handshake, live locked entry, actual all-family hosted synchronization/recovery, privacy/backup and actual device closed beta remain mandatory. Current QA history and consent untouched. No new expense.

## Actual API exposure qualification — December 10
Hosted QA session context run 48634589692/jobs 149467405630 and 149467618382 both passed. Actual authenticated zero-row queries against both private schema profiles returned the required 406/PGRST106 (not exposed), with no identity/training records returned. Two independent login sessions and revoked-session rejection passed. This establishes actual Data API schema exclusion at the observed configuration, not permanent protection if exposed schemas change. Legacy direct metadata ACL removal remains a staged defense-in-depth change, not necessary to address an observed public route. Retain until exact consumer review and coordinated sandbox-only change, then requalify. Security advisor warning leaked-password protection is Pro-only per https://supabase.com/docs/guides/auth/password-security; no upgrade approved. Existing forced RLS and grants unchanged.
