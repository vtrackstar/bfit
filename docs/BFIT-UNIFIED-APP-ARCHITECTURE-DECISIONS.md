# BFit unified product architecture and simplification decisions

**Decision record:** December 15, 2026  
**Status:** target architecture; local-only guest beta deployed; connected-service release remains gated  
**Scope:** public guest app now, optional accounts and role-based workspaces later

## Product outcome

BFit should be one mobile-first product with one entry point and a consistent experience. The athlete/personal experience is the default. Coach and Team become additional role-gated workspaces inside the same app later, not separate apps or parallel copies of the workout engine.

The current four-tab candidate (Today, Train, Progress, More), nine training families, safety/recovery surfaces and typed progress read model are the preferred product shape. Preserve the useful work already done, but simplify its internal contracts before launch. Do not keep duplicate shells, duplicate workout writers, duplicate timers, competing progress calculators or multiple "current" architecture documents.

## Decisions

### 1. One canonical public app origin

- The permanent public app origin must be explicitly selected and documented before production record writes are admitted.
- The current Worker app origin is `https://bfit-app.trainwithbfit.workers.dev` with app base path `/bfit/app/`. The public guide/source origin is `https://vtrackstar.github.io`.
- These are different browser origins. LocalStorage and IndexedDB do not cross them.
- Use one origin for the integrated app's production authority. Treat the other origin as a legacy/source boundary during transition, not as a second writable authority.
- Update one canonical origin configuration and have all writer builders, runtime guards, service-worker scope, offline manifest, migration tooling, rollback and tests consume it. Remove hard-coded competing origins after exact-reference review.
- Do not silently switch origins, clear storage, or assume that an empty scan proves old tabs cannot write.

### 2. One training authority, with domain-separated stores

- All admitted training engines write through one versioned local authority and one transaction/locking contract.
- Keep domain-specific object stores and schemas inside that authority: training sessions, safety events, plans/check-ins, receipts/idempotency and rebuildable projections. Shared authority does not mean flattening unlike records into one generic row.
- Native workout engines own exercise/session semantics. The shell owns navigation and presentation, not a second timer, workout completion rule or writer.
- Every write is validated, revision-aware, atomic, idempotent where appropriate, and preserves partial/interrupted work and safety evidence.
- The safety ledger is canonical, append-preserving and fail-closed. Missing, stale, malformed, conflicting or unreviewed safety state is never interpreted as clearance.
- Diagnostic fixtures stay unmistakably diagnostic. A synthetic or rehearsal writer cannot become production by changing a flag or renaming a module.

### 3. One typed progress read model

- Progress is derived from authoritative source events; it is not a second source of truth.
- Keep the nine-family model typed and per-family. Completed visits, shortened visits, movement feedback, scheduled sessions, prior-reported activity, outside activity and weekly check-ins remain separate measures.
- Never add unlike units into a global "workouts completed" total.
- A missing value is not zero. A draft, setup, check-in or interrupted session is not a completed workout.
- Cache derived views only as rebuildable projections. Retain source event IDs, schema/plan/rule versions and provenance.

### 4. Nutrition is its own domain, not a fake workout or cloud service

- Nutrition may live in the same app and share common local infrastructure, but it has its own schema, food-reference provenance, estimate semantics, export/delete controls and privacy copy.
- User-entered foods and portions must be distinguishable from verified catalog references and estimates. Never imply clinical precision.
- The current static Nutrition route is a local diagnostic prototype, not a production-approved diary authority or server-side service. Keep it out of production claims until its data contract and lifecycle are qualified.
- Do not couple basic training to Nutrition availability.

### 5. Safe migration before replacing existing records

- Existing GitHub Pages-origin records must remain readable at their original origin until a source-specific handoff is proven.
- Migration must be explicit and previewable: inspect source, preserve original bytes/provenance, validate schemas, show the user what will move and what needs review, create a backup, commit atomically, read back, and retain rollback/recovery evidence.
- Keep interrupted/partial work, notes, safety events, plan versions and unknown records. Unknown or conflicting records go to quarantine/manual review; never discard or reinterpret them.
- Do not initialize an empty unified authority for a user who has prior records to preserve.
- Replacing HTML or a service worker does not control an already-open or offline cached old writer. Prove writer exclusion or keep the old training route available and the new writer disabled.

### 6. Offline is a first-class runtime mode

