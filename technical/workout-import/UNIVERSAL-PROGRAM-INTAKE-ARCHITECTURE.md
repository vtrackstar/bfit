# BFit universal program intake and adapter architecture

Status: design contract for the next implementation slice. This document extends the review-first import foundation; it does not claim that upload, arbitrary-document parsing, persistence or execution is live.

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

## Required test matrix before integration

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

## Current status and next implementation

The current import parser, session assembler, Personal record contract and local-store adapter remain review-only candidates. A loss-aware source IR now validates stable row/cell identities, native source locators, raw values/types, explicit mapped/note/held/ignored dispositions and reconciled source-cell accounting. Native XLSX worksheet and DOCX document-block adapters feed this IR directly rather than serializing structured source through CSV. The browser universal-source-intake adapter wraps the existing bounded readers, requires explicit visible-sheet selection for multi-sheet workbooks, accepts explicit field mappings and supports explicit DOCX header-row selection when a table has a title/preamble. A shared review projection and an exact-coverage source-cell decision resolver are also implemented; all remain non-authoritative.

The existing private Personal browser upload/review/save candidate still uses the established CSV/XLSX/DOCX review bridges. The new universal intake and projection-to-program bridge are included in the sealed private offline package and have bounded plus Chromium qualification, but they are not yet wired into the active import UI or production save path. The original file bytes are not archived by the new browser intake adapter; it records a SHA-256 identity and source metadata while retaining raw source values and coordinates in the review model. The private candidate is not deployed. PDF extraction remains qualification-only and is not accepted by the browser import screen. Google Sheets is handled by user-exporting a workbook or CSV, not by direct account access.

The current foundation is not yet the universal schema described here. Do not extend the live app by merely widening an allowlist: implement a versioned, modality-aware program/configuration/instance/history contract, deliberate authority projection and migrations, connect the universal source IR to the active review UX and Personal save authority, and qualify the exact sealed package against actual coach files in browser and offline tests.

No production deployment is authorized by this design document.
