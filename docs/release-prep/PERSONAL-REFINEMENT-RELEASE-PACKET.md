# BFIT Personal refinement release packet — prepared December 23, 2026

**DRAFT — not a production announcement.** Primary candidate [PR #264](https://github.com/vtrackstar/bfit/pull/264), tested head `6cff52f518b7f03ee0eada1149d350fbd594be7f`. No new features added. Live v22 remains unchanged.

## Release scope

- Free guest Personal app: adaptive manual creation, exercise suggestions, mixed tracking, supersets/circuits, individual sets; existing supported file import and review.
- Recovery timer and standalone Quick Timer: countdown, circuit, easy run, fixed running intervals, run/walk, randomized fartlek. Sound preview, volume, halfway beep and final countdown; vibration and wake lock on supported devices only.
- Live workout overview, upcoming work and Quick Prep, quick references from shared library where available. Reset filters adjacent to filters.
- Related exercise discovery with equipment exclusion. Related movements are not guaranteed equivalents; review readiness and equipment. Eligible fresh straight-set manual loaded/unloaded workouts can opt into today-only mode; existing unfinished sessions stay on their original path. Standard substitutions may change the saved program. Read the scope before saving.
- Actual replacement reps and weight can differ from original targets; use existing unit and load basis. Original prescriptions are reference only. No automatic load conversion.
- Nutrition, Progress, local records, offline download and reviewed encrypted restore preserved. No accounts, cloud sync, Coach/Team or paid entitlements.

Excluded: persistent replacement target editing (#274 review-only), defer/reorder during active sessions, automatic draft saving, duplication and favorite/timer-template features not qualified for this release.

## Landing page / What's new

Use the staged [copy manifest](personal-refinement-app-guide-copy.json), not a second public page. Suggested title: **More ways to train**. The manifest includes exact What's New paragraph, revised Train and Learn help, optional new feature cards and Hub teaser. Maintain the existing first-visit, install, records, help and older-updates sections. Keep release notes newest first. No fake release date, screenshot or device proof.

### User quick-start (for publication after actual verification)

1. Open the app from the existing Hub landing page. No account required. If adding a home-screen icon, follow the existing device instructions before recording workouts; use the same browser or installed web app every time.
2. In Train, continue a workout, create one, or import a supported file. Review imported mappings and custom exercises before confirming; don't assume all spreadsheet layouts are executable.
3. In the creator, choose how you want to track each movement; enter appropriate targets, then organize eligible consecutive exercises into supersets/circuits and customize sets before saving. Review the final prescription.
4. Open Quick Timer for circuits or running intervals. Review durations and alert preferences; choose a randomized fartlek if desired. Preview sound. The visual timer remains available; vibration, wake lock, volume and lock-screen behavior vary by browser/device. Keep the app visible; native background alerts are not guaranteed.
5. During a session, use Workout overview for completed and upcoming work. Use exercise guide buttons where available to review instructions. In Change exercise, explore Similar exercises and exclude listed unavailable equipment. Select a name, review targets and save explicitly.
6. For eligible fresh workouts, Start with today-only exercise changes preserves the saved workout; other substitution paths may update it. Read the displayed scope. Log actual reps and weight; combined weight means the total tracked weight, not a per-dumbbell value. If the existing tracking basis or unit is unsuitable, cancel and choose another movement. No editable per-attempt planned target or set-count changes.
7. Use Progress to see saved training and Nutrition. Log meals and mark a day complete only after saving. Marking a day done confirms logging, not nutritional adequacy.
8. In More, use Back up BFit data for an encrypted copy before updating or switching devices. Keep the passphrase and original records. Review a backup for restoration and approve only supported additions; the combined unencrypted archive is not a restore file.
9. While connected, check/manage training downloads. Wait for verification. If an update is downloaded, finish and save workouts, close all open BFIT windows and reopen normally. Don't clear browser storage to troubleshoot. If the download fails, reconnect and check again; saved records are separate.

### FAQ / support answers

- Machine occupied? Open Change exercise, check Similar exercises and equipment, review the alternative. Today-only availability depends on the workout. Do not copy weights across different exercises.
- Timer silent? Check Sound alerts, preview audio with the app visible, adjust device volume. Vibration and background notifications are not guaranteed; use the visual timer or a separate device timer as needed.
- Can't see old workouts? Return to the same browser/home-screen context and review backup options. Do not delete storage or reinstall as a first step.
- Offline? Download and verify while connected. Not every external guide or video is available offline. Update/installation and external links need a connection.
- Does BFIT cost anything? This Personal release remains free and guest-only. No account required; no cloud sync.

## Qualification evidence at preparation

Exact review [51270559745](https://github.com/vtrackstar/bfit/actions/runs/51270559745) passed both browser jobs (WebKit 158374070724, Chromium 158374071192). Candidate inventory seal 059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782; cohort cb78c99c4bdd98458596b6f6db85c9c2463a0561e772f0ed1614f1bfe9a78467; 241 assets, 186 offline, 4,597,649 bytes. Both 61 UX checks, no findings/errors, loaded substitution 100→40 lb and 8→6 actual reps, original plan unchanged, real record and interrupted-cache recovery, zero offline requests/errors. Chromium eight extended offline checks passed including Nutrition. At preparation 19 of 22 workflows successful, three in progress, one unrelated skipped. Recheck current head; no carryover of qualification to changed app bytes.

Retained artifacts (GitHub metadata, not independent archive readback):
- personal-exact-review-chromium — 17636281818, sha256:46b44dac431e2d1d2533bd2dcfd480987aa0a5e4b54187fc0504fc5280b64f62, expires 2026-12-30T06:57:39Z
- personal-exact-review-webkit — 17636127456, sha256:9957535684430fe64ccc0913a04efacac7356670251c198c452941312fdd4978, expires 2026-12-30T06:57:15Z
- personal-exact-private-normal-and-reference — 17636037339, sha256:5f4b03e493b890c9ed972e1c167b8abf02eeec01cd6422c5f98f771bee646c9b, expires 2027-01-06T06:57:38Z
Private normal/reference archive is available; verify its digest and every entry before using it in admission review.
Reference v22 is a tested record/cache reference, not an approved production rollback. Never use a historical package without exact recovery compatibility and owner-approved release procedure.

## Publication checklist (owner/maintainer)

- [ ] Confirm every required workflow passes at the current exact head, compare main for concurrent changes, document intentionally skipped education boundary.
- [ ] Authenticate retained package and recovery reference hashes, inventory, cohort and provenance; record actual retention dates. Verify provider boundary, assets, headers, exact origin and denied account routes; preserve routing/monitoring and existing secrets without retrieving values.
- [ ] Complete physical-device acceptance checklist or record separately authorized closed-beta limitation under applicable protected release policy. No claims of install verification without evidence.
- [ ] Obtain protected owner approval for the exact release; no production deployment from this draft. Follow existing protected production workflow and admission controls; do not create an alternative deployment route.
- [ ] After actual HTTPS verification of the approved release, apply the staged copy into config/bfit-app-guide.json. Replace placeholder date with actual publication date; attach exact approval/host/browser/feature evidence, approvedRevision and reviewedCandidate, accurate privacy/support statements and reviewed sourceFingerprint. Preserve existing historical notes. Set proposed feature statuses available only after actual verification; otherwise omit them. Keep browser-offline-beta if physical installation still pending.
- [ ] Run existing generator `node scripts/sync-bfit-app-guide.mjs` and `node scripts/sync-bfit-app-guide.mjs --check`; review generated app-guide/index.html, index.html and start/index.html. Hub teaser wording is optional and requires generator source review and matching tests, not a hand edit of generated HTML. Maintain existing app URL and sitemap/SEO.
- [ ] Add dated verified entry to CHANGELOG.md and update docs/BFIT-CURRENT-STATE.md, release handoff and installation/support documentation. Record actual version, release run, seal, cohort, feature scope, physical acceptance and limitations. Avoid contradictory roadmap files.
- [ ] Run site smoke, app-guide browser, SEO and link/navigation tests; verify public HTTPS landing, #updates deep link, mobile layout, older notes, actual Open app link and support routes. Check timer FAQ and storage warnings.
- [ ] Verify actual live app after protected deployment, monitor errors/Worker usage, document known issues and feedback; keep existing weekly monitoring. No paid infrastructure expansion.

Prepared only. Do not publish until actual approval and readback.

## Final automated qualification checkpoint

The original tested source 6cff52f5 completed 22/22 executable workflows successfully, one unrelated education workflow skipped. Restoration rerun 51270559486 passed both browsers; independent archive review 51276098905 passed, including exact 241/186 candidate inventory and full browser evidence. Receipt artifact 17638476920, digest sha256:593acf6b4c7ab16ea802c7ea6b7cd9fe08d8a41289c932a1676b072455b926bf, expires January 6, 2027. Earliest source evidence expiry December 30, 2026. These are private review results, not production admission. New docs/evidence-only merge requires source parity and regression checks; actual physical-device and protected release approval still outstanding.

## Standard owner handoff

Use the [standard release authorization process](RELEASE-AUTHORIZATION-PROCESS.md) and [current exact release request](PERSONAL-RELEASE-REQUEST-2026-12-23.md). These consolidate approvals without modifying any protected workflow or replacing authenticated owner review.
