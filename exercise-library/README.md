# BFit Exercise & Movement Library

The canonical public library is [Exercise & Movement Library](https://vtrackstar.github.io/bfit/exercise-library/), published as part of `vtrackstar/bfit` through GitHub Pages.

This source was migrated from the archived BFit Library v6 package dated 2026-10-30. Its embedded static catalog and `catalog.json` both contain **264 movement records** (stable historical IDs retained; no new demonstration approvals), with stable `BFIT-xxxxx` IDs. Do not renumber IDs or change their anchor fragments. Deep links such as `#BFIT-00126` must continue to open the same movement.

The self-contained page embeds a reviewed fallback catalog; `app.js` also checks the published same-origin `catalog.json` through `feed-config.js` and `catalog-feed.js`. The embedded fallback works even if that request fails. The CSV parser is retained for future use. If live feed access fails, the page should explicitly indicate that its saved catalog is being shown. New data is not automatically committed to GitHub; update the reviewed snapshot and embedded copy together when making a release.

The editorial source of truth is the Google Sheet **BFit Exercise & Movement Library — Living Master**. The public feed is **BFit — Public Approved Exercise Feed**. The writable editorial master is https://docs.google.com/spreadsheets/d/1xtxh9ey80FL0rFEi7dCHTfapFa2f7BHZhK-BsDiMuqM/edit; retain the original as a historical backup. The old Google Sheets feed is read-only to the current account (write returned 403). A writable, private approved-only spreadsheet copy is maintained as an approved-only companion to the repository catalog. The public website now refreshes from the repository JSON rather than the old 226-record feed. Do not point the website at a private spreadsheet; future updates must commit the approved JSON and embedded copy together. Demonstration videos remain under review; the library does not present unapproved videos as verified.

For release checks, verify searching, category and difficulty filters, reset, copied deep links, direct visits to BFIT ID anchors, the empty-result state, mobile layout, and read-only catalog refresh. Keep the original off-repo site available until the new path and references have been checked publicly; GitHub cannot redirect links on the original chatgpt.site host.


## Pistol squat reference release
11 distinct written records BFIT-00234–BFIT-00244, existing supported split squat BFIT-00130 reused for the guide-specific depth cue, six optional movements deferred. Owner authorized public release with independent human usability review deferred. The repository JSON and embedded offline snapshot match; no new vetted demonstration videos. Living Master and private approved-only copy are synchronized separately at release. See the technical reference and public release records in the milestone folder.

## Expanded catalog discovery and release qualification

All 264 stable records contain expanded discovery metadata; 263 are listed for browsing and BFIT-00265 remains withheld from self-guided use, accessible only by direct reference link with a warning. Muscle filtering uses the authored primary and secondary lists; movement and equipment filters use their structured fields, not incidental words in instructions. Required versus optional equipment is distinguished. The embedded snapshot is the fallback; incomplete discovery data must not replace a complete release. The current CSV parser supports structured list fields, but the website continues using same-origin JSON. No new demonstrations or physical safety approvals are implied. The Living Master has been reconciled and verified by stable ID against catalog source f45dab010c427c5122f5279adb4d1db88ae5a51a. The approved companion remains unchanged pending publication authorization. See the [exact release qualification record](../docs/audit/exercise-library-release-qualification-2026-12-21.md) for browser, app packaging and release boundaries. The public release is not changed by these branch edits.

Live refresh must retain all existing IDs and cannot clear a withheld status without a new reviewed embedded release. This protects guide links and safety boundaries from a malformed or premature feed publication.

## Reset control placement — pending coordinated app/library update

Keep one `#reset` control inside the search/filter panel, directly after the last filter, labeled Reset filters. It spans the filter grid on desktop (right-aligned button) and is full-width on mobile with a 44px minimum touch target. Preserve the existing reset handler, search focus, persisted filter state, deep-link handling and all 264 catalog IDs. Verify the website and packaged app, including offline, before declaring publication. See [candidate checkpoint](../technical/workout-import/MANUAL-LIBRARY-PICKER-CANDIDATE.md).
