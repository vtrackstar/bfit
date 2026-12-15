# BFIT importer — focused acceptance path

Owner direction: December 15, 2026. Keep the active importer scope narrow. The goal is to turn a real coaching program into an accurate, reviewable, editable BFIT program that can be saved locally and used in the workout runner without losing coaching intent.

## Immediate work only

1. Finish the existing CSV/XLSX/DOCX review path and fix exact-head browser failures.
2. Prove the complete journey: select file → inspect parsed sessions/exercises → edit → approve individually or in bulk → confirm → save locally → reload → open and complete a session → verify saved history/progress.
3. Verify edits revoke affected approvals and unresolved/rejected content cannot enter the saved program.
4. After synthetic browser qualification, run the real-program acceptance pilots below before expanding importer features.

Do not add new format support, AI auto-correction, cloud sync, account/Coach/Team activation, new database infrastructure, dashboards, or broad UI redesign in this importer slice. Do not deploy importer candidates merely because parser tests pass.

## Real-program acceptance pilots

The original owner-provided coaching sources are acceptance benchmarks, not source code to copy into the public repository.

| Priority | Source | What it must prove |
|---|---|---|
| 1 | Ethan's Road to 50 Feet | Primary coach-authored athletic-program test: sessions, exercise order, sets/reps, event-specific work, progression and coaching notes remain intact. |
| 2 | Washed to World Class | Advanced BFIT compatibility test: multi-session/day structure, exercise detail, 56-day schedule, client views, check-ins, optional nutrition and historical data are not confused with prescribed workouts. |
| 3 | Sean's weekly workout | Shorter real-world document/layout test. |
| 4 | MC and LP coaching documents | Word-document structure and imperfectly formatted content tests. |
| 5 | MedStar Sports Performance | Multi-sheet workbook and varied athletic programming stress test. |

Earlier development records state that six real-world sources were opened and Ethan was selected as the primary benchmark, with Washed to World Class as the secondary advanced-programming benchmark. The original programs were not included in the earlier synthetic 78/78 qualification result. Their current raw-file availability and exact revisions must be verified before testing; do not substitute a summary, recreated workbook, or synthetic approximation and call it an original-program pass.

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
