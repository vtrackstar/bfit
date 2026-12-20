# BFIT workout import source-workbook coverage

Status: private draft implementation on `phase-2/personal-app-ui-refresh-2026-12-18` / PR #225. The candidate includes explicit review, local save, shared-engine execution, typed result persistence, and runner resume paths; it is not production-released. The history journey verified the original completed Squat label, earlier partial Squat attempt, and later substituted Goblet squat with its reason. The browser then passed production IndexedDB/Safety, real XLSX/DOCX, import review/fallback, service-worker install/activation, reload/control and offline reopen. Its final failure was a stale test assertion expecting authority revision 7 when the actual valid sequence had revision 14. Test commit `f4f285dabcd783fab85af68ba50c56747f6ddd08` now compares the entire online authority snapshot with the offline-reloaded snapshot, including revision and all rows. Exact-head rerun is queued; full browser qualification is not yet passed. PR #191's current guest source pin was reconciled against production readback artifact `17332043802`: 218 inventory assets verified with zero byte/hash mismatches; 163 offline-cohort assets, with the account page excluded. See [IMPORTER-DEPLOYMENT-HANDOFF.md](IMPORTER-DEPLOYMENT-HANDOFF.md). Visual/accessibility, WebKit, backup/offline cross-browser, physical-device acceptance and final UI handoff remain open. Nothing here authorizes merge or production deployment.


## Source layouts inspected

| Source workbook | Observed layout | Import route | Important handling |
|---|---|---|---|
| `Fall 2012 Phase 5 Peak One Indoor Arkansas Invite(1).xlsx` | 37 worksheets, athlete/group tabs, repeated four-week blocks arranged horizontally, merged titles, exercise labels paired with adjacent set/load cells | `interpret-athlete-horizontal-xlsx.mjs` | Preserves athlete/group context, session section titles, week identity, per-set load/repetition cells, and original cell addresses. Emits a shared workout-engine review plan. |
| `Ethan's Road to 50 Feet.xlsx` | 11-sheet workbook; `Workout Calendar` has Phase, Microcycle, Cycle Week, Week Number, Week of, and Monday–Sunday columns; phase/microcycle/day entries use merged cells and formula-backed dates | `interpret-ethan-calendar-xlsx.mjs` | Resolves only date/week values already cached by the workbook reader, expands merged phase/microcycle/day context, preserves the full coach-authored daily cell and source coordinates, and creates dated review-only engine sessions. The day-cell text is not yet decomposed into independently executable exercises. |
| `2017-2018 Rickards-1.xlsx` | Four sport-group sheets; weeks in rows, weekdays in columns; merged multi-day event/recovery cells | `interpret-weekly-matrix-xlsx.mjs` | Preserves week/day and exact workout descriptions. Expands merged event cells across covered weekdays. Ambiguous workout shorthand remains a review instruction rather than guessed prescriptions. Emits a shared workout-engine review plan. |
| `Washed to Worldclass Update (2).xlsx` | Current 8-week rebuild workbook; `Training Plan` contains a 56-day master schedule plus a detailed daily table with Focus/Main/Hip/PM/Guardrail rows and extended plyometric/contact columns | `interpret-training-plan-xlsx.mjs` and `training-plan-program-candidate.mjs` | Retains schedule and daily detail separately, classifies explicit exercise/mobility candidates versus coaching instructions, and preserves contact counts, cues, purpose, lookup provenance, and guardrails. Ambiguous rows stay unclassified. |
| `Washed_to_World_Class_Capstone_DEMO.xlsx` and `Washed_to_World_Class_Capstone_WITH_SALES_INSIGHTS.xlsx` | Eight- or seven-sheet coaching workbook with 56-day Training Plan, settings, daily log, weekly summary, benchmarks, dashboard, and optional sales insights | `interpret-daily-plan-xlsx.mjs` for the simple 56-day Training Plan; existing `interpret-training-plan-xlsx.mjs` for the separate two-table Training Plan profile | Reads the exact supported date formula only when the literal Settings start date is present. Keeps composite session instructions, recovery instructions, mobility focus, and cues distinct. Sample/demo data is not treated as real athlete history. |
| `BFit_Programming_Dose_and_4Week_Tracker.xlsx` | Dose library, prescribed-load benchmark, 4-week planner, decision rules, sources | Explicit planning/reference profile in `browser-xlsx-review-bridge.mjs` | Recognized as planning guidance, not falsely converted into daily exercises. |

## Shared execution model

All recognized workout profiles can produce a review-only `bfit-workout-engine-plan-v1` candidate where their structure supports it. The engine retains typed prescriptions, source details, and session context. The athlete-horizontal profile additionally carries individual set rows into execution queue candidates through `setDetails`, so ramping loads are not collapsed into one average or one guessed load.

The common engine currently supports typed work targets including reps, contacts, distance, duration, distance-plus-time, and work/recovery interval metadata. Per-set horizontal workbook prescriptions retain each set's own load and repetition target. It preserves source-authored fields that are not yet executable in the runner.

## Review boundaries

- Formulas are never evaluated. Only explicitly supported formula patterns may be interpreted using literal source values.
- Merged cells, hidden rows/columns, formula cells, unknown columns, and ambiguous source notes remain provenance or review issues.
- A workout description such as an interval ladder is not silently converted into exact set/repetition/distance fields unless the source structure supplies those values unambiguously.
- Athlete tabs must be selected explicitly in multi-sheet workbooks; the importer must not silently choose a person or group.
- Source interpretation remains review-first and requires explicit approval. The private candidate has separate explicit save authority and a shared typed runner that records actual results into Personal history. Approval of source rows is not itself a save; saving is not itself execution. Keep production publication gated until exact-head CI and physical-device acceptance pass.

## Persistent source-file retrieval

Original coach workbooks are retained in the user's ChatGPT Library, not copied into the public app or committed to the repository. To continue importer work in a later conversation, search the Library by the exact source filenames in this table and materialize the original file bytes into the working environment. Do not ask the user to re-upload a source already present in the Library, and do not treat temporary working copies as the archive.

## Regression entry point

Run `node technical/workout-import/workbook-import-regression-suite.mjs` in the repository environment. The suite aggregates shared engine, execution, Ethan phase/microcycle calendar, weekly matrix, athlete-horizontal, daily-plan, two-table Training Plan, and XLSX assembly regressions. CI status must be checked separately; a regression file existing is not evidence that it has run.
