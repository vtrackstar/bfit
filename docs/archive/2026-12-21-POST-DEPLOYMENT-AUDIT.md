# December 21–22, 2026 — post-deployment archive audit, initial evidence and disposition screening

**December 22 follow-up:** Reconciled this documentation candidate with exact latest main `77f60479e2ed2718dcf77d03a6151954bdb829d6`. No current guide, programming evidence or app-guide source changed. Two human-review paragraphs formerly staged in `exercise-library/README.md` are preserved in the technical onboarding map instead, keeping the release fingerprint inputs unchanged. The earlier library README candidate remains in Git history. #247 separately reconciles the new public guide and Services catalog generator; older build consumers still need migration.

**December 22 infrastructure follow-up:** [#247](https://github.com/vtrackstar/bfit/pull/247) has implemented current-source verification and app-guide reconciliation. Initial verifier validated the 231 assets and 176 offline cohort but failed Python guest API status check; unchanged production Node verifier is now reused, exact-head CI pending. The old 228-entry source artifact 17509549619 was retrieved, outer SHA-256 `99484306759c82960356f5ec141674b2fc40078da35dba18c81bf9cb4e92dd85` and inner inventory seal verified, both ZIPs passed integrity checks. Expires 2026-12-23 04:17:05 UTC. Durable private storage still unverified; preserve for historical reproducibility only. No deployment, runtime edits, record mutation or automatic old baseline acceptance.

**Release safety candidate:** [PR #247](https://github.com/vtrackstar/bfit/pull/247), exact head `fa56bb968f5edf81d91748e5dc7b1f4864efa8e9`, implements a no-provider fail-closed retirement notice for the older importer production workflow and a negative regression exercising its shell block. Existing expected-version guard already rejects the active combined version; no active production incident. Original source remains in main history; current combined production and recovery contracts unchanged. CI pending; no deployment or merge.

**Status:** Phase 2 started. Inventory and exact changed-path screening completed for the observed GitHub scope; semantic dependency, recovery restore, full workflow/runtime, private-system and physical-device acceptance remain open. No retirement is authorized by this report alone. Follow [the audit framework](AUDIT-FRAMEWORK.md) and [archive index](README.md). All observations refer to the exact accepted release, not a claim about later revisions.

## Pass 0 — production baseline and recovery

- Combined PR #246 merged into main at `27b33530e3b49e5424a6193cc2919883029bbd05` on Dec 22 04:16:48 UTC. GitHub also records #238, #243 and #139 merged at 04:16:50 UTC. Full recursive blob maps of accepted main and combined candidate `ead71a3a0759c457acc978125a0ae83c79626493` are identical (911 paths). These feature histories are now adopted, not separate pending implementation projects.
- [Protected release run 50971413131](https://github.com/vtrackstar/bfit/actions/runs/50971413131) succeeded in contract, admission and production. An earlier dispatch 50970979920 failed; do not mistake it for current outcome. Production step verified 231 exact files, inventory, security headers, guest API and encoded-path denial, and missing-route 404. Candidate seal `74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b`. Release layout reports 176 offline assets, 4,457,276 offline bytes. Direct Cloudflare deployment readback separately confirmed deployment `d5ed563a-38b0-465e-952c-466ebda0ea98`, version `461fe12e-48a2-42af-b917-86d71adf320b`, 100% traffic, created 04:24:04 UTC (Dec 21 23:24 ET). GitHub Pages run 50970585353 passed; fresh Pages journey readback not executed here. Physical-device acceptance remains open.
- Previous version `df3320fd-0607-4939-add2-b6ba125b378b` is historical, not presumed compatible with data written by the new diary schema. Preserve qualified confirmation-compatible recovery package. No rollback run against live users authorized.
- Artifact metadata independently read with run-specific Actions API. Downloaded all three exact ZIP archives into temporary workspace; compared SHA-256 with GitHub digest and verified all ZIP entries' integrity. Created owner-downloadable bundle retaining original nested ZIP bytes plus checksums. Existing private Drive recovery folder verified owner-only, but upload failed due connector file-reference type mismatch; **durable private archive transfer and independent readback are BLOCKED**, not completed. No folder or sharing changes. Store these bytes in that folder and verify checksums before expiry. Do not publish artifacts or private storage identifiers to public GitHub. Temporary copies are not durable recovery.

| Artifact ID | Role | GitHub expiry UTC | SHA-256 of original ZIP |
| --- | --- | --- | --- |
| 17504859233 | Exact normal release package | 2027-01-05 02:54:25 | `984f699675b33f2c8545802d37157106c86e5f08c8a73f11f1ea1d9d6f9570c4` |
| 17503959978 | Confirmation-compatible recovery | 2027-01-05 02:54:27 | `ae88ecc044914ebb1adf5e0f003274b80afe7b772c6f9bc206734a8c92a4542f` |
| 17511470110 | Production release evidence | 2027-01-21 04:24:14 | `9c3581eb934663ca25e719597b08a085be77b627ed1d77e5bf02b8874ffa13a8` |

Additional private qualification evidence 17505466155 expires Dec 29 02:54:28 UTC; not downloaded in this pass. Prior package/recovery independent restore and private-source retention review remain incomplete.

## Pass 1 — inventory

Full main tree: 911 tracked blob paths, 258 Markdown paths, 45 workflow YAML definitions, 15,770,133 tracked bytes. All 911 blob paths have distinct blob SHAs in this tree (zero exact duplicate blob groups); do not confuse that with no semantic duplication or actual clone/host size.

| Domain (top-level path group) | Tracked paths |
| --- | ---: |
| .github | 62 |
| Root | 30 |
| app-guide | 1 |
| assets | 7 |
| build | 1 |
| coaching | 2 |
| config | 6 |
| docs | 128 |
| exercise-library | 7 |
| guides | 39 |
| learn | 1 |
| milestones | 110 |
| policies | 2 |
| resources | 2 |
| runtime | 1 |
| scripts | 83 |
| services | 1 |
| shared | 7 |
| start | 1 |
| technical | 416 |
| tests | 4 |

Branch pagination completed at 100+100+100+100+38 = **438** distinct branch names and 432 distinct commit heads. 70 branches are open-PR heads or bases (including main); 368 have no current open-PR head/base match, which does not prove no use. Six exact-head alias groups (two refs each) warrant targeted retirement review, not deletion. The API listing returned zero branch protection flags; separate rulesets and provider restrictions not assessed. See the [exact branch snapshot](2026-12-21-branch-inventory.csv) for E1 classification and immutable head references. Tags listing remains unavailable; releases previously zero, not freshly rechecked. No release or tag inference. All branches preserved.

## Pass 2/3 — exact PR changed-path screening

61 open PRs (52 drafts) screened against main using GitHub PR changed files (pagination through all 402 files for #112 and 109 for #69). Match means the final file blob SHA equals main at that path or a removed path is absent; rename also requires old path absent. It is **not** semantic equivalence, evidence of merged ancestry, proof of no dependency, or permission to close. Every PR has at least one differing path; no wholesale exact-duplicate PR. The first groupings below are provisional risk-based routing from PR scope/title and observed diff, not a full independent review. For mixed scopes preserve unique portions. Source heads from the observed open inventory included so later movement can be detected. E1 until actual semantic dependency checks are complete.

| PR | Exact head | Matching / changed paths | Initial routing |
| --- | --- | ---: | --- |
| [#245](https://github.com/vtrackstar/bfit/pull/245) Consolidate BFIT human handoffs, current-state and competitive guardrails | `184c1866f9fd47b4e177e3f3288db391590ddab1` | 0/22 | ACTIVE — maintenance |
| [#241](https://github.com/vtrackstar/bfit/pull/241) Document Exercise Library review evidence gap | `b572dbc786f26e002088d926625e5a72db08dce6` | 0/16 | RETAIN — historical/decision evidence |
| [#239](https://github.com/vtrackstar/bfit/pull/239) Audit Exercise Library publication boundary | `b00eae4cbdc8a1fc760d0a50720b41e2f8a157a2` | 0/1 | RETAIN — historical/decision evidence |
| [#229](https://github.com/vtrackstar/bfit/pull/229) Decouple Personal core UI audit from importer browser tests | `1d9ad8cd7e9a3793ce7302da9f8c4d968899129e` | 1/22 | ARCHIVE-CANDIDATE — semantic comparison |
| [#228](https://github.com/vtrackstar/bfit/pull/228) Prepare BFIT Personal UI deployment and contractor handoff | `1c6f8bf89ee79446efc04ba52ac93a5b4e49eed0` | 0/15 | ARCHIVE-CANDIDATE — semantic comparison |
| [#219](https://github.com/vtrackstar/bfit/pull/219) Redesign BFIT Hub as a focused multi-page discovery experience | `a0445625f817d2d7766d6849876d836120fed4fe` | 0/24 | ARCHIVE-CANDIDATE — semantic comparison |
| [#218](https://github.com/vtrackstar/bfit/pull/218) Add shared importer release and recipient handoff contracts | `b8f82bab465725daade5c81af5c40e892560af7b` | 0/23 | RETAIN-FUTURE / operational review |
| [#213](https://github.com/vtrackstar/bfit/pull/213) Add production-owned Personal record validators | `4a9836fbf6c0b5dffdd81fb093be02f3a84cc843` | 1/8 | ARCHIVE-CANDIDATE — semantic comparison |
| [#194](https://github.com/vtrackstar/bfit/pull/194) Add daily-column College Jumper Training Plan import adapter | `afb2660395a413232732a2a0da7ac6874eb6739c` | 3/15 | ARCHIVE-CANDIDATE — semantic comparison |
| [#191](https://github.com/vtrackstar/bfit/pull/191) Fail closed on workout-import row identity loss | `af5b0adbc8ab2bbc8cae3fc7f4d381ccd4757b25` | 0/21 | ARCHIVE-CANDIDATE — semantic comparison |
| [#190](https://github.com/vtrackstar/bfit/pull/190) Add typed athletic metric observation contract | `ba714b933631a5fdfcda097c5a82c3a6f5534a77` | 0/18 | ARCHIVE-CANDIDATE — semantic comparison |
| [#189](https://github.com/vtrackstar/bfit/pull/189) Add modality-aware Personal runner candidate | `2bfaa3ff8ca7a4422c58ca824595448f27f68b29` | 0/2 | ARCHIVE-CANDIDATE — semantic comparison |
| [#188](https://github.com/vtrackstar/bfit/pull/188) Add sprint CSV analysis foundation for coach pilot | `35785498fabd22f67a11020572d6d9442098abdf` | 0/9 | RETAIN-FUTURE / operational review |
| [#183](https://github.com/vtrackstar/bfit/pull/183) Add metadata-first selected-sheet XLSX parsing | `0b9788cd82dfb0a77adeca960a0ee4c256443929` | 0/11 | ARCHIVE-CANDIDATE — semantic comparison |
| [#182](https://github.com/vtrackstar/bfit/pull/182) Add source-preserving Training Plan XLSX review preview | `202d8cd2f202fedf6448afb2cc55e974b8454224` | 1/20 | ARCHIVE-CANDIDATE — semantic comparison |
| [#181](https://github.com/vtrackstar/bfit/pull/181) Document focused importer acceptance path and real-program benchmarks | `984559653981ce57aa8d7352612cd247f29fc2dd` | 0/1 | RETAIN — historical/decision evidence |
| [#180](https://github.com/vtrackstar/bfit/pull/180) Harden import review edits and CSV draft rendering | `d5324815ed0311c15bfc566b509915e86b88d142` | 0/11 | ARCHIVE-CANDIDATE — semantic comparison |
| [#177](https://github.com/vtrackstar/bfit/pull/177) Add individual and bulk workout import review approval | `155afea41d4346d691ab21782eb4999b59d4e6fb` | 0/26 | ARCHIVE-CANDIDATE — semantic comparison |
| [#176](https://github.com/vtrackstar/bfit/pull/176) Extract actual XLSX workout content for review | `bacf7622d4c31c569ddb7868e5fd1224b84a2ce2` | 18/49 | ARCHIVE-CANDIDATE — semantic comparison |
| [#175](https://github.com/vtrackstar/bfit/pull/175) Add Personal local-store adapter candidate | `6455e3259e9baa43a6b6239bbd9f24c3eeac826e` | 3/6 | ARCHIVE-CANDIDATE — semantic comparison |
| [#174](https://github.com/vtrackstar/bfit/pull/174) Define Personal local program and session-history records | `86411a2dce18aa2c47bf734005d6ca87f466bbc1` | 0/4 | ARCHIVE-CANDIDATE — semantic comparison |
| [#173](https://github.com/vtrackstar/bfit/pull/173) Add review-only Personal native session runner candidate | `d8eb7a159e759dc80cae9d49900c4e427b4f0219` | 3/7 | ARCHIVE-CANDIDATE — semantic comparison |
| [#171](https://github.com/vtrackstar/bfit/pull/171) Add review-only Personal program contract candidate | `37ab2080555f80e677ab0d497055645bb74175bb` | 0/3 | ARCHIVE-CANDIDATE — semantic comparison |
| [#154](https://github.com/vtrackstar/bfit/pull/154) [Draft] Reconcile optional account and Coach/Team integration seams | `17795d0be46b639da61f38187e0f513635aaa996` | 0/42 | RETAIN-FUTURE / operational review |
| [#152](https://github.com/vtrackstar/bfit/pull/152) [Draft] Add BFit PKCE account sync transport | `82fc47852ecb328b7be496d1b3ef4cbd827575f8` | 0/1 | RETAIN-FUTURE / operational review |
| [#151](https://github.com/vtrackstar/bfit/pull/151) Align connected Client, Athlete, Coach and Team visual surfaces | `09b3aae4dc467285f291f51612c3b55bd983987e` | 0/24 | RETAIN-FUTURE / operational review |
| [#150](https://github.com/vtrackstar/bfit/pull/150) Qualified athlete-first presentation and private Personal composition | `39df832bee386e9bf59cbe1eb0910f1b8b26eb9f` | 0/17 | ARCHIVE-CANDIDATE — semantic comparison |
| [#149](https://github.com/vtrackstar/bfit/pull/149) Focused execution: Weekend Warrior, Glutes, Mobility, Conditioning, Foundation and Athleticism | `d28284337b9fa8eec8e60e01de4966378b322903` | 31/34 | ARCHIVE-CANDIDATE — semantic comparison |
| [#148](https://github.com/vtrackstar/bfit/pull/148) Design and implementation: athlete-first app, workout guides and educational books | `bc5b4a0f8b78d74e6ecf0e2be067dab2b1cae666` | 0/6 | ARCHIVE-CANDIDATE — semantic comparison |
| [#145](https://github.com/vtrackstar/bfit/pull/145) Plan spreadsheet-first Coach Mode and founding beta | `849012f1ee8f5e1bf2f251e5f3bb8b09b9c3e92d` | 0/8 | RETAIN-FUTURE / operational review |
| [#141](https://github.com/vtrackstar/bfit/pull/141) Website-only mobile readability: first impressions and editorial standard | `a558a5d228afaf4d6157d2e2e64ec553b2b36f98` | 0/11 | ARCHIVE-CANDIDATE — semantic comparison |
| [#138](https://github.com/vtrackstar/bfit/pull/138) Prepare opt-in habit coaching and push notification policy | `cec7ec76f6ca2d2371298c744863f27ea0376c92` | 0/3 | RETAIN-FUTURE / operational review |
| [#136](https://github.com/vtrackstar/bfit/pull/136) Draft BFit growth and financial sustainability operating framework | `596f724dc925e685a8386128733565c24a43ee8f` | 0/39 | RETAIN-FUTURE / operational review |
| [#135](https://github.com/vtrackstar/bfit/pull/135) Prepare dormant social feed foundation (post-launch) | `7fe89f3e0950bdbde153ca74317870fb7099db5f` | 0/4 | RETAIN-FUTURE / operational review |
| [#128](https://github.com/vtrackstar/bfit/pull/128) Prepare final app–ecosystem reconciliation framework | `6d44205932ea27ac7d372f07eb5400e43fd993ca` | 0/15 | RETAIN — historical/decision evidence |
| [#125](https://github.com/vtrackstar/bfit/pull/125) Align BFit service ordering and reconcile ecosystem release gates | `e7e43d76ea70aad1db198947005ae8ecf0e0cb7d` | 0/6 | ARCHIVE-CANDIDATE — semantic comparison |
| [#124](https://github.com/vtrackstar/bfit/pull/124) Establish BFit Tiiny storefront release registry and archive | `a7d84aa38d4904a8ad26d66698205afd025fb3c4` | 0/8 | RETAIN-FUTURE / operational review |
| [#117](https://github.com/vtrackstar/bfit/pull/117) Draft: stop native 5K timer and recovery on unconfirmed saves | `04660120a742fec25543dc5a8e0d53f3d0926110` | 0/3 | ARCHIVE-CANDIDATE — semantic comparison |
| [#115](https://github.com/vtrackstar/bfit/pull/115) Draft: preserve existing 5K training records during restore | `87033a58a97db79d67bfbbc770d56f30eb72308f` | 0/3 | ARCHIVE-CANDIDATE — semantic comparison |
| [#114](https://github.com/vtrackstar/bfit/pull/114) Draft: protect native free-program records during backup restore | `386398b65b499046798c1db5d17753207691b781` | 0/9 | ARCHIVE-CANDIDATE — semantic comparison |
| [#113](https://github.com/vtrackstar/bfit/pull/113) Draft: preserve existing paid workout records during backup restore | `d7a55643a0b75eaac5685b8ae6ece1a5fbcaed63` | 0/10 | RETAIN-FUTURE / operational review |
| [#112](https://github.com/vtrackstar/bfit/pull/112) Draft: BFit app differentiation and private coaching integration contract | `fa1f16327f09442633daaa645ceefe1af47c0f62` | 0/402 | RETAIN-FUTURE / operational review |
| [#111](https://github.com/vtrackstar/bfit/pull/111) Draft: BFit experience redesign — Pass 2 staged implementation | `542a2839086e41ae969405af0f440660d68329cf` | 2/49 | ARCHIVE-CANDIDATE — semantic comparison |
| [#110](https://github.com/vtrackstar/bfit/pull/110) Draft: BFit human psychology, learning and experience — Pass 1 | `f5d6d2920d3ff115c0e380c559712f061094ccca` | 0/4 | RETAIN — historical/decision evidence |
| [#101](https://github.com/vtrackstar/bfit/pull/101) Stage shared safety registration and paid-session guard | `9679d24a8cc22147b2c65fc449b0c81a8826c0e7` | 0/4 | RETAIN-FUTURE / operational review |
| [#99](https://github.com/vtrackstar/bfit/pull/99) BFit master integration — consolidate paid support, programs and operations | `e6236251f3f8e82062ddccd492f8513f37b28452` | 0/78 | RETAIN-FUTURE / operational review |
| [#98](https://github.com/vtrackstar/bfit/pull/98) Prepare isolated BFit business operations implementation handoff | `0bd6bf024f8a746a72930d2a5842c546f34e89dc` | 0/8 | RETAIN-FUTURE / operational review |
| [#97](https://github.com/vtrackstar/bfit/pull/97) Draft: self-directed hypertrophy and body recomposition program integration | `4881ad1f4add1b5fa8705e6acfd04db06828b6b3` | 0/8 | RETAIN-FUTURE / operational review |
| [#96](https://github.com/vtrackstar/bfit/pull/96) Coach Bryan identity and weekly paid-program support | `f67c2489bafecb28c84a30e45f8398cfc6d15a35` | 1/36 | RETAIN-FUTURE / operational review |
| [#86](https://github.com/vtrackstar/bfit/pull/86) Prepare BFit checkout terms and privacy page | `472564e8545241edffa16be75f7ab62e48147a7b` | 0/1 | RETAIN-FUTURE / operational review |
| [#74](https://github.com/vtrackstar/bfit/pull/74) Simplify BFit storefront browsing for beginners | `0ed8bc45e445dd3afcea293b5561edebf6209d1b` | 2/6 | RETAIN-FUTURE / operational review |
| [#69](https://github.com/vtrackstar/bfit/pull/69) Stage sandbox-only Stripe-to-questionnaire email bridge | `cd9ff254a4f2472bc138470826126f600d318873` | 4/109 | RETAIN-FUTURE / operational review |
| [#67](https://github.com/vtrackstar/bfit/pull/67) Reconcile closed Google Forms with the four-week product register | `90e99a5a70a01ef0c7f54ad272b4cb13ccbd3835` | 0/3 | RETAIN-FUTURE / operational review |
| [#60](https://github.com/vtrackstar/bfit/pull/60) Improve coaching discovery without changing enrollment readiness | `d690dd9e1582defd01444d75fd54b06d0696af57` | 0/2 | ARCHIVE-CANDIDATE — semantic comparison |
| [#42](https://github.com/vtrackstar/bfit/pull/42) Apply expanded BFit human-language standard across the ecosystem | `5c5daa4beb4018cecc4234755cce6edac4b316e2` | 2/29 | ARCHIVE-CANDIDATE — semantic comparison |
| [#40](https://github.com/vtrackstar/bfit/pull/40) Hub-wide follow-up: natural coaching copy and cross-page regression coverage | `62ec897e0e7c50b55fb704499670e9a2d265c209` | 0/4 | ARCHIVE-CANDIDATE — semantic comparison |
| [#39](https://github.com/vtrackstar/bfit/pull/39) BFit: extend recent fixes into hub-wide error detection | `46a100534db91730d370e828635e1810a2495c87` | 0/32 | ARCHIVE-CANDIDATE — semantic comparison |
| [#36](https://github.com/vtrackstar/bfit/pull/36) Distinguish contextual links from navigation cards | `8855798e0d9de5e99c42364cec9eecaefc802812` | 0/13 | ARCHIVE-CANDIDATE — semantic comparison |
| [#23](https://github.com/vtrackstar/bfit/pull/23) Refine Your First 5K onboarding and milestone experience | `a77f64c122742943dc073fb48abfb03d572d7f58` | 0/11 | ARCHIVE-CANDIDATE — semantic comparison |
| [#21](https://github.com/vtrackstar/bfit/pull/21) Draft: Conditioning guide preview — test only | `8acfb254ba91fb57882ba85bfdfe85ce37a63364` | 0/41 | ARCHIVE-CANDIDATE — semantic comparison |
| [#19](https://github.com/vtrackstar/bfit/pull/19) Build Your First Pull-Up guide and resumable coaching framework | `febb754ea4f6de5ad6e8816bdb1a5d7e140c73f1` | 0/3 | ARCHIVE-CANDIDATE — semantic comparison |

### Highest-value next batch

1. #149: 31/34 matching paths, remaining three are browser tests (50plus, mobility, purpose closeout) with unique focused-view, safety and preservation assertions. Compare against current test suite and retain missing independent coverage before any closure. Never regress tests to match old layout.
2. #229/#228: earlier Personal UI and contractor handoff chain. Reconcile unique tests and handoff instructions against the deployed package; don't replay old source. #229 depends on #228's branch; don't retire parent independently.
3. Importer chain #171–#213: multiple nested base dependencies and final files changed by later implementation. Preserve original source/test/approval evidence. Distinguish obsolete adapters from legacy readers, actual source files and future recipient contracts. No closure based solely on ancestry or age.
4. #239/#241: historical library review evidence; preserve withheld boundary and review provenance, not implied approval. #218/#188/#145/#154/#152/#151 and related future foundations: retain as future work. Paid-program, privacy, payment, source recovery and business operations need separate owner-controlled review.
5. Audit 45 workflow definitions by triggers, inputs, shared artifacts, release gate and recovery consumers, comparing actual runs and costs. In particular old staging versus current protected release, standalone guide checks versus combined qualification, and nutrition acquisition probes. No workflow removal established by name alone.

## Audit acceptance and limitations

Completed: actual deployed baseline, main tree and complete branch pagination, open PR exact-path screening, three original artifact downloads/hash/integrity verification, partial dependency mapping for open PRs and alias groups, documentation reconciliation preparation. Not completed: actual full dependency graph, full semantic diff and future decisions, workflow trigger/path/runner analysis, full closed-PR history and tag inventory, reference/link/anchor and runtime/legacy tests, durable archive upload and independent compatible restore, private provider/commerce/source/records audit, physical-device review. No branch, file, test, cache, workflow, provider or data removal. E4 destructive-retirement gate remains closed. No automatic launch or recurring task. Subsequent passes should use this snapshot and current live evidence, not recreate competing indexes. Before merge, qualify this documentation-only overlay on exact head and resolve any app-guide fingerprint mismatch via actual reviewed source evidence.

## December 22 follow-up — semantic retirement and release-workflow audit

**#149 superseded:** exact head `d28284337b9fa8eec8e60e01de4966378b322903` compared against deployed main `27b33530e3b49e5424a6193cc2919883029bbd05`. 31/34 final path blobs identical; the other three are browser test scripts. All 11 additions to scripts/50plus-flows.mjs and two added lines in scripts/purpose-closeout-flows.mjs are present verbatim. Six of eight additions to scripts/mobility-browser-test.mjs present; the two absent lines only open the old details.hub-route-menu, which no longer exists on the current Home. Current test asserts direct Services link and follows its URL. Focused-view, stop-for-pain and record preservation checks remain. Confirmed no dependent open PR base; closed the redundant review lane, preserving source and history. No fresh test result inferred. The initial 61-PR screen above is historical; this action reduces that snapshot by one.

### Release/staging workflow boundary — nine definitions inspected on exact main

| Workflow | Current role and disposition |
| --- | --- |
| bfit-personal-import-production.yml | Older manually dispatched production deployment path; still has production environment and exact confirmation input. High-priority retirement/guard reconciliation candidate, not safe to dispatch for the combined app. |
| bfit-personal-import-beta-rehearsal.yml | Push-triggered old phase-2 branch qualification; preserve evidence and check branch/consumer dependence before retirement. |
| bfit-personal-import-host-staging.yml | Triggered by successful importer foundation or manual run ID; retains old qualification allowlist (#194/#213). Reconcile future importer validation and artifact consumers before disabling. |
| bfit-unified-guest-host-staging.yml | Triggered by sealed guest qualification or manual run ID; no deployment. Retain independent package/host verification until equivalent current coverage and consumers established. |
| bfit-athlete-first-host-staging.yml | Historical pinned candidate 16842759730; push on workflow change or manual dispatch. Strong archival candidate; inspect exact artifact dependencies and recovery needs. |
| unified-progress-production.yml | Current protected combined normal/recovery deployment path. ACTIVE; do not weaken admission or owner/device decision. |
| unified-progress-production-layout.yml | Production-shaped normal/recovery rehearsal; ACTIVE. |
| unified-progress-source-reconciliation.yml | Exact combined source-history rehearsal; retain for provenance and current release reproducibility. |
| bfit-current-guest-source-readback.yml | Live source readback on affected main changes; retain but reconcile reviewed baseline. |

**Important release safety finding:** the old and current production workflows share a concurrency group, but serialization does not itself establish equivalent admission, package or recovery compatibility. The old importer production lane must not be used as a fallback for a combined release. A separately qualified retirement or fail-closed replacement is recommended; no workflow disabled, edited or executed here.

### Maintenance CI readback

At exact prior maintenance head `8456c912bf5f4dffc01edbd689d81e50b22f69cd`: eight workflows succeeded, three failed, education skipped. Purpose journeys and first-5K jobs passed within site smoke. Failed jobs showed:

- [Site smoke 50973049805](https://github.com/vtrackstar/bfit/actions/runs/50973049805): current expected source fingerprint `5731f38e7e2019a8b697204ece2837538a2c7eb23bb8312446d75a48a69bff10` vs recorded `14613823fa93cb2ccc536c6e0eb94d983c35920ba12446a6499b3d59bcad9452`. Fingerprint includes exercise-library paths, including README. Reconcile actual approved feature claims, exact release evidence and source-derived public page; never blindly repin a docs-only candidate.
- [Library preflight 50973049649](https://github.com/vtrackstar/bfit/actions/runs/50973049649) and [importer foundation 50973049791](https://github.com/vtrackstar/bfit/actions/runs/50973049791): both correctly reject the newly deployed seal `74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b` because historical capture/build contracts expect earlier 228/173 or older package cohorts. New deployed normal package is 231/176. Importer dependent UI/browser jobs skipped. Do not simply substitute constants: examine whether overlay builders would replay already-integrated code; adopt a reviewed current-package qualification path with full hash/cohort/guest boundary checks and preserve old reproducibility where needed.

These CI failures are source/verification drift, not evidence that the deployed application has failed. They block qualification of this maintenance PR, not ongoing use of the verified live app. Actual fix, fresh CI and independent recovery remain outstanding. No production or runtime change, additional spending, or user-data mutation.
