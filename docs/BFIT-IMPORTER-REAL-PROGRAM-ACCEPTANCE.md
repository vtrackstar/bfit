# BFIT importer — focused acceptance path

Owner direction: December 15, 2026. Keep the active importer scope narrow. The goal is to turn a real coaching program into an accurate, reviewable, editable BFIT program that can be saved locally and used in the workout runner without losing coaching intent.

## Immediate work only

1. Keep the now-qualified CSV/XLSX/DOCX review path stable; fix regressions without expanding scope.
2. Prove the complete journey: select file → inspect parsed sessions/exercises → edit → approve individually or in bulk → confirm → save locally → reload → open and complete a session → verify saved history/progress.
3. Verify edits revoke affected approvals and unresolved/rejected content cannot enter the saved program.
4. The exact-head private browser run now passes the end-to-end synthetic journey, including approval invalidation, Personal navigation, local save/readback, runner resume/completion, and offline reopen. Next: run real-program acceptance below before expanding importer features.

Do not add new format support, AI auto-correction, cloud sync, account/Coach/Team activation, new database infrastructure, dashboards, or broad UI redesign in this importer slice. Do not deploy importer candidates merely because parser tests pass.

## Real-program acceptance pilots

The original owner-provided coaching sources are acceptance benchmarks, not source code to copy into the public repository.

| Priority | Source | What it must prove |
|---|---|---|
| 1 | Ethan's Road to 50 Feet | Primary coach-authored athletic-program test: sessions, exercise order, sets/reps, event-specific work, progression and coaching notes remain intact. |
| 2 | Fall 2012 workbook | Newer multi-sheet spreadsheet benchmark; test sheet triage, real prescribed-session extraction, phase/week/day order, and separation of reference/check-in/history content from workouts. |
| 3 | FAU S&C Planner | Large, complex macro-enabled coaching workbook; prove safe static extraction and useful review without executing macros, external links, embedded code or other active content. |
| 4 | Washed to World Class | Advanced BFIT compatibility test: multi-session/day structure, exercise detail, 56-day schedule, client views, check-ins, optional nutrition and historical data are not confused with prescribed workouts. |
| 5 | Sean's weekly workout | Deferred from this importer slice. No PDF browser intake or PDF-specific acceptance is required for the current CSV/XLSX/DOCX goal. |
| 6 | MC and LP coaching documents | Word-document structure and imperfectly formatted content tests. |
| 7 | MedStar Sports Performance | Multi-sheet workbook and varied athletic programming stress test. |

Earlier development records state that six real-world sources were opened and Ethan was selected as the primary benchmark, with Washed to World Class as the secondary advanced-programming benchmark. FAU S&C Planner and Fall 2012 were subsequently identified as additional spreadsheet benchmarks. None of these original programs is included in the synthetic 78/78 qualification result. The exact raw-file availability/revision for Ethan, Fall 2012, FAU, MC, LP, and MedStar still needs verification. Sean's PDF is explicitly deferred and is not part of current acceptance. Do not substitute a summary, recreated workbook, or synthetic approximation and call it an original-program pass.

A current Library copy of `Washed_to_Worldclass_WARMUP_CONTACTS_UPDATED.xlsx` is available and has been inspected statically. Exact fixture SHA-256: `fd997eaba5e97970fdff1043087cc09299cff1c91d98edf9ad3f63d161796b1e`. It contains 16 visible worksheets and 3,987 formula cells (recounted on the materialized raw revision; an earlier 3,062 count was incorrect). The 596-row Training Plan sheet includes the 56-day schedule and separate daily-detail table; other sheets include dashboard, summary, mobile/daily/weekly views, nutrition logs, movement benchmarks, exercise glossary, workout/diet plans, meal planner and food databases. This is a static source audit only, not an importer acceptance pass. The Training Plan has 56 master schedule rows and 592 daily-detail rows. Critical fixture edge: the date columns are formulas referencing the literal anchor date in `S2` plus day offsets, but the OOXML file has no cached results for those formula cells. The importer must preserve the formula text and source coordinates, must not execute workbook formulas, and must expose unresolved derived dates for review rather than silently dropping dates or guessing. This is a valuable real-source test for formula/cached-value handling and schedule reconciliation. The current generic XLSX header mapper does not recognize this source's `Exercise / Drill`, `Prescription`, `Key cue`, `Purpose`, or `Section` layout, and there are no separate sets/reps columns. Therefore this workbook is expected to remain held by the generic importer today; it is not an import pass. A future source mapping must preserve section roles and long prescriptions as reviewable content instead of splitting text into invented sets/reps. Preserve this exact source revision and keep it private.

Keep original client/athlete identifiers and sensitive records out of public Git history. Use private, access-controlled fixtures or sanitized copies with provenance. Preserve original files unchanged. Any normalization or mapping must be reviewable and reversible.

## Acceptance criteria for each real program

- Every source session is accounted for; omitted, merged, split or ambiguous rows are visible.
- Exercise names, order, sets, reps, load, units, distance, time, intensity, rest, supersets, session labels and coach notes are preserved where present.
- Distinguish prescriptions, instructions, warm-ups, optional work, benchmarks, check-ins, nutrition and historical results; do not turn every populated cell into an exercise.
- Preserve AM/PM or multiple sessions on one day, phase/week/day ordering, progression and source provenance.
- Unknown or unsupported content is flagged for human review, never silently guessed.
- Review supports individual approval, selected bulk approval and approve-all for eligible reviewed items; unresolved/rejected items remain excluded.
- The saved BFIT program opens in the native Personal workout runner. A completed session produces the correct local history/progress record.
- Save, reload and offline reopen preserve the program and existing local records without duplication or loss.
- Produce a source-to-import reconciliation report with counts and explicit exceptions. A parser pass alone is not acceptance.

## Long-term development tree (deferred)

After the focused acceptance path is complete, consider these separately scoped items only when real-program evidence demonstrates the need:

1. Additional import formats and source-specific adapters (including PDF and direct spreadsheet-service integrations).
2. Assisted mapping/correction suggestions, always review-first and never silently auto-approve.
3. Historical workout migration and reconciliation with existing Personal records.
4. Advanced progression semantics, exercise aliases and reusable program templates.
5. Optional Coach/Team workflows and cloud synchronization, subject to separate architecture, privacy and release approval.

These are backlog ideas, not current tasks or release blockers. Keep the public guest app stable while this work remains private and qualified.
