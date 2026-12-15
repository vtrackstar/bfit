## December 15 — shared runner candidate slice

- Branch: `phase-2/personal-shared-runner-candidate-2026-12-15`, based on PR #171 head `2ad9834b7c45e4cb050fe741fd17601f3a07adda`.
- Added `native-session-runner-candidate.mjs`, a pure, review-only state machine for explicit repetition and loaded-repetition prescriptions. It records per-set actuals, preserves units/load basis/side basis, carries rest and tempo, requires a reason for skips, supports early exit only after the minimum completed sets, and marks incomplete movements rather than treating them as clean completion.
- Unsupported movement types (including sprint/distance and timed/hold prescriptions) are held. The candidate allocates no IDs and has no storage, local-authority, UI, assignment or production execution authority.
- Added 15 synthetic state-machine assertions and wired the module into the focused import workflow. The local equivalent test run passed before commit; exact-branch CI is the required verification and must be read back.
- Latest branch commit at checkpoint update: `452d4f6ca1fcba15632645f33360aef6f92027e0`. No live Worker, public asset, account, cloud or customer-record change is intended by this candidate.
- Next: run exact-head CI; then build the actual local-authority adapter and UI only after the production source/build pipeline and release boundary are reconciled. Do not present this candidate as the app's workout runner or as user-facing input.

# Workout import foundation checkpoint — December 15, 2026

## Work completed in this candidate

- Started a clean branch from the post-PR-168 main commit, not from the highly diverged Coach/Team research branch.
- Ported the bounded CSV/TSV parser from the isolated import research prototype into `technical/workout-import/preview-delimited.mjs`.
- Changed the safe default to prescription-only; actual/history fields require an explicit mode.
- Removed the research migration prototype's requirement that users add source IDs to their own files. Missing IDs remain valid; native BFit IDs must be allocated only by a future reviewed save adapter, while source row/cell references remain provenance.
- Added explicit scalar and ranged sets/reps/load values, typed units and load-basis handling, separately from movement side basis. Incomplete, reversed and conflicting ranges are held. Unsupported or missing basis is held for review; movement role and kind are preserved and validated when supplied.
- Preserved fully blank CSV rows with their source-row coordinates and explicit rest/incomplete/blank day types instead of silently discarding those distinctions.
- Ported the read-only bounded XLSX/DOCX OOXML inventory and its synthetic tests. This inspects source structure, formulas, hidden rows/columns and merged cells; it does not yet normalize XLSX/DOCX into executable workouts.
- Added a review-only session assembler that preserves explicit phase/week/day/date/session boundaries, same-day AM/PM sessions, exercise order, blank source rows and rest/incomplete markers. Missing session labels are left unassigned until a user supplies a review choice; no session is inferred.
- Added a focused CI workflow for the parser and inventory tests, plus a read-only integrity-checked capture of the current deployed guest app's full 176-asset public package for reconciliation. The capture creates a short-lived artifact; it does not deploy or modify the Worker.

## Boundaries

This is not yet a live upload screen or an app integration. No workout records are written, no program is published or assigned, no workout history is changed, and no Worker deployment or service activation is part of this work. Google Sheets and PDF remain unsupported. XLSX/DOCX currently have inventory-only capability in this candidate.

## Verification state

The focused exact-branch CI passed the parser, session assembler and 11 XLSX/DOCX inventory tests, with 73 combined parser/assembly assertions on commit `7b7aeaf1ce029551c074f3e88bdd2f78a61488a3`. The same run syntax-checked the read-only current-guest capture, verified the approved package seal and offline cohort, and retained the selected 176-asset source archive. The exact source artifact is available for reconciliation; it contains public app assets only, not user records. The broader site smoke suite on that commit was still running at the time of this checkpoint; do not describe the full suite as green until its conclusion is read back.

A compatibility review of the private custom-workout candidate found important gaps: it does not yet represent combined/per-implement load basis, per-side/per-leg/per-arm basis, per-movement rest, RPE, role, equipment/surface/notes, and full phase/week/day template metadata in its observed definition shape. That candidate is fixture-only, not a production writer. See `NATIVE-CONTRACT-COMPATIBILITY-2026-12-15.md`. Its source capture also pins an older guest seal/cohort than the current deployed package, so the old candidate's IndexedDB seam and local writer must be recaptured against the current live package before porting.

The current 176-asset guest package was successfully captured and inspected. It confirms an existing local IndexedDB snapshot authority (`bfit-guest-records-v1` / `authority` / `snapshot`) with strict transactions and revision checks, but the allowed row keys and progress read model are fixed to the nine guide programs plus safety/nutrition. The current guide controllers remain separate; the focused-workout module is presentation only. There is no generic custom-program writer or single shared runner in the live package yet. The next integration must extend the existing snapshot (not create a second database), add a validated program library/session-history contract, and build one generic runner that imported workouts and later existing programs can share. Details are in `NATIVE-CONTRACT-COMPATIBILITY-2026-12-15.md`.

## Next steps

1. Complete the exact-head site smoke checks and inspect any failure logs without weakening assertions.
2. Reconcile the import output with the existing native workout definition/occurrence contract and the actual released app's Today/Train navigation.
3. Add a review screen that maps source rows into one or more sessions and ordered movements, preserving same-day AM/PM sessions, units, load basis, recovery, timed holds, notes, blanks and source provenance.
4. Add a native save adapter using the existing local authority and workout runner. Allocate native IDs only after explicit review; never create a second writer or second workout engine.
5. Add Personal optional entry first; reuse the same parser/normalizer for later Coach/Team review, publish and separate assignment.
6. Keep all account/cloud/Coach/Team service gates and production deployment unchanged until separately qualified and approved.
