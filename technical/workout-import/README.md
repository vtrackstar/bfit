# BFit workout import foundation

This is the shared, review-first intake layer for Personal now and Coach/Team later. It is deliberately separate from workout execution and record storage.

## Architecture decision

The forward design for universal program intake, versioned configurations/instances, modality-aware prescriptions, messy coach imports, adapter boundaries and migration of existing adaptive guides is documented in [UNIVERSAL-PROGRAM-INTAKE-ARCHITECTURE.md](UNIVERSAL-PROGRAM-INTAKE-ARCHITECTURE.md). Treat it as the design target for the next implementation slice; it is not a claim that those formats or workflows are already live.

## Current verified slice

- **CSV and TSV:** bounded parser, explicit header aliases, source-row/column provenance, separate prescription/history/combined modes, typed scalar or ranged sets/reps/load and separate load/side bases, movement role/kind, distance/rest/hold/effort, plus preserved blank/rest/incomplete source rows and row-level hold issues.
- **XLSX:** bounded, read-only OOXML extraction (`xlsx_content_extractor.py`) reads actual cell values, cached formula results (without executing formulas), formula text, sheet order/visibility, hidden rows/columns, merged ranges and cell coordinates. A conservative vertical-table normalizer (`normalize_xlsx_review_rows.py`) now maps a single unambiguous header row into source-located review rows, retaining blank/hidden rows and unknown cells, and holding formulas, hidden mapped columns, merged layouts and ambiguous headers. The XLSX review bridge (`assemble-xlsx-review-draft.mjs`) now sends only clean, explicit rows through the shared CSV parser and session assembler, then restores original cell addresses; hidden rows and unresolved rows are held. This remains a review-only draft, not a saved or executable program. **DOCX:** bounded, read-only extraction of actual paragraph and table-cell text, block order, paragraph styles, list numbering, page/column breaks, merged-cell spans, nested-table indicators and cell coordinates. A conservative table normalizer (`normalize_docx_review_blocks.py`) maps one unambiguous table header into review rows, preserves paragraph text as notes and holds unknown or complex cells. The DOCX review bridge (`assemble-docx-review-draft.mjs`) routes explicitly grouped tables through the shared parser/session assembler, then carries table/cell coordinates, paragraph notes and blank rows into the Personal program contract. Tables without a session column require an explicit session label; free-form prose is retained as notes, not guessed into exercises. **PDF:** bounded text-layer extraction (`source_inventory_pdf.py`) retains page numbers, original page text and line positions, preserves blank pages, rejects encrypted/unsupported or oversized documents, and never executes PDF JavaScript or extracts attachments. The explicit PDF review bridge (`assemble-pdf-review-draft.mjs`) requires the user to map individual page lines into workout fields before the shared parser/session assembler will accept them; it retains page text as source notes and page/line coordinates on mapped rows. It never guesses exercises or prescriptions from prose.
- A separate source-session assembler groups rows by explicit phase/week/day/date/session, preserves AM/PM and movement order, keeps blank source rows and non-training day markers, and refuses to invent missing session boundaries.
- A contract-only Personal adapter converts a fully reviewed session draft into a loss-preserving program candidate. It retains source context, source rows/cells, AM/PM ordering, prescription ranges, units, load/side basis, rest, tempo, role, equipment, surface, protocol and blank rows. It deliberately allocates no BFit IDs and has no storage, assignment, publish or execution authority.
- A pure native-session runner candidate tests explicitly reviewed BFit repetition and loaded-repetition metrics, per-set actuals, load-unit/basis consistency, rest/tempo retention, explicit skips, ranged set targets and incomplete-session handling. An explicit per-source-row review map can assign a BFit execution metric without reusing the source file's observation metric. Unsupported metrics (including sprint, distance, timed and hold work) are held rather than guessed. It has no IDs, persistence, UI or production execution authority.
- Every successful parse/assembly/candidate returns review-only data with no persistence, assignment, publish, execution or record-writing authority.
- Personal import defaults to prescription-only. Actual/history fields require an explicit mode choice. Missing source IDs are allowed; BFit IDs must be allocated by a future native save adapter after review, while source row/cell locations remain provenance.
- Unsupported columns, malformed input, ambiguous values, formula-like text, missing units and uncertain load basis are held for review. Nothing is silently discarded or guessed.

