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

## Projections and performance relationships (planned)

Research synthesis: [SPRINT-PROJECTION-RESEARCH.md](SPRINT-PROJECTION-RESEARCH.md) summarizes sports-science evidence, existing athletics tools, coaching/athlete field discussion, candidate relationships, and the validation plan. It is research guidance, not a validated model.


Treat projections as a first-class dashboard capability, but keep them separate from observed results. The first version should be an **evidence-backed estimate**, not an authoritative prediction.

Candidate use cases include:
- Event conversions, such as an athlete's 600m result informing an estimated 800m range.
- Approach/run-up conversions, such as a short-approach long-jump result informing a full-approach estimate.
- Split-derived projections, where valid intermediate splits support a clearly defined estimate of another distance or finish.
- Longitudinal projections based on an athlete's own comparable test history.

These are hypotheses to validate, not built-in conversion constants. Do not hard-code a universal multiplier (including a 600m-to-800m factor) or percentage (including a short-approach-to-full-approach factor) from anecdotal examples. Relationships may vary with athlete, event, training age, pacing, approach length, technical consistency, surface, wind, timing method and test protocol.

### Model/evidence contract

Every conversion or projection should record:
- Named source test and target outcome, units, protocol and version.
- Population and context used to derive it (event group, age/sex category only when appropriate and authorized, training level, surface, timing source, approach/pacing conditions).
- Number of athletes and observations, date range, inclusion/exclusion rules and missing-data handling.
- Formula/model version, validation method and last-reviewed date.
- Predicted range, point estimate if justified, and uncertainty/confidence information.
- Out-of-sample error (at minimum mean absolute error), systematic over/under-prediction, and performance by relevant subgroup where sample size permits.
- Whether the result is an anecdotal coach heuristic, an exploratory relationship, or a validated model.

### Validation rules

1. Start with transparent coach-supplied hypotheses and historical paired observations. Keep the original observations visible.
2. Compare like-for-like protocols and preserve the provenance of both source and target results.
3. Evaluate on held-out athletes or sessions; do not randomly split repeated observations from the same athlete across training and test sets.
4. Compare against a simple baseline (for example, the athlete's recent comparable result or group median). A complex model must demonstrate improvement over that baseline.
5. Report prediction error and bias, not just correlation. Correlation alone does not establish useful prediction accuracy.
6. Show the sample size and a prediction range. Suppress or label estimates as low-confidence when evidence is sparse, context differs, or the athlete is outside the validated range.
7. Do not extrapolate beyond observed performance/context ranges without an explicit warning. Revalidate when protocols, devices or populations change.
8. Never turn a projection into a readiness diagnosis, injury prediction, automatic training prescription or automatic athlete ranking.

### Dashboard presentation

Keep measured results visually distinct from estimates. A projection card should show the input test, estimated target range, model/evidence status, sample size, error/bias summary and a short explanation of limitations. Let a coach inspect the underlying paired observations. Filters must preserve comparability rather than silently combine incompatible groups.

## Prototype boundary

`preview_csv` is an in-memory preview. Rejected and duplicate rows include original row references and reasons. `analyze` and `export_csv` operate only on accepted observations. No database, authentication, multi-coach tenant boundary, upload endpoint, device integration or production write path is implemented. Projection models described above are planned and are not implemented by this prototype.
