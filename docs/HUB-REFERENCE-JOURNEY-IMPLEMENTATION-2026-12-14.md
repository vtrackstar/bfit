# Hub and reference consistency — December 14, 2026

Private source-site branch only: audit/cross-guide-journey-2026-12-14. No public deployment, account or hosted writes. Existing source changes were inspected rather than repeated.

## Confirmed prior evidence
- Reference guides 49299176219: 8/8.
- Setup-heavy guides 49302520335: 12/12.
- Milestones 49304867019 and 50+ 49305181390: successful workflow.
- Gamer Fit, Run Strong, Athleticism: [49307212323](https://github.com/vtrackstar/bfit/actions/runs/49307212323), head 3f4a9a943208d2ce0a140b86a5b0761facd1b6d0, direct BFIT_RESOURCE_JOURNEY_DONE 12/12 and original beginner/core/Gamer Fit suites passed. Earlier 320px Athleticism failure corrected by shorter hero. Existing readiness and session data retained.

## New changes
Hub ef28ab45872ecb17282bbd548b475b04972a9e64: opt in to existing shared snapshot, reduce navigation competition with one native disclosure retaining six exact destinations, shorten introductory content, keep three established entry routes and order, move free-mission explanation into native disclosure. Preserve app-entry generator markers and current app-guide URL; paid Tiiny destination and checkout unchanged. Keep canonical Hub routes, category deep links and guide cards unchanged. No JS dependency for opening navigation or mission.
Existing library, conditioning education, mobility education on branch already use scoped journey styles and retain search, filters, lessons and companion links. No rewrite of library inventory or exercise prescriptions.

Qualification 1ee90aac28e9eb479175373e3b65fbe2a39f6ea7, [49307929378](https://github.com/vtrackstar/bfit/actions/runs/49307929378): 16 first-view checks over 320/390/768/1280, actual local Hub navigation/search/companion journeys, initial axe at 390px, existing beginner entry and cross-guide record/library regressions. Pending at checkpoint: do not claim pass before direct markers. No external checkout, provider, or live storefront calls. Source site only, no real user records. The shared layer has 21 opt-in pages after Hub change; verify snapshot check.

## Remaining
Inspect direct hub/reference test results, fix concrete failures. Check macro reference, source storefront output and actual hosted storefront separately (no upload or checkout without verification). Compare current main and parallel usability work before merge; retain source changes and exact native generator seams; generated guest app/installed/offline and local record migration are a separate qualification. Prior automation does not measure comprehension, real touch or screen-reader operation. Keep independent beginner and physical-device tests outstanding.
