# BFit hub interaction audit — November 29, 2026

## Scope and checkpoint
Base main: 227d0ffd15b306fb9ec94efdb1557de37ce83b97 (PR 32 base at creation). Branch audit/interaction-retention; PR #32. Preserve coaching prices, programming and distinct guide identities. Gamer Fit detailed content overhaul excluded; existing regression checks retained.

## Implemented
- Exercise Library retains search and four filters on hash navigation and same-tab reload via guarded sessionStorage.
- Directly linked exercise outside filters appears separately with explanation; count remains filtered count.
- New search/filter interaction or Reset dismisses linked exercise, restoring empty-result behavior.
- Browser smoke coverage adds Understanding Macros and library search/hash/reload/reset checks at desktop and mobile sizes.

## Evidence
At ad6f6ce88c891414827b6c75d42b766a0b9572e9 site smoke workflow passed; Mobility engine passed, browser failed at scripts/mobility-browser-test.mjs:109 (empty results after new search). Corrective commit e92e0b4df2fc1b0721bc5953e4889066bab845f3 addresses stale hash. New exact-head checks required. Do not claim publication.

## Reconciliation
Compared main against audit/beginner-first-2026-11-28 (0 ahead), conditioning-audit-export (1 ahead, standalone HTML export), first-5k-offline-audit (134 ahead, 200 behind), full-hub-usability-audit (11 ahead, 234 behind). No wholesale merges. 5K engine.cjs identical; newer interface and review documentation differ. Older 50+ single page superseded by multipage implementation; older Run Strong contains obsolete library URLs. Remaining unique content requires selective review, not automatic recovery.

## Source inventory
Hub and 11 guide/program entry pages inspected. All have viewport and hub links. Foundation, Athleticism, Weekend Warrior, Glutes and Build Your Mobility contain storage; 50+ and Build Your Conditioning implement storage in external scripts. Macros and Mobility share guide-pages.js. Conditioning education intentionally independent of saved workout data. Source presence is not behavioral verification.

## UX design criteria
Educational guides: chapter navigation and clear next step. Training programs: resume and workout selection. Milestones: visible progression and clear completion. Library: persistent browsing context and explicit reset. Keep shared visual tokens without forcing identical layouts. These are design criteria, not a completed external competitor comparison.

## Remaining
Verify exact-head workflow results and job logs; test all four filters and Back navigation; review older unique changes selectively; complete external competitor comparison; inspect accessibility and workout-flow evidence; physical device testing outstanding. Pass 2: independent language/tone/car-example review, corrective regression and live publication verification. No publication until release checks pass.
