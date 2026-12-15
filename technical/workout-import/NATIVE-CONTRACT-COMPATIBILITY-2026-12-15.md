# Native workout compatibility review — December 15, 2026

## Why this review exists

The import preview is intentionally not a workout writer. Before it can save and run imported workouts, its reviewed draft must map to the same native BFit definition, occurrence, recorder and progress authority used by the live Personal app. This note records the current compatibility gaps so the importer does not flatten or guess data.

## Evidence and status

The reviewed custom-workout candidate is on the separate, highly diverged `integration/personal-custom-workout-2026-12-14` branch. The relevant files are `technical/combined-qualification/personal-today.fixture.mjs`, `personal-shared-transaction.fixture.mjs`, and `technical/advanced-tracking/workout-ledger.fixture.mjs`. The source explicitly marks this as private integration/fixture work with no production training admission. It is evidence for a possible shape, not an approved live writer or a reason to merge that branch wholesale. Its baseline capture script also pins an older guest source seal (`dc71fc51…`) and offline cohort (`c05e0e6c…`), not the currently approved live guest source seal/cohort. Therefore its shell seam, IndexedDB layout and local transaction adapter must be re-captured and reconciled against the current deployed package before any code is ported. The fixture workflow’s successful browser/ledger checks are useful design evidence only; they do not qualify the current live app.

The live guest app remains unchanged. PR #168 only completed Personal guest navigation/UX cleanup. PR #170 currently adds parser and review-only assembly foundation; it does not add an upload screen or storage.

## Exact released-app execution seam inspected

The private package artifact built from the exact released 176-asset guest package was inspected locally; its parent inventory seal matches the deployed guest package. This was read-only inspection, not a deployment or runtime change.

- `app/shell.mjs` owns navigation and loads `training-dashboard.mjs` for Train/Progress. It does not expose a generic imported-program library or workout-definition runner.
- `app/training-dashboard.mjs` is a read model and route selector. Its Personal training entries point to the existing guide-specific workout pages.
- `shared/focused-workout.mjs` is a presentation adapter over an existing native HTML form. It controls focused navigation and visibility; native guide forms still own validation, safety, timers, and saving. It cannot accept a new imported workout definition by itself.
- The deployed local authority is a shared IndexedDB transaction with an explicit allowlist of known guide records. A new imported-program record type requires an intentional schema/allowlist and projection change, not an arbitrary key write.
- A separate custom-workout prototype exists on the diverged private integration branch. It uses loopback-only guards, synthetic fixture IDs and a fixture-only candidate ledger. It is useful design evidence but is not the production writer or a merge-ready implementation.

**Conclusion:** the missing piece is a reusable native workout definition/occurrence/recording contract that the existing local authority and one workout runner can consume. Adding only an import button, parser or new route would create an inert feature or a second workout engine. Build and qualify that shared runtime first, then attach Personal import to it.

## Current live guest package readback

The new CI source-capture step verified the current deployed package seal and offline cohort, then captured all 176 package assets. Inspection of that exact package shows:

- `app/shell.mjs` imports `runtime/common-transaction.fixture.mjs` for first-use admission, shell projection and local record export.
- The existing local guest record store is IndexedDB database `bfit-guest-records-v1`, object store `authority`, with one versioned `snapshot` row. Writes use strict-durability read/write transactions and a snapshot revision check.
- The snapshot validator has a fixed allowlist for the nine existing guide record keys plus safety, nutrition and fixture receipts. There is no user-program library or imported-session key yet.
- `projectShellRows()` and `app/training-read-model.mjs` also use a fixed nine-guide registry. The dashboard derives display status from those guide-specific records; it does not yet read custom programs.
- The first-push-up/pull-up snapshot adapter, the routine adapter used by Glutes/Mobility/Conditioning/50+/Weekend Warrior, and the 5K/Pistol guide controllers remain separate domain-specific engines/controllers. They share the local snapshot and safety ledger, but they are not one generic workout runner.
- `shared/focused-workout.mjs` is a focus/presentation adapter over existing guide pages, not the workout execution or record-writing engine. `app/training-focus-store.mjs` is a separate preference store only.
- The live package still labels the shared authority and several controller modules as fixture/diagnostic, with release admission disabled. It is the current local guest beta record authority, but it is not yet a production-admitted generic program writer.

This corrects the earlier uncertainty: there is an existing local snapshot authority to preserve and extend, but no generic user-program writer or one shared execution engine to plug an importer into.