- Public app assets and reviewed guide content are cacheable under a single, explicit allowlist and versioned service-worker cohort.
- User records remain in the local authority, not in the service-worker cache.
- Offline workout completion must use the same transaction and safety rules as online use. No background sync, account calls or hidden network dependency for core guest training.
- Test install, update, rollback, low storage, interrupted writes, offline reload, duplicate tabs and reconnect without duplicate records or changed safety state.
- Keep the current verified offline cohort until a new exact artifact proves parity and user-record preservation.

### 7. Accounts and future workspaces are optional layers

- Guest training, learning, history, safety, export and approved free programs must work without identity or network access.
- A future account is an explicit identity/backup/sync layer, not the owner of the only copy of a user's training history. Account creation does not silently upload or merge data.
- Sync requires explicit consent, idempotent versioned events and review for conflicts in plans/safety records. Local use remains available when identity or cloud is unavailable.
- Purchases, memberships and human coaching are separate entitlement/service domains. A logged-in user is not automatically paid, coached or authorized for private content.
- Coach and Team workspaces reuse the same app shell and domain contracts, with server-side role/object authorization when those services are built. Feature flags control presentation, never security.
- Do not activate accounts, sync, memberships, Coach/Team or private-service previews in the guest release.

### 8. One source map and one release record

- Maintain one canonical map of program IDs, public routes, native engine, record schema, safety behavior, progress metric, export method and offline status.
- Pin source versions for a release, but refresh each program deliberately against current source. A stale sealed package is reproducible, not automatically current.
- Build the public app from an explicit reviewed allowlist. No private files, fixtures, credentials, test artifacts or customer data enter public assets.
- Every release candidate must identify its exact source commit, package inventory, asset hashes, offline cohort, schema versions, migration compatibility and rollback target.
- Keep one current-state index and link detailed decision records from it. Mark superseded plans clearly rather than leaving multiple documents that appear current.

## Target component map

| Component | Owns | Must not own |
|---|---|---|
| App shell | Navigation, accessible layout, workspace selection | Workout writes, safety decisions, payment authorization |
| Program registry | Stable IDs, public routes, source/version metadata | User history |
| Native program engines | Exercise/session flow and domain validation | Cross-program progress totals |
| Local authority | Atomic records, revisions, receipts, safety ledger | UI wording or account entitlement |
| Migration service | Explicit source inspection, backup, validation, import and rollback | Silent source deletion |
| Progress read model | Typed derived metrics and explanations | Authoritative writes |
| Nutrition domain | Food references, user entries, estimates, export/delete | Training completion or cloud-sync claims |
| Offline asset manager | Reviewed public asset cache and version lifecycle | User record storage |
| Future account layer | Identity, consented backup/sync, recovery | Mandatory dependency for guest use |
| Future role services | Coach/Team assignment and scoped authorization | Client-side-only permission checks |

## Required order of work

1. Keep the deployed local-only guest beta functional while connected-service admission stays closed.
2. Finish the Personal experience: first visit, Today-to-workout discovery, nine-family routes, beginner language, responsive behavior and accessibility.
3. Complete owner physical-device acceptance, including iPhone home-screen installation, first use, offline use and record retention.
4. Reconcile pinned main/paid/5K source families deliberately; refresh hashes and program data without blind replacement.
5. Clean up and rename the local guest authority consistently. Preserve its current origin, local record semantics, atomic writes, fail-closed behavior and offline cohort while testing quota, crash/restart, concurrency and recovery.
6. Qualify Nutrition's reference-food provenance, local persistence, export, deletion, privacy and offline behavior.
7. Build Coach and Team as role-gated workspaces in the same app, sharing the native training foundation. Coach Mode should prioritize workbook upload, automated interpretation and exception-only human review.
8. Add accounts/cloud sync and paid entitlements only as separate, explicitly approved milestones after guest records and recovery are stable.

## Non-goals for the guest beta

No account requirement, cloud sync, subscription paywall, Coach/Team activation, private coaching workflow, video review entitlement, cloud restore, automatic legacy migration, forced origin cutover, silent reset or new paid infrastructure.

## Current blockers and limitations

- Physical iPhone installation and first-use acceptance remain outstanding.
- Source pins predate current main/paid/5K heads and need deliberate reconciliation.
- The deployed local authority still carries the historical `common-transaction.fixture.mjs` name and diagnostic wording; rename it consistently in a reviewed follow-up.
- Nutrition works as a local diary/habit tracker, but its 125 reference-food candidates remain explicitly diagnostic and are not a fully qualified nutrient database.
- Accounts, cloud sync, restore, Coach/Team, paid entitlements and video review remain disabled by design.

