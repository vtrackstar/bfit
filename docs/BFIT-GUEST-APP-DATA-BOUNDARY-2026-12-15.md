# BFit unified guest app data boundaries and production-authority handoff

**Status:** historical pre-deployment analysis, superseded by the operational addendum below. The connected-service release remains gated.

## Operational addendum — December 15, 2026

The unified guest app is now deployed to the production Worker at [https://bfit-app.trainwithbfit.workers.dev/bfit/app/](https://bfit-app.trainwithbfit.workers.dev/bfit/app/), version `e332d613-0f39-4277-9417-c56dd062e40a`, 100% traffic. The exact deployed candidate seal is `ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42`; readback matched all 176 assets. The offline cohort is `ac4daf2fc2ff70ed8d0462bd5b4e6ff026167cd1aea3a97bb4bd8b2a6bba5614` (121 assets). Account/API routes remain closed (503) and unknown routes return 404.

The package inventory explicitly distinguishes `localBetaAdmission:true` from `releaseAdmission:false`. Local training and Nutrition writes are enabled on this device after explicit guest setup. Cloud sync, accounts, restore, Coach/Team and paid entitlements remain disabled. The historical module name `common-transaction.fixture.mjs` and some diagnostic wording are cleanup debt; they do not mean the deployed local guest beta is a read-only mock. Do not describe it as a cloud-backed service.

Previous GitHub Pages-origin records were QA/test data and were intentionally not migrated. No legacy import is required for this initial beta. The canonical app origin remains the Worker origin; the GitHub Pages site remains a separate source/guide origin.

Nutrition is a working local diary/habit tracker, but its 125 USDA-ID reference candidates remain marked diagnostic and are not a complete, independently qualified nutrient database. Keep claims modest.

The immediate next steps are the Personal first-use/navigation audit and owner physical-iPhone acceptance, followed by source-pin reconciliation, authority naming cleanup, Nutrition reference qualification and then the spreadsheet-first Coach/Team foundation in the same app. See [PR #168](https://github.com/vtrackstar/bfit/pull/168) for the active Phase 2 entry/usability work. The earlier sections below describe the pre-deployment assessment and should be read as historical where they conflict with this addendum.


## Product direction

Keep the unified athlete-first app architecture: Today, Train, Progress and More, Personal entry, Learn, offline utilities, nine training families and Nutrition. The candidate's typed progress read model is a good design: it shows per-family measures and deliberately does not sum unlike metrics. Coach/Team can become role-gated workspaces in this same app later.

The current private package is not deployable, however. Its shared IndexedDB writer and native adapters are diagnostic fixtures. The correct next step is to complete and qualify the production authority and safe legacy handoff, not to make the fixture look production-ready. A route-only shell over disconnected guides is a possible temporary fallback only if it is clearly identified as a reduced first stage; it is not the intended integrated product.

## What the exact candidate contains

Private candidate artifact: `16865269893`, candidate seal `17c2f00ee50fa0b8c692de0e6485f92e33d71df8769b2e2f8a7f7ae9bdc2f908`, parent seal `dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054`.

- Four primary tabs: Today, Train, Progress and More.
- Personal entry and a Learn destination.
- Nine-family training registry: Push-Up, Pull-Up, Pistol Squat, 5K, Glutes, Mobility, Conditioning, Keep Moving 50+ and Weekend Warrior.
- Native exercise pages wrapped by `runtime/routine-transaction-runtime.mjs` and the shared IndexedDB transaction candidate.
- Read-only `app/training-read-model.mjs` with typed per-family progress. It distinguishes completed routine visits, shortened visits, saved check-ins, movement feedback, scheduled session entries, prior-reported entries and outside-activity entries. It intentionally returns `aggregate:null`; unlike measures are not added together.
- Safety, recovery, record review and local export screens.
- A Nutrition preview with local diary/habit interactions and a diagnostic reference-food catalog.

This is an integrated functional candidate, not merely a screenshot or static shell. Its user-facing browser interactions are real, but the record authority and admission are diagnostic.

## Why the candidate is not production-ready

The candidate's `runtime/common-transaction.fixture.mjs` identifies itself as a diagnostic transaction boundary and sets `REHEARSAL=true`, `PUBLIC_WRITE_ADMITTED=false`; it returns `trainingAuthorized:false`. The source manifest says `fictional local-first candidate only` and `releaseAdmission:false`. The app shell, training dashboard, routine wrappers, milestone controllers and Nutrition preview still call fixture APIs.

The app's fresh-start path requires an explicit declaration that the user has no earlier records before creating an empty authority. The More page states that restoring workouts from a file is not available in this beta. The package can review/export some evidence but does not establish complete migration of every prior guide store. Do not enable production writes or initialize an empty authority for someone whose earlier records still need preserving.

The candidate source manifest is pinned to older main/paid/5K source commits (`d0f04ab0...`, `d7a55643...`, `04660120...`). A direct GitHub compare shows the main-source pin is an ancestor 321 commits behind current main, with 92 changed files overall; 23 are program/guide/milestone files:
`guides/50-plus/activities/index.html`, `guides/50-plus/example-week.html`, `guides/50-plus/index.html`, `guides/50-plus/keep-moving.js`, `guides/50-plus/plan/index.html`, `guides/50-plus/progress/index.html`, `guides/athleticism/index.html`, `guides/build-your-conditioning/index.html`, `guides/build-your-glutes/index.html`, `guides/build-your-mobility/index.html`, `guides/conditioning/preview.mjs`, `guides/foundation/example-week.html`, `guides/foundation/index.html`, `guides/mobility/example-week.html`, `guides/weekend-warrior/index.html`, `milestones/first-5k/index.html`, `milestones/first-5k/test-interface-flow.cjs`, `milestones/first-5k/workout.js`, `milestones/first-pistol-squat/guide-preview.js`, `milestones/first-pistol-squat/index.html`, `milestones/first-pistol-squat/test-preview-dom.cjs`, `milestones/first-pull-up/index.html`, and `milestones/first-push-up/index.html`.

The paid-source and 5K-source pins are divergent from current main, not simple ancestors: GitHub compares report paid at 394 ahead / 175 behind and 5K at 348 ahead / 63 behind. Their 159/154 file lists are comparisons from each merge base, not direct per-file diffs from the pinned commit to main. The exact sealed package/source-parity checks qualify that artifact, not freshness against current main. Reconcile each source family deliberately; do not blindly overwrite the package from current main or assume the old pinned program bytes are current.

## Original guide stores and semantics

These are the original source-site stores, not interchangeable progress records:

| Guide | Browser key | Saved data | Correct progress meaning |
|---|---|---|---|
| Build Your Glutes | `bfit-glutes-v1` | Eight-week A/B visits, exercise sets/reps, notes, done/skipped/interrupted state and reviews | Completed visits, shortened visits and saved check-ins kept distinct |
| Build Your Mobility | `bfit-mobility-draft-v1` | Routine plan/archive, movement levels/history, setup settings and safety state | Movement-feedback entries, not completed workouts |
| Weekend Warrior | `bfit-weekend-warrior-v1` | Four-week session logs, notes, mode, done/interrupted state | Completed routine visits only |
| Keep Moving 50+ | `bfit-50plus-v1` | Preferences, activities/goals and weekly review/check-in selections | Weekly reviews, not independently confirmed workout logs |
| Build Your Conditioning | `bfit.conditioning.v1` | Versioned profile, schedule, active timer and validated history logs | Scheduled session entries, prior-reported entries and outside-activity entries |

The candidate's read model correctly preserves these distinct units. Keep that typed per-family model and do not add an overall workout total unless a comparable measure is defined and validated.

## Origin and existing-record boundary

The public guide host `https://vtrackstar.github.io` and app Worker host `https://bfit-app.trainwithbfit.workers.dev` are different browser origins. LocalStorage and IndexedDB are origin-scoped. The Worker app cannot read GitHub Pages-origin records by querying its own storage. Copying a guide under the Worker origin creates a separate record space; it does not migrate the original record.

**Recommendation: keep `https://bfit-app.trainwithbfit.workers.dev/bfit/app/` as the canonical public app origin.** It is the current public app URL, the candidate is already built for that origin/path, and keeping it preserves the existing Worker-origin IndexedDB namespace. Do not move the production writer to GitHub Pages merely because an older isolation helper points there.

Treat `https://vtrackstar.github.io/bfit/` as a legacy source origin for the older guide stores. Preserve those records on GitHub Pages and implement a user-authorized, source-specific export/import handoff into the Worker app: validate schema and provenance, include raw source hashes, retain partial/interrupted work and safety events, do not delete source records, and provide a review/rollback path. Do not silently claim those records migrated.

There is a production-boundary mismatch in the source tree:
- The diagnostic candidate and current Worker app use the Worker origin above.
- `technical/app-integration/production-authority-intake.mjs` also proposes the Worker origin and identifies GitHub Pages as the source origin.
- But `technical/app-integration/local-production-isolation.mjs`, imported by the existing `build-production-writer.mjs`, still sets the production boundary to `https://vtrackstar.github.io` at `/bfit/app/`.

The writer builder therefore targets the wrong browser origin for the current app. Update the source-of-truth boundary, every builder/route guard/offline/service-worker/rollback path together, and add explicit source-origin transfer. Do not just flip one origin string or enable the writer before the cross-origin handoff is tested.

The production writer handoff checklist says old cached pages and already-open tabs are not controlled by replacing HTML; an unchanged scan or service-worker update does not prove legacy writer exclusion. If old GitHub Pages pages remain writable, treat them explicitly as a separate legacy origin; do not let them masquerade as the Worker app's canonical record source. A navigation-only fallback would be a scope change and is not the intended integrated product.

## Live Worker and Nutrition boundary

Read-only Cloudflare version inspection confirms the current 100%-traffic Worker deployment is version 13 (`8bb46069-22ff-412f-8078-14a4a5180dec`) under deployment `7a065c01-8fe9-4797-974e-2b1dbc1e323c`. Static assets are served directly, while `/bfit/api/*` and `/bfit/app/nutrition/*` are Worker-first routes. This metadata does not expose the Nutrition handler or prove its rendered data behavior.

The current deployed Worker source was retrieved read-only through Cloudflare's script-content endpoint. It does not implement Nutrition storage or API logic: it denies `/bfit/api/*`, forwards requests to the static `ASSETS` binding, and only adjusts Content-Security-Policy for successful HTML documents under `/bfit/app/nutrition/` so same-origin frames can load.

The current candidate package's Nutrition HTML/modules are unchanged from the sealed parent package; that route uses `common-transaction.fixture.mjs`, a local IndexedDB diagnostic authority, and a food-reference catalog explicitly marked `diagnostic-reference-candidates` / `releaseAdmission:false`. It is a functional local diary prototype with user-entered entries and local export/delete controls, but not a production-approved nutrition authority. The app-guide manifest's "local food diary available" claim is not proof of production qualification. Keep Nutrition with accurate beta/diagnostic framing until its authority, food-reference provenance, backup, deletion and offline behavior are qualified.

## Implementation sequence

1. Reconcile the exact candidate against current main, paid and 5K sources; refresh pins and protected-source hashes deliberately.
2. Make the Worker origin the single canonical app boundary in production-authority intake, local-production-isolation, every writer builder, route guard, offline/service-worker path and rollback.
3. Implement the GitHub Pages-to-Worker user-authorized export/import handoff for each source store, preserving provenance, partial/interrupted work and safety events. Never initialize an empty common authority when prior records need migration.
4. Complete and review the production authority derived from the guarded writer candidate. Keep admission hard-disabled until transaction, legacy-event, quota, crash/restart, recovery and safety invariants pass.
5. Keep the candidate's read-only nine-family progress model and typed metrics; test each family's semantics and malformed/conflicting records. Never sum unlike metrics or award completion from a draft, interrupted session or check-in.
6. Reconcile Nutrition's actual production Worker route with the candidate preview; qualify reference-food provenance, local persistence, deletion, export, privacy and offline behavior.
7. Preserve the selected app origin and 121-file offline cohort; verify local records before/after update, disconnected workout completion, interrupted saves, reconnect, rollback and existing-profile behavior.
8. Keep accounts/cloud sync, Coach/Team, paid entitlements, video review and coaching-service previews disabled for this guest release.
9. Rebuild the exact candidate from current source, rerun native/safety/offline/browser/source-parity/local-Worker checks, inspect rendered screens, then complete owner physical-device acceptance and release admission.

## Qualification evidence and release boundary

Fresh package qualification: [49515507939](https://github.com/vtrackstar/bfit/actions/runs/49515507939), private artifact `16865269893`. Host staging and local Worker runtime: [49515814204](https://github.com/vtrackstar/bfit/actions/runs/49515814204), private artifact `16865932402`. All 10 checks on final PR #157 head `248547fa16d9c1b33ee2fa3b2d5217cb03a583d6` passed, including full site smoke and purpose journeys [49516014411](https://github.com/vtrackstar/bfit/actions/runs/49516014411).

Those results establish package, responsive UI, offline-cohort, source-parity and local Worker asset integrity. They do not authorize the production writer or prove legacy migration. Production Worker remains on the existing guest-only deployment. No new deployment, customer write, account sync, cloud restore, Coach/Team activation or paid entitlement occurred. PR #157 is qualification tooling only; merging it does not publish the app.
