# App, training data, nutrition, accounts and offline recipes

[Packet index](README.md) | [Canonical current state](../BFIT-CURRENT-STATE.md)

## Find the right build — do not assume the deployed app is in app/ on main
Use the canonical current state to identify exact active integration branch and release approval. The public app is a separately hosted assembled package. On the observed active development ref (integration/advanced-workout-controlled-2026-12-10) source includes technical/native-reliability/ and technical/app-integration/. The staged build-production-release-candidate.mjs in native-reliability is explicitly private and denies production write admission; it is NOT a general deploy command. Find the actual current build, intermediate source pins, package manifest, tests and host workflow before touching it. PR112 contains earlier app foundation; PR128 reconciliation, PR139 nutrition, and current integration may have diverged. Do not merge them wholesale or revive old pins.

In a clean authorized checkout of the selected ref:
```sh
git ls-tree -r --name-only HEAD -- technical/app-integration technical/native-reliability technical/offline technical/nutrition .github/workflows
git grep -n -i 'package-inventory\|releaseAdmission\|serviceWorker\|indexedDB' -- technical .github/workflows
git log -1 --oneline
```
Inspect the actual workflow YAML and called builders in dependency order. Identify input/output dirs, exact source revision, lockfile, environment, flags, hashes, seal, inventory and disabled/enabled admissions; execute only applicable nonproduction steps in disposable checkout. Retain original inputs; never substitute a historical package silently. Record command order and tested SHA in change record. Generated runtime/app paths are package-relative; do not edit output to bypass source controls.

## App layout / navigation / copy
Identify authoritative renderer, shared navigation contract and affected offline package assets. Use existing Today/Train/Learn/More/Progress experience and owner-approved navigation; check current behavior rather than hardcoding draft names. Respect main routine selection, other active programs, current local histories, accessible errors, empty states, no forced sign-in. Test first visit and return, deep links, back, keyboard, phone, tablet, orientation, offline transitions and unchanged saved state. If app public descriptions change, update config/bfit-app-guide.json with reviewed evidence and regenerate using node scripts/sync-bfit-app-guide.mjs; run --check. Release notes state actual available features only. Read app-guide publication doc with awareness that its initial prelaunch text is historical.

## Add or change workouts
1. Identify current canonical training authority, resource/variant IDs, plan version, phase/block, session identity and exercise identity. Distinguish scheduled session, actual performance and coach review. Respect existing user programs, multiple same-day sessions, incomplete sessions, future team/coaching boundaries.
2. Specify units, exercise context, equipment, load, duration, intensity, distance/terrain and progression. Sprint variants (hill/flat/sled), isometric effort versus load, time/distance running, sets/reps and recovery are separate dimensions, not interchangeable.
3. Add fields compatibly and version contract; preserve old records with missing/unknown fields, never fill unknown with zero or reinterpret stored values. Build fixture for legacy and new sessions, interrupted saves, duplicate/retry, editing and deletion, undo/rollback and offline.
4. Reuse shared exercise IDs and approved program/safety rules. No change to prescriptions without coach/owner approval. Validate actual recorded effort versus plan, holds, recovery and no unintended auto-progression. Verify existing routines, histories and analytics remain intact.
5. Keep coach/team view, leaderboards and wearable integrations behind separate reviewed scopes, consent, permissions and data contracts. Do not expose training histories or assume public sharing.

## Nutrition and habits
Current verified public scope is defined by release manifest and current state, not whole PR139. On nutrition ref consult technical/nutrition/NUTRITION-RELEASE-RUNBOOK.md, FOOD-DATA-CONTRACT.md, NUTRITION-INTEGRATION-HANDOFF.md and related tests. Locate current food IDs, provenance, portion units, source/rights review and diary/habit data ownership. Separate food source facts, user-entered labels, recipes, saved meals and aggregate calculations. Historical unresolved foods must not be advertised as verified. Test portion scaling and units, editing, custom food/recipe, duplicates, favorites/search, date boundaries, missing data, offline and local storage capacity, migration and combined archive. Do not infer cloud sync from local diary tests. Reminders and coach sharing require separate consent, scope and provider evidence.

## Accounts / Supabase / sync
1. Locate current account/sync branch and migrations, policies, edge/provider adapter and current gate evidence in canonical current state and exact workflows. Do not invent table names, project IDs or config keys. Read deployed environment and permissions through authorized management access; default to no writes. Distinguish development, test, protected staging and public.
2. Specify data ownership and identity lifecycle: guest, sign-in, verified identity, account creation, guest conversion, session expiry, logout, recovery, deletion/export, consent and conflicts. Keep identity stable across login methods; avoid duplicate accounts. Current planned sign-in UX is in continuity; do not add providers or enable sign-in without owner direction.
3. Any migration must have reviewable SQL, version, backup/restore rehearsal, compatibility period, fixture backfill, idempotency, constraints, row-level security and explicit least-privilege tests (anonymous, user A, user B, authorized owner). Do not grant public access or place server/service secrets in browser code. Client-side hiding is not access control.
4. Verify conflict strategy, event IDs, clock/replay behavior, tombstones, ordering, reconnect, interrupted requests, retry, multi-tab and multi-device; keep unrelated workout/nutrition history intact. Test failure without sign-in as well as successful signed-in flow; use synthetic accounts first.
5. Protected staging is not public activation. Independent actual hosted owner-auth, permission/consent and migration/sync gates must be recorded before release. Explicit owner authorization, verified rollback and service compatibility required; do not change live admissions from this packet.

## Offline and storage
Locate worker, cache keys/version, resource inventory and local record writer at exact active ref. Download shell/resources separately from durable user data. Keep storage capacity warnings, interrupted downloads, bounded caches, version compatibility, logout/cache separation, stale-tab handling and update/reconnect tests. Check actual supported browser engines and physical devices where claimed; installation and offline use are separate. Archive export is not restore. Never tell users to clear storage or uninstall before verified recovery; never overwrite local records to test a new version.

The staged technical/app-integration/PRODUCTION-WRITER-HANDOFF-CHECKLIST.md requires canonical writer isolation, old cached page/tab handling, preserved originals, quarantine and same-authority or read-only rollback. Verify latest contract. A service worker refresh does not prove older writers cannot write. If exclusion cannot be established, hold integrated write release rather than delete history. Test upgrades and rollback with previous-version synthetic records, not just fresh installs.

## Future integration pattern
For wearables/coach-team/competitions: separate proposal, owner-approved data minimization and permissions, stable external-to-BFit ID mapping, adapter boundary, source/provenance and units, duplicate event handling, rate limits, offline and delete/export contracts, synthetic test and separate hosted admission. Preserve original records and explain data transformations. Do not treat a roadmap as implementation authority.
