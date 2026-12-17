# Personal local-store adapter candidate

This adapter composes the Personal program/history record contracts with the existing guest authority's `inspectAuthority` and `mutateAuthority` callbacks.

- It does not open IndexedDB or define a new database.
- It reads the current snapshot revision before displaying the Personal library.
- It saves a reviewed program with the caller's expected revision.
- It upserts session attempts by stable attempt ID, allowing per-set persistence without duplicate history rows.
- It rejects stale revisions and invalid program/session references.

The current released snapshot validator does not yet allow `bfit-personal-programs-v1` or `bfit-personal-session-history-v1`. Therefore this candidate cannot write to the live app until the sealed package transform extends the strict allowlist and shell projection, and the resulting browser/offline journey passes qualification.


## Current public guest package readback — December 17, 2026

A sealed read-only capture of the currently served public Worker guest package was completed by the import-foundation workflow. The capture validated the published package inventory seal and each selected asset's byte count and SHA-256 before retaining the source archive. This is source inspection, not a production write test.

The observed guest package does **not** expose a general production Personal program/history authority suitable for imported programs:

- `app/training-dashboard.mjs` reads its unified training projection through `runtime/common-transaction.fixture.mjs`.
- That runtime identifies itself in source as a generated private write candidate and an isolated diagnostic transaction boundary, explicitly says it is not a production database or migration, and carries `releaseAdmission:false` in its authority/admission contract.
- Its snapshot validator admits a narrow fixed set of existing guide keys plus nutrition/safety/fixture receipts. It has no imported-program or imported-session-history record types. Adding those keys directly would bypass the missing release-admission and native-contract work.
- Existing guide histories remain heterogeneous: some guide routines write guide-specific `localStorage` keys, some use the shared diagnostic snapshot, and training display preferences use a separate IndexedDB database. The read model projects these guide-specific histories; it is not a generic imported-program store or a generic workout runner.
- The native runtime currently observed in the public package is guide-specific. The candidate import runner and Personal record contracts in this PR are not wired into that runtime.

**Integration decision:** do not point the importer at the diagnostic fixture, do not widen its allowlist as a shortcut, and do not create a second IndexedDB/localStorage history store. Before save is implemented, the app needs an explicitly production-admitted Personal authority and versioned program/session-history contract, followed by one supported runner and Progress projection over that same authority. Existing guide records, safety state, nutrition records, and offline behavior must be preserved in a migration/compatibility test. The current importer remains review-only until that work is approved and qualified.
