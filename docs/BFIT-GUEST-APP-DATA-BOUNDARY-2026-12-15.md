# BFit guest app data boundaries and first-release direction

**Status:** source inventory and release-direction checkpoint, December 15, 2026. This is not a production approval or claim that the athlete-first shell is live.

## Decision

Build the first unified guest shell as a **navigation and launch layer over the existing guide engines**. Do not make the shell a second workout writer, timer, progression engine, or cross-program database. Preserve each guide's native workout execution, local record semantics, safety behavior, and export. Progress should initially link to each guide's own history/check-in view rather than aggregate unlike records.

This direction best preserves the existing training value while delivering the intended Today / Train / Progress / More navigation. It avoids requiring a premature migration into one new local authority.

## Evidence inspected

Source baseline: `main` at `1b9413cb47eecbcf9b4856129d1dcc636413d25d`.

| Guide | Browser key | Observed data semantics | What the shell may safely claim |
|---|---|---|---|
| Build Your Glutes | `bfit-glutes-v1` | Eight-week A/B visits; exercise selections, sets/reps, notes, done/skipped/interrupted state, reviews; save detects changed stored bytes and applies its safety ledger | Native completed visits only; do not count interrupted/skipped visits as complete |
| Build Your Mobility | `bfit-mobility-draft-v1` | Versioned plan/archive of movement selections, levels/history, settings and safety state; save detects conflicts | Saved routine and movement-practice history; not a generic completed-workout count |
| Weekend Warrior | `bfit-weekend-warrior-v1` | Four-week session logs, notes, mode, done/interrupted state; save detects conflicts; own timer and manual safety | Native completed sessions only; do not count interrupted work as complete |
| Keep Moving 50+ | `bfit-50plus-v1` | Starting preferences, goals/activities and weekly review/check-in selections; local save and backup/restore | Saved preferences and check-ins only; review session selections are not independently confirmed workout logs |
| Build Your Conditioning | `bfit.conditioning.v1` | Versioned app state with validated profile, schedule, active session/timer, history logs, actual phases and revision-aware persistence | Only validated native log statuses; preserve full/shortened/skipped, warning and interruption distinctions |

These are five separate contracts, not five interchangeable workout writers. This inventory does not establish that all other programs or milestone guides use the same keys or semantics. Each remaining guide must be inventoried before a combined Progress view includes it.

### Source anchors

- `guides/build-your-glutes/index.html`: key `bfit-glutes-v1`; eight-week visit records; save and safety behavior.
- `guides/build-your-mobility/index.html`: key `bfit-mobility-draft-v1`; version 2 plan/archive and movement history.
- `guides/weekend-warrior/index.html`: key `bfit-weekend-warrior-v1`; four-week `logs` and explicit completion/interruption.
- `guides/50-plus/keep-moving.js`: key `bfit-50plus-v1`; normalized preferences and `reviews` check-ins.
- `guides/conditioning/app-state.mjs`: key `bfit.conditioning.v1`; strict state validation, `history.logs`, revision-aware `appPersist` and read-only `appLoad`.

## Origin boundary

The public guide host `https://vtrackstar.github.io` and app Worker host `https://bfit-app.trainwithbfit.workers.dev` are different browser origins. LocalStorage and IndexedDB are origin-scoped. A Worker-hosted shell cannot inspect the GitHub Pages origin's records by reading its own storage. Serving a copied guide under the Worker origin creates a separate record space; it does not move the user's existing GitHub Pages history.

Consequences:
- Preserve both origins and their existing records.
- Do not clear, overwrite, silently import, or claim history followed the user.
- Keep direct links to the original guide when preserving original-origin history is the priority.
- If the app later packages a guide under the Worker origin, clearly distinguish its new Worker-origin history from the older Pages-origin history.
- Any export/import bridge needs explicit user action, schema-specific review, provenance, conflict handling, rollback, and separate tests.

## Candidate shell finding

The private candidate artifact `16865269893` passed package, offline, responsive, source-parity and local Worker-runtime checks. Direct inspection nevertheless found `candidate/app/shell.mjs` and the training dashboard reading a fixture authority, while the source manifest calls the scope a fictional local-first candidate and keeps `releaseAdmission:false`. This evidence qualifies the package's presentation and integrity, not real workout persistence.

The candidate Nutrition destination also needs reconciliation: its sample/fixture preview conflicts with the main app-guide manifest's claim that a local food diary is available. Do not remove an existing qualified production diary based on the candidate preview, and do not advertise sample data as customer food records. Verify the exact Worker route, source, store and current production readback before choosing whether Nutrition is included in the redesigned shell.

## First-release behavior

| Area | First-shell behavior |
|---|---|
| Today | Real guide launch/resume destinations only; no fabricated "today's plan" or synthetic completion |
| Train | Link to actual available program and milestone entry points; retain each guide's native setup and safety gates |
| Progress | Deep links to native history/check-in views; no cross-program total until each schema is reviewed |
| More | Real learning, downloads, help and verified settings; remove fictional account, video review, coaching and paid entitlement previews |
| Nutrition | Keep only the currently verified production diary; otherwise identify the preview as a demo and do not imply durable customer logging |
| Offline | Preserve the verified original 121-file cohort and its current update rules; test actual destination routes and offline opens |
| Accounts / Coach / Team | Disabled; later role-gated modes in the same app, each behind separate authority and permission gates |

## Acceptance work

1. Reconcile the exact source manifest and actual Worker package to current main; list the routes that are truly served and the record store each route uses.
2. Replace fixture-backed shell projections with native route links. The shell must not write records, award progress, or own a timer.
3. Inventory all remaining program and milestone stores, safety ledgers, exports and offline behavior; classify saved state as setup, check-in, partial work, completed session, interruption or other evidence.
4. Implement per-guide Progress links first. If a cross-guide summary is later justified, use a strictly read-only adapter with per-source validators, no writes, explicit same-origin limits and safe "needs review" states.
5. Reconcile Nutrition's candidate preview against the production app-guide manifest and current Worker route.
6. Add browser coverage for actual guide entry, workout save/reload, interruption/safety, stale/malformed records, original-origin vs Worker-origin separation, offline access, and unchanged existing records.
7. Rebuild from current main, rerun exact package/offline/Worker qualification, inspect rendered screens, and complete owner physical-device acceptance before seeking release admission.

## Release boundary

No production deployment, account sync, cloud restore, Coach/Team activation, paid entitlement, customer record write or migration is authorized by this checkpoint. PR #157 is qualification tooling/documentation only; merging it does not publish the four-tab app.
## Live Worker routing readback

Read-only Cloudflare version inspection on December 15 confirmed the current 100%-traffic deployment is Worker version 13 (`8bb46069-22ff-412f-8078-14a4a5180dec`) under deployment `7a065c01-8fe9-4797-974e-2b1dbc1e323c`. The version metadata says static assets are served directly, while `/bfit/api/*` and `/bfit/app/nutrition/*` are routed through the Worker first. The existing assets binding and two Worker secret bindings remain configured. This does not reveal the Worker source or prove the nutrition route's actual rendered data behavior. Therefore, the candidate sample preview must not be used to declare the live Nutrition feature unavailable; inspect the actual current Worker route/source and its response before changing the public feature claim or replacing it.
