# Isolated Coach Mode import research — 2026-12-12
Post-launch research only, outside the active release and independent Step 1 freeze. No production app, database, permissions, secrets, CI workflow, hosted service or paid resource changed. Based on draft PR #145 at 2b0015870ff0f6bd9ef68e510271eb38aa07144a. Prototype pinned at c4469b45256858ac8d1af9cba60b85a39ffa60e1; readback blob 661023b5e800bcac5191e3aee86b445792d83492.
## Executed evidence
- PASS — combined multi-session and notes
- PASS — zero vs blank
- PASS — prescription never infers completion
- PASS — history only not prescription
- PASS — blank status not inferred
- PASS — unknown column preserved and held
- PASS — duplicate ids held
- PASS — missing id held
- PASS — ambiguous date held
- PASS — invalid calendar date held
- PASS — unit mismatch held
- PASS — missing unit held
- PASS — formula-like text held
- PASS — quoted newlines and escaped quotes
- PASS — tab-separated input
- PASS — malformed quote rejected
- PASS — duplicate aliases rejected
- PASS — oversize rejected
- PASS — selected mode cannot silently discard actual
- PASS — no records held
- PASS — no authority even when no issues
- PASS — input unchanged and deterministic
- PASS — effort, hold, rest, terrain, equipment
- PASS — rest weight unit rejected
- PASS — metric dimension mismatch held
- PASS — unknown metrics not guessed
- PASS — seconds aliases compatible
- PASS — zero time preserved but held
- PASS — effort above supported range held
- PASS — zero prescribed sets held
- PASS — row count bound
- PASS — source row width mismatch preserved
32/32 passed in isolated JavaScript evaluation of the retrieved exact function definitions. Node entrypoint and repository CI have NOT been executed. Tests are synthetic, authored alongside prototype; no independent held-out fixture or browser qualification yet. Run locally with `node technical/coach-mode-research/import-preview.mjs`.
## Capability and boundaries
Strict delimited CSV/TSV flat table only; explicit header aliases, preserved raw cell/column/record coordinates, phase/week/day/session, exercise/context, typed candidate fields, prescription-only/history-only/combined modes, issue list and mandatory review. Input limited to 500,000 JS characters, 5,000 data records, 64 columns, 8,192 characters per cell; rejects malformed quotes/NUL, ambiguous units and dates held; no evaluation, rendering or export of raw input. REVIEW_REQUIRED means no detected hold in supported shape, never publish approval. HOLD retains data for review; no writes or authorization. Source IDs currently require explicit source column for migration prototype; future identity derivation/mapping from original workbook required without manual re-entry; do not require a coach to add IDs to their spreadsheet. No unit conversion, arbitrary metric interpretation, validated performance or completion inference. Date-only records retain precision. SourceRow is CSV logical record number, not workbook/physical text line. Unknown fields preserved for review; no hidden output claiming safe completion. Basic formula-like detection is not full file/CSV export security. Numeric ranges and units are prototype assumptions; reconcile with actual program contract. No XLSX, formula cache, multi-tab/merged headers, history reconciliation, document extraction, UI, tenant isolation, real import or production compatibility yet.
## Actual source qualification
Exact-name Library search and alternate searches did not locate the complete originals; browsed relevant BFit Library and Drive source-recovery folder, not exhaustive of all accounts/files. Source A personal concurrent program, source B more populated jump workbook, source C document: HOLD original access. Do not use generated demo as ground truth, infer missing results, or publish personal or patient data. Use anonymized independent fictional fixtures for public tests.
## Next technical contract and architecture
One common canonical engine after LT-A review: adapter -> bounded staging/provenance -> independent normalization and exception review -> coach-confirmed versioned draft -> existing reviewed program/history writer only after authorization. Keep raw sources scoped and expiring; never use import as authoritative account evidence. Stable mapping based on source identity and reviewed record identity; separate source revision from program version and actual observation; idempotent compare/diff; explicit conflicts, no overwrite or replay. Tenant scope derived from trusted memberships, not input; no live SQL changes. Current roadmap defers schema reconciliation until launch; compare exact deployed contracts first. Prescriptions, athlete actuals, template copies, assignments, private media permissions and derived aggregates are different lifecycles. No alternate writer or second journal. Sprint coach and basketball PT are earliest prospective discovery users; PT synthetic only. Aunt January, school fictional summer demo and gym later remain opportunities. Next: source inventory/private ground truth; independent fixtures for horizontal/multi-tab XLSX layouts, safe parser limits, format detection, derived stable identity, split planned/actual, conflict/dedup, accessibility task design, tenant and load-model design. No claim I01–I20 or U01–U12 qualified.
