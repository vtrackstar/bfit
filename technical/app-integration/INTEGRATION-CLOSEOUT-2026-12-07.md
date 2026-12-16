# Integration closeout checkpoint — 2026-12-07
Draft PR112, no production admission. Current source main d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca.
## Confirmed evidence
2199973c95b371098cffd9e3afb848c82a849635: backend 47952474358, site 47952474584, native restore 47952465444, native sync 47952465428, coaching 47952474463 and handoff review 47952474328 passed.
4c7552aee25bff1c3686e35666156ff014cafa50: local-first run 47951193992 completed package checks, scoped writer, controller integration and 978 combined browser checks before stale runtime count (8 vs 9).
2199973c: local-first run 47952465769 failed cross-tab guarded initialization following legacy clear. bf2ec8a4 corrects count and waits for observed cross-tab state; verification pending.
Current batch uses guarded writer in actual four-guide HTTPS controller rehearsal, rather than an isolated transaction example. Generated test expects baseline atomically with the two native seed rows. Production release builder still substitutes hard-disabled production writer. No deployment.
## Remaining first-pass boundaries
- Real old-tab exclusion is impossible to establish from a source scan or a storage observation alone. LocalStorage lacks transactional compare-and-swap across uncooperative legacy tabs; the guarded rehearsal detects visible differences and quarantines, not proof of exclusion. Do not flip PUBLIC_WRITE_ADMITTED. Scope change to navigation-only must be authorized, not silently selected.
- Live Supabase project and private HTTPS hosting are absent; current gateway deliberately accepts MockTransport only. No claim of actual account login or provider revocation.
- Independent archive and restore of affected public source/deployed artifacts required. Existing Git refs and isolated SQL restores are insufficient to establish independent production backup. Private commercial configuration and data are separate authorities; no credential or customer export into public repo.
- Physical mobile device qualification and final exact artifact approval still outstanding.
## Next evidence
Latest exact-head full local-first regression, guarded native controller check, package seal, independent archive restore, provider sandbox only with owner approval. Do not repeatedly create policy frameworks or expand product scope.
