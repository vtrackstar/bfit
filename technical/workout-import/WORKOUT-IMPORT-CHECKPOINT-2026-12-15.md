## December 15 — Personal local-store adapter candidate

- Branch: `phase-2/personal-local-store-adapter-2026-12-15`, based on the Personal record-contract candidate.
- Added `personal-store-adapter-candidate.mjs`, which composes the strict program/history schemas with injected `inspectAuthority` and `mutateAuthority` functions.
- Reads and saves Personal programs and attempts through the same revisioned snapshot abstraction; rejects duplicate program IDs, stale revisions, unknown session references and invalid attempt updates.
- The candidate deliberately does not open IndexedDB or create a second database. It is not yet wired to the released app; the actual strict row allowlist and shell projection must be extended in the sealed package candidate before these writes can be admitted.
- Added 13 simulated local-authority assertions and a focused CI step. Exact-head CI is required before this adapter is qualified.

## December 15 — Personal local record contract candidate

- Branch: `phase-2/personal-local-record-contract-2026-12-15`, based on the qualified runner candidate branch.
- Added `personal-records-candidate.mjs`: strict versioned schemas for Personal program records and session-history attempts.
- The save-contract adapter accepts only a reviewed program candidate and explicit BFit execution-metric mapping. IDs are supplied by an allocator only when the save adapter is invoked.
- Program records retain source context, AM/PM label, ordered source rows, movement order, source metric, explicit execution metric, sets/reps ranges, load units/bases, rest and tempo.
- Session-history records map runner events to stable saved movement IDs and validate set uniqueness, load/side basis, session references, timestamps, explicit skips, remaining movements and clean-versus-partial completion.
- Added 17 schema/mapping assertions and a workflow step. This is still a pure contract candidate: no IndexedDB adapter, UI, offline package update or live write.
- Exact-head CI is required before treating this schema as qualified. The production implementation must extend the existing local authority, not create a second database.

## December 15 — shared Personal runner candidate

- Branch: `phase-2/personal-shared-runner-rebased-2026-12-15`, based on current PR #171 head `37ab2080555f80e677ab0d497055645bb74175bb`.
- Added `native-session-runner-candidate.mjs`, a pure, review-only state machine for explicitly reviewed BFit repetition and loaded-repetition metrics. Imported source metrics are retained separately and are never treated as BFit execution metrics. It records per-set actuals, preserves units/load basis/side basis, carries rest and tempo, requires reasons for skips, supports early exit only after the minimum completed sets, and marks unfinished movements as remaining.
- Unsupported movement types (including sprint/distance and timed/hold prescriptions) are held. An explicit per-source-row review map can set the BFit execution metric without reusing a source-file metric. A CSV → assembler → program candidate → reviewed runner-plan integration assertion now exercises the full intake-to-runner candidate boundary. The candidate allocates no IDs and has no storage, local-authority, UI, assignment or production execution authority.
- Added 18 synthetic state-machine and import-to-runner integration assertions and wired the module into the focused import workflow. The initial exact-branch run exposed a control-character regex escaping bug in the test candidate; that was corrected and the corrected code is on this rebased branch. Exact-head CI is still required.
- No live Worker, public asset, account, cloud or customer-record change is intended by this candidate.
- Next: qualify the exact head; then reconcile the production source/build pipeline and implement a validated custom-program row in the existing local authority, connected to a real Personal review/save/run/Progress journey.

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
- Added a review-only XLSX header discovery helper. It does not infer table ends, dates, sessions or identities.
- Added a focused CI workflow for parser, assembler, header discovery and inventory tests, plus a read-only integrity-checked capture of the current deployed guest app's full 176-asset public package for reconciliation. The capture creates a short-lived artifact; it does not deploy or modify the Worker.

## Boundaries

This is not yet a live upload screen or a production app integration. No workout records are written, no program is published or assigned, no workout history is changed, and no Worker deployment or service activation is part of this work. Google Sheets and PDF remain unsupported. XLSX/DOCX currently have inventory-only capability in this candidate.

## Verification state

At PR #170 head `e7ecc4b17edb8f6ab1d27f32981ea928410b8c38`, all five required workflow suites passed: workout import foundation, site smoke tests, coaching regression, synthetic technical foundation and synthetic PostgreSQL backend. The site smoke suite's purpose journeys, first-5K browser test and broad audit all completed successfully. The import workflow passed 73 combined parser/assembler assertions, 11 XLSX/DOCX inventory tests, the XLSX header helper and exact current-guest source capture. The source capture verified the approved package seal/offline cohort and retained all 176 public assets; it contains no user records.

A follow-on draft PR #171 adds a separate contract-only adapter and an end-to-end parser → assembler → candidate test. It is deliberately not the production native definition, save adapter, runner or progress recorder. Its focused workflow and the technical foundation, synthetic PostgreSQL and coaching regression checks have passed on its latest tested head; both PRs remain drafts and unmerged.

A compatibility review of the private custom-workout candidate found important gaps: it does not yet represent combined/per-implement load basis, per-side/per-leg/per-arm basis, per-movement rest, RPE, role, equipment/surface/notes, and full phase/week/day template metadata in its observed definition shape. That candidate is fixture-only, not a production writer. See `NATIVE-CONTRACT-COMPATIBILITY-2026-12-15.md`. Its source capture also pins an older guest seal/cohort than the current deployed package, so the old candidate's IndexedDB seam and local writer must be recaptured against the current live package before porting.

The current 176-asset guest package confirms an existing local IndexedDB snapshot authority (`bfit-guest-records-v1` / `authority` / `snapshot`) with strict transactions and revision checks, but the allowed row keys and progress read model are fixed to the nine guide programs plus safety/nutrition. The current guide controllers remain separate; the focused-workout module is presentation only. There is no generic custom-program writer or single shared runner in the live package yet. The next integration must extend the existing snapshot (not create a second database), add a validated program library/session-history contract, and build one generic runner that imported workouts and later existing programs can share.

The live `bfit-app` Worker remains on version `e332d613-0f39-4277-9417-c56dd062e40a` at 100% traffic. Cloudflare's deployment readback showed its latest deployment at 12:37 UTC, before these import PR commits; no import change has been deployed to the live Worker.

## Next steps

1. Reconcile the review-only contract candidate against the exact released Worker package and define the production-admitted native program/session schema without discarding unresolved source semantics.
2. Qualify the existing IndexedDB snapshot validator, row allowlist, transaction/revision checks, shell projection, archive export and progress read model as one additive change.
3. Build one generic local workout runner and recorder over that same authority; imported workouts must not create a second engine or parallel history.
4. Add the Personal import/review/save/library UI only after the native contract and runner pass save/reload/offline/execute/progress tests.
5. Reuse the same parser and normalized contract for Coach/Team later, keeping publish and athlete/team assignment separate.
6. Keep accounts/cloud sync, Coach/Team service gates and production deployment unchanged until separately qualified and approved.
