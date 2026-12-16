# BFit universal program intake and adapter architecture

Status: architecture target with a private Personal integration slice now implemented and browser-qualified. This document describes the intended end-state; it does not claim that arbitrary-document interpretation, production persistence, Coach/Team workflows or release admission are live.

## Product decision

BFit accepts programs from BFit-authored plans, user-created workouts, coach-created plans and external files. All accepted sources converge on one native program model and one workout execution/history engine. Source-specific interpretation and assessment/progression remain in adapters; the runner does not need to know how a plan was authored.

The goal is broad compatibility, not a promise that every file can be interpreted perfectly. Unknown or ambiguous content must survive intake and be shown for review. It must never be silently dropped, guessed into a different exercise prescription, or made executable merely because a parser found text.

## Four separate layers

1. **Source package** — immutable original file or structured input, filename/type, content hash, import time, source metadata, extraction inventory, and provenance references. Keep raw source rows, cells, page/slide/table/paragraph coordinates and unrecognized text. Never execute macros, formulas, embedded scripts or external links.
2. **Program definition** — reusable template: name, author/source, ordered phases/weeks/days/sessions, movement blocks, rest/non-training markers, notes and intended schedule. It is not a user's current plan.
3. **Adapter + configuration** — an adapter interprets a source type or BFit program family. It owns parsing/mapping, assessment/intake, constraints and progression policy. Assessment output and user edits produce a versioned configuration. Keep both original assessment answers and resulting decisions with provenance.
4. **Active program instance + history** — an instance is a particular configured plan assigned to a person and start date. Execution writes set/session observations to append-preserving history. Reassessment or editing creates a new configuration/instance version; it must not rewrite completed history or the original definition.

Coach/team assignment, publishing and roster management are later workspace actions around the same program definition and runner. They are not part of import or program creation.

## Program adapter types

Use explicit adapter IDs and versions, not scattered source-specific conditionals:

- `manual-workout`: user builds a single workout or multi-session plan in the app.
- `delimited-import`: CSV/TSV mapping and session assembly.
- `spreadsheet-import`: XLSX/ODS workbook and sheet/table selection, header mapping, formulas treated as untrusted displayed values only.
- `document-import`: DOCX and text-based PDF extraction with paragraph/table/page provenance.
- `bfit-adaptive:<program-family>`: existing guide-specific assessment and progression rules (push-up, pull-up, pistol squat, 5K, mobility, conditioning, glutes, Weekend Warrior and future families).
- `personalized-bfit`: coach-authored or system-generated individualized plan with explicit intake/configuration.
- `coach-authored`: later Coach/Team authoring and import adapter.

Each adapter implements a small stable contract: inspect source, extract candidate structure, map concepts, validate, collect assessment/configuration, and produce a versioned native program definition. An adapter may declare capabilities it can safely interpret. It must return held items for unsupported prescription modalities rather than forcing them into repetitions.

## Universal movement and session model

The native model must be extensible and modality-aware. Do not make repetitions the only valid prescription. A movement/block can retain:

- identity and display name; aliases; order; role (main, accessory, warm-up, conditioning, recovery, test, etc.); category and equipment;
- prescription modality and typed target(s): repetitions, loaded repetitions, duration, distance, sprint/interval, isometric hold, jump/throw contacts, pace/speed, velocity, percentage/intensity, RPE/RIR, or coach-defined/custom;
- set/round/interval structure, ranges, work:rest, rest, tempo, side/laterality, load value/unit/basis, intensity reference and progression rule;
- superset/circuit/group labels, exercise substitutions, coaching cues, video/reference links as inert metadata, and free-text instructions;
- source provenance and confidence for every mapped field.

A plan must also preserve phases, microcycles, weeks, days, dates, AM/PM sessions, session order, rest days, blank slots, incomplete slots, deloads, tests, notes and coach-specific labels. Support multiple sessions on one day. Never merge AM and PM or infer missing boundaries without explicit user confirmation.

For custom or unknown fields, store bounded typed extension data plus original raw text and provenance. Do not permit arbitrary executable code or unbounded payloads. A versioned schema migration must retain unknown extension fields through read/write cycles.

## Import pipeline: tolerant intake, strict activation

