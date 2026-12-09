# BFit offline application — owner maintenance guide

Status: isolated development candidate. No production admission, deployment, account changes or automatic deletion.

## Understand the three types of data
1. Training application files: versioned, verified CacheStorage cohorts, named bfit-mobile-training-v1-<SHA256>. They are downloaded by explicit action. An update waits until older controlled windows are closed. Keep the active and previous verified versions until a qualified retirement mechanism exists.
2. Educational downloads: independent nested worker under /bfit/app/offline/ and its own cache/store. Select or remove individual reading packs through its manager. Reading does not count a workout.
3. Personal training records: existing native authoritative IndexedDB, including safety, admission and conflict evidence; existing draft store and timer ownership. Do not clear website data, delete databases or substitute a new journal to fix downloads. A saved record copy is not an automatic restore.

## Routine maintenance
- Read the latest successful mobile and connected-account workflow revisions and current main. A passing old revision is not proof of the latest one.
- Start on a separate branch. Review technical/mobile-offline/COORDINATED-HANDOFF-2026-12-09.md and the original source pins in .github/workflows/mobile-offline-isolated.yml.
- Change source inputs rather than manually editing sealed generated packages. Re-review exact source pins whenever the original files change. The adapter intentionally fails if expected source anchors drift.
- Reconstruct the pinned source, then run the existing private authority, fresh beta, installable beta and mobile candidate builders in workflow order. Verify exact bytes and SHA256 with check-local-package-seal.mjs. Review cohort membership, allowed paths, size budgets, worker scope and manifest.
- Run all four workflow jobs. Inspect individual jobs and logs, not just the latest summary. Native training and reading coexistence are actual browser journeys; lifecycle and isolated shell include synthetic fixtures. Treat a failure as a release blocker until reproduced, corrected or formally adjudicated with equivalent evidence.
- Do not upload development test files, fixture data, paid resources, account credentials or technical directories. Do not enable a production service worker until combined host admission.

## If a user reports a problem
- Download unavailable: reconnect and check download. Repair replaces only missing/damaged static files. Do not advise clearing storage. Confirm native records separately.
- Update waiting: finish and confirm save, then close all open BFit windows, including the download manager; reopen. Never force activation while a workout is active.
- Missing training history: stop before declaring fresh start. Check whether the original browser/installed app/device still holds the records. Preserve the original and any record copy. No automatic restore or merge promised.
- Safety or conflict hold: preserve the exact evidence and use the existing qualified review path. Never bypass a safety hold to finish a workout or resolve an account problem.
- Storage pressure: review browser estimates and cache count as estimates only; unknown or incomplete caches are not automatically eligible for removal. Keep personal records and rollback version intact.

## Physical acceptance checklist (not yet executed)
On real iPhone/Safari and Android/Chrome, test browser and home-screen contexts separately. Verify icon/title, install menu, correct origin and launch URL; first open while connected; explicit training download; selected reading packs; airplane-mode cold launch; safety, drafts, timer, interrupted/resumed workout and saved record; reconnection; verified update while a workout is open; low storage and power mode; text enlargement, VoiceOver/TalkBack, touch and landscape. Record model, OS, browser, exact seal, steps and outcome, without personal workout data. Do not equate Playwright WebKit with iPhone Safari or Chromium with Android Chrome.

## Integration and rollback
Review account branch changes at a pinned revision. Reconcile shared authority/sync/storage contracts before building a combined package. Keep account-dependent assets out of guest cache unless reviewed; do not cache private responses, credentials, tokens or cross-account records. Require combined regression, real HTTPS and device qualification, and explicit release admission. Rollback must preserve authoritative records and compatibility; never assume older code can read a newer schema. No automatic cache retirement or destructive migration approved. Hosting and extra expenses require owner approval.

## Evidence and limits
The latest fully passing independent baseline was c35cde1bceeabed4ee945038790ce9c536db9e9f (run 48335277728). 505 established assertions across suites, not 505 unique workflows. Subsequent accessibility changes must pass their own qualification. Five-year synthetic two-family record profiling is not whole-app longevity, battery, disk or actual native progression evidence. See coordinated handoff for exact metrics.
