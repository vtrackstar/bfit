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

## Two-release migration protocol

Do not wait until the DNS or hosting cutover to build the exporter.

**Release A — prepare the current origin first**
- Add export, verification and restore/backup tools to the current canonical origin.
- Inventory all legacy localStorage keys and IndexedDB stores using read-only adapters.
- Run exports against real owner browser profiles and compare counts/digests with the live records.
- Keep all normal writes on the current origin. Do not enable dual-write to a future host.
- Preserve an export file and verify that it can be imported into a clean isolated test origin.

**Release B — move the app only after rehearsal**
- Deploy the import-capable package to the new origin and verify it in isolation.
- Freeze writes on the old origin for the final export, or provide a reviewed delta-export that includes every write since the rehearsal export.
- Export from the old origin and import to the new origin with a pre-import backup.
- Verify all records and run the app on the new origin. Keep the old origin available read-only for a defined rollback window.
- Retire the old origin only after the user confirms the new origin and backup are complete.

There must be one active write authority at a time. Do not dual-write guest data across origins; partial network failure can create divergent histories.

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
- Export files contain personal training information. The production UI must warn users to store them privately. Passphrase-protected export using a modern authenticated encryption scheme is required before broader consumer launch; the current checksum is only corruption detection, not encryption or authenticity.
- Never export authentication tokens, Stripe data, secrets, provider credentials or server environment values.
- Do not add cloud sync until stable record IDs, migration, conflict policy, deletion semantics and account recovery are qualified.

## Legacy-source reconciliation

The sealed December 17 guest package was inspected read-only. Guide histories (50+, Weekend Warrior, Conditioning, Mobility, Glutes, first 5K and other routines), safety-ledger rows, nutrition rows and fixture receipts are held inside the diagnostic guest-record IndexedDB snapshot (database bfit-guest-records-v1, store authority, key snapshot); the routines receive an IndexedDB-backed storage facade rather than writing those records directly to window.localStorage. The direct browser localStorage key observed in the package is bfit-reference-visible-v1, with explicit compatibility allowlists for older guide keys and safety/nutrition prefixes if present. The package also has a display-preference database, a local recovery-draft database and offline-cohort metadata. The adapter reads only these observed keys/stores and exports them as opaque legacy records so it does not reinterpret or discard their schemas. It holds the export if it encounters an unknown BFIT key, database or object store. The migration adapters must be built from the exact sealed package inventory and tested against representative pre-existing browser profiles.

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
- portable envelope creation and integrity validation using browser-native Web Crypto (no Node-only dependency);
- a pure, forward-only per-collection schema migration registry that holds unknown/newer schemas, rejects missing transforms and bounds migration steps; this is not yet wired to live storage;
- read-only browser inventory/export adapter for the observed guest localStorage keys and four known IndexedDB databases;
- private backup page linked from the guest More screen in the private package candidate;
- passphrase-protected backup envelope using PBKDF2-SHA-256 and AES-256-GCM; the passphrase is never stored in browser storage;
- export UI requires a matching passphrase of at least 16 characters for new backups; the verifier continues to unlock earlier 12-character backups and warns that BFit cannot recover a forgotten passphrase;
- read-only backup verification UI decrypts a selected file and validates its manifest/integrity without importing or changing records;
- after encryption, the page presents a normal user-tapped save link rather than relying on an automatic download after asynchronous work, improving mobile browser compatibility;
- browser tests cover encrypted file download, correct/wrong passphrases, integrity verification, and unchanged source records in Chromium and WebKit (CI result pending);
- explicit holds for unknown BFIT localStorage keys, unknown BFIT databases/stores, unsupported IndexedDB values, and unreadable records;
- synthetic tests proving localStorage/IndexedDB export is read-only and refuses incomplete inventories;
- canonical origin comparison (path-only changes on the same origin are not treated as host migrations);
- cross-origin import planning;
- stable-ID deduplication and conflict detection;
- backup-before-commit interface with atomic adapter contract;
- unit tests for integrity, idempotent planning, conflict hold and fail-closed commit;
- forward-only schema migration registry with deterministic one-version-at-a-time transforms, immutable source records, bounded migration steps, and explicit holds for missing or newer schemas; registry is included in the private offline package candidate.

Not yet implemented:
- actual physical-device export rehearsal and confirmation that iOS/Android download behavior works as expected;
- import/commit UI on the future host and production commit/restore integration;
- owner profile reconciliation to prove every existing record is represented;
- adapters for any additional legacy keys or databases discovered during owner profile inventory;
- first-release export capability on the current host is present in the private candidate package but is not yet released; later import/cutover release sequence remains outstanding;
- import/commit UI on the destination host and production Personal authority/transaction adapter;
- concrete collection/version migration definitions for the production Personal program and session-history schemas;
- target-side restore UI and atomic rollback/receipt implementation;
- owner profile reconciliation and physical-device export/download acceptance;
- integration with public app shell and release package.

Release remains blocked until the not-yet-implemented items are completed and the full migration is tested on real pre-existing browser profiles. No production data is changed by this foundation.
