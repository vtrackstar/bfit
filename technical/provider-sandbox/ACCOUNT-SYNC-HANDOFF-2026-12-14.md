# BFit account-sync handoff — 2026-12-14 (updated after hosted staging)

## Owner-facing summary

No local Windows PostgreSQL, hidden-folder recovery, password-manager work, or database password is required for normal BFit account synchronization. The account-sync path uses the existing hosted Supabase project. The local recovery cluster and deletion-ledger capture are separate safeguards and are not prerequisites.

The hosted schema foundation is now installed in the existing sandbox. The sync service is still not live for customers: the separate restricted Edge Function and QA host have not been deployed or activated, and the public, owner-pilot, and restricted-trial gates remain off.

## Hosted Supabase staging — applied and verified

Project: `bfit-account-sandbox` (`plymigufepnnlzgybpuh`), region `us-east-1`, PostgreSQL 17.

Applied migrations:

- `20261214213628 bfit_customer_restricted_sync_core_20261214`
  - Adds the mixed workout/diary/family history functions and the customer journal table.
  - Adds the restricted-trial scope columns and helper.
  - Extends the existing session, enrollment, and consent checks for a narrowly scoped future trial.
  - Temporarily grants the existing restricted owner roles the exact DDL rights needed, then restores their prior memberships and schema privileges.
  - Does not enable any admission gate or create a trial identity.
- `20261214213744 bfit_customer_rls_initplan_optimize_20261214`
  - Wraps the new RLS policy context lookups in scalar subqueries to avoid per-row re-evaluation.

Post-apply readback:

- 19/19 tables across the BFit schemas have RLS enabled and forced.
- `bfit_training_candidate.customer_journal` exists, is empty, and has two scoped RLS policies.
- New journal/mixed functions have no execute privilege for `anon`, `authenticated`, `service_role`, or `authenticator`.
- The restricted trial helper is owned by `postgres` and has no API-role execute grants.
- Existing role memberships match the pre-migration baseline.
- All three admission switches remain false: public `enabled`, `owner_pilot_enabled`, and `restricted_trial_enabled`. Trial subject, account, expiry, and approval digest remain null.
- Existing identity/head/event records remain present; the migration did not seed training records. The new journal row count is zero.
- The migration is tracked in Supabase migration history. No rollback was required.

Security/performance advisor readback after staging reported:
- One existing Auth warning: leaked-password protection is disabled. This project-wide Auth setting was not changed.
- 58 RLS initplan performance warnings remain across the broader existing policy set. The newly added journal/export policies were updated to use scalar subqueries; the project is not represented as warning-free.

Exact SQL is retained in this branch:
- `technical/provider-sandbox/bfit_customer_restricted_sync_core-forward-20261214.sql`
- `technical/provider-sandbox/bfit_customer_rls_initplan_optimize-20261214.sql`

## Verified code and CI

Working branch: `prep/disposable-trial-initialization-2026-12-13`.

Successful prior checks:

