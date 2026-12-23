# Personal refinement release handoff — December 23, 2026

Status: private development candidate only. No production approval or deployment.

## Scope freeze recommendation

Primary PR #264 contains qualified core workout creator, library integration, mixed workouts, supersets/circuits, individualized sets, shared recovery and Quick Timer, randomized fartlek, live overview, mini guide, equipment-aware suggestions and eligible unloaded/loaded today-only substitutions. PR #273 merged at a7d89056d02c8634988e3a4c07c47242d45c88c0 after four passing workflows. The exact combined package must be rebuilt and requalified after these changes; older seals are historical evidence only.

Do not include persistent replacement prescription editing (PR #274 is a private review-only contract), defer/reorder, draft autosave, saved templates, or other unfinished convenience features as shipped. Move these to a subsequent release unless owner explicitly changes scope. No new record schema in this release.

## Release gates

- Resolve exact combined Chromium offline Nutrition failure; validate mutation serialization and actual persisted confirmation, not retry clicks. WebKit and preceding Chromium cache and restore tests passed at previous head.
- Reconcile guide source fingerprint through reviewed actual feature availability; current public v22 receipt remains the live reference. Do not repin to an unqualified candidate or describe new features as already deployed.
- Run exact final package qualification, both browsers, strict offline, Nutrition, importer, Progress, guest boundary, encrypted restore, compatible cache/recovery and record replay. Include actual loaded substitution journey against final package.
- Preserve current production assets, provider routing and monitoring; protected release review and authorization remain separate.
- Physical-device acceptance: iPhone and Android actual browser/home-screen contexts, installation and local storage, timer sound/wake limitations, workout substitution and resume, offline update and backup/restore. No native background alert guarantees.

## Documentation preparation

After qualification and actual approved release, update app guide and release notes with: Train → Create/Import/Continue; grouping and individual targets; timer formats and alerts; optional today-only start for eligible workouts; actual weight uses existing unit/basis and original plan is not a replacement recommendation; exercise guide and equipment suggestions; local-only data, encrypted backup review, separate unencrypted export, offline download and same-browser recovery. Accounts/cloud sync remain disabled. No paid restrictions or extra spending.

Verify exact current release metadata, rendered guide, Hub teaser, and site smoke. Publish only accurate availability. Record final commit, package seal, cohort, artifact retention, browser/device evidence, protected approval and actual production readback in the release handoff. No protected workflow changes in this increment.

## December 23 qualification checkpoint

At 39a17d62a2d6e60e099e6fb476ea2308049c9eb7, run 51266271621 passed Chromium and WebKit on identical candidate seal 059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782, cohort cb78c99c4bdd98458596b6f6db85c9c2463a0561e772f0ed1614f1bfe9a78467, 241 assets and 186 offline assets (4,597,649 bytes). Both engines: 60 usability checks each, zero findings/errors, real IndexedDB and cache recovery with 13 recorded items and one skip, interrupted update preserved, all five restore checkpoints. Chromium strict offline journey: eight checks, zero failures/page errors, persisted Nutrition deletion and final confirmation passed. Library package preflight 51266271684 and current live acceptance 51266271953 passed. PR #274 review-only contract passed its four checks but remains outside release scope.

Site smoke 51266271635 failed the fingerprint guard. Reviewed the complete fingerprint-covered source delta against main: only exercise-library/README.md and exercise-library/index.html (reset placement and accessibility changes), no change to public feature availability or approved installation/record guidance. Reconcile fingerprint to observed f47a5558eec56f7c21ee52cee5c5bdcfa925900a6228d38a242a26d109facb94, retaining actual hosted approval and copy. Require site smoke rerun; no claims candidate is live. Added exact-package loaded substitution browser journey at 390px in both engines, reusing the passing standalone browser assertions; test not yet executed. No app asset changes in this checkpoint. Final exact evidence, release packaging/admission, physical devices, protected authorization remain separate.

## Final regression follow-up

At ac30c4acb90b9d7f0298ff490a3e20102331dce8, run set completed 21 successful workflows, one unrelated skipped, one failure. Website smoke 51267055245 now passed. Exact combined 51267055293 Chromium passed the identical 059a0aa5 seal with 61 UX checks, zero findings/errors, loaded substitution actual 100/40 lb and 8/6 reps, original program unchanged, reload, all five restoration checkpoints and strict offline Nutrition (zero failures). WebKit passed real browser record compatibility but stopped at final reference-to-candidate cache transition with disabled update control (job 158362599890, line 274). The test served the target package before navigating to the manager, allowing automatic update to race the explicit action. Correction keeps serving the current package until manager is online, idle and enabled, verifies cached current program hash and unchanged records, then switches the loopback server and uses the normal update button. Persist transition stage and failure diagnostics. This is a hypothesis requiring retest; no forced activation, bypass, retry of failed assertions, change to worker code or relaxed offline gate. Add short-lived retention of exact normal and v22 reference directories after successful Chromium review, labeled private/not admitted. Both browser jobs must pass and artifacts must be verified before admission review. Physical-device acceptance and protected owner release remain outstanding.
