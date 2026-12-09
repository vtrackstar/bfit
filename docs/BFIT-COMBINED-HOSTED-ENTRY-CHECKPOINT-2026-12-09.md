# Combined hosted entry checkpoint — 2026-12-09
Read-only hosted inspection; existing sandbox only. Prior combined milestone success is handoff-reported, not independently rerun here.
- Provider migration inventory: 20261209004342 bfit_account_identity; 20261209004404 bfit_account_enrollment; 20261209010048 bfit_enrollment_policy_initplan.
- Zero auth users, auth sessions and identity rows; database size 11286195 bytes at observation. No public tables; one bfit_account.identity table with enabled and forced RLS. No account schema functions or deployed Edge Functions.
- Anonymous and service_role lack account schema usage and read grants (service_role has BYPASSRLS, so do not grant it schema/table access). Authenticated and NOLOGIN enroller have restricted column read but no table SELECT, UPDATE or DELETE grants. Existing three policies use scalar subqueries and retain subject/lifecycle/revision boundaries.
- Security advisor reported zero findings; performance advisor returned three prior auth_rls_initplan warnings despite existing scalar subqueries. Do not weaken roles or rewrite policies just to silence lint. See BFIT-HOSTED-SESSION-BOUNDARY-2026-12-08.md.
- SQL current_setting('pgrst.db_schemas',true) returned NULL; this does NOT prove the Data API exposure setting. Actual provider auth configuration and callback allowlist also unverified.
- Combined branch comparison to main reported 525 ahead, 3 behind. Reconcile main delta before a release candidate; preserve existing source branches.
## Admission order
1. Verify actual provider auth settings and Data API exposure; restrict callback and recovery URLs to exact protected sandbox routes. No real signup admission.
2. Qualify server-owned verified token/session proof and revocation against fictional users; do not use browser-supplied identity or service_role as a substitute for least-privilege enrollment. Keep sensitive actions fail-closed if session verification is unavailable.
3. Reuse existing native nine-family durable history, consent, conflict and receipt contracts for hosted transport. Require exact parent/revision, idempotency, lost acknowledgment reconciliation, account-switch isolation, safety holds and atomic recovery. Do not promote diagnostic fixture endpoints.
4. Independently verify export/deletion/recovery, backup restore, quotas, protected host/device/accessibility and ecosystem reconciliation before real admission.
No provider writes, new accounts, secrets, new costs, release, or runtime modifications in this checkpoint. Actual hosted login and sync not tested.