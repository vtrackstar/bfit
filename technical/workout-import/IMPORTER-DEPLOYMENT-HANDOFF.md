# BFIT importer deployment handoff

Last reconciled: 2026-12-19  
Repository: `vtrackstar/bfit`  
Active PR: [#225](https://github.com/vtrackstar/bfit/pull/225)  
Branch: `phase-2/personal-app-ui-refresh-2026-12-18`

## Purpose and requested outcome

Deliver a usable private/personal importer beta that can take real coach-authored training files, preserve their meaning and provenance, save an explicitly reviewed program into Personal, and run/log/resume it through the same shared workout engine used by other workout types. The near-term target discussed with the owner is personal use on Monday, December 21, 2026, with a friend as an additional tester. This is a target, not a promise or a release approval.

This work is importer and workout-engine scope. The separate main UI workstream is preparing the broader app presentation. Once the importer lifecycle is qualified, reconcile importer-specific presentation with that shared UI implementation; do not build a second, competing design system.

## Current repository state

- PR #225 is open, draft, unmerged, and not a production release.
- Latest reconciled candidate at the time of this handoff: commit `a12b1e00a1b46724a81f7d81984ce253a3d02f17`. Subsequent documentation commits update this handoff and source coverage; always use the current PR head before acting.
- Production has not been changed by this work.
- The importer UI, parser/adapter layer, review bridges, Personal import preparation, shared workout-engine candidate, typed runner, and browser/contract tests are present in the PR.
- The importer supports CSV/TSV, XLSX, and DOCX browser intake paths. Several specialized XLSX interpreters preserve source structure and provenance; unsupported/ambiguous content must remain in review rather than be guessed.
- Source-workbook coverage is documented in [SOURCE-WORKBOOK-COVERAGE.md](SOURCE-WORKBOOK-COVERAGE.md).

## Verified CI at commit a12b1e00

Passed:
- BFit Personal origin migration contract
- BFit unified guest integration source checks
- BFIT Workout Import Regression Tests
- Technical foundation (synthetic)
- Technical backend (synthetic PostgreSQL)
- BFit unified guest sealed rebuild and offline qualification
- BFit site smoke tests
- bounded-import-parsers subjob inside BFit workout import foundation

Failed:
- BFit coaching regression: browser qualification for Personal import/save flow
- BFit workout import foundation: browser qualification for importer review and specialized adapter fallbacks

Both browser workflows fail at the same first typed strength result. The diagnostic added in commit `a12b1e00` now reports the actual runner and status. On the first squat set, the runner remains at work item 1 and the UI status is:

`Actual result must match the prescribed numeric target or range.`

The test supplies an actual value of 5 for the displayed target of 5 reps. The current evidence points to a mismatch between the imported/canonical prescription value and the execution engine's numeric target validator, not a failure to open the importer or start the runner. Investigate the prepared Personal program record and exact `queue.items[0].target` type/value before changing validation. Do not weaken the assertion or silently coerce ambiguous coach text. Correct the import normalization at the appropriate boundary, add a regression for numeric CSV set/reps values, and keep genuinely freeform prescriptions review-only.

## Immediate work order

1. Fetch the current PR head and exact-head workflow runs. Do not rely on historical run IDs or old head SHA.
2. Reproduce and diagnose the target mismatch at the import-to-Personal boundary:
   - inspect CSV row values after `readDelimitedWorkoutFile`;
   - inspect the reviewed draft and prepared program's first movement prescription;
   - inspect the generated queue's first item target and measure;
   - preserve the original source value/provenance while converting only unambiguous numeric values into canonical numeric quantities;
   - add focused unit and browser regression coverage.
3. Re-run both browser qualifications and the complete import regression workflow on the exact new head.
4. Extend end-to-end coverage beyond the first squat:
   - complete all strength work items;
   - reach the sprint segment later in the same mixed workout;
   - enter actual distance and time;
   - verify persisted typed history and revision/readback;
   - leave and resume an unfinished session;
   - verify completion, skip, substitution, and history behavior.
5. Confirm real coach workbook profiles remain correctly reviewed, grouped, and preserved. In particular, do not infer missing session labels, prescriptions, rests, loads, or athlete identity.
6. Re-run sealed offline qualification and check that the Personal runner path is available offline from the qualified package.
7. Reconcile importer-specific screen presentation with the main UI workstream after functional behavior is stable.
8. Perform physical-device acceptance: install/open the intended PWA origin, import a representative file, save, start, record, resume, and inspect history. Automation alone does not prove iPhone behavior.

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
- [ ] Diagnose and fix the numeric prescription mismatch without weakening tests.
- [ ] Demonstrate import → review → explicit save → start → actual result → persisted history → resume.
- [ ] Confirm mixed strength/sprint execution and real workbook layouts.
- [ ] Confirm offline qualification and physical-device acceptance.
- [ ] Reconcile importer presentation with the main UI workstream.
- [ ] Update this handoff, source coverage, current-state log, and changelog with exact commit/run evidence.
- [ ] Obtain explicit approval before merge or production deployment.

## Release language

Until the gates above pass, describe this as a private importer/workout-engine candidate under qualification, not a deployed feature and not a fully supported universal spreadsheet importer. The appropriate milestone after automated and device acceptance is a usable personal beta, not a claim of complete compatibility with every coach-authored workbook.
