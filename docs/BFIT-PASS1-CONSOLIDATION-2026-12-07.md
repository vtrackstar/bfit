# BFit — Pass 1 consolidation checkpoint (2026-12-07)
Status: current-main reconciliation candidate, no production publication approval. This checkpoint links existing authorities rather than creating another catalog, customer ledger, app registry, or release control system. The revised five-pass roadmap replaces the earlier five-pass roadmap; no extra passes are implied.

## Source and operational baseline
Main 3e362b0f249f19289d5961ad3470bce748d1e4c9, 478 files / 9,789,628 tracked bytes, five successful main workflows. PR #109 previous head 702c5981857b8135dac834fcde45ba30f9a8166d, all seven checks passed, 40 maintenance tests, 1,609 static edges, zero unresolved targets and 43 storage-review paths in its tested candidate. Previous PR base was d96ff32e958019f8d6e715e772a0cd31f4d388d1, so archive evidence at that base is historical: 450 matching files, 9,544,259 bytes. Shadow package excluded 20 test files / 78,755 bytes (0.83%); defer publication changes because incremental gain does not justify complexity. Keep existing Pages setup. No files or branches retired.
Current main has 14 workflow definitions; update advisory mapping for the five added workflows and require review of any newly discovered workflow. Never skip required tests. Preserve all main files during reconciliation except the explicitly scoped journey status metadata correction, which removes a stale 87-count assertion without changing the 107 journeys or their evidence/logic. Exercise README already correctly says 264 movement records; broaden the checker to recognize that wording rather than flag it. Existing status records and historical measurements remain historical.
Owner's latest accepted storefront is 36 offers, not the older 38: 28 direct personalized programs, six schedule-first video options, two inquiry-first coaching tiers. Authority: PR #124 storefront/release.json and catalog-consolidation-2026-12-07.json at 6f109818eb8315fecce89188090c1c97191b92e3; PR #125 docs/BFIT-ECOSYSTEM-RECONCILIATION-2026-12-07.md at e7e43d76ea70aad1db198947005ae8ecf0e0cb7d (latest owner operational acceptance supersedes previous hosted verification priority). Owner-confirmed working; no repeated upload or verification blocker. Independent byte parity not measured; source counts do not certify provider readiness. Accepted order terms and historical records preserved. Do not restore old offers or duplicate provider work. PR #125 owns current copy alignment and owner handoff; leave OWNER-README updates to that existing workstream (ECO-12). PR #99 owns paid-support consolidation; app workstream independent. No private artifacts or customer/payment records copied.
Source PRs: #116,118,119,121,122,123 merged into main; #120 closed without merge. Current website education/navigation/5K changes stay intact. App at f8f7844b7af86443aee49c643d8db2cb940eb384, still diagnostic; latest audit v1.28 records outstanding restore, cross-context safety, device, cache and accessibility gates. Native 5K/paid/free changes remain isolated. Design and app contracts are not authority for live commercial service changes.
 
## Open PR disposition (28 at this checkpoint)
| PR | Disposition and authority |
|---|---|
| 109 | Reconcile to latest main; independent report-only maintenance candidate, adopt after exact CI and review. |
| 124 | Storefront release registry authority; owner acceptance already recorded; merge infrastructure separately on exact gates. |
| 125 | Current ecosystem release/operations reconciliation and minimal copy fix; own owner handoff, do not duplicate it. |
| 99 | Commercial integration master, preserve originals 96/97/98 and safety 101 until exact integrated verification. |
| 96/97/98/101 | Source/staged paid coaching, program, operations and safety work. No blind merge/closure; old self-directed labels are not current customer terms. |
| 112/113/114/115/117 | App and native restore/checkpoint contracts; protect dependent bases, app admission/release separately. |
| 110/111 | Design evidence/staged implementation; preserve education-only release boundary; extract remaining justified work, not wholesale merge. |
| 86 | 1 absent old policy index; current standalone terms/privacy exist. Preserve legacy URL evidence, assess redirect if actually needed. |
| 74 | 2 identical/4 different blobs; older storefront generator and tests; compare against PR124, never upload stale HTML. |
| 69 | 4 identical/13 different/92 absent of 109 PR files; sandbox operations and unique evidence. Preserve, reconcile actual installed workflow, no reinstall/duplicate send. |
| 67 | 2 different/1 absent; unique closed-form verification script; use actual Forms definitions, not recreation. |
| 60 | 2 different; earlier coaching discovery; current source changed substantially; verify remaining behavior only. |
| 42 | 2 identical/27 different; historical language changes; latest approved standard and PR123 prevail. |
| 40 | 3 different/1 absent; retain historical hub follow-up audit and check test coverage. |
| 39 | 31 different/1 absent; retain historical hub-wide audit, compare remaining tests. |
| 38 | 2 different; Gamer Fit contrast/landing behavior; current guide and audit prevail, retest only distinct gaps. |
| 36 | 12 different/1 absent; preserve editorial audit, compare contextual links with current navigation probes. |
| 23 | 11 different; 5K historical workflow; current safety and restore guards take precedence, compare any uncovered tests. |
| 21 | 41 absent at old paths; historical conditioning research/preview and engine evidence, compare relocated current guides/conditioning implementation; preserve branch. |
| 19 | 3 different; Pull-Up framework and engine tests; current saved-record and app guards prevail, retain unique evidence. |
Blob comparison is against current main, using all pages of legacy PR file listings. Different blob is not semantic regression; missing path is not a mandate to restore. These are explicit non-destructive dispositions, not permission to close PRs or delete branches. 133 branches total at refresh. Earlier run found 38 reachable-history, 78 unique ancestry, 10 protected, 4 workflow references among 130 non-main refs; refresh after new branches. Maintain short-lived independent changes going forward; no age-only retirement.

## Authority and remaining passes
- ECAS and coaching decision/evidence standard coordinate changes; existing resource and safety standards retain authority. Use config/bfit-journeys.json for scoped journeys, exercise-library catalog/embedded source for approved public references, design manifest for generated style parity. Do not treat orientation docs as current commercial authority.
- Pass 1 closeout: current-main reconciliation, minimal stale status repair, workflow mapping, 28 PR dispositions, keep the latest owner acceptance, and defer low-value packaging changes. Exact new CI still required. No broader source changes or release authorization.
- Pass 2: native GitHub security capabilities/read-only configuration, pinned dependencies and least privilege, test overhead evidence, release protections and recovery. No unrelated paid infrastructure.
- Pass 3: adopt report-only tooling into existing ecosystem audit (no new scheduler), define small-batch release/checkpoint cadence, field performance where available and delivery metrics. No blanket quality approval.
- Pass 4: app integration, exact latest website/pack bytes, saved progress and safety hold compatibility, physical-device/accessibility and recovery.
- Pass 5: verify remaining actual release/operational gates, then ongoing operations and customer-feedback-driven improvement. App is not a blocker for independent web or maintenance work. Historical branch retirement and small optimizations are not launch prerequisites.
