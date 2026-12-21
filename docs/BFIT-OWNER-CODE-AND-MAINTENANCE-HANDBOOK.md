# BFit owner handbook — learn, inspect, change and maintain
Prepared December 8, 2026. Companion to [Owner start here](../OWNER-README.md), not a replacement for business operations or a statement that all app features are live. Intended for the owner, an experienced coach and analyst learning the implementation. You do not need to become a full-time developer to own the code. Move at your pace; observation, guided changes and independent maintenance are all valid levels of control. Use the [continuity handoff](BFIT-PROJECT-CONTINUITY.md) to find the actual current source before following a dated example. No credentials, customer records or private file identifiers belong here.

## 1. Your mental model
Think of the repository as the workshop, main as the approved blueprint, a branch as a separate workbench, a commit as a labeled snapshot, a pull request (PR) as a proposed change, automated tests (CI) as repeatable quality-control checks, and deployment as actually putting the work in front of customers. A green test is not proof that a real customer, device, payment or data migration works. A source file can be present without being shipped or enabled. A generated file is an output of a source and builder; editing it alone may be overwritten. A contract is an agreed shape and behavior between components, not necessarily a legal contract. A schema is the shape of saved information; changing it can affect old records. A provider adapter translates an outside service into BFit's own stable interface. A manifest is a machine-readable list describing what belongs to a product or package.
For coaching, think prescription vs actual work vs feedback vs next decision. Keep them separate. For data analysis, think canonical table vs derived view vs report, primary keys vs labels, validation vs deployment. BFit applies these same ideas to code.

## 2. Where to go — map of the actual repository
Paths below are observed on main d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca or explicitly marked staged. Verify current path and owner before editing.
| If you want to understand... | Open | Why |
| --- | --- | --- |
| Homepage | ../index.html, ../start/index.html | Public discovery and starting choices |
| Free lessons | ../guides/ | Individual guide and example-week HTML; some historical pages remain intentionally accessible |
| Milestones | ../milestones/README.md, ../milestones/BUILD_STANDARD.md, individual manifest.json | Each program owns its rules and quality gates |
| Exercise IDs | ../exercise-library/catalog.json, ../exercise-library/app.js | Canonical references and rendered search; verify generated copies |
| Appearance | ../BFIT_DESIGN_STANDARD.md, ../assets/bfit-design-manifest.json, ../shared/ | Shared design settings and behavior; some pages have their own legitimate CSS |
| Navigation | ../docs/BFIT-VISUAL-NAVIGATION.md, ../shared/guide-navigation.js, ../config/bfit-journeys.json | Meaning of destinations, context and return |
| Training safety | ../shared/safety-ledger.js, ../shared/manual-safety.js, guide-specific controllers | Holds and return decisions; don't edit casually |
| Paid discovery | ../services/index.html, ../coaching/index.html, ../config/bfit-program-catalog.json, ../config/bfit-video-review-catalog.json | Public metadata, not payment approval or actual private terms |
| Python/SQL | ../technical/README.md, ../technical/bfit/, ../technical/sql/, ../technical/tests/ | Synthetic analytics and operational models; existing private workbook remains actual commercial authority |
| Quality control | ../scripts/, ../scripts/maintenance/README.md, ../.github/workflows/ | Audit commands, fixtures and CI |
| Decisions | ../docs/BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md, ../docs/BFIT-TECHNICAL-AND-SCALABILITY-STANDARD.md, ../docs/BFIT-PROGRAMMING-EVIDENCE.md | Why decisions were made and how they are tested |
| App development (staged) | PR112 and latest qualification branches; technical/app-integration/, technical/native-reliability/, technical/offline/ on those branches | Assembly builds, private tests, generated app; not a live app folder yet |
| App and ecosystem future changes | [Reconciliation framework](BFIT-APP-ECOSYSTEM-RECONCILIATION-FRAMEWORK.md), [long-term protocol](BFIT-APP-ECOSYSTEM-LONG-TERM-EVOLVABILITY.md) | How to make changes repeatable without repeating this entire project |
In GitHub, use the repository branch selector before opening a file. The same path on two branches may mean different code. Read a file's history to find when a decision changed. Public GitHub Pages and the separate Tiiny storefront are different deployment paths; a commit here does not automatically update Tiiny.

