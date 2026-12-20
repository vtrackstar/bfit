## December 19, 2026 — Expanded Personal navigation and workout UI qualification

Expanded the independent Personal core audit to cover Home, Personal, Today, Train, Progress, Learn, More, all nine free programs/routines, Nutrition, training downloads and educational downloads. Added browser coverage for exercise substitution/reason, multi-set logging, rest-timer skip, completion announcements, CSV/TSV manual-conversion fallback, and exact-package offline persistence of Nutrition and workout records. Exact-head CI is pending; no production deployment was made.

## December 19, 2026 — Verify Today dashboard offline

Extended Personal offline browser qualification to open Today after disconnected reload and verify the progress card and selected navigation without network access, in addition to saved workout/history verification.

## December 19, 2026 — Personal release gate scoped to Personal offline evidence

Removed the unrelated unified-guest offline workflow dependency from the Personal production release gate. The Personal core browser workflow itself must pass manual save/run, service-worker activation and offline reload, and retain its own offline report artifact; exact-main Personal origin migration remains required. This keeps the release tied to the actual guest Personal package rather than broader unified-guest staging.

## December 19, 2026 — Personal UI journey audit and manual builder scope

Corrected manual builder guidance so users are not led to enter running, cycling or distance/time-based activities as set-and-rep prescriptions. The independent responsive audit now completes first-use setup in an isolated browser and checks the Today progress card and selected navigation across mobile, tablet and desktop. Corrected the Personal package workflow's extracted-source directory mismatch. CI proof is pending; no production deployment was made.

## December 19, 2026 — Exact-commit release qualification

The manual guest production workflow now requires successful unified guest sealed/offline qualification and Personal origin-migration contract runs on the same exact current main commit as the Personal core UI package and audit. This prevents deployment from relying on mismatched or stale qualification evidence.

## December 19, 2026 — Focus recovery after runner redraws

Keyboard focus is restored after exercise substitutions and typed “mark completed as written” actions, in addition to result and skip actions. The runner returns focus to the next actionable field or the workout heading when finished; the Personal core audit checks these paths.

## December 19, 2026 — Workout runner focus recovery

Keyboard focus now moves to the next available result field after native skip/early-finish and typed result/skip actions, falling back to the workout heading when the session is complete. The Personal core UI audit checks these paths.

## December 19, 2026 — Independent Personal UI qualification and release-gate refresh

Added a Personal core package build that is independent of importer parser qualification, plus a mobile manual-workout create/run/complete/reload/history browser journey. The core UI audit now covers manual-builder tracking limitations, workout announcements and focus placement. Refreshed the production release workflow to require the exact-main core package and audit, and a fresh expected Worker version readback instead of obsolete PR/version pins. Read-only provider baseline: `bfit-app` Worker v16 at 100% traffic; Netlify QA remains SSO-protected. No production deployment or provider mutation was made. CI proof is pending.

## December 19, 2026 — Manual workout builder limitations clarified

My Workouts now clearly discloses that manual entry supports one set-and-rep session at a time, optionally with weight, and does not support pace, distance, jump contacts, throws, timed intervals or isometric holds. The category control is associated with the explanation for accessibility, and the core UI audit checks the disclosure. This prevents inaccurate manual entry of non-repetition training prescriptions.

## December 19, 2026 — Workout runner keyboard focus

Starting or resuming a native or typed workout now moves keyboard focus to its programmatically focusable heading. The independent Personal core UI audit asserts this focus behavior's implementation alongside screen-reader announcements. Included in draft [PR #229](https://github.com/vtrackstar/bfit/pull/229); browser qualification is pending.

## December 19, 2026 — Correct Personal core UI audit harness

