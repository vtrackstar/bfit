# Account-first development and staged release — 2026-12-08
Owner direction: prioritize optional accounts as soon as safely usable; keep comprehensive preparation, research and qualification; parallelize non-dependent future features. This records a proposed engineering release split, not approval to provision, deploy, spend, or process real data.
## Eight passes and dependency policy
1. Data compatibility/history preservation; reuse native validators, exact bytes, shared safety and receipt authority.
2. Infrastructure: provider research, portable Postgres, identity adapter, access policies, backup and cost guards.
3. Account UX: guest independence, verified sign-in, recovery, settings, explicit consent, beginner/mobile/accessibility.
4. Migration and incremental synchronization: qualify each record family independently, review conflicts, offline and recovery; no automatic transfer on sign-in.
5. Security/privacy: threat model from pass 1, consent/revocation, export/deletion, restore, tenant isolation and real sandbox tests.
6. Ecosystem integrations: Hub entry and supported deep links; paid entitlements, coaching/video/customer workflows are separately admitted.
7. Scalability: continuous measurement every pass; final measured resource budgets, concurrency, cost and portability qualification.
8. Exact-artifact release qualification: full regression, real-device and novice testing, rollback and owner decision.
Passes 2–3 can be prepared while pass 1 is qualified; research and security start immediately. Do not defer necessary privacy/security/rollback checks for a faster launch.
## Release slicing (proposed)
A: optional verified identity and basic account management only if a clear independently useful user benefit is established, accurate UI states, recovery/deletion, guest fallback, privacy, security, device tests and explicit owner release review. No training uploads or implied synchronization. If no useful standalone benefit, keep identity internal until B.
B: connected training history, explicit scope/consent, actual sandbox, all supported families qualified, exact recovery and cross-device proof; unsupported records remain local and clearly disclosed. No forced migration, no silent partial history or training clearance.
C: paid entitlement, personalized/coaching/video and broader ecosystem services in independent batches; do not block A/B solely on unrelated features.
## Verified checkpoint
Commit df5cea9323ff8866642700f3008e0f60efe3c73d: Actions 48192491909 (contracts/database success), 48192492123 (browser boundary success). 72 assertions across Chromium, Firefox, WebKit; observed native row payload 10,109 UTF-8 bytes each, nine fictional records, plus separate safety row. Not a real-account storage estimate, excludes indexes, manifests, history growth and auth. Common request test 4 to 2 validator calls; distinct path 4; no cross-request reuse; latency not measured. No release admission. Five additional routine families remain blocked; shared ledger checks and history-preservation logic outstanding.
## Early provider research, 2026-12-08
Supabase remains provisional: 500 MB free DB; low activity pausing, default SMTP restricted to team addresses and independent backups required. PHI requires BAA; no assumption that all fitness data is PHI or that free tier is approved for BFit. Sources: https://supabase.com/pricing ; https://supabase.com/docs/guides/deployment/going-into-prod ; https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/terms .
Neon fallback: 1 GB/project, 100 CU-hours/project/month, 6-hour restore window, managed Better Auth up to 60k MAU free, per provider docs; verify recovery delivery, privacy/terms, runtime and actual costs before choice. Sources: https://neon.com/blog/neon-free-plan-1-gb-per-project ; https://neon.com/blog/how-to-make-the-most-of-neons-free-plan ; https://neon.com/blog/neon-backend-is-ga .
Neither provider selected or provisioned. Compare verified identity/recovery, session revocation, tenant isolation, region/terms, independent restoration, quota/exhaustion, data classification and provider migration before production. No new expense.
## Next executable work
Complete per-family history preservation and shared safety review; in parallel define minimal account settings/recovery state machine and provider-neutral identity integration tests. Identify meaningful first account benefit before choosing release A vs B. Keep published browser-first beta unchanged. No wholesale merge into main; reconcile current Hub/host sources before release.
