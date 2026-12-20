# BFIT Importer: Original-File Qualification Matrix

Status: active qualification record. This document distinguishes automated fixture coverage from qualification of the user's private source files.

## Current automated evidence

The latest PR #238 workflow round completed successfully for:
- shared workout-import regression tests;
- bounded CSV/TSV, XLSX, DOCX, and explicitly mapped PDF contract pipelines;
- XLSX and DOCX browser review adapters;
- Chromium and WebKit compressed Office-file extraction;
- mobile-width review and approval;
- IndexedDB save, reload, and offline import;
- production guest-authority transactions;
- browser backup export; and
- sealed guest-package rebuild and offline checks.

These are automated regression and browser-fixture results. They do **not** prove that any particular private original file has passed the complete user-facing browser flow.

## Original source corpus

The private source corpus previously inventoried contains:
- 10 XLSX workbooks, including one duplicate/alternate copy;
- 2 DOCX workout documents;
- 1 XLSM macro-enabled FAU planner; and
- 1 PDF workout document.

No private source file is copied into this repository or its public CI fixtures.

## Per-format qualification status

| Source format | Browser file picker | Automated parser/adapter coverage | Exact private original uploaded, reviewed, saved, reopened | Status |
|---|---|---|---|---|
| XLSX | Supported | Fixture layouts pass; specialized Training Plan adapters pass | Not yet evidenced | Pending exact-original round trip |
| DOCX | Supported | Fixture layouts and recreational-running review pass | Not yet evidenced | Pending exact-original round trip |
| CSV / TSV | Supported | Parser, review, and local-save checks pass | Not applicable to inventoried originals | Automated coverage only |
| XLSM | Not supported by the current file picker | Not qualified as XLSX; macro-enabled input must not be silently relabeled | Not attempted | Unsupported |
| PDF | Not supported by the current browser flow | A bounded, explicitly mapped PDF contract pipeline exists in automated tests; that does not enable browser upload | Not attempted | Unsupported in browser UI |

## Required exact-original evidence

For each supported original file selected for qualification, retain evidence for all of the following:
1. The exact original file is selected in the BFIT browser importer on the intended browser/device.
2. BFIT parses it and displays a review.
3. The user can inspect and approve/reject individual items and use bulk approval where appropriate.
4. The user confirms the save.
5. The saved program is read back from the local BFIT record store.
6. The saved program is reopened after reload.
7. Week 1 (or the first complete week represented by the source) is rendered from that reopened saved record, not transcribed from the source workbook.
8. The rendered output preserves source session/day structure, movement names, prescriptions, ordering, grouping, notes, and held/unmapped content. Missing information stays missing; no exercise names or prescriptions are invented.

A source is not marked qualified if any step is skipped. A fixture passing is not a substitute for this evidence.

## Privacy and release guardrails

- Keep the user's private original workout files out of public GitHub commits, Actions fixtures, and public artifacts.
- If exact-original testing cannot be performed locally or in a private environment, report the limitation and ask before moving those files into any shared environment.
- Do not add XLSM or PDF to the supported-format claim until the actual browser picker, parser, review, save, reload, and offline behavior are implemented and tested.
- Do not merge or deploy as a side effect of qualification. Existing package-seal and explicit release/device acceptance gates remain authoritative.
- Future exercise taxonomy remains optional metadata. It must not block import, review, save, reload, or execution, and it must not cause automatic exercise substitution.