1. **Receive** — accept supported file types and manual paste/input; enforce size, row, page, cell, archive-expansion and time limits. Keep source immutable and calculate a content hash.
2. **Inventory** — identify sheets, tables, headings, pages, paragraphs, columns, merged cells, hidden sheets/rows, blank rows, formulas, images and unsupported embedded content. Clearly disclose what was not inspected.
3. **Extract** — produce a loss-aware intermediate representation (IR), never a runnable workout. Keep exact raw text/cell values and source coordinates beside each candidate field.
4. **Map** — use deterministic aliases and optional assisted suggestions. Suggestions must show confidence and the reason/evidence. Never silently infer units, load basis, side basis, session boundaries, dates, athlete identity, progression, or prescription modality.
5. **Review** — show the original alongside the interpreted plan. Highlight unknowns, conflicts, unsupported items, low-confidence mappings, missing units and lost/omitted source material. Let the user rename, reorder, group, split sessions, assign AM/PM, map columns, choose units and explicitly mark a row as note/rest/warm-up/test/working movement.
6. **Validate** — validate structure and each prescription according to its modality. Unsupported modalities remain visible and held. A plan with unresolved critical fields cannot be activated.
7. **Configure** — run the selected adapter's assessment and adjustment rules. Display the resulting schedule and changes before save/activation.
8. **Save and activate** — allocate BFit IDs only after review; save source, definition, adapter/version, configuration and active instance with optimistic revision checks. Activation is a separate explicit action.
9. **Execute and record** — use the shared runner for supported modalities. Persist set/session results and interruptions safely. Unsupported modalities can still be retained in the plan while their execution controls remain unavailable until a compatible runner capability exists.

## Format support policy and implementation priority

Users provide files through BFit's import flow; BFit does not connect directly to Google Sheets or other document accounts. The file formats below are the intended import targets. A Google Sheets plan can be exported by the user to an accepted spreadsheet format and then uploaded.

1. **XLSX:** workbook/sheet/table extraction beyond the existing inventory and header-discovery candidates. Support explicit sheet selection, multi-row headers, merged cells, formula/display-value handling, hidden-sheet disclosure, and reviewed mapping. Never execute macros.
2. **Word documents (DOCX):** extract actual workout content from tables and prose, with heading-aware sections, table structure, paragraph order, lists, page breaks where available, and paragraph/table/cell provenance. Do not stop at an inventory of paragraph and table counts.
3. **PDF:** support text-based documents with page, paragraph and table provenance where extraction is reliable. Keep uncertain table structure visible for review.
4. **CSV/TSV:** support file upload and pasted tabular data, including delimiter/header mapping, quoted cells, blank rows, multi-row headers when reviewed, and source-row provenance.
5. **Manual builder:** always available as a reliable fallback and should produce the same native definition.

The import screen must clearly list the accepted file types and size limits. Do not imply that every file type is supported until the upload, extraction, review, save/reload and offline tests pass. Preserve the original file and never modify it.

Do not advertise a format as supported until a real fixture corpus, browser upload path, review UX, save/reload and offline tests pass for that format.

## Losslessness and safety invariants

- Preserve the original source and all source rows/cells, including blank, rest, incomplete and non-training rows.
- Every normalized value points back to source coordinates; every unrecognized source element remains inspectable.
- No silent deletion, unit conversion without explicit rules, or conversion of sprint/distance/time/hold/jump work into repetitions.
- Separate source prescription from actual performance history. History import requires an explicit mode and must not become a future prescription.
- Never execute spreadsheet formulas, macros, document scripts, links or imported code.
- Do not infer athlete identity or attach a plan to a person/team during import.
- Duplicate import detection uses content hash plus user confirmation; it must not overwrite an existing definition or history.
- Saving a new definition, configuring it, activating it, assigning it and publishing it are distinct actions.
- Every parser/adapter is bounded, deterministic where possible, versioned, testable and safe to reject input.

## Shared execution engine and capability registry

The runner consumes a versioned active instance plus a capability registry. It renders and records only modalities with an implemented, tested execution handler. For example, repetition and loaded-repetition handlers can be enabled first; sprint, distance, timed intervals, holds, jumps/throws, velocity and percentage-based work remain preserved but held until their own handlers and tests exist.

This avoids two bad outcomes: separate runners for every source, and pretending one generic rep counter can execute every sport-science prescription. The engine is shared; modality handlers are explicit.

## Migration of existing BFit programs

Do not delete guide-specific controllers as a shortcut. Wrap each existing guide controller in a `bfit-adaptive:<family>` adapter that retains its assessment questions, scoring, constraints, progression decisions and user-facing explanations. Its output becomes a versioned configuration and active instance for the shared runner. Migrate one family at a time with before/after regression fixtures. Keep the legacy controller available until equivalent behavior and record continuity are proven.

Imported/manual programs use a schedule-driven adapter by default. Adaptive BFit programs retain their progression policy. Both produce the same native definition/instance/history structures.

## Required test matrix before production admission

