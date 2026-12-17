# Production Personal authority design and admission gates

Status: architecture specification only. This document does not admit the diagnostic fixture, enable writes, or authorize a release.

## Decision

BFit must have one browser-local write authority for guest Personal data. Imported programs, manually created workouts, workout attempts, and Progress projections must use that authority. Do not create an importer database, a second workout-history database, or a parallel runner.

The existing guide-specific records remain valid legacy records until a separately reviewed, loss-accounted conversion exists. They must not be rewritten merely to make the new workout library easier to implement.

## Current evidence and boundary

The current guest package uses the IndexedDB database `bfit-guest-records-v1`, object store `authority`, key `snapshot` for a diagnostic snapshot authority. Its snapshot validator and admission metadata are fixture-specific. The importer Personal records and store adapter are candidates that expect program and attempt rows inside an authority snapshot; they are not proof that the deployed authority admits those rows.

The package's legacy guide histories, safety and nutrition rows, display preferences, local drafts and offline metadata have different existing contracts. A migration must preserve those contracts and their read paths.

**Hard rule:** never point the importer at the diagnostic fixture, simply widen its key allowlist, or label a transformed fixture as production authority. First identify the actual shipped authority implementation and qualify a production-owned adapter against the exact package.

## Source-specific implementation findings (captured guest readback, December 17, 2026)

The exact captured guest source was re-read and hash-verified before integration work. It confirms these constraints for the production replacement:

- The physical record boundary is IndexedDB `bfit-guest-records-v1`, object store `authority`, key `snapshot`. The current module uses a strict-durability read-write transaction, validates the full snapshot before mutation, checks an expected revision, and commits one complete snapshot.
- The same object store also contains `authority-admission-v1` and an external-conflict sidecar. Snapshot, admission metadata and mutation receipts are coordinated in the same IndexedDB transaction. A replacement must preserve this atomicity or introduce a versioned, explicitly tested equivalent.
- Existing guide and routine controllers call the fixture module's transaction functions. The shell reads the same snapshot; its training dashboard remains a nine-guide projection. The production replacement therefore needs a compatibility facade for these callers before any importer or runner is connected.
- The separate `bfit-display-preferences-v1/display/training-focus` database is preference-only and must remain outside workout record writes.
- The current active-admission policy is evidence-only: even its candidate outcomes do not grant production writes, restore, release admission, or proof of complete history. The backup restore path stages quarantined evidence and does not activate training records.
- The current private importer package transforms a copy of the fixture validator for browser tests. It must not become the production implementation by changing only the allowlist.

Implementation consequence: keep the current database/store/key and stable caller API where practical, but create a production-owned authority module with explicit versioned schema/row validators and a separately reviewed release-admission policy. Move all guide, routine, nutrition, safety, backup, Personal program and attempt callers together in one qualified package. Preserve fixture modules as test-only diagnostics; do not import them from the released app.

## Canonical record model

The authority snapshot is the single atomic commit boundary. The physical IndexedDB database/store/key may remain as currently shipped; a physical schema change requires its own versioned upgrade and rollback plan. The logical snapshot contract should include:

- envelope schema version, monotonically increasing revision, quarantine/health state, and validated rows;
- a stable row-key registry with a validator and owner for every row family;
- a migration receipt collection keyed by stable migration ID;
- no authentication tokens, payment details, secrets, provider credentials or server environment values.

New Personal row families should be separately versioned:

- `bfit-personal-programs-v1`: saved program templates and their ordered planned sessions/movements;
- `bfit-personal-session-history-v1`: actual workout attempts and set observations.

A program is a plan, not a workout attempt. An attempt references a stable program ID and session ID. Each recorded set references a stable movement ID and set index. Planned prescriptions must never be overwritten with actual performance.

Program source provenance must retain original row/cell coordinates, labels, units, order, supersets/pairings, notes and unmapped source material. Ambiguous prescriptions remain in review; they are not silently normalized into executable targets.

## Transaction and concurrency contract

All writes go through one production adapter over the existing authority:

1. Read and validate the complete current snapshot.
2. Compare the caller's expected revision to the current revision.
3. Stage changes in memory and validate the entire resulting snapshot, including all legacy and new row families.
4. Commit the new snapshot and any migration receipt in one IndexedDB read-write transaction.
5. Increment the revision exactly once.
6. Re-read and validate the committed snapshot before reporting success.