## 3. Progressive owner learning plan (no deadline or additional cost)
| Level | Focus | Exercise | Ready to move on when... |
| --- | --- | --- | --- |
| 0 — Observe | GitHub interface and source vs live | Open main, PR128, Files changed and Checks; compare source link with deployed page | You can explain main vs branch vs live and locate a test failure |
| 1 — Read | HTML, CSS, JSON, JS structure | Inspect a guide heading, CSS rule, route, exercise ID and its catalog entry; explain each aloud | You can identify the likely authoritative source and distinguish generated output |
| 2 — Guided edit | Small, reversible copy or documentation change | On a new branch, change one non-safety sentence or handbook note; inspect diff and checks; leave unmerged for review | You can identify every changed line and expected behavior |
| 3 — Local experimentation | Git, Node, Python and isolated browser | Clone public code, run read-only audits, open local Hub, test a fictional fixture; compare output to expected | You can reproduce a result, distinguish failures and avoid real records |
| 4 — Feature ownership | Configuration, reusable templates and contracts | Draft one new education resource using existing pattern, validate links and affected tests; simulated only | You can explain source, generated outputs, impact, test and rollback |
| 5 — Independent maintenance | Review actual PRs, release evidence, performance and incident response | Review a small candidate and a failed test; produce change record and recovery plan; approve separately only if qualified | You can evaluate evidence and know when to delegate high-risk work |
| 6 — Advanced optional | Transactions, schema migrations, provider boundaries, identity and security | Use synthetic Python/SQL and mock app fixtures, model old/new records and failure paths | You can demonstrate exact compatibility and know when independent expert review is needed |
Choose the depth you want. No need to install software for Levels 0–2. Don't practice with live checkout, customer accounts, Stripe keys, real health records or active training history. If you delegate, ask for an explanation and exact file/test evidence before approving. Learning is successful when you can explain what changed and why, not when you memorize syntax.

## 4. GitHub walkthrough — a first safe change without a terminal
1. Visit https://github.com/vtrackstar/bfit and confirm the repo and branch. Read README, this handbook and latest handoff; check Pull requests for active ownership of the file.
2. Open a small documentation file, inspect the displayed branch and History. Use the pencil/edit control if available. Select a new branch for the commit, not main. Use a descriptive branch and message. Do not touch live URLs, prices, training doses or safety behavior in this exercise.
3. Open a draft PR against main, describing before/after, reason, affected paths and what you didn't change. If the relevant work already has a branch, coordinate there instead of creating conflicting edits.
4. Review Files changed: additions are shown green, removals red; confirm scope. Review Checks and Actions. Click a failed job, expand the failed step, look for first relevant assertion and environment errors. Save the run link and exact SHA. Do not rerun blindly, disable a check or change expected results to force success.
5. Check rendered preview or local test if relevant. Request review. A draft PR is not production authorization. For your first exercise, leave it unmerged; close the PR if you don't intend adoption, preserving its history. Do not delete a shared branch.
6. Once you choose to own actual releases, follow ECAS, current release authority, scope and rollback checks. Never merge simply because all visible checks are green.

