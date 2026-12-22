# BFIT post-deployment archival and technical-debt audit — execution framework

**Prepared:** December 21, 2026 ET. **Status:** preparation only; comprehensive audit pending actual combined guest release and production verification. Owner asked for the research trio and thorough ecosystem preparation. This supplements the [archive index](README.md), [ECAS](../BFIT-ECOSYSTEM-CHANGE-ASSURANCE-STANDARD.md), [source recovery standard](../BFIT-SOURCE-RECOVERABILITY.md), and [release/QA](../developer/RELEASE-AND-QA.md); it does not replace them or create a second current-state ledger. No new service, telemetry, scheduled task, spend, retention promise, deletion or production authority. The audit is read-only until individual disposition decisions are qualified. A release candidate is not live.

## 1. Research trio: decisions and limits

### A. Scientific / empirical software engineering

| Evidence | Finding applicable to BFIT | Limit and resulting decision |
| --- | --- | --- |
| [Technical Debt tracking: Current state of practice: survey and multiple case study in 15 large organizations](https://www.sciencedirect.com/science/article/pii/S0167642318301035) (2018/2019) | Technical debt consumes real maintenance effort; systematic tracking is not universal. | Organizational survey/case study, not a BFIT cost estimate. Maintain a single evidence-backed disposition backlog and measure actual repeat work; do not invent savings or targets. |
| [On the spread and evolution of dead methods in Java desktop applications](https://link.springer.com/article/10.1007/s10664-023-10303-0) (2023) | Dead methods can impair comprehension and maintenance; runtime analysis is informative. | Exploratory Java study, not direct proof about BFIT's JS/Python/HTML/PWA. Combine static, generated-output and runtime evidence; unobserved use alone is insufficient. |
| [Detecting outdated code element references in software repository documentation](https://link.springer.com/article/10.1007/s10664-023-10397-6) (2023) | Repository documentation and code references drift over time. | Findings about open-source repositories do not certify BFIT's docs. Check paths, anchors, commands, current refs and real clean-room navigation; retain dated evidence under a historical label. |
| [The Used, the Bloated, and the Vulnerable: Reducing the Attack Surface of an Industrial Application](https://arxiv.org/abs/2108.05115) (2021 preprint) | Dependency reduction can reduce bloat, but even tested tools missed common dynamic-loading behavior. | One industrial case and language/tool context; no security or performance benefit claimed from BFIT cleanup until measured. Treat dynamic loading, links, manifests and offline cohorts as explicit entry points. |

Scientific conclusion: reduce verified maintenance debt rather than maximize removals. No universal age, inactivity, file-count or code-coverage threshold establishes safe retirement. Do not turn academic observations into numerical BFIT ROI. Validate actual impact with equivalent before/after evidence.

### B. Industry / official tooling and release practice

- [GitHub deleting/restoring branches](https://docs.github.com/en/pull-requests/how-tos/commit-changes/managing-branches-within-your-repository) and [Git tag manual](https://git-scm.com/docs/git-tag): verify dependent PR bases, exact commit reachability and restoration; use immutable-by-convention, non-reused references with protection where available. A closed PR is not proof its changes merged. Keep original refs until qualified; distinguish archive labels from actual release tags. [GitHub repository archiving](https://docs.github.com/en/enterprise-cloud%40latest/repositories/archiving-a-github-repository/archiving-repositories) makes the entire repository read-only: never use it for the actively maintained BFIT repository.
- [GitHub Actions artifact retention](https://docs.github.com/en/actions/tutorials/store-and-share-data): artifact IDs and workflow success are not recoverable backups; inspect expiry, obtain authorized original bytes, verify size/hash and independently retrieve them using existing recovery storage. Preserve approved release and compatible recovery bytes promptly even before phase 2 if expiry threatens; do not delay this basic release protection until post-deploy. No public duplication of private packages.
- [Cloudflare Worker versions](https://developers.cloudflare.com/workers/versions-and-deployments/) and [rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/): provider rollback availability is bounded by version retention and compatibility of resources. Recheck provider limits/settings at execution; do not rely on a historical provider version ID as the sole backup. A Worker rollback does not automatically roll back a browser's local records or external resource mutations.
- [Google SRE release engineering and canarying](https://sre.google/workbook/canarying-releases/): small observable changes and known-good rollback reduce exposure; use existing BFIT exact-package, protected release and rollback controls, not an unapproved canary infrastructure or new traffic split.
- [web.dev service workers](https://web.dev/learn/pwa/service-workers): old clients and a waiting worker can coexist during updates. Do not delete required old assets, caches, readers, or compatibility paths just because the latest build works. Test interrupted updates, old tabs, offline/online cohorts and confirmation-compatible recovery on synthetic data.

Industry conclusion: one active authority per domain, exact artifacts and reversible changes, independent recovery, and existing release mechanisms. No automatic ref deletion, production cache clearing, new instrumentation or paid tool.

### C. Skeptical / practitioner counterexamples

- [Apparently unused code causing a production problem](https://www.reddit.com/r/learnprogramming/comments/1lbuach): anecdotal report motivates checking implicit/dynamic callers, scheduled workflows, external links, and rare error/recovery paths. Do not rely on imports or grep alone.
- [Delete vs move retired code](https://www.reddit.com/r/devops/comments/1r9egs3/what_do_you_do_with_code_thats_no_longer_needed/): practitioners disagree on leaving a tag, archive branch or separate repo. For BFIT, prefer existing exact refs plus one index; avoid a second repository or copied archive tree unless recovery genuinely requires it.
- [Schema changes and rollback](https://www.reddit.com/r/devops/comments/1iwy2su): practitioner discussion highlights old/new schema compatibility and unsafe rollback. BFIT's local diary completion schema and historical workout records make this applicable even without cloud accounts: verify compatible recovery against records written by the newer version and do not downgrade data by fiat.

These are qualitative counterexamples and hypotheses, not representative incident rates, validation of a specific BFIT defect, or equal-weight substitutes for empirical evidence and official provider behavior. Skeptical null hypothesis for every removal: it still serves a legitimate, infrequent, implicit or future consumer until contrary evidence is documented. Keep tests with independent risk coverage even if similar. If simplification creates more maintenance, favors a smaller count over actual value, or weakens recovery, do not proceed.

## 2. Preparatory inventory — historical baseline, not final audit

GitHub tree and PR reads on December 21 ET; both recursive trees returned untruncated. Counts are tracked blob paths (including Markdown and workflow definitions); bytes are sum of tracked blob sizes, not clone storage, hosted bundle size, billable storage, or latency.

| Measure | Main `947f10a9dd113a70e9cbb338e12ce066a929f0df` | Combined #246 `ead71a3a0759c457acc978125a0ae83c79626493` |
| --- | ---: | ---: |
| Tracked files | 721 | 911 |
| Markdown files | 208 | 258 |
| Workflow YAML files | 33 | 45 |
| Tracked blob bytes | 12,995,355 | 15,770,133 |

At observation: 65 open PRs, 56 drafts, 9 previously indexed retired PRs, first branch listing returned 100 entries (lower bound, not full count), release listing returned zero releases. Tags API read was unavailable; do not infer zero tags. Exact combined candidate was open/unmerged. Artifact-by-run inventory request was not accepted by the available fetch route; full artifact expiry and byte recovery remain outstanding. No inference that 190 additional files or 12 workflows are redundant. No deployment or provider state reverified here. Recompute all quantities against the accepted live release after deployment.

Before post-release audit, protect time-limited exact qualification and compatible recovery artifacts using the authorized storage path. Record unresolved access immediately; do not manufacture or substitute bytes. Current maintenance branches and the active release remain separate.

## 3. Audit input inventory and completeness

Use one work table keyed by stable record ID and category; record source authority, exact revision, observed date, scope and completeness (complete / partial / unavailable). Paginate every listing and reconcile counts. Deduplicate references to the same object without confusing logical paths, Git blobs and hosted bytes. The scope is all tracked files, branch/ref and PR histories, workflow definitions/runs/artifacts relevant to decisions, releases/tags, public surfaces, private/hosted dependencies and documented standards. Full audit means every discoverable object is classified individually or by an explicitly justified homogeneous group, with excluded/blocked objects enumerated; not every historical commit needs line-by-line rereading.

| Inventory class | Required mapping and questions |
| --- | --- |
| Git refs and review lanes | Head/base, merged ancestry, exact patches/blobs, unique behavior, dependent PRs, protection, source decision, replacement, recoverability; squash/cherry-pick may defeat ancestry-only checks. |
| Public Hub and guides | Canonical URLs/anchors, menu/SEO/sitemap, content rights, educational/paid separation, all nine free routine families, library references, direct legacy entry and external links. Preserve user bookmarks and public journey intent. |
| Runtime and data | Personal shell and shared writer, importer original/review/approval/save contracts, stable exercise IDs/metadata and withheld status, Nutrition schemas 1/2 and confirmation invalidation, Progress units and matching, offline manifest/service worker/cache versions, legacy readers/migrations, exports and recovery. Trace authoritative sources and every derived consumer. |
| Tooling and CI | Locks, generators, scripts, workflow path filters/dispatch/needs/artifacts, build roots, dynamic imports, public routes, source fingerprints, secrets names only, independent safety/privacy/security regression coverage. |
| Docs and research | Authoritative vs historical vs proposed, exact evidence/owner decision, path/link anchors, setup commands, source-of-truth and replacement; preserve provenance and uncertainty. |
| Releases and host infrastructure | Exact accepted main/PR, signed/approved evidence where available, package seal and asset checks, Cloudflare/Pages/Tiiny deployment, resource dependencies, retention/expiry, compatible previous package, actual recovery. |
| Future and commercial | Coach/Team, account sync, paid content and contracts, payment/forms/fulfillment, approved private originals and existing automation. Classify unique deferred work RETAIN-FUTURE; no activation, data access or retention change implied. |
| Private data and business assets | Existing authorized inventory only, no sensitive identifiers or content in public ledger; verify ownership, exact version, retrieval, legal/privacy/retention constraints and blockers in private owner-controlled records. |

## 4. Disposition evidence ladder and prioritization

Use the existing archive-index statuses. Evidence strength is independent of status:

- E0: unknown or title/age only — BLOCKED or candidate, no retirement.
- E1: exact source and metadata readback — provisional classification; not runtime equivalence.
- E2: complete scope diff, reference/dependency graph and unique-change reconciliation — eligibility for a reversible proposal, not deletion.
- E3: exact candidate tests and generated/runtime/output parity for all applicable consumers, including negative and older data cases; documented residual uncertainty.
- E4: verified accepted release where applicable, independently recoverable source/artifact, compatible restore/recovery rehearsal, owner disposition approval and post-change verification. For purely historical documentation, justify nonapplicable runtime/provider steps; do not impose a fictitious deployment requirement for a document move.

Decision order:
1. Hard veto any unresolved dependency, unique future requirement, protected data/schema/ID, security or release boundary, required retained artifact, private/legal obligation, missing recovery or authorization. Record blocker and next evidence. No weighted score overrides a veto.
2. Otherwise classify active, retain-future, indexed, candidate, or blocked; determine whether no action, index/link only, consolidate, move, retire ref or remove is the least intrusive useful action.
3. Prioritize verified benefits by maintainability/confusion, duplicated maintenance/CI effort, security exposure, actual storage or runtime cost; record ordinal high/medium/low with rationale, confidence and estimated work. Actual measured quantities only where available. Prefer high benefit, low risk, small reversible batches; no quota or forced deadline for deletion.
4. Separate source, application, data, release and provider decisions. Retire source branch only after all needed unique changes and original evidence are preserved and no branch-based consumer remains; prefer existing refs until independent recovery is confirmed. No force-push, history rewrite, mass deletion, repo archive switch, permission or retention changes by default.

## 5. Seven executable passes (after verified deployment)

| Pass | Actions and exit evidence |
| --- | --- |
| 0. Establish authority and recovery | Verify exact main, merged candidate, actual provider active deployment/package hashes and actual public journeys; locate normal/recovery artifacts, expiry and owner-approved retention. Confirm independently retrievable bytes, compatible prior reader and recovery rehearsal. If device/recovery gaps remain, read-only inventory allowed; destructive actions blocked. |
| 1. Capture complete inventory | Paginate branches/PRs/tags/releases/artifacts, enumerate tree and derived build inventories, group by domain, record blocked sources and exact counts; save sanitized snapshot in existing archive area. Check branch dependency graph and open PR bases. |
| 2. Trace actual usage | Search imports, literal paths, dynamic imports, HTML links/anchors, CSS assets, package manifests, codegen, workflow triggers/inputs/needs, external URLs, installed/offline cohorts, migration readers, recovery dependencies. Observe existing synthetic/browser journeys and review unknown dynamic behavior; no invasive production telemetry. |
| 3. Reconcile and classify | Compare exact blobs/patches and semantic behavior with accepted source and intended future work; identify supersession and divergent decisions. Apply vetoes/ladder to every record; summarize proposed scope and excluded areas, not just easy deletions. |
| 4. Independent challenge | For each proposed move/removal, try to disprove it: rare guide/route, stale tab, old imported program/record, confirm day then recover, failed network/write, data export, withheld item, public bookmark, future Coach/Team or account seam, CI/release and fallback use. Check private dependencies with permission; unresolved = blocked. |
| 5. Reversible qualification | In disposable checkout, isolate by category and risk, retain original blob/ref, validate before/after source and generated outputs, exact approved build, affected unit/browser/offline, old-record/backup/recovery, accessibility and links; no weakened tests or blindly changed fingerprints. Review owner approval and rollback for each actual retirement. |
| 6. Adopt and verify | Only approved small changes enter reviewed PRs; perform actual affected host checks after any separately authorized publication; verify retrieval of archive refs, update canonical state and handoffs, preserve historical evidence, record before/after measures and residual risk. Stop and recover on unexplained behavior. No routine post-release cleanup should itself authorize a new deploy. |

Use existing ECAS three-pass requirements for each material change. Read-only commands for a full independent clone include git ls-files, git for-each-ref, git log, git merge-base --is-ancestor, git diff --name-status, git diff --stat, git grep and git ls-tree -r. These are inspection aids, not proof of no consumers. Verify fetched refs and shallow-history limitations; do not run broad delete/clean/prune commands. Existing GitHub provider permissions may be limited: report unavailable listing/restore as evidence gaps. Inspect actual scripts/workflows before running; do not trigger deployment, mutate provider state or expose private files.

## 6. BFIT high-risk regression matrix

| Risk | Required evidence before related retirement |
| --- | --- |
| Existing workouts/imports | Synthetic representative XLSX/DOCX, ambiguous HOLD, explicit review/save, exact dates/units/AM-PM, persisted weekly view and execution/history; retain workout and movement IDs, old program/record readers and approved fixtures. |
| Nutrition and Progress | Old diary records still readable, optional confirmation and edit invalidation, unknown vs zero, no inferred intake or measures, exact typed result units, metadata match and withheld exclusions, no second writer; old-to-new upgrade and compatible recovery preserve records. |
| Exercise Library and guides | Stable 264 IDs and accepted candidate publication scope checked from actual source; withheld behavior and exact metadata membership, filters, deep links, embedded/feed parity and existing guide references; do not count catalog size as approval. |
| Offline / install | Fresh install, prior downloaded cohort, failed update, waiting worker, old clients, normal activation, offline reload, record retention, recovery with newer schema, network and cache correctness; actual device evidence separate from Chromium/WebKit simulations. |
| Public and commercial | Actual current Home/Learn/Train/Services/app-guide journeys, direct links, copy and SEO, verified public claims, no changes to terms, offers, forms, payment or paid source. |
| Release and security | Exact pinned package source and compatible recovery, build manifest/asset seal, least privilege, API denial for guest roles, no new connected services; compare before/after and preserve independent release gates. |
| Future capability | Check actual deferred branch unique files/decisions and dependencies, documented owner intent; retain account/Coach/Team, role-scoped sync, timers, sprint analytics, PRS research and paid entitlements until separate adoption/disposition. |

## 7. Audit record template, success metrics and stop rules

For each item capture:
```text
Item ID / domain / kind / path or ref:
Observed exact source and authority:
Current consumer(s), dynamic/legacy/future dependencies:
Original evidence and owner intent / applicable retention:
Replacement and unique diff (or unknown):
Status / evidence level / risk / expected benefit / effort:
Checks executed, exact candidate, results and limits:
Recoverable ref or private original, retrieval/hash/restore evidence:
Recommended action (safe index now / reversible PR / owner-only / blocked):
Owner approval, rollback action and post-change validation:
Next action and responsible workstream:
```

Report total scoped and classified objects by type and status, unknown/blocked counts, retained future work and unique changes, current vs archived doc links, broken path/anchor counts, actual repeated CI duration if measured, artifact recovery success and expiries, exact changed files and affected tests, and measured before/after clone or package bytes only where comparable. Maintain denominators (e.g. 9/9 commit objects retrieved does not mean nine release artifacts restored). For owner/human handoff, test a fresh maintainer locating live source, correct test and rollback procedure without the original conversation. Qualify success by reduced confusion/duplicate maintenance without loss of behavior, not PR/file counts alone. No invented time or financial savings, no minimum percentage reduction.

Stop a batch on unexplained changed runtime behavior, missing private/source authority, inaccessible exact bytes, schema/record mutation, failed recovery, unexpected workflow side effects, privacy exposure, or release gate failure. Preserve prior refs, document exact evidence, use compatible recovery where authorized, and return to read-only until resolved. Do not stop an unrelated approved app launch merely because a post-release archive audit is pending.

## 8. Deliverable and handoff

After the trigger, produce a single dated disposition report in docs/archive/ linked from [archive index](README.md), with exact release provenance, inventory coverage and missing scopes, individual/group disposition rows, dependency evidence, prioritized reversible batches, protected/retained future items, owner decisions, recovery verification, actual executed checks, before/after metrics, and blocked actions. Reconcile canonical state and developer handoff once at acceptance; keep raw private evidence outside public GitHub. Keep existing release notes restricted to actual verified user-facing releases. No new background execution is promised: resume this assignment when the actual release has been verified.

**Preparation complete only:** research and provisional inventory inform this framework. Actual comprehensive audit, artifact byte recovery, physical-device acceptance, full branch/tag inventory, and cleanup qualification have not occurred in this preparation. No production or active feature changes.
