# Athlete-first implementation evidence checklist
Use for each affected BFit app or interactive workout-guide PR; link the exact design standard, source/candidate commits, existing applicable passing evidence, before/after screenshots and unresolved items. This is a review gate for affected UX, not a newly imposed account/sync release gate. Do not mark a box checked on the basis of mockups, source alone, or test success unrelated to the box. Use N/A only with a reason. Retain current safety and authorization gates.

## UX and visual evidence
- [ ] Fresh and returning ready user: visually dominant Start/Continue on representative phone viewport; distinguish preview, setup and active workout.
- [ ] Start enters focused current-effort screen, not just a scroll to a long guide; relevant actual fields, timer, progress, optional overview/instructions and visible or directly reachable safety action.
- [ ] Required readiness/warm-up/recovery/hold remains prominent and effective; no redesign bypass.
- [ ] Same exercise type has consistent interaction across Personal, Client, Athlete, and applicable website workouts; different measurement types retain correct fields. Coach/Team retains operational efficiency and actual authority.
- [ ] Actual rendered before/after captures at 320, 390, 768 and 1280px, relevant themes and large text; inspect visual hierarchy, wrapping, touch targets, keyboard focus, safe areas, labels/contrast and no overlapping bars. Distinguish automated measurements from human observations.
- [ ] More → Learn & resources links to existing website; clear external destination, return and preserved session. Offline educational content remains accessible where supported. No duplicate long-form content or gratuitous navigation.
- [ ] Capture actual first-time human/physical-device review where required; explicitly disclose any not done.

## Functional and data integrity
- [ ] Original programming, safety, adaptive rules and typed measurement semantics preserved; no false actuals or incompatible transformations.
- [ ] Old record fixtures load; start/record/finish/resume, interrupted/partial, reload/back, errors, export and history remain correct, including timer state and actual save status.
- [ ] Existing writer/authority, local identity, scope, roles and offline/download/print compatibility; no second tracker or role grant.
- [ ] Coordinate latest parallel workstreams and exact generated package; only rerun relevant changed contracts. No live release without separately applicable approval.

## Book-specific evidence (when applicable)
- [ ] Canonical source inventory, source hash/edition, text parity and substantive asset/reference/safety preservation; separate static book and interactive download.
- [ ] PDF title/cover, clickable contents, bookmarks, readable text, page numbers, diagrams/tables when present, links and print layout; page-by-page actual rendered inspection. Test PDF text extraction, reading order and tagging as applicable.
- [ ] Download link/file size/version truthful, offline open and mobile/tablet/print inspection; no false runnable/book-as-backup claim.
- [ ] No duplicate manuscript, unapproved paid material, new service cost or silent library download.

## Current pilot evidence
- Mobility generator and read-only workflow: commits 2cb5781a and e245e116, run https://github.com/vtrackstar/bfit/actions/runs/49329188060. Status initially in progress; must inspect exact job and artifacts before marking any book-specific item PASS.
- Standalone guide pilot: latest observed audit branch Weekend Warrior blob 2a9539784a9b999a2c8ddba8c36e4995806d467e differs from this branch and main ef4ef2c1f3e82dcfb6ac5cea215bebd222ac1824. Reuse its staged compact-entry work, not a blind overwrite; inspect latest exact qualification before focused execution translation. Glutes likewise needs latest candidate reconciliation.
- App shell, More links, active-workout changes, human/device and cross-surface verification not completed by this design branch. Track in #147 / #148. Do not equate checklist existence with a passed requirement.

## December 14 — owner-approved book design and refinement
- Owner explicitly approved the first Mobility book appearance. Retain cover, 6×9 reading format, heading hierarchy, canonical palette and book-specific layout as reference; improve pagination without unnecessary visual redesign.
- Original exact CI 49329188060 / 151793303916: 19 pages, 7 chapters, 23 source chapter links, 18,213 normalized source characters; artifact 16775927391. Actual rendered review found sparse continuation pages and a later refinement identified a split heading.
- Pagination commits 9a053c45 and ba45b98a: flowing chapter breaks with visual separators, keep headings together, full PDF chapter text parity and minimum 100 body-page words as a Mobility-specific regression check (not a universal book rule). Exact [49330926893 / 151799550670](https://github.com/vtrackstar/bfit/actions/runs/49330926893/job/151799550670) SUCCESS: direct BFIT_EDUCATION_BOOK_FULL_TEXT_PASS 15 pages and BFIT_EDUCATION_BOOK_PDF_PASS 7 chapters at 16:09:58 UTC, tagged, 432×648pt, 156805 bytes. Independent local Chromium rendering of identical revised layout inspected all 15 pages as contact sheets; compared normalized PDF text against first edition (identical), 39 bookmark titles/levels and 42 link annotations retained, external URLs equal. No split heading observed on refined render. Different browser version produces different PDF bytes; don't equate local review file with CI artifact. Actual physical mobile/tablet and print reading, full accessibility reading-order and public download integration remain open.
- Shared generator extension db00ed6f and workflow 7c2c00f3 adds Run Strong profile from canonical source. Explicit 9-chapter/11-table inventory, source-specific subtitle/accent, preserves table cells and visible zone color cues, replaces only print-review web button with website link and explains that PDF cannot check safety records; no synthetic live training log. Full per-chapter DOM parity before static adaptation and per-block/cell PDF checks after rendering. [49331274561](https://github.com/vtrackstar/bfit/actions/runs/49331274561) initially in progress; do not claim PASS or publish until actual evidence. Verify diagrams, row layout, source links and safety; review all pages.
- Latest cross-guide branch head 29de34681cc1147365fc5a4a34ae691212331a17 includes existing compact entry/setup work; setup qualification 49302520335 direct 12/12 with original core, Mobility and Conditioning tests per existing handoff. No duplicative rewrites on this design branch. Next focused active-workout presentation should build on that exact qualified work after latest candidate reconciliation. Current app More, workout runner, live integration and release unchanged.
