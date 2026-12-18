# Workout importer release readiness

**Current status (December 18, 2026): private integrated Personal-import candidate qualified; production release not approved.** This addendum supersedes older statements below that say the importer, Personal writer, or shared runner are not integrated. Those statements describe an earlier development stage.

## Current integrated Personal workflow

Draft PR [#216](https://github.com/vtrackstar/bfit/pull/216) contains a sealed private Worker package that adds the Personal import screen and My Workouts library to the existing guest app, rewires guest record callers to an independent production-owned local authority, and admits validated Personal program/session-history records without promoting the diagnostic fixture.

The private candidate includes this end-to-end path:

1. Select a supported local file and inspect its source.
2. Review source rows, assign session labels and explicit BFit tracking methods, approve/reject content, and retain held source-only material.
3. Prepare a validated Personal program and explicitly save it to this device.
4. Open the saved program from My Workouts and start a supported session in the shared Personal runner.
5. Record actual reps and, where applicable, load; save each set with revision checks and readback.
6. Reload and resume an unfinished session; complete it and verify saved history.
7. Reopen the app offline and verify Personal program and session-history records remain available.

The exact-head browser qualification exercises the complete CSV-to-runner path, including explicit save, IndexedDB readback, reload/resume, completion, service-worker control, and offline record persistence. Separate parser and browser review qualifications cover XLSX and DOCX structures and review behavior. The daily-column College Jumper fixture is intentionally retained as 56 source-only sessions with zero executable movements until a coach classifies them; no compound prescription is silently converted.

## Current supported import boundary

- **CSV and TSV:** browser upload, review, explicit save, and supported native execution when every movement is explicitly mapped.
- **XLSX:** browser upload and worksheet/source review for supported layouts; ambiguous/complex structures remain held. Parser and review qualification exist, but the complete save-and-run journey is not yet independently qualified across representative XLSX layouts.
- **DOCX:** browser upload and table/paragraph review for supported layouts; ambiguous/free-form content remains held. Parser and review qualification exist, but the complete save-and-run journey is not yet independently qualified across representative DOCX layouts.
- **PDF:** not enabled in the browser importer. Existing PDF extraction and page/line mapping are development/qualification components, not a user-facing import path.
- Running prescriptions, timed holds, intervals, mobility instructions, and other unsupported execution metrics remain source-only or held unless a separately qualified native runner mapping exists.

Do not advertise PDF import as available. Google Sheets files must be exported to XLSX or CSV before import.

## Exact-head automated evidence

PR #216 head `d6cdf9dafe7d1575f34a10f726a5d2466473337c` has the following exact-head evidence:
- Workout importer foundation: [run 50207952461](https://github.com/vtrackstar/bfit/actions/runs/50207952461) — bounded parser and Personal browser qualification both passed.
- Unified guest sealed rebuild/offline qualification: [run 50207952434](https://github.com/vtrackstar/bfit/actions/runs/50207952434) — passed.
- Unified guest source checks: [run 50207952447](https://github.com/vtrackstar/bfit/actions/runs/50207952447) — passed.
- Personal origin migration contract: [run 50207952427](https://github.com/vtrackstar/bfit/actions/runs/50207952427) — passed.
- Coaching regression: [run 50207952405](https://github.com/vtrackstar/bfit/actions/runs/50207952405) — passed.
- Synthetic technical foundation: [run 50207952445](https://github.com/vtrackstar/bfit/actions/runs/50207952445) — passed.
- Synthetic PostgreSQL backend: [run 50207952426](https://github.com/vtrackstar/bfit/actions/runs/50207952426) — passed. Synthetic fixtures are not live customer-account or assignment validation.
- Site smoke/audit: [run 50207952575](https://github.com/vtrackstar/bfit/actions/runs/50207952575) — purpose journeys and first-5K browser jobs passed; broad audit job was still running at the time of this update.
- Production deployment workflow: [run 50207952454](https://github.com/vtrackstar/bfit/actions/runs/50207952454) — skipped as required for pull-request events.
- The separate rehearsal Worker is active on version `c15770ba-eae5-4971-881f-95033a45486a` at 100% traffic. Rehearsal URL: https://bfit-host-rehearsal.trainwithbfit.workers.dev/bfit/app/app/index.html. The URL is not password-protected; noindex is not access control.
- Cloudflare provider readback confirms the public `bfit-app` Worker remains on version `e332d613-0f39-4277-9417-c56dd062e40a` at 100% traffic. The importer PR has not changed the public deployment.

## Remaining release gates

1. Complete owner-controlled representative XLSX/DOCX reconciliation and expand full import-to-save-to-run browser coverage for the supported real-world layouts.
2. Run the documented physical-iPhone acceptance on the private rehearsal app: install/Add to Home Screen, launch offline, import, review, save, reopen, execute/log, and verify records persist without accounts or cloud sync.
3. Resolve any device findings, rerun exact-head qualification, and verify the rehearsal package and offline cohort.
4. Obtain explicit owner release approval and satisfy the protected production workflow confirmations `IPHONE-BETA-ACCEPTED` and `DEPLOY-BFIT-GUEST-BETA`.
5. Only then consider production deployment. No merge, production deploy, account activation, cloud sync, paid entitlement, or Coach/Team activation is authorized by passing automated tests.

The detailed historical assessment and earlier parser-stage notes below are retained for provenance; where they conflict with this current addendum, this addendum and the exact PR/provider evidence take precedence.


## What is currently qualified

- The browser intake path can inspect local CSV/TSV, XLSX and DOCX files and preserve source text and coordinates for human review.
- Specialized XLSX adapters cover a two-table Training Plan, a daily-column schedule, a weekly-calendar schedule, and common six/seven-day weekly grids.
- Wide DOCX tables remain source-only when the layout does not support safe session mapping.
- Review and approval controls require explicit user decisions. Unsupported or ambiguous content remains held.
- The private package candidate is rebuilt from a hash-checked capture of the current guest package.
- A separate `BFit Personal import host staging (no deployment)` workflow now consumes the exact successful main-branch private package artifact, verifies its seal and release flags, and rehearses every hosted asset through a local Wrangler Worker. It is a local dry-run/runtime check only; it does not upload or deploy a Worker. The staging rehearsal also runs a Chromium interaction smoke against the Worker-hosted import, program-library and encrypted backup pages, including backup download/unlock and no-source-write checks under the host CSP.
- Candidate UI source is stored under `.github/bfit-private-app/` and `.github/bfit-private-migration-app/` because the current GitHub Pages root artifact excludes `.github`. This prevents the import/program/backup pages from being published on the site; it does not make source code secret from visitors to the public GitHub repository. Browser qualification covers Chromium and WebKit, mobile-width layout, explicit save flows in the candidate, IndexedDB reload and offline reopening.
- Parser and browser qualification use synthetic/de-identified fixtures. They are not proof that every owner-supplied workbook has been reconciled cell-for-cell in the browser.

## Private owner-file structural preflight

A local-only structural scan was run against the owner-held XLSX samples; no source workbook, athlete name, worksheet name, prescription text or cell value was copied into this repository.

- One four-worksheet workbook has four unique ordered weekday-header candidates. It contains five merged ranges across two worksheets, so the browser acceptance must verify that merged events remain single events with source-range provenance.
- One 17-worksheet workbook has six unique ordered weekday-header candidates and no ambiguous multiple-header worksheets. It contains 1,712 non-empty cells. Its ZIP archive is 1,992,588 bytes and expands to 7,279,011 bytes; the largest XML entry is 538,793 bytes.
- The latter workbook was only 7,412 bytes below the former 2,000,000-byte archive cap. XLSX intake is now capped at 2,500,000 bytes, while retaining a 2,000,000-byte per-entry cap, a 10,000,000-byte total-expanded cap, a 4,000,000-byte XML cap and a 50,000-cell workbook cap. The browser qualification asserts these limits together.
- Two other multi-sheet workbooks do not match the simple weekday-grid profile and remain outside this adapter's supported scope; they require their own conservative adapters or must remain held.

This is a private structural preflight, not browser acceptance. It does not prove cached formula values, hidden content, blank cells, date interpretation, merged-cell behavior or the final review UI against the original workbook bytes.

## Recreational-running DOCX adapter candidate — December 17, 2026

- A separate review-only adapter now maps synthetic DOCX table fixtures into recreational-running events. It preserves run type, distance/unit, duration/unit, pace/unit, effort, intervals, repetitions, work/recovery wording, warm-up/cool-down, cross-training, mobility, notes, and source-cell coordinates without translating them into lifting sets/reps.
- Explicit numeric distance and duration are normalized only when the corresponding unit is present. Pace and effort remain separate source fields. Ambiguous or incomplete rows are marked HOLD; unknown content is not guessed.
- Synthetic tests cover easy and long runs, interval wording, mixed distance units, rest days, independent pace/effort fields, incomplete prescriptions, and the absence of strength-specific execution fields.
- This is a parser candidate only. It does not authorize save or execution. Owner-held source documents remain private and require a separate local reconciliation before any broader claim of support.
- The recreational-running adapter now has a browser DOCX bridge and a dedicated review-only mode in the private import screen. The mode displays running-specific fields and original source cells on a mobile-width layout; the prepare/save actions are disabled for this mode. The adapter, bridge and UI are included in the private offline package candidate. Dedicated synthetic parser, bridge and browser UI tests run in Chromium and WebKit. This is still not a production Personal record contract, native run-session runner, or Progress integration.
- Additional safeguards hold unmapped source columns and complex table cells, and interpret a negative rest flag as a scheduled run rather than a rest day. Unknown source wording remains visible with provenance and requires human review.


## Why this is not deployable yet

1. **No production import route.** The import page and modules are included in a private candidate artifact only. The live guest app does not expose the importer.
2. **No production-native program writer.** The live guest snapshot has a strict allowlist for existing guide records. Imported-program records are not yet admitted into that production authority.
3. **No shared production runner for imported plans.** The current app has guide-specific controllers. A review-only candidate or a successful parser test does not authorize imported workouts to run.
4. **No release admission.** The package builder explicitly writes `releaseAdmission: false` and `deploy: false`. The import qualification workflow builds and retains a short-lived private artifact; it does not deploy.
5. **Real-file acceptance remains incomplete.** Representative fixtures exercise the browser flow. Before launch, each supported source layout needs a private, owner-controlled reconciliation against the actual source workbook/document, including blank cells, merged ranges, formulas/cached values, hidden content and sheet selection.
6. **Device acceptance remains outstanding.** The browser matrix is not a substitute for testing local file selection, storage, offline behavior and recovery on physical iOS and Android devices.

## Required gates before a public release

- [ ] Reconcile the selected worksheet and every imported row/cell against the actual owner source files in a private test session. Do not upload source files or athlete prescriptions to this public repository.
- [ ] Confirm that merged cells remain one event with their original range and covered weekdays; do not fan one merged event out into duplicate day entries.
- [ ] Complete a production-native program/session contract that preserves movement metric, side basis, load basis, rest, role, notes, equipment, phase/week/day and source provenance. Unsupported combinations must remain held.
- [ ] Extend the existing local snapshot authority, schema validation, archive/export and progress read model together. Preserve existing guide, safety and nutrition records; do not create a parallel history database.
- [ ] Qualify explicit save, revision conflict, reload, backup/export, recovery and deletion behavior against the production authority.
- [ ] Integrate the imported-program library with one production runner. Confirm that source-only notes cannot become executable movements.
- [ ] Add a separate staging host/path and deployment workflow. Keep it isolated from the live guest Worker and use a private access boundary for owner testing.
- [ ] Run desktop Chromium/WebKit plus physical iOS Safari and Android Chrome checks, including offline reopening and existing-record preservation.
- [ ] Set release admission only after all gates pass; capture the exact package seal and a rollback target. Deploy only after explicit release approval.

## Deployment boundary

The current importer branch is draft-only. Its CI package artifact is a test candidate, not a release artifact. No importer code has been merged into the public guest app and no importer deployment has been performed. Do not change the live `bfit-app` Worker as part of parser development.

## Privacy boundary

The repository is public. Commit only synthetic/de-identified fixtures, parser code and technical documentation. Never commit owner workbooks, athlete names, client notes, individual prescriptions or exported source data. Keep real-file reconciliation local or in a private, access-controlled test environment.

## Latest qualification and deployment readback — December 17, 2026

- The importer workflow run [49990325414](https://github.com/vtrackstar/bfit/actions/runs/49990325414) completed successfully on code commit `c9add1014bd2e2faa1e390e1064aace13e32d38f`. Both jobs passed: bounded parser/package qualification and browser qualification. The browser job completed Chromium intake/review/save-reload/offline checks, WebKit XLSX/DOCX extraction, mobile-width review/approval, and WebKit IndexedDB save/reload/offline checks.
- The docs-only branch head is `334c04ead218306eb22f8d87d21c5c76bdb2f8fc`. Its exact-head workflow set [49990446009](https://github.com/vtrackstar/bfit/actions/runs/49990446009) (import foundation), [49990446057](https://github.com/vtrackstar/bfit/actions/runs/49990446057) (technical foundation), [49990446041](https://github.com/vtrackstar/bfit/actions/runs/49990446041) (synthetic PostgreSQL backend), and [49990446082](https://github.com/vtrackstar/bfit/actions/runs/49990446082) (coaching regression) all completed successfully. The education-release boundary workflow was skipped as expected.
- A read-only Cloudflare API check after the branch update found the active `bfit-app` deployment still at its December 15 deployment/version (100% traffic), and `bfit-host-rehearsal` likewise remained at its December 15 deployment/version (100% traffic). The PR also received Cloudflare Workers build-bot comments reporting successful builds labelled `production`. The API readback showed no newer active Worker deployment/version or traffic shift, but the build logs were not inspected; do not treat the bot comments as proof that no deployment-side build action occurred. Keep importer development isolated and verify the build configuration/logs before relying on branch-only publication safeguards.
- PR #196 remains open and draft. The current head includes documentation only after the tested code commit; the tested code commit is its direct parent. No importer code is merged or routed from the public app.

These checks qualify the synthetic candidate and CI environment only. They do not close owner-file browser reconciliation, production-native Personal authority/runner integration, physical-device acceptance, or release admission.

## Recreational running adapter requirements and scope

The recreational-running DOCX adapter is now implemented as a separate, review-only path. The requirements below remain the acceptance boundary for future expansion. It must not be forced through the strength-and-conditioning assumptions used by the existing lifting-oriented parser and runner candidate.

The running adapter should preserve the source plan first, then require explicit review for the fields actually present. Candidate concepts to investigate against the original document include:
- run type and intent (easy, long, recovery, workout, race, or other source wording);
- distance and unit, duration, pace and unit, and effort cues as separate fields;
- interval/repetition structure, work and recovery segments, and warm-up/cool-down where stated;
- weekly frequency, rest days, and progression across weeks;
- optional cross-training or mobility notes without converting them into runs.

Do not invent missing mileage, pace, duration, interval recovery, or training zones. Do not convert pace into speed or distance into time unless the source explicitly supports the conversion and the user approves the interpretation. Preserve original wording and units beside any normalized value. Unknown or ambiguous prescriptions remain review-only/HOLD rather than being mapped to lifting sets/reps or the current repetition-only runner.

Acceptance must include a recreational-runner review flow and realistic synthetic fixtures for easy/long runs, interval sessions, mixed units, rest days, and incomplete prescriptions. It must also test that no lifting-specific load, sets/reps, or strength-session assumptions leak into the running record. The actual owner-held DOCX remains private and must be tested locally against original bytes; never commit it or send it to public CI.


## Follow-up verification — December 17, 2026

- The dedicated recreational-running adapter and browser bridge are present in the branch and included in the private offline package inventory. The private import screen now exposes a selectable recreational-running DOCX review mode, displays the parsed running fields and source cells, and disables prepare/save actions. It is still not a production feature.
- The adapter preserves running-specific source concepts and keeps the draft review-only. It does not grant local save or execution authority. The existing native runner candidate is still repetition-based, so timed/distance running sessions cannot be started safely through it.
- A code review found an error path when a running table contains an unmapped source column: the row-level issue list was referenced before initialization. This has been corrected, and a regression test now requires the row to be held while retaining the source column, rather than crashing the entire document. The follow-up exact-head CI run must pass before this fix is considered qualified.
- The importer workflow on commit `19dc253c0fc0da99807eb8d10d650b7fb03dc81f` completed successfully. Both bounded parser/package and browser qualification jobs passed, including Chromium and WebKit browser suites. This result predates the unmapped-column fix.
- Cloudflare read-only API readback after the PR bot notices still shows the active `bfit-app` deployment on version 14 created December 15, 2026, with 100% traffic; `bfit-host-rehearsal` remains on version 10 from December 15, with 100% traffic. No newer active deployment/version or traffic shift is present in the returned deployment history. The PR received successful-build bot comments labelled `production`; the build logs were inspected: both triggers were named `Deploy non-production branches`, and both ran only an explicit no-deploy echo command. These were successful no-op build jobs, not Worker deployments. Do not merge or deploy this branch. Inspect the referenced Cloudflare build logs/configuration before relying on branch-only publication safeguards.
- The latest candidate remains private/review-only. No PR merge, Worker mutation, traffic shift, or production release was performed as part of this verification.


### Owner-file structure check — private, no source text committed

A structural inspection of the owner-held recreational-runner DOCX confirmed that it is a weekday-column weekly calendar with a separate schedule-summary row and week-labelled detail row. The day cells contain mixed AM/PM activities rather than a simple running-only table. The importer now has a dedicated calendar path that splits explicit AM/PM blocks, preserves each original cell and schedule summary, and labels running, rest and other activities separately. It does not translate strength content into running prescriptions or infer missing running targets. This structural check is not a full content reconciliation or permission to save/run the imported plan.


### Running record design boundary

A separate Personal recreational-running record contract has been documented in `PERSONAL-RUNNING-RECORD-CONTRACT.md`. It is design-only and intentionally does not add a live record type or writer. It separates planned running prescriptions from completed run history and specifies independent distance, duration, pace, effort and interval semantics. The current repetition-based runner cannot execute these metrics; production integration must extend the existing Personal authority and runner rather than introducing a parallel runner or history store.


## Current public guest package reconciliation — December 17, 2026

A sealed read-only capture of the public Worker guest package was successfully created and validated against its published inventory and per-file hashes. Inspection of that exact package confirms that the visible unified training dashboard currently reads through `runtime/common-transaction.fixture.mjs`, whose own source labels it a generated private write candidate and diagnostic fixture, not a production database or migration; its admission contract keeps `releaseAdmission:false`. The snapshot allowlist does not include generic Personal imported-program or session-history records. Other guide progress is still split across guide-specific `localStorage` keys and fixture-backed records, with display preferences in a separate IndexedDB database. This is not a production Personal program store or a universal workout runner.

This finding is now an explicit integration blocker. Do not widen the fixture allowlist, save imported programs into it, or add a parallel history store. The production-admitted Personal authority, versioned program/session-history records, supported native runner and Progress projection must be established together, with compatibility tests for existing guide history, safety, nutrition and offline behavior. The current importer remains review-only. The capture is source inspection only and does not establish production write admission or user-record migration safety.


## Exact-head qualification and deployment readback — December 17, 2026

The current importer branch head `b0ce6eddf8c21045467cac1d1c7f4f362733aecf` has completed the previously pending automated qualification gates:

- Import foundation run [50097172418](https://github.com/vtrackstar/bfit/actions/runs/50097172418): bounded parser/package job and Chromium/WebKit browser qualification both passed. The browser job completed the dedicated recreational-running DOCX review UI in both engines, in addition to XLSX/DOCX intake, approval, candidate save/reload/offline, compressed extraction and mobile-width checks.
- Coaching regression run [50097172276](https://github.com/vtrackstar/bfit/actions/runs/50097172276): passed, including browser extraction/import and the coaching redesign Playwright suite.
- Cloudflare build notices for `bfit-app` and `bfit-host-rehearsal` referenced this commit. Their actual build logs were inspected: each executed only the configured echo command, `BFit pull-request preview intentionally disabled; no deployment performed`. These were successful no-op build jobs, not Worker deployments.
- Read-only Cloudflare deployment histories still show the active `bfit-app` and `bfit-host-rehearsal` deployments created December 15, 2026, each at 100% traffic. No new Worker version, deployment or traffic shift resulted from this PR head.

This closes the automated synthetic parser, browser and coaching qualification gates for the private review-only candidate. It does **not** close the production Personal integration blocker described above. The live guest package still lacks a verified generic Personal program/session-history authority and a shared native runner/Progress projection. Owner-file browser reconciliation, production-native integration, physical-device acceptance, protected staging and release admission remain outstanding. The importer remains private/review-only; no merge, release admission, production deployment or traffic shift is authorized or performed.


## Guided Create Your Own Workout added to launch plan — December 17, 2026

Product direction is approved for the guest-first Personal experience. The full UX, copy/terminology audit, architecture constraints and acceptance criteria are recorded in [GUIDED-WORKOUT-CREATOR-SPEC.md](./GUIDED-WORKOUT-CREATOR-SPEC.md).

The guided entry asks **“What kind of workout do you want to make?”** and offers Strength, Running, Speed & power, Conditioning, Mobility and Mixed workout. The choice adapts the visible fields; advanced controls stay under More options. A separate distinction keeps a single workout/template simple and prevents it from being confused with a multi-week Training plan.

The launch experience should provide three entry paths: Import a workout, Create a workout and Start an empty workout. All three must converge on the same production Personal program model, runner and history. The builder must support custom exercises, ordering, supersets/circuits, drafts, previous performance and reusable templates. During-session changes must clearly distinguish “Just this workout,” “Update saved workout” and “Save as a new workout.”

### Language audit decisions

- Use plain, action-led prompts and visible units; explain training terms when needed.
- Prefer “weight” and “reps” in the beginner path; reserve “load,” RPE/RIR, tempo and percentage for optional advanced controls.
- Distinguish workout (one session), saved workout (reusable template) and training plan (multiple scheduled workouts).
- Do not use jargon-heavy or vague labels where a concrete action is possible.
- Do not claim cloud sync or cross-device backup in the guest-only launch.
- Clearly disclose when a prescription can be saved but its execution handler is not yet available.

### Scope and release sequencing

This is approved product direction and launch-plan scope, **not an implemented feature or a release gate already passed**. It follows the importer qualification and the production Personal authority/runner/Progress work. Implement one complete strength workflow first, then enable other modality-specific execution only after their handlers are qualified. Add multi-workout plan creation after the single-workout experience is stable. Coach/Team, accounts and cloud sync remain outside the guest-only launch unless separately approved.

The existing production Personal authority blocker remains unchanged. Do not route the builder into the diagnostic fixture, widen its allowlist as a shortcut, or introduce a parallel workout/history store. Preserve existing guest guide, nutrition and safety records. No merge, release admission or deployment is authorized by this product decision.


## Exact-head browser and parser qualification — December 17, 2026 (run 50100893257)

The current pull-request head `85a372deee7fc5edf52cb04f8fbba45b04f3d538` completed the import foundation workflow [50100893257](https://github.com/vtrackstar/bfit/actions/runs/50100893257):

- The bounded parser/package job passed, including CSV/TSV, XLSX, DOCX, PDF candidate pipelines, Personal program/session-history contract candidates, local-authority adapter candidate, review controls, schedule adapters, and sealed private package construction.
- The browser qualification job passed in Chromium and WebKit, including XLSX/DOCX layouts, review/approval, candidate IndexedDB save/reload/offline checks, mobile-width review, and recreational-running DOCX review UI in both engines.
- The same head's synthetic technical foundation workflow [50100893343](https://github.com/vtrackstar/bfit/actions/runs/50100893343) and synthetic PostgreSQL backend workflow [50100893258](https://github.com/vtrackstar/bfit/actions/runs/50100893258) passed. Coaching regression [50100893326](https://github.com/vtrackstar/bfit/actions/runs/50100893326) passed. The education release-boundary workflow was skipped as configured.

This closes the current automated synthetic importer/parser/browser qualification for the review-only candidate. It does **not** close the production Personal authority, native runner, Progress projection, owner-workbook reconciliation, physical-device acceptance, staging, or release-admission gates described above. The browser save/reload checks exercise the sealed candidate fixture, not the live guest production authority. No merge, production deployment, release admission, or traffic shift is authorized or implied.


## Current-host Personal backup and future-origin migration — December 17, 2026

- A separate migration PR adds a portable, versioned Personal backup envelope with browser-native SHA-256 integrity checks, stable record identities, duplicate-safe planning and explicit conflict holds.
- The sealed current guest package was inspected read-only. The observed legacy store includes guide/safety/nutrition rows in the guest authority snapshot, plus display preferences, local recovery drafts and offline-cohort metadata. The export adapter reads only known keys and stores; unknown BFIT keys, databases, stores, unreadable values or unsupported structured-clone values stop the export.
- A private candidate backup page is linked from the guest More screen. It creates a passphrase-protected file using PBKDF2-SHA-256 and AES-256-GCM, and provides a read-only unlock/integrity verification step. The passphrase is not stored.
- This is a backup/verification path only. It does not import records into a new authority, change the live app, or replace the production-authority work below. The original browser records remain untouched.
- The package remains releaseAdmission=false and deploy=false. Browser and synthetic CI checks do not replace owner-profile reconciliation or physical-device acceptance.

Before enabling this path publicly, qualify the exact backup page against a real owner browser profile on physical iOS Safari and Android Chrome. Confirm all current records are included, the encrypted file downloads and unlocks, a wrong passphrase fails closed, and no source records or revisions change. Then implement the destination-side import against the production Personal authority with verified pre-import backup, atomic revision-checked commit, restore and post-import reconciliation. Do not use the diagnostic fixture as the destination writer.

## Latest exact-head qualification — 2026-12-17

- Corrected candidate head: `a1ff182b92ad313b9413563bcc8f7c50e4a1af36`.
- Workflow run: `50114044846` — bounded parser/package job and browser qualification both completed successfully.
- Browser qualification passed in Chromium and WebKit, including XLSX/DOCX review, 390px import-review layout, explicit candidate save/readback, Personal library/runner resume, set history, service-worker offline reopen, recreational-running review, and encrypted backup export/unlock/integrity verification.
- A separate 390px overflow assertion was then added to the backup page browser test in commit b8aa9699bac00e901aa781a742e1b03883e8c590; its fresh Chromium/WebKit run is pending.
- The backup filename assertion was corrected in a test-only change; the generated filename was already correct.
- Other exact-head checks passed: Personal origin migration contract (`50114044759`), technical foundation (`50114044874`), synthetic backend (`50114044902`), and coaching regression (`50114044838`).
- These results qualify the private candidate and test fixtures only. They do not admit the diagnostic transaction fixture as production storage, prove integration with the deployed user's existing guide histories or unified Progress, qualify restore/rollback, or authorize merge/deployment.
- Release remains blocked pending production-owned authority and validators, legacy compatibility reconciliation, unified Progress projection, and real-device acceptance.



## Latest migration and backup browser qualification — December 17, 2026

- Exact code head: `b8aa9699bac00e901aa781a742e1b03883e8c590`.
- Importer/parser and browser qualification workflow `50114335531`: both jobs passed. Chromium and WebKit passed the encrypted backup page at 390px, including inventory, user-tapped download, AES-GCM unlock, wrong-passphrase rejection, integrity verification, cross-origin identification, unknown-key hold, and assertions that localStorage and all seeded IndexedDB records remain unchanged.
- Personal origin migration contract workflow `50114335438`: passed, including strict envelope validation, deduplication/conflict planning, backup-before-atomic-commit contract, encrypted backup round-trip, earlier 12-character backup decryption compatibility, and forward-only schema migration tests.
- Exact-head synthetic backend `50114335419`, technical foundation `50114335673`, and coaching regression `50114335476`: passed.
- These checks qualify the private candidate and synthetic browser profiles only. They do not qualify the production Personal authority, destination-side import/restore, real owner profile reconciliation, or physical iOS/Android file handling. No merge, release admission, production deployment or traffic shift was performed.


## Captured guest authority audit — December 17, 2026

A fresh CI source-capture artifact was inspected after the browser qualification. The source-level findings and storage map are recorded in [Captured Guest Personal Authority Audit](../personal-migration/CAPTURED-GUEST-AUTHORITY-AUDIT.md). In short, the candidate's dashboard reads a revisioned, guide-specific snapshot through a diagnostic fixture boundary; its training focus database is preferences-only; and the importer private transform does not establish production Personal storage. Both captured admission manifests retain `releaseAdmission: false`.

- Latest code head: `36446103227d7057423b6f166384de96b592155e`.
- Exact-head workflow run [50116060696](https://github.com/vtrackstar/bfit/actions/runs/50116060696) (import foundation) completed successfully, including Chromium and WebKit browser qualification for source layouts, review/approval, save/reload/offline, running-specific review, mobile width, and encrypted backup export.
- Exact-head workflow run [50116060724](https://github.com/vtrackstar/bfit/actions/runs/50116060724) (Personal migration contract) passed.
- The same exact-head suite [50116072433](https://github.com/vtrackstar/bfit/actions/runs/50116072433) (technical foundation), [50116072639](https://github.com/vtrackstar/bfit/actions/runs/50116072639) (synthetic PostgreSQL backend), and [50116072453](https://github.com/vtrackstar/bfit/actions/runs/50116072453) (coaching regression) also passed.
- No merge, deployment, Worker mutation, DNS change, or production-record write was performed. These green checks qualify private candidate behavior only; production admission and physical-device acceptance remain outstanding.

- A captured-source contract test now runs both before and after the private importer transform. It verifies the complete package inventory, both non-release admission flags, acceptance of the captured empty guide seed and all nine legacy guide row families plus safety, receipt and valid nutrition rows, rejection of both proposed Personal collection keys by the captured fixture validator, and the guide-specific/read-only dashboard boundary. The post-transform check proves the private candidate builder leaves the captured source tree unchanged and verifies the private candidate inventory seal plus disabled release/deploy/account/paid-entitlement flags.

- The guide-history compatibility inventory is documented in [Legacy Guide History Compatibility Matrix](../personal-migration/LEGACY-HISTORY-COMPATIBILITY-MATRIX.md). It keeps the nine existing guide families distinct and defines no-loss requirements before any family is converted into Personal attempts.


## Launch-path correction — December 18, 2026

The owner clarified that a remote rehearsal deployment is not needed yet. The host workflow has therefore been changed in commit `0387615c86923cd7fc34428801e67e3fbdd85c78` to retain only sealed-package verification, local Wrangler dry-run/runtime checks, and private artifact retention. It no longer deploys or remotely verifies a rehearsal Worker. The earlier isolated rehearsal deployment remains separate and is not part of the required launch path; no further deployment to it is intended. Production remains unchanged. Continue with exact-head automated qualification and production-readiness work; production release still requires the owner-controlled device acceptance and explicit release authorization.
