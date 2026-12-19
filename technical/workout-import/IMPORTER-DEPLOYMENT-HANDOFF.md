# BFIT importer deployment handoff

Last reconciled: 2026-12-19  
Repository: `vtrackstar/bfit`  
Active integration PR: [#225](https://github.com/vtrackstar/bfit/pull/225)  
Branch: `phase-2/personal-app-ui-refresh-2026-12-18`

## Purpose and requested outcome

Deliver a usable private/personal importer beta that can take real coach-authored training files, preserve their meaning and provenance, save an explicitly reviewed program into Personal, and run/log/resume it through the same shared workout engine used by other workout types. The near-term target discussed with the owner is personal use on Monday, December 21, 2026, with a friend as an additional tester. This is a target, not a promise or a release approval.

This work is importer and workout-engine scope. The separate main UI workstream is preparing the broader app presentation. Once the importer lifecycle is qualified, reconcile importer-specific presentation with that shared UI implementation; do not build a second, competing design system.

## Current repository state

- PR #225 remains open, draft, unmerged, and not a production release. Production has not been changed.
- Current candidate head verified for this reconciliation: `c9152096e878cc53d3e9eb4835ec2d89ac6beb12`. Fetch the live PR head and exact-head workflow runs again before acting.
- The browser importer supports CSV/TSV, XLSX/XLSM and DOCX intake. PDF has bounded parser/contract coverage but is not enabled in the browser import page.
- Specialized workbook interpreters preserve source structure and provenance; unsupported or ambiguous content remains in review rather than being guessed.
- The reviewed importer candidate saves into Personal and starts the same typed workout runner used by the shared engine. The manual one-workout builder and import path converge on the same Personal library and runner.
- The private package builder explicitly syncs the production Personal record validator into the sealed package. The production validator is self-contained and imports no candidate execution modules; result-to-prescription checks remain in the shared runner before persistence.
- The main UI integration is being tested in the packaged Personal app, including the athlete-first shell, mobile import review, WebKit flows, and responsive/accessibility audit. Keep using those shared app patterns; do not create a parallel importer design system.
- Source-workbook coverage is documented in [SOURCE-WORKBOOK-COVERAGE.md](SOURCE-WORKBOOK-COVERAGE.md).

## Exact-head qualification — December 19, 2026

For PR #225 head `c9152096e878cc53d3e9eb4835ec2d89ac6beb12`:

- [BFIT Workout Import Regression Tests](https://github.com/vtrackstar/bfit/actions/runs/50536891654) — **passed** on the exact head.
- [BFit workout import foundation](https://github.com/vtrackstar/bfit/actions/runs/50536891651) — **passed** on the exact head. This run completed parser and contract checks, read-only XLSX/DOCX inventory, current guest source capture verification, inspection of the exact guest Personal authority, sealed private package construction, post-transform candidate admission re-verification, and artifact retention.
- The preceding browser qualification [run 50531211315](https://github.com/vtrackstar/bfit/actions/runs/50531211315) still records a failure in the fresh-session/substitution scenario after a deliberately partial session. The browser log confirms the partial history was persisted with both unfinished movement IDs retained; the next session did not render the expected Squat heading. Do not claim that browser journey passed.
- A diagnostic-only test update was committed in `c9152096`: if the fresh-session heading still fails, the test now reports the runner visibility, library content/buttons, authority revision/status, saved program count and attempt statuses. This preserves the original assertions and does not bypass or relax behavior. The current two passing workflows do not themselves prove that this browser-only failure is resolved; a full browser qualification remains required.
- The browser qualification must still execute the visual/accessibility, WebKit and offline steps after the fresh-session issue is understood. Physical-device acceptance remains separate.

## Related importer source-identity workstream

PR [#191](https://github.com/vtrackstar/bfit/pull/191) remains a separate draft on branch `phase-2/universal-workout-ir-foundation-2026-12-16`, head `5c05a66c95a1a1fc35a6ce49d450a3c835aea19c`.

- The source-IR, review-projection, candidate bridge, parser, Personal import, XLSX/DOCX inventory and all 46 Python source-inventory tests passed in [run 50423428426](https://github.com/vtrackstar/bfit/actions/runs/50423428426).
- The workflow stopped at the current guest source-capture seal assertion: `Current guest package seal changed; stop and reconcile before porting`. Package build and browser qualification were skipped. Technical foundation, synthetic backend, and coaching regression passed on that head.
- The failure is a stale-source/seal reconciliation gate, not a parser assertion failure. Re-capture and independently verify the current guest package inventory and exact bytes, review the intended parent package and offline cohort, then update the pinned seal/manifest and rerun. Do not simply replace the expected hash or bypass the guard.
- The Universal Review path retains stable row/cell IDs, raw values/types, coordinates, formulas and explicit mapped/note/held/ignored dispositions. XLSX worksheet selection and DOCX table header selection remain explicit. The recent horizontal-merge behavior carries the anchor value only across covered columns while preserving derived coordinates and anchor/range provenance; vertical/overlapping/missing-anchor/conflicting merges fail closed.
- PR #191 remains unmerged and does not establish arbitrary coach-file accuracy, physical-device behavior or production persistence.

## Immediate work order

1. Rerun the full PR #225 browser qualification with the new failure diagnostics; determine whether the fresh-session failure is an application defect, state/timing issue, or test-selection defect. Fix the cause without weakening the unfinished-work history assertions.
2. Rerun PR #225's complete importer foundation workflow. Require Chromium, visual/mobile/accessibility, WebKit, save/reload and disconnected offline steps to complete and pass.
3. Reconcile PR #191's source-capture seal against a freshly verified current guest package; do not bypass the guard. Rerun its complete parser and browser workflow after reconciliation.
4. Confirm the importer candidate preserves source rows/cells, phase/week/day/session identity, AM/PM, supersets, typed prescriptions, cues and unknown content for the real source layouts. Do not infer missing session labels, prescriptions, rests, loads or athlete identity.
5. Verify the sealed package contains the production Personal validator and the complete importer/runner modules in its offline cohort.
6. Demonstrate import → review → explicit save → Personal library → start → actual result → persisted history → reload/resume, including mixed strength/sprint, skip, early finish, substitution and history behavior.
7. Reconcile importer-specific presentation with the main UI workstream only after functional behavior is stable; rerun importer browser tests after visual integration.
8. Perform physical-device acceptance on the intended PWA origin: import a representative file, save, start, record, resume and inspect history. Automation is not iPhone acceptance.
9. Update this handoff, source coverage, current-state log and changelog with exact commit/run evidence.
10. Obtain explicit approval before merge or production deployment.

## Architecture and safety boundaries

- One canonical workout engine should serve strength, sprint, jump/plyometric, isometric, mobility, conditioning, circuit, throw, skill, agility and other supported work.
- Spreadsheet, manual builder and Coach Mode should converge on the same canonical workout representation.
- Preserve phase/week/day/session identity, AM/PM separation, source row/cell provenance, exercise order, supersets/pairing groups, roles, categories, prescriptions, per-set details, units, load basis, rest, tempo, effort/intensity, sprint protocol segments, contacts, holds, conditioning, mobility, cues, purpose and unknown coach-authored fields.
- Human approval of source rows, explicit local save and starting execution are separate actions. Never treat one as implicit authorization for the next.
- Do not guess when a source field is ambiguous. Keep it visible with provenance and block executable mapping until resolved.
- Preserve existing Personal records. Do not replace, reset or migrate user records without explicit approved migration behavior and regression coverage.
- The offline artifact must be qualified against the same functional behavior, not just static asset availability.
- Do not merge PR #225, publish a new release, change the production Worker, or activate accounts/cloud sync/Coach/Team without explicit owner authorization.

## Main UI workstream coordination

The main UI workstream is preparing the broader BFIT presentation. Its owner can continue:
- refining global navigation, visual hierarchy, responsive behavior and app-wide patterns;
- preparing shared UI tokens/components and documenting importer screen placement;
- identifying the intended importer entry point and common review/save/error states;
- avoiding changes to importer parsing, canonical data contracts or execution semantics until this workstream supplies a stable integration point.

When importer functionality is qualified, the integration owner should compare the current importer screens with the main UI branch/commits, reuse the established app patterns, and avoid duplicating screens or changing behavior. Record the exact commits/files reconciled and run the importer browser tests again after the visual integration.

## Handoff checklist for the next developer/agent

- [ ] Read this document and [SOURCE-WORKBOOK-COVERAGE.md](SOURCE-WORKBOOK-COVERAGE.md).
- [ ] Read [BFIT-CURRENT-STATE.md](../../docs/BFIT-CURRENT-STATE.md) and the applicable architecture decision records before any release action.
- [ ] Fetch PR #225's current head SHA and verify its CI; do not assume the SHA above is still current.
- [ ] Fix and pass the complete Chromium/WebKit/mobile/offline Personal import journey on the exact head.
- [ ] Verify packaged Personal record validation and typed history save/readback on the exact PR head.
- [ ] Demonstrate import → review → explicit save → start → actual result → persisted history → resume.
- [ ] Confirm mixed strength/sprint execution and real workbook layouts.
- [ ] Reconcile PR #191's current guest source seal without bypassing its guard.
- [ ] Confirm offline qualification and physical-device acceptance.
- [ ] Reconcile importer presentation with the main UI workstream.
- [ ] Update this handoff, source coverage, current-state log and changelog with exact commit/run evidence.
- [ ] Obtain explicit approval before merge or production deployment.

## Release language

Until the gates above pass, describe this as a private importer/workout-engine candidate under qualification, not a deployed feature and not a fully supported universal spreadsheet importer. The appropriate milestone after automated and device acceptance is a usable personal beta, not a claim of complete compatibility with every coach-authored workbook.
