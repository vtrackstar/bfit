# BFit rendered styling audit — December 1, 2026

## Scope and baseline
The audit covers the 21 pages in assets/bfit-design-manifest.json, including the hub, coaching, guides, milestones and Exercise Library. The reviewed main baseline is 63279d7e45990372fc995001b96974f9b36a53ab. Keep this work separate from the Gamer Fit landing-card correction in PR #48.

## Verified observations and changes
- The previous shared design checks mainly evaluated the parent control and the initial visible state. A link can pass its parent color check while a child title or description is illegible. Legacy navigation classes and hidden chapter views also require rendered inspection.
- Gamer Fit's landing-page movement-break card and workout-card text contrast were reported by the owner. The scoped correction is staged in PR #48, not duplicated here.
- Conditioning education now presents its contents as clickable chapter cards, a chapter picker and previous/next links. One chapter is shown at a time with JavaScript; all existing chapter content remains available without JavaScript. Existing deep links, including movement instructions and saved-plan entry links, are preserved. Build Your Conditioning remains separate and its training engine, timing, prescriptions and storage are unchanged.
- The new diagnostic measures rendered text contrast at the text node's actual parent, detects custom/legacy card surfaces and common geometry problems, and reports unresolved complex backgrounds rather than assuming they pass. Existing strict shared visual and functional checks are retained. The smoke workflow retains the detailed JSON report with its QA artifacts.
- The initial scan covers all manifest pages at 320, 390, 768 and 1366 pixels. The chapter scan covers section destinations in guides using the common contents picker at 390 and 1366 pixels. Conditioning-specific Chromium/WebKit release tests exercise chapter switching, history, deep links, disclosures, example calculations, storage isolation, mobile geometry and the no-JavaScript fallback.

## Release requirements
1. Run all applicable PR workflows against the exact current revision and review all new VISUAL_STATE / VISUAL_AUDIT_SUMMARY results and artifacts.
2. Triage diagnostic candidates: distinguish intentional inline links, scrollable tables/carousels, disabled controls, and complex backgrounds from true styling/accessibility defects. Fix verified defects, do not suppress checks or alter programming to make tests pass.
3. Check the combined Gamer Fit and Conditioning revisions against the actual current main branch after the separate releases are reconciled. Repeat CI and verify the published pages on GitHub Pages.
4. Retain manual inspection of dynamic workout states, diagrams, media and physical-device accessibility as explicit remaining coverage where not exercised. The diagnostic is not a claim of full WCAG conformance.

Status: source review and Conditioning implementation staged; fresh rendered audit results and release verification pending. This document does not claim the new tests have already passed.


## Combined release checkpoint
- PR #48 passed its three applicable workflows at 33c90e09722d2f3b8fb43650dd4a6abef4214d38. Both changed blobs were copied byte-for-byte into PR #49 against the identical main base; verified hashes 53fd9bfb0f3dc123319eaa618762b8c21b78490b and 58fd789fd15cc3ec5287600a5cbc30160487ea15. Publish via PR #49 only after the combined release passes; #48 is superseded, not separately required.
- The previous site audit 46778140618 covered 20 pages / 116 rendered states before its old pager selector timed out on Macros. It measured 13,303 text and 1,042 card instances, and reported 96 candidate instances. This is partial evidence, not a full release pass. Candidates in the available logs were Coaching spreadsheet column labels (4.43:1), Run Strong small chapter numbers (4.25:1), and the already-fixed Gamer Fit quick-entry cards. Corrected Coaching and Run Strong colors; fixed the shared test to support Macros's existing chapter-links pager as well as generated pagers. The earlier static-anchor and heading-count failures were corrected without removing functional checks.
- The three chapter-focused educational guides share a canonical embedded contents stylesheet (assets/bfit-contents.css) and a compact sticky top selector on both narrow and wide screens, with two-column overview cards on desktop. Use a sidebar for longer hybrid/reference guides where it already makes sense; do not duplicate a complete chapter menu alongside the compact reader unnecessarily. Existing chapter names/order, deep links, contents destinations and workout state are retained. The stylesheet synchronizer and browser assertions now enforce snapshot identity and persistent selector access.
- Source inventory and purpose-based learning-flow review covered all 21 manifest pages. The standard is recorded in docs/BFIT-VISUAL-NAVIGATION.md. No claim of exhaustive first-reader or physical-device validation. No new programming or coaching prices.
- Fresh full combined CI, review of all rendered findings, and verification of deployed pages remain mandatory.