- GitHub Actions run **49169485281**, job **151256720532**, `BFIT_CONNECTED_OFFLINE_HOST_BROWSER_PASS`: synthetic authenticated proxy/receiver; guest and nested shell coexist; offline three-session original disk; changed consent held; lost-response receipt recovery; eleven unique writes; verified local clear. The test downloads a workout day, opens it offline, then synchronizes it after reconnect.
- GitHub Actions run **49169485272**, job **151256720633**, `BFIT_EXACT_RESTRICTED_RUNTIME_SQL_CONTROL_PASS`: exact sealed host/runtime/client against disposable PostgreSQL 17; encrypted session state; consent/control revisions; journal append/replay; offline restart and interrupted-update recovery; admission holds; restricted trial gate and expiry/revocation checks; nonpartitioned deletion rollback; core extension rollback. All fixture changes were rolled back.
- Earlier hosted-auth qualification runs **48498646266**, **48485036051**, and **48502287584** used the prior disposable email/password QA account and prior auth validator. They do not prove the newer email-OTP/PKCE runtime or hosted workout journal is live.
- Latest source qualification:
- GitHub Actions run **49399925346** succeeded: [exact sealed restricted runtime PostgreSQL control](https://github.com/vtrackstar/bfit/actions/runs/49399925346). It assembled the current-revision restricted Edge Function package, installed the locked Chromium dependencies, ran the PostgreSQL 17 rollback rehearsal, and uploaded the source artifact.
- Artifact **16810999234**, `bfit-private-restricted-runtime-source`, contains the 77-file Deno bundle and manifest for commit `2d46801708713427bd1478459652068335ce1a04`. Its manifest hash checks passed. It explicitly records `defaultOff=true`, `hostConfigurationQualified=false`, `deploy=false`, and `releaseAdmission=false`.
- The five runtime origin bindings now consistently use `https://bfit-connected-qa.trainwithbfit.workers.dev`; the package builder rejects the public-app origin. The exact runtime/SQL test also passed in run **49399645365**.
- A separate `BFit isolated origin package review` run **49399925434** stopped at the pre-existing public guest package fingerprint guard (`Public guest package changed; review new source before proceeding`). It was not bypassed and did not deploy anything. It is distinct from the successful restricted runtime package and PostgreSQL qualification.

These are CI/rehearsal results, not proof of public or live customer sync.

## Restricted test service — prepared, not deployed

The separate candidate service is `bfit-connected-restricted-qa`, sourced from `technical/provider-sandbox/customer-restricted-connected-entry.ts` and its pinned private dependencies.

It is intentionally not deployed yet:

- The package builder `package-restricted-connected-runtime.py` marks `deploy=false`, `hostConfigurationQualified=false`, and `releaseAdmission=false`.
- The existing private package review records `hostAccessPolicyVerified=false`, `hostExistsVerified=false`, `actualRestrictedRuntimeBrowserQualified=false`, `providerWritesAuthorized=false`, and no deployment approval.
- The candidate requires dedicated database-lane credentials, the database CA, separate AES/HMAC keys, a private proxy secret, a publishable key, and a time-limited approval bound to one explicitly disposable Auth subject/account. None of those secrets are stored in Git or this handoff.
- The connected Supabase controls available here can deploy Edge Functions but do not expose a secure Edge Function secret-setting operation. Do not hardcode these values into source, commit them, or ask the owner to paste them into chat.
- The current customer runtime, owner pilot, mixed staging, and auth qualification functions were not replaced. No placeholder function was deployed.

The next service-preparation gate is to assemble the exact current-revision bundle, independently qualify the private QA host and custom proxy route, and provision runtime secrets through a secure provider secret store. Only then should the new function be deployed with the restricted trial still default-off. Do not enable real training writes or public signup.

## Authentication delivery constraint

The customer provider adapter uses Supabase email OTP/PKCE. Supabase's built-in SMTP is not a public production mail service. Public email OTP requires custom SMTP; a social OAuth provider is another option but must be configured in Supabase Auth. Do not disable email confirmation as a workaround.

A limited disposable test account is still needed for actual hosted end-to-end verification. Existing confirmed team identities must not be repurposed as disposable test accounts without explicit review.

## Remaining steps — no local computer work

1. Finish the latest PostgreSQL 17 CI check for the optimized candidate source.
2. Assemble and verify the current-revision restricted service bundle and the separate private QA host/proxy route. Keep it undeployed until secret custody and host access controls are qualified.
3. Provision a genuinely disposable Auth subject/account and the service's dedicated secrets through a secure provider mechanism. Never request passwords or secret values in chat.
4. Deploy only the new restricted function; keep public and owner-pilot gates off. Run hosted session, renewal, journal read/write/replay, pause/resume, export, deletion, lost-response recovery, and two-browser/offline-reconnect checks against that disposable account.
5. Independently verify cleanup, revocation, retention, and erasure. Only a separate release decision can consider general customer admission.
6. Before public signup, configure a real email sender or a supported social OAuth provider. Keep email confirmation enabled.

## Actions not taken

- No public account gate, owner-pilot gate, or restricted-trial gate enabled.
- No Auth user created, no email sent, and no Auth provider settings changed.
- No Edge Function deployed or replaced.
- No Cloudflare/Netlify deployment, SSO change, or environment-variable update.
- No customer workout/nutrition data modified; no journal data inserted.
- No local Windows folders, PostgreSQL services, passwords, or recovery files touched.
- No new Supabase development branch or paid service created.

The owner does not need to run PowerShell, open hidden folders, recover local PostgreSQL, or share a password for the hosted schema work already completed.
