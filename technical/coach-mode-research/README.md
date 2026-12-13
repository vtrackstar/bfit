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

## 2026-12-13 — original-format structural inventory and relational preview
Source access update: six sources accessible, five uploaded original-format packages and one native sheet. Source A is a connected scaffold snapshot, not verified to be the owner's populated current workbook. Full main plan range and schedule/log reads produced 28 empty session scaffolds and 224 empty exercise scaffolds, zero meaningful sessions/actual observations. Do not assign completion or missed status. No source content or identifiers published.
- `layout_inventory.py` (blob 91dcbde82dfa94913d6685e0e822cc2680ac9a21) extracts bounded OOXML XLSX cells, raw formula/cache distinctions, merges, visibility and DOCX paragraph/table order and grid spans. No formula evaluation, link fetching, arbitrary archive extraction, persistence or write authority. `test_inventory.py` and `test_candidates.py` exact repository bytes verified against tested local sources; 16/16 Python unittest cases passed locally. Run from this folder: `python -m unittest -v`.
- All five uploaded packages parsed locally: 23 XLSX sheets, 15 hidden, 2,701 merge ranges, 16,004 formula cells; two DOCX tables plus paragraph blocks. Four horizontal layouts detected; 114 visible text-cell candidates, 38 hidden candidates held. These counts are cell candidates, not workouts, confirmed history, or completed mapping. Ancillary and unknown sheets held; glossary, merged-axis inheritance, multi-line prescription semantics, dates/style conversion, formula/cache freshness, nested tables and exact document scope not normalized. No actual athlete data copied to repository.
- `relational-preview.mjs` (blob ee38355e7575e3d1f5bc27cf23cc40188a5c60ee) exact-header research join of session/exercise/set source IDs, scaffold suppression, orphan/duplicate/missing-unit holds, blank vs zero, no inferred completion. 10/10 synthetic JavaScript checks passed and readback passed; actual native three-tab snapshot produced zero meaningful candidates and zero observations, 28/224 scaffolds excluded. No native account or program writes. Not a general automatic ID mapper, formula-aware sheet reader, semantic validation engine or deduplication across imports. The current code retains raw review fields only; source widths/unknown fields/format variations need stronger validation before release.
- Previous 32/32 delimited tests remain historical evidence. New 26/26 structural and relational checks are independent of active release, no CI claimed. No I01–I20 full qualification; next implement review-bound normalized exercise/session records, explicit merged-axis context and section selection, independent expected-output comparisons, history reimport/diff, authorization, resource limits and accessibility. Harden OOXML parser further (unsupported parts, style dates, rich content, cumulative output, relationship targets, archives and malformed input) before any untrusted upload endpoint. Actual current populated source A and independent full ground truth remain outstanding. No youth/clinical activation.
- Rechecked main canonical current-state blob 04135eeb42465198d507efcec9d42dd9a58ae3a4: Step 2 qualified, Step 3/Q00 open; recurring authenticated writes, two-client synchronization, advanced journal integration still unqualified. Do not modify pinned runtime, migrations, deployment, main app or release gates. Reconcile exact deployed engine after LT-A. No added spending.
