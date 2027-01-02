## January 1, 2027 — public privacy notice hosting correction

- Public privacy notice v6 names current GitHub Pages and Cloudflare hosting. Prior v5 policy preserved; customer service terms and previously recorded acceptances are unchanged. The current policy is [available here](https://vtrackstar.github.io/bfit/policies/privacy/).

## January 1, 2027 — Personal v1.1.0 Running Progress

Open Progress → Running for recent efforts, recorded time, distance and weekly totals. Average pace pairs measured time and distance from the same continuous effort. Completed continuous Your First 5K runs qualify with actual measurements. Plans and run/walk targets never supply results. Plus can filter by saved tags. Eligible imported measurements appear separately in connected reports.

- Record multiple tags on a run. Sprints and efforts tagged Intervals, Sprint or Fartlek stay out of average pace.
- If prompted to update before syncing, reopen BFIT in the same browser. Keep your local data.

Production: Cloudflare v58, Supabase backend v87, protocol 3. [Qualified release](https://github.com/vtrackstar/bfit-core/actions/runs/53241503774) and [production readback](https://github.com/vtrackstar/bfit-core/actions/runs/53241881690) passed; 356 files and 222 offline entries verified. The compatible reader-only v56 is the recovery floor; v55 cannot read the new tagged results. See [current state](docs/BFIT-CURRENT-STATE.md) for precise release and remaining acceptance evidence.

## January 1, 2027 — BFIT Personal and Plus v55: presentation and usability

- Choose Calories, Macros, Both or Journal in the Nutrition diary. Both plans use one food diary; the display does not change stored foods or nutrient calculations. Journal hides numerical summaries; missing nutrient values remain unknown. Numeric focus is retained within the browser session; visibility uses the existing saved preference.
- Search for food without an automatic catalog dump. Browse All foods, Recent, Frequent or Favorites when needed, with up to ten results per page. The existing 125-food catalog is unchanged.
- Build workouts with compact preset grids, accessible plus/minus controls, wider mobile inputs, selected states and the existing Quick/Detailed options. The shared numeric controls preserve prescriptions and workout records.
- The app and public guide distinguish future workout plans (Free and Plus) from local review of past completed workouts and eligible Plus connected history saving/comparison. Membership pricing, eligibility and Training sync requirements are unchanged.

Cloudflare v55 `45f58e2c-7ac5-4a88-b77e-41359246023e` was live at 100% traffic at this historical checkpoint (deployment `85084c59-01a3-486c-ac99-7fbf833edb67`). [Exact candidate browser qualification](https://github.com/vtrackstar/bfit-core/actions/runs/53229183930) passed the four focused checks at each of 320, 390, 768 and 1366 px. [Production readback](https://github.com/vtrackstar/bfit-core/actions/runs/53230461995) passed all 355 assets and 221 offline installation entries. Worker runtime, bindings and backend are unchanged. No live customer records or payments were changed. Physical-device acceptance and signed-in commercial/history acceptance are separate; neither is established by these checks.

## January 1, 2027 — earlier same-day website and app improvements

- Personal v52: clearer first-time Welcome and Get started screen; live mobile screenshot confirmed by the owner. [Live capture evidence](https://github.com/vtrackstar/bfit/actions/runs/53183011907).
- Hub: shared responsive navigation, active location, athlete-goal shortcuts and clearer personalized-services copy ([#318](https://github.com/vtrackstar/bfit/pull/318)). App guide grouped around installation, getting started, features, plans and help.
- Storefront: migrated from Tiiny to [Cloudflare Pages](https://bfit-storefront.pages.dev/), retaining the 36 offerings and program checkout routes. Hub links migrated in [#320](https://github.com/vtrackstar/bfit/pull/320); Personal v53 updated active and new offline reading links. Immutable historical reading releases remain preserved. [v53 production verification](https://github.com/vtrackstar/bfit-core/actions/runs/53219447094).
- Public Free/Plus comparison clarified in [#322](https://github.com/vtrackstar/bfit/pull/322). No price or entitlement change.

## December 31, 2026 — BFIT Personal v42 / Plus historical Insights

Cloudflare v42 is live at 100% traffic (10:07 p.m. ET; January 1, 2027 03:07 UTC), deployment `c049ebce-7b49-404f-86a6-36421019982e`, Worker version `32a9901a-7843-468a-9fe2-4d60eb365228`. The Plus historical comparison view is published in Insights; PDF and Excel comparisons remain available through the report pipeline. Backend v75 is the paired release. GitHub Actions verified the baseline, assembled the 333-file package and produced the upload manifest; Cloudflare uploaded only the two Insights files and updated inventory. Worker code, bindings and runtime configuration matched v41. [Production readback](https://github.com/vtrackstar/bfit-core/actions/runs/53080213649) verified all 333 assets and Insights, service-worker and Nutrition security headers. The initial readback used an incorrect Nutrition URL; the corrected run passed. No account or payment records were modified.

**Remaining:** signed-in historical save/retrieval, comparison and report acceptance; written assessment member checkout and purchase fulfillment. The existing public assessment link is retained; no separate discounted capacity is activated. Guide changes reflect deployed availability, not customer acceptance. Older release entries below are historical.

## December 31, 2026 — BFIT Personal Plus historical comparison backend v74

Supabase `bfit-personal-integrated` v74 is active. The existing PDF and Excel report pipeline now includes comparisons of eligible imported and newer recorded resistance-training observations, with source and measurement distinctions retained. Four changed modules matched deployed source readback. Fourteen focused checks passed against the candidate with synthetic native observations; no actual customer report delivery or authenticated history save is claimed. The in-app Insights response remains unchanged until its comparison view is ready. The historical-import gate remains enabled. No new billing or storage schema changes were made.

Private candidate: `6a71343d4079d4b4576762db1c9e2d4fe0f1622f`. Website guide changes describe the activated report capability, not full signed-in acceptance.

## December 31, 2026 — BFIT Personal public release v41

Cloudflare deployment `6b0931d4-c5c6-43a7-a844-aebb45c62161` activated Worker version `cbf8a2a8-3a15-493a-b47e-78d5794fd2c4` at 100% traffic at 9:21 p.m. ET (January 1, 2027 02:21 UTC). The release message records historical import activation; the integration handoff reports Supabase v73, two successful PostgreSQL qualification runs, HTTP 200 for the importer and HTTP 401 for an unsigned history request. Signed-in production saving, retrieval and historical comparisons remain unverified. Written assessment member checkout and actual purchase fulfillment remain pending. No live payment or customer record was created in this documentation update.

## December 31, 2026 — BFIT Personal public release v40

Cloudflare version `6ced4b40-fc87-4bcc-bcae-3fab80919b0c` serves [BFIT Personal](https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html). Public storage now accepts the deployed origin. The browser retained device setup after reload. Train separates workout plans from local review of completed results. Account includes password and backup visibility controls. All ten changed public files matched the release. The 333-file package retains 221 offline entries.

Registration, recovery, account sync, reports and Plus checkout are enabled. Authenticated production acceptance and purchase fulfillment still need verification. Saving imported history and member checkout for written assessments remain unavailable. No live test purchase was made.

## 2026-12-22 — Personal guest beta and infrastructure release (verified)

- Personal closed beta now includes workout import and review, expanded Exercise Library discovery, Nutrition and unified Progress, offline use and supported encrypted backup/explicit insert-only restoration. Existing guest records remain local; no accounts, cloud sync, paid entitlements, Coach or Team activation. Physical-device acceptance remains pending.
- The integrated release [51147662492](https://github.com/vtrackstar/bfit/actions/runs/51147662492) and library update [51162499522](https://github.com/vtrackstar/bfit/actions/runs/51162499522) were followed by the routing-only v22 deployment [51208962592](https://github.com/vtrackstar/bfit/actions/runs/51208962592), December 22 ET (December 23 UTC). Production readback passed; v22 retains all 236 application assets and 181 offline assets. No user-facing feature change in the routing-only release.
- Safe static asset delivery bypasses unnecessary Worker execution, with the guest API and nutrition security boundaries retained. Persistent low-sample monitoring is enabled. Local qualification measured fewer Worker invocations; actual production usage improvement remains to be measured. No new paid infrastructure.
- [Open the app](https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html). [Canonical current state](docs/BFIT-CURRENT-STATE.md) supersedes earlier dated candidate and release-status entries. Older entries remain historical evidence.

## 2026-12-20 — Complete Personal guest navigation and UI qualification

- Primary app navigation is now **Today | Train | Progress | More**.
- Train is the workout gateway: continue or choose a saved workout, create one, or import one. My Workouts returns to Train, and all workout paths use the shared runner.
- Progress keeps the existing full saved-training view and its filters; Today no longer duplicates the full progress view.
- More keeps records/backup and adds a separate Learn & resources route to the BFIT Hub.
- Import wording is consistent across My Workouts and the manual builder.
- Exact code head qualified: `cf791917d885d226e1dbdedc31fbff61154ee9cc`. Personal responsive UI, importer Chromium/WebKit (including offline and browser backup), sealed guest/offline, parser/package/regression, backend, coaching, first-5K, purpose journeys and full public-site audit all passed.
- PR [#231](https://github.com/vtrackstar/bfit/pull/231) is open and unmerged. Production Worker remains on version `52d1651e-7763-4bc8-94bd-70ac0fd1b786` at 100% traffic; no production deployment occurred. Accounts/cloud sync/Coach/Team/paid activation remain disabled. Production release still requires exact owner confirmation `DEPLOY-BFIT-GUEST-BETA`.

## 2026-12-20 — Restore workout runner keyboard focus

- Added shared heading and next-control focus helpers for native and typed runners.
- Restores focus on start/resume and after saved set/results, skips, unmeasured completion and exercise substitutions.
- Targeted source-contract checks pass (8/8). Latest commit: `346ac8489a353ddd534672d13c0ee3d88b1c9568`.
- The preceding head passed Personal package and bounded parser jobs; exact latest-head package/parser and browser qualification are still running/queued in [50572092924](https://github.com/vtrackstar/bfit/actions/runs/50572092924). Do not treat this as a UI audit pass. PR #230 remains draft/unmerged; no production deployment.

## 2026-12-20 — Fix missing workout runner live announcement region

- Diagnosed the recurring `#runner-announcement` audit timeout as a real DOM omission in `.github/bfit-private-app/programs.html`, not a stale Playwright locator.
- Added a polite, atomic screen-reader announcement region to native and typed workout runner rendering; wired current-step and completion messages; retained the node across redraws; added visually-hidden styling without removing it from the accessibility tree.
- Exact code head: `a4a1d26817d6dc3e3eb432b40c378988d6fcd6ef`. Source syntax checks passed in importer foundation run [50570604901](https://github.com/vtrackstar/bfit/actions/runs/50570604901). Parser checks passed; package/browser jobs continue. Site audit [50570608225](https://github.com/vtrackstar/bfit/actions/runs/50570608225) is running.
- UI and importer qualification are not yet complete. Keep PR #230 unmerged until responsive UI audit, WebKit, backup and all release checks pass.

## 2026-12-20 follow-up — Offline browser journey passed; shared UI audit blocker isolated

- The importer browser run [50570197945](https://github.com/vtrackstar/bfit/actions/runs/50570197945) completed import review/approval, local save, runner resume, history, service-worker activation, controlled reload and offline reopening successfully.
- The same job then failed its responsive UI audit at `#runner-announcement` (`personal-app-ui-audit.playwright.mjs:209`). The standalone Personal core UI audit fails at the same point. Offline lifecycle passed; the overall browser job remains failed due to the UI audit. WebKit and backup checks did not run after the failure.
- This isolates the current shared blocker to the runner-announcement UI/test contract rather than importer save/reload/offline behavior. Preserve the assertion and investigate both runner DOM and audit locator.
- Site audit [50570197928](https://github.com/vtrackstar/bfit/actions/runs/50570197928) had advanced past hub keyboard/accessibility and video preview; education/guide safety checks remained in progress. No merge or deployment.

## 2026-12-20 — Personal core UI and importer integration checkpoint

- Consolidation PR [#230](https://github.com/vtrackstar/bfit/pull/230) is open, draft, mergeable and unmerged on `ui/personal-core-release-consolidation-2026-12-20`; exact code head: `59bcaeb6ad9e2d121cb439d115a90d9e32b70aec`.
- Exact-head sealed guest/offline [50570197879](https://github.com/vtrackstar/bfit/actions/runs/50570197879), technical foundation [50570197907](https://github.com/vtrackstar/bfit/actions/runs/50570197907), synthetic PostgreSQL backend [50570197969](https://github.com/vtrackstar/bfit/actions/runs/50570197969), importer regression [50570197921](https://github.com/vtrackstar/bfit/actions/runs/50570197921), coaching regression [50570197952](https://github.com/vtrackstar/bfit/actions/runs/50570197952), and Personal package/parser jobs in [50570197945](https://github.com/vtrackstar/bfit/actions/runs/50570197945) passed.
- Personal core UI audit in `50570197945` failed: Playwright timed out waiting for `#runner-announcement` at `personal-app-ui-audit.playwright.mjs:209`. The UI audit did not complete; no UI/accessibility/offline UI pass is claimed. Diagnose the runner/announcement contract without weakening the assertion.
- Importer Chromium browser qualification in `50570197945` had passed IndexedDB/Safety, real XLSX/DOCX, review controls and specialized adapter fallbacks; sealed save/reload/offline import was still running, and visual/accessibility, WebKit and backup steps were pending. Push importer foundation run `50570194528` remained in progress.
- Site smoke `50570197928`: first-5K browser and purpose journeys passed; broad audit was still running, so the complete site audit is not green yet.
- Guest-only boundary unchanged. PR remains unmerged; no production deployment or Worker mutation. Merge requires explicit owner approval; production deployment separately requires `DEPLOY-BFIT-GUEST-BETA` after final main validation.

## 2026-12-19 — Offline authority snapshot assertion and source-seal reconciliation

- The PR #225 browser run passed the IndexedDB/Safety, real XLSX/DOCX, review/fallback, saved-history, service-worker install/activation, reload/control and offline reopen stages.
- The last assertion failed because the test assumed authority revision `7`; the valid persisted mutation sequence produced revision `14`. This was a stale test expectation, not data loss.
- Test commit `f4f285dabcd783fab85af68ba50c56747f6ddd08` captures the complete valid authority snapshot before offline mode and deep-compares the full snapshot after offline reload, preserving a stronger integrity assertion without relying on a fixed revision number.
- PR #191's stale source seal was reconciled against the independently retained production-origin readback artifact `17332043802`: inventory SHA-256 `599e747ddfa30a9408dcef6d5eecc7f57e80ff51438a2fc2b1755245700e79a3`, 218 assets and zero hash/size mismatches; offline cohort ID `06ae6288ca56bcbc296832da1e10e4a89af1ee06e93ef6010c73a9c2e483f2bc`, 163 entries, account page excluded. The workflow still re-fetches and verifies the source before package admission.
- Exact-head reruns are queued. No full browser qualification, merge or production deployment is claimed.

## 2026-12-19 — Offline qualification harness integrity correction

- The packaged browser journey reached service-worker installation after verifying all three saved-history rows and their correct exercise labels.
- The worker became redundant because the test server deliberately instruments `app/import.mjs` for an assertion, while the worker's embedded integrity manifest still described the unmodified file. The worker correctly rejected the altered bytes.
- Updated the test worker manifest with the exact instrumented import-module bytes, byte count and SHA-256. Other test-only transformed cohort files remain hash-verified; production worker code and app package are unchanged.
- Test commit: `829a1a1b30ffeebc5ada278f17458e03718657eb`. Exact-head foundation and regression reruns are queued. No qualification pass, merge or deployment is claimed.

## 2026-12-19 — Importer history integrity correction under qualification

- Expanded the sealed Personal browser journey to preserve all three attempts for the imported program: one completed, one earlier partial, and one later substituted/partial.
- Corrected the history renderer to compare each saved result timestamp with the exercise-substitution timestamp. Earlier completed work remains labeled with the original exercise; later work shows the replacement and reason. Row-level browser diagnostics verified the three distinct rows and their correct labels.
- Fixed test-only ordering and locator issues without removing history or safety assertions: history is inspected after navigating back to the library, the final summary expects three attempts (one completed, two partial), and the completed status uses exact text matching.
- Implementation commit: `fa0d00cf7a331bafa4ed6fdd1c98485d6a3031b3`. Test correction: `137371afe311836b47b5f2ed51e4a6e2f1e47c99`. Importer regression passed on the test correction (`50543884174`); the fresh full parser/browser qualification is pending (`50543884168`). Sealed guest/offline rebuild passed on the preceding corrected head (`50543641513`). Visual/accessibility, WebKit, backup/offline browser checks and physical-device acceptance remain open. PR #225 remains draft/unmerged; no production deployment is authorized.

# BFit Training Hub — Change Log

## 2026-12-19 — Importer deployment handoff and qualification status

- Added [Importer Deployment Handoff](technical/workout-import/IMPORTER-DEPLOYMENT-HANDOFF.md) for the next developer/agent, including scope, current PR/CI evidence, architecture boundaries, next work order, coordination with the main UI workstream, and explicit release gates.
- Updated [source-workbook coverage](technical/workout-import/SOURCE-WORKBOOK-COVERAGE.md) to reflect the current private candidate: explicit review, save, typed execution and Personal history exist in the candidate, but production release remains blocked.
- Updated [canonical current state](docs/BFIT-CURRENT-STATE.md) and this handoff with the latest exact-head qualification evidence.
- Corrected the imported strength-result/queue identity failures, kept the production Personal validator independent of candidate execution modules, and added the production validator to the sealed private package build.
- Fixed a real early-finish review defect: the app saved remaining movement IDs but did not append the “Not completed” section to the review. The UI now appends it; the browser test checks both the persisted remaining movements and their display. The confirmation disclosure test now checks visibility rather than DOM count.
- At code commit `9b133e3813423ac3fa247fc46ae9d7dcb591a41a`, the bounded-import-parsers job and importer regression, technical foundation, backend and guest integration checks passed. The sealed Personal browser qualification was still running; subsequent docs reconciliation is commit `8ba5504fe531b5972105ac7c6dfeeab2f180bbc8`. Fetch the current PR head and exact-head workflows before relying on run status.
- PR #225 remains draft, unmerged and undeployed. The full Chromium/WebKit/offline browser journey, complete mixed strength/sprint lifecycle, resume behavior, final responsive/accessibility audit and physical-device acceptance remain release gates. This entry does not authorize merge/deployment.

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

## Unreleased Personal Free candidate (#264)

Workout overview, separate skip counts, upcoming targets and contextual exercise guides. Recovery qualification now checks download readiness before requesting a compatible update.