The first independent audit run [50543608003](https://github.com/vtrackstar/bfit/actions/runs/50543608003) reached the packaged audit but failed before page checks because 11 existing regex assertions were over-escaped. The audit harness has been corrected; exact rerun [50543896323](https://github.com/vtrackstar/bfit/actions/runs/50543896323) is queued. No app UI defect or successful audit is inferred from the failed harness.

## December 19, 2026 — Personal workout accessibility and independent UI audit

Draft [PR #229](https://github.com/vtrackstar/bfit/pull/229) adds screen-reader announcements for native and typed workout transitions (exercise, position, target and completion) and an independent Today/My Workouts browser audit across mobile, tablet and desktop. The importer page and its full audit remain unchanged. Validation run [50543815805](https://github.com/vtrackstar/bfit/actions/runs/50543815805) was queued after this code change; browser proof is pending.

## December 19, 2026 — Independent Personal core UI audit

Draft [PR #229](https://github.com/vtrackstar/bfit/pull/229) adds a mobile/tablet/desktop audit for Today and My Workouts that runs independently from importer-specific browser review. The full importer audit remains intact; this change only prevents importer test failures from blocking visibility into the rest of the Personal UI. Validation run [50543608003](https://github.com/vtrackstar/bfit/actions/runs/50543608003) was queued at first poll; screenshots/report are pending. No app behavior or deployment settings changed.

# BFit Training Hub — Change Log

## 2026-12-19 — Personal UI deployment preparation and contractor handoff

- Added [Personal UI deployment and contractor handoff](docs/developer/PERSONAL-UI-DEPLOYMENT-HANDOFF-2026-12-19.md), including the guest-only scope, importer boundary, exact-head CI evidence, deployment sequence, rollback boundary and contractor acceptance record.
- Added isolated draft [PR #228](https://github.com/vtrackstar/bfit/pull/228) for the shared runner target-shape investigation and contractor handoff. The browser diagnostic established the scalar target/measure and actual payload; the UI's explicit `unit:null` was rejected by the validator. PR #228 now accepts null as no unit and adds a matching regression. The earlier shared-engine suite passed 326 assertions (run [50509551096](https://github.com/vtrackstar/bfit/actions/runs/50509551096)), but that run predates the null-unit fix; the new fix and browser flow still need exact-head CI.
- Updated the owner start page, developer packet, technical onboarding map, app/data instructions, release/QA instructions and continuity guide. Importer parser work remains separate and importer presentation remains in scope.

## 2026-12-19 — Importer deployment handoff and qualification status

- Added [Importer Deployment Handoff](technical/workout-import/IMPORTER-DEPLOYMENT-HANDOFF.md) for the next developer/agent, including scope, current PR/CI evidence, architecture boundaries, next work order, coordination with the main UI workstream, and explicit release gates.
- Updated [source-workbook coverage](technical/workout-import/SOURCE-WORKBOOK-COVERAGE.md) to reflect the current private candidate: explicit review, save, typed execution and Personal history exist in the candidate, but production release remains blocked.
- Updated [canonical current state](docs/BFIT-CURRENT-STATE.md) with the exact-head browser qualification failure and links to the handoff.
- PR #225 remains draft/unmerged/undeployed. The last verified functional CI head, `a12b1e00a1b46724a81f7d81984ce253a3d02f17`, passed parser/regression, migration, guest integration, backend, offline rebuild and site smoke checks, but both browser qualification paths failed on first imported strength result validation. The actual queue target must be inspected and corrected; do not weaken the test.
- Documentation-only status: this entry does not represent a production release or authorize merge/deployment.

## 2026-12-16 — Hub Free Guides carousel

- Merged PR [#192](https://github.com/vtrackstar/bfit/pull/192): the eight Free Guides cards now use a touch-friendly horizontal scroll row with snap behavior, previous/next controls, and Show all/restore behavior. Foundation Training remains first and featured; the separate Your First collection is preserved.
- Exact-main site smoke, coaching regression, and GitHub Pages deployment workflows succeeded: [site smoke](https://github.com/vtrackstar/bfit/actions/runs/49822026120), [coaching regression](https://github.com/vtrackstar/bfit/actions/runs/49822025826), [Pages deployment](https://github.com/vtrackstar/bfit/actions/runs/49822019904).
- Hub presentation only. No app runtime, local records, workout prescriptions, pricing, or coaching service behavior changed.

# BFit Training Hub — Change Log

## 2026-12-13 — Personal guest update

- Select Enter Personal to explore nine free programs. Open a workout directly where available, log meals and habits, and review progress. Keep using the browser or home-screen icon where you saved your records. In More, check for a training download update before going offline. Accounts and cloud sync remain off.
- [Guest upgrade, rollback and release checks](https://github.com/vtrackstar/bfit/actions/runs/49210251042). Local records remain in the original browser. Client, Athlete, Coach and Team are unavailable.

## 2026-12-11 — Free BFit App beta upgrade

- Live: updated training and reading content, nutrition diary and habits, offline downloads, and combined local-record archives. Accounts, cloud sync and restore remain unavailable.
- [Live file verification](https://github.com/vtrackstar/bfit/actions/runs/48920286068): 174/174. [Hosted browser checks](https://github.com/vtrackstar/bfit/actions/runs/48920863547): Chromium, Firefox and WebKit passed. Physical-device installation and human usability checks remain open.
- Public guide, policies and navigation wording reviewed separately before website publication. Paid service terms and prices unchanged.

## 2026-11-28 — draft, not released

- Beginner-first audit (draft PR #27): practical effort and setup cues, cross-guide examples, paused Twitch policy (Gamer Fit excluded), and 15 catalog entry revisions with 231 stable IDs. Preflight revision `96fa8ebc` passed all six jobs: site/5K `46209741640`, mobility `46209741665`, conditioning `46209741696`. Pistol Squat remains planning; Understanding Macros not found at expected guide path. Historical branch pagination exhausted; individual outstanding differences still require selective review. Not yet published; physical-device and independent reader testing remain open.

## 2026-11-27

- Migrated the 226-entry Exercise & Movement Library from its reviewed v6 source archive into `exercise-library/` on the BFit GitHub Pages site. Preserved BFIT deep-link IDs, the full written catalog, searching, filters, and the live-approved-feed fallback. Updated hub and guide references, added sitemap coverage and static/browser checks. Keep the previous external site available during the cutover; its original host cannot be redirected from this repository.

## 2026-11-26

- Prepared Conditioning Training as the sixth main training guide: ten lessons, adaptive land-based workouts, timers and actual records, recovery review and local backups. Initial public scope excludes automated swimming and the hardest intervals pending specialist review. Physical-device and independent reader testing remain open; publication requires passing release checks.

- Completed low-risk hub polish: cross-guide recommendations, local saving descriptions, removal of obsolete coaching CSS, sharing metadata and two PNG preview cards. Added Gamer Fit source/performance report; see current audit handoff for measured results and open physical-device/reader checks.

- Published Your First 5K, added an evergreen Coming Next card and synchronized the published catalog, sitemap and link checks. Added collection shortcuts, overflow controls, collection descriptions, clearer running-guide cards and guidance for combining programs.

- Published the beginner-language and navigation update across the hub and nine guides and plans in `2298d0c`. Changes include Foundation’s general starting route, Athleticism’s rest labels, clearer first workouts, and equipment-specific Pull-Up instructions. Dead hang is defined on both the hub and guide.
- Updated the handoff, catalog, sitemap, release checks, and milestone publication records. Twitch stays off the hub until Bryan requests its return. Prices and the coaching comparison live on the coaching page. Physical-device and beginner reviews remain open.

## 2026-11-16 — Experience-first copy and inclusive starting routes

- Lead with eight years coaching athletes and general-population clients. Keep one earned-credentials reference (NSCA-CSCS, NASM-CPT, NASM-CNC) in the hub qualifications section.
- Use “Build my workout” in Foundation Training and describe the Run Strong route by current running ability.
- Add a fictional beginner coaching example and clarify that Premium supports independent training with regular guidance.
- Add a printable workout record linked from Run Strong and Gamer Fit. Foundation has a workout/record-sheet download; Athleticism has browser completion tracking and backup export. No shared digital log was added.
- Keep nutrition scope information and disclosure behavior intact. Price display on the hub is intentional: Premium $199/month and Elite $499/month; intake remains paused.

## 2026-11-14–16 — Hub coaching and guide usability updates

- Centralize detailed nutrition coaching scope on the hub; show coaching examples before visible prices and an expandable comparison.
- Give guide cards clearer destinations and prioritize usable guides over coming-soon programs.
- Clarify setup, exercise-help, recording, return-navigation, and next-session instructions while preserving training prescriptions.
- Separate Gamer Fit movement breaks from workouts and simplify Run Strong starting choices.
- Automated checks passed for navigation, mobile layouts, accessibility, saving, and downloads. Real-phone performance, exercise-video validation, and independent-reader testing remain separate checks.


## 2026-11-10 — Prelaunch housekeeping while coaching intake is closed

- Kept all four free guides available and preserved workout programs and exercise IDs.
- Added a stable coaching availability page with an accurate paused-intake message.
- Redirected the hub and four guide coaching calls-to-action to that page instead of the closed questionnaire. Current form link stays documented for the eventual hard launch.
- Added checks that prevent direct links to the closed form while intake is paused, and extended navigation/browser QA to the new page.
- Updated the repository README and a single prelaunch checklist with source-of-truth URLs, pending form/Zapier checks, exercise-demo review, and mobile testing.
- Identified older Drive drafts as historical backups. No Drive file was deleted, moved, overwritten, or added while storage access is limited.
- Preserved the previous main commit (`5f52ea436d29bb8412b35657a29da729069ea657`) as a Git history restore point.


## 2026-11-05 — Return to all guides while reading

- Foundation and Athleticism now show a small **All guides** link throughout reading or workout sessions, including on a narrow phone. It returns to the main BFit Hub, where readers can switch guides without finishing the current one.
- Existing Hub links remain in every guide's header. Gamer Fit and Run Strong already use sticky headers, so they did not need an additional floating control.
- In Athleticism, the new link sits opposite the existing in-guide Back control; **Back** still changes screens within Athleticism, while **All guides** goes to the Hub.
- Added a mobile-browser regression check for the new links, including touch target size and avoiding overlap with the Athleticism Back button.
- No workout prescriptions, progress data, exercise IDs, or coaching links changed.


## 2026-11-05 — Training-audit fixes and beginner-path checks

- Added a short readiness note to Athleticism before the plan-selection cards. It links back to Foundation and to the guide's first-workout walkthrough; the Jump Starter option still requires basic landing preparation.
- Cleaned up old workload fields in the Athleticism data: the isometric and overall strength fields now agree with the separate lifting/isometric set counts. No exercises, sets, reps, distances, or training days were changed.
- Made Jump Starter's weekly chart totals use the actual reduced workout rows rather than another list of numbers.
- Added automated program-total checks and first-visitor navigation tests to the normal GitHub Actions run.
- Still needs real-device beginner feedback and a separate check of the external exercise demonstration links.


## 2026-11-05 — Cross-guide design consistency pass

- Preserved distinct guide palettes and page layouts; this change is navigation and UI polish, not a redesign.
- Added an explicit **BFit Hub** link in the visible header of Foundation, Athleticism, Gamer Fit, and Run Strong. Their local guide-home or Start actions still operate inside their guide.
- Distinguished internal exercise indexes (**In-guide exercises**) from the separate **Exercise Library** destination on the hub and in Run Strong.
- Added consistent minimum 44px touch targets and keyboard-focus affordances for the new Hub links, adapted to each guide's own palette and mobile breakpoint.
- Kept workout engines, program data, exercise IDs, storage keys, coaching form, and third-party community destinations unchanged.
- Remaining design review: verify real narrow-phone header spacing and screen-reader behavior; use GitHub smoke tests as regression evidence, not a substitute for manual QA.


## 2026-11-05 — Hub-first visual hierarchy and guide navigation polish

- Kept BFit's existing navy, cream, green, and blue guide palettes. Updated the hub's visual hierarchy rather than redesigning it.
- Emphasized Foundation as a starting option, clarified all four card outcomes, reduced intro spacing on mobile, and made Exercise Help easier to find.
- Split the hub's coaching section into Premium and Elite summaries with one prominent questionnaire button and a clearly labeled illustrative coaching check-in (not a client testimonial).
- Moved Foundation's reset action into an accessible Options menu, simplified Athleticism's small-screen nav and saved-progress wording, shortened Gamer Fit's topbar label and initial hero spacing, and tucked Run Strong's Download/Print tools into a secondary menu.
- Standardized the coaching-link language across all guides. Corrected an old Athleticism in-app statement: BFit Lounge is public, while coaching clients have a separate private area.
- Added guide-layout mobile interaction tests and updated the Run Strong download test to account for its menu. Hub responsive, keyboard, accessibility, and guide-entry tests continue to run in GitHub Actions.
- **Not changed:** training programs, exercise IDs, workout calculations, published prices (shown only in the questionnaire at that time; superseded by the November 14–16 update), and individual guide color systems.


## 2026-11-04 — BFit Lounge invitation correction

- Added the BFit Lounge public invitation (`https://discord.gg/9yfqjvZPg`) to the hub and all four guides.
- Corrected earlier wording: the BFit Lounge is an open community; Premium and Elite coaching clients have a separate private client area.
- Confirmed all five repository HTML files contain clickable Instagram, TikTok, Twitch, and Discord links.
- Gamer Fit's large source was retrieved through GitHub blob access and its two-plan coaching copy was corrected.
- GitHub Pages published the current five-page commit successfully. The final smoke-test run was still in progress at the time of this note; external profile availability and signed-out Discord joining are not yet independently verified.

## 2026-11-04 — Public BFit Lounge and social-link consistency

- Published the previously supplied [BFit Lounge Discord invitation](https://discord.gg/9yfqjvZPg) alongside Instagram, TikTok, and Twitch on the hub and all four guides.
- Clarified that BFit Lounge is a public community, while Premium and Elite clients have a separate private coaching area.
- Updated Foundation's leftover private-only Discord sentence and corrected the README and launch audit.
- Preserved workout generators, exercise IDs, prescriptions, and the existing coaching inquiry form.
- All five source files contain all four links; signed-out external click-through and post-change automated browser checks are separate release verifications.

## 2026-11-04 — Social links across the hub and guides

- Added Instagram (`@_trainwithbfit`), TikTok (`@_trainwithbfit`), and Twitch (`gamewithbfit`) as clickable links on the hub, Foundation, Athleticism, Gamer Fit, and Run Strong.
- Made the links easier to find: a Connect section on the hub, guide coaching/footer links, and a Foundation sidebar shortcut.
- Initially no invite URL was available in the repository; this was superseded when the public BFit Lounge invite was supplied and linked across all five pages.
- Replaced Gamer Fit's outdated single-coaching-plan copy with Premium and Elite; programming and workbook logic were not intentionally changed.
- Checked that each of the five HTML sources contains all three profile destinations. External account availability and live mobile rendering still require verification.


## 2026-11-04 — Premium and Elite coaching wording

- Updated the hub, Foundation, Athleticism, and Run Strong to identify two coaching plans: Premium and Elite.
- Removed single-plan claims and kept pricing off public pages; the questionnaire remains the destination for current terms.
- Left programming, workout builder logic, export functions, and exercise IDs intact.
- Gamer Fit initially required separate Git blob access; it was subsequently retrieved and its Premium/Elite copy was updated.
- The Google Form's actual plan descriptions and its email/Zapier follow-up were not accessible for verification.


## 2026-11-04 — Launch audit and testing

- Fixed Foundation's placeholder logo navigation.
- Added clear page descriptions to Athleticism and Gamer Fit.
- Added GitHub Actions source checks and desktop/mobile Chromium smoke tests.
- Checked the Foundation workout builder, browser saving, HTML export, Gamer Fit text download, Athleticism program navigation, and Run Strong offline download.
- Added public-link status checks and a separate [launch audit](LAUNCH_AUDIT_2026-11-04.md) with remaining manual tests.
- Followed the verified library redirect and updated 171 exercise-library host references across the four guides, keeping exercise-ID fragments unchanged.

## 2026-11-04 — Repository cleanup and link consistency

- Replaced the old `Forbfit` README with setup instructions, an accurate repository map, the current free Pages URL, guide links, and an honest release-check checklist.
- Refreshed the hub's first-person introduction and added a low-pressure individual-coaching link.
- Updated all four guides' internal links so Foundation, Athleticism, Gamer Fit, Run Strong, and the hub use `https://vtrackstar.github.io/bfit/` URLs.
- Added canonical URL metadata to the hub and each guide.
- Added a sitemap, an accessible not-found page, and `.nojekyll` for straightforward static hosting.
- Preserved the existing exercise-library links on the separately hosted library; its canonical replacement destination has not been confirmed.
- Did not intentionally alter exercise programming, workout builders, exercise IDs, training prescriptions, or form destinations.

## Prior repository content

- **2026-11-04:** Initial hub and four interactive guides added to GitHub Pages from the November 2 editorial candidates; later first-person coaching and hub navigation updates.
- **Before GitHub:** The site and guide sources were developed across separate BFit guide projects. The files currently in this repository are the source for this GitHub Pages site. Older `CURRENT` or editorial handoff copies elsewhere are not automatically synced.

## Release verification boundary

GitHub Actions deployment success confirms a successful deployment of repository files; it does **not** guarantee a full interactive browser test. Check in particular: mobile menus, generated workouts, exported downloads, saved state after reload, first-workout completion, exercise-library links, and external questionnaire links.

## 2026-11-27 — Mobility coordinated release

- Add standalone Mobility education and Build Your Mobility adaptive practice, with eccentric-strength teaching and clear complementary use with Gamer Fit.
- Add hub cards, guide navigation, metadata and sitemap entries. Preserve saved workout storage and existing exercise anchors.
- Expand the central library from 226 to 231 written-reviewed definitions; all 18 mobility workout movements map to stable IDs. Two older unpublished records excluded; no newly verified demos.
- Development functional and full-site smoke checks passed (runs 46037928368 and 46037928360). Physical-device, independent reader and actual footage review remain open. Verify the deployed Pages revision and public catalog after release.
