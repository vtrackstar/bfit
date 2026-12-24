# BFIT historical import — mass integration handoff
**Scope:** PR #287, `feature/personal-plus-history-intake-2026-12-23`. Candidate development only; do not merge or publish this branch independently. The live guest app, account authority, entitlements, service worker, Stripe, and other feature branches are unchanged.

## Verified baseline and integration checkpoints

- Storage-qualified head: `f0df90864bf74590219ddfa31b3c54ba2a4125bd`. All six workflows succeeded. [Importer regression](https://github.com/vtrackstar/bfit/actions/runs/51471802380); [foundation including Chromium/WebKit strict atomic storage rehearsal](https://github.com/vtrackstar/bfit/actions/runs/51471802320); [site smoke](https://github.com/vtrackstar/bfit/actions/runs/51471802331).
- Analytics/report head `d1554492576ce8ebd1832ecfdebe335f9d9e09b8`: importer regression [51472948912](https://github.com/vtrackstar/bfit/actions/runs/51472948912) passed when inspected; other exact-head workflows were not all complete.
- Integrated candidate through `c5037811624b0d0bd82d4da513a2548d6715a32e`: nine new focused end-to-end tests passed in isolated JS execution, and extended browser rehearsal is configured. Do not treat earlier CI as qualification of successor commits. Resolve PR #287's current head and recheck every required workflow before integration.
- Related branches at inspection: PR #283 Accounts/Sync `59928f6f31f79f1bdb23a244b76e20c92102c6fe`; PR #284 Personal experience / commercial readiness `d2fb435d96ec414418347b70780477adb3d9fe42`; PR #286 paid-services audit `5c30278a00d6a58186ce057b76127c9bdd71f3cb`. These are reference checkpoints, not authorizations or proof that these PRs remain current. Discover their successors and dependency decisions.

## Integration boundaries and files

All paths below are under `technical/workout-import/`.

| Boundary | Entry points |
|---|---|
| Source interpretation | `history-text-inventory.mjs`, `history-text-review.mjs`, `history-conflict-review.mjs`, `history-typed-clarification.mjs` |
| Exercise identity | `history-exercise-mapping.mjs`: catalog-backed mapping, explicit confirmation, withheld entries excluded |
| Structured records | `history-record-draft.mjs`, `history-duplicate-review.mjs`, `history-import-workflow.mjs` |
| Candidate review UI | `history-review-page.html`, `history-review-page.mjs`: TXT/paste, grouped review, examples, original source, date/basis bulk selection, mapping, comparison snapshot preview |
| Optional device draft | `history-local-review-store.mjs`: isolated IndexedDB, opt-in, unencrypted, versioned transactions, tombstone on discard |
| Historical ledger candidate | `history-ledger-candidate.mjs`, `history-ledger-rehearsal-store.mjs`: append-only, strict transaction and readback, never native attempts |
| Read models | `history-progress-projection.mjs`, `history-report-appendix.mjs`: separate historical counts, same-rep comparisons, charts and education |
| Integrated seam | `history-integration-candidate.mjs`: preview/confirm ledger-backed duplicate review, preview/confirm duplicate decision, preview/confirm final save, build same-revision Progress/report views |

Use the integrated seam as the reference for wiring. The pure confirmation function returns a candidate next ledger, not a persisted save. The rehearsal adapter calls the ledger planner inside a strict IndexedDB transaction. Neither authorizes production writes. An uploaded comparison snapshot is review-only; do not use it as the live ledger or to authorize a save.

## Mass integration sequence

1. Reconcile the approved Accounts/Sync roadmap with its current successor head; step 4 (deletion, retention, reconsent/recovery) must be explicitly completed/qualified at the agreed scope and the owner must provide additional integration requirements before step 5. Do not infer approval from this handoff.
2. Assemble an integration branch from the correct base and the approved exact heads of Accounts, UI/Plus, historical import, and other selected features. Resolve shared shell, routing, Progress, package allowlists, schema/version and service worker collisions deliberately. Preserve guest Free structured program imports and existing guest data.
3. Add a separate historical record family to the canonical record authority and account sync model, not a competing permanent IndexedDB store. Define ownership, schema validation, provenance, transaction revision, append idempotency, replay, migrations, backup/restore, deletion and retention, recovery and conflict policies. Test account isolation, guest-to-account migration, sign-out, deletion, reconsent, offline/reconnect, multi-device concurrency and stale snapshots. Rehearsal storage is not the production schema.
4. Connect Train > Import: distinguish future workout plans from past workout history, with contextual examples, bulk correction and individual exceptions, review progress and checkpoint controls. Keep preview accessible; enforce verified Plus entitlement for new historical import commits via canonical authority, not a UI flag or client assertion. Do not invent timestamps, program IDs, workouts, repetitions, load units or missing results. Preserve access to previously imported records following cancellation; advanced paid features can be gated under approved entitlement policy.
5. Replace the file-supplied comparison snapshot UI with an authoritative current history snapshot that includes relevant native and imported records with compatible facts, source identity and revision. Bind replayable duplicate decisions to the exact account, revision, source and matched records; reject same-revision/different-content snapshots and recheck at commit. Current integrated seam compares candidate state with the actual historical ledger; the generic checkpoint replay does not independently cryptographically bind an uploaded snapshot. Do not treat it as production authorization. Repeated incoming matches and manual merge remain held until explicitly designed/qualified. Partial imports must expose omitted lines and require acknowledgment; define safe incremental reimport so previously held results can be recovered without duplicating accepted results.
6. Wire the final review UI to the canonical atomic save. Only show success after committed readback; report save failure, capacity, interrupted transaction, and recovery. Allow draft download/discard and explicit local retention. The UI now exposes an explicit localhost-only final-save rehearsal, not a production save. Automatic draft recovery is limited to a trusted browser profile, and duplicate-stage recovery is not supported.
7. Integrate imported-history Progress as a separate, clearly attributed source, never adding it to native program completion, streak, adherence or verified PRs. Combine sources only with explicitly qualified comparable metrics and deduplication. Connect PR #284's comprehensive report PDF/XLSX, chart and education pipeline to the appendix via revision-consistent reads. Its renderer requires a deliberate definition/section registration for the new imported-history tables; do not merely concatenate unknown sections. Keep coach-interpreted individualized recommendations a distinct paid service.
8. Run exact integrated-head CI, browser and accessibility journeys (Chromium and WebKit narrow widths, iOS and Android physical-device closed beta), offline/PWA/cache updates, data isolation and recovery, performance and capacity, subscription lifecycle and negative entitlement tests. Requalify existing workout import formats, nutrition, guides, timers, exercise library and Progress. Real-file stress test privately against the original multi-year TXT workout log; it is 46,826 bytes and contains private third-party information. Never commit the raw file or publish it as an artifact. Use sanitized fixtures for public CI, verify line retention, date/rep disambiguation, warmups, mixed units, per-side, box height vs reps, notes, and unresolved rows. The exact-blob lexical real-file rerun is complete (see standalone follow-up); the catalog-enhanced full workflow, review and end-to-end import of a private original-file copy remain outstanding.
9. Reconcile deployment gates and obtain explicit owner approval for integration/release and any infrastructure or paid-plan changes. No independent merge/deploy from PR #287. Provide exact commit, test evidence, limitations, rollback and device checklist.

## Qualification commands

```sh
node technical/workout-import/run-workout-import-tests.mjs
for suite in history-text-inventory history-text-review history-conflict-review history-typed-clarification history-record-draft history-duplicate-review history-exercise-mapping history-import-workflow history-comparison-snapshot history-local-review-store history-ledger-candidate history-progress-projection history-report-appendix history-integration-candidate; do
  node "technical/workout-import/${suite}.test.mjs" || exit 1
done
# With the existing pinned Playwright qualification dependencies:
node technical/workout-import/history-review-page.playwright.mjs
node technical/workout-import/history-ledger-rehearsal.playwright.mjs
```

These are wired into `bfit-workout-import-tests.yml` and `bfit-workout-import-foundation.yml`. Also run the existing shared suite, backend/technical foundation, coaching and smoke workflows on the combined head.

## Handoff disposition

Candidate integration layer prepared, not production-integrated. No account, billing or live records modified. Before claiming integration-ready, qualify the final PR head and verify the remaining catalog-enhanced real-source workflow. Before release, complete all authority, UI, entitlement, reports, recovery and combined-head gates above. 

## Standalone completion follow-up

- Localhost-only candidate UI final-save flow: compare against the isolated rehearsal ledger, preview final import, inspect omitted lines, explicitly acknowledge exclusions, save through strict transaction/readback, then show same-ledger Progress and report appendix preview. Uploaded comparison files remain read-only; the final save is not available on the public host. Browser journey extended in `history-review-page.playwright.mjs` (commit `d27c1af956afd4563d60f3b1dc88edc2946ce91e`). Do not ship the localhost rehearsal switch or its separate database as production authority.
- Source interpretation improvements through `7fcabf88072d45f483f681014d8ce39193f0a862`: source-style box-height headings and trailing note retention, concrete typed examples matching actual source numbers (e.g. one rep at 24 inches), ambiguous bare box-set notation held, known ordinal labels normalized; unknown last-set ordinal retained as null. Six new focused checks passed in isolated execution; existing typed clarification and historical draft tests also reran. Catalog-enhanced full original private file workflow and exact-head integrated CI still required.

### Private real-file lexical qualification

Reran the exact repository inventory blob `acc756b1e71515dd834149dfbb6ba4df0ee7ed5f` and review blob `f1776d96a86acb18cf70545a5e12c7e7586b2d3b` in Node against the original 46,826-byte file in the private local runtime. Git object hashes matched before execution. Result: 2,203 source slots; 90 date candidates; 307 exercise headings; 217 observation rows representing 251 set candidates; 3 box notation candidates; 19 segmented and 9 unilateral observations; 148 observations with unknown load units; 904 unclassified lines. All source text and raw rows preserved; no save authority. The three source-style box pairs were recognized, including the trailing note. These are candidate counts, not verified actuals. No raw original file, names or private notes were committed. The catalog-backed full workflow and human confirmation of held rows are still outstanding.