These are gates for expanding the product, not reasons to abandon or hide the deployed local-only guest beta. Keep connected services and role activation disabled until their own data, authorization, recovery and device acceptance checks pass.

## Competitive review and scope guardrails — December 21, 2026

Owner requested that the Mindbody comparison and its skeptical reassessment be retained in the existing documentation. This is a product/architecture review input, not a new implementation assignment, a verified deficiency in current code, or a release authorization. It does not supersede the required order of work, guest boundary or existing acceptance gates.

### What to learn, and what not to copy

Mindbody is a useful reference for scoped client/staff relationships and organizational operations, not a blueprint for the training product. Its breadth also illustrates the risk of unnecessary administration, integration dependency, onboarding friction and support burden. TeamBuildr already combines training delivery, athlete monitoring and gym operations; benchmark it, TrainHeroic and Teamworks for relevant coaching workflows, and compare against spreadsheets, stopwatches and clipboards. Feature overlap is not differentiation or proof of demand. BFIT must demonstrate measurable workflow improvement, not feature-count parity.

- Keep one optional identity and one app with domain-separated training contracts. A person may participate in multiple independent workspaces or roles, but identity is not universal record sharing. Avoid duplicate athlete histories where lawful and authorized; do not automatically join, upload, merge or expose records.
- Distinguish personal device-to-device backup/sync, collaborative multi-user writes and external integrations. Verify that the existing architecture can extend to scoped memberships and record ownership without prematurely implementing enterprise hierarchy, custom roles or vendor adapters.
- Personal data remains private by default. Each organization sees only explicitly authorized records. Separate personal diary/history, assigned programs, organizational results, staff notes and safety/readiness data; define ownership, purpose, retention and export/deletion boundaries by record class. Use server-side role/object authorization, not presentation flags.
- Before collaborative activation, qualify cross-workspace denial, multiple roles, membership revocation (including offline replay and cached access), concurrent writes, stable IDs, versioning, idempotency, provenance, recovery and departure/transfer/export behavior. Reject unauthorized or stale writes; preserve interrupted work without silently overwriting another person's records. Do not claim current implementation passes these tests without exact evidence.
- Coach Mode: prioritize workbook import, exception-only review, program assignments and progress. Team Mode: prioritize shared rosters/groups, actual practice execution and reliable result capture, then controlled pilots with appropriate authorization. Measure time, errors and coach attention against existing workflows, including multi-coach timing, substitutions, poor connectivity and corrections. A sophisticated interface that distracts coaches from athletes is a failed workflow.
- School/minor use is a distinct future admission boundary, not covered by adult commercial-service terms. Before any real school/minor onboarding, obtain appropriate institutional authorization and review applicable FERPA, state student privacy, COPPA where applicable, consent, minimization, access, retention, deletion, safeguarding and contracts with qualified advice. Do not collect identifiable student data in a pilot before those gates are satisfied; use synthetic data for development.
- No Mindbody API dependency, gym booking/payroll/membership administration, new paid infrastructure, integration or commercial activation is authorized. Prefer stable, documented import/export and adapter seams only where needed. Reassess integrations after demonstrated customer demand, provider authorization, fees, security, failure/replay, deletion and exit-cost review.

Keep the existing exercise library, workout importer, Personal guest release and connected-service qualification priorities intact. This review introduces no new guest release blocker. Future role-specific acceptance must verify the applicable safeguards, not block unrelated work. See [pricing and demand standard](BFIT-PRICING-AND-DEMAND-STANDARD.md) for demand validation and [app/data developer recipes](developer/APP-AND-DATA.md) for verification.

### Reference material

Reviewed December 21, 2026; vendor descriptions establish advertised functionality, not independently validated performance, quality, adoption or suitability.

- [Mindbody enterprise management and staff permissions](https://www.mindbodyonline.com/business/enterprise-management)
- [Mindbody developer FAQs](https://developers.mindbodyonline.com/resources/faqs) and [webhooks documentation](https://developers.mindbodyonline.com/ui/documentation/webhooks-api): live access and business authorization are separate requirements.
- [TeamBuildr product overview](https://www.teambuildr.com/) and [Strength](https://www.teambuildr.com/platform-strength): existing overlap in programming, delivery, monitoring and operational tools.
- [U.S. Department of Education: education technology vendors](https://studentprivacy.ed.gov/audience/education-technology-vendors) and [FTC school/ed-tech COPPA guidance](https://www.ftc.gov/business-guidance/blog/2020/04/coppa-guidance-ed-tech-companies-schools-during-coronavirus): review applicability and current obligations before admission; not a legal compliance determination.
