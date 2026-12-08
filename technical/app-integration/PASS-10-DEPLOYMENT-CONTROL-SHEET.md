# L01-C — Owner deployment control sheet and release evidence matrix
2026-12-08 | Planning only. Complete each field from verified evidence at release time. Nothing here changes the release-admission code or authorizes deployment.
## Owner decisions before setup
| Decision | Current state | Required action |
|---|---|---|
| Provider/product | Cloudflare preferred; Pages vs Workers Static Assets not selected; Netlify alternate | Compare current eligible terms, static limits, configuration and costs; approve actual product |
| Domain and DNS | Not selected | Decide free preview hostname vs owner-controlled permanent hostname; approve any registration/renewal expense |
| Release scope | Full integrated local-first target; optional connected target separately gated | Confirm whether connected target ships concurrently; no silent scope reduction |
| Production authority | Current production code pinned to GitHub Pages; actual old writer exclusion unresolved | Select reviewed transition architecture and qualify exact origin, history and safety continuity |
| Private services | Existing external workflow unchanged | Verify actual terms, mappings, delivery and auth only for enabled scope |
| Cost | Free-first target; no spending approved | Confirm actual account plan, finite limits, alerts, worst-case bill, owner authorization before upgrade |
| Release | No deployment approval | Approve exact candidate and configuration after gates and beta |
## Evidence matrix — existing local release gates (do not duplicate gate engine)
All ten are pending **production** evidence. Pass 8 results are reference evidence, not a release pass. Existing local-release-boundary.mjs enforces candidate identity and refuses deployment even on fictional complete evidence. Its hard-coded origin/path require exact approved update; do not remove enforcement. Existing connected-release-gates.mjs remains separate.
| Gate | Required execution/evidence | Responsible |
|---|---|---|
| current-source-reconciliation | Compare Pass 9 commit + pins to current main and commercial/reference changes; exact release scope | Technical reviewer + owner |
| production-origin-and-writer-isolation | D1/S02/S04/S06, approved hostname/path and actual isolation; no wildcard guard | Technical reviewer |
| legacy-writer-handoff-and-reconciliation | L02 M01–M04/M13, actual enforcement and complete-history/safety provenance | Technical reviewer + owner |
| public-byte-allowlist-and-cache-closure | D0/S01/S03/S05, decoded bytes, MIME, forbidden paths, worker scope and runtime trace | Technical reviewer |
| native-training-and-safety-regression | S06 + full exact final regression, all nine routines, educational sources, safety and receipt semantics | Technical reviewer |
| native-data-recovery-and-interruption | L02 M05–M14, explicit review, active restore and rollback, preserve pending actions and holds | Technical reviewer |
| privacy-and-local-data-controls | S04/S06/S11, actual data-flow and policy review; no auto upload, plaintext warning, no private data/cache | Owner + technical reviewer |
| physical-device-and-accessibility | S07 + independent novice protocol; actual iOS/Android, manual contrast and assistive review | Owner + independent testers |
| update-and-rollback | S05/S09/S10, compatible old/new deployment and data readback, host-switch and read-only fallback | Technical reviewer + owner |
| owner-approval | Exact artifact + config + scope + evidence + risk review; explicit release decision after beta | Owner only |
Host eligibility, operating costs, communication/support and controlled beta are operational acceptance requirements attached to applicable gates and owner decision; do not treat them as a replacement for existing safety gates. If any evidence is stale, missing, inconclusive or failed, mark blocked and record why.
## Release evidence record (one per exact release)
- Release ID; candidate full commit; source pins; toolchain/lockfile; canonical manifest SHA256; artifact SHA256; actual file count/bytes; build provenance; configuration digest; scope; exact public origin/base path; release reviewer.
- Previous compatible release commit/artifact/config; schema/worker compatibility result; maintenance fallback and supported export path; protected original source and recovery policy; deployment provider version ID and timestamp; approved rollback controls.
- Each gate: ID, status (pass/fail/pending/not-run), exact candidate/config, date/time, environment/device, evidence reference, observed result, reviewer, open issue, invalidation trigger. Do not fabricate reference or copy diagnostic pass status into production.
- Owner approval references and date; beta findings, remaining accepted nonblocking limitations; scope of actual deployment and support; no private content or tokens.
- Post-deploy verification results and incident/rollback record. Store actual customer evidence only in approved restricted systems; repo receives redacted summaries.
## Day-of owner checklist (execution pending)
Before: confirm release and cost scope, owner MFA/recovery and support access, previous compatible package saved, no unresolved critical gate, real device and beginner evidence, approved privacy/terms, actual domain/host status, safe maintenance and rollback path. If migration is not proven, stop; never clear user storage.
During: authorize exact release, verify deployment ID and actual response hashes, routes and security headers. Use synthetic smoke data only; verify approved scope and no accidental paid/account activation. Pause on mismatch. No unrelated content or pricing changes while release is being verified.
After: check real public entry points, support channel, reported issues, provider quota/availability and worker update behavior. Reconcile uncertain saves, do not auto retry. Keep owner-visible release record and incident log. Revisit after each approved update; if source/host/config/schema changes, requalify affected gates. Do not rely on vendor version retention as independent recovery.
## Severity guide (proposed operating policy)
P0 critical: suspected history loss/duplicate, safety bypass, private exposure, compromised authority/account, corrupt deployed bytes or conflicting writer. Stop affected operation immediately with verified controls; preserve evidence and owner review. No reset or blind replay.
P1 high: broad app unavailable, migration/recovery unavailable, broken required flow, incompatible update, imminent verified quota interruption. Stop expansion, assess safe rollback or read-only maintenance, owner decides.
P2 normal: isolated non-safety navigation/UX/accessibility issue, limited support friction. Triage, document and fix with targeted and required full regression before release where gate impacted.
P3 improvement: optional feature or polish. Backlog after core release; no speculative feature expansion.
These are proposed categories, not response-time promises. No monitoring automation, alert delivery, hosting account or release action configured.
