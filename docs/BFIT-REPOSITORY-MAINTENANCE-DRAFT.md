# BFit Repository Maintenance Standard (BFIT-RMS) — adoption candidate

Status: draft, advisory, additive implementation. This is not approval to change deployment, retire branches, change training or safety logic, or activate commercial infrastructure. Existing ECAS, decision/evidence, exercise-reference, visual, safety, programming, and scalability standards remain authoritative. This standard governs maintenance, not content.

## Rolling baseline and concurrent work
Before each pass, retrieve main, published evidence, current relevant PRs and active branches. Pin exact SHAs; compare changed paths and static/transitive dependencies. Record responsible workstream, contracts affected, outstanding gates, and overlaps. Refresh again before merging. If a shared file changes, pause that specific cleanup and reconcile with its workstream, not the whole project. Do not merge older PRs merely because their title matches current work. Uncommitted changes in other chats may be invisible.

Checkpoint 2026-12-07: main b5873a3cc67a36c2abfd1d3c41ce44d8ac7d6123; free-content PR #108 head 8d8170f2f602ec8211753dfd39e050e1fe7d5f80; offline pilot 8e698e2049de54ea6609adbc2bdc90e5522ecef5; commercial integration PR #99 head 13ee86288e9be7254a11c2cf7f6a439324d97516; protect #96–101 as applicable. These are historical evidence, not instructions to use stale refs.

## Lifecycle and ownership
Classify every resource as active, shared, generated, compatibility-required, archival, redundant, obsolete or unverified. Unknown defaults to unverified. A path-derived hint is not a lifecycle determination. One editable authoritative source per rule/component; derived outputs record source, generator, verification and intentional offline fallback. Avoid physical relocation without defensible benefit. Preserve public URLs, anchors, exercise IDs, storage keys, backup formats, legacy behavior, provider IDs, historical price snapshots and past decisions. New filenames should be descriptive, stable, consistent with adjacent modules; date historical evidence, version contracts when semantics change.

## Authority hierarchy
Use the existing owner-approved decisions and applicable standards; a newer timestamp alone does not supersede an approved decision. Record authority, scope, version, source path, effective state, supersedes/superseded-by relationship, and evidence. Use existing manifests rather than parallel editable registries:
- config/bfit-journeys.json: user-journey inventory and contracts, not a release approval.
- assets/bfit-design-manifest.json and canonical assets CSS: generated design snapshots.
- exercise-library/catalog.json and documented editorial master: approved published movement references; stable IDs and embedded parity.
- milestones/*/manifest.json: per-resource gates and compatibility records.
- config/bfit-program-catalog.json, bfit-video-review-catalog.json, bfit-coaching-billing-options.json: versioned commercial metadata; actual live verification is separate.
- Offline branch resource registry: diagnostic-only until that workstream validates and releases.
- OWNER-README.md: orientation, not an independent source of policy. Dynamic counts/status should be derived.
- Private workbook and Stripe: operational and payment authorities respectively; no customer data or credentials in public GitHub.

## Implementation and review
Use isolated additive batches. Dependency inventory must include old and new static edges, computed references, generated assets, manifests, service workers, historical routes, test triggers, external providers and storage. Static reports are hints; absent references are not proof of non-use. Reconcile the actual public artifact before proposing exclusion. Require historical URL and anchor tests, exact resource closure, physical-device/offline checks where applicable, and rollback evidence. No automated removal or publication. Never delete or rewrite Git history based on age or PR status; preserve unique commits and evidence, verify reachability and all consumers/triggers. Any irreversible retirement requires separate authorization. No paid services introduced.

## Quality and recovery
Select tests from affected contracts, not paths alone. Existing required tests are never skipped by an advisory tool. Compare comparable performance metrics (source, gzip, request count, timing, cache footprint, device/conditions); no claims of speed improvement without measurement. Retain important release and decision evidence; investigate repetitive artifact retention separately. Record release candidate, baseline, exact head, test evidence, independent review, limitations, rollback point, and outstanding owner/device checks. On failed changes, preserve existing customer records and safety holds, stop affected rollout, inspect exact failure, restore approved compatible version; never restore unsafe states, overwrite live data, or automatically clear holds.

## Handoff
Read scripts/maintenance/README.md and the advisory workflow. Main baseline contained 458 files and 9,507,479 tracked bytes. The original Pages artifact was 2,138,606 packaged bytes, not visitor transfer size. Earlier branch classification found 84 exact-head merged candidates, none authorized for deletion. Free-content and offline work continue. Shared book CSS/JS and safety ledger are protected. Current draft does not alter any runtime code, standard authority, branch protections, Pages settings, forms, Stripe or live integrations.

## Batch B: documentation and static performance monitoring
Derive current counts from pinned canonical source, compare only explicitly scoped claims, flag semantic or approval conflicts for the responsible workstream. Do not substitute counts for live Stripe/workbook verification. Monitor raw and deterministic gzip page sizes by exact commit; compare browser metrics separately under matching conditions. Workflow dependency and permission patterns are advisory, not security findings or exploitability claims. Record review evidence without printing secret values. Main refreshed after free-content PR #108 to d96ff32e958019f8d6e715e772a0cd31f4d388d1; this is an evidence checkpoint only. No deployment exclusion or branch retirement approval.
