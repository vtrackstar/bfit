# BFit Personal origin migration plan

Status: implementation foundation only. This is not yet connected to the released guest package or its heterogeneous local stores.

## Why this exists

Browser storage belongs to an origin (scheme + host + port), not to a brand name or URL path. Moving from the current Worker host to a custom domain, another Worker host, GitHub Pages, or a different server creates a separate storage namespace. A new host cannot read the old host's localStorage or IndexedDB directly. Browser same-origin policy prevents that.

Therefore BFit must support an explicit, user-controlled export from the old origin and import into the new origin. Keep the current app origin stable until this workflow is integrated and tested. A path-only change under the same scheme/host/port does not create a new origin and normally retains browser storage.

## Canonical origin policy

- Current owner beta origin: `https://bfit-app.trainwithbfit.workers.dev/bfit/app/`.
- Canonical origin is the URL origin `https://bfit-app.trainwithbfit.workers.dev`; `/bfit/app/` is the app base path, not part of the origin.
- Do not change the current host or app base path as part of the Personal storage work.
- A future branded domain or host migration must use the export/import process below. Do not assume DNS aliases, redirects, Worker routes, or server-side copies can read browser storage from the old origin.
- The app may later support multiple front-end hosts, but a user profile must have a stable app identity independent of host name.

## Portable migration envelope

The first implementation adds a versioned portable migration envelope with:
- app identity and format version;
- canonical source origin, export timestamp and source revision;
- collection/record identities and per-record schema versions;
- manifest counts;
- SHA-256 integrity digest over canonical JSON;
- stable migration ID derived from the envelope digest.

The envelope is a transport format, not a second database. It can be used for host migration, owner backup/restore and eventually a controlled cloud-sync bootstrap.

## Export/import user journey

1. On the old origin, the user opens Settings → Data & privacy → Export BFit data.
2. The exporter reads records only through explicitly registered adapters. Each adapter names its supported legacy keys/stores and transforms records into the versioned Personal contract. Unknown keys/stores are reported, not silently copied or deleted.
3. The app creates a portable bundle and verifies its digest before offering the file.
4. On the new origin, the user opens Settings → Data & privacy → Import BFit data and selects that file.
5. The importer validates app identity, format version, record schema versions, manifest and digest before writing anything.
6. A preview reports source origin, record counts by collection, duplicates, conflicts and records that cannot be migrated.
7. Before commit, the new origin creates and verifies a complete backup of its current Personal state.
8. The user confirms. The adapter commits all inserts and the migration receipt atomically against an expected store revision.
9. The app re-reads the new state, verifies counts and record digests, and reports a reconciliation summary.
10. The old origin remains untouched. The user can continue using it until they confirm the new origin is complete.

## Merge and conflict rules

- Stable `collection + id` is the identity. Never use array position, display name or timestamp alone as identity.
- Same identity and same canonical content: no-op; this makes retries idempotent.
- Same identity but different content: hold for explicit resolution. Never silently choose the newest timestamp.
- New identity: insert.
- Program templates and completed session attempts remain separate records; session references must resolve to a program/session or be explicitly marked as legacy/unresolved.
- Preserve source provenance, original timestamps, units and raw values. Do not reinterpret training prescriptions during transport.
- A migration receipt keyed by migration ID prevents duplicate application.
- Never delete the source records as part of import. Source retirement is a separate user decision after verification.

## Rollback and safety

- Import is blocked unless a verified pre-import backup exists.
- Commit must be one atomic transaction: expected-revision check, inserts and receipt together, or no writes.
- If the target changes after preview, stale-revision detection forces a new preview.
- Failed verification leaves the source untouched and invokes target rollback/restore from the pre-import backup.
- Export files contain personal training information. The production UI must warn users to store them privately. Encryption at rest or passphrase-protected export is a release requirement before broader consumer launch.
- Never export authentication tokens, Stripe data, secrets, provider credentials or server environment values.
- Do not add cloud sync until stable record IDs, migration, conflict policy, deletion semantics and account recovery are qualified.

## Legacy-source reconciliation

The released guest app currently has heterogeneous guide-specific localStorage histories and fixture-backed IndexedDB data. The migration adapters must be built from the exact sealed package inventory and tested against representative pre-existing browser profiles.

Required adapter registry:
- each legacy key/store has a named owner and schema version;
- reader is read-only;
- conversion is deterministic and loss-accounted;
- unsupported/unknown records remain preserved in their original source;
- converted records are written only to the production Personal authority;
- a before/after inventory and reconciliation report proves no record disappeared.

Do not point these adapters at the diagnostic `common-transaction.fixture.mjs`, widen its allowlist, or create another IndexedDB database.

## Implementation status and release gates

Implemented in this branch:
- portable envelope creation and integrity validation;
- cross-origin import planning;
- stable-ID deduplication and conflict detection;
- backup-before-commit interface with atomic adapter contract;
- unit tests for integrity, idempotent planning, conflict hold and fail-closed commit.

Not yet implemented:
- adapters for every current guest legacy store;
- actual browser download/file selection UI;
- production Personal authority and transaction adapter;
- schema migration registry for future record versions;
- encrypted portable archive;
- restore UI and physical-device acceptance;
- integration with public app shell and release package.

Release remains blocked until the not-yet-implemented items are completed and the full migration is tested on real pre-existing browser profiles. No production data is changed by this foundation.