A stale revision must return a conflict and require a fresh read/review. A failed validation, quota error, transaction abort or receipt failure must write nothing. No partial program save, partial workout attempt or half-applied migration is acceptable.

The transaction adapter must serialize concurrent tabs using IndexedDB transaction semantics and must not rely on a JavaScript-only mutex. An idempotency key must prevent a retried save from duplicating an attempt or migration receipt.

## Compatibility and projection

The captured guide-family semantics and field-level conversion cautions are catalogued in [Legacy Guide History Compatibility Matrix](./LEGACY-HISTORY-COMPATIBILITY-MATRIX.md). Treat it as a read-only inventory; it does not authorize conversion.

Legacy guide history remains readable through its existing guide-specific read models. The new Personal library must not hide, reset, rename or reinterpret it.

The production qualification suite must seed representative snapshots containing:
- every currently supported guide history family;
- safety and nutrition rows in their real validated forms;
- display preferences and recovery drafts where they are part of the supported package;
- empty and populated Personal program/history rows;
- unknown rows, malformed rows, duplicate IDs, and quarantined snapshots.

For every supported legacy fixture, compare before/after key sets, raw values, history counts and read-model projections. Existing records must remain byte-identical unless an explicit, separately tested migration is applied. Unknown or malformed rows must quarantine or hold the write; never drop them to make the new snapshot validate.

Progress must be a read-only projection over the same saved program and actual attempt records. It must not maintain a second history. Guide-specific progress can continue to read legacy histories until an explicit adapter maps them without loss.

## Schema evolution

Use the forward-only schema migration registry in `schema-migrations.mjs` for record-level transformations. Add concrete migrations only after:
- source and target schemas are documented;
- every field has an explicit mapping or hold rule;
- IDs, timestamps, units, source provenance and relationships are preserved;
- migration is deterministic and idempotent;
- original source records remain available until post-migration reconciliation is accepted.

A record newer than the current app, a missing migration, an unknown collection or an invalid relationship must be held for review. Do not downgrade records.

## Backup, recovery and origin migration

Before a destructive schema upgrade or bulk import, require a verified, user-controlled backup. The current encrypted portable backup has passed candidate browser qualification in Chromium and WebKit and a local Worker-host rehearsal. It remains an export foundation, not a production restore path; real-device acceptance remains a separate gate.

Restore/import must:
- validate app identity, format, digest and all collection schemas before writing;
- show counts and conflicts before confirmation;
- create a verified pre-commit backup;
- compare expected revision at commit;
- atomically apply rows and receipt;
- re-read and reconcile counts/digests afterward;
- leave the source origin untouched.

No dual-write across origins. Keep the current canonical origin until export/import is qualified on real existing profiles.

## Required implementation sequence

1. Capture and inspect the exact deployed guest package and identify its actual storage read/write owner and transaction implementation.
2. Write a production-owned adapter that calls that authority without changing its semantics or bypassing validation.
3. Add a complete row registry preserving all existing legacy validators and read models.
4. Admit Personal program/history rows only through production-owned validators and whole-snapshot validation.
5. Add revision-checked atomic save/update/resume operations for programs and attempts.
6. Route importer approval, guided creator, empty workout creation and workout runner through the same adapter.
7. Build Progress as a read-only projection over these same records plus supported legacy projections.
8. Qualify compatibility, concurrency, offline reload, quota/abort, corruption/quarantine, backup/restore and physical-device behavior.
9. Only then request release admission and explicit deployment approval.

## Release blockers

- The currently inspected authority transform is fixture-bound and has `releaseAdmission:false`.
- The candidate store adapter is not wired to a proven production authority.
- Existing guide history has not been reconciled against a production Personal schema.
- The schema registry has no production collection migrations registered yet.
- Candidate encrypted browser backup export is qualified in Chromium/WebKit and the local Worker-host rehearsal; production restore/import/rollback and physical-device acceptance remain outstanding.
- Import commit, restore/rollback and public release integration remain disabled.

No production data, origin, Worker, DNS or deployment is changed by this specification.
