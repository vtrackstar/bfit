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
