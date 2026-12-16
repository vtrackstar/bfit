# Real coaching source reconciliation — 2026-12-16

Status: source inspection and conservative layout regression work only. The original coaching files remain in the user's Library; they are not copied into this repository. The regression fixtures use de-identified cell values while retaining the relevant worksheet geometry, headers, row positions and source-coordinate behavior.

## Primary benchmark: Ethan's Road to 50 Feet.xlsx

- 11 worksheets: 4 visible and 7 hidden. The selected visible source is `Workout Calendar`; other sheets include nutrition logs, totals and calculation/support sheets.
- The calendar has a weekly matrix with columns `Phase`, `Microcycle`, `Cycle Week`, `Week Number`, `Week of`, and Monday–Sunday.
- Phase and microcycle labels use merged vertical ranges. The first calendar week also contains a merged Monday–Saturday cell (`F2:K2`), which is a week-level note, not six independent daily sessions.
- Daily cells contain multi-line coach prose, delimiters, and mixed activities/prescriptions (e.g. a fly sprint with an acceleration zone alongside an isometric circuit). Splitting each line into a runnable movement would be guesswork.
- Regression behavior: detect `weekly-phase-calendar` and hold for a schedule-aware adapter. Preserve the merged ranges and raw cell coordinates. Do not auto-split a cell into movements or fan out a merged note across days.

## Secondary benchmark: Washed to Worldclass Update (2).xlsx

- 18 worksheets: 17 visible and 1 hidden.
- `Training Plan` contains two adjacent structures: the 56-day master schedule in A:H and daily-detail rows in J:T.
- The detail table's `Section` values include `Focus`, `Main`, `Hip / PM`, and `Guardrail`. These are within-day sections, not proof that each row belongs to a separate workout session.
- The detail also carries cues, purpose, lookup keys, plyometric prescriptions and contact counts. Some prescriptions are free text (e.g. work:rest) and must not be forced into reps.
- Regression behavior: detect `dual-table-daily-detail` and hold until a section-aware adapter preserves the master schedule, day context, notes, and detail rows without turning section labels into session boundaries.
- A smaller detail-table fixture still verifies that original prescription/cue/purpose cells and source coordinates survive review. It is not evidence that the full 56-day source is accepted.

## MedStar Sports Performance workbook

- 9 worksheets: only `Ice Hockey` is visible; 8 support/calculation sheets are hidden.
- The visible sheet has three side-by-side workout blocks (A/B/C) and repeats that structure for three populations: Youth, High School Senior, and Emerging Elite Pro.
- A per-leg/per-side prescription such as `5 per leg` is ambiguous if flattened into a numeric reps field. The current three-block fixture verifies that such a row remains held with its original cell address.
- Regression behavior: detect repeated population headers and hold the full sheet rather than mixing three populations into one program. A future flow should let the reviewer choose or separately import one population at a time.

## Sean.xlsx

- 3 visible worksheets. `Weekly Workout` is a Monday–Sunday matrix with separate AM Workout / AM Breakdown and PM Workout / PM Breakdown rows.
- Daily cells combine multiple activities, exercise lists, and prose. A single cell can contain several movements and non-exercise notes.
- Regression behavior: detect `weekly-am-pm-routine-matrix` and hold until the reviewer can explicitly split activities and AM/PM sessions. Do not treat a whole cell as one exercise.

## DOCX coaching files

### M.C. Workout (Mens T&F, TJ).docx

- Contains prose headings for multiple program concepts and weekday sections, plus a 3×6 weekly template table.
- The prose includes warm-up, mobility, isometric, core, jump and sport-specific material. The table cells contain long multi-activity workout descriptions.
- The document parser can retain paragraph order, headings/styles, table cells and coordinates. It must not infer that every paragraph is an exercise or silently combine separate program concepts.

### L.P. (womens XC).docx

- Contains a 3×8 table: weekdays across columns, a session-label row with AM/PM content, then a week row with multiple activities in each cell.
- The table needs explicit splitting of AM and PM content and of multiple movements inside cells. It must not treat an entire daily cell as one executable exercise.

The existing DOCX review bridge keeps paragraph/table provenance and requires explicit review for unstructured tables. These two originals have not yet passed a complete source-to-Personal-save qualification.

## Additional workbook edge cases

- `2020-2021 Rick.xlsx`: 17 visible worksheets with materially different layouts (distance-runner weekly schedules, individual jumper/athlete plans, approach/benchmark tables, progression catalogs and other reference sheets). A generic vertical-table importer must not claim whole-workbook support.
- `Fall 2012 Phase 5 Peak One Indoor Arkansas Invite.xlsx`: 37 visible worksheets; a multi-sheet track-program edge case, not yet reconciled end to end.
- `FAU S&C Planner - 2020.xlsm`: 30 worksheets (29 visible, 1 hidden), 3,351,962 compressed bytes. It exceeds the current 2,000,000-byte browser workbook limit and must be rejected before extraction. Macros, formulas and external content are never executed.

## Current acceptance boundary

The new XLSX layout guards and de-identified regression fixtures cover Ethan's calendar matrix, Sean's AM/PM matrix, the full Washed dual-table shape, and MedStar's repeated population sections. The existing MedStar side-by-side block fixture continues to verify three workout blocks and an ambiguous per-leg hold.

This is not a claim that these sources are now all importable as executable Personal programs. Ethan, Sean, Washed's full two-table plan, MedStar's three-population workbook, M.C., L.P., Rick and Fall 2012 still need source-specific review adapters and end-to-end browser qualification. The importer should show a specific reason and retain provenance rather than manufacture movement/session structure.