## 5. Optional local development setup — only when you want it
Prerequisites: Git, a text editor, Node 22 for current main site scripts, Python 3.11+ for current synthetic technical suite (maintenance alone Python 3.10+). Install from trusted official sources only if needed. On macOS/Linux use Terminal; Windows use PowerShell. Commands below are examples for a clean local checkout, not a production environment. Check installed versions first:
```sh
git --version
node --version
python --version
```
On systems that use python3 or Windows py, substitute the available Python 3 launcher. A missing command means install or use GitHub interface; do not blindly run random installation commands. GitHub cloning public code needs no provider secrets. If you already have a clone, inspect it first and avoid overwriting uncommitted work.
```sh
git clone https://github.com/vtrackstar/bfit.git
cd bfit
git status
git branch --show-current
git log -1 --oneline
git remote -v
```
The clone contains code/history, not necessarily the separately hosted storefront or actual private business files. Use a new local branch for practice. First ensure clean status; fetch does not modify working files. Base from current origin/main only for a new isolated exercise; do not replace active app branch.
```sh
git fetch origin
git switch -c practice/owner-reading-exercise origin/main
git diff
git status
```
Open a local static copy from repo root with `python -m http.server 8765 --bind 127.0.0.1`, then visit http://127.0.0.1:8765/ in a separate test browser profile. Stop server with Ctrl+C. This is loopback, not a hosted /bfit/ prefix or production device test. External links may still lead to live providers; don't click checkout or submit forms. Never serve private workbooks or secrets from the public repo directory. For app assemblies follow the exact staged workflow and source pins; don't try running a generated diagnostic as a production app.

### Read-only starter commands
Run from repo root at the current reviewed revision. Node scripts below are the same static checks named by the main site workflow; maintenance is local/read-only report generation, and Python technical demo is synthetic. Inspect any changed script before execution.
```sh
node scripts/audit-site.mjs
node scripts/audit-exercise-library.mjs
node scripts/sync-bfit-design.mjs --check
node scripts/check-purpose-journey-inventory.mjs
node scripts/audit-milestones.mjs
python -m unittest discover -s scripts/maintenance -p "test_*.py" -v
python -m unittest discover -s technical/tests -v
python -m technical.bfit.demo
```
The audits may flag genuine defects or outdated expectations; read the actual output. Never edit a test just to make it pass. For the first practice session, choose one or two checks rather than all. Full browser suites require the exact locked QA setup documented in .github/workflows/site-smoke-tests.yml and .github/qa-locks/site; use existing CI rather than installing on your machine until ready. Don't copy package files into a dirty checkout; use a disposable clean checkout for browser CI reproduction. Some workflows inspect public endpoints read-only; distinguish these from offline synthetic tests. For maintenance inventory see [maintenance README](../scripts/maintenance/README.md); choose local temporary output outside repo, never commit private reports.
When ready to commit a practice change, inspect `git diff` and `git status`; add only the specific reviewed file using `git add -- path/to/file` with the real path, then `git diff --cached`, `git commit -m "Explain the small change"`. Pushing a practice branch and opening a draft PR may trigger CI; confirm repo and branch before push. Never use force push, reset --hard, clean -fd, mass add or delete as routine learning shortcuts.

## 6. How to manage typical requests
| Request | First inspect | Safe implementation approach | Stop/escalate when |
| --- | --- | --- | --- |
| Change text | Source HTML, editorial standard, generated copies | One source edit, render and verify actual wording/meaning | Safety, eligibility, promise or legal terms change |
| Add a guide | Existing guide, journey/config, reference catalog | Use established pattern, stable ID, generate affected outputs | Exercise or programming claims need review |
| Change colors | Design manifest/shared CSS and overrides | Scoped token or component, compare actual screens | Contrast, focus or layout regresses |
| Fix broken link | Source, target, aliases, existing app/reading copies | Preserve old route and fragment; test actual destination and return | Unknown historical consumer, migration or commercial link |
| Add exercise | Catalog and reviewed media/variant identity | New stable ID, correct generation, applicable safety and instruction review | Existing ID meaning would change or prescription affected |
| Add/modify workout | Native engine and programming decision record | Preserve target vs actual vs review, test all supported branches | Dose, safety, hold, progression, schema or restore change |
| Change commercial offer | Latest registry, approved terms, private workbook, Stripe | Version proposed metadata; review terms, existing rights and actual checkout separately | Any live billing, entitlement, refund, acceptance or customer impact |
| Add a new integration | Existing adapter and optional capability boundary | Synthetic/mock first; preserve core if unavailable | Credentials, private data, provider spend, real deployment |
| Retire feature | Consumers, old bookmarks/caches/records, obligations | Deprecate and provide safe replacement; validate compatibility and rollback | Unknown consumers or active contractual obligations |
For each change record exact source revision, file/contract, reason, applicable tests and evidence, approval, release and rollback. For a minor copy edit, use the small-change path; don't force a giant research pass. For programming, privacy, commerce, record authority or shared core, use comprehensive relevant ECAS and evidence review.

