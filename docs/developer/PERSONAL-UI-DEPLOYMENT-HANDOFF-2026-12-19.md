**December 19 · Follow-up qualification and fixes (PR #229, commit `d76fd40e75e7a362915030015c295572fc638e88`).** The latest full browser run [50550514621](https://github.com/vtrackstar/bfit/actions/runs/50550514621) passed the Personal package and bounded parser jobs, but exposed two issues: the sealed package contained an older production `personal-records.mjs` validator that rejected the read-only `enginePlan` metadata now attached to Personal program records; and the typed sprint browser test assumed an absolute authority revision instead of accounting for the session-start transaction. The source production validator already contains strict engine-plan validation, so the package builder now synchronizes that validator into the sealed candidate. Snapshot regression tests now accept valid read-only plans and reject plans that claim execution/persistence authority. The sprint test now asserts the expected four-revision delta from its measured pre-session baseline (session start plus three set saves). New exact-head workflow [50553345520](https://github.com/vtrackstar/bfit/actions/runs/50553345520) is running; browser results are not yet available. No merge or production deployment was made. Physical-device acceptance and explicit production release approval remain outstanding.

**December 19 · Latest exact-head qualification readback (PR #229 branch, commit `8cb0ba69e50e6698391d2e9ca84957dfea36c151`).** Foundation run [50548780676](https://github.com/vtrackstar/bfit/actions/runs/50548780676) now passes `personal-core-package` and `bounded-import-parsers`; the sealed Personal and private importer packages were built and retained. `personal-core-ui-audit` and `personal-import-browser-qualification` are still running, so neither browser qualification is yet a pass. This iteration fixed duplicate work-item identifiers in paired/repeated sets and added a regression test; it also aligned the guest UI audit with the live Today/Train/Learn/More navigation and included the intentionally updated offline download page in the package-change allowlist. No merge or production deployment was made. Physical-device acceptance and the explicit production release gate remain outstanding.

**December 19 · Latest exact-head qualification readback (PR #229 branch, commit `5bfdfe627387fe1c22792ca7f7b95259797208fb`).** In foundation run [50547020763](https://github.com/vtrackstar/bfit/actions/runs/50547020763), `personal-core-package` and `bounded-import-parsers` completed successfully and retained the sealed Personal package, private importer package, and guest-source readback artifacts. At the latest readback, `personal-import-browser-qualification` was in progress and `personal-core-ui-audit` was queued; neither is a pass yet. Separately, the mobile Pull-Up safety-acknowledgement smoke-test stabilization commit `67e90cd859bc8544e0b5c39a93233f910871fe34` passed both the BFit coaching regression and BFit site smoke-test workflows ([50546990719](https://github.com/vtrackstar/bfit/actions/runs/50546990719), [50546990722](https://github.com/vtrackstar/bfit/actions/runs/50546990722)). These results do not authorize merge or deployment. Physical-device acceptance and the explicit production release gate remain outstanding.

**December 19 · Offline-download scope.** The training download manager is exposed as a closed-beta feature with explicit verify-before-relying copy. The exact-package browser test exercises the download manager and verifies a saved reading copy, Nutrition diary and My Workouts after offline reload. The separate educational-download pilot remains unlinked. Do not describe offline as broadly certified until physical-device CBT is complete.

**December 19 · Production download surface clarified.** `offline/pilot.html` is explicitly a development-only test page, so the package builder removes its links from Learn, More and the training download manager. The production `install/download.html` remains the supported path and states that the training download includes reading resources. The exact-package offline test now clicks the real Download training action, verifies the sealed cache, opens a saved Mobility reading copy, and verifies Nutrition and My Workouts after disconnect/reload. The pilot file remains unlinked and is not represented as a release feature. CI proof is pending.

**December 19 · Full Personal navigation and workout interactions covered.** The core UI audit now checks Home/Personal/Today/Train/Progress/Learn/More, all nine free training links, Nutrition, training-download and educational-download pages across mobile/tablet/desktop. The manual runner browser journey covers exercise substitution plus reason, two-set logging, rest-timer skip, completion and screen-reader announcement. The exact-package offline test confirms Nutrition diary data, substituted exercise metadata and completed workout history survive disconnect/reload. Latest exact-code foundation run [50547020763](https://github.com/vtrackstar/bfit/actions/runs/50547020763) is queued; documentation-only updates followed that code commit, and no pass is claimed.

**December 19 · Exact Personal offline coverage includes Nutrition.** The offline Playwright test writes a custom food entry, verifies reload persistence, activates the exact package service worker, disconnects the browser and reopens Nutrition to verify the diary and daily summary. It then navigates to My Workouts offline and checks the completed session/history. Localhost-only test patches update the service-worker manifest hashes; no production origin guard is changed in the package. CI proof is pending.

**December 19 · Offline Today dashboard check added.** After the service-worker disconnect/reload test confirms the saved manual workout and completed history, the browser now opens Today while still offline and verifies the progress card and active Today navigation. The offline report includes this additional journey. CI proof is pending.

**December 19 · Release admission uses Personal offline evidence.** The production workflow no longer requires the separate unified-guest offline workflow. It requires the Personal core package and UI audit jobs to pass, and the Personal core workflow to retain its own service-worker offline qualification artifact (`bfit-personal-core-offline`). The exact-main Personal origin-migration contract remains a separate required run. A separate unified-guest host-staging failure due to its own stale parent-seal assertion is not treated as a Personal UI blocker.

**December 19 · Personal offline test is now independent of importer acceptance.** The core UI job runs `personal-core-offline.playwright.mjs` against the sealed Personal package. It creates and completes a manual workout, confirms guest-authority record readback, activates the packaged service worker, disconnects the browser and verifies My Workouts/history and a required shared module load offline. The resulting `bfit-personal-core-offline` report is retained for 14 days and required by the production gate. This is exact-package browser evidence, not a physical-device CBT pass. CI is pending.

**December 19 · Manual builder and Today journey audit.** Corrected the manual movement help to state that this builder is for set-and-rep exercises; running, cycling and distance/time-based activities should use Upload your workout. Added an assertion for that scope boundary. The index-page browser audit now completes fresh local setup in its isolated test browser, verifies the Today progress card and selected navigation at all three viewport sizes, and no longer treats merely loading the welcome gate as a Today UI pass. Also aligned the core package builder's source directory with the directory created by the capture step. CI proof is pending.

**December 19 · Production release qualification tightened.** Before deployment, the manual workflow now verifies the core package and UI audit plus successful unified guest sealed/offline and Personal origin-migration runs, all on the exact current `main` SHA and push event. A passing run on a different commit is not accepted. No production deployment was initiated.

**December 19 · Runner focus coverage expanded.** Focus restoration also covers native and typed exercise substitutions and typed “mark completed as written” actions. The next available result field receives focus, or the workout heading if the session has ended. Core audit assertions cover the redraw paths. Included in draft [PR #229](https://github.com/vtrackstar/bfit/pull/229); exact-head browser proof pending.

**December 19 · Required production admission evidence.** The production workflow requires the exact-main Personal core package/UI audit run (including its Personal-specific service-worker offline browser test and three retained artifacts), plus the exact-main Personal origin-migration contract. It deliberately does not require the separate unified-guest host-staging/offline workflow, which is not the Personal guest beta release target. Both required runs must match the current `main` SHA and push event; deployment also requires a fresh expected Worker version UUID and explicit release confirmation. Advanced importer parser/browser qualification remains separate, while the basic CSV/TSV manual-conversion path is included in core qualification.

**December 19 · Workout runner focus recovery.** Native skip/finish actions and typed result/skip actions now restore focus after the runner re-renders: the next available actual-result field receives focus, or the workout heading when the session has ended. The independent core audit asserts these paths. Included in draft [PR #229](https://github.com/vtrackstar/bfit/pull/229); exact-head browser proof pending.

**December 19 · Production authority transformation.** The current Personal package builder does not ship the diagnostic `common-transaction.fixture.mjs` as the writer. It rewires the approved Personal app callers to `runtime/guest-record-authority.mjs`, packages the semantic snapshot validator, asserts that diagnostic fixture imports are absent from the packaged callers, and rebuilds the offline cohort manifest. Treat this as a verified build invariant once the package job passes; it does not replace exact-package local save/reload, offline, origin and protected-host qualification.

**December 19 · Core package release retention.** The independently built `bfit-personal-core-ui-package` and `bfit-personal-core-ui-audit` artifacts are both retained for 14 days. Its job also syntax-checks the Personal runner and runs the production release-gate contract test. Latest exact-head foundation run [50544986947](https://github.com/vtrackstar/bfit/actions/runs/50544986947) is queued; do not claim qualification until its package and core UI audit jobs complete successfully and screenshots/report are reviewed.

**December 19 · Release workflow and live provider baseline.** Read-only Cloudflare provider readback confirms `bfit-app` Worker version 16 (`52d1651e-7763-4bc8-94bd-70ac0fd1b786`) serves 100% traffic. Existing bindings are `ASSETS`, `BFIT_CUSTOMER_PUBLISHABLE_KEY` and `BFIT_PROXY_SECRET`. Netlify `bfit-connected-qa` requires SSO and is not the public guest release destination. The production workflow had stale hard-coded assumptions for PR #216 and Worker v14; draft [PR #229](https://github.com/vtrackstar/bfit/pull/229) replaces them with exact-main UI package/audit qualification and a required fresh-readback expected-version input. The explicit release confirmation, binding checks, post-deploy verification and rollback remain. No provider mutation or deployment was made.

**December 19 · Importer-independent Personal UI qualification.** Draft [PR #229](https://github.com/vtrackstar/bfit/pull/229) adds a separate `personal-core-package` build that captures/validates the live guest authority and creates the sealed Personal package without waiting for importer parser tests. The core audit consumes this package and runs Today/My Workouts at mobile/tablet/desktop. A mobile functional journey now creates a manual set-and-rep workout, starts it, logs a result, completes it, reloads and checks history. The audit still preserves the separate full importer qualification. Exact-head browser proof is pending.

**December 19 · Manual-builder disclosure.** The My Workouts manual builder is explicitly limited to one set-and-rep session per save, optionally with weight. It does not support distance, pace, jump contacts, throws, timed intervals or isometric holds. The UI now states this beside the workout-type control and associates the explanation accessibly; the core audit asserts the disclosure. Preserve source prescriptions rather than converting unsupported work into reps. Included in draft [PR #229](https://github.com/vtrackstar/bfit/pull/229); browser qualification pending.

**December 19 · Workout runner keyboard focus.** Both native and typed runner headings are now programmatically focusable (`tabIndex=-1`), and starting or resuming a session moves focus to that heading. This improves keyboard context without changing visible layout or trapping focus. The core UI audit asserts the focusable heading and focus helper. Included in draft [PR #229](https://github.com/vtrackstar/bfit/pull/229); latest browser proof is pending.

**December 19 · Audit harness correction.** The first independent core audit run [50543608003](https://github.com/vtrackstar/bfit/actions/runs/50543608003) successfully built and downloaded the sealed Personal package, then failed before inspecting any page because the pre-existing UI audit script had 11 over-escaped regular-expression assertions. Those assertions are corrected in the UI follow-up. Exact rerun [50543896323](https://github.com/vtrackstar/bfit/actions/runs/50543896323) is queued. This failure is not evidence of an app UI defect, and no UI audit pass is claimed yet.

**December 19 · UI accessibility improvement and independent audit.** Draft [PR #229](https://github.com/vtrackstar/bfit/pull/229), stacked on the UI handoff follow-up, adds a dedicated polite screen-reader announcement for workout transitions in both the native and typed runner. It announces exercise name, work-item/movement position and target, plus session completion, without applying `aria-live` to the entire changing workout panel. The UI audit now asserts the live region and both runner announcement call sites. The independent core audit tests Today and My Workouts at mobile/tablet/desktop widths even if importer-specific review tests fail. Exact workflow run [50543815805](https://github.com/vtrackstar/bfit/actions/runs/50543815805) was queued after the UI change; wait for its browser results before accepting it.

**December 19 · Independent Personal core UI audit added.** Draft [PR #229](https://github.com/vtrackstar/bfit/pull/229), stacked on the Personal UI handoff branch, adds a `personal-core` audit scope for Today and My Workouts at mobile, tablet and desktop widths. A separate `personal-core-ui-audit` job consumes the same sealed private package produced by the bounded foundation job, so an importer-specific browser failure no longer suppresses the core Personal UI report/screenshots. The original full audit still includes the importer page and remains in the full browser qualification; no importer acceptance checks were removed. Exact push run [50543608003](https://github.com/vtrackstar/bfit/actions/runs/50543608003) was queued at the first poll; report and screenshots are not yet available. This change does not alter app behavior, records, release gates, staging or production.

# BFIT Personal UI deployment and contractor handoff

**Reviewed:** December 19, 2026  
**Scope:** Guest-only Personal UI deployment preparation and transfer to a new maintainer.  
**Canonical status:** [BFIT-CURRENT-STATE.md](../BFIT-CURRENT-STATE.md). This document is the durable implementation/handoff guide, not a second live status ledger.

## Owner outcome and non-goals

The immediate target is a usable, local-first Personal guest experience that can be tested on the owner's iPhone. This is not the account/cloud, Client/Athlete, Coach/Team, commerce or public multi-user launch.

Keep the current Personal shell and importer entry points in the presentation. The importer should remain discoverable from Train/My Workouts and its upload/review screens should remain intact. Import parsing, source interpretation, conversion and importer-specific UI behavior are a separate workstream; do not remove those screens, hide the entry point, or expand this UI deployment task into parser development. The integration point should remain ready for the importer owner to connect when that work is accepted.

The Personal guest scope includes:
- Today as the workout dashboard, Train opening My Workouts, More for utilities/records and Learn linking to the Hub; Progress remains reachable from the dashboard and More.
- Built-in programs and saved/manual workouts, direct session start, preview, set/work-item result entry, rest/recovery, substitutions, completion and local history.
- Local Nutrition/habit/progress features only where included in the sealed candidate and verified by its manifest.
- Offline install/download behavior and preservation of existing records at the correct app origin.
- No sign-in requirement, cloud sync, Coach/Team activation, paid entitlements or new server-side data authority.

## Active implementation candidate

- Repository: `vtrackstar/bfit`
- Existing integration review: [PR #225](https://github.com/vtrackstar/bfit/pull/225), draft; branch `phase-2/personal-app-ui-refresh-2026-12-18`; last checked parent head `b1fface686b1c92805620c1967df2531b37df5eb`. The earlier duplicate handoff PR #227 is closed unmerged; do not use it as the active review. The isolated runner/documentation follow-up is [PR #228](https://github.com/vtrackstar/bfit/pull/228), draft; branch `handoff/ui-deployment-and-contractor-2026-12-19-v2`; exact head was `59f144f35fa2f2058bcf7cde5078ea5a23741354` at the latest workflow inspection.
- Isolated follow-up: [PR #228](https://github.com/vtrackstar/bfit/pull/228), branch `handoff/ui-deployment-and-contractor-2026-12-19-v2`; created from the latest checked parent head to avoid writing into a branch concurrently used by the importer workstream. Its shared-engine workflow passed 326 assertions with zero failures (run [50509551096](https://github.com/vtrackstar/bfit/actions/runs/50509551096)). This proves the engine regression suite, not the Personal browser runner flow.
- Candidate status: review-only. No merge, staging deployment or production deployment is authorized by this handoff.

## Exact-head evidence observed December 19

At PR #225 head `b1fface686b1c92805620c1967df2531b37df5eb`:
- Passed: BFit unified guest sealed rebuild/offline qualification (run `50509274483`).
- Passed: origin migration contract (run `50509274639`).
- Passed: unified guest integration source checks (run `50509274578`).
- Passed: workout import regression suite (run `50509274589`).
- Passed: public site smoke audit, including public responsive journeys and 5K browser checks (run `50509274501` (in progress at last check)).
- Failed: coaching regression (run `50509274492`), because its Personal browser path stopped at typed workout result validation before the coaching redesign browser suite could run.
- Failed: Personal workout import foundation browser qualification (run `50509274629` (in progress at last check; parser job passed, Personal browser qualification was still installing dependencies)), at the same typed-workout runner validation. The XLSX/DOCX extraction and review-assembly steps before that failure passed.
- The Personal visual/mobile audit, sealed candidate save/reload/offline import checks and WebKit Personal checks had not yet run at the latest check; no Personal visual audit pass is claimed.

The browser diagnostic on PR #228 established the exact contract mismatch: `item.measure` is `reps`, `item.target` is the scalar number `5`, and the entered field is `5`; the Personal UI submits `{value:5,unit:null}`. The shared `quantity()` validator accepted a missing unit or a string unit, but rejected explicit `null`, even though the UI uses `null` to mean no unit. PR #228 now accepts `unit:null` as equivalent to an omitted unit and adds a regression that submits the exact `{value:5,unit:null}` payload. The earlier `{min,max}` range support is retained for range prescriptions but was not the cause of this scalar-rep failure. The browser workflow that produced the diagnostic failed before this latest null-unit fix. On PR #228 code-bearing head `74f0b433b641f36b8ec29fff3a192e8604833cf1`, the technical foundation (run `50510177550`), workout-import regression including the null-unit regression (run `50510177522`), and bounded parser job in import foundation (run `50510177501`) passed. The Personal browser qualification in run `50510177501` remained in progress at the latest poll; coaching regression `50510177567` and backend `50510177563` were also still in progress. Subsequent commits were documentation-only. Treat PR #228 as a targeted fix with passing unit regression, not yet a confirmed browser fix, until Personal browser qualification passes.

## Required release sequence

1. Re-fetch PR #225 and [PR #228](https://github.com/vtrackstar/bfit/pull/228) and their exact heads; do not assume either head is unchanged.
2. Run exact-head CI for the isolated follow-up. Confirm the shared engine tests, Personal browser import/typed runner flow, coaching regression, Personal visual/mobile audit, sealed offline save/reload and relevant WebKit checks all execute and pass. A skipped job is not a pass.
3. Inspect the produced screenshots and report at phone widths and desktop. Confirm the Personal shell, Today/Train navigation, My Workouts, workout preview/runner, result fields, recovery timer, substitutions, history, More and importer presentation. Check keyboard/focus/labels and empty/error states.
4. Verify the candidate package is rebuilt from the intended source pins and has a fresh manifest/seal. Do not reuse an older artifact or seal.
5. Rehearse protected staging using the exact newly sealed artifact and the approved release-preparation pipeline. Verify Access still blocks unauthenticated requests and verify served bytes, routes, offline behavior and origin. Staging evidence is not production admission.
6. Owner performs physical iPhone Safari acceptance: install/add to home screen, first open, existing records, workout completion, reload, offline open, update/reopen and record preservation. Do not clear site data or uninstall during testing.
7. Update the canonical current-state record with exact head, artifact/seal, CI run IDs, screenshots, staging provider readback, owner device result, unresolved gaps and rollback target.
8. Only after those gates, request explicit owner approval for the intended deployment. Production deployment, merge and publication remain separate explicit actions.

## Importer boundary and handoff

The importer owner maintains a separate [Importer deployment handoff](../../technical/workout-import/IMPORTER-DEPLOYMENT-HANDOFF.md). That document owns parser/source-mapping, importer-specific runner diagnosis and importer acceptance. This UI handoff owns the surrounding Personal shell and deployment presentation. Reconcile the two after both are qualified; do not duplicate their status ledgers.

Importer work is deliberately separate. The UI owner should preserve:
- The Train/My Workouts import entry point.
- File selection, upload and review presentation currently represented in the Personal UI.
- Clear review-before-save semantics and the ability to return to My Workouts.
- Stable screen/module boundaries so the importer implementation can connect its accepted actions without redesigning the Personal shell.

Do not infer supported formats or promise import success from this UI handoff. Do not alter parsers, workbook/DOCX/PDF interpreters, source fixtures, conversion rules or importer acceptance tests unless the importer owner explicitly transfers that task. Keep ambiguous source data review-only and do not silently invent prescriptions.

## Contractor start and change protocol

1. Start with [START_HERE.md](../../START_HERE.md), [developer packet](README.md), [technical onboarding map](TECHNICAL-ONBOARDING-MAP.md), [app/data recipes](APP-AND-DATA.md), [release/QA recipes](RELEASE-AND-QA.md), and [continuity/maintenance rules](HANDOFF-AND-MAINTENANCE.md).
2. Read the canonical current state and inspect live PR/head/workflow/provider status. This handoff's run IDs and hashes are dated evidence, not current truth after new commits.
3. Confirm assignment and boundaries with the owner. Preserve guest-only operation, local records, origin, offline behavior, publication guards and importer presentation.
4. Work on a new branch from the exact agreed head. Avoid editing a shared branch while another contributor is using it. Do not change release guards, package seals, live Worker configuration or provider state to make a test green.
5. Add focused tests before changing shared contracts. Run the exact workflows and inspect first meaningful failures. Record skipped jobs as gaps.
6. Update the canonical current state, changelog and the relevant specialty/handoff docs in the same PR. Keep durable instructions here; keep mutable progress only in the canonical current state.
7. Submit a draft PR if any acceptance gate remains open. The owner controls merge, staging/production approval, secrets and provider writes.

## Deployment and rollback boundary

The public Cloudflare Worker is a distinct release surface from GitHub Pages and Netlify QA. PR-branch Workers Builds are build evidence, not deployments. The Access-protected rehearsal Worker is staging, not the public guest target. The Netlify connected-QA site is SSO-protected and is not the public guest release target. The production Worker must not be changed as part of a UI-only handoff.

Before staging or production, locate the current release workflow and verify its pinned candidate seal, source revision, package inventory, Access policy and rollback artifact. Do not copy historical release instructions blindly. Keep publication guards intact. A rollback must use a previously verified compatible artifact and preserve local data; never recommend clearing browser storage as a recovery step.

## Acceptance record template

For each accepted revision, record:
- Branch, PR, exact commit SHA and base SHA.
- Candidate artifact ID, manifest/inventory digest and seal.
- Workflow run IDs and each job's pass/fail/skipped state.
- Personal browser screenshots/report, tested viewport sizes and browser engines.
- Protected staging URL/environment, Access negative test, served-byte verification and provider version.
- Owner iPhone model/iOS/browser and observed install, offline, reload, update and record-preservation outcomes.
- Known limitations, importer handoff status, rollback artifact and explicit owner approval.

No acceptance field may be filled from inference, a previous commit, a green build alone or an unverified screenshot.
