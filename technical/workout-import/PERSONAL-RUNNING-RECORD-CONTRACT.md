# Personal recreational-running record contract candidate

**Status:** design candidate only. It is not a live Personal record type, IndexedDB writer, workout runner, or Progress integration.

## Why this is separate

The current candidate Personal movement contract and native runner qualify only repetition-based and loaded-repetition execution. A recreational running plan needs distance, elapsed duration, pace, effort, and interval work/recovery semantics. Reusing the lifting record would silently lose meaning; adding a second workout engine would split Personal history. Neither is acceptable.

## Proposed program boundary

A future versioned record should be a distinct sport-specific program definition stored through the existing Personal snapshot/revision authority:

- schema: explicit version, initially 1
- sport: exactly recreational-running
- title: user-editable program title
- source: import format and source provenance; never store an unbounded raw document
- schedule: ordered weeks and day entries
- scheduleSemantics: exactly planned-prescription-only; planned sessions are not completed history

Each day entry should carry a stable ID, week/day/date context, activity kind, source references, and a running-specific prescription. Activity kinds are run, rest, cross-training, strength, or other. A rest entry has no run prescription. Strength/cross-training notes remain ancillary activities and are not translated into run metrics or lifting movements.

## Running prescription fields

Keep each field independent and nullable:

- Distance: numeric value plus original unit (mi, km, m); never convert units silently.
- Duration: numeric value plus unit (s, min, h); never derive it from distance and pace.
- Pace: original value and unit/basis (for example, min/mi or min/km); do not derive it from speed.
- Effort: source wording and optional explicit scale metadata; no invented training zones.
- Session type: source wording plus a controlled category (easy, long, recovery, interval, tempo, fartlek, race, other) only after explicit review.
- Intervals: ordered work/recovery segments, each retaining raw wording and independently structured values only when the source explicitly supplies them.
- Warm-up, cool-down, cross-training, mobility and notes: separate source-preserving fields.

Unknown, contradictory, partial, or ambiguous values remain review blockers. An interval phrase such as “repeats with recovery” must not be turned into a count, duration, or pace unless each value is explicit. The source wording and units remain available beside every normalized value.

## Execution and history boundary

A future run recorder must use the existing Personal authority and Progress history, not a parallel database or local-storage key. It needs explicit user input and qualification for:

- completed distance and its unit
- elapsed duration and timer behavior (including pause/resume)
- pace calculation from actual distance and elapsed time, with unit/basis explicit
- interval segment progression, work/recovery timing, and interruption/resume
- partial runs, skipped segments, manual corrections, and incomplete sessions
- offline persistence, revision conflicts, reload, and Progress aggregation

Planned prescription and actual performance must be separate records. A plan edit must not rewrite completed history. A completed run must not be inferred from opening or starting a plan.

## Required acceptance before enabling save/run

1. Reconcile the current deployed guest snapshot validator, allowlist, shell projection and migration behavior.
2. Add a strict versioned Personal running-program record and separate running-session history record through the existing revision transaction.
3. Extend the existing Personal workout navigation and recorder rather than introducing a second runner.
4. Prove import → review/correction → save → reload/offline reopen → record a run → interrupt/resume → complete → reload → Progress readback.
5. Verify mixed units, distance-only, duration-only, pace-only, intervals, rest days, cross-training, incomplete prescriptions, and source provenance.
6. Test physical iOS Safari and Android Chrome, plus rollback/migration behavior for existing Personal records.

Until all gates pass, the running adapter remains review-only. This document does not authorize a merge, deployment, or change to the public guest app.
