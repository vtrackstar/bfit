# Legacy Guide History Compatibility Matrix

Status: read-only design inventory based on the captured guest source artifact from CI run `50116060696`. This is not a migration authorization. Existing serialized rows must remain byte-identical until a per-family mapping is independently accepted.

## Rules

- Treat each guide's row as a distinct legacy record family, not as a generic workout object.
- Keep planned prescription, actual performance, readiness/safety evidence, check-ins, and externally reported activity distinct.
- Never invent dates. Preserve visit identifiers (week/day or week/slot) where dates were never recorded.
- Preserve original units, exercise identifiers, source labels, outcomes, notes, interruptions, and safety holds.
- A generic Progress page may read legacy projections and new Personal attempts together, but must not add incomparable counts into a misleading total.
- Conversion is opt-in and loss-accounted. Until a complete adapter exists, the legacy row remains authoritative and readable.

## Family matrix

| Captured row key | Existing record semantics | Time / identity evidence | Safe initial treatment | Conversion cautions |
|---|---|---|---|---|
| `bfit-first-pushup-v1` | Native push-up guide profile, targets, practice history, checks, draft and pause state | History entries may have dates and rep arrays; draft/check state may be unfinished | Keep native guide validator and history projection | Do not turn check history or an unfinished draft into a completed workout. Preserve pain/concern fields and plan state. |
| `bfit-first-pullup-v1` | Native pull-up guide profile, assistance/targets, history, attempts, drafts, recovery and pause state | History/attempt entries may have dates and reps; active drafts are separate | Keep native guide validator and history projection | Assistance method and recovery state are meaningful prescriptions/context, not generic load. Preserve attempt vs practice distinctions. |
| `bfit-first-pistol-squat-v1` | Journal-decoded plan, sessions, recorded sets, history and active-session state | Journal decoder supplies session/history structure and dates | Continue using the native journal decoder | Convert only after decoder semantics and every set/side/tempo/support field have an explicit mapping. Active sessions require disposition, not auto-completion. |
| `bfit-first-5k-dev-v1` | Running/walking plan, completed or pending sessions, history, reported prior activity | Epoch-day values; entries may be self-reported intake | Keep running-specific projection and labels | Keep running modality, distance, duration, and source (especially self-reported intake). Never convert distance/duration into lifting sets/reps. |
| `bfit-glutes-v1` | Eight-week A/B strength routine; per-visit move selections, loads, units, reps, effort, notes, completion, shortened/skipped/interrupted outcomes, check-ins | Visit IDs such as `1A` through `8B`; IDs do not prove a calendar date | Keep visit-keyed legacy history and current strength summary | A completed visit needs valid completion evidence. Preserve selected movement slots, per-movement load/unit/reps, outcome, notes and safety hold. Do not fabricate visit dates or treat skipped/shortened/interrupted as normal completion. |
| `bfit-mobility-draft-v1` | Movement plan/archive, side, level, reps, dated feedback, result, recovered/interrupted flags, settings and safety hold | Feedback entries have explicit dates; movement identity is key + side | Keep movement-feedback history separate from strength-session totals | Archive contains current movement history; avoid double counting plan/archive copies. Feedback results such as pain/unsure are safety signals, not ordinary completed sets. |
| `bfit.conditioning.public.v1` | Conditioning profile and budget; scheduled logs, dose/mode, effort, outside activity, prior reports, active session/timer and recovery flags | Epoch-day for logs; external activity and prior reports have distinct source labels | Keep modality-aware conditioning projection | Preserve run/circuit/swim restrictions, dose and recovery/warning fields. Prior-reported and outside activities must not be presented as completed BFit sessions. Active timer/session is interrupted/review-required. |
| `bfit-50plus-v1` | Activity preferences and weekly reviews, checks, sessions, confidence and review-required state | Week-indexed reviews, not necessarily individual dated sessions | Keep as a weekly check-in/progress family | Do not synthesize exercise sessions from activity preferences or weekly review answers. Retain confidence and review-required state. |
| `bfit-weekend-warrior-v1` | Four-week schedule; logs by week/slot with activity mode, done, note, interrupted state, plus timer attempt | Week/slot IDs; timer attempt may be unfinished; no reliable date in the key | Keep visit-keyed legacy session summary | Preserve Cardio/Biking/Swimming/HIIT/Strength mode and interrupted seconds. Do not treat a timer attempt as completed or invent a date. |

## Cross-cutting records

- `bfit-safety-v1:*`: preserve every safety record and its source/scope/hold semantics. Any unresolved or malformed safety evidence must keep the affected training in review.
- `bfit-nutrition-v1:<owner>`: keep under the separate nutrition row validator and owner-context rules. A Personal workout migration must not reinterpret nutrition data.
- `bfit-fixture-receipt:*`, `bfit-fixture-5k-attempt`, and `bfit-fixture-cutover-baseline-v1`: diagnostic/lifecycle evidence, not user-facing programs or workouts.
- `bfit-display-preferences-v1` / `display` / `training-focus`: presentation preference only, not training history.

## Progress projection guidance

A future unified Progress screen can place these family-specific projections beside Personal program attempts while preserving the source family and its units. It should show labels such as practice entries, running/walking sessions, completed routine visits, movement feedback, conditioning sessions, outside activities, and weekly reviews. It should not produce a single total workout count unless every included family has a defensible common definition.

## Conversion gate per family

Before converting any one family:
1. Freeze representative original rows as private test fixtures; do not put owner records in the public repository.
2. Validate the entire original row with its existing native validator.
3. Define a field-by-field mapping, including null/unknown values and fields that remain legacy-only.
4. Preserve source row, source key, original serialized bytes or an equivalent reversible archive reference.
5. Compare before/after history count, dates/visit IDs, units, movement identity, outcomes, safety holds and read-model output.
6. Prove idempotency and rollback; if any field cannot be mapped without guessing, keep that record legacy-only.
7. Enable the converted projection only after explicit owner review. Never dual-write legacy and Personal stores.

Until those gates pass, Personal programs and attempts remain a new collection family; legacy guide histories remain read-only inputs to Progress.
