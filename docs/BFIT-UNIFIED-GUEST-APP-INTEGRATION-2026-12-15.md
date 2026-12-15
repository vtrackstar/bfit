# Unified BFit guest app integration

## Target
Ship the athlete-first interface as one guest app at the existing public Worker origin and path. The first release keeps guest/local records and the existing offline cohort. Connected Coach and Team workspaces follow as modes inside this same application, not as separate apps.

## Guest navigation
- Today: daily overview and return to the current training task.
- Train: nine existing program families and native workout execution.
- Nutrition: the existing local food and habit workspace, linked as a prominent utility above the primary tabs.
- Progress: saved training history.
- More: learning resources, offline downloads, settings and secondary routes.

The original four primary tabs remain Today, Train, Progress and More. The existing Nutrition workspace and offline downloads remain prominent utility links above the tab bar, within the same Worker app and local-first release boundary. The original workout controllers, record writer, safety/admission flow, local storage and download worker remain authoritative. No second nutrition store or cloud transport is introduced.

## Later Coach and Team modes
Coach and Team are intentionally not activated in the guest release. They are planned as role-gated workspaces within the same app shell, backed by the existing connected-service design only after its release gates are met. The eventual mode switch must preserve the guest/local experience and must not introduce a second identity/session path. Coach mode will own athlete assignment, programming and review; Team mode will own group rosters, attendance and shared practice operations. Neither is represented as live or enabled by this branch.

## Reconciliation and release constraints
- This branch starts from current main, not the divergent December 14 integration branch.
- The visual transform was rebuilt from a fresh capture of the currently served Worker package. The exact live parent seal and 176-file inventory were verified before transforming the candidate.
- Before public deployment, recapture the currently served Worker package and its exact inventory/cohort, reapply these transforms, run the original browser/native/offline/mobile checks and protected-source parity, then pass the current release-admission and Worker staging checks.
- Keep the existing Worker origin and /bfit/app/ path. Preserve local records and the exact current offline cohort.
- Keep account sync, cloud restore, Coach/Team activation, customer writes, releaseAdmission and deployment disabled until their separate hosted and two-client gates pass.
- No production Worker, public assets, database, account or customer records are changed by this branch.

## Verification status
The final clean-branch sealed rebuild and offline/Chromium qualification passed on 2026-12-15 in workflow run `49513230843`; private candidate artifact `16864059282`. The live parent seal was verified; the candidate was rebuilt from 176 original entries, retained all 121 offline cohort paths, and passed 16 offline checks plus four viewport shell checks (320, 390, 768 and 1280 px). The run reported zero browser script errors, exact predownload record preservation, no automatic download on admission, no duplicate cohort transfer, zero server requests while disconnected, and successful reconnect preservation. This is private candidate qualification only, not physical-device acceptance, release admission or deployment.


## Fresh rebuild findings

Earlier qualification attempts exposed missing diagnostic harness files. Those fixtures were moved into the isolated qualification area so they do not alter the public app-source fingerprint. The final clean-branch run `49513230843` is the qualification result counted for this PR. Its receipt explicitly sets `releaseAdmission:false` and `deploy:false`.


## Host staging result

The exact final clean-branch candidate was staged in a separate non-deploying host layout by workflow run `49515066596`. The pinned Wrangler 4.171.1 dry-run succeeded. The host receipt confirms 176 inventory entries, 121 offline assets, primary tabs Today/Train/Progress/More, Nutrition workspace present, account sync disabled, API denied, and `releaseAdmission:false`, `deploy:false`, `productionChanged:false`. Private-only host artifact: `16866432407`. The final receipt explicitly records `protectedSourceParity:true` after enforcing the exact seven-file allowlist against the 176-entry source inventory. The local Worker runtime test then served all 176 packaged assets with exact byte counts and SHA-256 matches, verified the 121-file offline cohort, confirmed the four tabs and Nutrition/offline utilities, confirmed the service-worker scope, denied API requests with 503 and returned 404 for unknown paths.

The production Worker deployment remains on the previously deployed guest-only version; no new Worker deployment was made by either qualification workflow.


## Current integration pull request

The clean main-based integration is tracked in draft PR [#157](https://github.com/vtrackstar/bfit/pull/157). The previous diverged PR #156 was closed as superseded. The PR includes qualification tooling and documentation; the candidate app bytes remain a private workflow artifact until the separate release-admission decision. No production Worker deployment has been made by these workflows.
