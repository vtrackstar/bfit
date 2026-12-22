# BFit technical onboarding and change map

## Exercise Library — current release and human-review handoff

**Current release reconciliation:** PR #243 was incorporated into merged combined [#246](https://github.com/vtrackstar/bfit/pull/246), main `27b33530e3b49e5424a6193cc2919883029bbd05`; protected release run [50971413131](https://github.com/vtrackstar/bfit/actions/runs/50971413131) verified exact hosted package. Earlier candidate notes below are historical. Preserve stable IDs, withheld status, feed/offline parity and independent review-evidence limitations. No new catalog approval or modification by this maintenance note.

**Human-review and implementation handoff (December 21):** Use [canonical current state](../BFIT-CURRENT-STATE.md), [PR #243](https://github.com/vtrackstar/bfit/pull/243) and [combined candidate #246](https://github.com/vtrackstar/bfit/pull/246) at their exact accepted revisions. PRs [#239](https://github.com/vtrackstar/bfit/pull/239) and [#241](https://github.com/vtrackstar/bfit/pull/241) retain historical publication boundaries and review-evidence observations; their earlier 22 staged-ID discrepancy is historical context, not the current candidate's publication decision. Distinguish qualified exercise/safety assessment, beginner comprehension and owner publication approval. Preserve stable IDs, guide links, structured metadata membership, combined filters, details and offline snapshot/feed/cache parity; do not infer independent human signoff from legacy review dates or delegated drafts. Current candidate scope and withheld-ID behavior are described below. No publication by this documentation reconciliation.

The source README remains unchanged from current main because it participates in the app-guide release fingerprint. This is the durable human-review handoff; consult the [library source README](../../exercise-library/README.md) for the catalog structure.

**Post-release development baseline:** see [#247](https://github.com/vtrackstar/bfit/pull/247) and its `technical/post-release/README.md` for receipt-pinned current source verification and historical builder boundaries. The app-guide candidate uses current Today/Train/Progress and More instructions with physical-device verification still pending. Recompute applicable fingerprint from final integrated source: this maintenance branch changes a hashed library README. Do not treat a documentation check as runtime qualification.

**Release entrypoint reconciliation:** current protected combined normal/recovery workflow is authoritative for the deployed combined release. The obsolete importer deployment entrypoint retirement is isolated in [PR #247](https://github.com/vtrackstar/bfit/pull/247); no new release authority, and no production change. Fresh development requires a newly qualified exact candidate.

**Post-deployment update:** Combined #246, importer #238, library #243 and Nutrition #139 are merged; see actual release evidence in [current state](../BFIT-CURRENT-STATE.md) and [post-deployment audit](../archive/2026-12-21-POST-DEPLOYMENT-AUDIT.md). Older workstream status below is historical. No connected-role activation.

**Archive / technical debt:** [archive index and post-deployment disposition audit](../archive/README.md). Use for retired branches and historical documents; follow the dependency, source-fingerprint, old-reader and rollback checks before moving or removing files.

**December 21 review:** Use the latest [canonical current-state entry](../BFIT-CURRENT-STATE.md) for release state and exact active PRs, not Dec 16 snapshots. [Handoff procedure](HANDOFF-AND-MAINTENANCE.md) explains the independent human first assignment. The merged Personal UI baseline is distinct from pending importer and library work; connected-service activation remains gated. Competitive scope considerations are in the [unified architecture decision](../BFIT-UNIFIED-APP-ARCHITECTURE-DECISIONS.md#competitive-review-and-scope-guardrails--december-21-2026); this consolidated documentation candidate remains pending main adoption. The older dated routes below remain historical where they conflict.

**Reviewed:** December 21, 2026 (status/navigation reconciliation)  
**Audience:** Any human or AI contributor working in a technical, creative, operational or product capacity.  
**Purpose:** Make it possible to understand BFit, identify what is actually live, find the authoritative source for a change, verify it safely, and hand it to the next person without relying on private chat history.

> Start here, then follow the specialty route below. This is a navigation and working agreement, not a second status tracker. The single changing status record is [BFIT-CURRENT-STATE.md](../BFIT-CURRENT-STATE.md). Exact source, PR heads, CI runs and provider readbacks outrank old screenshots, chat summaries and dated reports.

## 1. The first 15 minutes

1. Read repository [START_HERE.md](../../START_HERE.md), [AGENTS.md](../../AGENTS.md), and the [canonical current state](../BFIT-CURRENT-STATE.md).
2. Read the [Ecosystem Change Assurance Standard (ECAS)](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md) and this map. Then read the specialty guide and product standards relevant to your task.
3. Establish the exact repository, branch, commit SHA, PR base/head, and actual deployed version. Check whether the work is on `main`, an open PR, another branch, a provider-hosted artifact, or a private owner-controlled source.
4. Confirm the assignment, owner-approved scope, user impact, affected systems, acceptance tests, access, release authority and rollback.
5. Trace the authoritative source and all consumers before editing. Determine whether the file is hand-authored, generated, mirrored, bundled, pinned or external.
6. Use synthetic data and isolated test environments by default. Make a small, reviewable change and document evidence.

A new contributor must not need a chat transcript to identify the next safe action. If the canonical current state does not contain enough information, update it or request the missing owner decision; do not guess.

## 2. What BFit is

BFit is a connected ecosystem, not one website or one codebase. It has distinct user-facing surfaces, authorities and release paths:

```text
GitHub repository (source, standards, tests, documentation)
  ├─ GitHub Pages: public Training Hub, guides, milestones, exercise library
  │    └─ links to separately hosted guest app
  ├─ Cloudflare Worker: public local-first guest training app / PWA
  │    └─ future account, sync, Coach and Team services are separately gated
  ├─ Tiiny-hosted storefront: separately maintained owner-controlled artifact
  │    └─ Stripe payment authority; Forms intake; authorized email/automation
  │         └─ private owner workbook / Programming Lab / fulfillment
  └─ technical/ Python + SQL: synthetic planning, analytics and backend prototypes
       └─ not the live payment ledger, customer database or production API
```

A source change does not automatically update another surface. Hub, Worker app and Tiiny storefront have separate publication mechanisms. Payment, intake, email, workbook and coaching fulfillment have separate operational authorities. Connected database/account services are not live merely because code or migrations exist.

## 3. Current product and release boundaries

Use the canonical current-state document and fresh evidence for exact status. This summary is a route map, not a replacement.

| Surface | Current understanding | What does not follow from this |
|---|---|---|
| Training Hub | GitHub Pages publishes from `main`. The Dec 16 Free Guides horizontal carousel PR #192 merged; its site smoke, coaching regression and Pages deployment workflows succeeded. | It does not publish or modify the Cloudflare app or Tiiny storefront. Physical-device acceptance remains separate. |
| Guest app | Local-first guest beta is deployed at the Cloudflare Worker app origin recorded in the Dec 15 operational addendum. Local training and Nutrition records/offline use are enabled within that guest boundary. | It is not a cloud account service. Accounts, sync, restore, Coach/Team activation and paid entitlements remain disabled. Do not assume every Nutrition reference-food candidate is a verified database. |
| Storefront and payments | The public services page routes to a separately hosted Tiiny storefront. Stripe is payment authority; actual commercial status must be checked against current provider evidence and private owner records. | A catalog entry, active URL, code fixture or old owner-guide statement is not proof of current sale approval, terms acceptance, legal compliance or fulfillment readiness. |
| Intake and fulfillment | Forms, authorized notification/automation, private workbook and Programming Lab support owner-managed operations. | Do not expose private responses, workbook, Lab, client details or paid program source in this repository. |
| Analytics/backend prototypes | `technical/` contains Python/SQL models, contracts, tests and planning. The documented local/synthetic systems are not automatically live production integrations. | Passing synthetic tests does not prove provider access, production database writes, actual customer analytics or service deployment. |
| Coach / Team / connected accounts | Target architecture and several private/draft workstreams exist. Coach Mode is intended to support spreadsheet-first import, automated interpretation and exception-focused human review. | These are not public active workspaces. Do not enable roles, accounts, sync or entitlements without explicit separate approval and release evidence. |

### Historical development signals observed on Dec 16 (superseded by current state)

The workout-importer and Personal runner work is consolidated in the current private draft PR #225. Start with [Importer Deployment Handoff](../../technical/workout-import/IMPORTER-DEPLOYMENT-HANDOFF.md) and [source-workbook coverage](../../technical/workout-import/SOURCE-WORKBOOK-COVERAGE.md), then fetch PR #225's current head and exact CI. Older importer PRs (#170–#177, #180, #182–#183, #190–#191) are historical staged work, not independent release targets. PR #188 remains a separate sprint-analysis foundation. Connected account/Coach/Team seams (#152, #154), Coach Mode foundation (#145), and app visual/experience candidates (#148–#151) remain separate workstreams. These are candidate workstreams, not a single merged release. Always re-fetch PR state, branch bases, exact heads and checks before joining or building on them.

The current-state document is the authoritative place to reconcile which candidates are active, superseded, blocked or accepted. Do not stack new branches on a PR merely because its number appears here.

## 4. Choose your specialty route

### Frontend, web engineering and accessibility
- Start: [Website and commerce recipes](WEBSITE-AND-COMMERCE.md), [visual standard](../../BFIT_DESIGN_STANDARD.md), [visual navigation](../BFIT-VISUAL-NAVIGATION.md), [human-language standard](../BFIT-HUMAN-LANGUAGE-STANDARD.md).
- Likely sources: `index.html`, `start/`, `guides/`, `milestones/`, `resources/`, `services/`, `coaching/`, `shared/`, `assets/`, `config/`.
- Shared styles and navigation are canonicalized; do not patch every generated page or snapshot independently. Check the design manifest and generator first.
- Verify keyboard, screen-reader semantics, focus, contrast, responsive layouts, reduced motion, empty/error states, touch targets, deep links and unchanged public URLs.

### UX, visual design, graphic design and brand
- Start: [Graphic designer brief](../BFIT-GRAPHIC-DESIGNER-BRIEF.md), [design standard](../../BFIT_DESIGN_STANDARD.md), [design rollout ledger](../../BFIT_DESIGN_ROLLOUT.md), `assets/bfit-design-manifest.json`, `assets/bfit-design.css`.
- The repository has an established interface system and resource-specific accents; it does not yet establish a complete approved master brand/vector identity kit.
- External designer should propose the identity and application rules. Do not replace the logo, palette, tokens, product naming or visual hierarchy in production without owner approval and a downstream implementation plan.
- Distinguish current guest app/Hub from future Coach/Team concepts in mockups.

### App, PWA and mobile engineering
- Start: [App and data recipes](APP-AND-DATA.md), [unified app architecture decisions](../BFIT-UNIFIED-APP-ARCHITECTURE-DECISIONS.md), [guest data-boundary operational addendum](../BFIT-GUEST-APP-DATA-BOUNDARY-2026-12-15.md), [unified integration handoff](../BFIT-UNIFIED-GUEST-APP-INTEGRATION-2026-12-15.md).
- Important: `app-guide/index.html` is public explanatory/guide content, not the complete deployed app runtime. The Cloudflare Worker serves an assembled package. The current accepted source/build inputs, seals, package inventory, workflow and provider version must be located from current state and exact candidate evidence.
- App guide product screenshots and installation help are maintained in [the publication checkpoint](../BFIT-APP-GUIDE-PUBLICATION.md). Keep app-guide/media with the generator and regenerate the guide and Start entry together. Installation evidence belongs in the reviewed release record.
- Do not assume the runtime is under `app/` on main, copy an old assembly, rename diagnostic code and call it production, or alter origin/service-worker/storage behavior casually.
- Preserve local guest records, origin semantics, offline behavior, safety and existing program history. Test install/update/offline/reload/restore/low-storage/interrupted writes and real device acceptance separately.

### Backend, API and systems engineering
- Start: [Architecture and source ownership](ARCHITECTURE.md), [App and data recipes](APP-AND-DATA.md), [technical scalability standard](../BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md).
- `technical/backend/` contains a local/synthetic Python backend prototype, contracts, store, API and tests. `technical/production/` contains draft contract/migration artifacts; a draft is not an authorized production schema.
- The public guest Worker boundary is currently local-first. Connected service candidates and provider adapters must be found on the exact active branch/PR from current state.
- Prefer modular boundaries and explicit contracts. Do not introduce a distributed service or replace working JS program engines without a measured need and owner-approved scope.

### Database, data platform and storage engineering
- Start: [App and data recipes](APP-AND-DATA.md), [technical data contract](../../technical/DATA_CONTRACT.md), [data engineering guide](../../technical/DATA_ENGINEERING.md), [security and recovery](SECURITY-AND-RECOVERY.md).
- Inspect `technical/backend/migrations/`, `technical/production/`, `technical/sql/`, `technical/backend/`, and the exact Supabase/account workstream before deciding what is authoritative.
- Current guest records are local to the user's browser/app authority. The existence of SQL, Supabase configuration, a migration, a fixture or an account PR does not mean a production database is active.
- Require schema versioning, least privilege, row-level authorization, backup/restore rehearsal, idempotency, compatibility, export/delete behavior, synthetic multi-user denial tests and explicit owner release approval.

### Data analytics, BI and data science
- Start: [Technical README](../../technical/README.md), [BI](../../technical/BI.md), [training data](../../technical/TRAINING_DATA.md), [programming standards](../BFIT-PROGRAMMING-EVIDENCE.md).
- Main's `technical/bfit/`, `technical/sql/`, `technical/tests/` and `technical/backend/` are primarily synthetic modeling, reporting and contract work. Treat output as demonstration/decision support, not verified live BFit performance or revenue.
- Record units, provenance, missingness, duplicates, cohorts, version, source and confidence. Never turn missing values into zero or combine unlike performance measures.
- Actual sprint/athlete data, projections, predictors and coach analytics require owner-authorized source data, approved metric definitions, evidence, held-out validation, uncertainty and human review. PR #188 is a candidate, not a production dashboard.

### AI, ML and automation engineering
- Start: [Technical README](../../technical/README.md), [technical scalability standard](../BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md), [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md), and the exact workstream PR.
- Keep deterministic import parsing, schema validation, source attribution and review gates distinct from probabilistic suggestions or model predictions.
- For workout import, preserve the source workbook/document and cell/row identity, record confidence and uncertainty, show a reviewable projection, and require coach approval before publishing or prescribing. Unsupported layouts must fail closed to manual review.
- For predictors, define target population, outcome, input provenance, unit, baseline, held-out evaluation, calibration, error bounds, drift and human override before presenting an estimate as useful. No synthetic model output should be presented as a real athlete forecast.
- Never let model output silently write training prescriptions, safety clearance, payments, customer messages or access permissions.

### DevOps, cloud, CI/CD and release engineering
- Start: [Release and QA](RELEASE-AND-QA.md), [architecture](ARCHITECTURE.md), [security and recovery](SECURITY-AND-RECOVERY.md).
- Inspect `.github/workflows/`, `.github/qa-locks/`, `scripts/`, provider-specific deployment workflow and exact environment protection. Workflows define actual commands and inputs; docs alone do not authorize a deploy.
- Hub Pages, Cloudflare Worker app and Tiiny storefront are separate release paths. A successful test, merged PR or local build is not host deployment proof.
- Require exact SHA/artifact, owner authorization, environment, inventory/hash/source provenance, rollback target, positive and negative smoke checks, provider readback and a current-state/changelog update. Do not bypass protected environments or release guards.

### QA, test automation and reliability engineering
- Start: [Release and QA](RELEASE-AND-QA.md), [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md), `scripts/`, `.github/workflows/`, `tests/`, `technical/tests/`.
- Find the workflow that owns the affected behavior; run the exact command and lock version from it. Add focused regressions and negative cases, not only happy-path snapshots.
- Test preserved behavior and data, malformed/unknown values, duplicate/retry, offline, cross-user access denial where relevant, keyboard/mobile accessibility and failure recovery.
- Label evidence correctly: local, synthetic, CI at exact SHA, hosted, manual device, provider readback. Never call one type another.

### Security, privacy and identity engineering
- Start: [Security and recovery](SECURITY-AND-RECOVERY.md), [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md).
- Public GitHub content/history/actions are public. No customer/health/intake data, private paid program materials, secrets, tokens, account IDs or private exports.
- Server-side authorization is mandatory for future connected services. Client flags and hidden UI are not security controls.
- Owner controls provider accounts, billing, MFA, recovery and production admission. Use named least-privilege access, synthetic data, private escalation and documented offboarding.

### Commerce, payments and business systems integration
- Start: [Website and commerce](WEBSITE-AND-COMMERCE.md), [owner guide](../../OWNER-README.md), [technical product lifecycle](../../technical/PRODUCT_LIFECYCLE.md).
- Storefront source is a separate owner-controlled Tiiny artifact; Stripe is payment authority; Forms, authorized email/automation and private workbook are separate operational records.
- Public catalog/config data is not a substitute for live provider evidence, accepted terms, suitability review, owner capacity or fulfillment. Do not expose private workbook/intake data or create another sales ledger.
- Do not change prices, policies, billing cadence, terms, refunds, checkout, provider connections or live customer workflows without explicit owner approval.

### Content, exercise science and coaching systems
- Start: [Programming evidence](../BFIT-PROGRAMMING-EVIDENCE.md), [universal safety reference](../BFIT-UNIVERSAL-SAFETY-AND-EXERCISE-REFERENCE.md), [free-to-paid programming standard](../BFIT-FREE-TO-PAID-PROGRAMMING-STANDARD.md), [editorial standard](../../BFIT_EDITORIAL_STANDARD.md).
- Technical ability does not grant authority to change exercise prescriptions, safety rules, progressions, eligibility, client communication or coaching policy. Require evidence and Coach Bryan/owner approval where applicable.
- Preserve exercise IDs, program versions, existing user records and explicit safety holds. Unknown or conflicting safety state means hold/review, never clearance.

### Technical writing, project/program management and AI coding agents
- Start: [current state](../BFIT-CURRENT-STATE.md), [handoff and maintenance](HANDOFF-AND-MAINTENANCE.md), [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md), [PR template](../../.github/pull_request_template.md).
- Keep one canonical current-state index. Add durable how-to instructions to the specialty guide; add dated historical evidence to the relevant report; add actual user-facing release notes to CHANGELOG; do not create another competing status dashboard.
- AI agents must explicitly read these files at session start; repository instructions are not guaranteed to auto-load on every platform. Do not assume chat memory, connector context or an earlier agent's conclusions are current.

## 5. Source-of-truth and generated-file rules

| Information | Authority to identify before editing |
|---|---|
| Public content | Hand-authored source page or content data; check imports, shared components and stable URLs |
| Shared visual system | Canonical shared CSS, design manifest and generator; not generated snapshots |
| Exercise identity | Stable catalog IDs and linked manifests; not display labels alone |
| Workout programming/safety | Approved evidence/coach decision plus canonical engine and versioned program data |
| Guest workout records | Deployed local authority and compatible schema; never an arbitrary UI cache or synthetic fixture |
| App runtime | Exact accepted assembly inputs and deployed Worker artifact; not `app-guide/` or an old PR source pin |
| Storefront and payment | Approved private original and live provider record; public catalog is descriptive only |
| Account/sync/database | Exact approved branch, migration, policies, provider environment and release gates |
| Analytics | Provenanced source data and typed metric contract; synthetic fixture is not customer truth |
| Release state | Exact PR/workflow and provider readback; merge alone is not deployment |

Generated output must be regenerated with its canonical builder and then checked into the expected location if that is the repository's pattern. Do not hand-edit a generated copy to make a screenshot pass. Inspect dependency chains and consumers; the directory name alone does not prove source ownership.

## 6. A safe change lifecycle

1. **Intake:** assignment, intended user outcome, in/out scope, owner decision, time/cost, privacy and access.
2. **Discovery:** exact SHA, active PR/branch, source of truth, dependencies, generated outputs, consumers, standards, prior decision and rollback.
3. **Design:** contracts, compatibility, migration, safety, accessibility, data minimization and failure states.
4. **Implementation:** narrow branch/PR, no unrelated cleanup, no private data, preserve stable IDs and existing records.
5. **Verification:** focused tests, relevant regression suite, exact workflow, negative cases and unchanged-behavior checks.
6. **Review:** inspect full diff, provenance, security, docs, accessibility, source/generated parity and scope.
7. **Release:** only approved artifact and provider, owner authority, exact readback, smoke/negative checks and rollback.
8. **Closeout:** update applicable specialty instructions, canonical current state, changelog if user-facing, evidence and next action.

Status vocabulary must be explicit: proposed / in progress / candidate / merged / CI verified / staged / deployed / host-readback verified / manually accepted. Use the strongest term supported by evidence, not the strongest desired outcome.

## 7. Where to find the tools and tests

| Need | Repository location |
|---|---|
| GitHub automation | `.github/workflows/` |
| Pinned Node QA environments | `.github/qa-locks/` |
| Browser and content audits | `scripts/` |
| Maintenance and drift inventory | `scripts/maintenance/README.md` |
| Browser regression specs | `tests/` and workflow-specific test paths |
| Synthetic Python/SQL contracts | `technical/tests/`, `technical/sql/`, `technical/backend/` |
| Shared website code | `shared/`, `assets/`, `config/` |
| Public education | `guides/`, `milestones/`, `exercise-library/` |
| App release qualification | `technical/combined-qualification/` and exact workflow/candidate identified by current state |
| Product/architecture standards | `docs/`, root standards, `technical/` |
| Private business source | Owner-controlled systems only; request least-privilege access privately |

Before running any command, read the relevant workflow/script and check package/runtime versions. Examples in existing guides are starting points, not proof they still pass or are the exact release command.

## 8. Required handoff

Every material PR or assignment must state:
- Problem, intended user and approved scope.
- Exact base/head SHA, source-of-truth paths and generated outputs.
- What changed and what deliberately did not change.
- Dependencies, affected surfaces, schema/contract compatibility and preserved data.
- Applicable standards and owner decisions.
- Exact tests, workflow run IDs, environment and result; clearly label synthetic/local/CI/hosted/manual evidence.
- Security/privacy/safety/accessibility review where relevant.
- Implementation, integration, deployment and verification status separately.
- Open defects, blocked gates, rollback/recovery and next executable action.
- Documentation updated and canonical current-state reconciliation.

The existing [PR template](../../.github/pull_request_template.md) and [handoff templates](HANDOFF-AND-MAINTENANCE.md) are mandatory. Do not create another status file for the same project.

## 9. Documentation and onboarding acceptance

A new technical contributor should be able to complete these without private conversation history:
1. Draw the ecosystem and identify independent release paths.
2. Find the exact current source for one assigned change and distinguish it from generated output.
3. Identify the correct owner, standards, tests and release authority.
4. Explain what is live, candidate, disabled and unknown without overstating.
5. Make a small synthetic/test-only change in a branch and show a reviewed diff.
6. Demonstrate the relevant regression and negative tests.
7. Write a handoff that another contributor can continue without asking what happened.
8. Identify the point where owner/provider permission is required and stop there.

These are acceptance criteria for the documentation system; this authoring pass has not run a fresh-clone contractor exercise or full application build. A real onboarding rehearsal should record confusing or missing steps and update this map.

## 10. Related documents

- [Canonical current state](../BFIT-CURRENT-STATE.md)
- [Developer packet](README.md)
- [Architecture and local setup](ARCHITECTURE.md)
- [App and data](APP-AND-DATA.md)
- [Website and commerce](WEBSITE-AND-COMMERCE.md)
- [Release and QA](RELEASE-AND-QA.md)
- [Security and recovery](SECURITY-AND-RECOVERY.md)
- [Handoff and maintenance](HANDOFF-AND-MAINTENANCE.md)
- [Graphic designer brief](../BFIT-GRAPHIC-DESIGNER-BRIEF.md)
- [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md)

**Maintenance rule:** review this map after a material architecture, source-location, provider, workflow, ownership or release-boundary change. Keep the dated current-state index as the only live status ledger.

## Future account/Coach/Team competitive review — December 21, 2026

For work on account synchronization, Coach or Team, read [unified app architecture: competitive review and scope guardrails](../BFIT-UNIFIED-APP-ARCHITECTURE-DECISIONS.md#competitive-review-and-scope-guardrails--december-21-2026), [app/data verification recipes](APP-AND-DATA.md#connected-workspaces--competitive-review-verification-december-21-2026) and [future demand validation](../BFIT-PRICING-AND-DEMAND-STANDARD.md#future-coachteam-demand-validation--december-21-2026). These are review inputs only: maintain the existing scope, separate personal/collaborative/external sync, qualify scoped access and school/minor admission before relevant activation, and defer vendor integration pending demonstrated demand. Use exact source and evidence to determine actual gaps. No new guest release blocker, infrastructure, production change or authority.
