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
- `scanned-document-import`: optional later OCR path; lower confidence and stronger human review.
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

## Format support policy

- CSV/TSV: first executable intake target; delimiter/header mapping, quoted cells, blank rows, multi-row headers only when reviewed, source-row provenance.
- XLSX: workbook/sheet/table inventory and header discovery are already review-only foundations. Next: visible-sheet row extraction, merged-cell/formula handling, explicit sheet selection and reviewed mapping. Never execute macros.
- DOCX: paragraph/table inventory exists. Next: heading-aware sections, table extraction and page/paragraph provenance.
- PDF: later text extraction with page/table provenance. Scanned/image PDFs require OCR and must be visibly marked lower confidence.
- Google Sheets: later explicit user-authorized connector/import or a user-exported XLSX/CSV. Do not pretend a private sheet URL is a file parser.
- Images/screenshots: later OCR/manual correction path, not a silent auto-import.
- Manual builder: always available as a reliable fallback and should produce the same native definition.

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
- XLSX formulas, hidden sheets, merged cells, empty formatted ranges, malformed ZIP entries and oversized workbooks.
- DOCX tables plus prose instructions, nested headings, page breaks and mixed content.
- PDF tables, multi-column layouts, headers/footers, scanned pages and OCR uncertainty (when implemented).
- Unsupported modalities survive round-trip and cannot be accidentally executed.
- Review edits preserve provenance; re-import is idempotent; duplicate IDs are rejected.
- Assessment creates a new configuration; reconfiguration does not alter prior instances or history.
- Existing BFit guide assessments/progression and records match legacy regression fixtures.
- Browser journey: import/create → review → configure → save → reload → offline reopen → execute supported work → Progress history.
- Coach/Team remains a later layer and cannot bypass the same validation, review and assignment boundaries.

## Current status and next implementation

The current import parser, session assembler, Personal record contract and local-store adapter are review-only candidates. The Personal schema currently supports only a narrow repetition/loaded-repetition runner candidate and manual/delimited source kinds. It is not yet the universal schema described here. Do not extend the live app by merely widening an allowlist: implement a versioned, modality-aware program/configuration/instance/history contract, deliberate authority projection and migrations, then qualify the exact sealed package in browser and offline tests.

No production deployment is authorized by this design document.
