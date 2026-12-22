# Exercise Library release qualification · 2026-12-21

## Candidate and completed evidence

Reviewed library source candidate: `a0ada32b0cda00fb641b8962c0fa2c0607d3492d`, PR #243, base `947f10a9dd113a70e9cbb338e12ce066a929f0df`.

- 264 stable catalog records, 263 normal browse results and one withheld direct-link reference (BFIT-00265).
- All 264 records have expanded metadata fields; intentionally empty muscle lists are retained for activity/region-dependent entries and the withheld reference.
- The 131 original generic safety paragraphs were replaced. This is editorial work, not physical or clinical certification.
- Catalog JSON and embedded fallback match. The feed guards reject incomplete metadata, missing existing IDs, removal of a withheld status, and conflicting same-version snapshots.
- Mobility development run [50935741734](https://github.com/vtrackstar/bfit/actions/runs/50935741734): engine, library browser and integrated browser jobs succeeded.
- Site smoke run [50935741944](https://github.com/vtrackstar/bfit/actions/runs/50935741944): purpose journeys and first-5K browser succeeded. Audit stopped at the expected source-fingerprint guard.
- Eight workflows succeeded; education release boundary skipped; site smoke failed at the observed fingerprint guard (later audit steps were not run).

## Source fingerprint reconciliation

The CI audit on the pinned PR candidate computed `736ec0e917a73282e55a99a7b4505433d6d873eb5cc285eb075b3d231e85af9c`. The previous recorded value is `a41834e95180ad5a3591aba6a6efa06d6ae513be12ecce5cf6a25155091ebf89`.

Compared the complete PR file list and existing app-guide configuration with the base. The only changed files included in the fingerprint's guarded source paths are:

- `exercise-library/README.md`
- `exercise-library/app.js`
- `exercise-library/catalog-feed.js`
- `exercise-library/catalog.json`
- `exercise-library/index.html`

The app-guide configuration differs from base only in its source fingerprint. The library continues to support exercise lookup; this change does not alter the hosted app entry, approved app revision, account mode, saving, restoration, privacy, installation or download claims. Update only the expected fingerprint using the exact CI result. Retain the guard algorithm and all previous hosted release evidence unchanged. Re-run the site audit on the new head.

## Remaining release conditions

- Qualify the exact final candidate's full site audit; check the final branch against current main before release.
- Reconcile the Living Master and approved companion spreadsheet by stable ID, preserving provenance, reviewed dates and withholding. No spreadsheet writes have been made in this qualification.
- Confirm the app's actual packaging/source branch and library entry route, including the offline catalog where bundled. Passing the Hub browser suite does not prove a new Worker app artifact contains this candidate.
- Preserve machine-specific in-person prerequisites, withheld swimming, guest-only access and local record safeguards. No new demo or physical-device claims.
- Keep production unchanged until the appropriate app and Hub release qualification and owner deployment authorization are in place. Do not use this document as a new owner approval or hosted deployment record.

Human handoff: use this PR and the exact commits and workflow links above; do not rebuild the library or renumber IDs. Continue with the specific remaining conditions.

## Follow-up: full site regression and master reconciliation

Candidate `dd0251e955cd9cfee5c8e212b6574042809ad009` passed all nine applicable workflows (education boundary skipped); [site smoke 50936379861](https://github.com/vtrackstar/bfit/actions/runs/50936379861) and [mobility/library 50936380232](https://github.com/vtrackstar/bfit/actions/runs/50936380232) passed every job.

The existing Living Master, Canonical Catalog tab, was synchronized in place by stable ID. Verified readback: 264 candidate records, all 14 expanded metadata fields and updated core instructional/safety fields matched the candidate. The original 266 master IDs remain (BFIT-00194 and BFIT-00202 retained as historical, not in candidate). Source provenance, review dates, existing demo fields, and original aliases remain intact. Added candidate release status and commit fields in Y:AN. BFIT-00265 publication status changed from Approved to Draft to prevent approved-only export, with prior status retained in an editor note. Other existing approval labels unchanged; the candidate column explicitly marks these edits as not deployed. Native visual inspection unavailable; wrapping and header formatting verified by metadata. The private approved-only companion remains unchanged pending release approval.

A separate read-only app-package preflight uses the existing pinned guest baseline and verified transport, compares exact library asset hashes, reports presence in the sealed package and offline cohort, and inspects existing navigation context. It makes no provider writes and does not modify the shared app packaging or other workstreams. A successful preflight does not imply app parity, offline journey success, or deployment. Use its evidence to make the next scoped integration changes.

## Updated live package: strict diagnostic review

Preflight run [50938164073](https://github.com/vtrackstar/bfit/actions/runs/50938164073) stopped because the deployed inventory changed from the existing 218-asset reviewed pin to 228 entries, SHA-256 `5ad8223014d82b2edd14245066154d1c8e808b4c8ed9cf727ccf7d0dba16c2e1`. The existing shared pin is retained. The library-only diagnostic now verifies all listed asset hashes against that exact observed inventory, verifies offline cohort integrity, confirms the inventory does not change during capture, and records navigation and library parity without approving or deploying anything. Unexpected further inventory changes still fail closed.

Beginner app acceptance: the existing learning route must expose an understandable exercise lookup action; the user must be able to find a familiar movement using plain language, see equipment/readiness and safe instructions before optional advanced details, recover from an unavailable exercise without substitution, and return to training without record changes. Verify at phone widths, online and downloaded/offline, with withheld entries excluded from normal browsing. Keep account, importer, nutrition and shared workout flows unchanged. Test the actual packaged app, not a simulated shell, before claiming qualification.

## Beginner-first exercise reading

Shared reference cards now display starting level, required and optional equipment, prerequisites and safety before the movement instructions. Anatomy, technical details and progression options stay collapsed by default. Each card offers a direct return to exercise search, and advanced experience is available as a filter rather than forcing mixed-level browsing. The new browser journey exercises a beginner wall push-up lookup, visible safety/readiness ordering, optional detail disclosure, return to search, and advanced filtering at all three widths. Catalog records and master synchronization remain unchanged. This is shared-library UX work; actual packaged-app navigation and offline journey qualification still require separate evidence.

## Private app integration candidate

The read-only preflight [50939342875](https://github.com/vtrackstar/bfit/actions/runs/50939342875) verified all 228 current assets, the 173-asset offline cohort (3,250,298 bytes), and the exact observed seal. The standalone catalog is absent from the app and the bundled HTML, app.js and parser differ from the reviewed Hub source. The existing shared guide-navigation asset differs and is preserved. Projected offline size before navigation changes is 4,281,058 bytes against a 5,000,000-byte budget.

The new ephemeral CI builder uses the verified parent only for private review. It replaces the six library assets from the current branch, adds a direct Find an exercise link in the existing More and Learn cards, and adds an app-local return link in the packaged HTML without changing its embedded catalog. It keeps all prior package paths, checks an allowlist of changed bytes and regenerates the existing offline cohort with the existing builder. The original live inventory guard remains untouched. No private package source is published or uploaded; only evidence is retained. Browser qualification exercises the actual loopback package at 320 and 390px, then offline at 390px, with a fictional saved workout and exact record readback. No release admission, production deployment, physical-device approval, or changes to importer/nutrition behavior are implied. Review exact workflow results before qualifying.

## Experience filter correction

The first new beginner browser journey exposed that Wall Push-Up and 44 other entries still used the generic readiness label. All 45 now have explicit, prerequisite-based editorial experience guidance; five model-dependent machine entries remain conditional rather than being presented as beginner choices. Flying Sprint now explicitly requires intermediate preparation and progressive high-speed exposure, rather than the ambiguous 'advanced beginner' label. The filter handles mixed experience levels and exposes a separate Check readiness notes option for condition-dependent exercises and running sessions. No safety text or stable IDs changed. Reverify the master readiness fields against this candidate before release.

## Beginner correction and private app assembly evidence

The first assembled private candidate on `65c50ecd659dc5ca9ba42ffc839538aac87cb850` built successfully: 230 package assets including inventory, 174 offline assets, 4,281,384 offline bytes. [Run 50940190512](https://github.com/vtrackstar/bfit/actions/runs/50940190512) verified a nonempty fictional workout record, direct library lookup from More at 320px, and all 263 available records. It then failed the wall push-up beginner search because its prior readiness text was generic. Offline and return-to-training checks did not run to completion. This is not a qualified app package.

Candidate `f45dab010c427c5122f5279adb4d1db88ae5a51a` corrects 45 generic readiness labels and the ambiguous Flying Sprint label. The Living Master readiness column G and candidate source commit column AN were updated; readback verified all 264 candidate IDs, readiness fields and source references with zero discrepancies. Historical rows and withheld status remain unchanged. The candidate source fingerprint computed by site smoke run [50940569656](https://github.com/vtrackstar/bfit/actions/runs/50940569656) is `910914b8b7c3c8986f7d9f99e07e56c2b350929885961f9e5461c71afed8792d`. Reconciliation changes only that expected value; the original app guide capabilities, destination, guest-local saving and installation claims remain unchanged. All latest browser, app package and site audit results still require exact-head verification. No physical-device review or new deployment is claimed.

## Private app test fixture correction

The private build completed, but the browser stopped at an outdated guide save-confirmation selector before entering the library. Use the current production guest authority (not its legacy compatibility fixture) and the validated synthetic Personal program shape from the existing authority validation test. Seed it through the actual authority transaction, then retain all navigation, readiness, offline and exact record preservation assertions. This fixture does not establish that a user saved a workout through the UI, and no production authority, guide or importer code is changed. Added failure diagnostics for the next run. The preceding fingerprint reconciliation is retained unchanged.

## Passed Chromium app journey and complete master verification

Exact source candidate `f7e7c286647ec64bd424caf4a6749ad495ca6b3a`, [app run 50941187315](https://github.com/vtrackstar/bfit/actions/runs/50941187315), job 157257427697: all 41 checks passed using the assembled private guest package. Candidate seal `6b8501c3380188ccd982c3ccc505df468fb2e84dfc3dd0e501e0e5df1d796a17`; 230 assets including inventory, 174 offline files, 4,283,445 bytes under 5 MB. More and Learn lookup, 320/390px layouts, beginner search, visible readiness and safety, optional details, withheld and missing ID handling, return to training, offline same-origin catalog and exact fictional Personal record preservation all passed. Zero disconnected server requests and no browser script errors. This is loopback Chromium evidence, not a hosted or physical device release. No release admission.

Full Living Master readback matched all 264 candidate records across all 14 expanded fields, eight core instruction/readiness fields, safety and candidate catalog source commit `f45dab010c427c5122f5279adb4d1db88ae5a51a`; zero mismatches. Both historical rows and swimming Draft/withheld status remain intact. The earlier readiness delta was already committed in the master; no duplicate write needed. Formatting metadata confirms wrapped expanded fields; native visual review remains unavailable.

The same private package journey now runs separately in Chromium and WebKit, with additional keyboard focus/activation/closure checks for optional exercise details. Separate evidence files prevent one engine overwriting the other. This adds no production source changes. WebKit qualification is pending; simulated engines are not physical iPhone/Android installed testing. Preserve the existing release gate and do not publish the approved-only feed or deploy without the appropriate approval and exact artifact review.

## Cross-browser qualification and Worker layout rehearsal

Source `d48810cd1e863944a62c7cbefc836541ff612191`: [50942011255](https://github.com/vtrackstar/bfit/actions/runs/50942011255), job 157260191292, passed 47 Chromium and 47 WebKit assertions. Candidate seal `6b8501c3380188ccd982c3ccc505df468fb2e84dfc3dd0e501e0e5df1d796a17`, 230 assets including inventory, 174 offline assets, 4,283,445 offline bytes. The keyboard disclosure tests pass in both engines. Neither engine proves installed physical device behavior.

Read-only provider deployment verification: bfit-app serves 100% version `df3320fd-0607-4939-add2-b6ba125b378b` (deployment `2a514ec0-67f5-462b-9c06-b2a53a04d886`, Dec 20 at 16:00 UTC). The older importer production workflow pins `52d1651e-7763-4bc8-94bd-70ac0fd1b786` and requires the exact merged-main importer qualification artifact. Do not use that stale baseline or repurpose its production approval for this library. No provider mutation performed.

The existing shared host-layout builder and verifier now accept the exact independently tested library candidate **only** for local rehearsal, preserving the original importer candidate and production branches. The candidate review explicitly records disabled account sync and paid entitlements. The library workflow validates the existing Wrangler host layout in dry-run and runs the exact byte/readback and guest API denial checks through local Wrangler, with no deployment credentials or provider writes. No new deployment pipeline or production admission is introduced. Library branch merge, joint final app package (with any separately accepted importer/nutrition work), exact host review, owner release authorization, live readback and approved feed update remain separate. Physical device CBT follows the existing guest beta policy; actual installed behavior must not be claimed before observed device testing. Retain the existing safety/owner content disposition gate; technical browser evidence does not replace professional approval.

## Worker rehearsal passed; existing-download upgrade qualification

Source `5cd0f9a0eb02318b61ffb88434384793b83e9e66`, [50942982988](https://github.com/vtrackstar/bfit/actions/runs/50942982988): same candidate seal `6b8501c3380188ccd982c3ccc505df468fb2e84dfc3dd0e501e0e5df1d796a17`; both browser engines passed 47 checks each. Existing Worker layout/dry-run and local Worker runtime verified 229 listed assets, 174 offline assets, guest authority and API denial, encoded API denial and unknown-path 404. No release admission or provider write. The broader importer foundation [50942983259](https://github.com/vtrackstar/bfit/actions/runs/50942983259) and unified guest rebuild [50942983016](https://github.com/vtrackstar/bfit/actions/runs/50942983016) stopped at the unchanged old live package pin; they were triggered by the shared host validator changes. They are unresolved shared release dependencies, not proof of an exercise library regression. Do not hide or bypass either guard. Coordinate with the importer and shared package release workstream using the already verified 228-asset parent and current Worker version. Site audit [50942982961](https://github.com/vtrackstar/bfit/actions/runs/50942982961) computed fingerprint `14613823fa93cb2ccc536c6e0eb94d983c35920ba12446a6499b3d59bcad9452`; the only changed guarded source since the previous successful audit is the exercise-library README documenting actual synchronization. No feature/installation/saving claim changed. Update only that value and re-run the audit.

The existing fresh-download journeys do not establish a safe upgrade from the earlier downloaded app. The new CI mode uses the verified live parent and current candidate on one isolated origin, admits a fictional Personal record, downloads the parent, opens training, then swaps server assets and invokes the existing update manager. It asserts the new worker waits while the old training window is open, the old and new caches and records remain intact, normal browser activation after closing all windows, verified 174-file new download, offline beginner library lookup and exact records after reconnection. Both engines run separately, with distinct evidence. No force activation, cache deletion, production source or shared baseline pin changes. This is pending automated evidence, not physical device acceptance. Temporary two-version storage is expected; the 5 MB per-cohort budget is not a total device storage estimate.
