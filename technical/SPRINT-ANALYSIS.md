# Sprint analysis CSV contract (MVP preview)

A blank header-only starter file is available at [templates/sprint-test-template.csv](templates/sprint-test-template.csv). This is a coach-owned, manual-import format. The first implementation is a validation and analysis prototype only: it previews rows in memory, does not persist athlete data, and is not exposed in the public guest app.

## Required columns

| Column | Meaning |
|---|---|
| athlete_id | Stable coach-managed athlete identifier; do not rely on name alone |
| test_date | ISO date, YYYY-MM-DD |
| protocol_id / protocol_version | Exact test definition and revision |
| distance_m | Total measured distance in metres |
| total_time_s | Recorded total time in seconds |

## Optional columns

`athlete_name`, `group`, `session_id`, `start_type` (standing/flying/other), `rep_number`, `split_distance_m`, `split_order`, `split_time_s`, `surface`, `context`, `source`, `source_device`.

One row represents one timed effort. Repeat efforts use a unique rep_number within the athlete/session/protocol. Split observations may be represented on the same row; all three split fields must be present together. Multiple splits per effort are represented as multiple rows with distinct split_order values and the same rep_number; the import identity includes split_order. Do not fabricate missing splits, wind, GPS distance, device accuracy, or timing precision. Original raw values and source row numbers are retained in the preview/export.

## Comparability

The analysis groups results only when protocol ID, protocol version, distance, start type, surface and context match. Missing surface/context values compare only to other missing values. It reports descriptive best, mean, median, range and coefficient of variation for groups of efforts. These are summaries of recorded observations, not a fatigue/readiness assessment, injury prediction, causal training effect, prescription or athlete ranking. No conversion between different timing systems is implied.

## Prototype boundary

`preview_csv` is an in-memory preview. Rejected and duplicate rows include original row references and reasons. `analyze` and `export_csv` operate only on accepted observations. No database, authentication, multi-coach tenant boundary, upload endpoint, device integration or production write path is implemented.