## 7. Troubleshooting and recovery
A failure is evidence, not an instruction to erase something. Record what you observed, exact version, URL/route (redact private query values), browser/device, expected vs actual, whether offline/returning, screenshots without personal data and relevant logs. Preserve existing records/holds. If a test failed, distinguish environment setup, missing dependency, wrong expected behavior, actual defect and provider access limit. Reproduce on a separate checkout with synthetic data. Isolate a corrective branch and test. Never clear browser storage as a first response to a customer issue; it can erase training history. Never assume a backup reviewed is restored. Never roll back the whole repo just to undo one change, or restore an older incompatible writer/cache. Follow [recovery guide](BFIT-MAINTENANCE-RECOVERY-DRAFT.md) and latest approved runbook. If checkout/payment/privacy/health-related issue, stop the affected action and review privately through appropriate authority; do not troubleshoot with actual customer data in GitHub.
If you encounter credentials or real client data in a public repository, restrict affected access and follow the incident process promptly, rotate affected credentials using the provider's actual controls and seek appropriate help; don't paste the secret into chats/issues or assume deleting one commit removes exposure. No secret values belong in this handbook.

## 8. Your ongoing owner routine
During learning: use current handoff, pick one concrete part of BFit, read source and test, ask why the design was chosen, and summarize it in your own words. Maintain optional personal notes privately. Do not treat learning as a required daily chore.
When actively managing: check exceptions and current PR status in the existing daily audit; weekly review meaningful blockers, outstanding decisions, dependencies and owner obligations; monthly review evidence, actual growth/operational load and performance changes where available. No duplicate scheduler. Make pricing, clinical/safety scope, customer obligations, actual access and release decisions deliberately. Let automation prepare, validate and report; don't delegate unlimited permissions or treat a passing test as consent to spend/deploy.
Track your time to understand a change, manual touch points, rework, CI time and actual result. Goal is less effort for equivalent quality, not fewer tests by default. Existing [long-term evolvability protocol](BFIT-APP-ECOSYSTEM-LONG-TERM-EVOLVABILITY.md) requires representative change rehearsals, so future owner instructions must be updated from verified reality rather than ideal architecture.

## 9. How to ask for help without losing ownership
Ask for a short learning explanation: "Show me the authoritative file, what it controls, how the change travels through BFit, and the smallest safe change. Explain any unfamiliar syntax. Show before/after, tests and what could break. Don't merge or touch live settings unless I separately approve." Ask for step-by-step instructions when doing it yourself, or request a draft PR if delegating. Review the actual diff, tests and unresolved risks before approving. You can take over just one area (e.g. guide wording, data reporting or catalog review) while delegating more complex transactions and migration.
This handbook remains a living guide. Update the map, commands and actual examples after final app integration, and whenever an authoritative path, workflow or toolchain changes. The documented exercises are not claimed executed by the owner; no new software installation, credentials or production action required now.

## 10. Verified Batch 2 implementation — December 8, 2026
The isolated optimization candidate is `c85bb4badd1f94983cd8fac736e86a17f1071f14`; the 109-file diagnostic inventory seal is `44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd`. This is not the deployed Hub or actual customer app. Final regression runs on `2815b082de1ecdf50c8d65b25ed4d3410d23e73d`. See the [execution queue](audit/APP-ECOSYSTEM-OPTIMIZATION-QUEUE.json) and [CI coverage inventory](audit/APP-ECOSYSTEM-CI-COVERAGE-2026-12-08.json).

