# BFIT workout import source-workbook coverage

Status: review-only development candidates on `phase-2/personal-app-ui-refresh-2026-12-18`. Nothing in this document authorizes saving, publishing, or executing imported workouts.

## Source layouts inspected

| Source workbook | Observed layout | Import route | Important handling |
|---|---|---|---|
| `Fall 2012 Phase 5 Peak One Indoor Arkansas Invite(1).xlsx` | 37 worksheets, athlete/group tabs, repeated four-week blocks arranged horizontally, merged titles, exercise labels paired with adjacent set/load cells | `interpret-athlete-horizontal-xlsx.mjs` | Preserves athlete/group context, session section titles, week identity, per-set load/repetition cells, and original cell addresses. Emits a shared workout-engine review plan. |
| `2017-2018 Rickards-1.xlsx` | Four sport-group sheets; weeks in rows, weekdays in columns; merged multi-day event/recovery cells | `interpret-weekly-matrix-xlsx.mjs` | Preserves week/day and exact workout descriptions. Expands merged event cells across covered weekdays. Ambiguous workout shorthand remains a review instruction rather than guessed prescriptions. Emits a shared workout-engine review plan. |
| `Washed_to_World_Class_Capstone_DEMO.xlsx` and `Washed_to_World_Class_Capstone_WITH_SALES_INSIGHTS.xlsx` | Eight- or seven-sheet coaching workbook with 56-day Training Plan, settings, daily log, weekly summary, benchmarks, dashboard, and optional sales insights | `interpret-daily-plan-xlsx.mjs` for the simple 56-day Training Plan; existing `interpret-training-plan-xlsx.mjs` for the separate two-table Training Plan profile | Reads the exact supported date formula only when the literal Settings start date is present. Keeps composite session instructions, recovery instructions, mobility focus, and cues distinct. Sample/demo data is not treated as real athlete history. |
| `BFit_Programming_Dose_and_4Week_Tracker.xlsx` | Dose library, prescribed-load benchmark, 4-week planner, decision rules, sources | Explicit planning/reference profile in `browser-xlsx-review-bridge.mjs` | Recognized as planning guidance, not falsely converted into daily exercises. |

## Shared execution model

All recognized workout profiles can produce a review-only `bfit-workout-engine-plan-v1` candidate where their structure supports it. The engine retains typed prescriptions, source details, and session context. The athlete-horizontal profile additionally carries individual set rows into execution queue candidates through `setDetails`, so ramping loads are not collapsed into one average or one guessed load.

The common engine currently supports typed work targets including reps, contacts, distance, duration, distance-plus-time, and work/recovery interval metadata. It preserves source-authored fields that are not yet executable in the runner.

## Review boundaries

- Formulas are never evaluated. Only explicitly supported formula patterns may be interpreted using literal source values.
- Merged cells, hidden rows/columns, formula cells, unknown columns, and ambiguous source notes remain provenance or review issues.
- A workout description such as an interval ladder is not silently converted into exact set/repetition/distance fields unless the source structure supplies those values unambiguously.
- Athlete tabs must be selected explicitly in multi-sheet workbooks; the importer must not silently choose a person or group.
- The imported plans and execution queues remain review-only. No persistence, local history write, or live workout execution is authorized by these candidates.

## Regression entry point

Run `node technical/workout-import/workbook-import-regression-suite.mjs` in the repository environment. The suite aggregates shared engine, execution, weekly matrix, athlete-horizontal, daily-plan, two-table Training Plan, and XLSX assembly regressions. CI status must be checked separately; a regression file existing is not evidence that it has run.
