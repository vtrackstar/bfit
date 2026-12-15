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
- The visual transform module is ported from the previously qualified private candidate; this is source reconciliation, not a claim that the candidate has been rebuilt against current production bytes.
- Before public deployment, recapture the currently served Worker package and its exact inventory/cohort, reapply these transforms, run the original browser/native/offline/mobile checks and protected-source parity, then pass the current release-admission and Worker staging checks.
- Keep the existing Worker origin and /bfit/app/ path. Preserve local records and the exact current offline cohort.
- Keep account sync, cloud restore, Coach/Team activation, customer writes, releaseAdmission and deployment disabled until their separate hosted and two-client gates pass.
- No production Worker, public assets, database, account or customer records are changed by this branch.

## Verification status
The source checks in this branch establish JavaScript syntax and the presence of the intended transform exports only. They do not establish browser behavior, offline compatibility, physical-device acceptance, release admission or deployment.


## Fresh rebuild findings

The first main-registered fresh capture verified the currently served package against parent seal `dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054` and rebuilt a private candidate from all 176 original entries, preserving the 121-path offline cohort. The candidate builder completed, but the offline qualification then exposed missing harness dependencies in the clean main-based branch. Those exact reviewed dependencies have now been ported and the workflow is being rerun. The first attempt is not considered an offline pass or release admission.