## Required architecture decision

Do not create a second IndexedDB database or parallel record history for imports. The next candidate should:

1. Preserve the current `bfit-guest-records-v1` database and snapshot/revision semantics so existing guide, safety and nutrition rows remain intact.
2. Promote the shared local transaction boundary out of fixture-only naming/admission only after its strict validation, quarantine, safety, receipt and recovery guarantees are explicitly qualified.
3. Add versioned, strictly validated personal program-library and workout-session-history row types to that same snapshot; update the shell projection, archive export and progress read model together.
4. Define one generic session/movement contract that retains load basis, side basis, sets/reps/load ranges, rest, role, notes/equipment/surface/protocol, phase/week/day and source provenance.
5. Build one generic runner and save adapter over that authority. Imported workouts must use it; the same contract should later replace the nine guide-specific runners incrementally.
6. Keep Personal local-first and guest-only. Coach/Team will later reuse the same program and session model, with publish and assignment separate from local import/save.

## Candidate custom-workout contract observed

- Movement metrics: repetitions, loaded repetitions in kg/lb, hold seconds, distance, timed distance, duration, mobility duration, flat/hill/sled sprint.
- A definition contains a name and ordered movements with metric, side basis, and optional targets or per-set targets.
- A scheduled session contains a date, same-day order, kind, and ordered lines with kind, basis, protocol identity and bout count.
- The candidate side basis is limited to `total`, `left`, or `right`.
- The candidate accepts kg/lb display units and canonicalizes measured load internally, but its definition does not carry an explicit combined-versus-per-implement load basis.
- Its timer UI has separate stopwatch/countdown/rest/work-rest interval controls. Rest is not represented as an imported per-movement prescription in the observed definition shape.
- The candidate includes a repeating-week schedule UI and supports more than one session on a day, but this remains fixture-only.

## Import fields that do not yet map losslessly

| Imported source field | Candidate status | Required handling |
| --- | --- | --- |
| Exercise name, order, scalar sets/reps | Partially representable | Explicit metric and movement review; preserve order; map sets to bouts only after validation. |
| kg/lb load | Unit representable | Preserve unit; do not discard load basis. |
| Combined vs per-implement load basis | Not represented | Hold until native definition schema is extended or user explicitly resolves a lossless supported mapping. |
| Total/left/right side basis | Representable | Explicitly map only supported values. |
| Per-side/per-leg/per-arm basis | Not directly representable | Hold; never collapse into total or one side. |
| Hold seconds, distance, duration, sprint metric | Metric candidates exist | Require explicit metric/protocol review; unsupported combinations stay held. |
| Rest/recovery prescriptions | Separate timer only | Preserve source; do not silently turn exercise rest into a session timer. |
| Planned RPE | No equivalent prescription field found | Hold or retain as review-only source metadata; do not convert to percent. |
| Role (warmup/main/supplemental/cooldown/recovery) | Not in observed movement definition | Preserve and hold for schema decision; do not discard. |
| Surface, equipment, source protocol text, notes | Not in observed definition | Preserve provenance; add an explicit compatible metadata field before executable import. |
| Phase/week/day without calendar date | Template metadata only in research | Require explicit schedule/template mapping; never invent dates. |
| Set/rep ranges | Current preview preserves scalar values only | Add range support before claiming ranged prescription import. |
| Rest, blank and incomplete day markers | Review-only assembly preserves them | Define native template representation before save. |

## Safe integration sequence

1. Keep the shared parser and review assembler read-only.
2. Identify the actual production-admissible local training authority and writer in the released guest package. Do not treat fixture storage, synthetic IDs, loopback HTTP, or a test grant as production.
3. Define an additive, versioned native template/session contract that preserves supported load basis, side basis, movement role, rest/recovery, notes/equipment/protocol, ranges and phase/week/day provenance.
4. Adapt the existing approved focused workout runner and progress read model to that contract; do not create a parallel runner or second record writer.
5. Build Personal import review and save as a vertical slice. Allocate native IDs only after the user confirms the reviewed draft. Keep completed history immutable.
6. Reuse the exact same parser and normalized draft for Coach/Team later; keep coach publish and athlete/team assignment as separate actions.
7. Qualify offline save/reload, existing guest history/safety/nutrition preservation, mobile UI, source file retention/export and rollback before any release.

No live app, Worker, account, cloud, service-worker or production storage changes are authorized by this review.
