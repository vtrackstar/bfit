## December 21, 2026 — exact private-original qualification inventory

Active importer PR: [#238](https://github.com/vtrackstar/bfit/pull/238), branch `fix/import-save-engine-plan-date`. Latest fully verified functional head: `4a84d81be73580cf166bd0ef3eb45c0b89f8943d`; current branch head `68ee6a2a8acc6a447325b040bf02737288d7b51c` only removes temporary test diagnostics from that verified code. PR remains draft/open/unmerged; no production deployment. Verified evidence on the functional head: 375/375 importer regression checks passed; DOCX Personal contract pipeline passed, including L.P. exercise-level AM/PM parsing and M.C. full-document program-boundary checks; Chromium coaching/browser DOCX qualification passed; guest integration source checks, technical foundation, synthetic backend, and sealed guest offline qualification passed. Personal import browser qualification and site smoke are still in progress; exact-original browser upload/save/reload/offline verification and physical-device acceptance remain outstanding.

The following exact originals were recovered from the user's Library and materialized locally on December 21, 2026. On this pass, all six original byte streams were materialized into a private working directory and re-inspected with native XLSX/DOCX readers; SHA-256 fingerprints were calculated locally to distinguish the exact source bytes. The structural facts below come from those original bytes, not generated CI fixtures. **Status for every file: structural inspection only; exact browser import, explicit save, persisted-record reopen, and saved Week 1 verification are still pending.**

| Exact original | Confirmed source structure | Required browser qualification / fidelity risks |
|---|---|---|
| `L.P. (womens XC).docx` | 8 columns: Monday–Sunday plus week label; 3-row table with day-type overview and Week 1 content; AM/PM sessions; strength, running, recovery, interval and circuit prescriptions in long multiline cells. | Preserve all seven days, AM/PM distinction, multiple sessions on Tuesday, mixed cardio/circuit content, running prescriptions, and yoga/recovery days. Must not convert all text to lifting movements or flatten AM/PM into one ambiguous session. |
| `M.C. Workout (Mens T&F, TJ).docx` | 6 columns: Monday, Tuesday, Thursday, Friday, Wednesday/Saturday; 3-row schedule table plus 143 top-level paragraphs; dense multi-part sessions, circuits, plyometrics, strength and hip mobility. | Preserve combined Wednesday/Saturday label as written, all exercise/circuit blocks, rest intervals, per-leg prescriptions, loads/intensity notes, and paragraph/source provenance. Check whether top-level paragraphs contain material beyond the table and ensure no content is silently skipped. |
| `2017-2018 Rickards-1.xlsx` | 4 sheets: Wrestling, Jumpers, Mid Distance, Sheet for Mattie; weekly rows × weekday columns; merged multi-day event/recovery cells occur in the source family. | Require explicit sheet selection. Check all seven days where present, week labels/date ranges, blank/rest days, event and break labels, and shorthand. Do not treat non-exercise events as movements or silently omit merged-cell context. |
| `College_Jumper_56_Day_Foundation_Workbook_CONTACTS_CORRECTED.xlsx` | 7 sheets: Mobile, Today, Training Plan, Movement Benchmarks, Summary, How This Was Coded, Nutrition Tracker. Training Plan has a 56-day master schedule with date/day/week/phase, Primary Session, Ankle/Lower Leg, Sprint Work, Jump/Plyo, Optional Dunk, Recovery, Contacts and Guardrail columns. | Explicitly select Training Plan, not dashboard/nutrition/reference sheets. Preserve every dated day and all parallel categories, contact counts, guardrails and original long session descriptions. The detailed exercise table must retain date/order/section/exercise/prescription/cue/purpose where present. Keep non-executable composite instructions review-only. |
| `Washed_to_Worldclass_PLYO_AUDITED.xlsx` | 17 sheets including Training Plan and Workout Plan; Training Plan contains a 56-day master schedule and a separate daily-detail table with Focus/Main/Hip-PM/Madden or football-IQ/Guardrail categories and exercise-level prescription/cue/purpose/lookup fields. | Explicitly select the correct source sheet/profile. Reconcile master schedule dates against detailed rows; preserve Focus rows, Main exercises, Hip/PM, coaching/learning notes, guardrails, contacts and source lookup IDs. Avoid importing duplicate dashboard/log views as additional workouts. |
| `Fall 2012 Phase 5 Peak One Indoor Arkansas Invite(1).xlsx` | 37 sheets: team/group sheets plus athlete sheets; repeated four-week horizontal blocks, merged titles, exercise names and adjacent set/load/repetition cells. Individual athlete sheets vary in width (about 40–61 columns) and row count. | Require explicit athlete/group sheet selection. Preserve week identity and each paired load/repetition cell separately; do not collapse ramping sets to one average. Verify merged headings, group/event context, athlete identity and all populated cells outside recognized blocks. |

All six files are below the current 2 MB browser file-size ceiling. The Fall 2012 workbook has 37 sheets (under the 50-sheet ceiling); the Rickards and Washed workbooks have 4 and 17 sheets respectively. This only establishes compatibility with top-level size/count limits. It does not establish successful browser parsing, profile recognition, save eligibility, or source fidelity.


### December 21 byte-level reinspection

The six originals were materialized successfully with no file-byte or MIME conversion. Exact sizes and structural checks from this pass:

| Original | Bytes | Reconfirmed structure |
|---|---:|---|
| `2017-2018 Rickards-1.xlsx` | 14,194 | 4 sheets; all four sport/group tabs contain populated schedule grids. |
| `M.C. Workout (Mens T&F, TJ).docx` | 12,825 | 143 top-level paragraphs plus one 3 × 6 table. Paragraph content must be checked alongside the table, not treated as ignorable document decoration. |
| `College_Jumper_56_Day_Foundation_Workbook_CONTACTS_CORRECTED.xlsx` | 28,729 | 7 sheets; Training Plan has 58 dated rows: two Week 0 re-entry days (R1/R2) followed by Day 1 through Day 56. Its schedule uses 12 columns: Date, Day, Week, Phase, Primary Session, Ankle/Lower Leg, Sprint Work, Jump/Plyo, Optional Dunk, Recovery, Contacts, Guardrail. Do not truncate this to 56 calendar rows or drop R1/R2. |
| `L.P. (womens XC).docx` | 8,684 | 2 top-level paragraphs plus one 3 × 8 table. The table carries the seven-day schedule, AM/PM content, and dense Week 1 prescriptions. |
| `Washed_to_Worldclass_PLYO_AUDITED.xlsx` | 202,371 | 17 sheets; Training Plan has a 56-day master schedule and a parallel daily-detail table. The detail table contains 592 populated data rows (Focus, Main, and Hip / PM categories, plus its header); both halves must be reconciled by date and order. |
| `Fall 2012 Phase 5 Peak One Indoor Arkansas Invite(1).xlsx` | 391,719 | 37 sheets; 411 populated cells on Throws Red and populated athlete/group sheets with different horizontal block widths. Requires explicit sheet selection and cell-level set/load/repetition review. |

These measurements strengthen the structural inventory only. They do not demonstrate that the browser importer can parse, classify, save, reopen, or render these files correctly. In particular, the College Jumper workbook is not simply 56 rows: its two dated re-entry days precede the 56 numbered training days. The Washed workbook's master schedule and 592-row detail table are separate source structures and must not be flattened into a single guessed exercise list.


### Current browser routing and multi-sheet qualification scope

The exact schema routing has been corrected and exercised in browser CI with representative fixtures:

- **College Jumper daily-column workbook:** the 12-column schema is now detected and routed through `interpretDailyColumnTrainingPlanSheet` before the generic daily-plan interpreter. The Personal program candidate keeps the two preparatory days separate from the 56 numbered days and retains all 12 source fields, including Jump / Plyo and Contacts. It remains unclassified/source-only until explicit human mapping; the browser test confirms no executable movements are invented.
- **Two-table Training Plan workbook:** the exact A:H master headers plus J:Q daily-detail headers are detected and routed through `interpretTrainingPlanWorkbookSheet` before the simpler eight-column daily-plan interpreter. This matters because the first eight columns alone can look like a valid daily plan. The browser regression uses literal consecutive dates and weekday labels so the generic parser would also accept the master table; the test confirms the dedicated two-table path wins and retains 56 master dates plus 592 detail rows.
- **Washed source structure:** the 592 detail rows are 56 Focus rows, 396 Main rows and 140 Hip / PM rows across 56 unique dates. Madden / Football IQ and Guardrail are master-schedule fields, not additional detail-table sections. The Training Plan sheet has no hidden rows/columns or formulas in the inspected source.
- **Fall 2012 workbook:** all 37 sheets are populated. Across the workbook there are 13,282 populated cells, no hidden rows/columns, and no sheet exceeds 61 columns or 59 rows. Every sheet has at least three horizontal week-header rows with 12 week labels per row; four sheets have four week-header rows and the remaining 33 have three. The merged-cell interpreter's structural preconditions are present on all 37 tabs. This supports, but does not replace, per-tab browser qualification.
- **Rickards workbook:** all four tabs are populated and have different widths: Wrestling (16 × 7; 91 populated cells), Jumpers (17 × 8; 74), Mid Distance (17 × 10; 74), and Sheet for Mattie (19 × 7; 84). Each tab requires explicit selection and separate review.

For exact-original browser qualification, do not count a multi-sheet workbook as fully qualified after testing only one tab. The Rickards workbook needs all four populated tabs checked. The Fall 2012 workbook needs all 37 populated tabs checked, or a documented tab-by-tab result proving every sheet follows the same supported interpreter profile with no held exceptions. College Jumper and Washed require explicit selection of their Training Plan sheets; M.C. and L.P. each require the full DOCX document, including paragraphs and tables.

Current CI on code head `462aab31` reports 373/373 importer regression checks passed. Current-head coaching/browser qualification passed the College Jumper daily-column route (2 re-entry days plus 56 numbered days), the literal-date two-table precedence case (56 master dates plus 592 details), DOCX bridge/pipeline, representative M.C./L.P. wide layouts, Personal XLSX/DOCX review and save journeys, one-workout builder, typed sprint import, incomplete-row recovery, individual/bulk/approve-all review, and explicit save/readback. These are generated or representative browser fixtures, not the six exact private originals. Exact-original browser upload/save/reopen and Week 1 comparisons remain pending.\n\nDOCX line-break fidelity: the current parser splits explicit line breaks and multiple paragraphs into separate review movements while retaining the full original cell text, paragraph text, paragraph index, line index, source row and source column. AM/AM(1)/AM(2)/PM labels are retained as time-block metadata rather than conflated with superset groups. Circuit round counts and rest/work instructions are source notes, not fake exercises. Nested tables and page/column breaks remain HOLD conditions.

### Exact-original pass criteria

A file is not qualified merely because the browser accepts it or shows a preview. For each exact original, retain evidence of:

1. Exact file identity (original filename and bytes), browser selection and correct sheet/profile selection.
2. Every source week/day/session and populated exercise/detail row accounted for; blank, rest, event, recovery, focus and coaching-instruction rows classified without invention.
3. Original source values and provenance visible during review, including sheet/cell or paragraph/table location and full notes.
4. Ambiguous, unsupported or unmapped content held for explicit review; no silent dropping, flattening or conversion to guessed exercises/prescriptions.
5. Explicit user approval and save into Personal, with saved-record readback.
6. Reopen the saved record after reload; verify the generated Week 1 table comes from the persisted BFIT record, not merely the source preview.
7. Compare every Week 1 day and every saved exercise/prescription/parallel category against the original; record discrepancies and resolve or HOLD.
8. Verify the saved record remains available after offline reopen in the sealed guest app.

Automated CI fixtures remain useful regression evidence but are not substitutes for these six exact-original browser roundtrips. Do not copy private originals into public repository fixtures or public artifacts. XLSM and PDF are not enabled in the current browser picker.

---

# BFIT workout import source-workbook coverage

### Historical note: PR #225 (superseded; not the current PR #238 release status)

Status recorded for the earlier private draft implementation on `phase-2/personal-app-ui-refresh-2026-12-18` / PR #225. The candidate includes explicit review, local save, shared-engine execution, typed result persistence, and runner resume paths; it is not production-released. The history journey verified the original completed Squat label, earlier partial Squat attempt, and later substituted Goblet squat with its reason. The browser then passed production IndexedDB/Safety, real XLSX/DOCX, import review/fallback, service-worker install/activation, reload/control and offline reopen. Its final failure was a stale test assertion expecting authority revision 7 when the actual valid sequence had revision 14. Test commit `f4f285dabcd783fab85af68ba50c56747f6ddd08` now compares the entire online authority snapshot with the offline-reloaded snapshot, including revision and all rows. Exact-head rerun is queued; full browser qualification is not yet passed. PR #191's current guest source pin was reconciled against production readback artifact `17332043802`: 218 inventory assets verified with zero byte/hash mismatches; 163 offline-cohort assets, with the account page excluded. See [IMPORTER-DEPLOYMENT-HANDOFF.md](IMPORTER-DEPLOYMENT-HANDOFF.md). Visual/accessibility, WebKit, backup/offline cross-browser, physical-device acceptance and final UI handoff remain open. Nothing here authorizes merge or production deployment.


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

## DOCX layout handling added to the importer

The current DOCX path distinguishes the two supplied weekly-table shapes rather than assuming every second row is a warm-up:

- **M.C. layout:** the `W` row and slash-delimited warm-up labels are retained as section notes. Main-session cells split on top-level slash separators while slashes inside parentheses remain part of the exercise cue. Multi-paragraph and line-separated cells retain source row, column, paragraph, line and segment provenance. The full-document test also covers pre-table GPP warm-up paragraphs, the GPP table, and later Weekend Warrior and Combo Linebacker program sections.
- **Circuit handling:** a circuit heading such as `Weight Room Circuit - 3 rounds of every station` becomes the group label `Weight Room Circuit`; the round instruction is retained separately as a circuit-prescription note. Work/rest/lap instructions remain source notes rather than becoming fake exercises. Slash-delimited dash separators are preserved as notes, not emitted as empty movements.
- **L.P. layout:** the blank-labeled day-overview row is recognized as AM/PM schedule context and is not misclassified as a warm-up row. The DOCX bridge routes this layout through the paragraph-level exercise parser, not the generic weekly-matrix cell parser. It creates 15 separate Week 1 AM/PM sessions, splits the individual exercises into movements, preserves AM(1)/AM(2) distinctions, and keeps the unprefixed Thursday circuit in AM because the overview explicitly says AM. Circuit work/rest instructions and the original overview remain source notes.
- **Weekly-matrix fallback:** when a weekly-grid cell contains leading text before a later AM/PM marker, that text is no longer discarded. It is assigned to AM only when an explicit day overview supplies that evidence; otherwise it remains an unassigned review block.
- **Prescription parsing:** leading `2x` ladder notation is treated as a set count, while leading `10x` drill notation is treated as repetitions. Parenthesized section names and trailing-hyphen labels are normalized without discarding the original source text.

Synthetic parser and Chromium browser fixtures cover these structures. The importer regression suite passed 375/375 on functional code head `4a84d81be73580cf166bd0ef3eb45c0b89f8943d`. The DOCX Personal contract pipeline and Chromium coaching/browser qualification also passed on that head. These fixture results do **not** complete the six exact-original upload/save/reload/offline qualification gate below.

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