## Not yet integrated or supported as a user-facing feature

There is no upload screen in the live guest app yet, and these modules do not save or run workouts. The runner, record and store-adapter modules are candidates, not wired into the live app or released local record authority. The store adapter can only work after the production package's strict allowlist and shell projection are deliberately extended. XLSX/DOCX extraction and normalization are read-only and review-only; broad workbook layout coverage, DOCX free-form workout interpretation, live app integration and native program execution remain incomplete. The XLSX-to-session bridge has no save or execution authority. Its reviewed draft now carries an explicit `xlsx` source kind and enriched source-cell provenance into the Personal program-contract and record validators; the Personal record schema retains OOXML cell types, values and addresses. The XLSX, DOCX and explicitly mapped PDF pipelines are qualified against the Personal local-store adapter contract, including revisioned save/reload in simulated authority. The live guest authority allowlist, shell projection and app screens are not yet integrated. File upload and browser-side extraction for XLSX, DOCX and PDF are not implemented yet. The PDF extractor is currently a Python-side qualification component and its line-mapping bridge is a review-only candidate, not an in-app browser parser. The intended accepted formats are XLSX, DOCX, text-based PDF and CSV/TSV. Google Sheets plans will be imported by exporting them to XLSX or CSV first; BFit will not request direct access to a user's Google account. The next priorities are robust workout-row normalization from the extracted XLSX/DOCX content, then text-based PDF extraction and a browser upload/review path. Do not advertise this foundation as a live import feature.

## Architecture boundary

The parser, assembler and contract candidate are the shared intake foundation. They are not the production native workout definition, save adapter, execution engine or progress recorder. Personal review/save and future Coach/Team review/publish/assignment are separate workflows. Imported drafts cannot be executed yet. The next phase must reconcile a production-admitted native program/session model and one shared runner with the existing local authority before any import can be saved or run. Import never mutates completed history or assigns a program automatically.

The focused CI performs a read-only, hash-checked capture of the current public guest app's full 176-asset package and retains a short-lived artifact for reconciliation. It does not deploy or change the Worker.

Before app integration, read [the native contract compatibility review](NATIVE-CONTRACT-COMPATIBILITY-2026-12-15.md). The released guest app has guide-specific controllers and a strict local snapshot allowlist; the contract candidate is not a production writer.

## Qualification

Run all five commands:

```sh
node technical/workout-import/preview-delimited.mjs
node technical/workout-import/assemble-review-draft.mjs
node technical/workout-import/assemble-xlsx-review-draft.test.mjs
node technical/workout-import/suggest-xlsx-headers.mjs
node technical/workout-import/program-contract-candidate.mjs
node technical/workout-import/native-session-runner-candidate.mjs
node technical/workout-import/personal-records-candidate.mjs
node technical/workout-import/personal-store-adapter-candidate.mjs
python -m unittest discover -s technical/workout-import -p 'test_*.py' -v
```

The parser and assembler report 73 combined assertions; the contract-candidate module adds 13 assertions. The DOCX/XLSX source-inventory suite contains 13 tests; the PDF text-layer extractor has 3 focused tests; the PDF-to-Personal contract bridge has 8 focused integration assertions; the XLSX content extractor has 7 focused tests; the conservative XLSX review-row normalizer has 11 focused tests; the DOCX table review normalizer has 8 focused tests; the XLSX extraction-to-review pipeline has 3 end-to-end fixture tests; the XLSX-to-Personal contract path has 10 focused integration assertions, including revisioned local-store save/reload and retained blank-row provenance; the DOCX-to-Personal contract path has 10 focused integration assertions, including paragraph-note and table-row retention through simulated save/reload. The header discovery helper is a separate review-only utility. These are synthetic parser, session-assembly, contract-shape and file-structure checks, not user-file accuracy, browser upload, native save/run, device, persistence or release qualification.
