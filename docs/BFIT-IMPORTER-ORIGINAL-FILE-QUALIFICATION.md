# BFIT Importer: Original-File Qualification Matrix

Status: active qualification record. This document distinguishes automated fixture coverage from qualification of the user's private source files.

**December 21 ET / December 22 UTC — owner-approved representative coverage.** The owner authorized proceeding without recovering the four remaining unavailable originals (2020–2021 Rick, Washed Update, MedStar and Sean) if the accessible corpus provides sufficient variety. Treat those four as optional future coverage, not release prerequisites; do not mark them as tested. The accessible corpus has eleven of the fifteen catalogued source-file cases (Ethan is a recovered Drive copy), plus the additional Tennessee Orthopaedic Alliance workbook. It exercises paragraph/table DOCX schedules, merged weekly matrices, multi-sheet legacy paired-set grids (37 Arkansas worksheets), formula-linked training plans, re-entry days, composite daily blocks, sequential shared-formula calendars and stacked microcycles. This is sufficient representative source diversity for the current guest importer scope; it is not universal spreadsheet compatibility. Unsupported or ambiguous input remains safely held, with explicit approval for manual blocks and no inferred loads, dates or repetitions. Local original-file evidence is separate from browser fixture qualification; no private data is committed.

Current exact application-code head `27f5e9dcfdd563092e3f5a5376b43e4cfbd022d4`: package artifact 17497822499 independently rerun locally; storage-adapter assertions passed, 20 real prepared programs retained, the next import refused without quarantine or revision change. Six PR workflows passed at observation; responsive Personal UI audit, bounded parser and core package jobs also passed in [50942257901](https://github.com/vtrackstar/bfit/actions/runs/50942257901), with remaining full browser qualification and [site smoke](https://github.com/vtrackstar/bfit/actions/runs/50942257912) in progress. Branch comparison at observation: zero commits behind main, mergeable, draft. This documentation-only checkpoint does not alter the tested application code. The four optional originals no longer block release; final automated gates, representative browser/offline and physical-device acceptance, actual-host checks, explicit merge approval and separate `DEPLOY-BFIT-GUEST-BETA` publication confirmation remain. The future combined Progress interface is a separate integration; use the existing validated history contract and preserve guide/nutrition records. No production deployment or account/Coach/Team activation.

The following older inventory and matrix describe historical coverage; use the current checkpoint and deployment handoff for release scope.

## Current automated evidence

The latest PR #238 workflow round completed successfully for:
- shared workout-import regression tests;
- bounded CSV/TSV, XLSX, DOCX, and explicitly mapped PDF contract pipelines;
- XLSX and DOCX browser review adapters;
- Chromium and WebKit compressed Office-file extraction;
- mobile-width review and approval;
- IndexedDB save, reload, and offline import;
- production guest-authority transactions;
- browser backup export; and
- sealed guest-package rebuild and offline checks.

These are automated regression and browser-fixture results. They do **not** prove that any particular private original file has passed the complete user-facing browser flow.

## Original source corpus

The private source corpus previously inventoried contains:
- 10 XLSX workbooks, including one duplicate/alternate copy;
- 2 DOCX workout documents;
- 1 XLSM macro-enabled FAU planner; and
- 1 PDF workout document.

No private source file is copied into this repository or its public CI fixtures.

## Per-format qualification status

| Source format | Browser file picker | Automated parser/adapter coverage | Exact private original uploaded, reviewed, saved, reopened | Status |
|---|---|---|---|---|
| XLSX | Supported | Fixture layouts pass; specialized Training Plan adapters pass | Not yet evidenced | Pending exact-original round trip |
| DOCX | Supported | Fixture layouts and recreational-running review pass | Not yet evidenced | Pending exact-original round trip |
| CSV / TSV | Supported | Parser, review, and local-save checks pass | Not applicable to inventoried originals | Automated coverage only |
| XLSM | Not supported by the current file picker | Not qualified as XLSX; macro-enabled input must not be silently relabeled | Not attempted | Unsupported |
| PDF | Not supported by the current browser flow | A bounded, explicitly mapped PDF contract pipeline exists in automated tests; that does not enable browser upload | Not attempted | Unsupported in browser UI |

## Inspected private originals and risk-based test order

The following six originals were reopened locally for structural inspection. This is source inspection only, not a successful BFIT browser import or round trip.

| Original file | Observed source structure | Import risks that the round trip must verify | Qualification |
|---|---|---|---|
| `College_Jumper_56_Day_Foundation_Workbook_CONTACTS_CORRECTED.xlsx` | Seven worksheets, including Mobile, Today, Training Plan, Summary, and Nutrition Tracker; the Training Plan contains a dated multi-week schedule and detailed daily prescriptions. | Select the correct training-plan content without accidentally importing the nutrition tracker, summary, or explanatory/code worksheets; retain date/week/day, multiple prescription categories, recovery and guardrail text, and source order. | Inspected only; browser round trip pending. |
| `L.P. (womens XC).docx` | A seven-day weekly grid with AM/PM session labels and long multi-line workout cells; Week 1 has distinct AM and PM content on multiple days. | Split AM and PM into distinct sessions without losing day association; retain long running prescriptions, recovery instructions, circuit details, and empty/placeholder cells without inventing work. | Inspected only; browser round trip pending. |
| `M.C. Workout (Mens T&F, TJ).docx` | A five-column schedule including a combined Wednesday/Saturday column; each day includes warmup, mobility, isometrics, core, jump rope, jump drills, and a main category with long multi-line prescriptions. | Preserve the combined-day label rather than silently duplicating or dropping it; retain section boundaries, exercise ordering, set/load details, circuits, and coaching instructions. | Inspected only; browser round trip pending. |
| `2017-2018 Rickards-1.xlsx` | Four worksheets (Wrestling, Jumpers, Mid Distance, Sheet for Mattie), each with multi-week day-by-day plans; some sheets include event, rest, break, and testing labels. | Make sheet selection explicit; retain week labels and weekday columns; distinguish rest/break/event/testing entries from executable exercise prescriptions; avoid treating an entire workbook as one program by default. | Inspected only; browser round trip pending. |
| `Washed_to_Worldclass_PLYO_AUDITED.xlsx` | Seventeen worksheets spanning Today, Summary, Mobile, Daily, Weekly, Nutrition Log, Training Plan, Workout Plan, diet/meal data, and a plyometric audit. The Daily/Weekly views contain dated session detail; the Training Plan and Workout Plan are separate program-like sources. | Identify and import the intended training source without conflating dashboard views, nutrition, exercise glossary, Madden study, meal data, or audit worksheets; verify duplicate views do not create duplicate sessions; retain section/prescription/cue/purpose details from the selected plan. | Inspected only; browser round trip pending. |
| `Fall 2012 Phase 5 Peak One Indoor Arkansas Invite(1).xlsx` | Thirty-seven worksheets, including event/group sheets and many athlete-specific plans; several layouts use paired week columns and separate load/repetition cells (for example, load in one column and `x3` in the next). | Require explicit sheet selection; handle many-sheet workbooks without accidental whole-book concatenation; preserve paired load/reps, exercise headers, multi-week progression, and individualized athlete sheets. Blank load cells must remain blank rather than being inferred. | Inspected only; browser round trip pending. |

Recommended exact-original order is: (1) L.P. DOCX for AM/PM session splitting, (2) Rickards workbook for multi-sheet selection and week/day grids, (3) Washed-to-Worldclass audited workbook for separating program sheets from dashboards and nutrition data, (4) Fall 2012 workbook for 37-sheet selection and paired load/repetition columns, (5) College Jumper workbook for multi-sheet filtering and detailed 56-day Training Plan preservation, and (6) M.C. DOCX for combined-day labels and dense sectioned content. This order targets distinct structural risks early; it does not imply any file has passed.

For each workbook, the browser test must make the intended worksheet or source region explicit. A successful parse of one sheet is not evidence that the other sheets were correctly imported. For each DOCX, inspect the complete review content and retained non-executable source rows, not only the first visible movement.

## Required exact-original evidence

For each supported original file selected for qualification, retain evidence for all of the following:
1. The exact original file is selected in the BFIT browser importer on the intended browser/device.
2. BFIT parses it and displays a review.
3. The user can inspect and approve/reject individual items and use bulk approval where appropriate.
4. The user confirms the save.
5. The saved program is read back from the local BFIT record store.
6. The saved program is reopened after reload.
7. Week 1 (or the first complete week represented by the source) is rendered from that reopened saved record, not transcribed from the source workbook.
8. The rendered output preserves source session/day structure, movement names, prescriptions, ordering, grouping, notes, and held/unmapped content. Missing information stays missing; no exercise names or prescriptions are invented.

A source is not marked qualified if any step is skipped. A fixture passing is not a substitute for this evidence.

## Privacy and release guardrails

- Keep the user's private original workout files out of public GitHub commits, Actions fixtures, and public artifacts.
- If exact-original testing cannot be performed locally or in a private environment, report the limitation and ask before moving those files into any shared environment.
- Do not add XLSM or PDF to the supported-format claim until the actual browser picker, parser, review, save, reload, and offline behavior are implemented and tested.
- Do not merge or deploy as a side effect of qualification. Existing package-seal and explicit release/device acceptance gates remain authoritative.
- Future exercise taxonomy remains optional metadata. It must not block import, review, save, reload, or execution, and it must not cause automatic exercise substitution.
