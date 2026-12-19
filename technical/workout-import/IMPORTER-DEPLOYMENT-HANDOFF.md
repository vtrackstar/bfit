# BFIT importer deployment handoff

Last reconciled: 2026-12-19 17:10 UTC  
Repository: `vtrackstar/bfit`  
Active PR: [#225](https://github.com/vtrackstar/bfit/pull/225)  
Branch: `phase-2/personal-app-ui-refresh-2026-12-18`

## Purpose and requested outcome

Deliver a usable private/personal importer beta that can take real coach-authored training files, preserve their meaning and provenance, save an explicitly reviewed program into Personal, and run/log/resume it through the same shared workout engine used by other workout types. The near-term target discussed with the owner is personal use on Monday, December 21, 2026, with a friend as an additional tester. This is a target, not a promise or a release approval.

This work is importer and workout-engine scope. The separate main UI workstream is preparing the broader app presentation. Once the importer lifecycle is qualified, reconcile importer-specific presentation with that shared UI implementation; do not build a second, competing design system.

## Current repository state

- PR #225 remains open, draft, unmerged, and not a production release. Production has not been changed.
- Current candidate head when this handoff was updated: `9b133e3813423ac3fa247fc46ae9d7dcb591a41a`. Always fetch the live PR head and exact-head workflow runs before acting.
- The importer supports CSV/TSV, XLSX, and DOCX browser intake. Specialized workbook interpreters preserve source structure and provenance; unsupported or ambiguous content remains in review rather than being guessed.
- The reviewed importer candidate saves into Personal and starts the same typed workout runner used by the shared engine. The manual one-workout builder and import path converge on the same Personal library and runner.
- The private package builder now explicitly syncs the production Personal record validator into the sealed package. That was necessary because the packaged guest snapshot validator imports the production validator, while the package previously included only the candidate Personal validator.
- The production Personal validator is self-contained and imports no candidate execution modules. It validates the review-only engine-plan structure and typed history shape; result-to-prescription checks remain in the shared runner before persistence.
- The main UI integration is being tested in the packaged Personal app, including the athlete-first shell, mobile import review, WebKit flows, and responsive/accessibility audit. Keep using those shared app patterns; do not create a parallel importer design system.
- Source-workbook coverage is documented in [SOURCE-WORKBOOK-COVERAGE.md](SOURCE-WORKBOOK-COVERAGE.md).

## Latest qualification evidence

Passed on the current candidate line:
- BFIT Workout Import Regression Tests (run `50515417866` push; `50515424095` pull request)
- BFit Personal origin migration contract (run `50515424050`)
- BFit unified guest integration source checks (run `50515424048`)
- Technical foundation (synthetic) (run `50515424053`)
- The bounded-import-parsers job, including the production guest source capture check, passed in the latest importer foundation run.

The coaching regression, sealed guest rebuild/offline qualification, site smoke, and the full importer browser qualification are still being checked against the exact candidate head. Do not mark the importer ready based only on the parser subjob or source checks.

The sealed browser run reached actual save, typed workout history, and partial completion. It exposed two real issues and one test assertion mismatch. First, the packaged guest authority was still using the old production Personal validator; the private package builder now explicitly syncs the self-contained production validator. Second, the early-finish review created the `Not completed` section but failed to append it to the review DOM; fixed in `.github/bfit-private-app/programs.mjs` at `9b133e3`. The confirmation button is intentionally inside a collapsed `details` disclosure, so the test checks that it is hidden until expanded rather than asserting it is absent from the DOM. The partial-completion test now also verifies that both remaining movement IDs are retained in saved history. Exact-head push run `50516171575` and pull-request run `50516176668` are still running; the bounded-import-parsers subjob has passed, while the browser qualification is installing its verified dependencies.

## Immediate work order

1. Fetch PR #225's current head and exact-head workflow runs. Do not rely on historical run IDs or old head SHAs.
2. Verify the sealed import journey end to end:
   - CSV review and explicit save into Personal;
   - saved-program readback through the production guest authority;
   - start the shared runner, record typed strength results, and reach sprint work in a mixed workout;
   - verify typed history, revision/readback, and resume of an unfinished session;
   - verify skip, early finish, substitution, and history behavior.
3. Confirm the packaged production Personal validator is present in the offline cohort and the Personal runner remains usable after disconnected reload.
4. Confirm real coach workbook profiles remain correctly reviewed, grouped, and preserved. Do not infer missing session labels, prescriptions, rests, loads, or athlete identity.
5. Complete Chromium and WebKit browser qualification, including mobile-width review, backup export, and the packaged UI accessibility/responsive audit.
6. Reconcile any remaining importer-specific presentation with the main UI workstream only after functional behavior is stable. Re-run importer browser tests after visual integration.
7. Perform physical-device acceptance: install/open the intended PWA origin, import a representative file, save, start, record, resume, and inspect history. Automation alone does not prove iPhone behavior.
8. Update this handoff, source coverage, current-state log, and changelog with exact commit/run evidence.
9. Obtain explicit approval before merge or production deployment.

## Architecture and safety boundaries

- One canonical workout engine should serve strength, sprint, jump/plyometric, isometric, mobility, conditioning, circuit, throw, skill, agility, and other supported work.
- Spreadsheet, manual builder, and Coach Mode should converge on the same canonical workout representation.
- Preserve phase/week/day/session identity, AM/PM separation, source row/cell provenance, exercise order, supersets/pairing groups, roles, categories, prescriptions, per-set details, units, load basis, rest, tempo, effort/intensity, sprint protocol segments, contacts, holds, conditioning, mobility, cues, purpose, and unknown coach-authored fields.
- Human approval of source rows, explicit local save, and starting execution are separate actions. Never treat one as implicit authorization for the next.
- Do not guess when a source field is ambiguous. Keep it visible with provenance and block executable mapping until resolved.
- Preserve existing Personal records. Do not replace, reset, or migrate user records without explicit approved migration behavior and regression coverage.
- The offline artifact must be qualified against the same functional behavior, not just static asset availability.
- Do not merge PR #225, publish a new release, change the production Worker, or activate accounts/cloud sync/Coach/Team without explicit owner authorization.

## Main UI workstream coordination

The main UI workstream is preparing the broader BFIT presentation. Its owner can continue:
- refining global navigation, visual hierarchy, responsive behavior, and app-wide patterns;
- preparing shared UI tokens/components and documenting importer screen placement;
- identifying the intended importer entry point and common review/save/error states;
- avoiding changes to importer parsing, canonical data contracts, or execution semantics until this workstream supplies a stable integration point.

When importer functionality is qualified, the integration owner should compare the current importer screens with the main UI branch/commits, reuse the established app patterns, and avoid duplicating screens or changing behavior. Record the exact commits/files reconciled and run the importer browser tests again after the visual integration.

## Handoff checklist for the next developer/agent

- [ ] Read this document and [SOURCE-WORKBOOK-COVERAGE.md](SOURCE-WORKBOOK-COVERAGE.md).
- [ ] Read [BFIT-CURRENT-STATE.md](../../docs/BFIT-CURRENT-STATE.md) and the applicable architecture decision records before any release action.
- [ ] Fetch PR #225's current head SHA and verify its CI; do not assume the SHA above is still current.
- [ ] Verify packaged Personal record validation and typed history save/readback on the exact PR head.
- [ ] Demonstrate import → review → explicit save → start → actual result → persisted history → resume.
- [ ] Confirm mixed strength/sprint execution and real workbook layouts.
- [ ] Confirm offline qualification and physical-device acceptance.
- [ ] Reconcile importer presentation with the main UI workstream.
- [ ] Update this handoff, source coverage, current-state log, and changelog with exact commit/run evidence.
- [ ] Obtain explicit approval before merge or production deployment.

## Release language

Until the gates above pass, describe this as a private importer/workout-engine candidate under qualification, not a deployed feature and not a fully supported universal spreadsheet importer. The appropriate milestone after automated and device acceptance is a usable personal beta, not a claim of complete compatibility with every coach-authored workbook.
