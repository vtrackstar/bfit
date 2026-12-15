# Native session runner candidate — review contract

**Status:** synthetic, review-only candidate; not the released BFit workout engine.

## Deliberate mapping boundary

The import parser's `metric` field describes a source-file observation metric (for example, time or distance). It is not automatically a BFit execution metric. The runner consumes a separate `executionMetric` value supplied by an explicit review decision. A review adapter may supply `executionMetricBySourceRow` keyed by the preserved source row; the mapping is never inferred from the source metric.

Currently qualified execution metrics:
- `repetitions`
- `loaded-repetitions`

Other metrics, including sprint/distance, timed duration and hold duration, remain on HOLD until a lossless native representation and runner interaction are qualified. Do not infer an exercise metric from the exercise name, movement kind or source column.

## Current candidate behavior

- Scalar or ranged sets and reps are represented as minimum/maximum targets.
- Loaded repetitions require explicit kg/lb, combined/per-implement load basis, and total/left/right side basis.
- Per-set actuals retain load units and bases; actuals using a different basis are rejected.
- Rest and tempo are retained as prescription metadata.
- Skipped sets require a reason and remain distinct from completed sets.
- A variable set range may be ended early only after the minimum number of completed sets.
- A session ended before every movement is addressed is marked `completed-with-skips` and lists remaining movements.
- Pure state transitions clone input and allocate no IDs, persistence authority, assignments or records.

## Required next integration

This candidate must not be copied into the live package as a second workout engine. The production implementation must be reconciled with the exact deployed guest package, use the existing IndexedDB snapshot/revision authority, add a strict versioned Personal program/session-history record type, and be surfaced through the same Personal workout runner and Progress read model. The end-to-end acceptance test is: create/import → review and correct → save → reload/offline reopen → run → complete or interrupt → reload → verify correct Progress history. Coach/Team later reuse this same program/session contract; assignment remains separate.
