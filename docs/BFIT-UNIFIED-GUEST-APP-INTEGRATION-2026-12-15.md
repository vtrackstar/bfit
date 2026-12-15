# Unified BFit guest app integration

## Target
Ship the athlete-first interface as one guest app at the existing public Worker origin and path. The first release keeps guest/local records and the existing offline cohort. Connected Coach and Team workspaces follow as modes inside this same application, not as separate apps.

## Guest navigation
- Today: daily overview and return to the current training task.
- Train: nine existing program families and native workout execution.
- Nutrition: existing local food and habit workspace.
- Progress: saved training history.
- More: learning resources, offline downloads, settings and secondary routes.

The original workout controllers, record writer, safety/admission flow, local storage and download worker remain authoritative. The Nutrition route is an additive navigation entry to the existing local nutrition page; it does not create a second nutrition store or cloud transport.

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