- Clean CSV/TSV, irregular headers, multi-row headers, blank rows, mixed units, AM/PM, phases/weeks, multiple sessions/day, supersets/circuits, rest days, notes and incomplete rows.
- Messy coach fixtures: exercise names in merged cells, notes between movements, repeated headings, separate tabs per day, side-by-side AM/PM columns, sets/reps written as ranges or free text, coach abbreviations, missing units, multiple athletes, and nonstandard progression tables.
- User-exported Google Sheets XLSX fixtures with multiple tabs, formulas with cached/display values, merged cells, formatting cues, blank rows and hidden tabs.
- XLSX formulas, hidden sheets, merged cells, empty formatted ranges, malformed ZIP entries and oversized workbooks.
- DOCX tables plus prose instructions, nested headings, lists, page breaks and mixed content, verifying extracted workout content rather than inventory alone.
- PDF text extraction, tables, multi-column layouts, headers/footers and uncertain table structures.
- Unsupported modalities survive round-trip and cannot be accidentally executed.
- Review edits preserve provenance; re-import is idempotent; duplicate IDs are rejected.
- Assessment creates a new configuration; reconfiguration does not alter prior instances or history.
- Existing BFit guide assessments/progression and records match legacy regression fixtures.
- Browser journey: import/create → review → configure → save → reload → offline reopen → execute supported work → Progress history.
- Coach/Team remains a later layer and cannot bypass the same validation, review and assignment boundaries.

## Current implementation status and remaining work

### Implemented in the private Personal candidate

- A loss-aware source IR validates stable row/cell identities, native source locators, raw values/types, explicit mapped/note/held/ignored dispositions and reconciled source-cell accounting.
- Native XLSX/XLSM worksheet and DOCX document-block adapters feed the IR directly, without a lossy CSV serialization step. Multi-sheet XLSX requires explicit visible-sheet selection; XLSX and every DOCX table require an explicit header-row choice.
- A shared review projection, exact-coverage cell resolver, stable-ID cell correction and explicit whole-row ignore preserve source provenance.
- The private import page exposes a separate Universal Review path for XLSX/XLSM and DOCX. The reviewer explicitly maps column headers to BFit fields, then corrects or reclassifies every source cell as mapped/note/held/ignored, including bounded integer ranges for sets/reps and load/side-basis fields. A blank “choose disposition” is not accepted as an implicit default; unresolved cells must be explicitly held with a reason and prevent candidate creation. The reviewer classifies every source row as movement/rest/incomplete/blank/ignore, assigns explicit session labels and execution metrics, and supplies optional phase/week/day/date context. Session boundaries are never inferred.
- The reviewed projection is converted to the existing Personal program candidate, then passed through the existing Personal record validator. Preparation does not save. A separate explicit save uses the local Personal authority adapter with revision checks and readback.
- The sealed private package includes the Universal Review page/module and has passed importer workflow `49904055516` at code head `52078adae1cb1970c93005da1c665f7e6904594a`. Both `bounded-import-parsers` (`153798828859`) and `personal-import-browser-qualification` (`153799137651`) passed. Browser tests exercise end-to-end XLSM and DOCX review, explicit column mappings, mandatory explicit mapped/note/held/ignored cell dispositions, blank-disposition rejection, bounded integer-range sets/reps, row/session decisions, Personal preparation, separate save/readback and stable source-cell provenance. A multi-sheet test confirms no worksheet is extracted before the user explicitly chooses one. The same workflow qualifies legacy import, typed athletic runner, reload/resume and offline reopening.

### Boundaries and remaining work

- This is a private integration candidate, not the deployed guest app or a production writer. The existing public guest app still has its released native workout model and strict local snapshot allowlist. No merge, deployment or release admission is authorized here.
- The universal UI now supports explicit header-to-field mapping across columns, with per-cell correction and disposition overrides. It does not offer automatic mapping suggestions or learned coach-specific profiles; duplicate/ambiguous headers and nonstandard prescription text still require manual review.
- The browser intake adapter records SHA-256 identity, filename, import time, source format, size, raw cell values and coordinates, but it does not archive the original file bytes.
- PDF extraction and line mapping remain qualification-only; PDF is not accepted in the browser import UI. ODS and direct Google Sheets account access are not supported; users export spreadsheets to XLSX/CSV.
- Actual authorized coach files still need source-to-preview reconciliation. Controlled fixtures do not prove interpretation accuracy for arbitrary coach layouts. Physical-device testing and production persistence/release qualification also remain outstanding.
- Source fixture inventory: the coaching guide identifies the original `Washed to Worldclass Update.xlsx` as a 16-worksheet source, but that original workbook is not present in the current Library. The connected `Washed to World Class — December 7, 2026` Google Sheet is a 9-tab scaffold with schedule/slot identifiers but empty prescription columns; its Exercise Library, Set Log, Decisions and Benchmarks tabs are header-only. The Library's separate `Washed_to_World_Class_Capstone_DEMO.xlsx` is fictional sample data, not an authorized coach source. No `Ethan Road to 50 ft` source workbook was found in the connected Google Sheets or Library search.
- The current foundation is not yet the full versioned program/configuration/active-instance/history architecture described above. Do not extend the live app by merely widening an allowlist. Any production admission needs a deliberate native-contract/authority migration, actual coach-file reconciliation, physical-device and offline qualification, and an explicit release decision.

No production deployment is authorized by this design document.
