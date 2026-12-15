# BFit workout import foundation

This is the shared, review-first intake layer for Personal now and Coach/Team later. It is deliberately separate from workout execution and record storage.

## Current verified slice

- **CSV and TSV:** bounded parser, explicit header aliases, source-row/column provenance, separate prescription/history/combined modes, typed scalar or ranged sets/reps/load and separate load/side bases, movement role/kind, distance/rest/hold/effort, plus preserved blank/rest/incomplete source rows and row-level hold issues.
- **XLSX:** bounded, read-only OOXML inventory plus a review-only header-row discovery helper for visible sheets when a mapping profile is supplied. It does not infer table ends, dates, sessions or identities, and it does not yet normalize workbook rows into executable programs. **DOCX:** bounded, read-only inventory of paragraphs and tables; no workout normalization yet.
- A separate source-session assembler groups rows by explicit phase/week/day/date/session, preserves AM/PM and movement order, keeps blank source rows and non-training day markers, and refuses to invent missing session boundaries.
- Every successful parse/assembly returns a review draft with no persistence, assignment, publish, execution or record-writing authority.
- Personal import defaults to prescription-only. Actual/history fields require an explicit mode choice. Missing source IDs are allowed; BFit IDs must be allocated by a future native save adapter after review, while source row/cell locations remain provenance.
- Unsupported columns, malformed input, ambiguous values, formula-like text, missing units and uncertain load basis are held for review. Nothing is silently discarded or guessed.

## Not yet integrated or supported as a user-facing feature

There is no upload screen in the live guest app yet, and these modules do not save or run workouts. XLSX/DOCX extraction is inventory-only; mapping, normalization and native program assembly remain incomplete. Google Sheets and PDF are not supported. Do not advertise this foundation as a live import feature.

## Architecture boundary

The parser and review-draft shape are the shared intake foundation. A native BFit contract adapter, production save adapter and shared runner must be reconciled with the deployed guest runtime before imported drafts can be saved or run. Personal review/save and future Coach/Team review/publish/assignment are separate workflows. Import never mutates completed history or assigns a program automatically.

The focused CI performs a read-only, hash-checked capture of the current public guest app's full 176-asset package and retains a short-lived artifact for reconciliation. It does not deploy or change the Worker.

Before app integration, read [the native contract compatibility review](NATIVE-CONTRACT-COMPATIBILITY-2026-12-15.md). The released guest app has guide-specific controllers and a strict local snapshot allowlist; no generic custom-program writer or shared runner has been qualified yet.

## Qualification

Run all four commands:

```sh
node technical/workout-import/preview-delimited.mjs
node technical/workout-import/assemble-review-draft.mjs
node technical/workout-import/suggest-xlsx-headers.mjs
python -m unittest discover -s technical/workout-import -p 'test_*.py' -v
```

The parser and assembler report 73 combined assertions; the OOXML inventory suite contains 11 tests. The header discovery helper is a separate review-only utility. These are synthetic parser, session-assembly and file-structure checks, not user-file accuracy, browser upload, native save/run, device, persistence or release qualification.
