# Captured Guest Personal Authority Audit

**Audit basis:** GitHub Actions run `50116060696`, artifact `bfit-current-guest-source-readback` (artifact ID `17146795698`), captured 2026-12-17. The artifact contains the nested `bfit-current-guest-source.zip`. This is a source-capture audit, not a production-device data inspection.

## Admission boundary

The captured `app/package-inventory.json` declares:
- scope: `owner-authorized local-only beta; accounts, cloud sync and restore disabled`
- `localBetaAdmission: true`
- `releaseAdmission: false`

The captured `app/source-manifest.json` separately labels its scope `fictional local-first candidate only` and also sets `releaseAdmission: false`. Therefore these manifests do not establish public release approval. The browser qualification artifacts are private test evidence only.

## Storage map observed in the captured source

| Concern | Observed storage / authority | Meaning |
|---|---|---|
| Combined guest training snapshot | IndexedDB `bfit-guest-records-v1`, object store `authority`, key `snapshot` in `runtime/common-transaction.fixture.mjs` | One revisioned snapshot and transaction boundary for the guide rows admitted by this candidate. The module explicitly describes itself as a generated private write candidate / diagnostic fixture, not a production database or migration. |
| Training guide data | Rows in the snapshot, keyed by guide-specific IDs | Push-up, pull-up, pistol squat, 5K, glutes, mobility, conditioning, Keep Moving 50+, and Weekend Warrior remain separate legacy-shaped records. They are not yet normalized into a universal workout-program / workout-attempt model. |
| Training dashboard | Read-only projection in `app/training-read-model.mjs` | Registry is explicitly fixed to nine guide families. It validates and describes guide-specific rows, links users back to guide pages, and sets `trainingAuthorized: false`. It is not a generic Personal program library or session-history projection. |
| Training display preferences | Separate IndexedDB `bfit-display-preferences-v1`, store `display`, key `training-focus` in `app/training-focus-store.mjs` | This is a small preference-only store (Today/Progress focus). It is not workout storage and should remain separate. |
| Routine execution wrapper | `runtime/routine-transaction-runtime.mjs` | Creates a transaction-scoped Storage facade for one allowlisted routine key plus safety keys. Existing guide controllers use this facade; mutations are committed through the shared snapshot transaction, with revision checks and stop-on-conflict behavior. |
| Nutrition | Owner-scoped `bfit-nutrition-v1:<owner>` rows, validated by `nutrition/nutrition-authority-bridge.mjs` | Nutrition is a distinct row family inside the snapshot candidate. Its adapter and owner context are candidate-specific and must not be treated as permission to admit unrelated Personal workout rows. |
| Safety | `bfit-safety-v1:*` rows in the snapshot | Safety records are retained by the shell projection and are used to hold affected training. Any migration must preserve these rows and their semantics. |
| Legacy / fixture evidence | `bfit-fixture-receipt:*`, 5K fixture markers, and cutover marker keys | These are diagnostic or lifecycle evidence, not workout programs. They must not be surfaced as user workouts. |

## Confirmed integration facts

1. `app/training-dashboard.mjs` imports `inspectFixture` from `runtime/common-transaction.fixture.mjs`, reads the shared snapshot, then derives the dashboard from guide-specific native and routine validators.
2. `app/training-read-model.mjs` has a fixed nine-entry registry. Its comments state that it has no storage, writes, timers, network, identity, or imported records.
3. `runtime/routine-transaction-runtime.mjs` admits only the five routine keys (glutes, mobility, conditioning, Keep Moving, Weekend Warrior) and supplies a scoped Storage facade to the existing guide controller. This is how those controllers transact against the common snapshot; their legacy data shapes are retained.
4. `app/training-focus-store.mjs` is a separate, preference-only IndexedDB. Do not merge workout records into it.
5. The captured `runtime/active-authority-admission-policy.mjs` is a separate conservative evidence policy, not a release switch. A valid fresh-device review returns `fresh-candidate-only`; an incomplete import review returns `review-required`; even a complete import review can return only `import-candidate-only`. Its result flags remain `trainingAuthorized: false`, `restoreAuthorized: false`, `releaseAdmission: false`, `productionWrites: false`, and `completeHistoryProven: false`.
6. The captured shell (`app/shell.mjs`) calls the fixture's fresh-local setup, read-only shell projection, and fixture export. The backup module stages archives only as quarantined review evidence; it explicitly does not activate restored training records. This is not a production restore implementation.
5. The snapshot validator in `runtime/common-transaction.fixture.mjs` does not admit generic Personal program or Personal session-history collection keys. The importer private-package qualification transforms a fixture copy for testing; that does not change the captured guest authority.
6. The source capture's release-admission flags remain false. A green private browser suite proves the candidate UI and fixture behavior, not production release admission or existing-device data migration.

## Consequences for the Personal implementation

- Do not add imported workouts to the display-preferences database.
- Do not create a second importer database or a parallel workout runner.
- Do not simply widen the diagnostic fixture allowlist and call it production storage.
- The next production-design task is to replace or formally graduate the fixture boundary into a production-owned, reviewed authority while retaining the existing revision, conflict, quarantine, safety, and backup invariants.
- Add Personal program and actual-attempt collections only after the production snapshot owner, schema registry, and migration receipt behavior are approved.
- Keep guide-specific rows readable. A universal Progress view should project both new Personal attempts and legacy guide history without silently rewriting or discarding either.
- Before changing the canonical origin or enabling cross-origin use, qualify a real-profile export, import, rollback, and history reconciliation. The private encrypted backup export tests do not establish import/restore readiness.

## Immediate verification work

1. Add a source-capture regression that asserts the production-facing package still has `releaseAdmission: false` until explicit approval, and that the private importer transform cannot mutate the captured source tree.
2. Add a contract test proving Personal program/history row keys are rejected by the captured guest validator, while all currently admitted guide, safety, and nutrition rows remain accepted.
3. Specify a loss-accounted bridge for legacy guide records and prove that Progress can read both old and new records before enabling any write path.
4. Implement restore/import only against the eventual production authority, with pre-import verified backup, atomic revision compare, receipt idempotency, full-batch validation, and readback.

## Capture integrity verification

The nested source archive was extracted and checked against every entry in `app/package-inventory.json`: all 176 declared files were present, every byte count and SHA-256 matched, and the total byte count matched the manifest (4,137,865 bytes). This verifies the captured package's internal inventory; it does not independently attest that the capture is the currently served production build.

## Direct validator probe against the captured source

A local read-only Node probe imported the captured `runtime/common-transaction.fixture.mjs` directly. The exact two-row fresh guide seed from `app/empty-records.json` was accepted. Adding either `bfit-personal-programs-v1` or `bfit-personal-session-history-v1` to that same snapshot caused the captured validator to reject it. This confirms the current captured fixture allowlist does not yet admit either Personal collection; it is not merely a missing dashboard display entry.