| Owner task | Where to start on the candidate | How to verify |
| --- | --- | --- |
| Update visual standards | `assets/bfit-design.css`, design manifest and existing interaction/navigation/contents styles in the approved website source | `node scripts/sync-bfit-design.mjs --check`; review derived app/offline snapshots, shell role mappings, contrast, accessibility, device/print. App shell derives colors via `technical/native-reliability/local-shell-design.mjs`; no second palette. |
| Rebuild an unchanged app | `technical/native-reliability/local-app-build-contract.json` and `LOCAL-APP-BUILD-CONTRACT.md` | Fresh isolated checkout, four exact named source checkouts, `BFIT_LOCAL_FIRST=1 node technical/native-reliability/run-local-app-build.mjs`; verify seal and all applicable checks. Never replace outputs in place or auto-update hashes. |
| Add or change learning entry | `assembled-reading-builder.mjs` and `local-app-route-contract.mjs` under native-reliability | Explicit reference-only vs education-safety classification; stable path, blob, title, existing journey/visual standards and return intent; regenerate and test route, safety, offline and beginner behavior. Never infer training permission. |
| Change milestone navigation | Existing `assembled-app-shell.mjs` route declaration | Existing route metadata reused by builders; preserve native storage IDs, historic aliases and fragments; run exact route checks and affected state/recovery tests. |
| Inspect repository efficiently | `scripts/maintenance/repository_inventory.py` | Same CLI; bounded Git batch reads now reduce median scan time from 1.803 s to 0.456 s on the matched 910-file fixture. Read-only; unknown references remain review items. |
| Reproduce diagnostic browser tests | `.github/qa-locks/app/package.json` and `package-lock.json` | CI copies into fresh checkout root, runs npm ci with scripts disabled, audit and browser checks. Versions Playwright 1.64.0 and axe-core 4.10.3; do not install these into the user-facing app. Node major and container tag are not immutable pins. |

The visual standard currently lists 30 pages (historical prose referring to 21 is stale). Keep special layout, status and safety meanings. All nine identical byte groups (78,903 raw bytes) include versioned offline copies: keep them until independent closure, cache lifecycle and rollback evidence justify removal. No app speed or device-energy improvement has been proven; 30 matched synthetic timing trials show broadly comparable timings, with Firefox first Learn needing targeted follow-up. The maintenance scanner improvement is measured, not estimated. Preserve actual customer records and commercial obligations; no production settings or provider mutations were performed. The owner should not execute production deployment or storage clearing from these diagnostic instructions.

## 11. Final diagnostic handoff — December 8, 2026
The full regression at `2815b082de1ecdf50c8d65b25ed4d3410d23e73d` passed both jobs (run 48100513677). The stable offline identity follow-up at `a42e2e092541920dbe3a2ac65f27c77dc4f125b3` passed exact local package and overlay parity plus four future-change scenarios (run 48101765477). Local seal remains `44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd`. The source registry in `technical/native-reliability/assembled-reading-builder.mjs` now has six explicit fields: title, path, exact source blob, purpose, stable offline pack ID, dependency profile. Validate with `reading-resource-contract.mjs`; see `READING-RESOURCE-CONTRACT.md`. Never infer an ID from list position or reuse a retired identity. Adding a fictional resource and reordering/renaming required one registry edit and preserved all nine existing packs; disabling retained the prior fixture bytes. Retirement was a blocked-policy rehearsal, not actual deletion or cache upgrade. Full native program changes still require programming, safety, authority and lifecycle qualification. No owner-time benchmark claimed.
See [final closeout](BFIT-ECOSYSTEM-OPTIMIZATION-FINAL-CLOSEOUT-2026-12-08.md) for exact refs, evidence, rollback boundaries and the outstanding manual/production requirements. The owner may review the isolated candidate, not publish it as a customer-ready app. The public main branch is unchanged. Do not clear training records, retire legacy writers or activate real paid/private capability solely because synthetic tests passed.
